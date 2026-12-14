/**
 * Work kept between runs, by what it read (PERFORMANCE.md, steps 3 and 9).
 *
 * A sheet is worked out whole after every edit, and most of it comes out the
 * same each time. Work handed to ModuleHost.keep, and every line of the sheet
 * (Calculator.evaluate), is done once and recorded: every name it read and what
 * that name held, every series whose members it read, the names it forgot,
 * every variable it stored and what else it did that lasts (its effects). On a
 * later run, the same work (the same key, in the same mode, with what else
 * lasts the same) whose every read gives the same again is not done: what it
 * forgot is forgotten, its effects done and what it stored stored again, the
 * same records, and its answer given. Anything it read that's changed, and it's
 * done again. Work inside work is recorded for both, so a line kept whole holds
 * what the work inside it read.
 *
 * Nothing here knows whose work it is: what's read is seen as every feature
 * reads, through the scopes (Scope.startWatching), what's stored as every
 * feature stores, and what else lasts as the host's effects (Calculator.apply).
 * Work isn't kept if a line in it is worked out by a step that hasn't said it
 * can be (LineStep.keepable), or if it read or stored a function with no key
 * (whose definition can't be told from it: keyFunction). Sources of uncertainty
 * are named by the work they come from (sourceName), so a value with an
 * uncertainty is the same, sources and all, every run.
 */
import { exprText, valueKey } from '../../maths/library/index.ts'
import { cacheCheck } from '../../lru.ts'
import { NAME_KIND, nameAs } from '../../sheet/names.ts'
import type { Variable } from '../../sheet/values.ts'
import type { Recording, Scope } from './scope.ts'

/**
 * What's kept of a piece of work: what it read, as text (see variableKey), the
 * series whose members it read, the names it forgot and what it stored, what
 * else it did that lasts (its effects, the Calculator's to say and do again: a
 * lookup's series set, a module's change to what it holds), its answer, and what
 * modules held after it.
 */
export interface KeptWork {
  readonly reads: ReadonlyMap<string, string>
  /** What it read in scopes around its own where its own isn't around the scope it read in (a call reading where its function was defined): each by how far up, its name and key. */
  readonly above: ReadonlyMap<string, AboveRead>
  readonly series: ReadonlyMap<string, string>
  readonly forgotten: ReadonlySet<string>
  readonly stored: ReadonlyMap<string, Variable>
  readonly effects: readonly unknown[]
  readonly answer: unknown
  /** What every module held after it (Calculator.modulesHeld): the same once it's kept, its changes done again. */
  readonly held: string
}

/** Between the parts of a key (workKey): a character a line can't have. */
const KEY_JOIN = '\u0000'

/** A name read in a scope around the work's, `depth` scopes up (WorkRecording.readAbove). */
export interface AboveRead {
  readonly depth: number
  readonly name: string
  readonly key: string
}

/** A key for work kept between runs (ModuleHost.keep), from what says what it is: the lines it works out, say. */
export const workKey = (...parts: readonly (string | number)[]): string => parts.join(KEY_JOIN)

/** Between a source of uncertainty's work and its count (Calculator.newSource). */
export const SOURCE_JOIN = '\u0002'

/** A series' mean's source of uncertainty, before the series' name: one for every use of the mean (SeriesAggregates). */
export const MEAN_SOURCE = `mean${SOURCE_JOIN}`

/** Two 32-bit hashes' seeds and multipliers (cyrb53's), and the base a hash is written in. */
const HASH = { seeds: [0xdeadbeef, 0x41c6ce57], mix: [2654435761, 1597334677, 2246822507, 3266489909], base: 36 } as const

/**
 * A short name for the work a source of uncertainty comes from: its key
 * hashed (53 bits: two pieces of work a sheet has named alike about once in
 * 10¹⁵ times), so every value with an uncertainty doesn't carry its line's
 * text. The same key, the same name, every run.
 */
