/**
 * Suggestions as you type, and hover information: what's offered depends on
 * what's being typed and on scope, the same scope rules as the engine; what's
 * hovered is the token under the pointer, as the tree reads its line.
 */
import { describe, expect, it, vi } from 'vitest'
import { EditorState } from '@codemirror/state'
import { CompletionContext } from '@codemirror/autocomplete'
import { complete, hoverAt, intellisense, setSymbols } from './intellisense.ts'
import { collectSymbols } from '../lib/sheet/sheetIndex.ts'
import { sheet } from '../test/helpers.ts'

const SOURCE = [
  'a_0 = 0.530 angstrom', // 1
  'psi_prob(r, psi) = 4 * pi * r^2 * psi^2', // 2
  'KE(mass to kg, speed) = 1/2 * mass * speed^2', // 3
  'E_0 = 1.0 J', // 4
  'E_1 = 2.0 J', // 5
  '@scope(Hydrogen 1s) {', // 6
  '    psi_100 = 2', // 7
  '    p = psi_', // 8
  '}', // 9
  'x = ps', // 10
  'y = 2.5 ang', // 11
  'z = y to per', // 12
  'w = 3 * @h', // 13
  'v = 2 * KE(1 kg, 2 m/s)', // 14
  't = [1.2 s, 1.3 s]', // 15
  'u = t.c', // 16
  'q = t', // 17
  '# Heading ps', // 18
  '> prose ps', // 19
  'n = 1e5', // 20
  'k = 2.0 kg   // mass in kil', // 21
  'X = @chem.s', // 22
  '@ti', // 23
  'phi:3:de', // 24
  'Steps:', // 25
  '@tuple(r:3, theta:de', // 26
  'ang(y, x):3:de', // 27
  'polar(x, y):3:de', // 28
  '@text(Notes) {', // 29
  '    the mass ps', // 30
  '}', // 31
  'h = @n', // 32
  '@sci.', // 33
  'M = @chem.m', // 34
  'u = 3.0 m/mi', // 35
  'r = a_0 K', // 36
  'm = @chem.substance({H2SO4}).', // 37
  'm = @chem.substance({H2SO4}).H.', // 38
  'm = @chem.reaction({2 H2 + O2 -> 2 H2O}).H', // 39
  's = @plot(V, pH; fit linear).', // 40
  '> the energy was {{E_', // 41
  '# Energy {{E_', // 42
  '> so $E = {{E_', // 43
  'K:"Energy of {{E_', // 44
  '> done, {{E_0}} ps', // 45
  '> plotted against @na', // 46
  '# Steps @show.on', // 47
  '> as @g', // 48
  '> mail a@b', // 49
  '> against @name(E_0)', // 50
  '@align.only.val {', // 51
  '@chem.species edta = {EDTA^4-}', // 52
  '> the {edta} ion', // 53
  'rx = @chem.reaction({OH- + H3O+ -> 2 H2O})', // 54
  'g = rx.', // 55
  'g = rx.H3O.', // 56
  'v_f = 1 m/s // final velocity', // 57
  'g = v_f + rx.H2O.py', // 58
  'g = rx.H2O.', // 59
].join('\n')

/** The editor's state for SOURCE, with what the sheet defines. */
function stateOf(): EditorState {
  const state = EditorState.create({ doc: SOURCE, extensions: [intellisense] })
  return state.update({ effects: setSymbols.of(collectSymbols(sheet(SOURCE), SOURCE)) }).state
}

/** The labels suggested at the end of line `n`, filtered by what's typed. */
function suggestions(n: number): string[] | null {
  const state = stateOf()
  const pos = state.doc.line(n).to
  const result = complete(new CompletionContext(state, pos, false))
  if (!result) return null
  const typed = state.sliceDoc(result.from, pos).toLowerCase()
  return result.options.map((o) => o.label).filter((l) => l.toLowerCase().startsWith(typed))
}

