/**
 * The sum or mean of values listed in a formula, without naming them as a
 * series first: `x = [1, 2, 3, 4, 5].sum`, `[1.52 s, 1.48 s].avg`. Written with
 * the sum sign over the values as typed, then added up:
 * `\sum[1, 2, 3, 4, 5] = 1 + 2 + 3 + 4 + 5 = 15`.
 *
 * One value that uses series is a rule, worked out row by row as `m = [F / g]`
 * is, then added up: `[(t - t.avg)^2].sum` is written `\sum_{i=1}^{n} (t_i - \bar{t})^2`.
 *
 * A step at the `settings` stage, after the core's, as `max(t)`'s is (so a
 * slice, a member and a statistic are names by then, t__2, t__avg): each list
 * followed by `.sum` or `.avg` is written as the call that stands for it
 * (LIST_STAT_FUNCTION) around its values added up,
 * `builtin__listSum((1) + (2) + (3))`, a mean's divided by how many, so units,
 * sig figs (the addition rule) and uncertainty are the core's, as a sum
 * written out would have them. A rule's call has its text first, for the
 * LaTeX: `builtin__listSum("t_i * 2", (t__1 * 2) + (t__2 * 2))`. The call
 * gives the sum; it's written as `\sum[…]` (listStatTex), and as the sum itself
 * in the working's step of names (namedListStats). A mean's uncertainty is its
 * values' carried through, not the standard error a named series' `t.avg` has.
 */
import {
  LINE_STAGE, type LineInProgress, type LineResult, LineStep, MEMBER_DOT, MEMBER_INDEX, OP, ROUND_BRACKETS, SEPARATOR, SLICE_COLON,
  SERIES_STAT_SUFFIX, TOKEN_KIND, OPERATOR, callNode, groupNode, node, operatorBetween, readStatement, rewriteParts, token, trimmed, unreadExpression, constant, isCall, isConstant, isOp, isOperator, isParen, isToken, textOf,
  NODE_KIND, SETTING_MARK, TEX_ELIDED, lineShape, operator, paren, rawNode, symbolsIn, transform, typedName,
  type ModuleHost, type Part, type SyntaxNode,
  type CallExpr, type Expr,
} from '../../lib/plugin.ts'
import { LIST_STAT_FUNCTION, SPREAD, type ListStat } from './syntax.ts'
import { rowValuesWritten, seriesUsedIn, sharedRows } from './columns.ts'
import { ROW_INDEX, inRowI } from './series.ts'

/** Which statistic a function stands for, by its name: builtin__listSum → sum. */
const STAT_OF: ReadonlyMap<string, ListStat> = new Map(
  (Object.keys(LIST_STAT_FUNCTION) as ListStat[]).map((s) => [LIST_STAT_FUNCTION[s], s]))

/** The functions that stand for a list's sum or mean, for the maths library: each gives the sum inside it (after a rule's text, if it has one). */
export const LIST_STAT_FUNCTIONS: Readonly<Record<string, (value: unknown) => unknown>> =
  Object.fromEntries([...STAT_OF.keys()].map((f) => [f, (...args: unknown[]) => args.at(-1)]))

/** Most rows a rule's working writes out in full, (t₁ − t̄)² + (t₂ − t̄)² + (t₃ − t̄)²: more, with their values, wouldn't fit on a page's line, so it shows the first two, ⋯, and the last. */
const ROWS_WRITTEN_OUT = 3

/** Between a list's values as LaTeX, as a series line shows them. */
const LIST_SEPARATOR_TEX = ',\\ '

/**
 * A function's parameters, if the line defines one: `f(x, y:m) = …` → x, y. In its
 * definition they're not series, whatever the sheet has of the same name; given
 * one when it's called, the body is worked out again with each its series.
 */
function parametersOf(text: string): ReadonlySet<string> {
  const { target } = lineShape(text)
  if (target?.kind !== NODE_KIND.functionHead) return new Set()
  return new Set((target.entries ?? []).map((e) => e.split(SETTING_MARK)[0].trim()))
}

/** Whether a part is the delimiter `text`. */
const isDelimiterPart = (p: Part | undefined, text: string) => !!p && isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === text

/** Nodes with brackets of their own: what's inside them isn't at the top of what they're in. */
const BRACKETED: ReadonlySet<string> = new Set([NODE_KIND.group, NODE_KIND.list, NODE_KIND.index, NODE_KIND.call, NODE_KIND.openCall])

