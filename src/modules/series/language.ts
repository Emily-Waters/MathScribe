/**
 * The series module's topics of the language tree (lib/language/tree.ts): each
 * feature, what's said about it, and whole sheets showing it, which the
 * Reference tab shows live and the tests check.
 */
import { MEMBER_DOT, MEMBER_INDEX, TERM_KIND, settingsTopic, type PlacedTopic, type SeriesSuffix } from '../../lib/plugin.ts'

/** A series' statistics, as members of it: `t.avg`. */
const SERIES_STAT = { sum: 'sum', avg: 'avg', count: 'count', std: 'std', sem: 'sem' } as const satisfies Record<string, SeriesSuffix>

/** A statistic's term, as it follows the series' name: `.avg`. */
const stat = (name: SeriesSuffix) => `${MEMBER_DOT}${name}`
import { TABLE_SETTINGS, TYPED_TABLE_SETTINGS } from './tableSettings.ts'
import { PLOT_SETTINGS } from './plotSettings.ts'

/** The series a table's and a plot's settings are shown with, in the reference. */
const SAMPLE_DATA = [
  't = [0.10 s, 0.20 s, 0.30 s, 0.40 s, 0.50 s, 0.60 s]',
  'x = [0.051 m pm 0.004 m, 0.098 m pm 0.004 m, 0.152 m pm 0.004 m, 0.199 m pm 0.004 m, 0.248 m pm 0.004 m, 0.301 m pm 0.004 m]',
  'salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]',
]

/** Between a sample's lines. */
const LINE = '\n'

/** A table of the sample with these settings. */
const tableSample = (settings: string) => [...SAMPLE_DATA, `@table(t, x; ${settings})`].join(LINE)

/** A typed table with these settings. */
const typedTableSample = (settings: string) => [`@table(${settings}) {`, '    Salt | Colour', '    KCl  | white', '    CuSO$_4$ | blue', '}'].join(LINE)

/** A plot of the sample with these settings, and a fit, unless they say what fit (so a fit's settings show). */
const plotSample = (settings: string) =>
  [...SAMPLE_DATA.slice(0, 2), `@plot(t, x; ${settings.includes('fit ') ? settings : `fit linear, ${settings}`})`].join(LINE)

