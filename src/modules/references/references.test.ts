import { describe, expect, it } from 'vitest'
import { BLOCK_KIND, type CustomBlock } from '../../lib/plugin.ts'
import type { Block, TextBlock } from '../../lib/sheet/blocks.ts'
import { lines, sheet, written } from '../../test/helpers.ts'
import { REFERENCES_TYPE, referencesLatex, type ReferencesData } from './block.ts'
import { REFERENCE_SETTINGS, type Reference } from './entries.ts'
import { CITATION_STYLES_BY_NAME } from './styles.ts'
import { CITATION_STYLE } from './syntax.ts'
import { readReferences, sheetLists, writeReferences } from './text.ts'

const BOOK = 'author "Smith, John", author "Doe, Jane", year 2020, title "Fundamentals of Physics", publisher "Wiley", place "London", edition 2'
const ARTICLE = 'type article, author "Lee, Ann", year 2019, title "On springs", publication "Journal of Physics", volume 12, issue 3, pages 45-67'
const PAGE = 'type website, author "NIST", year 2018, title "Fundamental constants", url "https://physics.nist.gov/cuu_x", accessed "4 March 2026"'

/** A list of references with these lines, in a style (Harvard unless given). */
const list = (lines: readonly string[], style?: string) =>
  [`@references${style ? `(style ${style})` : ''} {`, ...lines.map((l) => `    ${l}`), '}'].join('\n')

/** A reference, as a line says it. */
const ref = (line: string): Reference => REFERENCE_SETTINGS.parse(line).settings

/** The text of the first paragraph a sheet makes, and its error. */
function firstText(blocks: readonly Block[]): { text: string; error?: string } {
  const { text, error } = blocks.find((b) => b.kind === BLOCK_KIND.text) as TextBlock
  return { text: written(text), error }
}

const listsOf = (blocks: readonly Block[]) =>
  blocks.filter((b): b is CustomBlock => b.kind === BLOCK_KIND.custom && b.type === REFERENCES_TYPE)

describe('@cite in text', () => {
  it('cites as the style does, the list below or above it', () => {
    const below = sheet(`> As shown @cite[1] and @cite[2].\n${list([BOOK, ARTICLE])}`).blocks
    expect(firstText(below)).toMatchObject({ text: 'As shown (Smith and Doe, 2020) and (Lee, 2019).', error: undefined })
    const above = sheet(`${list([BOOK, ARTICLE], 'mla')}\n> As shown @cite[1] and @cite[2].`).blocks
    expect(firstText(above).text).toBe('As shown (Smith and Doe) and (Lee).')
  })

  it('cites several at once, between semicolons', () => {
    expect(firstText(sheet(`> Both @cite[2, 1].\n${list([BOOK, ARTICLE])}`).blocks).text).toBe('Both (Lee, 2019; Smith and Doe, 2020).')
  })

  it('cites a page or pages, after p, as the style does', () => {
    const cited = '> See @cite[1 p 23], @cite[2 p 45-47] and @cite[1 p xii, 2].'
    expect(firstText(sheet(`${cited}\n${list([BOOK, ARTICLE])}`).blocks).text)
      .toBe('See (Smith and Doe, 2020, p. 23), (Lee, 2019, pp. 45–47) and (Smith and Doe, 2020, p. xii; Lee, 2019).')
    expect(firstText(sheet(`${cited}\n${list([BOOK, ARTICLE], 'mla')}`).blocks).text)
      .toBe('See (Smith and Doe 23), (Lee 45–47) and (Smith and Doe xii; Lee).')
  })

  it('says when there is no such reference, or no list, leaving the citation as typed', () => {
    const missing = firstText(sheet(`> See @cite[3].\n${list([BOOK])}`).blocks)
    expect(missing.text).toBe('See @cite[3].')
    expect(missing.error).toMatch(/no reference 3: the @references block lists one/)
    expect(firstText(sheet('> See @cite[1].').blocks).error).toMatch(/no @references block/)
  })

  it('cites in a display name and a text value too, as in the sheet’s text', () => {
    const blocks = sheet(`d:"Depth from @cite[1]" = 2 m\ns = "as in @cite[1]"\n> {{d}} and {{s}}\n${list([BOOK])}`).blocks
    expect(firstText(blocks).text).toBe('$2\\,\\mathrm{m}$ and $\\text{as in (Smith and Doe, 2020)}$')
    expect(lines(`d:"Depth from @cite[1]" = 2 m\n${list([BOOK])}`)[0].tex).toContain('\\text{Depth from (Smith and Doe, 2020)}')
  })

  it('leaves a citation in maths alone', () => {
    expect(firstText(sheet(`> $@cite[1]$\n${list([BOOK])}`).blocks).text).toBe('$@cite[1]$')
  })
})