/** Parts at the top of a run (not inside brackets of their own): through an expression's operators, not into a group, list, index or call. */
const atTop = (parts: readonly Part[]): Part[] =>
  parts.flatMap((p) => (isToken(p) || BRACKETED.has(p.kind) ? [p] : [p, ...atTop(p.parts)]))

/** Parts split at their commas (each run between them, as typed). */
function splitAtCommas(parts: readonly Part[]): Part[][] {
  const runs: Part[][] = [[]]
  for (const p of parts) {
    if (isDelimiterPart(p, SEPARATOR)) runs.push([])
    else runs.at(-1)!.push(p)
  }
  return runs
}

/** Parts' text, as typed, trimmed. */
const typedOf = (parts: readonly Part[]) => parts.map(textOf).join('').trim()

/**
 * A list followed by `.sum` or `.avg`, as read (a member node: the list, its dot
 * and the statistic's name, nothing between): its values' parts, and which
 * statistic. Not a list with a spread or a range in it (`[...x].sum`,
 * `[0:5].sum`), nor one with a value missing or not closed.
 */
function listStatOf(member: SyntaxNode): { values: Part[][]; stat: ListStat } | undefined {
  const [list, dot, name] = member.parts
  if (member.parts.length !== 3 || isToken(list) || list.kind !== NODE_KIND.list) return undefined
  if (!isDelimiterPart(dot, MEMBER_DOT) || !isToken(name) || name.t !== TOKEN_KIND.word || !(name.text in LIST_STAT_FUNCTION)) return undefined
  if (!isDelimiterPart(list.parts.at(-1), MEMBER_INDEX.close)) return undefined
  const inside = list.parts.slice(1, -1)
  if (atTop(inside).some((p) => isDelimiterPart(p, SPREAD) || isDelimiterPart(p, SLICE_COLON) || (!isToken(p) && p.kind === NODE_KIND.range))) return undefined
  const values = splitAtCommas(inside)
  return values.some((v) => !typedOf(v)) ? undefined : { values, stat: name.text as ListStat }
}

/**
 * A line's parts, read, with each list followed by `.sum` or `.avg` written as
 * the call that stands for it (lists in its values too); the parts as they
 * were if it has none. (`params`: a function's being defined, which aren't
 * series here: parametersOf.)
 */
export function writeListStats(parts: readonly Part[], host: ModuleHost, params: ReadonlySet<string> = new Set()): readonly Part[] | { error: string } {
  // (A function's body, worked out for a call: its rules are lists again, over the series it's given now.)
  if (!params.size) {
    const lists = rewriteParts(parts, definedRuleAsList)
    // (Read again: each `[x].sum` a list's member, as the text's would be.)
    if (lists !== parts) parts = readStatement(unreadExpression(lists))
  }
  if (!parts.map(textOf).join('').includes(MEMBER_INDEX.open)) return parts
  return writeListStatsIn(parts, host, params)
}

/** A number, as a part. */
const numberPart = (n: number): Part => token(TOKEN_KIND.number, String(n))

/** Text in quotes, as a part: a label, as the lexer reads it (escaped as JSON is). */
const stringPart = (text: string): Part => {
  const quoted = JSON.stringify(text)
  const quote = quoted.slice(0, 1)
  return node(NODE_KIND.string, [token(TOKEN_KIND.delimiter, quote), token(TOKEN_KIND.string, quoted.slice(1, -1)), token(TOKEN_KIND.delimiter, quote)])
}

/** Parts with each list followed by `.sum` or `.avg` as the call that stands for it (writeListStats). */
function writeListStatsIn(parts: readonly Part[], host: ModuleHost, params: ReadonlySet<string>): readonly Part[] | { error: string } {
  let error: string | undefined
  const written = rewriteParts(parts, (p) => {
    const list = error === undefined && !isToken(p) && p.kind === NODE_KIND.member ? listStatOf(p) : undefined
    if (!list) return undefined
    const values: (readonly Part[])[] = []
    for (const v of list.values) {
      const value = writeListStatsIn(v, host, params)
      if ('error' in value) {
        error = value.error
        return []
      }
      values.push(trimmed(value))
    }
    const rows = values.length === 1 ? rowsOf(values[0], host, params) : undefined
    if (rows && 'error' in rows) {
      error = rows.error
      return []
    }
    const terms = rows?.values ?? values
    const added = operatorBetween(terms.map((v) => [groupNode(v)]), OPERATOR.add)
    // (A mean over rows not known yet, in a function's definition, is left to its calls: SOME_ROWS.)
    const divides = list.stat === SERIES_STAT_SUFFIX.avg && rows?.count !== SOME_ROWS
    const inside = divides ? operatorBetween([[groupNode(added)], [numberPart(terms.length)]], OPERATOR.divide) : added
    const rule = rows ? [[stringPart(rows.rule)], [numberPart(rows.count)]] : []
    return [callNode(LIST_STAT_FUNCTION[list.stat], [...rule, inside])]
  })
  return error !== undefined ? { error } : written
}

