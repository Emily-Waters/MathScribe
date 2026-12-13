/** A line's shape: what it assigns to, before its `=`, as a node of its kind, and read. */
import { describe, expect, it } from 'vitest'
import { NODE_KIND, isToken, type SyntaxNode } from './nodes.ts'
import { SETTING_SHAPE, lexLine, lineShape, soleCall } from './shapes.ts'
import { textOf } from './codec.ts'
// (Installs the modules, whose rules the lexer reads by.)
import '../engine/index.ts'

/** The kind of node a line's left side is read as, and its text; undefined if none. */
const targetOf = (text: string) => {
  const target = lexLine(text).find((p) => !isToken(p))
  return target && !isToken(target) && [NODE_KIND.assigned, NODE_KIND.functionHead, NODE_KIND.unpack].includes(target.kind as never)
    ? `${target.kind}:${textOf(target)}`
    : undefined
}

describe('a line’s shape', () => {
  it('reads a name with its settings', () => {
    expect(targetOf('v:3:km/h = d / t')).toBe(`${NODE_KIND.assigned}:v:3:km/h`)
    expect(lineShape('n_Na:"Moles of {Na^+}" = 2.0 mol')).toMatchObject({
      target: { kind: NODE_KIND.assigned, name: 'n_Na', settings: [{ shape: SETTING_SHAPE.label, text: '"Moles of {Na^+}"', words: 'Moles of {Na^+}' }] },
      head: 'n_Na:"Moles of {Na^+}" =', value: '2.0 mol',
    })
    expect(lineShape('m_w:massName(H2O, l) = 2.0 g').target?.settings).toEqual([
      { shape: SETTING_SHAPE.template, text: 'massName(H2O, l)', template: 'massName', args: ['H2O', 'l'] },
    ])
  })

  it('reads a namespace’s member as a name assigned, its settings too', () => {
    expect(targetOf('measured.g:"$g_m$" = 9.8')).toBe(`${NODE_KIND.assigned}:measured.g:"$g_m$"`)
    expect(lineShape('H2SO4.H.m = 0.10 g')).toMatchObject({ target: { kind: NODE_KIND.assigned, name: 'H2SO4.H.m', settings: [] }, value: '0.10 g' })
    const [target] = lexLine('a.b:3 = 1') as SyntaxNode[]
    expect(target.parts[0]).toMatchObject({ kind: NODE_KIND.member })
  })

  it('reads each setting by its shape: a label, a template, sig figs, or anything else by its text', () => {
    const shapes = (text: string) => lineShape(text).target?.settings.map((s) => s.shape)
    expect(shapes('v:3:km/h:sci:exact:ijk:"v" = 1')).toEqual([
      SETTING_SHAPE.figures, SETTING_SHAPE.written, SETTING_SHAPE.written, SETTING_SHAPE.written, SETTING_SHAPE.written, SETTING_SHAPE.label,
    ])
    // (Only digits are sig figs; a template's arguments have no brackets in them, and what's called is a name.)
    expect(shapes('v:3.5:1e3:f(g(x)):@c(x) = 1')).toEqual([SETTING_SHAPE.written, SETTING_SHAPE.written, SETTING_SHAPE.written, SETTING_SHAPE.written])
  })

  it('reads a one-line function’s head, with settings for what it gives back', () => {
    expect(lineShape('f(x, y):3:deg = x + y')).toMatchObject({
      target: { kind: NODE_KIND.functionHead, name: 'f', settings: [{ text: '3' }, { text: 'deg' }], entries: ['x', 'y'] }, value: 'x + y',
    })
    // (No parameters: one entry, empty.)
    expect(lineShape('h() = 3').target?.entries).toEqual([''])
  })

  it('reads the names a tuple is unpacked into', () => {
    expect(lineShape('@tuple(r:3, theta:deg) = p')).toMatchObject({
      target: { kind: NODE_KIND.unpack, name: '@tuple', unpacked: [{ text: 'r:3' }, { text: 'theta:deg' }] }, value: 'p',
    })
    // (Each a name with its settings in the tree, an assigned node, its spaces kept outside it.)
    expect(targetOf('@tuple( r:3, theta) = p')).toBe(`${NODE_KIND.unpack}:@tuple( r:3, theta)`)
    const call = (lexLine('@tuple( r:3, theta) = p')[0] as SyntaxNode).parts[0] as SyntaxNode
    expect(call.parts.slice(1).filter((p) => !isToken(p)).map((p) => `${(p as SyntaxNode).kind}:${textOf(p)}`))
      .toEqual([`${NODE_KIND.assigned}:r:3`, `${NODE_KIND.assigned}:theta`])
  })

  it('leaves a line whose left side is none of these as its tokens', () => {
    for (const text of ['x + 1 = 2', 'delta F =', 'x == 3', 'x::: = 3', 'x:"open = 3', 'x :3 = 2', 'f(g(x)) = 2']) {
      expect(targetOf(text)).toBeUndefined()
    }
  })

  it('reads each unpacked name with its settings, or none where one isn’t a name', () => {
    expect(lineShape('@tuple(theta:3:deg, 2x, ) = p').target?.unpacked).toEqual([
      { text: 'theta:3:deg', target: { kind: NODE_KIND.assigned, name: 'theta', settings: [{ shape: SETTING_SHAPE.figures, text: '3' }, { shape: SETTING_SHAPE.written, text: 'deg' }] } },
      { text: '2x' },
      { text: '' },
    ])
  })

  it('reads a value that’s one call', () => {
    expect(soleCall(lineShape('@tuple(x, y) = @solve(x + y = 2, x - y = 0)').valueParts)).toMatchObject({
      callee: '@solve', args: 'x + y = 2, x - y = 0', argList: ['x + y = 2', 'x - y = 0'],
    })
    expect(soleCall(lineShape('x = @solve(x = 2, x) + 1').valueParts)).toBeUndefined()
  })

  it('splits a call’s arguments at its own commas, not those in brackets or quotes inside one', () => {
    expect(soleCall(lineShape('f(a, g(b, c), (d, e), "f, g", [1, 2])').valueParts)?.argList).toEqual(['a', 'g(b, c)', '(d, e)', '"f, g"', '[1, 2]'])
    expect(soleCall(lineShape('f()').valueParts)?.argList).toEqual([''])
  })
})
