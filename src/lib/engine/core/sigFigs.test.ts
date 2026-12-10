/** Sig figs of logarithms and exponentials (sigFigs.ts). */
import { describe, expect, it } from 'vitest'
import { value } from '../../../test/helpers.ts'

describe('sig figs', () => {
  it('of a logarithm: as many decimal places as its argument has sig figs', () => {
    expect(value('x = ln(4.0)')).toBe('1.39')
    expect(value('P_1 = 100 torr\nP_2 = 400 torr\nx = ln(P_2 / P_1)')).toBe('1.4')
    expect(value('pH = -log(2.5e-4)')).toBe('3.60')
    expect(value('d = log(8.0, 2)')).toBe('3.00')
  })

  it('of an exponential: as many sig figs as its exponent has decimal places', () => {
    expect(value('v = exp(1.4)')).toBe('4')
    expect(value('a = 1.4\nu = 10^a')).toBe('30')
    expect(value('b = 2.50\nk = e^(-b)')).toBe('0.082')
  })

  it('not of a function of the sheet’s own, named as one of the library’s', () => {
    expect(value('exp(x) = 2 * x\ny = exp(4.0)')).toBe('8.0')
  })
})
