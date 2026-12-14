/**
 * The rows of a series where a condition holds, `x[t > 0.2 s]`: worked out row
 * by row, as a rule is (`[F / g]`), and kept where it's true, as a series of its
 * own (a lookup, renumbered from 1, as a slice is). Rows are matched by their
 * numbers, so `x[t > 0.2 s]` is x's rows where t, in the same row, is over
 * 0.2 s; a row t doesn't have isn't kept. The condition can be a series of
 * true and false already: `keep = [t > 0.2 s]`, then `x[keep]`.
 *
 * What's in the brackets that uses no series is worked out once: a whole
 * number is a member (`x[n + 1]`), and true or false keeps every row or none.
 * (A number or a slice, `x[3]`, `x[2:4]`, is read before this, by the core.)
 *
 * A step at the `names` stage, after the core's: each `x[condition]` in the
 * line is the series it makes (x__where3, `whereName`), so everything after it
 * (a table, a plot, a statistic, `x[t > 1 s].avg`) takes it as any series.
 */
import {
  IS_NAME, LINE_STAGE, type LineInProgress, type LineResult, LineStep, MEMBER_INDEX, type ModuleHost, NODE_KIND, TOKEN_KIND,
  describeName, expandLineDots, isQuantity, rewriteParts, token, trimmed, isToken, isTuple, seriesMemberName, symbolTex,
  textOf, typedName, whereName, type Part, type SyntaxNode,
} from '../../lib/plugin.ts'
import { seriesUsedIn, withRowValues } from './columns.ts'
import { withPicks } from './extremes.ts'

/** Each series and condition's number, so the same `x[t > 0.2 s]` is the same series wherever it's written. */
const conditions = new Map<string, number>()

/** The number for a series and condition: the one it has, or the next. */
function conditionId(base: string, condition: string): number {
  const key = `${base}${MEMBER_INDEX.open}${condition}`
  let id = conditions.get(key)
  if (id === undefined) conditions.set(key, id = conditions.size + 1)
  return id
}

/** What a condition gave for a row: kept if it's true (or a number other than 0). */
const holds = (value: unknown) => (typeof value === 'boolean' ? value : typeof value === 'number' ? value !== 0 : false)

/** A condition's value that's neither a whole number nor true or false, to say so. */
const isWhole = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value > 0

export class WhereStep extends LineStep {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  readonly stage = LINE_STAGE.names

  /**
   * Each index on a series with a condition in it, `x[t > 0.2 s]`, at any depth
   * (in a call, before a member), as the series it makes; the first that can't
   * be worked out, what's wrong with it. Read from the line's parts.
   */
  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    if (!line.text.includes(MEMBER_INDEX.open)) return undefined
    let error: string | undefined
    const written = rewriteParts(line.parts, (p) => {
      if (isToken(p) || p.kind !== NODE_KIND.index || error !== undefined) return undefined
      const made = this.conditionOf(p, host)
      if (made && 'error' in made) error = made.error
      return made && 'name' in made ? [token(TOKEN_KIND.word, made.name)] : undefined
    })
    if (error !== undefined) return { tex: '', error }
    if (written === line.parts) return undefined
    line.replace(written)
    // (What follows a condition's `]`, `.avg`, is read as a member now.)
    expandLineDots(line)
    return undefined
  }

  /** An index on a series, its `[` straight after the series' name, with a condition in it: the series it makes, or what's wrong; undefined if it isn't one. */
  private conditionOf(index: SyntaxNode, host: ModuleHost): { name: string } | { error: string } | undefined {
    const [base, open] = index.parts
    const close = index.parts.at(-1)
    const isBracket = (p: Part | undefined, bracket: string) => !!p && isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === bracket
    if (!isToken(base) || base.t !== TOKEN_KIND.word || !isBracket(open, MEMBER_INDEX.open) || !isBracket(close, MEMBER_INDEX.close)) return undefined
    const rows = IS_NAME.test(base.text) && !host.has(base.text) ? host.seriesRows(base.text) : new Map<number, string>()
    if (!rows.size) return undefined
    const inside = index.parts.slice(2, -1)
    const condition = inside.map(textOf).join('').trim()
    // (A series' largest or smallest in it, `max(D)`, is the member it picks, before it goes row by row.)
    const picked = withPicks(inside, host)
    if (picked && 'error' in picked) return picked
    return this.where(base.text, rows, condition, picked ? trimmed(picked.parts).map(textOf).join('') : condition, host)
  }

  /**
   * The series of `base`'s rows where `condition` holds (or one member, for a
   * whole number): its name; or what's wrong. `worked` is the condition as it's
   * worked out, a series' `max(D)` already its member; `condition` as typed.
   */
  private where(base: string, rows: ReadonlyMap<number, string>, condition: string, worked: string, host: ModuleHost): { name: string } | { error: string } {
    const typed = `${typedName(base)}${MEMBER_INDEX.open}${condition}${MEMBER_INDEX.close}`
    const expanded = host.expandConstants(worked)
    if (expanded.error) return { error: expanded.error }
    const used = seriesUsedIn(host, expanded.text)
    const evaluate = (text: string): unknown => {
      try {
        return host.evaluateExpression(text)
      } catch (e) {
        throw new Error(`In ${typed}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    try {
      // No series in it: worked out once, a member's number, or every row or none.
      if (!used.size) {
        const value = evaluate(expanded.text)
        if (isWhole(value)) return { name: seriesMemberName(base, value) }
        if (typeof value !== 'boolean') {
          return { error: `In ${typed}, what's in the brackets is a member's number (a whole number from 1), a slice (2:4), or a condition (t > 0.2 s).` }
        }
        if (!value) return { error: `${condition} is false, so ${typed} has no values.` }
        return { name: this.view(base, typed, condition, [...rows.values()], host) }
      }
      // Row by row: each of base's rows where every series the condition uses has a value, and it holds.
      const kept: string[] = []
      for (const [n, member] of [...rows].sort((a, b) => a[0] - b[0])) {
        if (![...used.values()].every((r) => r.has(n))) continue
        const value = evaluate(withRowValues(expanded.text, used, n))
        if (isTuple(value) || isQuantity(value)) {
          return { error: `In ${typed}, the condition gives ${typeof value === 'object' ? 'a value' : String(value)}, not true or false: compare it, t > 0.2 s.` }
        }
        if (holds(value)) kept.push(member)
      }
      if (!kept.length) return { error: `No row of ${typedName(base)} has ${condition}, so ${typed} has no values.` }
      return { name: this.view(base, typed, condition, kept, host) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }

  /** The series of these members, renumbered from 1 (a lookup, as a slice is), named and described as written. */
  private view(base: string, typed: string, condition: string, members: string[], host: ModuleHost): string {
    const name = whereName(base, conditionId(base, condition))
    host.setView(name, members)
    // Typeset as the series with its condition below: x with t > 0.2 s.
    describeName(name, typed, `{${symbolTex(base)}}_{${host.expressionTex(condition)}}`)
    return name
  }
}
