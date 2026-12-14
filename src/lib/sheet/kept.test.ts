/**
 * What's kept between runs (lines, and modules' work: kept.ts, PERFORMANCE.md
 * steps 3 and 9) changes nothing: each sheet, edited one way and another after
 * being worked out, gives with what's kept what it gives worked out afresh
 * (every kept piece of work done again, and checked against what was kept:
 * cacheCheck). A module's state a line changes, and a kept line skips, shows
 * here as a later line that differs.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { evaluateSheet, type Sheet } from './document.ts'
import { OPTIONS } from '../../test/helpers.ts'
import { corpus } from '../../test/sheets.ts'
import { cacheCheck } from '../lru.ts'

/** A whole sheet takes seconds, more with the rest of the suite running beside it. */
const WHOLE_SHEET_TIMEOUT_MS = 240_000

/** The benchmark's and the visual check's sheets: long, and every module's. */
const LONG = import.meta.glob<string>(['../../../performance/*.txt', '../../../visual/*.txt'], { query: '?raw', import: 'default', eager: true })

/**
 * Short sheets, each of a way one line depends on another that a line kept must
 * see: edited at every line.
 */
const SMALL: Record<string, string> = {
  'a function given a series': ['t = [1 s, 2 s, 3 s]', 'x = [2 m, 4 m, 7 m]', 'slope(a, b) = [(a - a.avg)(b - b.avg)].sum / [(a - a.avg)^2].sum', 'v = slope(t, x)', 'v2 = slope(t, x)'].join('\n'),
  'a block function': ['k = 3', 'f(x) = {', '  y = x * k', '  return y + 1', '}', 'f(2)', '@hidden {', '  f(2)', '}', 'f(2)'].join('\n'),
  'a function called in a block': ['k = 2', 'g(x) = x + k', 'w = g(1)', '@scope(Box) {', '  k = 5', '  w = g(1)', '}', 'w = g(1)'].join('\n'),
  'a condition': ['t = [1 s, 2 s, 3 s, 4 s]', 'V = [9 V, 8 V, 7 V, 6 V]', 'early = V[t < 3 s]', 'm = early.avg', 'late = V[t >= 3 s]', 'n = late.sum'].join('\n'),
  'amounts of a reaction': ['r = @chem.reaction({2 H2 + O2 -> 2 H2O})', 'r.H2.m = 4.0 g', 'x = r.H2O.m', 'r.O2.m = 40.0 g', 'y = r.H2O.m', 'w = @chem.substance({H2O})', 'w.m = 9.0 g', 'z = w.n'].join('\n'),
}

/** How many places each sheet is edited at. */
const PLACES = 4

/** The blocks as plain data, to compare. */
const shown = (sheet: Sheet) => JSON.parse(JSON.stringify(sheet.blocks)) as unknown

/** A digit in a line, to change. */
const DIGIT = /\d/

/** The sheets editing line `at` makes, one after another: a number in it changed and back, a line put in above it and taken out, it taken out and put back. */
function edits(lines: readonly string[], at: number): string[] {
  const line = lines[at] ?? ''
  const digit = DIGIT.exec(line)
  const changed = digit ? `${line.slice(0, digit.index)}${(Number(digit[0]) + 1) % 10}${line.slice(digit.index + 1)}` : `${line} `
  const sheet = (...middle: string[]) => [...lines.slice(0, at), ...middle, ...lines.slice(at + 1)].join('\n')
  return [sheet(changed), sheet(line), sheet('kept_x = 2.0 m', line), sheet(), sheet(line), sheet(changed)]
}

/** Each sheet the edits make gives, with what's kept, what it gives worked out afresh. */
function editsGiveTheSame(source: string, places = PLACES): void {
  const lines = source.split('\n')
  evaluateSheet(source, OPTIONS)
  for (let p = 0; p < places; p++) {
    const at = Math.round((p / Math.max(1, places - 1)) * (lines.length - 1))
    for (const text of edits(lines, at)) {
      const kept = shown(evaluateSheet(text, OPTIONS))
      cacheCheck.on = true
      try {
        expect(kept, `editing line ${at + 1}`).toEqual(shown(evaluateSheet(text, OPTIONS)))
      } finally {
        cacheCheck.on = false
      }
    }
  }
}

describe('what is kept between runs', { timeout: WHOLE_SHEET_TIMEOUT_MS }, () => {
  afterEach(() => {
    cacheCheck.on = false
  })

  it.each(Object.entries(LONG))('changes nothing, editing %s', (_name, source) => editsGiveTheSame(source))

  it.each(Object.entries(SMALL))('changes nothing, editing every line of %s', (_name, source) => editsGiveTheSame(source, source.split('\n').length))

  it('changes nothing, editing every sheet of the corpus', () => {
    for (const s of corpus()) editsGiveTheSame(s.source)
  })
})
