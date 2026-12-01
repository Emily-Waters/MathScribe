/**
 * Golden tests: whole sheets whose complete output is recorded in
 * __snapshots__/golden.test.ts.snap and compared on every run. If a change
 * alters the output on purpose, check the difference, then update the
 * recording with `npx vitest run -u`.
 */
import { describe, expect, it } from 'vitest'
import { languageTopics } from './engine/index.ts'
import { treeExamples } from './language/tree.ts'
import { SAMPLE } from './content/sample.ts'
import { toLatexDocument } from './output/latex.ts'
import { lines, readable, sheet } from '../test/helpers.ts'
import { BEHAVIOURS, ORBITALS } from '../test/sheets.ts'

/** Each line's output as readable text, with any error, warning or note. */
function render(source: string): string {
  return lines(source).map((l) => [
    `${l.line}: ${readable(l.tex)}`,
    ...(l.trace ?? []).map((t) => `     ↳ ${readable(t.tex)}`),
    l.error && `     ERROR ${l.error}`,
    l.warning && `     WARNING ${l.warning}`,
    l.info && `     INFO ${l.info}`,
  ].filter(Boolean).join('\n')).join('\n')
}


/** A whole sheet takes seconds, more with the rest of the suite running beside it: more than a test's usual 5 s. */
const WHOLE_SHEET_TIMEOUT_MS = 30_000

describe('golden sheets', { timeout: WHOLE_SHEET_TIMEOUT_MS }, () => {
  it('hydrogen orbitals', () => {
    expect(render(ORBITALS)).toMatchSnapshot()
  })

  it('the sample sheet', () => {
    expect(render(SAMPLE)).toMatchSnapshot()
  })

  it('the sample sheet’s LaTeX export', () => {
    expect(toLatexDocument(sheet(SAMPLE).blocks)).toMatchSnapshot()
  })

  // (What MathScribe should do, part by part, each line saying what to expect: test/behaviours.txt. Its errors
  // are on purpose, the last part's, each explaining itself.)
  it('behaviours', () => {
    expect(render(BEHAVIOURS)).toMatchSnapshot()
  })

  it('behaviours’ LaTeX export', () => {
    expect(toLatexDocument(sheet(BEHAVIOURS).blocks)).toMatchSnapshot()
  })
})

describe('the Reference tab’s examples', () => {
  // (Every example in the language tree: lib/language/tree.ts. Each is named by its first line, or, for an entry
  // that's one thing to write, a setting, by how it's written: its examples' first lines are all the same sample's.)
  for (const { topic, entry, example } of treeExamples(languageTopics())) {
    const syntax = topic.entries[entry - 1].syntax
    it(`${topic.title}: ${syntax ? syntax.join(', ') : example.source.split('\n')[0]}`, () => {
      const out = render(example.source)
      expect(out).not.toMatch(/ERROR/)
      expect(out).toMatchSnapshot()
    })
  }
})
