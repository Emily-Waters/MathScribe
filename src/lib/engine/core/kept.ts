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
 * can't be told from it).
 */
import { exprText, valueKey } from '../../maths/library/index.ts'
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
 * A variable as text that's the same exactly when everything kept about it is,
 * or undefined if it can't be kept (an uncertainty: its sources are numbered
 * afresh each run; a function). Undefined in, ABSENT out.
 */
export function variableKey(v: Variable | undefined): string | undefined {
  if (v === undefined) return ABSENT
  if (v.contributions?.size) return undefined
  const value = valueKey(v.value)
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
 * work set it is the work's own, not something it depends on.
 */
export class WorkRecording implements Recording {
  private readonly base: Scope<unknown>
  readonly reads = new Map<string, string>()
  readonly series = new Map<string, string>()
  readonly stored = new Map<string, Variable>()
  private readonly own = new Set<string>()
  /** Whether it can be kept: nothing it read or stored rules it out. */
  keepable = true

  constructor(base: Scope<unknown>) {
    this.base = base
  }

  read(name: string, value: unknown): void {
    if (this.own.has(name) || this.reads.has(name)) return
    const key = variableKey(value as Variable | undefined)
    if (key === undefined) this.keepable = false
    else this.reads.set(name, key)
  }

  readSeries(base: string, members: readonly string[]): void {
    if (!this.series.has(base)) this.series.set(base, membersKey(members))
  }

  set(scope: Scope<unknown>, name: string, value: unknown): void {
    this.own.add(name)
    if (scope !== this.base) return
    if (variableKey(value as Variable) === undefined) this.keepable = false
    this.stored.set(name, value as Variable)
  }

  readAll(): void {
    this.keepable = false
  }

  forgot(scope: Scope<unknown>, name: string): void {
    this.own.add(name)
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
 * for a run of the tests that proves keeping changes nothing.
 */
export const keptCheck = { on: false }
