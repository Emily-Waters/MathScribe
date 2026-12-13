/** A column's expression for a row: each series it uses as that row's value, by the expression's parts. */
import { describe, expect, it } from 'vitest'
import { withRowValues } from './columns.ts'

const SERIES = new Map([
  ['x', new Map([[3, 'x__3']])],
  ['t', new Map([[3, 't__3']])],
  ['s', new Map([[3, 's__3']])],
])

describe("a column's expression in a row", () => {
  it('has each series standing for a value as the row’s', () => {
    expect(withRowValues('x / t', SERIES, 3)).toBe('x__3 / t__3')
    expect(withRowValues('sqrt(x) * t[1]', SERIES, 3)).toBe('sqrt(x__3) * t__3[1]')
  })

  it('leaves what isn’t one: a call’s name, a member after its dot, a unit, a name after a number, an @ name', () => {
    expect(withRowValues('t(2) + x.t', SERIES, 3)).toBe('t(2) + x__3.t')
    expect(withRowValues('x / 2.0 s + 2 s + 2s', SERIES, 3)).toBe('x__3 / 2.0 s + 2 s + 2s')
    expect(withRowValues('@c * t', SERIES, 3)).toBe('@c * t__3')
    // (A row it has no value for, as it is.)
    expect(withRowValues('x / t', SERIES, 4)).toBe('x / t')
  })
})
