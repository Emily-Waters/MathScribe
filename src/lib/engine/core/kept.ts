/**
 * Work kept between runs, by what it read (PERFORMANCE.md, step 3).
 *
 * A sheet is worked out whole after every edit, and much of what a module works
 * out behind the scenes (a reaction's members, each as a line of its own) comes
 * out the same each time. Work handed to ModuleHost.keep is done once and
 * recorded: every name it read and what that name held, and every variable it
 * stored. On a later run, the same work (the same key, in the same mode) whose
 * every read gives the same again is not done: what it stored is stored again,
 * the same records, and its answer given. Anything it read that's changed, and
 * it's done again.
 *
 * Nothing here knows whose work it is: what's read is seen as every feature
 * reads, through the scopes (Scope.startWatching), and what's stored as every
 * feature stores. Work is kept only if storing was all it did that lasts (see
 * Calculator.keep), and nothing it read or stored carries an uncertainty (whose
 * sources are numbered afresh each run) or is a function (whose definition
 * can't be told from it, unless it has a key: keyFunction).
 */
import { exprText, valueKey } from '../../maths/library/index.ts'
import { cacheCheck } from '../../lru.ts'
import type { Variable } from '../../sheet/values.ts'
import type { Recording, Scope } from './scope.ts'

/** What's kept of a piece of work: what it read, as text (see variableKey), the series whose members it read, what it stored, and its answer. */
export interface KeptWork {
  readonly reads: ReadonlyMap<string, string>
  readonly series: ReadonlyMap<string, string>
  readonly stored: ReadonlyMap<string, Variable>
  readonly answer: unknown
}

/** Between the parts of a key (workKey): a character a line can't have. */
const KEY_JOIN = '\u0000'

/** A key for work kept between runs (ModuleHost.keep), from what says what it is: the lines it works out, say. */
export const workKey = (...parts: readonly (string | number)[]): string => parts.join(KEY_JOIN)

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
const functionKeys = new WeakMap<object, string>()

/** Give a function a key: text that's the same exactly when everything about what it works out is (keyFunction's callers say what). */
export function keyFunction(fn: object, key: string): void {
  functionKeys.set(fn, key)
}

/**
 * A variable as text that's the same exactly when everything kept about it is,
 * or undefined if it can't be kept (an uncertainty: its sources are numbered
 * afresh each run; a function, unless `read` and it has a key: a function
 * stored is the run's own, its calls reading that run's names). Undefined in,
 * ABSENT out.
 */
export function variableKey(v: Variable | undefined, read = false): string | undefined {
  if (v === undefined) return ABSENT
  if (v.contributions?.size) return undefined
  const value = typeof v.value === 'function' ? (read ? functionKeys.get(v.value) : undefined) : valueKey(v.value)
  if (value === undefined) return undefined
  return [
    value, v.sf, v.uncSf, v.declared, v.notation, v.look, v.shown, v.label, v.symbol, v.percent,
    v.def === undefined ? '' : exprText(v.def), v.agg === undefined ? '' : JSON.stringify(v.agg),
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
  readonly series = new Map<string, string>()
  readonly stored = new Map<string, Variable>()
  /** The names the work set (or forgot), by the scope it set them in. */
  private readonly own = new Map<Scope<unknown>, Set<string>>()
  /** Whether it can be kept: nothing it read or stored rules it out. */
  keepable = true

  constructor(base: Scope<unknown>) {
    this.base = base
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

  read(name: string, value: unknown, scope: Scope<unknown>): void {
    if (this.reads.has(name) || this.isOwn(name, scope)) return
    const key = variableKey(value as Variable | undefined, true)
    // (Read where the work's scope isn't around it, a function's call reading where the function was defined: what's
    // checked next run is the name as the work's scope finds it, so it's kept only if that's what was read.)
    if (key === undefined || (!this.isInside(scope) && variableKey(this.base.unwatched(name) as Variable | undefined, true) !== key)) this.keepable = false
    else this.reads.set(name, key)
  }

  /** Whether a scope is the work's or one inside it. */
  private isInside(scope: Scope<unknown>): boolean {
    for (let s: Scope<unknown> | undefined = scope; s; s = s.parent) if (s === this.base) return true
    return false
  }

  readSeries(base: string, members: readonly string[]): void {
    if (!this.series.has(base)) this.series.set(base, membersKey(members))
  }

  set(scope: Scope<unknown>, name: string, value: unknown): void {
    this.setOwn(scope, name)
    if (scope !== this.base) return
    if (variableKey(value as Variable) === undefined) this.keepable = false
    this.stored.set(name, value as Variable)
  }

  readAll(): void {
    this.keepable = false
  }

  forgot(scope: Scope<unknown>, name: string): void {
    this.setOwn(scope, name)
    // (Forgetting something that lasts isn't storing it: what kept work does again is only storing.)
    if (scope === this.base) this.keepable = false
  }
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
