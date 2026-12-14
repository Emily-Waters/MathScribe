/**
 * The benchmark's history: a step's timings recorded in history/progress.txt,
 * a MathScribe sheet that plots them. Each kind of time is a CSV imported in
 * the sheet (its rows under its `@import(…)` line), a column a benchmark
 * sheet, a row a step of PERFORMANCE.md's plan; recording a step again
 * replaces its row, and a sheet new to the benchmark adds a column (its
 * earlier steps left empty).
 */
import { join, resolve } from 'node:path'

/** The history sheet. */
export const HISTORY_SHEET = join(resolve(import.meta.dirname), 'history', 'progress.txt')

/** What the benchmark gives for each sheet that the history keeps. */
export interface Timed {
  warm: number
  edits: { end: number }
}

/** Each kind of time the history keeps: the import it's in (its name and file), and the time from a sheet's results. */
const KINDS = [
  { name: 'warm', file: 'warm.csv', time: (t: Timed) => t.warm },
  { name: 'typing', file: 'typing.csv', time: (t: Timed) => t.edits.end },
] as const

/** A data row's indent under its import, as the editor writes it. */
const INDENT = '    '
/** Between a CSV's cells. */
const CELL = ', '
/** The column of a row's step. */
const STEP = 'step'
/** Each time's unit, in its column's header. */
const UNIT = ' (ms)'
/** Decimal places a time is kept to. */
const PLACES = 1

/** The history sheet's text with `step`'s times from `results` (by sheet name) in each import's rows. */
export function recorded(text: string, step: number, results: Readonly<Record<string, Timed>>): string {
  const lines = text.split('\n')
  for (const kind of KINDS) {
    const opener = `${kind.name} = @import("${kind.file}")`
    const at = lines.findIndex((l) => l.trim() === opener)
    if (at < 0) throw new Error(`${HISTORY_SHEET} has no line ${opener}`)
    let end = at + 1
    while (end < lines.length && lines[end].startsWith(INDENT) && lines[end].trim()) end++
    const [header, ...rows] = lines.slice(at + 1, end).map((l) => l.trim().split(CELL.trim()).map((c) => c.trim()))
    const columns = header ? header.slice(1).map((h) => h.replace(UNIT, '')) : []
    for (const name of Object.keys(results)) if (!columns.includes(name)) columns.push(name)
    const byStep = new Map(rows.map((r) => [Number(r[0]), r.slice(1)]))
    // (A row as its header has it; a column added since, empty.)
    const table = new Map([...byStep].map(([s, cells]) => [s, columns.map((_, i) => cells[i] ?? '')]))
    // (A sheet not in these results, PERF_ONLY leaving it out, keeps what the step had.)
    const had = table.get(step)
    table.set(step, columns.map((name, i) => (results[name] ? kind.time(results[name]).toFixed(PLACES) : had?.[i] ?? '')))
    const written = [
      [STEP, ...columns.map((c) => c + UNIT)].join(CELL),
      ...[...table].sort((a, b) => a[0] - b[0]).map(([s, cells]) => [String(s), ...cells].join(CELL)),
    ].map((l) => INDENT + l)
    lines.splice(at + 1, end - at - 1, ...written)
  }
  return lines.join('\n')
}
