import { describe, expect, it } from 'vitest'
import { BREAK, meetings, readCurve, type Break, type Fn } from './analysis.ts'

const VIEW = { from: -10, to: 10 }

/** A curve's breaks of a kind, by x. */
const breaksOf = (breaks: Break[], kind: Break['kind']) => breaks.filter((b) => b.kind === kind).map((b) => b.x).sort((a, b) => a - b)

const close = (found: number[], expected: number[]) => {
  expect(found.length).toBe(expected.length)
  found.forEach((x, i) => expect(x).toBeCloseTo(expected[i], 9))
}

describe('readCurve', () => {
  it('draws a continuous function in one piece, with its roots', () => {
    const c = readCurve((x) => x * x - 4, VIEW)
    expect(c.pieces).toHaveLength(1)
    expect(c.breaks).toEqual([])
    close(c.roots, [-2, 2])
  })

  it('finds where a function touches 0', () => {
    close(readCurve((x) => (x - 0.3) ** 2, VIEW).roots, [0.3])
    close(readCurve((x) => x * x, VIEW).roots, [0])
    expect(readCurve((x) => x * x + 0.01, VIEW).roots).toEqual([])
  })

  it('finds every root of sin', () => {
    const c = readCurve(Math.sin, VIEW)
    close(c.roots, [-3, -2, -1, 0, 1, 2, 3].map((k) => k * Math.PI))
    expect(c.pieces).toHaveLength(1)
  })

  it('breaks at an asymptote, odd or even, and follows the curve in', () => {
    const odd = readCurve((x) => 1 / x, VIEW)
    close(breaksOf(odd.breaks, BREAK.asymptote), [0])
    expect(odd.pieces).toHaveLength(2)
    expect(odd.roots).toEqual([])
    expect(Math.max(...odd.pieces[1].map((p) => p.y))).toBeGreaterThan(1000)
    const even = readCurve((x) => 1 / (x - 0.37) ** 2, VIEW)
    close(breaksOf(even.breaks, BREAK.asymptote), [0.37])
    expect(even.pieces).toHaveLength(2)
  })

  it('finds every asymptote of tan', () => {
    const c = readCurve(Math.tan, VIEW)
    close(breaksOf(c.breaks, BREAK.asymptote), [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((k) => k * Math.PI))
    expect(c.pieces).toHaveLength(7)
  })

  it('marks a jump with its two sides and its value there', () => {
    const c = readCurve(Math.floor, { from: -2.3, to: 2.3 })
    const jumps = c.breaks.filter((b) => b.kind === BREAK.jump)
    expect(jumps.map((b) => b.x)).toEqual([-2, -1, 0, 1, 2])
    expect(jumps[3]).toMatchObject({ x: 1, left: 0, right: 1, value: 1 })
    expect(c.roots).toEqual([])
  })

  it('marks a hole, whether a sample lands on it or not', () => {
    const f: Fn = (x) => (x * x - 1) / (x - 1)
    const c = readCurve(f, VIEW)
    const holes = c.breaks.filter((b) => b.kind === BREAK.hole)
    expect(holes).toHaveLength(1)
    expect(holes[0]).toMatchObject({ x: 1 })
    expect((holes[0] as { y: number }).y).toBeCloseTo(2, 6)
    close(c.roots, [-1])
    const sinc = readCurve((x) => Math.sin(x) / x, VIEW)
    expect(sinc.breaks.filter((b) => b.kind === BREAK.hole).map((b) => b.x)).toEqual([0])
  })

  it('ends where its domain does, with a root at an end that is 0', () => {
    const c = readCurve((x) => Math.sqrt(x), VIEW)
    expect(c.pieces).toHaveLength(1)
    expect(c.pieces[0][0]).toEqual({ x: 0, y: 0 })
    expect(c.roots).toEqual([0])
    const circle = readCurve((x) => Math.sqrt(4 - x * x), VIEW)
    close(circle.roots, [-2, 2])
  })

  it('runs off to an asymptote where its domain ends (log)', () => {
    const c = readCurve(Math.log, VIEW)
    close(breaksOf(c.breaks, BREAK.asymptote), [0])
    close(c.roots, [1])
    expect(Math.min(...c.pieces[0].map((p) => p.y))).toBeLessThan(-20)
  })

  it('has nothing where the function has no values', () => {
    expect(readCurve(() => NaN, VIEW).pieces).toEqual([])
  })
})

describe('meetings', () => {
  it('finds where two curves cross or touch', () => {
    const f: Fn = (x) => x * x
    const g: Fn = (x) => x + 2
    close(meetings(f, g, [], [], VIEW), [-1, 2])
    close(meetings(f, () => 0, [], [], VIEW), [0])
  })

  it('not across an asymptote', () => {
    const f: Fn = (x) => 1 / x
    const c = readCurve(f, VIEW)
    close(meetings(f, () => 0.5, c.breaks, [], VIEW), [2])
  })
})