/**
 * A rule written in a function's definition (its rows not known, SOME_ROWS) as
 * the list it was: `builtin__listSum("x_i", 0, (x))` → `[x].sum` (its parts
 * flat, to be read again). A function keeps its body as its definition wrote
 * it; worked out for a call, its parameters are series, and the list is worked
 * out row by row over them. Undefined for a part that isn't one.
 */
function definedRuleAsList(p: Part): readonly Part[] | undefined {
  if (isToken(p)) return undefined
  const [callee, open] = p.parts
  const stat = p.kind === NODE_KIND.call && isToken(callee) && callee.t === TOKEN_KIND.word ? STAT_OF.get(callee.text) : undefined
  const args = stat && isDelimiterPart(open, ROUND_BRACKETS.open) && isDelimiterPart(p.parts.at(-1), ROUND_BRACKETS.close)
    ? splitAtCommas(p.parts.slice(2, -1)).map(trimmed) : undefined
  const [, count, value] = args ?? []
  if (!stat || !args || args.length !== 3 || typedOf(count) !== String(SOME_ROWS)) return undefined
  // (The value is in the brackets the list put round it.)
  const [only] = value
  const bare = value.length === 1 && !isToken(only) && only.kind === NODE_KIND.group ? only.parts.slice(1, -1) : value
  return [
    token(TOKEN_KIND.delimiter, MEMBER_INDEX.open), ...rewriteParts(bare, definedRuleAsList), token(TOKEN_KIND.delimiter, MEMBER_INDEX.close),
    token(TOKEN_KIND.delimiter, MEMBER_DOT), token(TOKEN_KIND.word, stat),
  ]
}

/** The rows of a rule in a function's definition: as many as the series its call is given has, not known yet. */
const SOME_ROWS = 0

/**
 * A list's one value, if it uses series: worked out row by row, as `m = [F / g]`
 * is, over the rows they all have (each row's value, x__1 - x__avg, …), and the
 * rule with each series as its value in row i, for the LaTeX: x_i - x__avg. In a
 * function's definition, a value using its parameters is a rule over the series
 * a call will give them, its rows not known yet (SOME_ROWS): it stays as it is.
 * Undefined if it uses neither; what's wrong if the series have no rows in common.
 */
function rowsOf(value: readonly Part[], host: ModuleHost, params: ReadonlySet<string>):
  { values: (readonly Part[])[]; rule: string; count: number } | { error: string } | undefined {
  // (Row by row, as the lexer reads the value: rowValuesWritten.)
  const lexed = unreadExpression(value)
  const inRow = (series: Map<string, ReadonlyMap<number, string>>, n: number) => {
    const written = rowValuesWritten(lexed, series, n)
    return written === lexed ? value : written
  }
  const ruleOf = (series: Map<string, ReadonlyMap<number, string>>) => typedOf(rowValuesWritten(lexed, series, 0))
  const given = symbolsIn(value).filter((id) => params.has(id))
  if (given.length) return { values: [value], rule: ruleOf(inRowI(host, given)), count: SOME_ROWS }
  const used = new Map([...seriesUsedIn(host, value)].filter(([id]) => !params.has(id)))
  if (!used.size) return undefined
  const rows = sharedRows(used)
  if (!rows.length) return { error: `${[...used.keys()].map(typedName).join(' and ')} have no rows in common to add up.` }
  return { values: rows.map((n) => inRow(used, n)), rule: ruleOf(inRowI(host, used.keys())), count: rows.length }
}

/**
 * The step, at its stage: `settings` for every line but a function's definition,
 * which the core takes whole before then (at `shape`), so a definition's lists
 * are written at `members`, just before.
 */
export class ListStatStep extends LineStep {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  readonly stage: typeof LINE_STAGE.members | typeof LINE_STAGE.settings
  constructor(stage: typeof LINE_STAGE.members | typeof LINE_STAGE.settings) {
    super()
    this.stage = stage
  }

  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    const params = parametersOf(line.text)
    if ((this.stage === LINE_STAGE.members) !== (params.size > 0)) return undefined
    const written = writeListStats(line.parts, host, params)
    if ('error' in written) return { tex: '', error: written.error }
    if (written !== line.parts) line.replace(written)
    return undefined
  }
}

