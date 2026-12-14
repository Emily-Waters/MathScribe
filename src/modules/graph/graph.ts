/**
 * `@graph(x^2, g = sin(x), 1/x; x from -5 to 5)`: functions of x drawn as a
 * graph, as on graph paper, with where each crosses the axes, where it breaks
 * (asymptotes, jumps, holes), and where two meet marked, each point with its
 * coordinates; and those points listed under it. A function is an expression
 * in x (x is the graph's own, whatever the sheet calls x; every other name is
 * the sheet's), named or not (`g = sin(x)`, `f(x) = …`, or a sheet's function,
 * `f(x)`); a condition after it, `-2 < x <= 2`, is its interval. It's drawn as
 * the series module's plot (its figure), which draws it in every output.
 */
import {
  type FormLine, IS_NAME, LineForm, type LineResult, type ModuleHost, type Part, SIGIL, TEX_ALIGN, TEX_ROW_BREAK, TOKEN_KIND,
  compile, equationSides, evaluateCompiled, isQuantity, isTokenOf, levelled, symbolTex, textOf, trimmed, workKey,
} from '../../lib/plugin.ts'
import {
  LINE_DASH, SERIES_FIGURE, defaultPlotSettings, readCall, type PlotAsymptote, type PlotData, type PlotMark, type PlotSeries, type SeriesCall,
} from '../series/public.ts'
import { BREAK, endLine, meetings, readCurve, type Break, type Curve, type Domain, type Fn, type Line } from './analysis.ts'
import { parseGraphSettings, type GraphSettings } from './settings.ts'
import {
  ABOVE, BELOW, FUNCTION_OF_X, GRAPH_AXES, GRAPH_FUNCTION, GRAPH_VARIABLE, INTERVAL_SIGNS, LIST_TEX, MARK_NAME, POINT,
} from './syntax.ts'

/** What a graph's work is kept under (ModuleHost.keep), with its line. */
const GRAPH_KEY = GRAPH_FUNCTION

/** The call, as written: `@graph`. */
const GRAPH_CALLEE = `${SIGIL}${GRAPH_FUNCTION}`

/** The x axis's range when nothing says otherwise. */
const DEFAULT_VIEW: Domain = { from: -10, to: 10 }

/**
 * The y axis fitted to a graph with an asymptote: the middle of its values (these
 * fractions of them cut off at each end, where they run off), with this much of
 * that span again above and below.
 */
const FIT_ASYMPTOTES = { cut: 0.05, room: 0.5 } as const

/** How far past the axis's range a curve's points are drawn, in spans of it, before they're cut short (so pgfplots isn't given 10¹⁵). */
const DRAWN_PAST = 10

/** Coordinates as they're written: to this many significant figures; within `whole` of a whole number (relatively) it's that; within `zero` of the axis's span of 0, 0. */
const COORDINATE = { figures: 4, whole: 1e-9, zero: 1e-10 } as const

/** At most this many of a kind of mark are listed in a row under the graph (then how many more). */
const LIST_MOST = 6

/** How near a curve's every point must be to the line it comes to for it to be that line (relatively), not to have it as an asymptote. */
const ON_LINE = 1e-9

/** At most this many points are marked on a graph (the rest are left out). */
const MOST_MARKS = 100

/** An end of an interval: where, and whether it's taken in (`<=`) or not (`<`). */
interface End {
  at: number
  closed: boolean
}

/** A function the graph draws, as written. */
interface GraphFunction {
  /** Its name, if it has one (`g = …`, `f(x) = …`, a sheet's `f(x)`): what its settings call it. */
  name?: string
  /** How it's called in the legend and the list, as LaTeX: `g`, `f(x)`, or its expression's. */
  tex: string
  /** Its expression in x, as typed. */
  text: string
  /** Its interval's ends, if given. */
  from?: End
  to?: End
}

/** An entry's text, as typed. */
const said = (parts: readonly Part[]) => parts.map(textOf).join('').trim()