describe('suggestions', () => {
  it('follow block scope', () => {
    expect(suggestions(8)).toEqual(['psi_prob', 'psi_100'])
    expect(suggestions(10)).toEqual(['psi_prob']) // psi_100 is local to the block
  })

  it('offer units after a number, and percent after to', () => {
    expect(suggestions(11)).toEqual(['angstrom'])
    expect(suggestions(12)).toEqual(['percent'])
  })

  it('offer units in a compound unit, and names (not units) after a name ending in a digit', () => {
    expect(suggestions(35)).toEqual(expect.arrayContaining(['min', 'mile']))
    expect(suggestions(36)).toEqual(['KE', 'k'])
  })

  it('offer the members of what a call makes, read off it, as after a name and a dot', () => {
    expect(suggestions(37)).toEqual(['M', 'n', 'm', 'H', 'S', 'O'])
    expect(suggestions(38)).toEqual(['n', 'm', 'M', 'w'])
    expect(suggestions(39)).toEqual(['H2', 'H2O'])
    expect(suggestions(40)).toEqual(['V', 'pH', 'slope', 'intercept', 'r2', 'chi2'])
  })

  it('offer a namespace’s members reached straight from it, as typed, a member’s own after its dot', () => {
    expect(suggestions(55)).toEqual(['OH', 'H3O', 'H2O'])
    expect(suggestions(56)).toEqual(['n', 'M', 'm', 'excess', 'H', 'O'])
  })

  it('say what each of a call’s members is, in a word or two, beside it', () => {
    const state = stateOf()
    const result = complete(new CompletionContext(state, state.doc.line(59).to, false))
    expect(Object.fromEntries(result!.options.map((o) => [o.label, o.detail]))).toMatchObject({ m: 'mass', M: 'molar mass', n: 'amount', py: '% yield' })
  })

  it('offer constants after @', () => {
    expect(suggestions(13)).toEqual(['@h', '@hbar'])
  })

  it('offer a layout’s words at the start of a line, and after one and a dot the others and the step words, not chosen yet', () => {
    expect(suggestions(23)).toEqual(['@titlepage'])
    expect(suggestions(33)).toEqual(['list', 'center', 'align', 'titlepage', 'columns', 'hidden', 'multiline', 'dec', 'name', 'sym', 'sub', 'sim', 'raw', 'val', 'unc', 'full', 'only', 'sheet', 'not'])
    expect(suggestions(32)).toEqual(['@N_A', '@name'])
  })

  it('offer @chem’s functions, but not the elements’ molar masses, which are the module’s own', () => {
    expect(suggestions(22)).toEqual(['substance'])
    expect(suggestions(34)).toEqual([])
  })

  it('offer display units after a : on the assigned name, but not after a block opener', () => {
    expect(suggestions(24)).toEqual(expect.arrayContaining(['deg', 'degC']))
    expect(suggestions(25)).toBeNull()
    expect(suggestions(26)).toEqual(expect.arrayContaining(['deg'])) // on a name being unpacked
    expect(suggestions(27)).toEqual(expect.arrayContaining(['deg'])) // on a function's result
    expect(suggestions(28)).toEqual(expect.arrayContaining(['deg']))
  })

  it('offer a series as itself and t[n] for its values rather than each one, and its statistics after a dot', () => {
    expect(suggestions(16)).toEqual(['count'])
    const doc = 't = [1.2 s, 1.3 s, 1.1 s]\nt_1 = 2 s\nq = t'
    let state = EditorState.create({ doc, extensions: [intellisense] })
    state = state.update({ effects: setSymbols.of(collectSymbols(sheet(doc), doc)) }).state
    const options = complete(new CompletionContext(state, doc.length, false))!.options
    const labels = options.map((o) => o.label)
    expect(labels).toEqual(expect.arrayContaining(['t', 't[n]', 't_1']))
    expect(labels).not.toContain('t__1')
    expect(options.find((o) => o.label === 't[n]')?.detail).toBe('series (3)')
  })

  it('stay quiet in headings, prose, numbers and notes', () => {
    expect(suggestions(18)).toBeNull()
    expect(suggestions(19)).toBeNull()
    expect(suggestions(20)).toBeNull()
    expect(suggestions(21)).toBeNull()
    expect(suggestions(30)).toBeNull() // prose in a @text block
  })

  it('offer names in a value being typed, `{{E_`, in prose, a heading, inline maths and a label', () => {
    for (const n of [41, 42, 43, 44]) expect(suggestions(n), `line ${n}`).toEqual(['E_0', 'E_1'])
    // (After a value that's closed, it's prose again.)
    expect(suggestions(45)).toBeNull()
  })

  it('offer builtins called bare in text, and a chain’s words after a dot, but not a constant alone or an @ in a word', () => {
    expect(suggestions(46)).toEqual(['@name'])
    expect(suggestions(47)).toEqual(['only'])
    expect(suggestions(48)).toEqual([])
    expect(suggestions(49)).toBeNull()
  })
})

