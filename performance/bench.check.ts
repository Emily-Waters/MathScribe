/**
 * The benchmark: each sheet in this folder worked out as the app works it out
 * (evaluateSheetTimed, the default options), timed, and its whole output kept,
 * so a change can be compared with a run before it, in time and in what it
 * gives. It isn't one of the tests (`npm test` doesn't run it): run it with
 * `npm run perf`. See PERFORMANCE.md ("Measuring").
 *
 * For each sheet it gives:
 *   cold     the first run, with every cache empty (the first sheet's includes loading)
 *   warm     a run again of the same text (the median of PERF_RUNS)
 *   top, middle, end
 *            a run after an edit near the top, the middle or the end: a line
 *            `bench_edit = …` put there, its value changed for each run, as typing would
 *            (as the app works it out, a SheetSession continuing a reading paused above it)
 *   idle     what's done between edits, while the app is idle: the reading paused above
 *            the edit (SheetSession.prepare), at the end (the median of PERF_RUNS)
 *   problems the lines with an error or a warning (a benchmark sheet should have none)
 * and saves to out/<name>.json, with each sheet's whole output (LaTeX, Word,
 * each line's result) in out/<name>/, compared with out/<compare>.json if there is one.
 *
 * Settings, by environment variable (PowerShell: `$env:PERF_SAVE = 'before'; npm run perf`):
 *   PERF_SAVE      the name saved under (default: latest)
 *   PERF_COMPARE   the name compared with (default: baseline)
 *   PERF_RUNS      runs timed for each figure (default: 5)
 *   PERF_ONLY      sheets to run, by name, separated by commas (default: every one)
 *   PERF_PROFILE   1: a CPU profile of the warm runs too, summed up in out/<name>/<sheet>.profile.txt
 *   PERF_RECORD    a step's number in PERFORMANCE.md: its times kept in the history sheet,
 *                  history/progress.txt (history.ts), replacing the step's if it has them
 *   PERF_FROM      with PERF_RECORD: record a run saved before, by its name, without timing again
 */
import { expect, it } from 'vitest'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Session } from 'node:inspector/promises'
import { DEFAULT_CALC_OPTIONS } from '../src/config.ts'
import { SheetSession, evaluateSheet, evaluateSheetTimed } from '../src/lib/sheet/document.ts'
import { collectDiagnostics } from '../src/lib/sheet/sheetIndex.ts'
import { DEFAULT_LATEX_OPTIONS, toLatexDocument } from '../src/lib/output/latex.ts'
import { docxParts } from '../src/lib/output/docx.ts'
import type { Block } from '../src/lib/sheet/blocks.ts'
import { lines as sheetLines } from '../src/test/helpers.ts'
import { HISTORY_SHEET, recorded } from './history.ts'

const HERE = resolve(import.meta.dirname)
const OUT = join(HERE, 'out')
const SHEET_EXTENSION = '.txt'

const SAVE = process.env.PERF_SAVE || 'latest'
const COMPARE = process.env.PERF_COMPARE || 'baseline'
const RUNS = Number(process.env.PERF_RUNS || 5)
const ONLY = (process.env.PERF_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean)
const PROFILE = process.env.PERF_PROFILE === '1'
const RECORD = process.env.PERF_RECORD ? Number(process.env.PERF_RECORD) : undefined
const FROM = process.env.PERF_FROM

/** Keep a step's times in the history sheet, if PERF_RECORD names one. */
function recordStep(results: Results): void {
  if (RECORD === undefined) return
  if (!Number.isFinite(RECORD)) throw new Error(`PERF_RECORD is a step's number, not ${process.env.PERF_RECORD}`)
  writeFileSync(HISTORY_SHEET, recorded(readFileSync(HISTORY_SHEET, 'utf8'), RECORD, results))
  console.log(`Recorded as step ${RECORD} in ${HISTORY_SHEET}.`)
}

// (Recording a run saved before: nothing timed.)
if (FROM !== undefined) {
  it('records a saved run', () => {
    if (RECORD === undefined) throw new Error('PERF_FROM records a saved run: give PERF_RECORD its step too')
    recordStep(JSON.parse(readFileSync(join(OUT, `${FROM}.json`), 'utf8')))
  })
}

/** Where an edit is put, as a fraction of the way down the sheet. */
const EDITS = { top: 0, middle: 0.5, end: 1 } as const
type EditAt = keyof typeof EDITS

/** The line an edit puts in, with a value that changes with each run. */
const editLine = (run: number) => `bench_edit = ${(1 + run / 100).toFixed(2)} m`

/** The date the Word output is made with, so it's the same each run. */
const OUTPUT_DATE = new Date(2026, 0, 1)

/** How often the profiler samples, in microseconds. */
const PROFILE_INTERVAL_US = 100
/** How many functions a profile's summary lists. */
const PROFILE_TOP = 40