/** What an interval looks like, said when one can't be read. */
const INTERVAL_HELP = `An interval is a condition on ${GRAPH_VARIABLE} after its function: @graph(x^2, -2 < x <= 2), or @graph(sqrt(x), x >= 1)`

/**
 * A condition's pieces and signs, if it is one (`-2 < x <= 2`: [-2, x, 2] and
 * [<, <=]): split at its comparisons at its top level; null if it has none.
 */
function conditionOf(parts: readonly Part[]): { pieces: string[]; signs: string[] } | null {
  const pieces: Part[][] = [[]]
  const signs: string[] = []
  for (const { part, depth } of levelled(parts)) {
    const sign = depth === 0 ? INTERVAL_SIGNS.find((s) => isTokenOf(part, TOKEN_KIND.delimiter, s)) : undefined
    if (sign) {
      signs.push(sign)
      pieces.push([])
    } else pieces[pieces.length - 1].push(part)
  }
  return signs.length ? { pieces: pieces.map((p) => said(trimmed(p))), signs } : null
}

/** A condition read as an interval's ends (each a number, worked out here), or what's wrong with it. */
function intervalOf(condition: { pieces: string[]; signs: string[] }, host: ModuleHost): { from?: End; to?: End } | { error: string } {
  const { pieces, signs } = condition
  const below = signs.every((s) => s === BELOW.open || s === BELOW.closed)
  const above = signs.every((s) => s === ABOVE.open || s === ABOVE.closed)
  const at = pieces.indexOf(GRAPH_VARIABLE)
  if ((!below && !above) || at < 0 || pieces.length > 3 || (pieces.length === 3 && at !== 1)) return { error: `${INTERVAL_HELP}.` }
  const end = (piece: string, sign: string): End | { error: string } => {
    let value: unknown
    try {
      value = host.evaluateExpression(piece)
    } catch (e) {
      return { error: `An interval's end, ${piece}, couldn't be worked out: ${e instanceof Error ? e.message : e}` }
    }
    if (typeof value !== 'number' || !Number.isFinite(value)) return { error: `An interval's end, ${piece}, must be a plain number.` }
    return { at: value, closed: sign === BELOW.closed || sign === ABOVE.closed }
  }
  const ends: { from?: End; to?: End } = {}
  // (Below: what's before x is its lower end, after it its upper; above, the other way round.)
  const sides = [at > 0 ? { piece: pieces[at - 1], sign: signs[at - 1], lower: below } : undefined,
    at < pieces.length - 1 ? { piece: pieces[at + 1], sign: signs[at], lower: !below } : undefined]
  for (const side of sides) {
    if (!side) continue
    const e = end(side.piece, side.sign)
    if ('error' in e) return e
    if (side.lower) ends.from = e
    else ends.to = e
  }
  return ends
}

/** The functions a graph draws, from its entries (each function, and the interval after it), or what's wrong with them. */
function functionsOf(entries: readonly (readonly Part[])[], host: ModuleHost): GraphFunction[] | { error: string } {
  const functions: GraphFunction[] = []
  let lastWasInterval = false
  for (const entry of entries) {
    const condition = conditionOf(entry)
    if (condition) {
      const last = functions[functions.length - 1]
      if (!last || lastWasInterval) return { error: `${INTERVAL_HELP}: each function has one at most, after it.` }
      const interval = intervalOf(condition, host)
      if ('error' in interval) return interval
      Object.assign(last, interval)
      lastWasInterval = true
      continue
    }
    lastWasInterval = false
    const sides = equationSides(entry)
    if (sides) {
      // Named: `g = sin(x)`, or `f(x) = x^2`.
      const target = said(sides[0])
      const text = said(sides[1])
      const name = IS_NAME.test(target) ? target : FUNCTION_OF_X.exec(target)?.[1]
      if (!name) return { error: `A function is named by a name, or a name of ${GRAPH_VARIABLE}: g = sin(x), or f(x) = x^2; not ${target}.` }
      functions.push({ name, tex: name === target ? symbolTex(name) : host.expressionTex(target), text })
      continue
    }
    const text = said(entry)
    // A sheet's function, by its name with x: `f(x)`, named f.
    const own = FUNCTION_OF_X.exec(text)?.[1]
    const name = own && host.isUserFunction(own) ? own : undefined
    functions.push({ ...(name ? { name } : {}), tex: host.expressionTex(text), text })
  }
  return functions
}

