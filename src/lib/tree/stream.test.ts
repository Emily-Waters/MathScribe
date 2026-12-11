/** Reading a sheet a line at a time: a line carrying on a continued line is read alone, and parsed after a few parts that leave the parser where everything said does. */
import { describe, expect, it } from 'vitest'
import { carriedParts, lexExpression, partText, readAfter } from './lexer.ts'
import { stepLine, TOP, type LineState } from './stream.ts'
import { splitLines } from './index.ts'
import { isToken, type Part } from './nodes.ts'
// (The engine installs its modules as it loads: their rules, a species' and a table's settings, are then the lexer's.)
import '../engine/index.ts'

/** What a line carrying on after `said` reads as, its parts (as JSON): after what's carried, or (`whole`) as the part of everything said, with it, on one line that falls on it. */
const tail = (said: string, text: string, whole = false) =>
  JSON.stringify(whole ? partsFrom(lexExpression(`${said} ${text}`), said.length + 1) : readAfter(carriedParts(lexExpression(said)), text))

/** Parts from a place in their text on (a node it falls in by its parts from there, a token by its text from there). */
const partsFrom = (parts: readonly Part[], from: number): Part[] => {
  const out: Part[] = []
  let at = 0
  for (const p of parts) {
    const text = partText(p)
    if (at + text.length > from) {
      if (at >= from) out.push(p)
      else if (isToken(p)) out.push({ t: p.t, text: text.slice(from - at) })
      else out.push(...partsFrom(p.parts, from - at))
    }
    at += text.length
  }
  return out
}

/** Parts' text. */
const textOfParts = (parts: readonly Part[]) => parts.map(partText).join('')

/** What's carried after `said`, as text. */
const carriedText = (said: string) => textOfParts(carriedParts(lexExpression(said)))

describe('a continued line', () => {
  it('reads each line after what’s carried as it would after everything said', () => {
    // [said, the next line]: each case one where what's read depends on what came before.
    const cases: [string, string][] = [
      ['t = [1.21 s, 1.17 s,', '1.24 s]'],
      ['@table(t, x;', 'rows 2-3, lines grid)'],
      ['@table(t, x; rows 2-3,', 'lines grid)'],
      ['p = @plot(t,', 'x; fit linear)'],
      ['@tuple(r:3,', 'theta:deg) = p'],
      ['x = f(a, g(b,', 'c), d = 2)'],
      ['y = h(', 'g(b) + 1'],
      ['m = 2.0', 'kg'],
      ['x = 3 m to', 'cm'],
      ['n = 2.0 mol', '{EDTA}'],
      ['n = 2.0 mol ({EDTA},', '3)'],
    ]
    for (const [said, text] of cases) expect(tail(said, text), `${said} ⏎ ${text}`).toBe(tail(said, text, true))
  })

  it('reads a line alone: a quote, a brace or a `<` a line leaves open isn’t closed by a later one', () => {
    expect(tail('n = f("work, energy', 'and momentum")')).not.toContain('"t":"string"')
    expect(tail('F = <3.0,', '4.0> N')).not.toContain('vectors.vector')
    expect(tail('x = f(a,', '"b)')).not.toContain('"t":"string"')
  })

  it('carries a few parts however long it runs, so reading it takes time in step with its length', () => {
    const lines = splitLines(`t = [\n${Array.from({ length: 2000 }, (_, i) => `    ${(1 + i / 1000).toFixed(3)} s,`).join('\n')}\n]`)
    let state: LineState = TOP
    let longest = 0
    for (const line of lines) {
      state = stepLine(state, line).state
      longest = Math.max(longest, ...state.map((f) => textOfParts(f.carried ?? []).length))
    }
    // (Everything said would be some 24,000 characters by the end.)
    expect(longest).toBeLessThan(40)
    expect(state).toEqual(TOP)
  })

  it('carries each open call’s head and what’s said since the innermost one’s last comma, and no opener', () => {
    expect(carriedText('f({ a: 1, b: { c: 2 }, d: 3,')).toBe('f(,')
    expect(carriedText('f(a, {b, c,')).toBe('f(,')
    // (After an `=`: the name being assigned is over, so a unit after a `:` isn't one.)
    expect(carriedText('F = f(a, <3.0, 4.0,')).toBe('= f(,')
    expect(carriedText('m = 2.0')).toBe('m = 2.0')
  })
})
