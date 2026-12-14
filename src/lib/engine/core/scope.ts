/** Scopes: the variables visible on a line, as the engine and mathjs see them. */
import { EXACT } from '../../maths/sigfigs.ts'
import { Variable, type VariableFields } from '../../sheet/values.ts'
import { NAME_KIND, nameAs, JOIN, isSliceName, memberOf, seriesMemberName, sliceOf } from '../../sheet/names.ts'

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

/**
 * What watches the names a piece of work reads and sets, as it's done (see
 * Scope.startWatching): kept.ts's, for work kept between runs.
 */
export interface Recording {
  /** A name read (or asked about), in a scope, and what it was: undefined if it wasn't there; `variable`, the variable it is (another, for a lookup's member: p.x[3]). */
  read(name: string, value: unknown, scope: Scope<unknown>, variable: string): void
  /** A series' members read, in order (a statistic of them, a slice, a condition is of these). */
  readSeries(base: string, members: readonly string[]): void
  /** A name set, in a scope. */
  set(scope: Scope<unknown>, name: string, value: unknown): void
  /** A name forgotten, in a scope. */
  forgot(scope: Scope<unknown>, name: string): void
  /** Something read that can't be told again (every name there is): the work can't be kept. */
  readAll(): void
  /** Something done that can't be kept (a line worked out by a step that can't say what lasts of it: LineStep.keepable). */
  notKeepable(): void
  /**
   * Something else done that lasts, as the Calculator says it (its effects), to
   * do again when the work is kept; `defines`, the names it gives a meaning to
   * (a lookup's series, and so its members), whose reads after it are the work's own.
   */
  effect(effect: unknown, defines?: readonly string[]): void
}

/**
 * Lexical scope: lookups fall through to the enclosing scope, assignments are
 * always local. Assigning a name that exists outside shadows it until the block
 * ends, as with `let` in a nested block. Extends Map so mathjs accepts it as a
 * scope, and functions defined with `f(x) = ...` close over the scope they were
 * defined in.
 *
 * Every name is itself: t1, t_1 and t[1] (a series' member, t__1) are three.
 */
export class Scope<T = unknown> extends Map<string, T> {
  readonly parent: Scope<T> | undefined
  /** Selections' series, looked up rather than copied (shared by every scope of a Calculator). */
  readonly views: Views | undefined

  constructor(parent?: Scope<T>, views?: Views) {
    super()
    this.parent = parent
    this.views = views ?? parent?.views
    this.changes = parent?.changes ?? new Map()
    this.watch = parent?.watch ?? {}
  }

  /**
   * What's watching the names read and set, if anything is, shared by every
   * scope inside the outermost: work being kept between runs, which records
   * what it read and set (see Recording).
   */
  private readonly watch: { recording?: Recording }

  /** Watch every name read and set, in this scope and every one around or inside it, until `stopWatching`. */
  startWatching(recording: Recording): void {
    this.watch.recording = recording
  }

  stopWatching(): void {
    this.watch.recording = undefined
  }

  /** Whether names are being watched (see startWatching). */
  get watched(): Recording | undefined {
    return this.watch.recording
  }

  /**
   * How many times each series' members have changed, shared by every scope
   * inside the outermost: a member stored (anew or again), forgotten or hidden,
   * at any level. What's kept of a series' members, with the count it was made
   * at, is still right while the count is the same (SeriesAggregates.members).
   */
  private readonly changes: Map<string, number>

  /** How many times series `base`'s members have changed, here or in any scope around or inside this one (see changes). */
  seriesChanges(base: string): number {
    return this.changes.get(base) ?? 0
  }

  /** Count a change to `key`'s series, if it's a series' member. */
  private changed(key: string): void {
    const base = nameAs(key, NAME_KIND.row)?.of
    if (base !== undefined) this.changes.set(base, this.seriesChanges(base) + 1)
  }

