/**
 * The largest or smallest of a series' values, `max(t)`, `min(t)`: the member
 * that is, picked by its value, so the line carries that member's own sig figs
 * and uncertainty, and its working says which it is: `\max(t) = t_3 = 1.55 s`.
 * (mathjs's max and min, given values, `max(a, b)`, are as they are.)
 *
 * A step at the `settings` stage, after the core's, so a slice or a condition,
 * `max(x[t > 0.2 s])`, is a series' name by then: each `max(t)` whose only
 * argument is a series is written as the call that stands for the member it
 * picks (PICKED_FUNCTION), `builtin__seriesMax(t__3)`. That gives the member's
 * value, is written as `\max(t)`, and as the member in the working's step of
 * names (EngineModule.namedWorking).
 */
import {
  IS_NAME, LINE_STAGE, type LineInProgress, type LineResult, LineStep, type ModuleHost, NODE_KIND, isToken, type Part, type SyntaxNode,
  ROUND_BRACKETS, TOKEN_KIND, isCall, isQuantity, isSymbol, isTuple, larger, parseNumberedName, smaller, symbol,
  symbolTex, transform, typedName, type CallExpr, type Expr, type SymbolExpr, type Value,
} from '../../lib/plugin.ts'
import { PICKED_FUNCTION, SERIES_EXTREME, type SeriesExtreme } from './syntax.ts'

/** Which extreme a function stands for, by its name: builtin__seriesMax → max. */
const EXTREME_OF: ReadonlyMap<string, SeriesExtreme> = new Map(SERIES_EXTREME.words.map((w) => [PICKED_FUNCTION[w], w]))

/** The functions that stand for a picked member, for the maths library: each gives the member's value as it is. */
export const PICKED_FUNCTIONS: Readonly<Record<string, (value: unknown) => unknown>> =
  Object.fromEntries(SERIES_EXTREME.words.map((w) => [PICKED_FUNCTION[w], (value: unknown) => value]))

/** A call standing for a picked member, and the member, `builtin__seriesMax(t__3)`; undefined if it isn't one. */
function picked(node: Expr): { extreme: SeriesExtreme; member: SymbolExpr } | undefined {
  if (!isCall(node)) return undefined
  const extreme = EXTREME_OF.get(node.fn.name)
  const member = node.args[0]
  return extreme && isSymbol(member) ? { extreme, member } : undefined
}

/** `max(t)` as LaTeX, as the call was typed (with the series' name, of the member it picked). */
export function pickedTex(node: CallExpr): string | undefined {
  const call = picked(node)
  const series = call && parseNumberedName(call.member.name)
  return series ? ` \\${call.extreme}\\left(${symbolTex(series.base)}\\right)` : undefined
}

/**
 * An expression with each picked member's call as the member: `\max(t) - \min(t)`
 * as t_3 - t_2 (undefined if there's none). A slice's or a condition's member is
 * the series' own it looks up: max(t[2:3]) is t_3.
 */
export function namedPicks(node: Expr, host: ModuleHost): Expr | undefined {
  let found = false
  const named = transform(node, (n) => {
    const call = picked(n)
    if (!call) return n
    found = true
    const looked = host.lookedUp(call.member.name)
    return looked ? symbol(looked) : call.member
  })
  return found ? named : undefined
}

/**
 * A part of a line with each `max(t)` or `min(t)` of a series on its own, at any
 * depth, written as the call standing for the member it picks; what's wrong if
 * one can't pick. Undefined if there's none. A condition reads its own with it
 * (where.ts), before it goes row by row, so `x[D == max(D)]` compares each row
 * with the whole series' largest, not with itself.
 */
export function withPicks(parts: readonly Part[], host: ModuleHost): { text: string } | { error: string } | undefined {
  let error: string | undefined
  let changed = false
  const written = (within: readonly Part[]): string => within.map((p) => {
    if (isToken(p)) return p.text
    const call = error === undefined && p.kind === NODE_KIND.call ? seriesCallOf(p, host) : undefined
    if (!call) return written(p.parts)
    const member = pick(call.extreme, call.base, call.rows, host)
    if ('error' in member) {
      error = member.error
      return ''
    }
    changed = true
    return `${PICKED_FUNCTION[call.extreme]}${ROUND_BRACKETS.open}${member.name}${ROUND_BRACKETS.close}`
  }).join('')
  const text = written(parts)
  if (error !== undefined) return { error }
  return changed ? { text } : undefined
}

/** A call `max(t)` given a series on its own (not the sheet's own max): which, and the series; undefined if it isn't one. */
function seriesCallOf(call: SyntaxNode, host: ModuleHost) {
  // (The function, its bracket, one name, and its bracket, spaces aside: `max( t )`.)
  const said = call.parts.filter((p) => !(isToken(p) && p.t === TOKEN_KIND.space))
  if (said.length !== 4) return undefined
  const [fn, open, arg, close] = said
  if (!isToken(fn) || fn.t !== TOKEN_KIND.symbol || !SERIES_EXTREME.has(fn.text) || host.isUserFunction(fn.text)) return undefined
  if (!isToken(open) || open.text !== ROUND_BRACKETS.open || !isToken(close) || close.text !== ROUND_BRACKETS.close) return undefined
  if (!isToken(arg) || arg.t !== TOKEN_KIND.symbol || !IS_NAME.test(arg.text) || host.has(arg.text)) return undefined
  const rows = host.seriesRows(arg.text)
  return rows.size ? { extreme: fn.text, base: arg.text, rows } : undefined
}

export class ExtremeStep extends LineStep {
  readonly stage = LINE_STAGE.settings

  /** Each `max(t)` or `min(t)` of a series on its own, at any depth, as the call standing for the member it picks; or what's wrong. Read from the line's parts. */
  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    if (!SERIES_EXTREME.words.some((w) => line.text.includes(w))) return undefined
    const picked = withPicks(line.parts, host)
    if (picked && 'error' in picked) return { tex: '', error: picked.error }
    if (picked) line.text = picked.text
    return undefined
  }
}

/** The member of a series with the largest (or smallest) value, the first if two share it; or what's wrong. */
function pick(extreme: SeriesExtreme, base: string, rows: Map<number, string>, host: ModuleHost): { name: string } | { error: string } {
  const typed = `${extreme}${ROUND_BRACKETS.open}${typedName(base)}${ROUND_BRACKETS.close}`
  const members = [...rows].sort((a, b) => a[0] - b[0]).map(([, name]) => name)
  const values = members.map((m) => host.value(m))
  if (values.some((v) => (typeof v !== 'number' && !isQuantity(v)) || isTuple(v))) {
    return { error: `${typed} picks one of ${typedName(base)}'s values by size, so they have to be numbers or quantities.` }
  }
  const beats = extreme === SERIES_EXTREME.max ? larger : smaller
  try {
    let best = 0
    values.forEach((v, i) => {
      if (beats(v as Value, values[best] as Value)) best = i
    })
    return { name: members[best] }
  } catch {
    return { error: `${typedName(base)}'s values don't all have the same units, so ${typed} can't compare them.` }
  }
}
