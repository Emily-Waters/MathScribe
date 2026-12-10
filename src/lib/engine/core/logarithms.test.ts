/** The logarithms as a sheet writes them: ln(x), log(x) and log(x, b) (writer.ts; LOGARITHM). */
import { describe, expect, it } from 'vitest'
import { last, value } from '../../../test/helpers.ts'

describe('a logarithm', () => {
  it('is ln(x) for the natural log, log(x) for base 10, and log(x, b) for base b', () => {
    expect(value('a = ln(4.0)')).toBe('1.39')
    expect(value('b = log(1000.)')).toBe('3.0000')
    expect(value('d = log(8.0, 2)')).toBe('3.00')
  })

  it('isn’t written with the library’s own names', () => {
    expect(last('e = log10(4.0)').error).toContain('write log(x) for base 10')
    expect(last('f = log2(8.0)').error).toContain('log(x, b) for base b')
  })

  it('that @solve rearranges a function into is read back as written', () => {
    expect(value('q(s) = @solve(10^z = s, z)\nr = q(100.)')).toBe('2.000')
  })
})
