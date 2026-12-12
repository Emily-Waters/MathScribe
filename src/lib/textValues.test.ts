/** Comments (`// …`), and values in text (`{{c_Na}}`). */
import { describe, expect, it } from 'vitest'
import { lines, sheet, written } from '../test/helpers.ts'
import { collectDiagnostics } from './sheet/sheetIndex.ts'
import { BLOCK_KIND, isContainer, type Block } from './sheet/blocks.ts'
import { toLatexDocument, DEFAULT_LATEX_OPTIONS } from './output/latex.ts'
import { docxParts } from './output/docx.ts'

/** The sheet's blocks of a kind, at any depth. */
function blocksOf<K extends Block['kind']>(source: string, kind: K): Extract<Block, { kind: K }>[] {
  const out: Block[] = []
  const visit = (b: Block) => {
    if (b.kind === kind) out.push(b)
    if (isContainer(b)) b.children.forEach(visit)
  }
  sheet(source).blocks.forEach(visit)
  return out as Extract<Block, { kind: K }>[]
}

describe('comments', () => {
  it('are left out entirely, wherever they are', () => {
    const source = [
      '// The data, from the lab book',
      'm = 2.0 kg',
      '    // indented, between calculations',
      'F = m * 9.81 m/s^2',
      'KE(m, v) = 1/2 * m * v^2',
      '    // between a function and its use',
      'K = KE(m, 3.0 m/s)',
    ].join('\n')
    expect(lines(source).map((l) => l.source)).toEqual(['m = 2.0 kg', 'F = m * 9.81 m/s^2', 'KE(m, v) = 1/2 * m * v^2', 'K = KE(m, 3.0 m/s)'])
    expect([...collectDiagnostics(sheet(source).blocks)]).toEqual([])
  })

  it('don’t end a @text block or split its paragraph, even indented less', () => {
    const texts = blocksOf('@text(Discussion) {\n    The first line\n// 1: connect the purpose to the results\n    and the second.\n}', BLOCK_KIND.text)
    expect(texts.map((t) => written(t.text))).toEqual(['The first line and the second.'])
  })

  it('don’t break up blank lines (two blank lines still leave a gap)', () => {
    expect(blocksOf('a = 1\n\n// a note to self\n\nb = 2', BLOCK_KIND.spacer)).toHaveLength(1)
  })
})