/** Its topics, each placed after the core's topic it follows. */
export const SERIES_TOPICS: readonly PlacedTopic[] = [
  {
    id: 'series',
    title: 'Repeated measurements',
    after: 'uncertainty',
    entries: [
      {
        explain: 'A series is measurements under one name, t = [1.21 s, 1.17 s, 1.24 s] (or a column of '
          + '@import or @table). t on its own is the series; t[2] is one of its values, and its statistics '
          + 'are members of it: t.avg is the mean ± standard error, t.count the count, t.sum the sum.',
        terms: [
          { kind: TERM_KIND.seriesName, name: '', summary: 'The series: its values, listed' },
          { kind: TERM_KIND.seriesName, name: `${MEMBER_INDEX.open}1${MEMBER_INDEX.close}`, summary: 'One of its values, by its number' },
          { kind: TERM_KIND.seriesName, name: `${MEMBER_INDEX.open}2:4${MEMBER_INDEX.close}`, summary: 'A slice: from, to and step, any left out' },
          { kind: TERM_KIND.seriesName, name: stat(SERIES_STAT.avg), summary: 'Mean, ± the standard error' },
          { kind: TERM_KIND.seriesName, name: stat(SERIES_STAT.count), summary: 'Number of values' },
          { kind: TERM_KIND.seriesName, name: stat(SERIES_STAT.sum), summary: 'Sum of the series' },
          { kind: TERM_KIND.seriesName, name: stat(SERIES_STAT.std), summary: 'Sample standard deviation' },
          { kind: TERM_KIND.seriesName, name: stat(SERIES_STAT.sem), summary: 'Standard error of the mean' },
        ],
        rules: [
          'A name is only a series if something made it one: v_0, t_1 and t1 are names of their own, and never '
            + 'make or join a series.',
          'On a line of its own, t lists its values, and t.avg, t.std, t.sem, t.count and t.sum each show their '
            + 'working: Σ notation, the members and their values. They\'re worked out from the series as it is then. '
            + 'A series in square brackets on a line of its own, [t / n], shows its values without keeping them.',
          'In a formula a series isn\'t one value: use one of its values, t[2], or a statistic, t.avg; or work out '
            + 'a new series from it, [2 * t].',
          'The sum carries the members\' pm uncertainties; the mean\'s is σ/√n, from their spread. delta t.avg '
            + 'shows its working. Every use of a mean shares one source, so t.avg twice in a formula is correlated.',
          'Members must have compatible units; results are in the first member\'s unit.',
        ],
        examples: [{
          source: [
            't = [1.21 s, 1.17 s, 1.24 s]',
            't',
            't.avg',
            't.count',
            't.sum',
            't[2]',
          ].join('\n'),
        }],
      },
      {
        explain: 'A function can work row by row: its formula in square brackets, G(L, T):"$g$" = [4 * pi^2 * L / T^2], '
          + 'shown as its rule, g_i = 4π² L_i / T_i². A line that calls it with series makes a series, as the rule '
          + 'with them in would: exp.g = G(L, T).',
        rules: [
          'Called with values only, it\'s one value: G(30.8 cm, 1.13 s). A value given with a series is the same in '
            + 'every row: G(L, 1.13 s).',
          'Its call is the whole of the line, as a rule is: inside a formula (2 * G(L, T)) a series isn\'t one value.',
          'A function without brackets works out one value; [G(L, T)] works it out for each row.',
        ],
        examples: [{
          source: [
            'L = [30.8 cm pm 0.5 cm, 35.9 cm pm 0.5 cm, 41.0 cm pm 0.5 cm]',
            'T = [1.13 s pm 0.01 s, 1.21 s pm 0.01 s, 1.31 s pm 0.01 s]',
            'G(L, T):"$g$" = [4 * pi^2 * L / T^2]',
            'exp.g = G(L, T)',
            'exp.g.avg',
          ].join('\n'),
        }],
      },
      {
        explain: 'A series can be words, each in quotes: letters = ["a", "b", "c"]. They\'re shown as they are, '
          + 'without the quotes: letters[2] is b.',
        rules: [
          'Maths in $…$ is drawn: "$x^2$" is x squared, "$\\theta_0$" is θ₀. Backslashes are kept as typed, for LaTeX.',
          'A quote in the words is written \\": "say \\"hi\\"" is say “hi”, in typographic quotes.',        ],
        examples: [{
          source: [
            'letters = ["a", "b", "c"]',
            'letters[2]',
            'angles = ["$\\theta_0$", "$\\theta_1$", "$2\\phi$"]',
            'angles[3]',
            'quoted = "say \\"hi\\""',
          ].join('\n'),
        }],
      },
      {
        explain: 'A series can have a display name, as any name can: t:"Time" = […] is shown as Time on its line, '
          + 'heads its column in @table and labels it on @plot (its axis, its row of the legend, and its fit\'s equation).',
        rules: [
          'Its values, slices and row in a rule are shown by it: t[2] as Time₂, t[1:2] as Time₁:₂, and t in [2 * t] as '
            + 'Time with i below. Other settings on the name, t:"Time":3, are its values\', as on t[2]:3.',
          'Its statistics are made from it: t.avg is Time with a bar over it, t.std σ with Time below; and an '
            + 'uncertainty from any of these, delta t[2] as δ Time₂.',
          'A series made again without one loses it. A plot\'s own label, xlabel "…", wins over it.',
        ],
        examples: [{
          source: [
            't:"Time" = [0.10 s, 0.20 s, 0.30 s]',
            'h:"Height" = [0.95 m, 0.80 m, 0.56 m]',
            '@table(t, h)',
            '@plot(t, h; fit linear)',
            't.avg',
          ].join('\n'),
        }],
      },
      {
        explain: 'max(t) and min(t), given a series on its own, are its largest and smallest values: the member '
          + 'each is, so the working says which, max(t) = t[3] = 1.24 s.',
        rules: [
          'The member keeps its own sig figs and uncertainty. If two values are equal, the first is picked.',
          'It works with a slice or a condition too, max(t[2:4]), naming the member of t it picks; and in a '
            + 'formula, max(t) - min(t).',
          'Given values, max(a, b) and min(a, b) are the largest and smallest of them, as always.',
        ],
        examples: [{
          source: [
            't = [1.21 s, 1.17 s, 1.24 s pm 0.02 s]',
            'longest = max(t)',
            'shortest = min(t)',
            'spread = max(t) - min(t)',
          ].join('\n'),
        }],
      },
      {
        explain: '@interp(x, y, x_0) reads a value off the data: y where x is x_0, on the straight line between '
          + 'the two readings either side of it, written out with their members, y[k] + (y[k+1] - y[k]) (x_0 - x[k]) / (x[k+1] - x[k]).',
        rules: [
          'x and y are series with the same rows; x may count up or down. x_0 must be between two of x\'s values.',
          'Units, sig figs and uncertainties carry through as for the formula it is, and the working shows which readings it used.',
          'It works in a formula, 2 * @interp(V, pH, V_h), with a slice or a condition, but not in a function\'s body.',
        ],
        examples: [{
          source: [
            'V = [10.0 mL, 12.0 mL, 14.0 mL]',
            'pH = [4.60, 4.73, 4.88]',
            'pH_half = @interp(V, pH, 12.15 mL)',
          ].join('\n'),
        }],
      },
      {
        explain: 'Values listed in a formula can be added up or averaged where they are, without naming a series: '
          + 'x_sum = [1, 2, 3, 4, 5].sum is written Σ[1, 2, 3, 4, 5] = 1 + 2 + 3 + 4 + 5 = 15; .avg is that sum over how many, Σ[…] / 5.',
        rules: [
          'It\'s the sum written out, so its units, sig figs (the addition rule) and uncertainty are a sum\'s: a named '
            + 'value\'s pm carries through, and the mean has no standard error from their spread (name a series for that, t.avg).',
          'The values can be anything a formula can: names, members of a series, t[1], or another list\'s sum.',
          'One value that uses series is a rule worked out row by row, as [F / g] is, then added up: '
            + '[(t - t.avg)^2].sum is Σᵢ (tᵢ − t̄)², over the rows the series all have. Its working writes the rows out '
            + 'with their values; past four, the first two, ⋯, and the last.',
          'Only .sum and .avg follow a list; for the others, t.std, t.sem and t.count, name a series first.',
        ],
        examples: [{
          source: [
            'x_sum = [1, 2, 3, 4, 5].sum',
            'L_avg = [1.52 m, 1.48 m, 1.55 m].avg',
            'a = 3.0 m pm 0.1 m',
            'P = 2 * [a, 2.0 m].sum',
            't = [1.0 s, 2.0 s, 3.0 s, 4.0 s]',
            'd = [2.1 m, 3.9 m, 6.2 m, 7.8 m]',
            'slope = [(t - t.avg)(d - d.avg)].sum / [(t - t.avg)^2].sum',
          ].join('\n'),
        }],
      },
      {
        explain: '@import() opens a file chooser for a CSV file. Its rows go into the sheet under the line, folded '
          + 'away, and each column becomes a series named for it: t, its values t[1], t[2], …. A unit in a '
          + 'header, t (s), goes with that column.',
        rules: [
          'The first row names the columns; a unit in brackets, t (s) or t [s], goes with every value in it. '
            + 'Values keep their sig figs as typed; commas, tabs or semicolons separate them, and empty cells are '
            + 'skipped.',
          'A column dx (or δx, σx, delta_x, sigma_x, x_unc, x_err) holds x\'s uncertainties, each row\'s as if '
            + 'typed with pm, in its own unit or x\'s; dx (%) is a percentage. It makes no variables of its own.',
          'Name an import (run1 = @import(…)) to keep two files apart: run1.x, run1.x.avg, run1.x[3].',
          'The data is kept in the sheet, and left out of the exports.',
        ],
        examples: [{
          source: [
            '@import("ramp.csv")',
            '    t (s), d (m)',
            '    1.21, 3.50',
            '    1.17, 3.48',
            '    1.24, 3.52',
            't.avg',
            'v = d[2] / t[2]',
          ].join('\n'),
        }],
      },
      {
        explain: '@table(…) shows series side by side, a row per number. name = … works out a column row by row, and '
          + 'makes it a series of its own (v[1], v[2], …), so v.avg works afterwards.',
        rules: [
          'A unit every value shares goes in the header; a value with an uncertainty shows as 3.0 ± 0.1; a row '
            + 'a series doesn\'t have shows —.',
          'An expression without a name (@table(x / t)) is just shown.',
          'A table of more than 60 rows shows its first 50 and last 5, with ⋮ between (all rows shows every '
            + 'one).',
          'Row labels are text, as a sheet\'s text is ($…$, {KCl}); a series of numbers labels with its values; '
            + 'a row it doesn\'t have is blank.',
          'In the exports it\'s a table, its title a numbered caption above it: in LaTeX a table float '
            + '(tabularx), in Word a Word table, its header on each page.',
        ],
        examples: [{
          source: [
            't = [1.21 s, 1.17 s, 1.24 s]',
            'd = [3.50 m, 3.48 m, 3.52 m]',
            '@table(t, d, v = d / t)',
            'v.avg',
          ].join('\n'),
        }],
      },
      {
        explain: '@table { … } is a table typed cell by cell, for observations rather than numbers worked out: a row '
          + 'a line, its cells between |s, its first row the header. Each cell is text: $…$ for maths, {{name}} for a '
          + 'value from the sheet.',
        rules: [
          'Its settings go in its brackets: @table(title "Observations", lines header) { … } (Typed table settings).',
          'A short row has empty cells at its end; a cell with nothing between its |s is empty. An empty cell is '
            + 'shaded, as a lab table shades what wasn\'t measured.',
          'In the first row, an empty cell after a filled one joins it: one header over several columns, Mass (g) over '
            + 'three trials. The second row is then the header under it; a column with nothing there has one header '
            + 'down both rows.',
          'A | inside $…$ or {{…}} is theirs, not the end of a cell: $|x|$.',
          'Its ⚙ in the editor edits it as a grid in the Output pane: type into the cells, and add and take away rows '
            + 'and columns. A table of series\' ⚙ opens the grid too, for its columns, its cells worked out.',
        ],
        examples: [{
          source: [
            'm_1 = 12.3 g',
            '@table(title "Observations") {',
            '    Trial | Mass $m$ | Colour',
            '    1     | {{m_1}}  | pale blue',
            '    2     | 12.8 g   | deep blue',
            '}',
          ].join('\n'),
        }, {
          source: [
            '@table(title "Mass of each salt", lines header) {',
            '    Salt  | Mass (g) |      |',
            '          | 1        | 2    | 3',
            '    {KCl} | 2.51     | 2.49 | 2.50',
            '    {KBr} | 3.02     |      | 3.01',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: 'Square brackets make a series: its values listed, F = [2.00 N, 3.00 N], or a rule worked out row '
          + 'by row from other series, m = [F / g], with any other name used as it is. Series of different lengths '
          + 'use the rows they all have, with a warning.',
        rules: [
          'Each value is worked out as if typed on a line of its own, so units, sig figs, pm and settings on '
            + 'the name (m:3 = [F / g]) work.',
          'In a rule, a series\' name is that row\'s value, and any other name is used as it is (its uncertainty '
            + 'from one source).',
          'It keeps the rows of the series it\'s from, so @table(d, t, v) lines up; if they have different '
            + 'rows, a warning says so: slice them to choose, [d[1:3] / t[1:3]].',
          'Square brackets are only for series (and their members): there are no matrices.',
          'Making a series again replaces it. Its line shows the values (the first three and last two of a '
            + 'long one); in @steps.only.name.sym the rule, in @steps.only.name.val the values.',
        ],
        examples: [{
          source: [
            'F = [2.00 N, 3.00 N, 10.0 N]',
            'g_0 = 9.81 m/s^2 pm 0.02 m/s^2',
            'm = [F / g_0]',
            'm.avg',
          ].join('\n'),
        }],
      },
      {
        explain: 'A range makes a series from where it starts to where it ends (both kept), by a step: '
          + 't = [0 s:2.0 s:0.5 s]. Without a step, it counts by 1: n = [1:5].',
        rules: [
          'Its values have as many decimal places as its start, end and step: [0 s:2.0 s:0.1 s] is 0.0 s, 0.1 s, '
            + '…, 2.0 s.',
          'The end and step can be in other units than the start (they\'re converted to it): [0 s:500 ms:100 ms].',
          'A negative step counts down: [10:0:-2]. The start and end must be given.',
        ],
        examples: [{
          source: [
            't = [0 s:2.0 s:0.5 s]',
            'n = [1:5]',
            'k = [10:0:-2]',
          ].join('\n'),
        }],
      },
      {
        explain: 'What a series\' values share can follow its brackets, once for all of them: a unit, '
          + 't = [1.52, 1.48, 1.55] s, an uncertainty, [1.52, 1.48] s pm 0.01 s or pm 2%, and a species, '
          + 'm = [0.5105, 0.5112] g {NaCl}.',
        rules: [
          'A value that has its own keeps it: in [1.52, 1.48 pm 0.02, 950 ms] s pm 0.01 s, the second\'s '
            + 'uncertainty is 0.02 s and the third is in ms. Only a number written alone takes the shared unit.',
          'A range\'s start, end and step take the shared unit too: [0:300:30] s.',
          'Settings on the name go on every value as usual: t:3:ms = [1, 2, 3] s pm 0.1 s is each value in s, '
            + 'with its uncertainty, shown in ms.',
          'A rule\'s values are worked out, so nothing follows its brackets: [F / g], not [F / g] N.',
        ],
        examples: [{
          source: [
            't = [1.52, 1.48, 1.55] s pm 0.01 s',
            'L = [0:300:100] mm pm 2%',
            'm = [0.5105, 0.5112 pm 0.0003] g {NaCl} pm 0.0001 g',
            't.avg',
          ].join('\n'),
        }],
      },
      {
        explain: 'A slice takes some of a series\' values, by their numbers: m[2:4] is m[2], m[3] and m[4]. Its parts '
          + 'are from, to (both kept) and step, and any can be left out: m[3:] to the end, m[:2] from the start, '
          + 'm[::2] every other one.',
        rules: [
          'A slice is a series of its own, numbered from 1: after z = m[2:4], z[1] is m[2].',
          'It looks its values up rather than copying them, so z[1] - m[2] is exactly 0, and it changes as m does.',
          'A bound below 0 counts from the end, -1 the last value: m[:-2] is all but the last, m[-2:] the last two; '
            + 'so neighbouring differences are [m[2:] - m[:-2]], however many values m has.',
          'It works wherever a series does: m[2:4].avg, @table(m[2:4]), @plot(t[2:], x[2:]), [d[2:3] / t[2:3]].',
        ],
        examples: [{
          source: [
            'm = [1.0 kg, 2.0 kg, 3.0 kg, 4.0 kg, 5.0 kg]',
            'z = m[2:4]',
            'z[1]',
            'm[::2]',
            'm[3:].avg',
            'd = [m[2:] - m[:-2]]',
          ].join('\n'),
        }],
      },
      {
        explain: 'A condition in a series\' brackets keeps the rows where it holds: x[t > 0.2 s] is x\'s values in the '
          + 'rows where t is over 0.2 s, renumbered from 1. Rows are matched by their numbers, so the condition can '
          + 'be on another series than the one it picks from.',
        rules: [
          'Comparisons (<, <=, >, >=, ==, !=) chain and combine: x[0.2 s <= t <= 0.4 s], x[t > 0.2 s and x < 0.3 m].',
          'A series of true and false is a condition too: keep = [t > 0.2 s], then x[keep] and t[keep] stay paired.',
          'It works wherever a series does: x[t > 0.2 s].avg, @plot(t[t > 0.1 s], x[t > 0.1 s]), [first, ...rest] = '
            + 'x[t > 0.2 s].',
          'Something in the brackets that uses no series is worked out once: a whole number is a member, x[n + 1].',
          'A condition no row meets is an error: the series would have no values.',
        ],
        examples: [{
          source: [
            't = [0.10 s, 0.20 s, 0.30 s, 0.40 s, 0.50 s]',
            'x = [0.05 m, 0.10 m, 0.16 m, 0.20 m, 0.26 m]',
            'b = x[0.2 s <= t <= 0.4 s]',
            'x[t > 0.3 s].avg',
            'keep = [t > 0.25 s]',
            '@plot(t[keep], x[keep]; fit linear)',
          ].join('\n'),
        }],
      },
      {
        explain: '...x spreads a series\' values in place, among values of its own: y = [...x, 11 s] is x\'s values, '
          + 'then 11 s.',
        rules: [
          'A slice spreads too: [...x[2:], 0 s]. Several can go in one series, anywhere in it.',
          'Each spread value is the series\' value itself (its sig figs, its uncertainty from the same source), '
            + 'as a slice\'s is.',
        ],
        examples: [{
          source: [
            'x = [1 s:5 s:1 s]',
            'y = [...x, 11 s]',
            'y.count',
          ].join('\n'),
        }],
      },
      {
        explain: '[a, b, ...rest] = x takes a series apart: a is x[1], b is x[2], and rest the series of the rest, '
          + 'x[3:], renumbered from 1.',
        rules: [
          'Only the last name can gather the rest, with ...; it can be the only one: [...all] = x.',
          'Without a rest, x must have just as many values as there are names.',
          'What\'s taken apart is a series (or a slice of one): name a list first, c = [5 kg, 6 kg], then [a, b] = c.',
        ],
        examples: [{
          source: [
            'x = [1 s:10 s:1 s]',
            '[first, ...rest] = x',
            'rest.count',
          ].join('\n'),
        }],
      },
      {
        explain: '@plot(x axis, y series…) draws one series against another, with error bars for uncertainties. fit '
          + 'linear adds a best-fit line and its equation, and makes its slope and intercept members of the series: x.slope, '
          + 'x.intercept. Its settings, after a semicolon, are listed under Plot settings; the ⚙ after it sets '
          + 'them too.',
        rules: [
          'A named plot keeps its fit: p = @plot(x, y; fit linear), then p.slope, p.intercept and p.r2.',
          'Each axis is labelled with its name and unit; every y series must be in units that convert to the '
            + 'first one\'s.',
          'When every point has a y uncertainty the fit is weighted (each by 1/δy²), and the reduced χ²_ν is '
            + 'shown: about 1 when the points scatter as their bars say. Otherwise its uncertainties come from the '
            + 'scatter.',
          'In a weighted fit x uncertainties count too, by the effective variance, 1/(δy² + (slope · δx)²); '
            + 'the line under the graph says which were used.',
          'What\'s on the axes is what\'s plotted: a point outside an axis\'s range isn\'t drawn, fitted, or in a '
            + 'named plot\'s series.',
          'With several series, each fit has its own: p.x.slope, p.y.slope. An unnamed plot makes x.slope and '
            + 'x.intercept.',
          'In LaTeX a plot is a pgfplots graph; in Word, a picture.',
        ],
        examples: [{
          source: [
            't = [0.10 s, 0.20 s, 0.30 s, 0.40 s]',
            'x = [0.051 m pm 0.004 m, 0.098 m pm 0.004 m, 0.152 m pm 0.004 m, 0.199 m pm 0.004 m]',
            '@plot(t, x; fit linear)',
            'v = x.slope',
          ].join('\n'),
        }],
      },
      {
        explain: 'Datasets with x values of their own go on one plot each in brackets, (x, y): @plot((t1, x1), (t2, x2)) '
          + 'draws two runs timed at different moments. Each is its own series, in the legend, with its own fit.',
        rules: [
          'What follows a dataset in brackets, up to the next, is plotted against its x too: @plot((t1, x1, y1), (t2, x2)).',
          '@plot(t, x, y) is still one dataset, x and y against t; it can be followed by others: @plot(t, x, (t2, x2)).',
          'Every x must be in units that convert to the first one\'s, and every y to the first y\'s.',
          'The x axis is named for its x if every dataset has the same one; otherwise by its unit (or xlabel "…").',
          'A named plot keeps each dataset\'s rows: p.t1, p.x1, p.t2, p.x2; and each fit by its series: p.x1.slope.',
          'A bracket that\'s only an expression, (x1 + x2) / 2, is a column worked out row by row as before.',
        ],
        examples: [{
          source: [
            't1 = [0.10 s, 0.20 s, 0.30 s]',
            'x1 = [1.0 m pm 0.1 m, 2.1 m pm 0.1 m, 2.9 m pm 0.1 m]',
            't2 = [0.15 s, 0.25 s, 0.35 s, 0.45 s]',
            'x2 = [1.4 m pm 0.1 m, 2.4 m pm 0.1 m, 3.6 m pm 0.1 m, 4.4 m pm 0.1 m]',
            'p = @plot((t1, x1), (t2, x2); fit linear, legend top left)',
            'p.x1.slope',
            'p.x2.slope',
          ].join('\n'),
        }],
      },
      {
        explain: 'A function of the sheet\'s, by its name alone, is drawn as a curve across the plot, beside the data: '
          + 'a model to compare the measurements with, @plot(L, T, T_model). With no data plotted, @plot(t, f) draws f '
          + 'from t\'s least value to its greatest.',
        rules: [
          'The function takes one value, the x axis\'s, in its unit: T_model(L) = … for an x axis of lengths.',
          'Its values share the y axis with the data, so their units must convert to the data\'s.',
          'It\'s drawn across the x axis the data make (or the settings\' x from … to …), and can be coloured like a '
            + 'series\' line: colour T_model line red. It has no points, error bars or fit.',
          'f(t), with brackets, is a column worked out row by row instead, as in @table: a point for each of t\'s values.',
        ],
        examples: [{
          source: [
            'L = [0.20 m, 0.40 m, 0.60 m, 0.80 m]',
            'T = [0.90 s pm 0.02 s, 1.27 s pm 0.02 s, 1.55 s pm 0.02 s, 1.79 s pm 0.02 s]',
            'T_model(L) = 2 * pi * sqrt(L / @g)',
            '@plot(L, T, T_model)',
          ].join('\n'),
        }],
      },
      {
        explain: 'A named plot keeps what it made under its name: its fit, p.slope, p.intercept, p.r2, and the series '
          + 'it drew, p.t, p.x (the rows on its axes, numbered from 1). A named import keeps its columns the same way, '
          + 'run1.t, so two files stay apart.',
        rules: [
          'A plot\'s series don\'t copy: p.x[1] is the value it drew first itself, with its sig figs and uncertainty. '
            + 'p.x is shown x_p.',
          'Names with a dot work alike wherever they\'re made: a named import (run1.x[3]), a named plot (p.x, '
            + 'p.slope). Typing a name and a dot suggests what it holds.',
        ],
        examples: [{
          source: [
            't = [0.10 s, 0.20 s, 0.30 s, 0.40 s]',
            'x = [0.020 m, 0.098 m, 0.152 m, 0.199 m]',
            'p = @plot(t[t >= 0.2 s], x[t >= 0.2 s]; fit linear)',
            'v = p.slope',
            'p.x.count',
          ].join('\n'),
        }],
      },
    ],
  },
  // A table's and a plot's settings, from their declarations (tableSettings.ts, plotSettings.ts).
  settingsTopic(TABLE_SETTINGS.describe(), { id: 'table-settings', title: 'Table settings', after: 'series' }, tableSample),
  settingsTopic(TYPED_TABLE_SETTINGS.describe(), { id: 'typed-table-settings', title: 'Typed table settings', after: 'table-settings' }, typedTableSample),
  settingsTopic(PLOT_SETTINGS.describe(), { id: 'plot-settings', title: 'Plot settings', after: 'typed-table-settings' }, plotSample),
]
