/** An expression's top level, as the tree reads it (topLevel.ts). */
import { describe, expect, it } from 'vitest'
import { TOKEN_KIND, type Part } from './nodes.ts'
import { lexExpression, isTokenOf, partText } from './lexer.ts'
import { closingIndex, equationSides, levelled, openingIndex, piecesOf, splitFirst, splitWithin } from './topLevel.ts'

/** Parts as typed. */
const typed = (parts: readonly Part[]) => parts.map(partText).join('')
import { lineTokens } from '../engine/core/memberAccess.ts'

describe('the top level', () => {
  it('places every part where it is in the text, at its depth', () => {
    const text = 'a = (b + c) * f(x, y)'
    const parts = levelled(lexExpression(text))
    for (const { part, at } of parts) {
      const typed = 'text' in part ? part.text : undefined
      if (typed) expect(text.slice(at, at + typed.length)).toBe(typed)
    }
    const b = parts.find(({ part }) => isTokenOf(part, TOKEN_KIND.word, 'b'))!
    const open = parts.find(({ part }) => isTokenOf(part, TOKEN_KIND.delimiter, '('))!
    expect([b.depth, open.depth]).toEqual([1, 0])
  })

  it('splits parts at a delimiter outside brackets, nodes and quotes, each piece trimmed', () => {
    const pieces = (text: string, delimiter: string) => piecesOf(lexExpression(text), delimiter).map(typed)
    expect(pieces('f(a, b), [1, 2], c', ',')).toEqual(['f(a, b)', '[1, 2]', 'c'])
    expect(pieces('<3.0, 4.0> N, x', ',')).toEqual(['<3.0, 4.0> N', 'x'])
    expect(pieces('"KBr, solid", 2', ',')).toEqual(['"KBr, solid"', '2'])
    expect(pieces('n_1, 2.0 mol {Na^+}', ',')).toEqual(['n_1', '2.0 mol {Na^+}'])
    expect(pieces('x <= 4', '=')).toEqual(['x <= 4'])
    expect(pieces('', ',')).toEqual([''])
  })

  it('splits an equation at its one = (which a scan of the text got wrong)', () => {
    const sides = (text: string) => equationSides(lexExpression(text))?.map(typed) ?? null
    expect(sides('x^2 = 4')).toEqual(['x^2', '4'])
    expect(sides('a == b')).toEqual(['a', 'b'])
    expect(sides('f(x = 1) = 2')).toEqual(['f(x = 1)', '2'])
    expect(sides('"a = b" = c')).toEqual(['"a = b"', 'c'])
    expect(sides('a <= b')).toBeNull()
    expect(sides('a = b = c')).toBeNull()
  })

  it('splits at the first top-level part a test picks', () => {
    const isEquals = (p: Part) => isTokenOf(p, TOKEN_KIND.delimiter, '=')
    expect(splitFirst(lexExpression('f(a = 1) = 2 = 3'), isEquals)?.map(typed)).toEqual(['f(a = 1)', '2 = 3'])
    expect(splitFirst(lexExpression('a <= b'), isEquals)).toBeUndefined()
  })

  it('reads a flat list of tokens: a bracket\'s close, its opening, and what\'s directly in it', () => {
    const tokens = lineTokens(lexExpression('f(a, [b, c], d) + (e)')).map((l) => l.token)
    const at = (text: string, from = 0) => tokens.findIndex((t, i) => i >= from && t.text === text)
    const open = at('(')
    expect(tokens[closingIndex(tokens, open)].text).toBe(')')
    expect(closingIndex(tokens, at('a'))).toBe(-1)
    expect(openingIndex(tokens, closingIndex(tokens, open))).toBe(open)
    const isComma = (t: { t: string; text: string }) => t.t === TOKEN_KIND.delimiter && t.text === ','
    const values = splitWithin(tokens, open, closingIndex(tokens, open), isComma).map((ts) => ts.map((t) => t.text).join('').trim())
    expect(values).toEqual(['a', '[b, c]', 'd'])
    // (One still open: to the list's end.)
    const unclosed = lineTokens(lexExpression('[1, 2')).map((l) => l.token)
    expect(splitWithin(unclosed, 0, unclosed.length, isComma).length).toBe(2)
  })
})
