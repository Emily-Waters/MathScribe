import { describe, expect, it } from 'vitest'
import { unzipSync, strFromU8 } from 'fflate'
import { sheet } from '../../test/helpers.ts'
import { docxParts, toDocx } from './docx.ts'
import { DEFAULT_LATEX_OPTIONS, type LatexOptions } from './latex.ts'
import { brokenToFit } from './latexKit.ts'
import { parseXml, texToOmml } from './omml.ts'
import { SAMPLE } from '../content/sample.ts'
import { languageTopics } from '../engine/index.ts'
import { treeExamples } from '../language/tree.ts'
import { BLOCK_KIND } from '../sheet/blocks.ts'

describe('figures (plots)', () => {
  const source = 't = [0.10 s, 0.20 s, 0.30 s]\nx = [0.05 m, 0.10 m, 0.16 m]\n@plot(t, x; fit linear)'

  it('are pictures, drawn beforehand, with their line\'s equations (a fit\'s) under them', () => {
    const blocks = sheet(source).blocks
    const figure = blocks.flatMap((b) => (b.kind === BLOCK_KIND.calc && b.figure ? [b.figure] : []))[0]
    const png = new Uint8Array([137, 80, 78, 71])
    const files = unzipSync(toDocx(blocks, DEFAULT_LATEX_OPTIONS, new Map([[figure.data, { png, width: 640, height: 400 }]])))
    expect(files['word/media/figure1.png']).toEqual(png)
    expect(strFromU8(files['word/_rels/document.xml.rels'])).toContain('Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figure1.png"')
    const document = strFromU8(files['word/document.xml'])
    expect(document).toContain('<a:blip r:embed="rId4"/>')
    expect(document).toContain('R')
    expect(parseXml(document)).toBeTruthy()
  })

  it('are left out without a picture, keeping the equation', () => {
    const document = docxParts(sheet(source).blocks, DEFAULT_LATEX_OPTIONS)['word/document.xml']
    expect(document).not.toContain('<w:drawing>')
    expect(document).toContain('<m:oMath>')
  })
})

describe('LaTeX to Word equations (OMML)', () => {
  it('builds fractions, powers and subscripts', () => {
    const x = texToOmml('a = \\frac{F_{\\mathrm{par}}}{m^{2}}')
    expect(x).toMatch(/^<m:oMath>.*<\/m:oMath>$/)
    expect(x).toContain('<m:f><m:num><m:sSub><m:e><m:r><m:t xml:space="preserve">F</m:t></m:r></m:e>')
    expect(x).toContain('<m:sub><m:r><m:rPr><m:sty m:val="p"/></m:rPr><m:t xml:space="preserve">par</m:t></m:r></m:sub>')
    expect(x).toContain('<m:sSup>')
  })

  it('keeps units upright and in one run, and numbers upright', () => {
    const x = texToOmml('2.00\\,\\mathrm{kg}')
    expect(x).toContain('<m:sty m:val="p"/></m:rPr><m:t xml:space="preserve">2.00</m:t>')
    expect(x).toContain('<m:t xml:space="preserve">kg</m:t>')
  })

  it('makes \\left( \\right) a growing bracket pair', () => {
    expect(texToOmml('\\left(4.91 \\pm 0.07\\right)')).toContain('<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val=")"/></m:dPr><m:e>')
  })

  it('turns sums, bars, accents and roots into their Word forms', () => {
    const x = texToOmml('\\bar{t} = \\frac{1}{n}\\sum_{i=1}^{n} t_{i} + \\hat{x} + \\sqrt{2} + \\sqrt[3]{x}')
    expect(x).toContain('<m:bar>')
    expect(x).toMatch(/<m:nary><m:naryPr><m:chr m:val="∑"\/>.*<m:e><m:sSub>/)
    expect(x).toContain('<m:acc><m:accPr><m:chr m:val="\u0302"/>')
    expect(x).toContain('<m:degHide m:val="1"/>')
    expect(x).toContain('<m:deg><m:r><m:rPr><m:sty m:val="p"/></m:rPr><m:t xml:space="preserve">3</m:t>')
  })

  it('lines up .multiline rows in a matrix justified right, then left', () => {
    const x = texToOmml('\\begin{aligned}F &= m\\cdot a \\\\ &\\approx 19.6\\end{aligned}')
    expect(x).toContain('<m:mcJc m:val="right"/>')
    expect(x).toContain('<m:mcJc m:val="left"/>')
    expect(x.match(/<m:mr>/g)).toHaveLength(2)
  })

  it('keeps LaTeX it can’t read as text', () => {
    expect(texToOmml('\\frac{')).toContain('<m:nor/>')
  })

  it('sets a font size on every run when asked', () => {
    expect(texToOmml('x + 1', 20)).toContain('<w:sz w:val="20"/>')
  })
})