/**
 * A list's call, and what's in it: its values (as the terms of their sum, a rule's rows),
 * and if it's a rule's, its text and how many rows (SOME_ROWS in a definition).
 */
function listCall(node: Expr): { stat: ListStat; values: Expr[]; rule?: string; count?: number } | undefined {
  if (!isCall(node)) return undefined
  const stat = STAT_OF.get(node.fn.name)
  if (!stat) return undefined
  const [first, second, third] = node.args
  const isRule = third && isConstant(first) && typeof first.value === 'string' && isConstant(second)
  let added = isRule ? third : first
  // A mean's sum is in brackets, divided by how many.
  if (isOp(added, OP.divide) && isParen(added.args[0]) && isConstant(added.args[1])) added = added.args[0].content
  return isRule
    ? { stat, values: terms(added), rule: String(first.value), count: Number(second.value) }
    : { stat, values: terms(added) }
}

/** The values a list's sum adds, each in the brackets it was written in: (1) + (2) + (3) → (1), (2), (3). */
const terms = (added: Expr): Expr[] => (isOp(added, OP.add) ? added.args.flatMap(terms) : [added])

/** A value in the brackets its list put round it, with its own lists written out too (the LaTeX keeps only the brackets it needs). */
const named = (value: Expr): Expr => namedListStats(value) ?? value

/**
 * A list's sum or mean as LaTeX, its values as typed: `\sum[1, 2, 3]`, and a mean
 * over how many, `\frac{\sum[1, 2, 3]}{3}` (not ⅓ before it, which after a number,
 * 2 ⅓ Σ…, would read as a mixed number).
 */
export function listStatTex(node: CallExpr, tex: (n: Expr) => string, host: ModuleHost): string | undefined {
  const call = listCall(node)
  if (!call) return undefined
  // (A rule in a definition is over however many rows its series will have: Σᵢ, over n.)
  const unknown = call.count === SOME_ROWS
  const n = unknown ? ROW_COUNT : call.values.length
  const listed = call.rule === undefined
    ? `\\sum\\left[${call.values.map((v) => tex(isParen(v) ? v.content : v)).join(LIST_SEPARATOR_TEX)}\\right]`
    : `\\sum_{${ROW_INDEX}${unknown ? '' : `=1`}}${unknown ? '' : `^{${n}}`} ${ruleTex(call.rule, host)}`
  return ` ${call.stat === SERIES_STAT_SUFFIX.avg ? `\\frac{${listed}}{${n}}` : listed}`
}

/** How many rows a rule in a definition is over, as written: n. */
const ROW_COUNT = 'n'

/** A rule as LaTeX, in brackets if it's a sum (which Σ would otherwise take only the first term of). */
function ruleTex(rule: string, host: ModuleHost): string {
  const tex = host.expressionTex(host.expandConstants(rule).text)
  return isOp(host.parse(rule), OP.add, OP.subtract) ? `\\left(${tex}\\right)` : tex
}

/**
 * An expression with each list's call as its sum written out, `1 + 2 + 3`
 * (a mean's over how many), for the working's step of names; undefined if it
 * has none. In brackets inside an operation: 2 (1 + 2 + 3).
 */
export function namedListStats(node: Expr): Expr | undefined {
  let found = false
  const written = transform(node, (n, _path, parent) => {
    const it = isCall(n) ? listStatNamed(n, parent) : undefined
    if (it === undefined) return n
    found = true
    return it
  })
  return found ? written : undefined
}

/** A list's call as its sum written out (see namedListStats); undefined if it isn't one, or is in a definition. */
export function listStatNamed(n: CallExpr, parent: Expr | null): Expr | undefined {
  const call = listCall(n)
  // (One in a definition stays Σ, its rows not known.)
  if (!call || (call.rule !== undefined && call.count === SOME_ROWS)) return undefined
  // A rule over many rows shows its first two, ⋯, and its last, as a long series' sum does: all of them wouldn't fit.
  // (Only when ⋯ stands for two or more: for one, the row itself is as short.)
  const many = call.rule !== undefined && call.values.length > ROWS_WRITTEN_OUT + 1
  const values = many ? [call.values[0], call.values[1], rawNode(TEX_ELIDED), call.values.at(-1)!] : call.values
  const [first, ...rest] = values.map(named)
  const added = rest.reduce((sum, v) => operator(OP.add, [sum, v]), first)
  const whole = call.stat === SERIES_STAT_SUFFIX.avg ? operator(OP.divide, [added, constant(call.values.length)]) : added
  return parent && isOperator(parent) ? paren(whole) : whole
}
