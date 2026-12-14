/**
 * The graph module's syntax: `@graph(x^2, g = sin(x), 0 <= x <= 4; x from -5 to 5, colour g red)`,
 * its settings' words, and how what it marks is written (coordinates, and the
 * list under the graph, as LaTeX).
 */
import { NAME, OPERATOR, ROUND_BRACKETS, lit, regex, src, words } from '../../lib/plugin.ts'

/** The graph module's function, written after @: `@graph(x^2)`. */
export const GRAPH_FUNCTION = 'graph'

/** The graph's own variable: every function is of x, whatever the sheet calls x. */
export const GRAPH_VARIABLE = 'x'

/** A function of x by its name, `f(x)`: a sheet's function called with x, or a graph's function named so (1: its name). */
export const FUNCTION_OF_X = regex(src`^(${NAME})\s*${lit(ROUND_BRACKETS.open)}\s*${GRAPH_VARIABLE}\s*${lit(ROUND_BRACKETS.close)}$`)

/** What the other two names a graph's axes, as its functions are y of x. */
export const GRAPH_AXES = { x: 'x', y: 'y' } as const

/**
 * The comparisons an interval is written with, `-2 < x <= 2`: below, or up to and
 * including, each way round. `<` leaves its end out of the interval (an open dot
 * there); `<=` takes it in (a closed one).
 */
export const BELOW = { open: OPERATOR.smaller, closed: OPERATOR.smallerEq } as const
export const ABOVE = { open: OPERATOR.larger, closed: OPERATOR.largerEq } as const
export const INTERVAL_SIGNS: readonly string[] = [BELOW.open, BELOW.closed, ABOVE.open, ABOVE.closed]

/** A graph's settings' words, after its `;`. */
export const GRAPH_SETTING = words({
  x: 'x', y: 'y', from: 'from', to: 'to', colour: 'colour', line: 'line',
  intercepts: 'intercepts', intersections: 'intersections', discontinuities: 'discontinuities',
  dots: 'dots', coordinates: 'coordinates', list: 'list',
  legend: 'legend', xlabel: 'xlabel', ylabel: 'ylabel',
})

/** A point's coordinates as they're written: `(1.414, 0)`. */
export const POINT = { open: ROUND_BRACKETS.open, close: ROUND_BRACKETS.close, between: ', ' } as const

/** What's marked, as the list under the graph names it (LaTeX). */
export const MARK_NAME = {
  xIntercept: 'x\\text{-intercept}',
  xIntercepts: 'x\\text{-intercepts}',
  yIntercept: 'y\\text{-intercept}',
  asymptote: '\\text{asymptote}',
  asymptotes: '\\text{asymptotes}',
  hole: '\\text{hole}',
  holes: '\\text{holes}',
  jump: '\\text{jump at}',
  jumps: '\\text{jumps at}',
  endpoint: '\\text{endpoint}',
  endpoints: '\\text{endpoints}',
  intersection: '\\text{meet at}',
} as const

/**
 * The list's LaTeX: its rows lined up (aligned), what a row's about and its colon, the
 * space after it, between points, an equation's sign, where two meet, and how
 * many more there are past those shown.
 */
export const LIST_TEX = {
  open: '\\begin{aligned}', close: '\\end{aligned}', colon: ':', after: '\\quad ', points: ',\\ ', space: '\\ ', equals: ' = ', meets: ' \\cap ',
  plus: ' + ', minus: ' - ', negative: '-',
  more: (n: number) => `\\text{and ${n} more}`,
} as const
