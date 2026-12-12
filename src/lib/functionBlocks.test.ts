/**
 * A function's block, `f(x, y) = { … }`: a `{ }` block with a name and
 * parameters, shown where it's written with its lines as written, and read
 * again at each call, in a scope of the call's own, into a block of its own.
 */
import { describe, expect, it } from 'vitest'
import { BLOCK_KIND, type Block, type GroupBlock } from './sheet/blocks.ts'
import { collectDefinitions, collectResults, collectSymbols } from './sheet/sheetIndex.ts'
import { lineAt, readable, sheet, value, written } from '../test/helpers.ts'

/** The example: two parameters, a line that uses another's name, and a return line. */
const F = [
  'f(x, y) = {',
  '    a = x^2',
  '    z = a + y',
  '',
  '    // what it gives back',
  '    return z',
  '}',
].join('\n')

/** A block as text: a calculation's equation (or source, with its error), a block's title and lines. */
type Shown = string | { title: string; lines: Shown[] }
const shownOf = (b: Block): Shown => {
  if (b.kind === BLOCK_KIND.calc) return b.error ? `${b.source} ! ${b.error}` : b.tex ? readable(b.tex) : b.source
  if (b.kind === BLOCK_KIND.group) return { title: readable(written(b.title)), lines: b.children.map(shownOf) }
  return b.kind
}

/** A sheet's top-level blocks, as text. */
const shown = (source: string) => sheet(source).blocks.map(shownOf)