  get(key: string): T | undefined {
    const recording = this.watch.recording
    if (!recording) return this.unwatched(key)
    const { name, caller } = this.spelling(key)
    const value = caller ? caller.getExactly(name, true) as T | undefined : this.getExactly(name)
    // (Through a call's lookup, a parameter's x[1], what's read is the caller's variable, t[1], where the call was made.)
    recording.read(caller ? name : key, value, caller ?? this, name)
    return value
  }

  /** What a name holds here, as `get` finds it, without its being seen as read (what watches reads compares with it). */
  unwatched(key: string): T | undefined {
    const { name, caller } = this.spelling(key)
    return caller ? caller.getExactly(name, true) as T | undefined : this.getExactly(name)
  }

  has(key: string): boolean {
    const { name, caller } = this.spelling(key)
    const has = caller ? caller.hasExactly(name, true) : this.hasExactly(name)
    // (What it is, not just whether it's here: what's kept of work reading it is checked by that.)
    const recording = this.watch.recording
    if (recording) recording.read(caller ? name : key, has ? (caller ? caller.getExactly(name, true) : this.getExactly(name)) : undefined, caller ?? this, name)
    return has
  }

  /**
   * The name as defined: `key` itself; or, for a lookup's member (p.x[3], m[2:4][1]), the
   * variable it is. `caller`: reached through a final lookup (a function's parameter's,
   * Views.set), so it's a variable of the scope the call was made in, looked for there past
   * what it hides, and never looked up again (x, given x, is the caller's x: x__1 is the
   * caller's x__1, in a @scope block around the call too).
   */
  private spelling(key: string): { name: string; caller?: Scope<unknown> } {
    let name = key
    for (;;) {
      if (this.hasExactly(name, false)) return { name }
      const target = this.views?.resolve(name)
      if (target === undefined) return { name }
      const caller = this.views!.callerOf(name)
      if (caller) return { name: target, caller }
      name = target
    }
  }

  private getExactly(key: string, outside = false): T | undefined {
    if (super.has(key) && !(outside && this.shadows(key))) return super.get(key)
    return !outside && this.shadows(key) ? undefined : this.parent?.getExactly(key, outside)
  }

  private hasExactly(key: string, outside = false): boolean {
    if (super.has(key) && !(outside && this.shadows(key))) return true
    return (outside || !this.shadows(key)) && (this.parent?.hasExactly(key, outside) ?? false)
  }

  /**
   * Series whose name and members aren't looked for outside this scope: a function's
   * parameters given series, x and x__1 its own (a lookup), whatever's named so around it.
   */
  private readonly shadowed = new Set<string>()

  /** Hide `base`, and the members of any series `base`, outside this scope: in it, `base` is a lookup's (Views), as a function's parameter is. */
  shadowSeries(base: string): void {
    this.shadowed.add(base)
    this.changes.set(base, this.seriesChanges(base) + 1)
  }

  private shadows(key: string): boolean {
    if (!this.shadowed.size) return false
    if (this.shadowed.has(key)) return true
    const base = nameAs(key, NAME_KIND.row)?.of
    return base !== undefined && this.shadowed.has(base)
  }

  // -------------------------------------------------------------------------
  // Series index: each series' members at this level (t → t__1, t__2, …), so
  // finding a series doesn't mean going through every name (imported data can
  // make tens of thousands). Made when first asked for, then kept up to date.
  // -------------------------------------------------------------------------

  private series: Map<string, Set<string>> | undefined

  /** Series `base`'s members defined at this level (not its parents'). */
  membersHere(base: string): ReadonlySet<string> | undefined {
    if (!this.series) {
      this.series = new Map()
      for (const name of super.keys()) this.indexName(name)
    }
    return this.series.get(base)
  }

  set(key: string, value: T): this {
    if (this.series && !super.has(key)) this.indexName(key)
    // (Stored again too: what's kept about a member, whether it's a statistic, decides if it's one.)
    this.changed(key)
    this.watch.recording?.set(this, key, value)
    return super.set(key, value)
  }