interface SheetResult {
  lines: number
  cold: number
  warm: number
  edits: Record<EditAt, number>
  /** What's done between edits at the end, while the app is idle (none in runs before step 4). */
  idle?: number
  problems: number
  /** The whole output's fingerprint: the same output gives the same one. */
  output: string
}
type Results = Record<string, SheetResult>

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

/** Time `run` RUNS times, its argument the run's number: the median, in ms. (`between`, before each, timed apart: its times.) */
function timed(run: (i: number) => void, between?: () => void, betweenTimes: number[] = []): number {
  const times: number[] = []
  for (let i = 0; i < RUNS; i++) {
    if (between) {
      const before = performance.now()
      between()
      betweenTimes.push(performance.now() - before)
    }
    const started = performance.now()
    run(i)
    times.push(performance.now() - started)
  }
  return median(times)
}

/**
 * The lines an edit can go before: outside every block and bracket (a line
 * between a block's braces, or a series' rows, isn't one). Counted by the
 * brackets on each line: a species or a string has both of its braces on one.
 */
function editableLines(lines: string[]): number[] {
  const out: number[] = []
  let depth = 0
  lines.forEach((line, i) => {
    if (depth === 0) out.push(i)
    for (const c of line) {
      if (c === '{' || c === '[') depth++
      else if (c === '}' || c === ']') depth = Math.max(0, depth - 1)
    }
  })
  out.push(lines.length)
  return out
}

/** The sheet with a line put in before the editable line nearest `at` of the way down. */
function editedAt(lines: string[], at: number): (run: number) => string {
  const editable = editableLines(lines)
  const target = at * lines.length
  const before = editable.reduce((best, i) => (Math.abs(i - target) < Math.abs(best - target) ? i : best), editable[0])
  const head = lines.slice(0, before).join('\n')
  const tail = lines.slice(before).join('\n')
  return (run) => [head, editLine(run), tail].filter((part, i) => i === 1 || part !== '').join('\n')
}

/**
 * The whole output: the LaTeX document, the Word document's text, and each
 * line's result as the tests list them (its LaTeX, error, warning and message).
 */
function wholeOutput(source: string, blocks: Block[]): string {
  return [
    toLatexDocument(blocks, DEFAULT_LATEX_OPTIONS),
    '---- word ----',
    docxParts(blocks, DEFAULT_LATEX_OPTIONS, OUTPUT_DATE)['word/document.xml'],
    '---- lines ----',
    ...sheetLines(source, DEFAULT_CALC_OPTIONS).map((l) => `${l.line}: ${l.tex} | ${l.error ?? ''} | ${l.warning ?? ''} | ${l.info ?? ''}`),
  ].join('\n')
}

/** The blocks' LaTeX and Word documents. */
const blocksOutput = (blocks: Block[]) =>
  [toLatexDocument(blocks, DEFAULT_LATEX_OPTIONS), docxParts(blocks, DEFAULT_LATEX_OPTIONS, OUTPUT_DATE)['word/document.xml']].join('\n')

/** A short fingerprint of text (FNV-1a, 32 bits, as hex). */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193)
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** A CPU profile summed up: self time by file and by function, per run. */
function profileSummary(profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; children?: number[] }[]; samples: number[]; timeDeltas: number[] }): string {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]))
  const self = new Map<string, number>()
  const selfFile = new Map<string, number>()
  const short = (url: string) => url.slice(Math.max(url.indexOf('/src/'), url.indexOf('/node_modules/')) + 1)
  profile.samples.forEach((id, i) => {
    const frame = byId.get(id)!.callFrame
    const us = profile.timeDeltas[i] ?? 0
    const fn = `${frame.functionName || '(anonymous)'} ${short(frame.url)}:${frame.lineNumber + 1}`
    self.set(fn, (self.get(fn) ?? 0) + us)
    const file = short(frame.url) || frame.functionName
    selfFile.set(file, (selfFile.get(file) ?? 0) + us)
  })
  const listed = (title: string, m: Map<string, number>, n: number) => [title, ...[...m].sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([k, us]) => `${(us / 1000 / RUNS).toFixed(1).padStart(8)} ms  ${k}`), '']
  return [...listed('Self time by file, per run', selfFile, 25), ...listed('Self time by function, per run', self, PROFILE_TOP)].join('\n')
}

/** A change in ms, and as a percentage of what it was. */
function change(before: number, after: number): string {
  const pct = before > 0 ? ((after - before) / before) * 100 : 0
  return `${after.toFixed(1)} (${pct >= 0 ? '+' : ''}${pct.toFixed(0)}%)`
}

