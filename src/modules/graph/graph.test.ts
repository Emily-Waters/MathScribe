/** @graph(): its functions and intervals, what it marks, its settings, and its drawings. */
import { describe, expect, it } from 'vitest'
import { last } from '../../test/helpers.ts'
import { EQUAL_AREA, PRINT_PALETTE, plotScales, plotSvg } from '../series/plotGraph.ts'
import { plotToLatex } from '../series/plotLatex.ts'
import { GRAPH_SETTINGS } from './settings.ts'
import { GRAPH_FUNCTION } from './syntax.ts'
import { SERIES_CALL } from '../series/syntax.ts'
import { settingsCalls } from '../series/tableText.ts'
import { settingsMenuOf } from '../series/settingsMenus.ts'

/** A graph line's figure, and what it says. */
const graph = (source: string) => {
  const line = last(source)
  return { ...line, plot: line.plot! }
}

/** The labels of the points marked on a graph. */
const labels = (source: string) => graph(source).plot.marks?.map((m) => m.label)

describe('@graph', () => {
  it('draws an expression in x, with its intercepts marked and listed', () => {
    const g = graph('@graph(x^2 - 4)')
    expect(g.error).toBeUndefined()
    expect(g.plot.series).toHaveLength(1)
    expect(g.plot.series[0].pieces).toHaveLength(1)
    expect(g.plot.settings.x).toMatchObject({ from: -10, to: 10 })
    expect(labels('@graph(x^2 - 4)')).toEqual(['(-2, 0)', '(2, 0)', '(0, -4)'])
    expect(g.tex).toContain('x\\text{-intercepts}\\ (-2, 0),\\ (2, 0)')
  })

  it('takes x as its own, and the sheet\'s other names', () => {
    expect(labels('x = 5\na = 2\n@graph(a * x - 4)')).toEqual(['(2, 0)', '(0, -4)'])
  })

  it('draws a sheet\'s function, by its name with x, named for it', () => {
    const g = graph('f(x) = x^2 - 1\n@graph(f(x); colour f red)')
    expect(g.error).toBeUndefined()
    expect(g.plot.series[0]).toMatchObject({ name: 'f', colour: 'red' })
    expect(labels('f(x) = x^2 - 1\n@graph(f(x))')).toEqual(['(-1, 0)', '(1, 0)', '(0, -1)'])
  })

  it('names a function, y = … or f(x) = …, and styles it by its name', () => {
    const g = graph('@graph(y = x, f(x) = x^2; colour y green, line f dotted)')
    expect(g.error).toBeUndefined()
    expect(g.plot.series.map((s) => [s.name, s.colour, s.dash])).toEqual([['y', 'green', 'solid'], ['f', undefined, 'dotted']])
  })

  it('marks where two functions meet, and lists them', () => {
    const g = graph('@graph(f = x^2, g = x + 2; intercepts off)')
    expect(g.plot.marks?.map((m) => [m.label, m.series])).toEqual([['(-1, 1)', undefined], ['(2, 4)', undefined]])
    expect(g.tex).toContain('(-1, 1),\\ (2, 4)')
  })

  it('takes an interval after a function: open and closed ends', () => {
    const g = graph('@graph(f = sqrt(x), 1 < x <= 4)')
    expect(g.error).toBeUndefined()
    expect(g.plot.settings.x).toMatchObject({ from: 1, to: 4 })
    const ends = g.plot.marks?.filter((m) => m.x === 1 || m.x === 4).map((m) => [m.label, m.open ?? false])
    expect(ends).toEqual([['(1, 1)', true], ['(4, 2)', false]])
    expect(graph('@graph(x^2, x >= 0)').plot.settings.x).toMatchObject({ from: -10, to: 10 })
  })

  it('marks an asymptote, a jump and a hole', () => {
    const asymptote = graph('@graph(1 / x)')
    expect(asymptote.plot.asymptotes).toEqual([{ x: 0 }, { slope: 0, intercept: 0 }])
    expect(asymptote.plot.series[0].pieces).toHaveLength(2)
    expect(asymptote.tex).toContain('\\text{asymptote}\\ x = 0')
    const jump = graph('@graph(floor(x); x from 0.5 to 1.5, intercepts off)')
    expect(jump.plot.marks?.map((m) => [m.label, m.open ?? false])).toEqual([['(1, 0)', true], ['(1, 1)', false]])
    const hole = graph('@graph((x^2 - 1) / (x - 1); intercepts off)')
    expect(hole.plot.marks?.map((m) => [m.label, m.open ?? false])).toEqual([['(1, 2)', true]])
  })

  it('finds horizontal and oblique asymptotes, but not the line a function is', () => {
    const tex = (source: string) => graph(source).tex
    expect(tex('@graph((2x^2 + 1) / (x^2 - 1))')).toContain('\\text{asymptote}\\ y = 2')
    expect(tex('@graph(x + 1 / x)')).toContain('\\text{asymptote}\\ y = x')
    expect(tex('@graph(2x - 3 + 1 / x)')).toContain('\\text{asymptote}\\ y = 2x - 3')
    expect(tex('@graph(atan(x))')).toContain('\\text{asymptotes}\\ y = -1.571,\\ y = 1.571')
    expect(graph('@graph(exp(x))').plot.asymptotes).toEqual([{ slope: 0, intercept: 0 }])
    expect(graph('@graph(log(x))').plot.asymptotes).toEqual([{ x: 0 }])
    for (const source of ['@graph(2x + 1)', '@graph(x^2)', '@graph(sqrt(x))', '@graph(x + sin(x))', '@graph(floor(x))', '@graph(floor(x); x from -5 to 5)']) {
      expect(graph(source).plot.asymptotes, source).toEqual([])
    }
    // (Not where the function has an interval's end: only as x runs off.)
    expect(graph('@graph(1 / x, 0 < x <= 5)').plot.asymptotes).toEqual([{ x: 0 }])
  })

  it('has its axes at one scale, the origin in the middle where it can be', () => {
    const scales = (source: string) => {
      const { plot } = graph(source)
      return plotScales(plot)
    }
    const { x, y } = scales('@graph(x^2)')
    // (Square, both −10 to 10 unless it says otherwise.)
    expect(EQUAL_AREA.width).toBe(EQUAL_AREA.height)
    expect(x).toMatchObject({ from: -10, to: 10 })
    expect(y).toMatchObject({ from: -10, to: 10 })
    expect(scales('@graph(x^3 + 50)').y).toMatchObject({ from: -10, to: 10 })
    expect(x.ticks[1] - x.ticks[0]).toBeCloseTo(y.ticks[1] - y.ticks[0])
    // (Curves away from 0 are shown from their end nearer it.)
    const high = scales('@graph(x^2 + 100)').y
    expect(high.from).toBeGreaterThan(95)
    expect(high.from).toBeLessThan(100)
    // (Both ends of the y axis set: as they say.)
    expect(scales('@graph(x^2; y from 0 to 100)').y).toMatchObject({ from: 0, to: 100 })
  })

  it('toggles the dots, the coordinates and the list apart', () => {
    const noDots = graph('@graph(x^2 - 4; dots off)')
    expect(noDots.plot.marks?.every((m) => !m.dot && m.label)).toBe(true)
    const noLabels = graph('@graph(x^2 - 4; coordinates off)')
    expect(noLabels.plot.marks?.every((m) => m.dot && !m.label)).toBe(true)
    expect(graph('@graph(x^2 - 4; list off)').tex).toBe('')
  })

  it('says what\'s wrong', () => {
    expect(last('@graph()').error).toMatch(/needs a function of x/)
    expect(last('@graph(-2 < x < 2)').error).toMatch(/after its function/)
    expect(last('@graph(x^2, x)').error).toBeUndefined()
    expect(last('@graph(x^2, 2 < x > 3)').error).toMatch(/interval is a condition/)
    expect(last('@graph(x m)').error).toMatch(/has units/)
    expect(last('@graph(sqrt(-1 - x^2))').error).toMatch(/no real values/)
    expect(last('@graph(x^2; colour red)').error).toMatch(/isn't a graph setting/)
    expect(last('p = @graph(x^2)').error).toMatch(/isn't named/)
  })

  it('reads and writes its settings, leaving out the defaults', () => {
    const text = 'x from -5 to 5, colour g red, line g dotted, intercepts off, coordinates off'
    const { settings, error } = GRAPH_SETTINGS.parse(text)
    expect(error).toBeUndefined()
    expect(GRAPH_SETTINGS.format(settings)).toBe(text)
  })

  it('is drawn with its pieces, dashes, asymptotes and marks, in SVG and LaTeX', () => {
    const { plot } = graph('@graph(f = 1 / x, g = x; line g dashed)')
    const svg = plotSvg(plot, PRINT_PALETTE)
    expect(svg).toContain('stroke-dasharray="8 5"')
    expect(svg.match(/<polyline/g)).toHaveLength(3)
    expect(svg).toContain('(1, 1)')
    const latex = plotToLatex(plot)
    expect(latex.match(/\\addplot\[color=\w+, no markers, thick/g)).toHaveLength(3)
    expect(latex).toContain('dashed, no markers, forget plot] coordinates {(0, ')
    expect(latex).toContain('\\node[anchor=south west, font')
  })

  it('has a ⚙ in the editor whose panel sets its settings, as a plot has', () => {
    const text = '@graph(x^2; dots off)\n@plot(x, y)'
    expect(settingsCalls(text).map((c) => c.kind)).toEqual([GRAPH_FUNCTION, SERIES_CALL.plot])
    const menu = settingsMenuOf(GRAPH_FUNCTION)!
    expect(menu.settings).toBe(GRAPH_SETTINGS)
    // (Its switches are checkboxes, set from the text and written back to it.)
    const boxes: { value: boolean; set: (on: boolean) => void }[] = []
    const panel = {
      section: () => null, row: () => null, choice: () => null, numberBox: () => null, textBox: () => null, withTip: () => null,
      checkBox: (value: boolean, set: (on: boolean) => void) => (boxes.push({ value, set }), null),
    }
    let saved = ''
    menu.settings.controls(panel, 'dots off', (t) => (saved = t))
    expect(boxes.map((b) => b.value)).toEqual([true, true, true, false, true, true])
    boxes[0].set(false)
    expect(saved).toBe('intercepts off, dots off')
  })

  // (Kept between runs, by what it read: a sheet function's definition, and each name it and the graph read.)
  it('is drawn again when a function it calls, or a name either reads, changes', () => {
    const yIntercept = (source: string) => labels(source)?.find((l) => l?.startsWith('(0,'))
    const sheet = (a: number, body: string) => `a = ${a}\nf(x) = ${body}\ng(a) = a + 1\n@graph(f(x) + g(x) + a)`
    expect(yIntercept(sheet(1, 'x + a'))).toBe('(0, 3)')
    expect(yIntercept(sheet(1, 'x + a'))).toBe('(0, 3)')
    // (a read in f, and by the graph after g's parameter of the same name.)
    expect(yIntercept(sheet(2, 'x + a'))).toBe('(0, 5)')
    expect(yIntercept(sheet(2, 'x + 2a'))).toBe('(0, 7)')
    expect(yIntercept(sheet(1, 'x + a'))).toBe('(0, 3)')
  })
})
