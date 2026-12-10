/**
 * Reading a value off the data between two readings, `@interp(V_b, pH, V_half)`:
 * the pH where V_b is V_half, on the straight line between the readings either
 * side of it. Written out as that line, in the readings' own members,
 *
 *   pH[10] + (pH[11] - pH[10]) * (V_half - V_b[10]) / (V_b[11] - V_b[10])
 *
 * so the working shows which readings it used, and units, sig figs and
 * uncertainties carry through as for any formula.
 *
 * A step at the `settings` stage, after the core's (a slice or a condition is
 * a series' name by then), before the line's built-ins are written out.
 */
import {
  type Expansion, FunctionMember, IS_NAME, LINE_STAGE, type LineInProgress, type LineResult, LineStep, type ModuleHost, NODE_KIND, OPERATOR, ROUND_BRACKETS,
  SIGIL, isQuantity, isToken, larger, smaller, seriesMemberName, splitArgs, textOf, typedName, type Part, type Value,
} from '../../lib/plugin.ts'
import { SERIES_FUNCTION } from './syntax.ts'

/** The call as it's written: `@interp`. */
export const INTERP_CALL = `${SIGIL}${SERIES_FUNCTION.interp}`

/** How it's written, for its errors. */
const INTERP_USAGE = `${INTERP_CALL}(x, y, x_0)`

/** Text in round brackets. */
const bracketed = (text: string) => `${ROUND_BRACKETS.open}${text}${ROUND_BRACKETS.close}`

/**
 * A part of a line with each `@interp(x, y, x_0)` in it, at any depth, written
 * out as the straight line between the readings either side of x_0; what's
 * wrong if one can't be. Undefined if there's none.
 */
export function withInterpolations(parts: readonly Part[], host: ModuleHost): { text: string } | { error: string } | undefined {
  let error: string | undefined
  let changed = false
  const written = (within: readonly Part[]): string => within.map((p) => {
    if (isToken(p)) return p.text
    const [callee] = p.parts
    if (error !== undefined || p.kind !== NODE_KIND.call || !callee || textOf(callee).trim() !== INTERP_CALL) return written(p.parts)
    const inside = p.parts.map(textOf).join('')
    const open = inside.indexOf(ROUND_BRACKETS.open)
    const line = interpolation(splitArgs(inside.slice(open + ROUND_BRACKETS.open.length, inside.lastIndexOf(ROUND_BRACKETS.close))), host)
    if ('error' in line) {
      error = line.error
      return ''
    }
    changed = true
    return bracketed(line.text)
  }).join('')
  const text = written(parts)
  if (error !== undefined) return { error }
  return changed ? { text } : undefined
}

/** One `@interp(x, y, x_0)`, by its arguments as typed: the straight line between the readings either side of x_0; or what's wrong. */
function interpolation(args: string[], host: ModuleHost): { text: string } | { error: string } {
  const [x, y, at] = args
  if (args.length !== 3 || !x || !y || !at) return { error: `${INTERP_CALL} takes the series read along, the series read off, and where: ${INTERP_USAGE}.` }
  const rowsOf = (name: string) => (IS_NAME.test(name) && !host.has(name) ? host.seriesRows(name) : new Map<number, string>())
  const xs = rowsOf(x)
  const ys = rowsOf(y)
  if (!xs.size || !ys.size) return { error: `${INTERP_USAGE} reads between the values of two series: ${!xs.size ? x : y} isn't one.` }
  // The rows both have, in order.
  const rows = [...xs.keys()].filter((n) => ys.has(n)).sort((a, b) => a - b)
  let target: unknown
  try {
    target = host.evaluateExpression(at)
  } catch (e) {
    return { error: `In ${INTERP_CALL}: ${e instanceof Error ? e.message : String(e)}` }
  }
  const values = rows.map((n) => host.value(xs.get(n)!))
  if (![target, ...values].every((v) => typeof v === 'number' || isQuantity(v))) {
    return { error: `${INTERP_CALL} reads ${typedName(x)} as numbers or quantities, and ${at} as one.` }
  }
  // The first pair of neighbouring readings with the target between them (counting up or down).
  const between = (v: unknown, a: unknown, b: unknown) =>
    !smaller(v as Value, smaller(a as Value, b as Value) ? (a as Value) : (b as Value)) && !larger(v as Value, larger(a as Value, b as Value) ? (a as Value) : (b as Value))
  let k: number
  try {
    k = rows.findIndex((_, i) => i + 1 < rows.length && between(target, values[i], values[i + 1]))
  } catch {
    return { error: `${at} isn't in ${typedName(x)}'s units, so ${INTERP_CALL} can't place it among them.` }
  }
  if (k < 0) return { error: `${at} is outside ${typedName(x)}'s values: ${INTERP_CALL} only reads between two of them.` }
  const member = (series: string, i: number) => seriesMemberName(series, rows[i])
  const [x1, x2, y1, y2] = [member(x, k), member(x, k + 1), member(y, k), member(y, k + 1)]
  const { add, subtract, multiply, divide } = OPERATOR
  return {
    text: `${y1} ${add} ${bracketed(`${y2} ${subtract} ${y1}`)} ${multiply} ${bracketed(`${at} ${subtract} ${x1}`)} ${divide} ${bracketed(`${x2} ${subtract} ${x1}`)}`,
  }
}

export class InterpStep extends LineStep {
  readonly stage = LINE_STAGE.settings

  /** Each `@interp(x, y, x_0)`, at any depth, as the straight line between the readings either side of x_0; or what's wrong. Read from the line's parts. */
  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    if (!line.text.includes(INTERP_CALL)) return undefined
    const written = withInterpolations(line.parts, host)
    if (written && 'error' in written) return { tex: '', error: written.error }
    if (written) line.text = written.text
    return undefined
  }
}

/**
 * `@interp` among the built-ins, so it's known, suggested and described. Its
 * calls are written out by InterpStep, which reads the series; one it hasn't
 * (in a function's body, worked out without the line's steps) says where it works.
 */
export class InterpFunction extends FunctionMember {
  readonly parameters = 'x, y, x_0'

  constructor() {
    super(SERIES_FUNCTION.interp, 'The value of y where x is x_0, on the straight line between the readings either side')
  }

  expand(): Expansion {
    return { error: `${INTERP_USAGE} reads the sheet's series, on a line of the sheet: not in a function's body.` }
  }
}