/** A function's values as numbers, as `Fn` gives them; and, once it's been worked out, whether any had units, and the first error. */
interface Numeric {
  fn: Fn
  readonly withUnits: () => boolean
  readonly failure: () => string | undefined
}

/** A function's expression in x as a function of x (in a scope of its own, x set there), or what's wrong with it. */
function numericOf(text: string, host: ModuleHost): Numeric | { error: string } {
  const expanded = host.expandConstants(text)
  if (expanded.error) return { error: expanded.error }
  let code: ReturnType<typeof compile>
  try {
    code = compile(host.parse(expanded.text))
  } catch (e) {
    return { error: `${text} couldn't be read: ${e instanceof Error ? e.message : e}` }
  }
  const scope = host.scratchValues()
  let units = false
  let failure: string | undefined
  const fn: Fn = (x) => {
    scope.set(GRAPH_VARIABLE, x)
    let value: unknown
    try {
      value = evaluateCompiled(code, scope)
    } catch (e) {
      failure ??= e instanceof Error ? e.message : String(e)
      return NaN
    }
    if (typeof value === 'number') return value
    if (isQuantity(value)) units = true
    // (Not real, true or false, a unit: no value to draw.)
    return NaN
  }
  return { fn, withUnits: () => units, failure: () => failure }
}

/** A coordinate as it's written: `1.414`, `-2`, `0` (`scale`: its axis's span, under which a value is 0). */
function coordinate(v: number, scale: number): string {
  if (Math.abs(v) <= COORDINATE.zero * scale) return String(0)
  const whole = Math.round(v)
  if (Math.abs(v - whole) <= COORDINATE.whole * Math.max(1, Math.abs(v))) return String(whole)
  return String(Number(v.toPrecision(COORDINATE.figures)))
}

/** How a mark is written in the list: a point, an x, and a line's equation. */
interface Written {
  point: (x: number, y: number) => string
  x: (x: number) => string
  line: (l: Line) => string
}

/** A line's equation as the list writes it: `y = 0`, `y = x`, `y = 2x - 1` (its numbers as coordinates are). */
function lineTex(l: Line, span: { x: number; y: number }): string {
  const slope = coordinate(l.slope, 1)
  const intercept = coordinate(l.intercept, span.y)
  const zero = String(0)
  const x = slope === String(1) ? GRAPH_VARIABLE : slope === String(-1) ? `${LIST_TEX.negative}${GRAPH_VARIABLE}` : `${slope}${GRAPH_VARIABLE}`
  const right = slope === zero ? intercept
    : intercept === zero ? x
      : l.intercept < 0 ? `${x}${LIST_TEX.minus}${coordinate(-l.intercept, span.y)}` : `${x}${LIST_TEX.plus}${intercept}`
  return `${GRAPH_AXES.y}${LIST_TEX.equals}${right}`
}

/** A function as the graph draws it: its curve across its domain, and its interval's ends there. */
interface Drawn {
  g: GraphFunction
  numeric: Numeric
  domain: Domain
  curve: Curve
}

/** The last of some settings for a function by its name. */
const settingFor = <T extends { name: string }>(list: readonly T[], name: string | undefined) => (name === undefined ? undefined : list.findLast((c) => c.name === name))

/** Where a value is, as a fraction of some sorted values (their `q`th). */
const quantile = (sorted: readonly number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]

