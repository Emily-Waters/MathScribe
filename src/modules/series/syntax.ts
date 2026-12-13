/**
 * The series module's syntax: `@table(…)` and `@plot(…)`, each a line of its own,
 * and a typed table, `@table { … }`. (A series itself is in square brackets: series.ts.)
 */
import {
  ROW_SEPARATOR, SERIES_STAT_SUFFIX, builtinFunctionName, words, type WordOf,
} from '../../lib/plugin.ts'

/** The series module's functions, each written after @: `@table(t, x)`. */
export const SERIES_CALL = {
  table: 'table',
  plot: 'plot',
} as const

/** The series' functions, written in an expression: `@interp(V_b, pH, V_half)`, the value read off between two readings. */
export const SERIES_FUNCTION = {
  interp: 'interp',
} as const


/** What a named plot's fit holds: p.slope, p.intercept, p.r2, p.chi2 (a weighted fit's). */
export const FIT = words({ slope: 'slope', intercept: 'intercept', r2: 'r2', chi2: 'chi2' })
export type FitMember = WordOf<typeof FIT>

/** mathjs's functions that, given a series on its own, `max(t)`, pick one of its members (extremes.ts). */
export const SERIES_EXTREME = words({ max: 'max', min: 'min' })
export type SeriesExtreme = WordOf<typeof SERIES_EXTREME>

/**
 * The function each stands for once it's picked its member, `max(t)` as
 * builtin__seriesMax(t__3): it gives the member's value, and is written as the
 * call was typed (a name the sheet can't write, so its own functions never clash).
 */
export const PICKED_FUNCTION = {
  [SERIES_EXTREME.max]: builtinFunctionName('seriesMax'),
  [SERIES_EXTREME.min]: builtinFunctionName('seriesMin'),
} as const satisfies Record<SeriesExtreme, string>

/**
 * What a list in a formula can be followed by, `[1, 2, 3].sum` and `.avg`, and the
 * function each stands for around the values added up (listStats.ts): a name
 * the sheet can't write, written as `\sum[1, 2, 3]`.
 */
export const LIST_STAT_FUNCTION = {
  [SERIES_STAT_SUFFIX.sum]: builtinFunctionName('listSum'),
  [SERIES_STAT_SUFFIX.avg]: builtinFunctionName('listAvg'),
} as const
export type ListStat = keyof typeof LIST_STAT_FUNCTION

/** A series' values spread in place, `[...x, 11 s]`, or the rest of them gathered, `[a, ...rest] = x`. */
export const SPREAD = '...'

/** The calls with settings after a semicolon, and their ⚙ in the editor. */
export const CALLS_WITH_SETTINGS = [SERIES_CALL.table, SERIES_CALL.plot] as const

/** Between a call's columns and its settings: `@plot(t, x; fit linear)`. */
export const SETTINGS_START = ROW_SEPARATOR
export type CallWithSettings = (typeof CALLS_WITH_SETTINGS)[number]

// ---------------------------------------------------------------------------
// A plot's drawing, as SVG text (plotGraph.ts)
// ---------------------------------------------------------------------------

/** Characters SVG text writes another way, each as it's written there. */
export const SVG_ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' }

/** A number's characters raised, for a power in plain text: m/s², 10⁻³. */
export const SUPERSCRIPTS: Readonly<Record<string, string>> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '.': '·',
}

/** A unit as plain text: its units joined by a dot, divided by a slash, a bracket around more than one each side ((kg·m)/s²), µ for micro. */
export const UNIT_TEXT = { dot: '·', label: ' ', divide: '/', open: '(', close: ')', micro: 'µ' } as const

/** Between a name's subscripts in plain text: v with a,1 lowered. */
export const SUBSCRIPT_LIST = ','
