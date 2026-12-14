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
function editsGiveTheSame(source: string): void {
  const lines = source.split('\n')
  evaluateSheet(source, OPTIONS)
  for (let p = 0; p < PLACES; p++) {
    const at = Math.round((p / Math.max(1, PLACES - 1)) * (lines.length - 1))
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

  it('changes nothing, editing every sheet of the corpus', () => {
    for (const s of corpus()) editsGiveTheSame(s.source)
  })
})