export function sourceName(key: string): string {
  let [h1, h2] = HASH.seeds as readonly number[]
  for (let i = 0; i < key.length; i++) {
    const c = key.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, HASH.mix[0])
    h2 = Math.imul(h2 ^ c, HASH.mix[1])
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), HASH.mix[2]) ^ Math.imul(h2 ^ (h2 >>> 13), HASH.mix[3])
  h2 = Math.imul(h2 ^ (h2 >>> 16), HASH.mix[2]) ^ Math.imul(h1 ^ (h1 >>> 13), HASH.mix[3])
  return (2097152 * (h2 >>> 0) + (h1 >>> 0)).toString(HASH.base)
}

/** A series' members as text, to compare. */
export const membersKey = (members: readonly string[]) => members.join(FIELD_JOIN)

/** Text for a name read that wasn't there. */
const ABSENT = '\u0001'
/** Between a record's fields, in its text. */
const FIELD_JOIN = '\u0000'

/**
 * Each function's key, for one that can be told from its definition (a
 * one-line function of the sheet's: sheetFunctions.ts): work that reads it is
 * kept by what it is, as it is by any other variable. What a call reads as it
 * goes (the names its formula uses) is read through the scopes, so recorded as
 * the work's own reads are. A function without one (a function's block, read
 * again at each call by the reader) rules the work that reads it out.
 */
const functionKeys = new WeakMap<object, { readonly key: string; readonly definedIn: Scope<unknown> }>()

/**
 * Give a function a key: text that's the same exactly when everything about
 * what it works out is (keyFunction's callers say what), but where it was
 * defined, `definedIn`: a read of it says how far up from the work's scope that
 * is, as its calls read names there.
 */
export function keyFunction(fn: object, key: string, definedIn: Scope<unknown>): void {
  functionKeys.set(fn, { key, definedIn })
}

/** How many scopes up from `from` a scope is: 0 for itself; undefined if it isn't around it. */
function depthOf(from: Scope<unknown>, scope: Scope<unknown>): number | undefined {
  let depth = 0
  for (let s: Scope<unknown> | undefined = from; s; s = s.parent, depth++) if (s === scope) return depth
  return undefined
}

/** The scope `depth` scopes up from `from`, if there is one. */
function scopeUp(from: Scope<unknown>, depth: number): Scope<unknown> | undefined {
  let s: Scope<unknown> | undefined = from
  for (let d = 0; d < depth && s; d++) s = s.parent
  return s
}

/**
 * A variable as text that's the same exactly when everything kept about it is,
 * or undefined if it can't be kept (a function, unless it has a key and is
 * read, in work whose scope is `read`, around which it was defined: a function
 * stored is the run's own, its calls reading that run's names; a value the
 * library can't write as text). Undefined in, ABSENT out. Its
 * uncertainty is by its sources, each named by the work that made it, so the
 * same every run. Worked out once for each record (a record is never changed).
 */
export function variableKey(v: Variable | undefined, read?: Scope<unknown>): string | undefined {
  if (v === undefined) return ABSENT
  if (typeof v.value === 'function') {
    const fn = read && functionKeys.get(v.value)
    const depth = fn ? depthOf(read, fn.definedIn) : undefined
    return depth === undefined ? undefined : keyOf(v, workKey(fn!.key, depth))
  }
  if (keys.has(v)) return keys.get(v)
  const key = keyOf(v, valueKey(v.value))
  keys.set(v, key)
  return key
}

/** Each record's key, worked out (see variableKey). */
const keys = new WeakMap<Variable, string | undefined>()

/** A record's key, its value's text given. */
function keyOf(v: Variable, value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  // (Its uncertainty by its sources, each named by the work that made it: the same every run.)
  const sources = v.contributions?.size ? [...v.contributions].map(([source, c]) => [source, valueKey(c)]) : undefined
  if (sources?.some(([, c]) => c === undefined)) return undefined
  return [
    value, v.sf, v.uncSf, v.declared, v.notation, v.look, v.shown, v.label, v.symbol, v.percent,
    v.def === undefined ? '' : exprText(v.def), v.agg === undefined ? '' : JSON.stringify(v.agg), sources ? JSON.stringify(sources) : '',
  ].join(FIELD_JOIN)
}