const exportOf = (src: string, o: Partial<LatexOptions> = {}) =>
  docxParts(sheet(src).blocks, { ...DEFAULT_LATEX_OPTIONS, ...o }, new Date(2026, 10, 8))

describe('the Word export', () => {
  it('writes well-formed XML for every part, for every example sheet', () => {
    for (const src of [SAMPLE, ...treeExamples(languageTopics()).map(({ example }) => example.source)]) {
      for (const [path, xml] of Object.entries(exportOf(src))) {
        expect(() => parseXml(xml), `${path} for:\n${src}`).not.toThrow()
      }
    }
    // (Every example sheet exported takes a while: about 5 s on a slower machine running the whole suite.)
  }, 30_000)

  it('breaks an equation too wide for the line onto rows lined up at its =, a long row at its terms', () => {
    const tex = 'E = a + b = 1 + 2 + 3 + 4 = 10'
    // (As wide as `E = a + b`: each step on its row, the long one carried on, indented, at its + signs.)
    const fits = (t: string) => t.length <= 'E = a + b'.length
    expect(brokenToFit(tex, fits)).toBe('\\begin{aligned}E &= a + b \\\\ &= 1 + 2 \\\\ &\\quad\\quad + 3 \\\\ &\\quad\\quad + 4 \\\\ &= 10\\end{aligned}')
    expect(brokenToFit('E = a + b', fits)).toBeUndefined()
    // In the export: a matrix of rows (aligned), not one long line for Word to wrap.
    const long = 'x = 2.0 m\ny = 1/2 * x^2 + 3 * x * x + 4 * x^2 + 5 * x^2 + 6 * x^2 + 7 * x^2 + 8 * x^2 + 9 * x^2 + 10 * x^2 + 11 * x^2'
    expect(exportOf(long)['word/document.xml']).toContain('<m:mr>')
  })

  it('is a zip Word can open: content types, relationships and the document', () => {
    const files = unzipSync(toDocx(sheet('F = 2.00 kg * 9.81 m/s^2').blocks, DEFAULT_LATEX_OPTIONS))
    expect(Object.keys(files).sort()).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'word/_rels/document.xml.rels',
      'word/document.xml', 'word/numbering.xml', 'word/settings.xml', 'word/styles.xml',
    ])
    expect(strFromU8(files['word/document.xml'])).toContain('<m:oMath>')
    // Made for current Word, so it doesn't open in Compatibility Mode (where equations become pictures when pasted).
    expect(strFromU8(files['word/settings.xml'])).toContain('<w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/>')
  })

  it('sets @layout.align’s row of equations as one equation, a matrix row for each, lined up', () => {
    const doc = exportOf('@layout.align {\n    m = 2.00 kg   // mass\n    F = m * 9.81 m/s^2\n    > Between.\n    a = 3\n}')['word/document.xml']
    // (Text between them starts another: two equations, the first of two rows.)
    expect(doc.match(/<m:oMathPara>/g)).toHaveLength(2)
    expect(doc.match(/<m:mr>/g)).toHaveLength(3)
    expect(doc).toContain('mass')
  })

  it('puts a note at the right margin, beside a full-size equation', () => {
    const doc = exportOf('m = 2.00 kg   // mass of the block\nF = m * 9.81 m/s^2')['word/document.xml']
    // A borderless row: the equation displayed in one cell, the note right-aligned in the other.
    expect(doc).toMatch(/<w:tbl>.*<m:oMathPara>.*<\/m:oMathPara><\/w:p><\/w:tc><w:tc>.*<w:jc w:val="right"\/>.*mass of the block.*<\/w:tbl>/)
    // Without a note, just the displayed equation.
    expect(doc.match(/<w:tbl>/g)).toHaveLength(1)
    expect(doc.match(/<m:oMathPara>/g)).toHaveLength(2)
  })

  it('in a list, keeps the note on the item’s line with a tab', () => {
    const doc = exportOf('@layout.list(1) {\n    F = 2.0 N   // weight\n}')['word/document.xml']
    expect(doc).not.toContain('<w:tbl>')
    expect(doc).toMatch(/<w:numId w:val="1"\/>.*<w:tab w:val="right"/)
  })

  it('makes emphasis bold and italic runs', () => {
    const doc = exportOf('@text {\n    A **bold** claim, *probably*.\n}')['word/document.xml']
    expect(doc).toContain('<w:r><w:rPr><w:b/></w:rPr><w:t xml:space="preserve">bold</w:t></w:r>')
    expect(doc).toContain('<w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">probably</w:t></w:r>')
  })

  it('writes a text block’s Markdown: headings, lists, quotes, rules and links', () => {
    const doc = exportOf([
      '@text {',
      '    # Method',
      '    - first',
      '    1. one',
      '',
      '    > quoted',
      '    ---',
      '    See [the manual](https://example.com/a?b=1&c=2).',
      '}',
    ].join('\n'))['word/document.xml']
    // A heading of its own: bold, larger, kept with what follows, and no Heading style (not numbered).
    expect(doc).toContain('<w:p><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/></w:pPr>'
      + '<w:r><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr><w:t xml:space="preserve">Method</w:t></w:r></w:p>')
    expect(doc).not.toContain('Heading1')
    // A bulleted list then a numbered one, each its own numbering.
    expect(doc).toMatch(/<w:numId w:val="1"\/>.*first.*<w:numId w:val="2"\/>.*one/)
    // A quote set in with a bar; a rule along a paragraph's bottom.
    expect(doc).toMatch(/<w:pBdr><w:left [^>]*\/><\/w:pBdr><w:ind w:left="720"\/><\/w:pPr><w:r><w:t xml:space="preserve">quoted/)
    expect(doc).toContain('<w:pBdr><w:bottom ')
    // A link: a HYPERLINK field round blue, underlined runs.
    expect(doc).toContain('<w:fldSimple w:instr=" HYPERLINK &quot;https://example.com/a?b=1&amp;c=2&quot; ">'
      + '<w:r><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">the manual</w:t></w:r></w:fldSimple>')
  })

  it('numbers sections and leaves out hidden lines and errors', () => {
    const doc = exportOf('# Setup\n@layout.hidden {\n    m = 2.00 kg\n}\nbad = 1 +\nF = 3.0 N')['word/document.xml']
    expect(doc).toContain('<w:pStyle w:val="Heading1"/>')
    expect(doc).toContain('1\u2003')
    expect(doc.match(/<m:oMath>/g)).toHaveLength(1)
    expect(exportOf('# Setup', { numberSections: false })['word/document.xml']).not.toContain('1\u2003')
  })

  it('makes a block’s title a heading of its level, a plain one bold, its lines plain under it', () => {
    const doc = exportOf('@scope(Steeper ramp) {\n  a = 9.81 m/s^2 * sin(45.0 deg)\n}\n@scope(## Energy) {\n  E = 1.0 J\n}')['word/document.xml']
    expect(doc).not.toContain('<w:tbl>')
    expect(doc).not.toContain('<w:ind w:left=')
    expect(doc).toMatch(/<w:pStyle w:val="Heading3"\/><\/w:pPr><w:r><w:rPr><w:b\/><\/w:rPr><w:t xml:space="preserve">Steeper ramp/)
    // (A subsection's number, before any section: 0.1, as LaTeX numbers it.)
    expect(doc).toMatch(/<w:pStyle w:val="Heading2"\/><\/w:pPr><w:r><w:t xml:space="preserve">0\.1 <\/w:t><\/w:r>.*Energy/)
  })

  it('keeps maths alone in a heading or a paragraph inline, with a space of no width beside it', () => {
    // (Alone, Word would set it apart as displayed maths, taller than its line, running into the next.)
    const doc = exportOf('### $E_n$\n> $x^2$\n> Energy $E_n$')['word/document.xml']
    expect(doc).not.toContain('<m:oMathPara>')
    expect(doc.match(/​/g)).toHaveLength(2)
  })

  it('makes lists Word lists, each numbered list starting at 1', () => {
    const parts = exportOf('@layout.list(1) {\n    > one\n    > two\n}\n@layout.list {\n    > three\n        > four\n}')
    expect(parts['word/document.xml'].match(/<w:numId w:val="1"\/>/g)).toHaveLength(2)
    expect(parts['word/document.xml']).toContain('<w:ilvl w:val="1"/><w:numId w:val="3"/>')
    expect(parts['word/numbering.xml']).toContain('<w:num w:numId="3"><w:abstractNumId w:val="0"/>')
    expect(parts['word/numbering.xml']).toContain('<w:startOverride w:val="1"/>')
  })

  it('numbers each list with its marker, every level of it', () => {
    const parts = exportOf('@layout.list(A) {\n    > one\n        > two\n}')
    expect(parts['word/numbering.xml']).toMatch(/<w:abstractNum w:abstractNumId="3">.*?<w:numFmt w:val="upperLetter"\/>/)
    expect(parts['word/numbering.xml']).toContain('<w:num w:numId="1"><w:abstractNumId w:val="3"/>')
    // (Its sub-list is numbered i, ii, iii.)
    expect(parts['word/numbering.xml']).toContain('<w:num w:numId="2"><w:abstractNumId w:val="4"/>')
    expect(parts['word/numbering.xml']).toMatch(/<w:abstractNum w:abstractNumId="4">.*?<w:numFmt w:val="lowerRoman"\/>/)
  })

  it('makes a title page: the title bold and larger, the lines centered, then a new page', () => {
    const doc = exportOf('@layout.titlepage {\n    Lab 3\n    Emily Waters\n}\n# Method')['word/document.xml']
    expect(doc).toMatch(/<w:pStyle w:val="Title"\/>.*<w:b\/><w:sz w:val="34"\/>.*Lab 3.*<w:jc w:val="center"\/>.*Emily Waters.*<w:br w:type="page"\/>.*Method/)
  })

  it('sets the body text’s font by name', () => {
    expect(exportOf('x = 1')['word/styles.xml']).toContain('<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"')
  })

  it('follows the page, font and title options', () => {
    const parts = exportOf('x = 1', { paper: 'letterpaper', margins: 'narrow', fontSize: '12pt', title: 'Lab 3', author: 'Emily' })
    expect(parts['word/document.xml']).toContain('<w:pgSz w:w="12240" w:h="15840"/>')
    expect(parts['word/document.xml']).toContain('w:left="851"')
    expect(parts['word/document.xml']).toContain('<w:pStyle w:val="Title"/></w:pPr><w:r><w:t xml:space="preserve">Lab 3</w:t>')
    expect(parts['word/document.xml']).toContain('8 November 2026')
    expect(parts['word/styles.xml']).toContain('<w:sz w:val="24"/>')
    expect(parts['docProps/core.xml']).toContain('<dc:creator>Emily</dc:creator>')
  })

  it('centers equations when asked', () => {
    const parts = exportOf('x = 1', { align: 'center' })
    expect(parts['word/document.xml']).toContain('<m:jc m:val="center"/>')
    expect(parts['word/settings.xml']).toContain('<m:defJc m:val="centerGroup"/>')
  })
})