it.skipIf(FROM !== undefined)('times each sheet', async () => {
  const sheets = readdirSync(HERE).filter((f) => f.endsWith(SHEET_EXTENSION)).map((f) => f.slice(0, -SHEET_EXTENSION.length))
    .filter((name) => !ONLY.length || ONLY.includes(name)).sort()
  const saveDir = join(OUT, SAVE)
  mkdirSync(saveDir, { recursive: true })
  const session = new Session()
  if (PROFILE) {
    session.connect()
    await session.post('Profiler.enable')
    await session.post('Profiler.setSamplingInterval', { interval: PROFILE_INTERVAL_US })
  }

  const results: Results = {}
  for (const name of sheets) {
    const source = readFileSync(join(HERE, name + SHEET_EXTENSION), 'utf8')
    const lines = source.split('\n')
    const run = (text: string) => evaluateSheetTimed(text, DEFAULT_CALC_OPTIONS)

    const { sheet, ms: cold } = run(source)
    const output = wholeOutput(source, sheet.blocks)
    writeFileSync(join(saveDir, `${name}.out.txt`), output)
    const diagnostics = collectDiagnostics(sheet.blocks)
    const problems = diagnostics.size
    writeFileSync(join(saveDir, `${name}.problems.txt`), [...diagnostics].map(([line, d]) => `${line}: ${d.kind}: ${d.message}`).join('\n') + '\n')

    if (PROFILE) await session.post('Profiler.start')
    const warm = timed(() => run(source))
    if (PROFILE) {
      const { profile } = await session.post('Profiler.stop')
      writeFileSync(join(saveDir, `${name}.profile.txt`), profileSummary(profile as never))
    }

    const edits = {} as Record<EditAt, number>
    let idle = 0
    for (const [at, fraction] of Object.entries(EDITS) as [EditAt, number][]) {
      const edited = editedAt(lines, fraction)
      // As the app works it out: a session, given the sheet, then each edit, prepared between them while idle.
      const sheetSession = new SheetSession()
      sheetSession.evaluate(source, DEFAULT_CALC_OPTIONS)
      const editRun = (text: string) => evaluateSheetTimed(text, DEFAULT_CALC_OPTIONS, sheetSession)
      // (Once first, so the line's own reading is cached, as it would be after its first key; and to
      // check the edit went where it can: a sheet with more problems for it would time something else.)
      const first = collectDiagnostics(editRun(edited(RUNS)).sheet.blocks).size
      expect(first, `${name}: the edit at the ${at} gives problems the sheet doesn't have`).toBe(problems)
      const idleTimes: number[] = []
      let last: Block[] = []
      edits[at] = timed((i) => (last = editRun(edited(i)).sheet.blocks), () => sheetSession.prepare(), idleTimes)
      if (at === 'end') idle = median(idleTimes)
      // (What the session gave for the last edit is what reading it from the top gives.)
      const whole = evaluateSheet(edited(RUNS - 1), DEFAULT_CALC_OPTIONS).blocks
      expect(blocksOutput(last), `${name}: the edit at the ${at}, as the session works it out`).toBe(blocksOutput(whole))
    }
    results[name] = { lines: lines.length, cold, warm, edits, idle, problems, output: fingerprint(output) }
  }
  if (PROFILE) session.disconnect()
  writeFileSync(join(OUT, `${SAVE}.json`), JSON.stringify(results, null, 2) + '\n')
  recordStep(results)

  // The table, compared with an earlier run if there is one.
  const comparePath = join(OUT, `${COMPARE}.json`)
  const before: Results | undefined = COMPARE !== SAVE && existsSync(comparePath) ? JSON.parse(readFileSync(comparePath, 'utf8')) : undefined
  const header = ['sheet', 'lines', 'cold', 'warm', 'top', 'middle', 'end', 'idle', 'problems', 'output']
  const rows = Object.entries(results).map(([name, r]) => {
    const was = before?.[name]
    const ms = (now: number, then?: number) => (then === undefined ? now.toFixed(1) : change(then, now))
    return [
      name, String(r.lines), r.cold.toFixed(0), ms(r.warm, was?.warm),
      ms(r.edits.top, was?.edits.top), ms(r.edits.middle, was?.edits.middle), ms(r.edits.end, was?.edits.end),
      r.idle === undefined ? '' : ms(r.idle, was?.idle),
      String(r.problems), !was ? r.output : was.output === r.output ? 'same' : `CHANGED (${was.output} → ${r.output})`,
    ]
  })
  const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)))
  const table = [header, ...rows].map((r) => r.map((cell, i) => cell.padEnd(widths[i])).join('  ')).join('\n')
  const said = [
    `Saved as ${SAVE}${before ? `, compared with ${COMPARE}` : ''} (times in ms, the median of ${RUNS} runs).`,
    table,
    ...(before ? [`(A changed output: compare out/${COMPARE}/<sheet>.out.txt with out/${SAVE}/<sheet>.out.txt.)`] : []),
  ].join('\n')
  writeFileSync(join(OUT, `${SAVE}.txt`), said + '\n')
  console.log('\n' + said)
})
