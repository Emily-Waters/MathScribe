import { describe, expect, it } from 'vitest'
import { endsInUncountedZeros, hasPointOrPower, readNumber, significandDigits } from './numberParts.ts'

describe('readNumber', () => {
  it('reads a number as typed into its parts', () => {
    expect(readNumber('2.50')).toEqual({ negative: false, whole: '2', fraction: '50', power: undefined })
    expect(readNumber('300.')).toEqual({ negative: false, whole: '300', fraction: '', power: undefined })
    expect(readNumber('-3e8')).toEqual({ negative: true, whole: '3', fraction: undefined, power: 8 })
    expect(readNumber('.5')).toEqual({ negative: false, whole: '', fraction: '5', power: undefined })
    expect(readNumber('1.96e+4')).toEqual({ negative: false, whole: '1', fraction: '96', power: 4 })
    expect(readNumber('6.0E-3')?.power).toBe(-3)
  })

  it('reads text that is not a number as nothing', () => {
    for (const text of ['', '.', 'e3', '1.2.3', 'x', '2 m']) expect(readNumber(text)).toBeUndefined()
  })

  it('answers what its figures need', () => {
    expect(significandDigits(readNumber('0.0250')!)).toBe('250')
    expect(hasPointOrPower(readNumber('300')!)).toBe(false)
    expect(hasPointOrPower(readNumber('3e2')!)).toBe(true)
    expect(endsInUncountedZeros(readNumber('-1500')!)).toBe(true)
    expect(endsInUncountedZeros(readNumber('0')!)).toBe(false)
    expect(endsInUncountedZeros(readNumber('300.')!)).toBe(false)
  })
})
