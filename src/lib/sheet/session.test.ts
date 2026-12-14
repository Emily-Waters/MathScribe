/**
 * A sheet evaluated as it's edited (SheetSession): each evaluation, continued
 * from a paused reading where it can be, gives what reading the sheet from the
 * top gives. Every sheet of the corpus is typed into, at its top, middle and end
 * (the long ones at more places): a line put in, its value changed, a line of
 * the sheet's changed, and taken out again.
 */
import { describe, expect, it } from 'vitest'
import { SheetSession, evaluateSheet, type Sheet } from './document.ts'
import { OPTIONS } from '../../test/helpers.ts'
import { corpus } from '../../test/sheets.ts'
import { sheetTree } from '../reading/sheetReader.ts'

/** A whole sheet takes seconds, more with the rest of the suite running beside it. */
const WHOLE_SHEET_TIMEOUT_MS = 120_000
/** The sheets typed into at more places: the long ones, first in the corpus. */
const LONG_SHEETS = 4
/** How many places a long sheet is typed into. */
const LONG_PLACES = 8

/** The line typed in, its value the edit's number. */
const typed = (n: number) => `resumed_x = ${(1 + n / 100).toFixed(2)} m`

/** The blocks as text, to compare. */
const shown = (sheet: Sheet) => JSON.stringify(sheet.blocks)

/** The sheets typing at line `at` makes, one after another. */
function edits(lines: readonly string[], at: number): string[] {
  const put = (line: string) => [...lines.slice(0, at), line, ...lines.slice(at)].join('\n')
  const changed = at < lines.length ? [...lines.slice(0, at), `${lines[at]} `, ...lines.slice(at + 1)].join('\n') : undefined
  return [put(typed(1)), put(typed(2)), put(typed(3)), lines.join('\n'), ...(changed ? [changed, lines.join('\n')] : [])]
}

/**
 * Each sheet the edits make, evaluated by the session (prepared between, as the
 * app does: `stop` stopping it partway), is the sheet read from the top. How
 * many were continued.
 */
function typesInto(source: string, places: number, stop?: () => boolean): number {
  const lines = source.split('\n')
  let continued = 0
  for (let p = 0; p < places; p++) {
    const at = Math.round((p / Math.max(1, places - 1)) * lines.length)
    const session = new SheetSession()
    session.evaluate(source, OPTIONS)
    for (const text of edits(lines, at)) {
      // (Prepared to where the edit is; or, with `stop`, only partway there.)
      if (stop) session.prepare(stop)
      else session.prepare()
      const continues = session['paused']?.continuesWith(sheetTree(text)) ?? false
      expect(shown(session.evaluate(text, OPTIONS)), `typing at line ${at + 1}`).toBe(shown(evaluateSheet(text, OPTIONS)))
      if (continues) continued++
    }
  }
  return continued
}

describe('a sheet evaluated as it is edited', { timeout: WHOLE_SHEET_TIMEOUT_MS }, () => {
  const sheets = corpus()

  it('gives what reading from the top gives, typing into the long sheets', () => {
    let continued = 0
    for (const s of sheets.slice(0, LONG_SHEETS)) continued += typesInto(s.source, LONG_PLACES)
    // (Most of them are continued: else this tests nothing.)
    expect(continued).toBeGreaterThan(LONG_SHEETS * LONG_PLACES)
  })

  it('gives what reading from the top gives, typing into every sheet', () => {
    for (const s of sheets.slice(LONG_SHEETS)) typesInto(s.source, 3)
  })

  it('continues a reading paused on its way there', () => {
    let items = 0
    let continued = 0
    for (const s of sheets.slice(0, LONG_SHEETS)) continued += typesInto(s.source, 3, () => ++items % 5 === 0)
    expect(continued).toBeGreaterThan(LONG_SHEETS)
  })
})