/**
 * The reads and stores of one piece of work, as it's done. Only what's stored in
 * `base`, the scope the work was handed in, lasts: what's set in a scope inside
 * it (a function's call, a nudged input) is gone after. A name read after the
 * work set it, in the scope it's read in or one around it, is the work's own,
 * not something it depends on (a function's parameter is its own only in its
 * call: the sheet's name of the same spelling, read after, is read).
 */
export class WorkRecording implements Recording {
  private readonly base: Scope<unknown>
  readonly reads = new Map<string, string>()
  readonly above = new Map<string, AboveRead>()
  readonly series = new Map<string, string>()
  readonly forgotten = new Set<string>()
  readonly stored = new Map<string, Variable>()
  readonly effects: unknown[] = []
  /** The names the work set (or forgot), by the scope it set them in. */
  private readonly own = new Map<Scope<unknown>, Set<string>>()
  /** The names the work gave a meaning to by its effects (a lookup's series), in every scope: reads of them, and of their members, are its own. */
  private readonly defined = new Set<string>()
  /** Whether it can be kept: nothing it read or stored rules it out. */
  keepable = true
  /** The work it's part of, if any (a line's, around a module's): told of everything it is, so what this depends on, that does. */
  private readonly outer: WorkRecording | undefined

  constructor(base: Scope<unknown>, outer?: WorkRecording) {
    this.base = base
    this.outer = outer
  }

  /** Work kept, stored again in place of doing it, inside this, in `scope`: what it read is read here. (What it stores, this sees stored.) */
  readKept(work: KeptWork, scope: Scope<unknown>): void {
    // (Its reads are as its scope finds them: in another, they'd be found elsewhere.)
    if (scope !== this.base) return this.notKeepable()
    for (const [at, read] of work.above) if (!this.above.has(at)) this.above.set(at, read)
    for (const [name, key] of work.reads) if (!this.reads.has(name) && !this.isOwn(name, this.base)) this.reads.set(name, key)
    for (const [base, members] of work.series) if (!this.series.has(base) && !this.defined.has(base)) this.series.set(base, members)
    this.outer?.readKept(work, scope)
  }

  /** Whether a name read in `scope` is one the work set, there or in a scope around it. */
  private isOwn(name: string, scope: Scope<unknown>): boolean {
    for (let s: Scope<unknown> | undefined = scope; s; s = s.parent) if (this.own.get(s)?.has(name)) return true
    return false
  }

  private setOwn(scope: Scope<unknown>, name: string): void {
    const names = this.own.get(scope)
    if (names) names.add(name)
    else this.own.set(scope, new Set([name]))
  }

  /** Whether a name is one an effect of the work gave a meaning to, or its member (a lookup it set: see effect). */
  private isDefined(name: string): boolean {
    return this.defined.size > 0 && (this.defined.has(name) || this.defined.has(nameAs(name, NAME_KIND.row)?.of ?? name))
  }

  read(name: string, value: unknown, scope: Scope<unknown>, variable: string): void {
    // (A member of a lookup the work set, early[1]: the lookup is its own, so what's read is the variable it is, V[3].)
    if (variable !== name && this.isDefined(name)) return this.read(variable, value, scope, variable)
    if (this.isOwn(name, scope) || this.isDefined(name)) return
    if (!this.isInside(scope)) return this.readAbove(name, value, scope, variable)
    if (this.reads.has(name)) return
    const key = variableKey(value as Variable | undefined, this.base)
    // (What's checked next run is the name as the work's scope finds it. Read in a scope inside it, its own (a
    // call's), something else may be found: a lookup's member is the variable it is, a parameter's x[1] the
    // caller's t[1], and anything else is the work's own, a name its call hides.)
    if (key !== undefined && scope !== this.base && variableKey(this.base.unwatched(name) as Variable | undefined, this.base) !== key) {
      if (variable !== name) return this.read(variable, value, scope, variable)
      this.outer?.read(name, value, scope, variable)
      return
    }
    if (key === undefined) this.keepable = false
    else this.reads.set(name, key)
    this.outer?.read(name, value, scope, variable)
  }

