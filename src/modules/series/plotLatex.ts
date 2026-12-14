/**
 * A plot as LaTeX: a pgfplots graph, with the axes, ticks, colours and legend
 * the drawing has (plotGraph.ts), so the export matches the Rendered tab.
 */
import { TEX_LIST, TEX_THIN_SPACE, latexKit, symbolTex } from '../../lib/plugin.ts'
import {
  FIT_LEGEND, NAMED_COLOURS, axisTicks, plotArea, chosenColours, labelPlaces, styleOf, labelledAxes, plotScales, tickLabelTex, type AxisUnit, type PlotData, type PlotName,
  type Scale,
} from './plotGraph.ts'
import { LEGEND_POSITION, LINE_DASH, PLOT_STYLE, showsLegend, type LegendPosition, type LineDash, type PlotColour } from './plotSettings.ts'

/** What a document with a plot in it needs in its preamble. */
export const PLOT_PREAMBLE = ['% Plots.', '\\usepackage{pgfplots}', '\\pgfplotsset{compat=1.18}'] as const

/** Each series' colour, in order (xcolor names, as pgfplots loads xcolor). */
const PLOT_COLOURS = ['blue', 'orange', 'teal', 'violet', 'brown', 'cyan']

/** Where pgfplots puts a legend, for each place a plot's settings can say (`off` has none: showsLegend). */
const LEGEND_PLACE: Record<LegendPosition, string> = {
  [LEGEND_POSITION.topLeft]: 'north west',
  [LEGEND_POSITION.topRight]: 'north east',
  [LEGEND_POSITION.bottomLeft]: 'south west',
  [LEGEND_POSITION.bottomRight]: 'south east',
  [LEGEND_POSITION.outside]: 'outer north east',
  [LEGEND_POSITION.off]: '',
}

/** How a line's dashes are drawn, as pgfplots' option (none for solid). */
const DASH_OPTION: Record<LineDash, string[]> = { [LINE_DASH.solid]: [], [LINE_DASH.dashed]: ['dashed'], [LINE_DASH.dotted]: ['densely dotted'] }

/** The axes through 0 (a graph's): their colour, darker than the grid. */
const ORIGIN_AXIS = 'black!55'

/** An asymptote's colour: grey, so it isn't taken for a curve. */
const ASYMPTOTE = 'gray'

/** How wide a plot with axes at one scale is drawn, its area alone, as a fraction of the line (its height then as the drawing's area is). */
const EQUAL_WIDTH = 0.7

/** A mark where two curves cross: in the text's colour. */
const MARK_TEXT = 'black'

/** An open dot's inside: the page's. */
const MARK_OPEN = 'white'

/** A marked point's coordinates beside it, as a node: small, a little away from it. */
const MARK_LABEL = 'font=\\scriptsize, inner sep=3pt'

/** Which side of a label its point is on, as its node's anchor: a label above and to the right is anchored south west. */
const MARK_ANCHOR = { above: 'south', below: 'north', right: 'west', left: 'east' } as const

/** A colour's shade (`#d62728`) as xcolor writes it in a pgfplots option: `{rgb,255:red,214;green,39;blue,40}`. */
function rgbColour(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `{rgb,255:red,${r};green,${g};blue,${b}}`
}

/** A number for pgfplots: plain, without float noise. */
const plotNumber = (v: number) => String(Number(v.toPrecision(10)))

/**
 * An axis's or series' name and unit as LaTeX: `$t\,[\mathrm{s}]$`; with the
 * power of ten an axis's ticks share, if they do (axisTicks): `$d\,[10^{-3}\,\mathrm{m}]$`.
 */
function plotLabel(p: PlotName & { unit?: string; unitShown?: AxisUnit }, power?: number): string {
  const name = p.label?.tex ?? (p.name ? symbolTex(p.name) : p.expr ? `\\text{${latexKit.escapeTex(p.expr)}}` : '')
  const scale = power === undefined ? '' : `${p.unit ? '' : '\\times '}10^{${power}}`
  const inside = [scale, p.unitShown?.tex ?? ''].filter(Boolean).join(TEX_THIN_SPACE)
  const unit = inside ? `\\left[${inside}\\right]` : ''
  const label = [name, unit].filter(Boolean).join(TEX_THIN_SPACE)
  // (None at all: several unitless series sharing the axis, named in the legend. An empty `$$` would be display maths.)
  return label ? `$${label}$` : ''
}

