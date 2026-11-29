/** The side-by-side harness: two readings over the whole corpus, every difference reported. */
import { describe, expect, it } from 'vitest'
import { decode, encode, sheetStatements, type SheetTree } from '../lib/tree/index.ts'
import { corpus, type CorpusSheet } from './sheets.ts'
import { report, sideBySide, statementUnits, truncations } from './sideBySide.ts'

/**
 * A sheet's statements as plain data: what each is and says, how many lines it's over, and where they start.
 * (Not its `noted`: a line's note is kept as the line is read, so a tree from JSON has none, and the reader reads
 * it from the text: see Statement.noted.)
 */
const statementsOf = (tree: SheetTree) =>
  sheetStatements(tree.body).map(({ statement: s, starts }) => ({ kind: s.kind, text: s.text, lines: s.lines.length, starts }))

describe('the corpus', () => {
  it('has every sheet MathScribe ships or tests whole', () => {
    const names = corpus().map((s) => s.name)
    for (const kind of ['the sample sheet', 'hydrogen orbitals', 'the visual showcase', 'Reference: ', 'Library: ']) {
      expect(names.some((n) => n.startsWith(kind))).toBe(true)
    }
    expect(names.length).toBeGreaterThan(100)
  })
})

describe('two readings side by side', () => {
  const sheets: CorpusSheet[] = [{ name: 'two lines', source: 'a = 1\nb = 2  // two' }]

  it('reports nothing when they agree, and each unit where they don’t, with what each gave', () => {
    expect(sideBySide({ sheets, units: statementUnits, old: (s) => s.text, new: (s) => s.text })).toEqual([])
    const differences = sideBySide({ sheets, units: statementUnits, old: (s) => s.text, new: (s) => s.text.replace('2', '3') })
    expect(differences).toEqual([{ sheet: 'two lines', at: 'line 2', old: 'b = 2  // two', new: 'b = 3  // two' }])
    expect(report(differences)).toContain('two lines, line 2:')
  })

  it('reports a reading that throws where the other doesn’t', () => {
    const differences = sideBySide({ sheets, units: statementUnits, old: (s) => s.kind, new: () => { throw new Error('not yet') } })
    expect(differences.map((d) => d.new)).toEqual([{ thrown: 'not yet' }, { thrown: 'not yet' }])
  })

  it('reads every statement of every sheet the same from a tree just read and from one through JSON', () => {
    const differences = sideBySide({
      units: (sheet) => [{ at: 'the whole sheet', unit: sheet.source }],
      old: (source) => statementsOf(encode(source)),
      new: (source) => statementsOf(JSON.parse(JSON.stringify(encode(source))) as SheetTree),
    })
    expect(report(differences)).toBe('')
  })
})

describe('sheets cut short, as they are while being typed', () => {
  it('cuts a sheet at places spread over it, each copy the text up to there', () => {
    const [sample] = corpus()
    const cut = truncations(sample, 5)
    expect(cut).toHaveLength(5)
    for (const c of cut) expect(sample.source.startsWith(c.source)).toBe(true)
    expect(new Set(cut.map((c) => c.source.length)).size).toBe(5)
  })

  it('gives back every cut copy of every sheet exactly', () => {
    for (const sheet of corpus()) for (const c of truncations(sheet, 3)) expect(decode(encode(c.source))).toBe(c.source)
  })
})
