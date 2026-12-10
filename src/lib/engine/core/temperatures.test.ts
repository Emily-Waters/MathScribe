/** Temperatures in °C and °F worked out in kelvin (temperatures.ts, and the maths library's onOffsetScale). */
import { describe, expect, it } from 'vitest'
import { last, value } from '../../../test/helpers.ts'

describe('a temperature in °C or °F, in arithmetic', () => {
  it('is worked out in kelvin, as a temperature', () => {
    expect(value('y = 2 * 20.0 celsius')).toBe('586.3 K')
    expect(value('n = 1.00 mol * 8.314 J/mol/K * 20.0 celsius')).toBe('2440 J')
  })

  it('stays as typed on its own, and with a change in temperature added', () => {
    expect(value('T = 20.0 celsius')).toBe('20.0 °C')
    expect(value('T = -20.0 celsius')).toBe('-20.0 °C')
    expect(value('T:celsius = 20.0 celsius + 5.0 K')).toMatch(/^25\.0/)
  })

  it('less another is a change in temperature, in K', () => {
    expect(value('d = 75.0 celsius - 20.0 celsius')).toBe('55.0 K')
    expect(value('d = 68.0 fahrenheit - 32.0 fahrenheit')).toBe('20.0 K')
  })

  it('keeps its decimal place in kelvin, so a reading of 0 °C counts (273 K)', () => {
    const solved = [
      'm_1 = 53.5 g', 'm_2 = 115 g', 'c = 4.184 J/g/celsius',
      'T_f:celsius = @solve(m_1*c*(T_f - 0 celsius) = -m_2*c*(T_f - 75.0 celsius), T_f)',
    ].join('\n')
    expect(value(solved)).toBe('51.2 °C')
    expect(last(solved).warning).toBeUndefined()
  })

  it('times a quantity per °C is a warning: a change in temperature is written in K', () => {
    const line = last('m = 2.500 g\nc = 4.180 J/(g*celsius)\nq:J = m * c * 10.00 celsius')
    expect(line.warning).toContain('For a change in temperature, write it in K')
    expect(last('m = 2.500 g\nc = 4.180 J/(g*celsius)\nq:J = m * c * 10.00 K').warning).toBeUndefined()
  })
})