describe('@references { }', () => {
  it('goes after everything else in the sheet, wherever it is written', () => {
    const { blocks } = sheet(`${list([BOOK])}\n> Text.\nm = 2.0 kg`)
    expect(blocks.at(-1)).toMatchObject({ kind: BLOCK_KIND.custom, type: REFERENCES_TYPE, line: 1, error: undefined })
    expect(listsOf(blocks)).toHaveLength(1)
  })

  it('lists its references by author, as its style writes them', () => {
    const [block] = listsOf(sheet(list([ARTICLE, BOOK, PAGE])).blocks)
    expect(block.data).toEqual({
      heading: 'References',
      entries: [
        'Lee, A. (2019) ‘On springs’, *Journal of Physics*, 12(3), pp. 45–67.',
        'NIST (2018) *Fundamental constants*. Available at: [https://physics.nist.gov/cuu_x](https://physics.nist.gov/cuu_x) (Accessed: 4 March 2026).',
        'Smith, J. and Doe, J. (2020) *Fundamentals of Physics*. 2nd edn. London: Wiley.',
      ],
    } satisfies ReferencesData)
  })

  it('has one list in a sheet: another is an error where it is written', () => {
    const blocks = listsOf(sheet(`${list([BOOK])}\n${list([ARTICLE])}`).blocks)
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({ line: 4, error: expect.stringMatching(/one @references block.*line 1/) })
    expect(blocks[1]).toMatchObject({ line: 1, error: undefined })
  })

  it('says what is wrong with a line that is not a reference, and a missing }', () => {
    expect(listsOf(sheet(list(['color "red"'])).blocks)[0].error).toMatch(/^Line 2: "color "red"" isn't a reference setting/)
    expect(listsOf(sheet('@references {\n    year 2020').blocks)[0].error).toMatch(/missing its closing \}/)
  })

  it('is written to LaTeX on a page of its own', () => {
    expect(referencesLatex({ heading: 'Works Cited', entries: ['Smith, John. *Physics*. Wiley, 2020.'] }).split('\n')).toEqual([
      '\\clearpage',
      '\\section*{Works Cited}',
      '\\begin{list}{}{\\setlength{\\leftmargin}{2em}\\setlength{\\itemindent}{-2em}}',
      '\t\\item Smith, John. \\textit{Physics}. Wiley, 2020.',
      '\\end{list}',
    ])
  })
})

