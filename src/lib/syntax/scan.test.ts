/** A line scanned once: its strings, its note, and which bracket closes which, agreed on by everything that reads it. */
import { describe, expect, it } from 'vitest'
import { scan } from './scan.ts'
import { splitNote } from './notes.ts'
import { settingParts } from '../language/settings.ts'
import { lexExpression } from '../tree/lexer.ts'
import { NODE_KIND, isToken } from '../tree/nodes.ts'
// (Installs the modules, whose rules the lexer reads by.)
import '../engine/index.ts'

describe('a line scanned', () => {
  it('finds its strings, escapes and all, and a quote nothing closes is a stray character', () => {
    const text = 'x = "a\\"b" + "c'
    const { inString } = scan(text)
    expect([...text].map((_, i) => (inString(i) ? 's' : '.')).join('')).toBe('....ssssss.....')
  })

  it('starts the note at the first // outside a string', () => {
    expect(scan('F = m * a  // weight').noteAt).toBe(11)
    expect(scan('@import("http://x.csv")').noteAt).toBe(-1)
    expect(scan('x = "a // b"').noteAt).toBe(-1)
    expect(scan('x = "a  // b').noteAt).toBe(8)
  })

  it('pairs each kind of bracket with its own, outside strings', () => {
    const text = 'f(a[1], ")", (b))'
    const { closing, opening } = scan(text)
    expect(closing(1)).toBe(text.length - 1)
    expect(closing(3)).toBe(5)
    expect(opening(5)).toBe(3)
    expect(closing(13)).toBe(15)
    expect(scan('f(a[)').closing(1)).toBe(4)
    expect(scan('(a').closing(0)).toBe(-1)
  })
})

describe('an escaped quote, read the same way by everything', () => {
  it('doesn’t cut a note inside a string', () => {
    expect(splitNote('x = "a\\"b // c"  // note')).toEqual({ body: 'x = "a\\"b // c"', note: 'note' })
  })

  it('doesn’t end a call at a bracket inside a string', () => {
    const parts = lexExpression('f("a\\")", 2)')
    expect(parts.length).toBe(1)
    expect(!isToken(parts[0]) && parts[0].kind).toBe(NODE_KIND.call)
  })

  it('doesn’t split settings at a comma inside a quoted value', () => {
    expect(settingParts('title "Run \\"1\\", cart", rows 2-3')).toEqual(['title "Run \\"1\\", cart"', 'rows 2-3'])
  })
})
