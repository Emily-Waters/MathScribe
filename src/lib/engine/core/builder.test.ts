/**
 * An expression built as the maths library's nodes from its parts (builder.ts),
 * the same as the library makes of the text the writers write (writer.ts), so
 * the text is never needed where the tree can build (TOKENS.md, step 7c).
 */
import { describe, expect, it } from 'vitest'
import { NotBuilt, buildConversionUnit, buildExpression, buildFormulaSides } from './builder.ts'
import { formulaSides, preprocess } from './writer.ts'
import { copyExpr, exprShape, findAll, isConstant, parse, transform, typedNumber, type OperatorExpr } from '../../maths/library/index.ts'
import { lexExpression } from '../../tree/lexer.ts'
import { readExpression } from '../../tree/expressions.ts'
import { NODE_KIND, isToken, type SyntaxNode } from '../../tree/nodes.ts'
import { report, sideBySide, statementUnits } from '../../../test/sideBySide.ts'

/** Variables on the sheet, for the shadowed-unit note. */
const isVariable = (id: string) => ['m', 'v'].includes(id)

/** An expression as the library reads its written text, and as built: each its shape and the units noted. */
const fromText = (src: string) => {
  const { text, shadowed } = preprocess(src, isVariable)
  return { shape: exprShape(parse(text)), shadowed }
}
const built = (src: string) => {
  const { expr, shadowed } = buildExpression(src, isVariable)
  return { shape: exprShape(expr), shadowed }
}

/** Whether the tree builds an expression (not leaving it to the library's reading of its text, nor saying what's wrong with it). */
const builds = (src: string) => {
  try {
    buildExpression(src, isVariable)
    return true
  } catch (e) {
    expect(e instanceof NotBuilt || e instanceof Error).toBe(true)
    return false
  }
}

describe('building expressions from their parts', () => {
  it('builds what the library reads from the written text', () => {
    for (const src of [
      'g = 9.81 m/s^2', 'm = 2.0 kg', 'v to km/h', 'x = 2.0 mol to mmol {EDTA}', 'm = n_1 {H2O}', 'x = 5 m v', 'M = (18.02 g / 1 mol) {H2O}',
      'y = 2 (x + 1) {H2O}', '1/2 x + 2 x y', '-2^2', '2^-1', '5!', '[1, 2; 3, 4]\'', '1:2:9', '1 < 2 < 3', '1 < 2 and not false',
      '3 > 2 ? 1 : 0', '7 % 3', '7 mod 3', '5 %', '5 % * 2', 'x = 5 %', '"a\\b \\"q\\" \\\\ c"', 'true', 'NaN', '32pi',
      'ln(2) + log(100) + log(8, 2)', 'f(a, b) = a * b + 1', '<3.0, 4.0> N', '<x + 1, 2 * y>', '2.50e3 * 1.0', '2.0 m in cm', '',
    ]) expect({ src, ...built(src) }).toEqual({ src, ...fromText(src) })
  })

  it('says what the library would of what isn’t a function here', () => {
    expect(() => buildExpression('log10(2)', isVariable)).toThrow('log10 isn\'t a function here')
    expect(() => buildExpression('(1, 2)', isVariable)).toThrow('A bracketed list with commas')
  })

  it('says where an uncertainty can be written, for one inside an expression the library is given', () => {
    for (const src of ['(2.0 pm 0.1) kg * x', '<(1 pm 0.1), 2> m', 'f(x) = (2.0 pm 0.1) * x']) {
      expect(() => buildExpression(src, isVariable)).toThrow('pm gives a value its uncertainty')
    }
    expect(() => buildExpression('delta x', isVariable)).toThrow('delta x is an uncertainty')
  })

  it('leaves to the library what the tree reads as an error, or as MathScribe’s own', () => {
    for (const src of ['2 * * 3', 'x = to m', 't[2:]', '{}']) {
      expect({ src, builds: builds(src) }).toEqual({ src, builds: false })
    }
  })

  it('keeps each number’s form as typed on its node, through a transform and a copy', () => {
    const { expr } = buildExpression('x = 2.00 * 2 + 0.0004 * y', isVariable)
    const typed = (e: typeof expr) => findAll(e, (n) => typedNumber(n) !== undefined).map((n) => typedNumber(n))
    expect(typed(expr)).toEqual(['2.00', '2', '0.0004'])
    expect(typed(copyExpr(expr))).toEqual(['2.00', '2', '0.0004'])
    // (A part a transform leaves is the same part; one it makes is worked out, not typed.)
    expect(typed(transform(expr, (n) => (isConstant(n) && n.value === 2 ? parse('3') : n)))).toEqual(['2.00', '0.0004'])
  })

  it('builds a formula’s sides with every name a symbol', () => {
    for (const src of ['E_k = 1/2 m v^2', 'F = m * a', 'p = 2 m v', 'x = 2.0 kg']) {
      const sides = buildFormulaSides(src).map((e) => e && exprShape(e))
      expect({ src, sides }).toEqual({ src, sides: formulaSides(src).map((s) => exprShape(parse(s))) })
    }
    expect(buildFormulaSides('= x')[0]).toBeUndefined()
  })

  it('builds a conversion’s unit, a species with it', () => {
    for (const src of ['x to km/h', 'x to mol {EDTA}']) {
      const [conversion] = readExpression(lexExpression(src)).filter((p): p is SyntaxNode => !isToken(p) && p.kind === NODE_KIND.binary)
      const [, unit] = (parse(preprocess(src, isVariable).text) as OperatorExpr).args
      expect(exprShape(buildConversionUnit(conversion))).toBe(exprShape(unit))
    }
  })

  /** The kinds of statement whose expression the engine works out: a calculation, a constant, a function's block's return line. */
  const WORKED_OUT: ReadonlySet<string> = new Set([NODE_KIND.calc, NODE_KIND.constantLine, NODE_KIND.functionReturn])

  it('builds what the library reads, for every expression in every sheet it builds', () => {
    const differences = sideBySide({
      units: (sheet) => statementUnits(sheet).filter(({ unit }) => WORKED_OUT.has(unit.kind) && builds(unit.noted?.body ?? unit.text)),
      old: (s) => fromText(s.noted?.body ?? s.text),
      new: (s) => built(s.noted?.body ?? s.text),
    })
    expect(report(differences)).toBe('')
  })
})