describe('the styles', () => {
  const harvard = CITATION_STYLES_BY_NAME[CITATION_STYLE.harvard]
  const mla = CITATION_STYLES_BY_NAME[CITATION_STYLE.mla]
  const four = 'author "A, Ann", author "B, Bo", author "C, Cy", author "D, Di", year 2001, title "T"'

  it('name up to three authors in Harvard, two in MLA, then the first and et al.', () => {
    expect(harvard.cite(ref(four))).toBe('A et al., 2001')
    expect(harvard.cite(ref('author "A, Ann", author "B, Bo", author "C, Cy", year 2001'))).toBe('A, B and C, 2001')
    expect(mla.cite(ref(four))).toBe('A et al.')
    expect(mla.entry(ref(four))).toBe('A, Ann, et al. *T*. 2001.')
  })

  it('write MLA’s entries: the first author family name first, an article’s title in quotes', () => {
    expect(mla.entry(ref(BOOK))).toBe('Smith, John, and Jane Doe. *Fundamentals of Physics*. 2nd ed., Wiley, 2020.')
    expect(mla.entry(ref(ARTICLE))).toBe('Lee, Ann. “On springs.” *Journal of Physics*, vol. 12, no. 3, 2019, pp. 45–67.')
    expect(mla.entry(ref(`${PAGE}, publication "NIST"`)))
      .toBe('NIST. “Fundamental constants.” *NIST*, 2018, [https://physics.nist.gov/cuu_x](https://physics.nist.gov/cuu_x). Accessed 4 March 2026.')
  })

  it('link an address with brackets in it, its brackets encoded so the link holds', () => {
    const address = 'https://chem.libretexts.org/Courses/Smith_College/CHM_118%3A_General_(Strom)/Acids'
    expect(harvard.entry(ref(`type website, author "Chemistry LibreTexts", year 2023, title "Acids", url "${address}"`)))
      .toBe(`Chemistry LibreTexts (2023) *Acids*. Available at: [${address}](${address.replace('(', '%28').replace(')', '%29')}).`)
  })

  it('cite a reference without an author by its title, and without a year as undated', () => {
    expect(harvard.cite(ref('title "Anon"'))).toBe('*Anon*, no date')
    expect(mla.cite(ref('type article, title "Anon"'))).toBe('“Anon”')
  })
})

describe('the same authors’ works told apart', () => {
  const springs = 'author "Smith, John", year 2020, title "Springs"'
  const atoms = 'author "Smith, John", year 2020, title "Atoms"'
  const later = 'author "Smith, John", year 2021, title "Waves"'
  const cited = '> @cite[1], @cite[2 p 4] and @cite[3].'

  it('in Harvard, by a letter after the year, in title order, in the citation and the list', () => {
    const { blocks } = sheet(`${cited}\n${list([springs, atoms, later])}`)
    expect(firstText(blocks).text).toBe('(Smith, 2020b), (Smith, 2020a, p. 4) and (Smith, 2021).')
    expect((listsOf(blocks)[0].data as ReferencesData).entries).toEqual([
      'Smith, J. (2020a) *Atoms*.', 'Smith, J. (2020b) *Springs*.', 'Smith, J. (2021) *Waves*.',
    ])
  })

  it('in Harvard, an undated pair as no date a and b; other authors’ works of the year are left alone', () => {
    const { blocks } = sheet(`> @cite[1] @cite[2] @cite[3]\n${list(['author "Lee, A", title "B"', 'author "Lee, A", title "A"', 'author "Doe, J", year 2020'])}`)
    expect(firstText(blocks).text).toBe('(Lee, no date b) (Lee, no date a) (Doe, 2020)')
  })

  it('in MLA, by the title after the author, for every work of the same authors', () => {
    const { blocks } = sheet(`${cited}\n${list([springs, atoms, ARTICLE], 'mla')}`)
    expect(firstText(blocks).text).toBe('(Smith, *Springs*), (Smith, *Atoms* 4) and (Lee).')
  })
})

describe('the panel’s text', () => {
  const text = list([BOOK, ARTICLE], 'mla')

  it('finds the list, and reads and writes it back as it was', () => {
    expect(sheetLists(`m = 1\n${text}`)).toMatchObject([{ line: 2, indent: '' }])
    const model = readReferences(text)
    expect(model.settings.style).toBe(CITATION_STYLE.mla)
    expect(model.lines.map((l) => l.reference.authors)).toEqual([['Smith, John', 'Doe, Jane'], ['Lee, Ann']])
    expect(writeReferences(model, '')).toBe(text)
  })

  it('keeps a line it cannot read as written', () => {
    const model = readReferences(list(['color "red"']))
    expect(model.lines[0]).toMatchObject({ written: 'color "red"', error: expect.stringMatching(/isn't a reference setting/) })
    expect(writeReferences(model, '')).toBe(list(['color "red"']))
  })

  it('writes Harvard, the style unless it says, without brackets', () => {
    expect(writeReferences({ ...readReferences(text), settings: { style: CITATION_STYLE.harvard } }, '')).toBe(list([BOOK, ARTICLE]))
  })
})