/** A stand-in for the page's elements (the tests have no page): their text, in order. */
class Element {
  className = ''
  innerHTML = ''
  textContent = ''
  readonly children: Element[] = []
  append(...children: Element[]): void {
    this.children.push(...children)
  }
  get text(): string {
    return [this.textContent, ...this.children.map((c) => c.text)].filter(Boolean).join(' ')
  }
}

/** What hovering line `n` at the start of `word` (its first occurrence on the line) shows: what it covers, and its text. */
function hovered(n: number, word: string): { covers: string; text: string } | null {
  vi.stubGlobal('document', { createElement: () => new Element() })
  const state = stateOf()
  const line = state.doc.line(n)
  const info = hoverAt(state, line.from + line.text.indexOf(word) + 1)
  vi.unstubAllGlobals()
  return info && { covers: state.sliceDoc(info.from, info.to), text: (info.dom as unknown as Element).text }
}

describe('hover information', () => {
  it('is the token under the pointer: a name, a built-in member, a unit, a function', () => {
    expect(hovered(13, 'h')).toEqual({ covers: '@h', text: expect.stringContaining('Planck constant') })
    expect(hovered(1, 'angstrom')?.covers).toBe('angstrom')
    expect(hovered(14, 'KE')?.text).toMatch(/Defined on line 3/)
    expect(hovered(39, 'reaction')?.covers).toBe('@chem.reaction')
  })

  it('works in text too: a value’s names, and a builtin called bare', () => {
    expect(hovered(45, 'E_0')?.text).toMatch(/Defined on line 4/)
    expect(hovered(50, 'name')).toEqual({ covers: '@name', text: expect.stringContaining('How names are drawn') })
    expect(hovered(50, 'E_0')?.text).toMatch(/Defined on line 4/)
  })

  it('says what a name is: its line’s note, or what a call says its member is', () => {
    expect(hovered(58, 'v_f')?.text).toMatch(/final velocity.*Defined on line 57/)
    expect(hovered(58, 'py')?.text).toMatch(/Its percent yield.*Defined on line 54/)
  })

  it('reads a block opener’s word under the pointer, a step word on a layout’s chain too', () => {
    expect(hovered(51, 'only')?.text).toMatch(/Start from no steps/)
    expect(hovered(51, 'align')?.text).toMatch(/lined up at their first =/)
  })

  it('is a species’ formula, for its name in braces, in prose too', () => {
    expect(hovered(53, 'edta')?.covers).toBe('edta')
  })

  it('shows nothing for prose’s words, a note or a number', () => {
    expect(hovered(19, 'prose')).toBeNull()
    expect(hovered(21, 'mass')).toBeNull()
    expect(hovered(20, '1e5')).toBeNull()
  })
})