describe('a function\'s block', () => {
  it('gives back what its return line says', () => {
    expect(value(`${F}\nz = f(1, 2)`)).toBe('3')
  })

  it('is shown where it\'s written as a card titled by its head, its lines as written', () => {
    expect(shown(F)).toEqual([{ title: '$f(x, y)$', lines: ['a = x^2', 'z = a+ y', 'f(x, y) = z'] }])
    expect((sheet(F).blocks[0] as GroupBlock).error).toBeUndefined()
  })

  it('shows each call as a block of its own before the calling line, its lines worked out', () => {
    expect(shown(`${F}\np = 3.0\nw = f(p, 2.0)`).slice(1)).toEqual([
      'p = 3.0',
      { title: '$f(p, 2.0)$', lines: ['a = p^2 = 3.0^2 = 9.0', 'z = a+ y = 9.0+ 2.0 = 11.0', 'f(p, 2.0) = z = 11.0'] },
      'w = f(p, 2.0) = 11.0',
    ])
  })

  it('is given a series whole, its parameter that series inside, as a one-line function’s is', () => {
    const LS = 'LS(x, y) = {\n    return [(x - x.avg) * (y - y.avg)].sum / [(x - x.avg)^2].sum\n}'
    const data = 'L = [30.8 cm, 35.9 cm, 41.0 cm]\nT = [1.28 s^2, 1.46 s^2, 1.71 s^2]\n'
    // (Where it's written, its lines as that function's body: its parameters series where it uses them so.)
    expect(shown(LS)).toEqual([{ title: '$LS(x, y)$', lines: ['LS(x, y) = \\frac\\sum_i (x_i- \\barx) (y_i- \\bary)\\sum_i (x_i- \\barx)^2'] }])
    expect(value(`${data}${LS}\nk = LS(L, T)`)).toBe('4 s^2/m')
    expect(value(`${data}LA(x) = {\n    return x.avg\n}\nk = LA(L)`)).toBe('(36 ± 3) cm')
    // (A line that's just the call shows its result once: k = LA(L) = (36 ± 3) cm.)
    expect(readable(lineAt(`${data}LA(x) = {\n    return x.avg\n}\nk = LA(L)`, 6).tex)).toBe('k = LA(L) = (36 ± 3) cm')
  })

  it('shows a call on a line of its own only as its block, whose last line is its result (still kept for the editor)', () => {
    const evaluated = sheet(`${F}\nf(3.0, 2.0)`)
    const line = evaluated.blocks.at(-1)!
    expect(line).toMatchObject({ kind: BLOCK_KIND.calc, hidden: true })
    expect(shownOf(evaluated.blocks.at(-2)!)).toMatchObject({ lines: [expect.anything(), expect.anything(), 'f(3.0, 2.0) = z = 11.0'] })
    expect(collectResults(evaluated.blocks).has(8)).toBe(true)
    // (Given a name, or converted, the line says more than its block, so it's shown.)
    expect(sheet(`${F}\nw = f(3.0, 2.0)`).blocks.at(-1)).not.toMatchObject({ hidden: true })
    expect(sheet(`${F}\nf(3.0, 2.0) to percent`).blocks.at(-1)).not.toMatchObject({ hidden: true })
  })

  it('shows what it gives back as its head\'s settings say, on its return line too', () => {
    const source = 'd(x):dec:km = {\n    return x\n}\nd(1e6 m)'
    expect(shown(source).at(-2)).toMatchObject({ lines: [expect.stringMatching(/= x = 1000 km$/)] })
  })

  it('looks names up where it’s written, as they are when it’s called: not in the block the call is in', () => {
    const F_K = 'f(x) = {\n    return x + k\n}'
    // (A name assigned after it, before the call, where it's written: seen, as it is at each call.)
    expect(value(`${F_K}\nk = 2\nw = f(1)`)).toBe('3')
    expect(value(`${F_K}\nk = 2\nw = f(1)\nk = 5\nw = f(1)`)).toBe('6')
    // (A name only in the block the call is in isn't seen.)
    expect(lineAt(`${F_K}\n@scope(Box) {\n    k = 2\n    w = f(1)\n}`, 6).error).toMatch(/k/)
    // (A one-line function, the same.)
    expect(lineAt('g(x) = x + k\n@scope(Box) {\n    k = 2\n    w = g(1)\n}', 4).error).toMatch(/k/)
  })

  it('shows a call’s lines in the steps around where it’s written, then around the call, then its own', () => {
    /** The first line of the first call's card, anywhere in the sheet. */
    const callLine = (source: string): string => {
      const visit = (blocks: readonly Block[]): GroupBlock | undefined => {
        for (const b of blocks) {
          if (b.kind === BLOCK_KIND.group && b.called) return b
          const inside = 'children' in b ? visit(b.children as Block[]) : undefined
          if (inside) return inside
        }
        return undefined
      }
      /** The first calculation in some blocks, at any depth. */
      const firstCalc = (blocks: readonly Block[]): string | undefined => {
        for (const b of blocks) {
          const found = b.kind === BLOCK_KIND.calc ? b.tex : 'children' in b ? firstCalc(b.children as Block[]) : undefined
          if (found !== undefined) return found
        }
        return undefined
      }
      return readable(firstCalc(visit(sheet(source).blocks)!.children)!)
    }
    const SQ = 'sq(x) = {\n    y = 2 * x\n    return y\n}'
    // (Written at the top, called in @steps.only.name.sym: shown without values, as the lines around the call are.)
    expect(callLine(`${SQ}\n@steps.only.name.sym {\n    w = sq(3)\n}`)).toBe('y = 2 x')
    // (Written in @steps.only.name.sym, called at the top: shown as where it's written, its default.)
    const inSym = `@steps.only.name.sym {\n${SQ}\n}\n`
    expect(callLine(`${inSym}w = sq(3)`)).toBe('y = 2 x')
    // (A @steps block around the call starts afresh, or changes the function's default.)
    expect(callLine(`${inSym}@steps.full {\n    w = sq(3)\n}`)).toBe('y = 2 x = 2\\times 3 = 6')
    expect(callLine(`${inSym}@steps.val {\n    w = sq(3)\n}`)).toBe('y = 2 x = 6')
    expect(callLine(`${inSym}@steps.not.sub {\n    w = sq(3)\n}`)).toBe('y = 2 x')
    // (A @steps block in its body is its own: no call changes it.)
    const own = 'sq(x) = {\n    @steps.only.name.val {\n        y = 2 * x\n    }\n    return y\n}'
    expect(callLine(`${own}\n@steps.full {\n    w = sq(3)\n}`)).toBe('y = 6')
  })

  it('shows a one-line function’s working the same way, its body in a @steps block of its own if written so', () => {
    /** The calling line's working: the line `w = sq(3)`, wherever it is. */
    const working = (source: string) => readable(lineAt(source, source.split('\n').findIndex((l) => l.includes('w =')) + 1).tex)
    const sq = 'sq(x) = 2 * x'
    expect(working(`${sq}\nw = sq(3)`)).toBe('w = sq(3) = 2\\times 3 = 6')
    // (Its default, from where it's written: the call line's own steps are its own.)
    expect(working(`@steps.only.name.val {\n    ${sq}\n}\nw = sq(3)`)).toBe('w = sq(3) = 6')
    expect(working(`@steps.only.name.val {\n    ${sq}\n}\n@steps.full {\n    w = sq(3)\n}`)).toBe('w = sq(3) = 2\\times 3 = 6')
    // (Its body's own steps, which no call changes.)
    expect(working(`sq(x) = @steps.only.name.val { 2 * x }\n@steps.full {\n    w = sq(3)\n}`)).toBe('w = sq(3) = 6')
    expect(lineAt('sq(x) = @steps.not { 2 * x }', 1).error).toMatch(/ends with \.not/)
  })

  it('shows words it gives back as a result shows them, in its working and on the calling line', () => {
    const source = 'ok(a) = {\n    return a > 1 ? "yes" : "no"\n}\nr = ok(2)'
    const [call, line] = sheet(source).blocks.slice(1) as [GroupBlock, Block]
    expect((call.children[0] as { tex: string }).tex).not.toContain('\\mathtt')
    expect(line).toMatchObject({ tex: 'r = \\mathrm{ok}\\left(2\\right) = \\text{yes}' })
  })

  it('reads its lines as the sheet would where it\'s called, a variable passed in as that variable', () => {
    const measured = 'm = 2.00 kg pm 0.05 kg\nv = 3.0 m/s pm 0.1 m/s\nK = m * v^2 / 2'
    const inSheet = sheet(`${measured}\ndelta K\ndelta K / K`).blocks.slice(3).map(shownOf)
    const source = `UncertaintyCalc(A) = {\n    delta A\n    delta A / A\n}\n${measured}\nUncertaintyCalc(K)`
    expect(shown(source).at(-1)).toEqual({ title: '$UncertaintyCalc(K)$', lines: inSheet })
  })

  it('keeps the names its lines give values to its own, gone after each call', () => {
    const source = `${F}\nz = f(1, 2)\nq = a`
    expect(lineAt(source, 8).error).toBeUndefined()
    expect(lineAt(source, 9).error).toMatch(/a/)
  })

  it('reads variables from where it\'s defined, and carries units, sig figs and settings through', () => {
    expect(value('g = 9.81 m/s^2\nfall(t) = {\n    v = g * t\n    return v * t / 2\n}\nh = fall(2.0 s)')).toBe('20. m')
    expect(value('area(r):2 = {\n    s = r^2\n    return pi * s\n}\nA = area(1.234)')).toBe('4.8')
  })

  it('is worked out inside an expression, and from inside a one-line function', () => {
    expect(value(`${F}\nw = 2 * f(1.0, 2.0)`)).toBe('6.0')
    expect(value(`${F}\nk(u) = f(u, u) + 1\nw = k(2.0)`)).toBe('7.0')
  })

  it('holds anything a { } block does: text, blocks, functions of its own', () => {
    const source = [
      'report(m) = {',
      '    > The mass is {{m}}.',
      '    @scope(Inside) {',
      '        w = m * 9.81 m/s^2',
      '    }',
      '    double(u) = 2 * u',
      '    return double(m)',
      '}',
      'd = report(2.00 kg)',
    ].join('\n')
    expect(value(source)).toBe('4.00 kg')
    const call = sheet(source).blocks[1] as GroupBlock
    expect(call.called).toBe(true)
    expect(call.children.map((b) => b.kind)).toEqual([BLOCK_KIND.text, BLOCK_KIND.group, BLOCK_KIND.calc, BLOCK_KIND.calc])
  })

  it('shows a call to another function\'s block inside it as a block of its own, inside its own', () => {
    const source = `${F}\ng(u) = {\n    return f(u, 1)\n}\nr = g(2)`
    expect(value(source)).toBe('5')
    const call = sheet(source).blocks[2] as GroupBlock
    expect(shownOf(call)).toEqual({
      title: '$g(2)$',
      lines: [{ title: '$f(u, 1)$', lines: ['a = u^2 = 2^2 = 4', 'z = a+ y = 4+ 1 = 5', 'f(u, 1) = z = 5'] }, 'g(2) = f(u, 1) = 5'],
    })
  })

  describe('without a return line', () => {
    const SHOW = 'show(x) = {\n    y = 2 * x\n}'

    it('gives nothing back: called on a line of its own, the line is its block', () => {
      expect(shown(`${SHOW}\nshow(3)`).slice(1)).toEqual([{ title: '$show(3)$', lines: ['y = 2 x = 2\\times 3 = 6'] }])
    })

    it('can\'t be used in an expression, or given a name', () => {
      expect(lineAt(`${SHOW}\nk = show(3)`, 4).error).toMatch(/gives nothing back/)
      expect(lineAt(`${SHOW}\nk = 1 + show(3)`, 4).error).toMatch(/gives nothing back/)
    })
  })

  describe('calling itself', () => {
    const FACT = 'fact(n) = {\n    return n <= 1 ? 1 : n * fact(n - 1)\n}'

    it('works itself out, each call inside the last', () => {
      expect(value(`${FACT}\nr = fact(5)`)).toBe('120')
      expect(value(`${FACT}\nr = fact(1)`)).toBe('1')
      expect(value('fib(n) = {\n    a = n < 2 ? n : fib(n - 1) + fib(n - 2)\n    return a\n}\nr = fib(10)')).toBe('55')
    })

    it('says when it never stops', () => {
      expect(lineAt('loop(n) = {\n    return loop(n + 1)\n}\nr = loop(1)', 4).error).toMatch(/without ever stopping/)
    })
  })

  describe('what\'s wrong with one', () => {
    it('a return line with nothing after return, or in a block inside it', () => {
      expect(shown('f(x) = {\n    return\n}')[0]).toMatchObject({ lines: [expect.stringMatching(/after return/)] })
      expect(shown('f(x) = {\n    B {\n        return x\n    }\n}')[0]).toMatchObject({
        lines: [{ lines: [expect.stringMatching(/not in a block inside it/)] }],
      })
    })

    it('a line after its return line, never read', () => {
      const source = 'f(x) = {\n    return x\n    a = 2\n}\nr = f(3)'
      expect(shown(source)[0]).toMatchObject({ lines: ['f(x) = x', expect.stringMatching(/never read/)] })
      expect(value(source)).toBe('3')
    })

    it('a return line outside a function\'s block', () => {
      expect(lineAt('return 2', 1).error).toMatch(/function's block/)
    })

    it('a missing }', () => {
      expect((sheet('f(x) = {\n    return x').blocks[0] as GroupBlock).error).toMatch(/missing its closing/)
    })
  })

  it('tells the editor where the function is, and where its parameters and names are seen (not its calls\' lines)', () => {
    const source = `${F}\nz = f(1, 2)`
    const evaluated = sheet(source)
    expect(collectDefinitions(evaluated.blocks).get('f')).toEqual([1])
    const symbols = collectSymbols(evaluated, source)
    const named = (name: string) => symbols.filter((s) => s.name === name).map(({ kind, line, from, to }) => ({ kind, line, from, to }))
    expect(named('f')).toEqual([{ kind: 'function', line: 1, from: 1, to: 8 }])
    expect(named('x')).toEqual([{ kind: 'parameter', line: 1, from: 1, to: 7 }])
    expect(named('a')).toEqual([{ kind: 'variable', line: 2, from: 3, to: 7 }])
    expect([...collectResults(evaluated.blocks).keys()]).toEqual([8])
  })
})
