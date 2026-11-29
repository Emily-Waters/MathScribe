/**
 * Two ways of reading a sheet, run side by side over the whole corpus
 * (sheets.ts), every difference reported: how a step that swaps one way of
 * reading for another shows it changes nothing before it switches (CLAUDE.md:
 * refactors are behaviour-neutral; the design doc's steps 2 and 5).
 *
 *   const differences = sideBySide({ units: statementUnits, old: (s) => …, new: (s) => … })
 *   expect(report(differences)).toBe('')
 *
 * A unit is whatever the two readings are of: a statement (statementUnits), a
 * name in a line, a whole sheet. Each reading gives a value, compared as JSON
 * unless a `same` is given, so a reading returns plain data: an expression's
 * text or shape, a symbol's LaTeX.
 */
import { encode, sheetStatements, splitLines, type Statement } from '../lib/tree/index.ts'
import { corpus, type CorpusSheet } from './sheets.ts'

/** A unit of a sheet to read both ways, and where it is (`line 12`), to find it again. */
export interface Unit<U> {
  readonly at: string
  readonly unit: U
}

/** Where two readings differ: the sheet, the unit, and what each gave. */
export interface Difference<T> {
  readonly sheet: string
  readonly at: string
  readonly old: T
  readonly new: T
}

/** What to compare: each sheet's units, the two readings of a unit, and when two values are the same (as JSON, unless said). */
export interface Comparison<U, T> {
  readonly units: (sheet: CorpusSheet) => readonly Unit<U>[]
  readonly old: (unit: U) => T
  readonly new: (unit: U) => T
  readonly same?: (a: T, b: T) => boolean
  /** The sheets to compare over: the corpus, unless said. */
  readonly sheets?: readonly CorpusSheet[]
}

/** A reading's value, or the error it threw, as a value of its own: a reading that throws where the other doesn't is a difference too. */
const settled = <T>(read: () => T): T | { thrown: string } => {
  try {
    return read()
  } catch (e) {
    return { thrown: e instanceof Error ? e.message : String(e) }
  }
}

const asJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Whether a reading threw (settled's stand-in for its value). */
const threw = (v: unknown): v is { thrown: string } => typeof v === 'object' && v !== null && 'thrown' in v

/** Every place the two readings differ, over every unit of every sheet. */
export function sideBySide<U, T>(comparison: Comparison<U, T>): Difference<T | { thrown: string }>[] {
  const same = (comparison.same ?? asJson) as (a: unknown, b: unknown) => boolean
  const out: Difference<T | { thrown: string }>[] = []
  for (const sheet of comparison.sheets ?? corpus()) {
    for (const { at, unit } of comparison.units(sheet)) {
      const before = settled(() => comparison.old(unit))
      const after = settled(() => comparison.new(unit))
      // (Two throws are the same only if they say the same.)
      const agree = threw(before) || threw(after) ? asJson(before, after) : same(before, after)
      if (!agree) out.push({ sheet: sheet.name, at, old: before, new: after })
    }
  }
  return out
}

/** How many differences a report lists in full; the rest are counted. */
const REPORTED = 20

/** Differences as text, one to a few lines each, for a failing test: empty when there are none. */
export function report<T>(differences: readonly Difference<T>[]): string {
  const shown = differences.slice(0, REPORTED).map((d) =>
    `${d.sheet}, ${d.at}:\n  old: ${JSON.stringify(d.old)}\n  new: ${JSON.stringify(d.new)}`)
  const more = differences.length - shown.length
  return [...shown, ...(more > 0 ? [`… and ${more} more`] : [])].join('\n')
}

/** A sheet's statements, each a unit, at the line it starts on (from 1). */
export function statementUnits(sheet: CorpusSheet): Unit<Statement>[] {
  const lineAt = (offset: number) => splitLines(sheet.source.slice(0, offset)).length
  return sheetStatements(encode(sheet.source).body).map(({ statement, starts }) => ({ at: `line ${lineAt(starts[0])}`, unit: statement }))
}

/**
 * Copies of a sheet cut short, as it is while being typed: at `count` places
 * spread over its text (the same places each run), each copy the text up to there.
 */
export function truncations(sheet: CorpusSheet, count: number): CorpusSheet[] {
  const { source } = sheet
  if (!source.length) return []
  return Array.from({ length: count }, (_, i) => {
    const at = Math.max(1, Math.round(((i + 1) * source.length) / (count + 1)))
    return { name: `${sheet.name} (cut at ${at})`, source: source.slice(0, at) }
  })
}
