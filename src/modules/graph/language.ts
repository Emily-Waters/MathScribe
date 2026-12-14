/**
 * The graph module's topics of the language tree (lib/language/tree.ts): each
 * feature, what's said about it, and whole sheets showing it, which the
 * Reference tab shows live and the tests check.
 */
import { settingsTopic, type PlacedTopic } from '../../lib/plugin.ts'
import { GRAPH_SETTINGS } from './settings.ts'

/** A graph of two functions with these settings, in the reference. */
const graphSample = (settings: string) => `@graph(f = x^2 - 4, g = x + 2; ${settings})`

/** Its topics, each placed after the topic it follows. */
export const GRAPH_TOPICS: readonly PlacedTopic[] = [
  {
    id: 'graphs',
    title: 'Graphs',
    after: 'plot-settings',
    entries: [
      {
        explain: '@graph(…) draws functions of x, as on graph paper, and marks where each crosses the axes, where it '
          + 'breaks, and where two meet, with their coordinates.',
        rules: [
          'Each function is an expression in x: x^2, sin(x), a * x^2 (a is the sheet\'s). x is the graph\'s own, '
            + 'whatever the sheet calls x.',
          'Name a function to style it or to call it in the legend: g = sin(x), or f(x) = x^2. A function of the sheet\'s '
            + 'is drawn by its name with x, f(x), and named f.',
          'Several functions share the graph, each its own colour, with a legend.',
          'Marked: where each crosses the x and y axes, where two meet, and where one breaks: an asymptote as a grey '
            + 'dashed line, a jump\'s ends and a hole as dots, open where the curve doesn\'t reach. Each point has its '
            + 'coordinates beside it, and they\'re listed under the graph.',
          'A graph is square, its axes at one scale, a unit as long on each, and both −10 to 10 unless its settings say: x '
            + 'from -5 to 5 sets the x axis, and the y axis is as tall as that makes it, the origin in the middle; where no '
            + 'curve passes through that, it\'s moved to show them. Setting both ends of the '
            + 'y axis, y from 0 to 100, scales it to them.',
          'Values with units aren\'t drawn: a graph is of plain numbers.',
          'In LaTeX a graph is a pgfplots graph; in Word, a picture.',
        ],
        examples: [{
          source: [
            'a = 0.5',
            'f(x) = a * x^2 - 2',
            '@graph(f(x), g = 1 / x, h = sin(x); colour h red, line h dashed)',
          ].join('\n'),
        }],
      },
      {
        explain: 'A condition on x after a function is its interval: @graph(x^2, -2 < x <= 2). With < its end is left '
          + 'out, an open dot; with <= it\'s taken in, a closed one.',
        rules: [
          'Either end can be left out: x >= 0, x < 3. The ends are worked out, so they can be names: 0 <= x <= L.',
          'If every function has both ends, the x axis spans them.',
        ],
        examples: [{
          source: [
            '@graph(f = sqrt(x), 0 <= x <= 4, g = 4 - x, 1 < x < 4)',
          ].join('\n'),
        }],
      },
      {
        explain: 'Where a function breaks is found by looking closely where its values jump: an asymptote, where it grows '
          + 'without bound; a jump, its two sides\' values, closed at its value there; a hole, where it comes to one '
          + 'value from both sides but has none.',
        examples: [{
          source: [
            '@graph(f = floor(x), g = (x^2 - 1) / (x - 1), h = tan(x); x from -3 to 3, y from -4 to 4, intercepts off)',
          ].join('\n'),
        }],
      },
      {
        explain: 'The line a function comes to as x runs off either way is an asymptote too: horizontal, (2x^2 + 1) / (x^2 - 1) '
          + 'comes to y = 2; or oblique, x + 1/x comes to y = x. Not at an end its interval closes, nor the line a function is.',
        examples: [{
          source: [
            '@graph(f = (2x^2 + 1) / (x^2 - 1), g = x + 1 / x)',
          ].join('\n'),
        }],
      },
    ],
  },
  // Its settings, from their declarations (settings.ts).
  settingsTopic(GRAPH_SETTINGS.describe(), { id: 'graph-settings', title: 'Graph settings', after: 'graphs' }, graphSample),
]
