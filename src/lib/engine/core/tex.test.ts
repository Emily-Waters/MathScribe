/** How a unit is typeset (tex.ts unitTex). */
import { describe, expect, it } from 'vitest'
import { unitTex } from './tex.ts'
import { shownOutside } from './module.ts'
import { lines } from '../../../test/helpers.ts'

describe('a unit, typeset', () => {
  it('is shown as it’s read, left to right: a unit after * above the line, wherever it’s written', () => {
    expect(unitTex('J/g*celsius', shownOutside())).toBe('\\mathrm{J}\\cdot {}^{\\circ}\\mathrm{C}/\\mathrm{g}')
    expect(unitTex('J/mol/K', shownOutside())).toBe('\\mathrm{J}/(\\mathrm{mol}\\cdot \\mathrm{K})')
  })

  it('puts a unit typed with a negative power below the line', () => {
    expect(unitTex('J*g^-1*celsius^-1', shownOutside())).toBe(unitTex('J/(g*celsius)', shownOutside()))
    expect(unitTex('s^-1', shownOutside())).toBe('\\mathrm{s}^{-1}')
  })

  it('keeps one written plainly, or with brackets (as the library writes one), as it is', () => {
    expect(unitTex('kg*m/s^2', shownOutside())).toBe('\\mathrm{kg}\\cdot \\mathrm{m}/\\mathrm{s}^{2}')
    expect(unitTex('km/h', shownOutside())).toBe('\\mathrm{km}/\\mathrm{h}')
    expect(unitTex('J / (mol K)', shownOutside())).toBe('\\mathrm{J}/(\\mathrm{mol}\\cdot \\mathrm{K})')
    expect(unitTex('(kg m^2) / s^2', shownOutside())).toBe('\\mathrm{kg}\\cdot \\mathrm{m}^{2}/\\mathrm{s}^{2}')
  })

  it('shows a value typed as it is in the unit its working uses', () => {
    const [, c, q] = lines('m = 2.5 g\nc = 2.09 J/g*celsius\nq = m * c')
    const unit = '\\mathrm{J}\\cdot {}^{\\circ}\\mathrm{C}/\\mathrm{g}'
    expect(c.tex).toContain(unit)
    expect(q.tex).toContain(unit)
  })

  it('reads a unit with a group in brackets as one unit, shown and worked out as written', () => {
    const [, c, q] = lines('m = 2.500 g\nc = 4.180 J/(g*celsius)\nq:J = m * c * 10.00 K')
    expect(c.tex).toContain('\\mathrm{J}/(\\mathrm{g}\\cdot {}^{\\circ}\\mathrm{C})')
    expect(c.tex).not.toContain('\\mathrm{g}\\cdot \\mathrm{celsius}')
    expect(q.error).toBeUndefined()
    expect(q.tex).toContain('104.5')
  })
})
