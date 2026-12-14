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
  type Expansion, FunctionMember, IS_NAME, LINE_STAGE, type LineInProgress, type LineResult, LineStep, type ModuleHost, NODE_KIND, OPERATOR,
  SIGIL, TOKEN_KIND, argumentParts, groupNode, operatorBetween, rewriteParts, token, type SyntaxNode, isQuantity, isToken, larger, smaller, seriesMemberName, argumentTexts, textOf, typedName, type Part, type Value,
} from '../../lib/plugin.ts'
import { SERIES_FUNCTION } from './syntax.ts'

/** The call as it's written: `@interp`. */
export const INTERP_CALL = `${SIGIL}${SERIES_FUNCTION.interp}`

/** How it's written, for its errors. */
const INTERP_USAGE = `${INTERP_CALL}(x, y, x_0)`

/** A name, as a part. */
const word = (name: string): readonly Part[] => [token(TOKEN_KIND.word, name)]

/** Two pieces with an operator between them, as parts: `a - b`. */
const between = (a: readonly Part[], operator: string, b: readonly Part[]) => operatorBetween([a, b], operator)

/**
 * A part of a line with each `@interp(x, y, x_0)` in it, at any depth, written
 * out as the straight line between the readings either side of x_0; what's
 * wrong if one can't be. Undefined if there's none.
 */
export function withInterpolations(parts: readonly Part[], host: ModuleHost): { parts: readonly Part[] } | { error: string } | undefined {
  let error: string | undefined
  const written = rewriteParts(parts, (p) => {
    const [callee] = isToken(p) ? [] : p.parts
    if (error !== undefined || isToken(p) || p.kind !== NODE_KIND.call || !callee || textOf(callee).trim() !== INTERP_CALL) return undefined
    const line = interpolation(p, host)
    if ('error' in line) {
      error = line.error
      return []
    }
    return [groupNode(line.parts)]
  })
  if (error !== undefined) return { error }
  return written !== parts ? { parts: written } : undefined
}

/** One `@interp(x, y, x_0)`, by its call: the straight line between the readings either side of x_0; or what's wrong. */
function interpolation(call: SyntaxNode, host: ModuleHost): { parts: readonly Part[] } | { error: string } {
  const args = argumentTexts(call)
  const [x, y, at] = args
  const atParts = argumentParts(call)[2]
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
  const isBetween = (v: unknown, a: unknown, b: unknown) =>
    !smaller(v as Value, smaller(a as Value, b as Value) ? (a as Value) : (b as Value)) && !larger(v as Value, larger(a as Value, b as Value) ? (a as Value) : (b as Value))
  let k: number
  try {
    k = rows.findIndex((_, i) => i + 1 < rows.length && isBetween(target, values[i], values[i + 1]))
  } catch {
    return { error: `${at} isn't in ${typedName(x)}'s units, so ${INTERP_CALL} can't place it among them.` }
  }
  if (k < 0) return { error: `${at} is outside ${typedName(x)}'s values: ${INTERP_CALL} only reads between two of them.` }
  const member = (series: string, i: number) => seriesMemberName(series, rows[i])
  const [x1, x2, y1, y2] = [member(x, k), member(x, k + 1), member(y, k), member(y, k + 1)].map(word)
  const { add, subtract, multiply, divide } = OPERATOR
  const slope = between([groupNode(between(y2, subtract, y1))], multiply, [groupNode(between(atParts, subtract, x1))])
  return { parts: between(y1, add, between(slope, divide, [groupNode(between(x2, subtract, x1))])) }
}

export class InterpStep extends LineStep {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  readonly stage = LINE_STAGE.settings

  /** Each `@interp(x, y, x_0)`, at any depth, as the straight line between the readings either side of x_0; or what's wrong. Read from the line's parts. */
  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    if (!line.text.includes(INTERP_CALL)) return undefined
    const written = withInterpolations(line.parts, host)
    if (written && 'error' in written) return { tex: '', error: written.error }
    if (written) line.replace(written.parts)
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