  delete(key: string): boolean {
    const had = super.delete(key)
    if (had) this.changed(key)
    if (had) this.watch.recording?.forgot(this, key)
    if (had && this.series) {
      const numbered = nameAs(key, NAME_KIND.row)
      if (numbered) this.series.get(numbered.of)?.delete(key)
    }
    return had
  }

  private indexName(name: string): void {
    const numbered = nameAs(name, NAME_KIND.row)
    if (!numbered) return
    let members = this.series!.get(numbered.of)
    if (!members) this.series!.set(numbered.of, members = new Set())
    members.add(name)
  }
}

/**
 * The series of named plots (`p = @plot(t, x; …)`) and conditions (`x[t > 0.2 s]`), and of
 * series made from another (`z = m[2:4]`), as lookups: a.x is the list of
 * variables it picks, [x__2, x__5, …], so p.x[1] is x[2] itself, with its sig
 * figs and uncertainty, and nothing is copied (a lookup of thousands of rows
 * is redone on every edit). Scoped by `{ }` blocks, as variables are. A slice,
 * `m[2:4]` (m__slice_f2_t4), is one too, worked out when it's asked for from
 * its series' members as they are then (`rowsOf`).
 */
export class Views {
  private readonly levels: Map<string, (string | undefined)[]>[] = [new Map()]
  /** A series' members by number, for slices of it (the Calculator's: its aggregates' rows). */
  private readonly rowsOf: (base: string) => ReadonlyMap<number, string>

  constructor(rowsOf: (base: string) => ReadonlyMap<number, string> = () => new Map()) {
    this.rowsOf = rowsOf
  }

  /** How many times a lookup's series has been set or cleared: work that changes it does more than store (Calculator.keep). */
  version = 0

  /** At each level, the series whose lookups are final (see set), and the scope of the call each was given in. */
  private readonly finals: Map<string, Scope<unknown>>[] = [new Map()]

  push(): void {
    this.levels.push(new Map())
    this.finals.push(new Map())
  }

  pop(): void {
    if (this.levels.length > 1) {
      this.levels.pop()
      this.finals.pop()
    }
  }

  /**
   * Make series `base` (a__x) the variables `names` picks, numbered from 1 (a gap: no member there); none: forget it.
   * `caller`: the names are variables of that scope, already looked up (a function's parameter given a
   * series, and the scope of the call): they're looked for there, and never looked up again here, where the
   * parameter's own name may hide them (x, given x).
   */
  set(base: string, names: (string | undefined)[], caller?: Scope<unknown>): void {
    this.version++
    if (names.length) {
      this.levels.at(-1)!.set(base, names)
      if (caller) this.finals.at(-1)!.set(base, caller)
    } else {
      for (const level of this.levels) level.delete(base)
      for (const level of this.finals) level.delete(base)
    }
  }

  /** The scope a final lookup's member is looked for in (see set), if it's one: what it resolves to is that scope's, as it is. */
  callerOf(key: string): Scope<unknown> | undefined {
    const base = nameAs(key, NAME_KIND.row)?.of
    if (base === undefined) return undefined
    for (let i = this.levels.length - 1; i >= 0; i--) if (this.levels[i].has(base)) return this.finals[i].get(base)
    return undefined
  }

  /** Whether series `base` is a final lookup (see set): a function's parameter given a series, for its call alone. */
  isFinalSeries(base: string): boolean {
    for (let i = this.levels.length - 1; i >= 0; i--) if (this.levels[i].has(base)) return this.finals[i].has(base)
    return false
  }

  /** Whether a lookup's member is of a final lookup (see set). */
  isFinal(key: string): boolean {
    return this.callerOf(key) !== undefined
  }

  /** The variable a lookup's member is, through every lookup (a slice's, a condition's), stopping at a final one's; undefined if it isn't one. */
  resolveFully(key: string): string | undefined {
    let found: string | undefined
    for (let name = key; ;) {
      const next = this.resolve(name)
      if (next === undefined) return found
      found = next
      if (this.isFinal(name)) return found
      name = next
    }
  }

