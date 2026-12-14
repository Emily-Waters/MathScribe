/**
 * The columns of a table or plot: a series by name (`t`, its t[1], t[2], …), or
 * one worked out row by row from the series it uses (`v = x / t`).
 */
import {
  ASSIGN, SHOWN_STEPS, type DisplayName, IS_NAME, type ModuleHost, MEMBER_DOT, splitFirst, trimmed,
  seriesMemberName, symbolsIn, symbolTex, unpackedColumnName,
  NODE_KIND, TOKEN_KIND, isCallKind, isToken, isTokenOf, lexExpression, node, textOf, type Part,
} from '../../lib/plugin.ts'

/** A column of a table or plot: its name (if it has one), its header as TeX, and the variable holding each row's value. */
export interface SeriesColumn {
  name?: string
  /** An unnamed column's expression, as typed. */
  expr?: string
  /** Its series' display name, `t:"Time" = …`, if it has one (then its header too). */
  label?: DisplayName
  header: string
  rows: ReadonlyMap<number, string>
}

/** A column of a table worked out row by row, with a name, `v = x / t`, by its parts: the name, and the expression's parts; undefined if it isn't one. */
function namedColumn(parts: readonly Part[]): { name: string; expr: readonly Part[] } | undefined {
  const [before, after] = splitFirst(parts, (p) => isTokenOf(p, TOKEN_KIND.delimiter, ASSIGN)) ?? []
  const [name, ...more] = trimmed(before ?? [])
  const expr = trimmed(after ?? [])
  return name !== undefined && isToken(name) && name.t === TOKEN_KIND.word && !more.length && IS_NAME.test(name.text) && expr.length ? { name: name.text, expr } : undefined
}

/**
 * A table column's expression for row `n`: each series it uses, replaced by
 * that row's value's name (`x / t` → `x__3 / t__3`, x[3] / t[3]), by its
 * parts (rowValuesWritten).
 */
export function withRowValues(expr: string, series: Map<string, ReadonlyMap<number, string>>, n: number): string {
  const parts = lexExpression(expr)
  const written = rowValuesWritten(parts, series, n)
  return written === parts ? expr : written.map(textOf).join('')
}

/** The kinds of node whose words aren't names a row's value goes in for: a unit's, `2.0 m/s`, and an `@` name's. */
const NOT_SERIES: ReadonlySet<string> = new Set([NODE_KIND.unit, NODE_KIND.builtin])

/**
 * An expression's parts (as the lexer reads them) for row `n`: each series it
 * uses, a name standing for a value, as that row's value (`x / t` → `x__3 /
 * t__3`). Not what's called (`t(2)`), a member after its dot (`x.t`), a unit
 * (`2.0 m/s`), or a name after a number (`2 t`, as a unit is); the same parts
 * if none is.
 */
export function rowValuesWritten(parts: readonly Part[], series: Map<string, ReadonlyMap<number, string>>, n: number): readonly Part[] {
  let changed = false
  const out: Part[] = []
  // (The last part before this one that isn't a space.)
  let before: Part | undefined
  for (const [i, p] of parts.entries()) {
    const after = before
    if (!isTokenOf(p, TOKEN_KIND.space)) before = p
    if (!isToken(p)) {
      if (NOT_SERIES.has(p.kind)) {
        out.push(p)
        continue
      }
      const [callee, ...rest] = p.parts
      const inner = isCallKind(p.kind) ? [callee, ...rowValuesWritten(rest, series, n)] : rowValuesWritten(p.parts, series, n)
      const same = inner.length === p.parts.length && inner.every((q, k) => q === p.parts[k])
      out.push(same ? p : node(p.kind, inner))
      changed ||= !same
      continue
    }
    const member = p.t === TOKEN_KIND.word ? series.get(p.text)?.get(n) : undefined
    const afterDot = isTokenOf(parts[i - 1], TOKEN_KIND.delimiter, MEMBER_DOT)
    if (member === undefined || afterDot || isTokenOf(after, TOKEN_KIND.number)) {
      out.push(p)
      continue
    }
    out.push(...lexExpression(member))
    changed = true
  }
  return changed ? out : parts
}

/**
 * The series an expression uses, each with its rows: every name in it that's a
 * series (t in `x / t`) and not a variable of its own (`g` stays a value).
 */
export function seriesUsedIn(host: ModuleHost, expr: string | readonly Part[]): Map<string, ReadonlyMap<number, string>> {
  const used = new Map<string, ReadonlyMap<number, string>>()
  for (const id of symbolsIn(expr)) {
    if (used.has(id) || (host.has(id) && !host.variable(id)?.agg)) continue
    const rows = host.seriesRows(id)
    if (rows.size) used.set(id, rows)
  }
  return used
}

/** The rows every one of these series has, in order. */
export const sharedRows = (used: Map<string, ReadonlyMap<number, string>>): number[] => {
  const all = [...used.values()]
  return all.length ? [...all[0].keys()].filter((n) => all.every((rows) => rows.has(n))).sort((a, b) => a - b) : []
}

/** A table's or plot's columns: or what's wrong with one of its arguments. */
export type Columns = { columns: SeriesColumn[]; errors: string[]; hidden: string[] } | { error: string }

/**
 * The columns of a table or plot, from its arguments: a series by name, or a
 * column worked out row by row (`v = x / t` makes the series v; `x / t` is
 * held in hidden variables, listed in `hidden` to forget when done). Rows
 * that can't be worked out are listed in `errors`; `purpose` finishes the
 * message for a name that isn't a series ("show it in a table").
 */
export function seriesColumns(host: ModuleHost, args: readonly (readonly Part[])[], purpose: string): Columns {
  const columns: SeriesColumn[] = []
  const errors: string[] = []
  const hidden: string[] = []
  for (const [i, argParts] of args.entries()) {
    const arg = argParts.map(textOf).join('')
    // A series, by name.
    if (IS_NAME.test(arg)) {
      const rows = host.seriesRows(arg)
      if (!rows.size) return { error: `${arg} isn't a series: define ${arg}_1, ${arg}_2, … (or import them) to ${purpose}.` }
      const label = host.seriesName(arg)
      columns.push({ name: arg, label, header: label?.tex ?? symbolTex(arg), rows })
      continue
    }
    // A column worked out row by row: `v = x / t`, or just `x / t`.
    const named = namedColumn(argParts)
    const name = named?.name
    const exprParts = named ? named.expr : argParts
    const expr = exprParts.map(textOf).join('')
    // The series it uses, and the rows where all of them have a value.
    const used = seriesUsedIn(host, exprParts)
    if (!used.size) return { error: `${expr} doesn't use any series, so it would be the same in every row.` }
    const numbers = sharedRows(used)
    const rows = new Map<number, string>()
    for (const n of numbers) {
      const target = name ? seriesMemberName(name, n) : unpackedColumnName(i, n)
      const result = host.evaluateLine(`${target} = ${rowValuesWritten(exprParts, used, n).map(textOf).join('')}`, SHOWN_STEPS.value)
      if (result.error) {
        errors.push(`Row ${n}: ${result.error}`)
        continue
      }
      rows.set(n, target)
      if (!name) hidden.push(target)
    }
    columns.push({ name, expr: name ? undefined : expr, header: name ? symbolTex(name) : host.expressionTex(expr), rows })
  }
  return { columns, errors, hidden }
}

/** A message for the rows that couldn't be worked out: the first, and how many more. */
export function rowErrors(errors: string[], more: (n: number) => string): string | undefined {
  if (!errors.length) return undefined
  return `${errors[0]}${errors.length > 1 ? ` (and ${more(errors.length - 1)})` : ''}`
}
