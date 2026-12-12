/** An expression written as mathjs reads it, from its tokens: the core's writers, and the modules'. */
import { describe, expect, it } from 'vitest'
import { preprocess } from '../index.ts'
import { typedNumbers, writeParts } from './writer.ts'
import { lexExpression } from '../../tree/lexer.ts'
import { NODE_KIND } from '../../tree/nodes.ts'
import { report, sideBySide, statementUnits } from '../../../test/sideBySide.ts'
import { VECTOR_FUNCTION } from '../../../modules/vectors/syntax.ts'
import { SPECIES_FUNCTION } from '../../../modules/chemistry/syntax.ts'
import { value } from '../../../test/helpers.ts'

/** Variables on the sheet, for the shadowed-unit note. */
const isVariable = (id: string) => ['m', 'v'].includes(id)
const written = (src: string) => preprocess(src, isVariable).text

describe('the core’s writers', () => {
  it('writes a number with a unit as a quantity, the number as typed', () => {
    expect(written('g = 9.81 m/s^2')).toBe('g = (9.81 * unit("m/s^2"))')
    expect(written('m = 2.0 kg')).toBe('m = (lit("2.0") * unit("kg"))')
    expect(written('d = 3.0 µm')).toBe('d = (lit("3.0") * unit("um"))')
  })

  it('writes a unit after `to` as a unit, a micro sign too', () => {
    expect(written('v to km/h')).toBe('v to unit("km/h")')
    expect(written('f = 250. nm to µm')).toBe('f = (lit("250.") * unit("nm")) to unit("um")')
  })

  it('notes a unit that’s also a variable, with more terms after it', () => {
    expect(preprocess('E = 1/2 m v^2', isVariable).shadowed).toEqual(['m'])
    expect(preprocess('x = 5 m to cm', isVariable).shadowed).toEqual([])
    expect(preprocess('x = 5 m', isVariable).shadowed).toEqual([])
  })

  it('leaves a label in quotes as it is', () => {
    expect(written('"2 kg" + x')).toBe('"2 kg" + x')
  })
})

describe('the numbers in an expression, as typed', () => {
  it('are its number tokens: not digits in a unit, a formula or a label', () => {
    expect(typedNumbers('F = 2.00 kg * 9.81 m/s^2')).toEqual(new Map([[2, '2.00'], [9.81, '9.81']]))
    expect(typedNumbers('n = 1.0 mol {Ca^2+} + n_2')).toEqual(new Map([[1, '1.0']]))
    expect(typedNumbers('@table(t, x; fit linear) + "run 3"')).toEqual(new Map())
  })
})

describe('the modules’ kinds, as they’re written', () => {
  it('writes <…> as a vector where a value can start, with any unit after it (vectors)', () => {
    const v = VECTOR_FUNCTION
    expect(written('F = <3.0, 4.0> N')).toBe(`F = (${v}(lit("3.0"), lit("4.0")) * unit("N"))`)
    expect(written('c = cross(<1, 0, 0>, <0, 1, 0>)')).toBe(`c = cross(${v}(1, 0, 0), ${v}(0, 1, 0))`)
    expect(written('r = <max(1, 2), <1, 2>>')).toBe(`r = ${v}(max(1, 2), ${v}(1, 2))`)
    // (Comparisons are left alone.)
    expect(written('q = (a < b) and (c > d)')).toBe('q = (a < b) and (c > d)')
  })

  it('gives a value its species, after a unit or a value (chemistry)', () => {
    const of = SPECIES_FUNCTION.shown
    expect(written('n = 2 mol {EDTA}')).not.toContain('{')
    expect(written('m = n_1 {H2O}')).toBe(`m = ${of}(n_1, "H2O")`)
    expect(written('M = (18.02 g / 1 mol) {H2O}')).toBe(`M = ${of}(((18.02 * unit("g")) / (1 * unit("mol"))), "H2O")`)
    expect(written('x = r.H2O {H2O}')).toBe(`x = ${of}(r.H2O, "H2O")`)
    // (After nothing it can be given to, it's left for mathjs to explain.)
    expect(written('x = {H2O}')).toBe('x = {H2O}')
  })

  it('keeps a species with its unit through a bracketed uncertainty (chemistry)', () => {
    expect(value('n = (2.0 pm 0.1) mol {EDTA}')).toBe(value('n = 2.0 mol {EDTA} pm 0.1 mol {EDTA}'))
  })

  it('asks a kind’s extensions first, each passing what it doesn’t answer to its kind’s own writer (chemistry’s quantity)', () => {
    // (Chemistry's quantity answers a quantity with a species; one without is the core's.)
    expect(written('n = 2 mol {EDTA}')).toMatch(/^n = \(2 \* unit\("mol \w+"\)\)$/)
    expect(written('n = 2 mol')).toBe('n = (2 * unit("mol"))')
  })
})

describe('written from the expression’s structure (the printer)', () => {
  /** Parts written as they were before the structure was read: the lexer's, flat (preprocess first, for what it won't write at all). */
  const flat = (src: string) => {
    preprocess(src, isVariable)
    const notes = { isVariable, shadowed: new Set<string>() }
    return { text: writeParts(lexExpression(src), notes), shadowed: [...notes.shadowed] }
  }

  it('writes what the flat parts wrote, where a writer looks at what’s beside its part too', () => {
    for (const src of ['v to km/h', 'x = 2.0 mol to mmol {EDTA}', 'm = n_1 {H2O}', 'x = 5 m v', 'M = (18.02 g / 1 mol) {H2O}', 'y = 2 (x + 1) {H2O}']) {
      expect({ src, ...preprocess(src, isVariable) }).toEqual({ src, ...flat(src) })
    }
  })

  /** The kinds of statement whose expression the engine writes: a calculation, a constant, a function's block's return line. */
  const WORKED_OUT: ReadonlySet<string> = new Set([NODE_KIND.calc, NODE_KIND.constantLine, NODE_KIND.functionReturn])

  it('writes what the flat parts wrote, for every expression in every sheet', () => {
    const differences = sideBySide({
      units: (sheet) => statementUnits(sheet).filter(({ unit }) => WORKED_OUT.has(unit.kind)),
      old: (s) => flat(s.noted?.body ?? s.text),
      new: (s) => preprocess(s.noted?.body ?? s.text, isVariable),
    })
    expect(report(differences)).toBe('')
  })
})