  /** Each member of the series set at this level, and the variable it is: a__x__1 → x__2, …. */
  *membersHere(): Generator<[member: string, variable: string]> {
    for (const [base, names] of this.levels.at(-1)!) {
      for (const [i, name] of names.entries()) if (name) yield [seriesMemberName(base, i + 1), name]
    }
  }

  /** Forget the series under namespace `ns` set at this level (a named plot being redone). */
  clear(ns: string): void {
    this.version++
    const level = this.levels.at(-1)!
    for (const base of [...level.keys()]) if (memberOf(base)?.namespace === ns) level.delete(base)
  }

  /** The variables series `base` picks, if it's a lookup's (a named plot's, a condition's, a slice's). */
  get(base: string): (string | undefined)[] | undefined {
    for (let i = this.levels.length - 1; i >= 0; i--) {
      const names = this.levels[i].get(base)
      if (names) return names
    }
    const slice = isSliceName(base) ? nameAs(base, NAME_KIND.slice) : null
    if (!slice) return undefined
    const rows = this.rowsOf(slice.of)
    let slices = this.slices.get(rows)
    if (!slices) this.slices.set(rows, slices = new Map())
    let picked = slices.get(base)
    if (!picked) slices.set(base, picked = sliceOf([...rows].sort((a, b) => a[0] - b[0]), slice.spec))
    return picked
  }

  /**
   * Each slice's members, kept with the rows of its series they were taken from:
   * while the series is the same (its rows are kept until it changes:
   * SeriesAggregates.rows), so is the slice.
   */
  private readonly slices = new WeakMap<ReadonlyMap<number, string>, Map<string, (string | undefined)[]>>()

  /** The variable a lookup's member is: a__x_3 → x_7 (undefined if it isn't one). */
  resolve(key: string): string | undefined {
    if (!key.includes(JOIN) || (this.levels.every((l) => !l.size) && !isSliceName(key))) return undefined
    const m = nameAs(key, NAME_KIND.row)
    return m ? this.get(m.of)?.[m.n - 1] : undefined
  }
}

/**
 * The sheet's variables, each with everything kept about it (a Variable, values.ts),
 * by name: one scope per `{ }` block or function call, looking outward.
 */
export type Variables = Scope<Variable>

/**
 * The names in scope where a line is worked out, read and kept: what the
 * Calculator's parts (uncertainties, aggregates, the working, a module's host)
 * all need of it, given once.
 */
export interface InScope {
  /** A name's value in scope (a variable's, or a function). */
  value(name: string): unknown
  /** A variable in scope, with everything kept about it: sig figs, uncertainty, how it's shown. */
  variable(name: string): Variable | undefined
  /** Whether a name is in scope. */
  has(name: string): boolean
  /** Keep a value as a variable, as a line assigning it would. */
  store(name: string, fields: VariableFields): void
}

/**
 * Variables as mathjs evaluates with them: just their values. Setting one
 * (a function's parameter, a nudged input while propagating uncertainty) makes
 * a plain, exact variable in the scope it views.
 */
export class Values {
  readonly vars: Variables

  constructor(vars: Variables) {
    this.vars = vars
  }

  get(key: string): unknown {
    return this.vars.get(key)?.value
  }

  has(key: string): boolean {
    return this.vars.has(key)
  }

  set(key: string, value: unknown): this {
    this.vars.set(key, new Variable({ value, sf: EXACT }))
    return this
  }

  delete(key: string): boolean {
    return this.vars.delete(key)
  }

  /** This scope's own names (not the scopes around it). */
  keys(): IterableIterator<string> {
    return this.vars.keys()
  }
}

/** A new scope inside `vars`, as mathjs sees it: what's set in it stays there. */
export const innerValues = (vars: Variables) => new Values(new Scope(vars))
