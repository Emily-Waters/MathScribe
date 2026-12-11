/** What a series' values share, after its brackets: `[1, 2] s pm 0.1 s`, each value's own first. */
import { describe, expect, it } from 'vitest'
import { last } from '../../test/helpers.ts'
import { KEYWORD, MEMBER_INDEX, NODE_KIND, TOKEN_KIND, encode, sheetStatements } from '../../lib/plugin.ts'

/** The last line's LaTeX, or its error. */
const said = (source: string) => {
  const result = last(source)
  return result.error ?? result.tex
}

describe("a series' shared unit, uncertainty and species", () => {
  it('goes on each value, as writing it on each would', () => {
    expect(said('t = [1.0, 2.0] s pm 0.1 s\nt[2]')).toBe(said('t = [1.0 s pm 0.1 s, 2.0 s pm 0.1 s]\nt[2]'))
    expect(said('t = [1.0, 2.0] s pm 0.1\nt[2]')).toBe('t_{2} = \\left(2.0 \\pm 0.1\\right)\\,\\mathrm{s}')
    expect(said('t = [1.0, 2.0] s\nt')).toBe(said('t = [1.0 s, 2.0 s]\nt'))
  })

  it("takes the name's settings, as every value does", () => {
    expect(said('t:3:ms = [1, 2, 3] s pm 0.1 s\nt[2]')).toBe(said('x:3:ms = 2 s pm 0.1 s\nx').replace('x', 't_{2}'))
  })

  it("gives way to a value's own unit and uncertainty", () => {
    const source = 't = [1 pm 0.2, 2, 3 ms] s pm 0.1 s\n'
    expect(said(`${source}t[1]`)).toBe('t_{1} = \\left(1.0 \\pm 0.2\\right)\\,\\mathrm{s}')
    expect(said(`${source}t[3]`)).toBe(said('x = 3 ms pm 0.1 s\nx').replace('x', 't_{3}'))
  })

  it('can be an uncertainty alone, for values without a unit', () => {
    expect(said('pH = [2.88, 3.44] pm 0.02\npH[2]')).toBe(said('x = 3.44 pm 0.02\nx').replace('x', '\\mathrm{pH}_{2}'))
  })

  it('can be a percentage', () => {
    expect(said('t = [1.0, 2.0] s pm 2%\nt[2]')).toBe('t_{2} = \\left(2.00 \\pm 0.04\\right)\\,\\mathrm{s}')
  })

  it("can be a species, given to each value that hasn't one, its uncertainty's too", () => {
    expect(said('m = [0.5105, 0.5112] g {NaCl}\nm[2]')).toBe('m_{2} = 0.5112\\,\\mathrm{g}\\,\\ce{NaCl}')
    expect(said('m = [0.5105, 0.5112] g {NaCl} pm 0.0002 g\nm[1]')).toBe(said('x = 0.5105 g {NaCl} pm 0.0002 g {NaCl}\nx').replace('x', 'm_{1}'))
    expect(said('m = [0.5105 g {KCl}, 0.5112] g {NaCl}\nm[1]')).toContain('\\ce{KCl}')
  })

  it("is a range's unit", () => {
    expect(said('t = [0:300:30] s\nt')).toBe(said('t = [0 s:300 s:30 s]\nt'))
  })

  it('is left off a value spread from another series', () => {
    const source = 'x = [1.0 s pm 0.2 s]\ny = [...x, 3.0] s pm 0.1 s\n'
    expect(said(`${source}y[1]`)).toContain('0.2')
    expect(said(`${source}y[2]`)).toBe('y_{2} = \\left(3.0 \\pm 0.1\\right)\\,\\mathrm{s}')
  })

  it("isn't a rule's, or anything but a unit", () => {
    expect(said('x = [1.0, 2.0] s\ny = [2 * x] s')).toMatch(/^A rule's values are worked out/)
    expect(said('t = [1.0, 2.0] q')).toMatch(/"q" isn't a unit\.$/)
    expect(said('t = [1.0, 2.0] s pm')).toMatch(/^An uncertainty follows pm/)
  })

  it('is read as a unit (and coloured as one), not a member index’s name', () => {
    // (Each token as its kind, or as its unit, for a unit's word.)
    const tokensOf = (text: string, line = 0) => sheetStatements(encode(text).body)[0].statement.tokens
      .filter((p) => p.line === line && p.token.t !== TOKEN_KIND.space)
      .map((p) => [p.parent?.kind === NODE_KIND.unit ? NODE_KIND.unit : p.token.t, p.token.text])
    expect(tokensOf('t = [1, 2] s pm 0.1 s').slice(-5)).toEqual([
      [TOKEN_KIND.delimiter, MEMBER_INDEX.close], [NODE_KIND.unit, 's'], [TOKEN_KIND.keyword, KEYWORD.pm], [TOKEN_KIND.number, '0.1'], [NODE_KIND.unit, 's'],
    ])
    expect(tokensOf('V = [\n    1.00,\n    2.00\n] mL', 3)).toEqual([[TOKEN_KIND.delimiter, MEMBER_INDEX.close], [NODE_KIND.unit, 'mL']])
    expect(tokensOf('x = t[1] m').at(-1)).toEqual([TOKEN_KIND.symbol, 'm'])
  })

  it('leaves a list followed by something else as it was', () => {
    expect(said('x = [1.0, 2.0].sum')).toContain('3.0')
  })
})