export class GraphForm extends LineForm {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    const call = readCall(line.parts, GRAPH_CALLEE, true)
    if (!call) return undefined
    if (call.name) return { tex: '', error: `A graph isn't named: write ${GRAPH_CALLEE}(…) on a line of its own.` }
    // (Kept between runs while every name it reads holds the same: it stores nothing, and its answer is plain data.)
    return host.keep(workKey(GRAPH_KEY, line.text), () => this.drawn(call, host))
  }

  /** The graph a call draws, and the points it marks listed. */
  private drawn(call: SeriesCall, host: ModuleHost): LineResult {
    const { settings, error: settingsError } = parseGraphSettings(call.settings)
    if (settingsError) return { tex: '', error: settingsError }
    const functions = functionsOf(call.columnParts, host)
    if ('error' in functions) return { tex: '', error: functions.error }
    if (!functions.length) return { tex: '', error: `${GRAPH_CALLEE}(…) needs a function of ${GRAPH_VARIABLE} to draw: ${GRAPH_CALLEE}(x^2).` }

    // The x axis: as its settings say, else the functions' intervals if every one has both ends, else −10 to 10.
    const bounded = functions.every((g) => g.from && g.to)
    const view: Domain = {
      from: settings.x.from ?? (bounded ? Math.min(...functions.map((g) => g.from!.at)) : DEFAULT_VIEW.from),
      to: settings.x.to ?? (bounded ? Math.max(...functions.map((g) => g.to!.at)) : DEFAULT_VIEW.to),
    }
    if (!(view.to > view.from)) return { tex: '', error: `The x axis's range is empty: from ${view.from} to ${view.to}.` }

    // Each function across its interval, on the axis.
    const drawn: Drawn[] = []
    for (const g of functions) {
      const numeric = numericOf(g.text, host)
      if ('error' in numeric) return { tex: '', error: numeric.error }
      const domain = { from: Math.max(view.from, g.from?.at ?? -Infinity), to: Math.min(view.to, g.to?.at ?? Infinity) }
      const curve = readCurve(numeric.fn, domain)
      if (numeric.withUnits()) return { tex: '', error: `${g.text} has units: a graph draws plain numbers (divide by the unit to draw its number).` }
      if (!curve.pieces.length) {
        const failure = numeric.failure()
        return { tex: '', error: failure ? `${g.text} couldn't be worked out: ${failure}` : `${g.text} has no real values from ${domain.from} to ${domain.to}.` }
      }
      drawn.push({ g, numeric, domain, curve })
    }

    const yExtent = this.yExtent(drawn)
    const span = { x: view.to - view.from, y: yExtent[1] - yExtent[0] || 1 }
    const point = (x: number, y: number) => `${POINT.open}${coordinate(x, span.x)}${POINT.between}${coordinate(y, span.y)}${POINT.close}`
    const marks: PlotMark[] = []
    const asymptotes: PlotAsymptote[] = []
    const mark = (x: number, y: number, series: number | undefined, open = false) => {
      if (marks.length >= MOST_MARKS || marks.some((m) => m.x === x && m.y === y)) return
      marks.push({ x, y, dot: settings.dots, ...(open ? { open } : {}), ...(settings.coordinates ? { label: point(x, y) } : {}), ...(series === undefined ? {} : { series }) })
    }
    // What's listed under the graph: each function's marks, a row for each kind, and where two meet.
    const rows: string[] = []
    /** A row of the list: what it's about (`f`, `f ∩ g`) on its first, then a kind of mark and its points, a long list cut short. */
    const row = (about: string | undefined, items: string[], kind?: string) => {
      const shown = items.length > LIST_MOST ? [...items.slice(0, LIST_MOST), LIST_TEX.more(items.length - LIST_MOST)] : items
      rows.push(`${about ?? ''}${TEX_ALIGN}${LIST_TEX.after}${kind ? `${kind}${LIST_TEX.space}` : ''}${shown.join(LIST_TEX.points)}`)
    }
    drawn.forEach(({ g, numeric, domain, curve }, i) => {
      let first = true
      const listed = (one: string, many: string, items: string[]) => {
        if (!items.length) return
        row(first ? `${g.tex}${LIST_TEX.colon}` : undefined, items, items.length > 1 ? many : one)
        first = false
      }
      if (settings.intercepts) {
        listed(MARK_NAME.xIntercept, MARK_NAME.xIntercepts, curve.roots.map((x) => {
          mark(x, 0, i)
          return point(x, 0)
        }))
        const y0 = 0 >= domain.from && 0 <= domain.to ? numeric.fn(0) : NaN
        if (Number.isFinite(y0)) {
          mark(0, y0, i)
          listed(MARK_NAME.yIntercept, MARK_NAME.yIntercept, [point(0, y0)])
        }
      }
      if (settings.discontinuities) {
        const written = { point, x: (x: number) => coordinate(x, span.x), line: (l: Line) => lineTex(l, span) }
        this.breaksOf(curve.breaks, i, mark, asymptotes, written, listed)
        this.endsOf(g, numeric.fn, curve, span.x, asymptotes, written, listed)
      }
      // Its interval's ends, where it has a value: closed if taken in, open if not.
      const ends = [g.from, g.to].flatMap((e) => (e && e.at >= view.from && e.at <= view.to && Number.isFinite(numeric.fn(e.at)) ? [e] : []))
      listed(MARK_NAME.endpoint, MARK_NAME.endpoints, ends.map((e) => {
        const y = numeric.fn(e.at)
        mark(e.at, y, i, !e.closed)
        return point(e.at, y)
      }))
    })
    if (settings.intersections) {
      drawn.forEach((a, i) => drawn.slice(i + 1).forEach((b) => {
        const overlap = { from: Math.max(a.domain.from, b.domain.from), to: Math.min(a.domain.to, b.domain.to) }
        const met = meetings(a.numeric.fn, b.numeric.fn, a.curve.breaks, b.curve.breaks, overlap).flatMap((x) => {
          const y = a.numeric.fn(x)
          if (!Number.isFinite(y)) return []
          mark(x, y, undefined)
          return [point(x, y)]
        })
        if (met.length) row(`${a.g.tex}${LIST_TEX.meets}${b.g.tex}${LIST_TEX.colon}`, met)
      }))
    }

    // The curves, cut short well past the y axis's range.
    const low = (settings.y.from ?? yExtent[0]) - DRAWN_PAST * span.y
    const high = (settings.y.to ?? yExtent[1]) + DRAWN_PAST * span.y
    const series: PlotSeries[] = drawn.map(({ g, curve }) => {
      const colour = settingFor(settings.colours, g.name)?.colour
      const dash = settingFor(settings.dashes, g.name)?.dash ?? LINE_DASH.solid
      return {
        ...(g.name ? { name: g.name } : {}),
        label: { tex: g.tex, words: g.text },
        points: [],
        pieces: curve.pieces.map((piece) => piece.map((p, n) => ({ n, x: p.x, y: Math.min(high, Math.max(low, p.y)) }))),
        curve: true,
        dash,
        ...(colour ? { colour } : {}),
      }
    })
    const plot: PlotData = {
      x: { name: GRAPH_AXES.x },
      y: { name: GRAPH_AXES.y },
      series,
      settings: this.plotSettings(settings, view),
      marks,
      asymptotes,
      fitTo: { y: yExtent },
      originAxes: true,
      equalAxes: true,
    }
    // (Its rows lined up at what each is about.)
    const tex = settings.list && rows.length ? `${LIST_TEX.open}${rows.join(` ${TEX_ROW_BREAK} `)}${LIST_TEX.close}` : ''
    return { tex, figure: { type: SERIES_FIGURE.plot, data: plot } }
  }

  /**
   * The lines a function comes to at its ends, its horizontal and oblique
   * asymptotes (each end it doesn't have an interval's end at): drawn dashed,
   * and listed. Not the line it is (y = 2x + 1 comes to itself).
   */
  private endsOf(
    g: GraphFunction, fn: Fn, curve: Curve, span: number, asymptotes: PlotAsymptote[], written: Written,
    listed: (one: string, many: string, items: string[]) => void,
  ): void {
    const lines: Line[] = []
    for (const side of [g.from ? undefined : -1, g.to ? undefined : 1]) {
      if (side === undefined) continue
      const line = endLine(fn, side, span)
      if (!line) continue
      const on = (p: { x: number; y: number }) => Math.abs(p.y - (line.slope * p.x + line.intercept)) <= ON_LINE * (1 + Math.abs(p.y))
      if (curve.pieces.every((piece) => piece.every(on))) continue
      if (lines.some((l) => written.line(l) === written.line(line))) continue
      lines.push(line)
      asymptotes.push(line)
    }
    listed(MARK_NAME.asymptote, MARK_NAME.asymptotes, lines.map((l) => written.line(l)))
  }

  /** A curve's breaks marked: asymptotes dashed; a jump's ends and a hole as dots, open where the curve doesn't reach. */
  private breaksOf(
    breaks: readonly Break[], series: number, mark: (x: number, y: number, series: number, open?: boolean) => void, asymptotes: PlotAsymptote[],
    written: Written, listed: (one: string, many: string, items: string[]) => void,
  ): void {
    const found = { asymptotes: [] as string[], jumps: [] as string[], holes: [] as string[] }
    for (const b of breaks) {
      if (b.kind === BREAK.asymptote) {
        asymptotes.push({ x: b.x })
        found.asymptotes.push(`${GRAPH_VARIABLE}${LIST_TEX.equals}${written.x(b.x)}`)
      } else if (b.kind === BREAK.jump) {
        mark(b.x, b.left, series, b.value !== b.left)
        mark(b.x, b.right, series, b.value !== b.right)
        if (b.value !== undefined && b.value !== b.left && b.value !== b.right) mark(b.x, b.value, series)
        found.jumps.push(`${GRAPH_VARIABLE}${LIST_TEX.equals}${written.x(b.x)}`)
      } else if (b.kind === BREAK.hole) {
        mark(b.x, b.y, series, true)
        if (b.value !== undefined) mark(b.x, b.value, series)
        found.holes.push(written.point(b.x, b.y))
      }
    }
    listed(MARK_NAME.asymptote, MARK_NAME.asymptotes, found.asymptotes)
    listed(MARK_NAME.jump, MARK_NAME.jumps, found.jumps)
    listed(MARK_NAME.hole, MARK_NAME.holes, found.holes)
  }

  /**
   * The y values the axis is fitted to: every curve's, or, if one runs off to an
   * asymptote, the middle of them with room above and below (where it's worth seeing).
   */
  private yExtent(drawn: readonly Drawn[]): [number, number] {
    const ys = drawn.flatMap((d) => d.curve.pieces.flatMap((piece) => piece.map((p) => p.y))).sort((a, b) => a - b)
    if (!drawn.some((d) => d.curve.breaks.some((b) => b.kind === BREAK.asymptote))) return [ys[0], ys[ys.length - 1]]
    const low = quantile(ys, FIT_ASYMPTOTES.cut)
    const high = quantile(ys, 1 - FIT_ASYMPTOTES.cut)
    const room = (high - low || 1) * FIT_ASYMPTOTES.room
    return [low - room, high + room]
  }

  /** The plot's settings for a graph's: its axes' ranges, labels, title and legend. */
  private plotSettings(settings: GraphSettings, view: Domain) {
    return {
      ...defaultPlotSettings(),
      x: { from: view.from, to: view.to, log: false },
      y: { from: settings.y.from, to: settings.y.to, log: false },
      ...(settings.title ? { title: settings.title } : {}),
      ...(settings.legend ? { legend: settings.legend } : {}),
      ...(settings.xLabel ? { xLabel: settings.xLabel } : {}),
      ...(settings.yLabel ? { yLabel: settings.yLabel } : {}),
    }
  }
}