describe('values in text', () => {
  const data = 'V = [27.55 mL, 27.10 mL]\nc_Na = 0.4662 mol/L\n'

  it('show a value as it is at that point, with its unit and sig figs', () => {
    const [text] = blocksOf(`${data}> The concentration was {{c_Na}}, from {{V.avg}}.`, BLOCK_KIND.text)
    expect(written(text.text)).toBe('The concentration was $0.4662\\,\\mathrm{mol}/\\mathrm{L}$, from $\\left(27.3 \\pm 0.2\\right)\\,\\mathrm{mL}$.')
  })

  it('take settings on the name, and conversions', () => {
    const [text] = blocksOf(`${data}> {{V[1]:3}} or {{V[1] to L}}`, BLOCK_KIND.text)
    expect(written(text.text)).toBe('$27.6\\,\\mathrm{mL}$ or $0.02755\\,\\mathrm{L}$')
  })

  it('show how names are drawn with @name(…), written bare: display names, statistics, a function’s head, several with commas', () => {
    const data = 'L = [30.8 cm, 35.9 cm]\nmeasured.g:"$g_m$" = 9.815 m/s^2\nsq(g, L):"$T^2$" = 4 * pi^2 * L / g\n'
    expect(written(blocksOf(`${data}> @name(L), @name(sq), @name(L.avg) and @name(measured.g, L).`, BLOCK_KIND.text)[0].text))
      .toBe('$L$, $T^2$, $\\bar{L}$ and $g_m,\\ L$.')
    // (In {{ }}, as any expression, the same.)
    expect(written(blocksOf(`${data}> {{@name(sq)}}.`, BLOCK_KIND.text)[0].text)).toBe('$T^2$.')
  })

  it('read a builtin called bare anywhere text is: a heading, a title, a label, inline maths', () => {
    const data = 'sq.T:"$T^2$" = 1.28 s^2\n'
    expect(written(blocksOf(`${data}## Plotting @name(sq.T)`, BLOCK_KIND.heading)[0].text)).toBe('Plotting $T^2$')
    expect(written(blocksOf(`${data}@scope(For @name(sq.T)) {\n    x = 1\n}`, BLOCK_KIND.group)[0].title)).toBe('For $T^2$')
    expect(written(blocksOf(`${data}> So $y = @name(sq.T)$.`, BLOCK_KIND.text)[0].text)).toBe('So $y = {T^2}$.')
  })

  it('leave an @ that isn’t a call as typed: a constant alone, an address, an escaped or unclosed one', () => {
    expect(written(blocksOf('> @g is {{@g}}, drawn @name(@g).', BLOCK_KIND.text)[0].text)).toBe('@g is $9.81\\,\\mathrm{m}/\\mathrm{s}^{2}$, drawn $g$.')
    expect(written(blocksOf('> Mail a@b.org at @ 5 pm.', BLOCK_KIND.text)[0].text)).toBe('Mail a@b.org at @ 5 pm.')
    expect(written(blocksOf('L = 2 m\n> Write \\@name(L), or @name(L', BLOCK_KIND.text)[0].text)).toBe('Write @name(L), or @name(L')
  })

  it('show a function, by its name alone, as its definition', () => {
    expect(written(blocksOf('f(x) = x^2 + x\n> So {{f}}.', BLOCK_KIND.text)[0].text)).toBe('So $f\\left(x\\right) = {x}^{2}+ x$.')
  })

  it('work in headings, @text paragraphs and block titles', () => {
    expect(written(blocksOf(`${data}## Moles in {{V[1]}}`, BLOCK_KIND.heading)[0].text)).toBe('Moles in $27.55\\,\\mathrm{mL}$')
    expect(written(blocksOf(`${data}@text(Discussion) {\n    It took {{V[2]}}.\n}`, BLOCK_KIND.text)[0].text)).toBe('It took $27.10\\,\\mathrm{mL}$.')
    expect(written(blocksOf(`${data}@scope(Flask 1, {{V[1]}}) {\n    x = 1\n}`, BLOCK_KIND.group)[0].title)).toBe('Flask 1, $27.55\\,\\mathrm{mL}$')
  })

  it('are worked out where they are: a later value isn’t seen yet', () => {
    const source = '> early: {{x}}\nx = 3.0 m\n> late: {{x}}'
    const texts = blocksOf(source, BLOCK_KIND.text)
    expect(texts[0].error).toBe('{{x}}: Undefined symbol x')
    expect(written(texts[0].text)).toBe('early: {{x}}')
    expect(written(texts[1].text)).toBe('late: $3.0\\,\\mathrm{m}$')
    expect(collectDiagnostics(sheet(source).blocks).get(1)?.message).toBe('{{x}}: Undefined symbol x')
  })

  it('say a name with no value is one, though the maths library has a function of that name', () => {
    // (`diff` with no brackets isn't mathjs's diff: worked out as one, it threw, and took the whole sheet with it.)
    expect(blocksOf('> {{diff}}', BLOCK_KIND.text)[0].error).toBe('{{diff}}: Undefined symbol diff')
    expect(blocksOf('@text {\n    within {{diff to percent}}\n}', BLOCK_KIND.text)[0].error).toBe('{{diff to percent}}: Undefined symbol diff')
    expect(lines('x = sqrt * 2')[0].error).toBe('Undefined symbol sqrt')
    // A value of the sheet's own of that name is the one used.
    expect(written(blocksOf('diff = 0.25\n> {{diff to percent}}', BLOCK_KIND.text)[0].text)).toBe('$25\\,\\%$')
  })

  it('go into $…$ maths as its LaTeX, and don’t become variables', () => {
    expect(written(blocksOf(`${data}> $V_1 = {{V[1]}}$ and {{V[1]}}`, BLOCK_KIND.text)[0].text)).toBe('$V_1 = {27.55\\,\\mathrm{mL}}$ and $27.55\\,\\mathrm{mL}$')
    // (One that can't be worked out stays as typed, and says why.)
    const [unknown] = blocksOf(`${data}> $a = {{q_none}}$`, BLOCK_KIND.text)
    expect([written(unknown.text), unknown.error]).toEqual(['$a = {{q_none}}$', '{{q_none}}: Undefined symbol q_none'])
    expect(sheet(`${data}> {{V[1]}}`).variables.map((v) => v.name)).not.toContain('inline__value')
  })

  it('go into the LaTeX and Word exports as inline maths', () => {
    const blocks = sheet(`${data}> It was {{c_Na}}.`).blocks
    expect(toLatexDocument(blocks, DEFAULT_LATEX_OPTIONS)).toContain('It was $0.4662\\,\\mathrm{mol}/\\mathrm{L}$.')
    expect(docxParts(blocks, DEFAULT_LATEX_OPTIONS)['word/document.xml']).toContain('<m:oMath>')
  })
})