  /**
   * A name read where the work's scope isn't around the scope it's read in (a
   * call reading where its function was defined): kept as read in the first
   * scope around both, by how many up from the work's it is, while what's
   * found there is what was read; otherwise the work isn't kept.
   */
  private readAbove(name: string, value: unknown, scope: Scope<unknown>, variable: string): void {
    let depth = 0
    let at: Scope<unknown> | undefined = this.base
    for (; at && depthOf(scope, at) === undefined; at = at.parent) depth++
    const key = variableKey(value as Variable | undefined, this.base)
    if (!at || key === undefined || variableKey(at.unwatched(name) as Variable | undefined, this.base) !== key) this.keepable = false
    else this.above.set(workKey(depth, name), { depth, name, key })
    this.outer?.read(name, value, scope, variable)
  }

  /** Whether a scope is the work's or one inside it. */
  private isInside(scope: Scope<unknown>): boolean {
    for (let s: Scope<unknown> | undefined = scope; s; s = s.parent) if (s === this.base) return true
    return false
  }

  readSeries(base: string, members: readonly string[]): void {
    if (!this.series.has(base) && !this.defined.has(base)) this.series.set(base, membersKey(members))
    this.outer?.readSeries(base, members)
  }

  set(scope: Scope<unknown>, name: string, value: unknown): void {
    this.setOwn(scope, name)
    this.outer?.set(scope, name, value)
    if (scope !== this.base) return
    if (variableKey(value as Variable) === undefined) this.keepable = false
    this.forgotten.delete(name)
    this.stored.set(name, value as Variable)
  }

  notKeepable(): void {
    this.keepable = false
    this.outer?.notKeepable()
  }

  readAll(): void {
    this.keepable = false
    this.outer?.readAll()
  }

  forgot(scope: Scope<unknown>, name: string): void {
    this.setOwn(scope, name)
    this.outer?.forgot(scope, name)
    // (Forgotten where it lasts: forgotten again when the work is kept, before what it stores is stored.)
    if (scope !== this.base) return
    this.stored.delete(name)
    this.forgotten.add(name)
  }

  /** Something else done that lasts (one of the Calculator's effects), done again when the work is kept. */
  effect(effect: unknown, defines?: readonly string[]): void {
    this.effects.push(effect)
    for (const name of defines ?? []) this.defined.add(name)
    this.outer?.effect(effect, defines)
  }
}

/** Whether everything kept work read, in scope `base`, is as it was: each name as it finds it, and each read around it as found there. */
export function readsHold(work: KeptWork, base: Scope<unknown>): boolean {
  for (const [name, was] of work.reads) if (variableKey(base.get(name) as Variable | undefined, base) !== was) return false
  for (const { depth, name, key } of work.above.values()) {
    const at = scopeUp(base, depth)
    if (!at || variableKey(at.unwatched(name) as Variable | undefined, base) !== key) return false
  }
  return true
}

/** How many pieces of work are kept (each a reaction's members, say: a few records each). */
export const KEPT_SIZE = 5_000

/** Work kept, by its key and mode: least recently used first. */
const kept = new Map<string, KeptWork>()

/** The work kept under `key`, if any (now the most recently used). */
export function keptWork(key: string): KeptWork | undefined {
  const work = kept.get(key)
  if (work) {
    kept.delete(key)
    kept.set(key, work)
  }
  return work
}

/** Keep work under `key`. */
export function keepWork(key: string, work: KeptWork): void {
  kept.delete(key)
  if (kept.size >= KEPT_SIZE) kept.delete(kept.keys().next().value!)
  kept.set(key, work)
}

/** Forget all kept work (for tests). */
export const clearKeptWork = () => kept.clear()

/**
 * Whether kept work is checked, not used: done again each time and compared
 * with what's kept, an error if it differs (PERFORMANCE.md, principle 3). On
 * for a run of the tests that proves keeping changes nothing. The same switch
 * as every cache's (lru.ts), so one run checks them all.
 */
export const keptCheck = cacheCheck