/**
 * A plot as a pgfplots graph: its points (with error bars for uncertainties, unless its settings say not),
 * lines between them if its style says so, and its fits as dashed lines.
 */
export function plotToLatex(plot: PlotData): string {
  const { settings } = plot
  // (The axes the drawing has, plotScales: the same range and ticks, each labelled as the drawing labels it,
  // not by pgfplots' own scaling, which writes 1·10⁻² under every tick; and a fit drawn across the whole x range.)
  const scales = plotScales(plot)
  const ticks = { x: axisTicks(scales.x, settings.x.log), y: axisTicks(scales.y, settings.y.log) }
  const legend = showsLegend(settings, plot.series.length)
  // (Each axis by its own name if the settings give one: xlabel "Extension".)
  const axes = labelledAxes(plot)
  const axisOptions = (axis: 'x' | 'y', s: Scale) => [
    `${axis}min=${plotNumber(s.from)}`, `${axis}max=${plotNumber(s.to)}`,
    `${axis}tick={${s.ticks.map(plotNumber).join(TEX_LIST)}}`, `${axis}ticklabels={${ticks[axis].labels.map(tickLabelTex).join(TEX_LIST)}}`,
  ]
  // (Axes at one scale have their area the drawing's shape exactly, its labels outside it; others, the whole picture's size.)
  const size = plot.equalAxes
    ? ['scale only axis', `width=${EQUAL_WIDTH}\\linewidth`, `height=${plotNumber(EQUAL_WIDTH * plotArea(plot).height / plotArea(plot).width)}\\linewidth`]
    : ['width=0.8\\linewidth', 'height=0.5\\linewidth']
  const options = [
    ...size, 'grid=major', 'scaled ticks=false',
    `xlabel={${plotLabel(axes.x, ticks.x.power)}}`, `ylabel={${plotLabel(axes.y, ticks.y.power)}}`,
    ...(settings.title ? [`title={${latexKit.escapeTex(settings.title)}}`] : []),
    ...(settings.x.log ? ['xmode=log'] : []),
    ...(settings.y.log ? ['ymode=log'] : []),
    ...axisOptions('x', scales.x),
    ...axisOptions('y', scales.y),
    ...(legend ? [`legend pos=${LEGEND_PLACE[settings.legend ?? LEGEND_POSITION.topLeft]}`, 'legend cell align=left'] : []),
  ]
  const lines = ['\\begin{center}', '\\begin{tikzpicture}', `\\begin{axis}[${options.join(', ')}]`]
  // The axes through 0, where they're on it (a graph's), under everything.
  const { x: sx, y: sy } = scales
  const segment = (a: readonly [number, number], b: readonly [number, number]) =>
    `(${plotNumber(a[0])}, ${plotNumber(a[1])}) (${plotNumber(b[0])}, ${plotNumber(b[1])})`
  if (plot.originAxes) {
    if (sx.from < 0 && sx.to > 0 && !settings.x.log) lines.push(`\\addplot[${ORIGIN_AXIS}, no markers, forget plot] coordinates {${segment([0, sy.from], [0, sy.to])}};`)
    if (sy.from < 0 && sy.to > 0 && !settings.y.log) lines.push(`\\addplot[${ORIGIN_AXIS}, no markers, forget plot] coordinates {${segment([sx.from, 0], [sx.to, 0])}};`)
  }
  // Asymptotes, dashed across the plot in grey, under the curves.
  for (const a of plot.asymptotes ?? []) {
    if ('x' in a) {
      if (a.x > sx.from && a.x < sx.to) lines.push(`\\addplot[${ASYMPTOTE}, dashed, no markers, forget plot] coordinates {${segment([a.x, sy.from], [a.x, sy.to])}};`)
    } else {
      const at = (x: number) => a.slope * x + a.intercept
      lines.push(`\\addplot[${ASYMPTOTE}, dashed, no markers, forget plot] coordinates {${segment([sx.from, at(sx.from)], [sx.to, at(sx.to)])}};`)
    }
  }
  // Each series' line colour, by its place, for its marks.
  const colours: string[] = []
  plot.series.forEach((s, i) => {
    // Its colours: its own, unless the plot's settings choose one for a part (as RGB: the drawing's shade).
    const own = PLOT_COLOURS[i % PLOT_COLOURS.length]
    const chosen = chosenColours(plot, s)
    const of = (c: PlotColour | undefined) => (s.colour ? rgbColour(NAMED_COLOURS[s.colour]) : c ? rgbColour(NAMED_COLOURS[c]) : own)
    const [point, line, fit] = [of(chosen.points), of(chosen.line), of(chosen.fit)]
    colours.push(line)
    // A function's curve: a line through where it was worked out (each of its pieces, if it's in pieces; the
    // legend's entry after the first).
    if (s.curve) {
      const dash = DASH_OPTION[s.dash ?? LINE_DASH.solid]
      const pieces = (s.pieces ?? [s.points]).filter((piece) => piece.length > 1)
      pieces.forEach((piece, k) => {
        const coordinates = piece.map((p) => `(${plotNumber(p.x)}, ${plotNumber(p.y)})`)
        const listed = legend && k === 0
        lines.push(`\\addplot[${[`color=${line}`, 'no markers', 'thick', ...dash, ...(listed ? [] : ['forget plot'])].join(', ')}] coordinates {${coordinates.join(' ')}};`)
        if (listed) lines.push(`\\addlegendentry{${plotLabel(s)}}`)
      })
      return
    }
    // (Error bars only if the plot's settings show uncertainties.)
    const errors = settings.uncertainty !== false && s.points.some((p) => p.dx || p.dy)
    const style = styleOf(plot, s)
    const marks = style !== PLOT_STYLE.lines
    const joined = style !== PLOT_STYLE.points
    const options = [
      // (The line's colour, with the points and their error bars in theirs, if they differ.)
      `color=${joined ? line : point}`,
      marks ? 'mark=*' : 'no markers',
      ...(marks && joined && point !== line ? [`mark options={draw=${point}, fill=${point}}`] : []),
      ...(!joined ? ['only marks'] : []),
      ...(errors ? ['error bars/.cd', 'x dir=both', 'x explicit', 'y dir=both', 'y explicit', ...(joined && point !== line ? [`error bar style={color=${point}}`] : [])] : []),
    ]
    const coordinates = [...s.points].sort((a, b) => a.x - b.x).map((p) => `(${plotNumber(p.x)}, ${plotNumber(p.y)})`
      + (errors ? ` +- (${plotNumber(p.dx ?? 0)}, ${plotNumber(p.dy ?? 0)})` : ''))
    lines.push(`\\addplot[${options.join(', ')}] coordinates {${coordinates.join(' ')}};`)
    if (legend) lines.push(`\\addlegendentry{${plotLabel(s)}}`)
    if (s.fit && s.points.length) {
      const domain = `${plotNumber(scales.x.from)}:${plotNumber(scales.x.to)}`
      // (In the legend, if there is one: `Best fit`, or `Best fit, x` with several series.)
      lines.push(`\\addplot[color=${fit}, dashed, no markers, domain=${domain}, samples=${settings.x.log ? 50 : 2}${legend ? '' : ', forget plot'}] {${plotNumber(s.fit.slope)}*x + ${plotNumber(s.fit.intercept)}};`)
      if (legend) lines.push(`\\addlegendentry{${FIT_LEGEND}${plot.series.length > 1 ? `, ${plotLabel(s)}` : ''}}`)
    }
  })
  // The points marked, over everything (those on it: pgfplots draws a mark outside its axes), each with its
  // coordinates beside it, where the drawing puts them, clear of the others (labelPlaces).
  const places = labelPlaces(plot, sx, sy)
  const marks = plot.marks ?? []
  const on = (v: number, s: Scale) => v >= s.from && v <= s.to
  marks.forEach((m, k) => {
    if (!on(m.x, sx) || !on(m.y, sy)) return
    const colour = m.series === undefined ? MARK_TEXT : colours[m.series] ?? MARK_TEXT
    if (m.dot) {
      const fill = m.open ? MARK_OPEN : colour
      lines.push(`\\addplot[only marks, mark=*, mark options={draw=${colour}, fill=${fill}}, forget plot] coordinates {(${plotNumber(m.x)}, ${plotNumber(m.y)})};`)
    }
    const place = places[k]
    if (m.label && place) {
      const anchor = `${place.above ? MARK_ANCHOR.above : MARK_ANCHOR.below} ${place.right ? MARK_ANCHOR.right : MARK_ANCHOR.left}`
      lines.push(`\\node[anchor=${anchor}, ${MARK_LABEL}] at (axis cs:${plotNumber(m.x)}, ${plotNumber(m.y)}) {$${latexKit.escapeTex(m.label)}$};`)
    }
  })
  lines.push('\\end{axis}', '\\end{tikzpicture}', '\\end{center}')
  return lines.join('\n')
}
