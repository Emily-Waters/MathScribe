/**
 * A series made on one line, in square brackets, its members t[1], t[2], …, so
 * t.avg, @table(t) and @plot(t, …) work on it:
 *
 *   t = [1.52, 1.48, 1.55] s         its values, listed: t[1], t[2], t[3]
 *   m = [F / g]                      worked out row by row from other series:
 *                                    m[n] = F[n] / g (g, not a series, is used as it is)
 *   t = [0:2.0:0.1] s                a range: from, to (kept) and step (1 if it's left out)
 *   t = [1.52, 1.48] s pm 0.01 s     what its values share, after the brackets (each value's own first)
 *   z = m[2:4]                       another series, or a slice of one (renumbered from 1)
 *   y = [...x, 11 s]                 another's values spread in place, among values of its own
 *   [a, b, ...rest] = x              its values taken apart: a = x[1], b = x[2], rest = x[3:]
 *
 * Each value is worked out as a line assigning it would be, so units, sig figs
 * and uncertainty are the core's (g's uncertainty carries into every m[n], from
 * one source, so m.avg counts them as correlated). Settings on the name go on
 * every value (`m:3 = [F / g]`). A range's values have as many decimal places
 * as its from, to and step.
 *
 * A series worked out from others keeps their rows' numbers (v[5] is from d[5]
 * and t[5]), so @table(d, t, v) lines up; it has the rows every series it uses
 * has, with a warning when they don't all have the same ones. A series made
 * from another (a slice, `z = m[2:4]`) looks its values up rather than copying
 * them, as a selection does. A series made again replaces the one before.
 */
import {
  NAME_KIND, nameAs,
  ASSIGN, type Definition, layoutEquation, SHOWN_STEPS, type ShownSteps, STEP_KIND, type FormLine, IS_NAME, LineForm, type LineResult, MEMBER_INDEX, type ModuleHost, NODE_KIND,
  SEPARATOR, SETTING_MARK, SLICE_COLON, SUBSCRIPT, TOKEN_KIND, attachUnit, isCoreKind, inUnit, lexExpression, lineShape, magnitude, tokensIn, tokensOf, unitsIn,
  quantity, regex, sliceBounds, SIGNED_NUMBER, src, seriesMemberName, symbolTex, typedName, unitTex, withSubscriptTex,
  ROW_SEPARATOR, ROUND_BRACKETS, TERNARY, memberName, OPERATOR, describeName, closingIndex, heldName, soleCall, piecesOf, type FunctionBodyRewrite, type Part, readNumber, significandDigits, endsInUncountedZeros, SETTING_SHAPE,
  KEYWORD, unreadExpression, argumentParts, pmSides, textOf as textOfPart, token, trimmed, isToken, isTokenOf,
} from '../../lib/plugin.ts'
import { rowErrors, rowValuesWritten, seriesUsedIn, sharedRows } from './columns.ts'
import { sharedUnitCells } from './table.ts'
import { SPREAD } from './syntax.ts'
import { withPicks } from './extremes.ts'

/** How many of its values a series' line shows: all of them up to `max`; past that, the `first` and the `last`, with … between. */
export const SERIES_SHOWN = { max: 6, first: 3, last: 2 } as const

/** The row a member stands for, in the rule of a series worked out from others: m_i = F_i / g. */
export const ROW_INDEX = 'i'

/** The pieces of a series line's LaTeX. */
const SERIES_TEX = {
  separator: ',\\ ',
  gap: '\\ldots',
  equals: ' = ',
  count: (n: number) => `\\quad \\text{${n} value${n === 1 ? '' : 's'}}`,
  /** How many of a condition's values hold: `, 10 true`. */
  holding: (n: number) => `\\text{, ${n} true}`,
} as const

/** Most values a range can make (a step too small for its span is more likely a slip than a wish). */
const MOST_RANGE_VALUES = 10_000

/** Between the rows of a matrix, which a series' brackets don't take. */
const MATRIX_ROWS = ROW_SEPARATOR

/** A ternary's `?`, whose `:` isn't a range's. */
const CONDITION = TERNARY.condition

/** Text that's a number and nothing else: `2`, `-0.5`. */
const NUMBER_ONLY = regex(src`^${SIGNED_NUMBER}$`)

/** A number as a range's from, to or step is typed, and its unit (1: the number, 2: the unit, if any). */
const RANGE_PART = regex(src`^(${SIGNED_NUMBER})\s*(.*)$`)

/** How a series is written, for messages. */
const WRITTEN = {
  listed: 't = [1.52, 1.48] s',
  rule: 'm = [F / g]',
  range: 't = [0:2.0:0.1] s',
  shared: 't = [1.52, 1.48] s pm 0.01 s',
  spread: 'y = [...x, 11 s]',
  unpacked: '[a, ...rest] = x',
  /** A function that works row by row. */
  ruleFunction: 'G(L, T) = [4 * pi^2 * L / T^2]',
} as const

/**
 * A series' values, spread in place of `...x` (or `...x[2:]`): their names, and
 * which of them are another's values (by place, from 0); or what's wrong.
 */
function spreadValues(host: ModuleHost, args: readonly (readonly Part[])[]): { values: (readonly Part[])[]; spread: Set<number> } | { error: string } {
  const values: (readonly Part[])[] = []
  const spread = new Set<number>()
  for (const arg of args) {
    if (!isSpread(arg)) {
      values.push(arg)
      continue
    }
    const name = partsText(trimmed(arg.slice(1)))
    const rows = IS_NAME.test(name) && !host.has(name) ? host.seriesRows(name) : new Map<number, string>()
    if (!rows.size) return { error: `${typedName(name)} isn't a series, so it can't be spread: ${WRITTEN.spread}, with x a series.` }
    for (const member of rows.values()) {
      spread.add(values.length)
      values.push([token(TOKEN_KIND.word, member)])
    }
  }
  return { values, spread }
}

/** Whether a value is another series spread, `...x`: its `...` first. */
const isSpread = (value: readonly Part[]) => isTokenOf(value[0], TOKEN_KIND.delimiter, SPREAD)

/** What a series' member keeps of another's value spread into it: the value itself, as it is (not worked out again). */
const SPREAD_KEEPS = ['value', 'sf', 'contributions', 'uncSf', 'declared', 'notation', 'look', 'shown'] as const

/** Names in a list, as a sentence says them: a, b and c. */
const spoken = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join(''))

/** What a series' line defines, for suggestions: its first and last members, the first standing for the rest. */
function definitions(name: string, rows: number[]): Definition[] {
  if (!rows.length) return []
  const first = seriesMemberName(name, rows[0])
  if (rows.length === 1) return [{ name: first }]
  return [{ name: first, members: rows.length - 1 }, { name: seriesMemberName(name, rows.at(-1)!), members: 1 }]
}

/** A series' values as a list, (1.52, 1.48, 1.55) s: the unit after the bracket when they share one; a long one shortened. */
function valuesTex(host: ModuleHost, members: string[]): string {
  const long = members.length > SERIES_SHOWN.max
  const shown = long ? [...members.slice(0, SERIES_SHOWN.first), ...members.slice(-SERIES_SHOWN.last)] : members
  const cells = sharedUnitCells(host, shown)
  const units = new Set(cells.map((c) => c.unit))
  const shared = units.size === 1 ? [...units][0] : undefined
  const texts = cells.map((c) => (shared || !c.unit ? c.num : attachUnit(c.num, unitTex(c.unit, host.shown()))))
  if (long) texts.splice(SERIES_SHOWN.first, 0, SERIES_TEX.gap)
  const list = `\\left(${texts.join(SERIES_TEX.separator)}\\right)`
  return shared ? attachUnit(list, unitTex(shared, host.shown())) : list
}

/** A series' name as shown: its display name if it has one (`t:"Time" = …`), else its symbol. */
export const seriesNameTex = (host: ModuleHost, name: string) => {
  const shown = (n: string) => host.seriesName(n)?.tex
  // (One made from a series, a slice t[2:4], by the series' display name.)
  return shown(name) ?? symbolTex(name, shown)
}

/**
 * A rule's series, each as its value in row i: x → x_i, a condition's as its
 * series', F[t > 1 s] → F_i. A slice's is its series' member in that row, so
 * two slices of one series read apart: pH[2:] is pH_{i+1} (its row i is pH's
 * row i + 1) and t[::2] is t_{2i−1}, in `[pH[2:] - pH[:31]]` written
 * pH_{i+1} − pH_i. (Each such name is described with how it's typeset.)
 */
export function inRowI(host: ModuleHost, ids: Iterable<string>): Map<string, ReadonlyMap<number, string>> {
  const row = (id: string) => {
    const slice = nameAs(id, NAME_KIND.slice)
    // (A from counted from the end, `pH[-3:]`, as the member it is.)
    const from = (slice && sliceBounds(slice.spec, Math.max(0, ...host.seriesRows(slice.of).keys())).from) ?? 1
    const step = slice?.spec.step ?? 1
    if (!slice || (from === 1 && step === 1)) return `${slice?.of ?? nameAs(id, NAME_KIND.where)?.of ?? id}${SUBSCRIPT}${ROW_INDEX}`
    // Its member in row i is the series' (from − step) + step·i.
    const offset = from - step
    const index = `${step === 1 ? '' : step}${ROW_INDEX}${offset > 0 ? `${OPERATOR.add}${offset}` : offset < 0 ? `${OPERATOR.subtract}${-offset}` : ''}`
    const name = memberName(id, ROW_INDEX)
    describeName(name, `${typedName(slice.of)}${MEMBER_INDEX.open}${index}${MEMBER_INDEX.close}`, withSubscriptTex(seriesNameTex(host, slice.of), index))
    return name
  }
  return new Map([...ids].map((id) => [id, new Map([[0, row(id)]])]))
}

/**
 * A series' values and how many there are: `(1.52, 1.48) s   2 values`, its
 * result. A condition's, true or false in each row, says how many hold too, as
 * its values alone may not show it (the rows kept in the middle of a long one).
 */
function valuesWithCount(host: ModuleHost, members: string[]): string {
  const values = members.map((m) => host.value(m))
  const holding = values.every((v) => typeof v === 'boolean') ? SERIES_TEX.holding(values.filter(Boolean).length) : ''
  return `${valuesTex(host, members)}${SERIES_TEX.count(members.length)}${holding}`
}

/**
 * A series' line, showing what its steps (`@show`) say, as any line does: its
 * name (`name`), what it's made from (`sym`: a rule, v_i = d_i / t_i, or the
 * series it's a slice of; for one listed, its values are what it's made from),
 * and its values with their count (`val`).
 */
const seriesLine = (shown: ShownSteps, name: string, from: string | undefined, values: string) =>
  layoutEquation(shown, { lhs: name, expr: from ?? values, steps: [], result: values })

/** A series' name, then its values: `t = (1.52, 1.48) s   2 values` (each shown if its step is). */
const listedTex = (host: ModuleHost, shown: ShownSteps, name: string, members: string[]) => {
  const nameTex = seriesNameTex(host, name)
  // (On a line of its own, its name is what it's made from: t = (…), not t = t = (…).)
  return seriesLine(shown, nameTex, nameTex, valuesWithCount(host, members))
}

/**
 * What's inside square brackets that are the whole of parts (spaces either side
 * or not): `[F / g]` → `F / g` (not `[a] + [b]`); undefined otherwise. Read
 * from the tree's tokens, so a bracket in a label in quotes is the label's.
 */
function bracketedParts(parts: readonly Part[]): readonly Part[] | undefined {
  const said = trimmed(parts)
  const tokens = tokensIn(said)
  const [first, last] = [said[0], said.at(-1)]
  if (!isTokenOf(first, TOKEN_KIND.delimiter, MEMBER_INDEX.open) || !isTokenOf(last, TOKEN_KIND.delimiter, MEMBER_INDEX.close)) return undefined
  return closingIndex(tokens, 0) === tokens.length - 1 ? said.slice(1, -1) : undefined
}

/** The kinds of token what a series' values share can start with: a word (its unit's, or a name, as read after a bracket), or a label. */
const SHARED_STARTS: ReadonlySet<string> = new Set([TOKEN_KIND.word])

/** What a series' values share, written after its brackets: a unit, labels (`{KHP}`), an uncertainty (`pm 0.1 s`, or `pm 2%`). */
interface Shared {
  readonly unit: string
  readonly labels: string
  readonly uncertainty?: readonly Part[]
}

/** Whether parts have a label in them (a module's token: a species, `{KHP}`). */
const hasLabel = (parts: readonly Part[]) => tokensIn(parts).some((t) => !isCoreKind(t.t))

/**
 * A series' value with what its values share after its brackets, `[1, 2] s pm 0.1 s`:
 * the list, `[1, 2]`, and what's shared; undefined if nothing follows the
 * brackets (or what follows isn't that: `[a, b] * 2`), or what's wrong. Read
 * from the tree's tokens.
 */
function withShared(parts: readonly Part[]): { list: readonly Part[]; shared: Shared } | { error: string } | undefined {
  if (!isTokenOf(parts[0], TOKEN_KIND.delimiter, MEMBER_INDEX.open)) return undefined
  const close = closingIndex(parts, 0, asToken)
  if (close < 0 || !isTokenOf(parts[close], TOKEN_KIND.delimiter, MEMBER_INDEX.close)) return undefined
  const after = parts.slice(close + 1)
  // (What follows starts with a unit, its first word, a label, or pm.)
  const [first] = tokensIn(after).filter((t) => t.t !== TOKEN_KIND.space)
  const startsShared = first && (SHARED_STARTS.has(first.t) || !isCoreKind(first.t) || (first.t === TOKEN_KIND.keyword && first.text === KEYWORD.pm))
  if (!startsShared) return undefined
  const [saidParts, uncertaintyParts] = pmSides(after) ?? [trimmed(after), undefined]
  const said = partsText(saidParts)
  if (uncertaintyParts && !partsText(uncertaintyParts)) return { error: `An uncertainty follows ${KEYWORD.pm}: ${WRITTEN.shared}.` }
  // Its unit and labels: a unit after the list's ] is read as its values share it (the series' rule), as after a number.
  const read = tokensOf(saidParts).filter((t) => t.token.t !== TOKEN_KIND.space)
  if (read.some((t) => !inUnit(t) && isCoreKind(t.token.t))) {
    return { error: `What a series' values share follows its brackets, a unit and an uncertainty: ${WRITTEN.shared}. "${said}" isn't a unit.` }
  }
  const unit = unitsIn(saidParts).map(textOfPart).join(' ')
  const labels = read.filter((t) => !isCoreKind(t.token.t)).map((t) => t.token.text).join(' ')
  return { list: parts.slice(0, close + 1), shared: { unit, labels, uncertainty: uncertaintyParts } }
}

/** A part as a token, if it is one (a node isn't: a call's brackets are its own). */
const asToken = (part: Part) => (isToken(part) ? part : undefined)

/**
 * A series' value with what its values share: a number alone takes the shared
 * unit, one without a label the shared labels, one without an uncertainty the
 * shared one (`2` → `2 s pm 0.1 s`); what it has of its own it keeps
 * (`2 ms pm 0.2 ms` as it is).
 */
function sharing(value: readonly Part[], shared: Shared): string {
  const [ownParts, ownUncertainty] = pmSides(value) ?? [trimmed(value), undefined]
  const own = partsText(ownParts)
  const unit = shared.unit && NUMBER_ONLY.test(own) ? ` ${shared.unit}` : ''
  const labels = shared.labels && !hasLabel(ownParts) ? ` ${shared.labels}` : ''
  const uncertaintyParts = ownUncertainty ?? shared.uncertainty
  let uncertainty = uncertaintyParts && partsText(uncertaintyParts)
  // (A shared uncertainty with a unit is of the shared labels too: 0.5 g {KHP} pm 0.1 g {KHP}.)
  if (labels && ownUncertainty === undefined && uncertaintyParts && uncertainty && !hasLabel(uncertaintyParts) && unitsIn(uncertaintyParts).length > 0) {
    uncertainty = `${uncertainty}${labels}`
  }
  return `${own}${unit}${labels}${uncertainty === undefined ? '' : ` ${KEYWORD.pm} ${uncertainty}`}`
}

/** A formula's parts with each name in `names` as its text (each whole, in brackets unless it's a name or a number). */
function withNamesAs(formula: readonly Part[], names: readonly string[], texts: readonly string[]): readonly Part[] {
  const whole = (text: string) => (IS_NAME.test(text) || NUMBER_ONLY.test(text) ? text : `${ROUND_BRACKETS.open}${text}${ROUND_BRACKETS.close}`)
  return rowValuesWritten(formula, new Map(names.map((n, i) => [n, new Map([[0, whole(texts[i].trim())]])])), 0)
}

/** Parts as the library reads them, its constants written out (`@g` as its value's name), as text: for a rule's LaTeX. */
function ruleText(parts: readonly Part[], host: ModuleHost): string {
  const expanded = host.expandConstantParts(parts)
  return expanded.error === undefined ? partsText(expanded.parts) : host.expandConstants(partsText(parts)).text
}

/**
 * A function's body that's a rule in square brackets, `G(L, T) = [4 * pi^2 * L / T^2]`:
 * a function that works row by row. Called with values it's its formula; a line
 * that's a call to it given series (`g = G(L, T)`) makes a series, as the rule with
 * them in would (rowCall). Its definition shows the formula in a row: G_i = 4π² L_i / T_i².
 */
export function rowFunctionBody(body: readonly Part[], params: readonly string[], host: ModuleHost): FunctionBodyRewrite | { error: string } | undefined {
  const rule = bracketedParts(body)
  if (rule === undefined) return undefined
  if (piecesAt(rule, SEPARATOR).length > 1 || piecesAt(rule, SLICE_COLON).length > 1) {
    return { error: `A function's rule is one formula, worked out for each row: ${WRITTEN.ruleFunction}.` }
  }
  const inRow = withNamesAs(rule, params, params.map((p) => `${p}${SUBSCRIPT}${ROW_INDEX}`))
  return { expression: rule, byRow: { body: host.expressionTex(ruleText(inRow, host)), row: ROW_INDEX } }
}

/**
 * A line's value that's a call to a function that works row by row, given at
 * least one series (`G(L, T)`): its rule with what it's given in place of its
 * parameters, `4 * pi^2 * L / T^2`; undefined otherwise (called with values, it's a value).
 */
function rowCall(host: ModuleHost, parts: readonly Part[]): readonly Part[] | undefined {
  const call = soleCall(parts)
  const fn = call && host.rowFunction(call.callee)
  if (!fn) return undefined
  const args = call.argList
  if (args.length !== fn.params.length || !argumentParts(call.call).some((a) => seriesUsedIn(host, a).size)) return undefined
  return withNamesAs(fn.expression, fn.params, args)
}

/** The name a series on a line of its own is worked out under, in a scope of its own, and shown without (shownAlone). */
const UNNAMED = heldName(ROW_INDEX)

/**
 * A series in square brackets on a line of its own, `[t / n]`: worked out as one
 * assigned would be, in a scope of its own, so nothing is kept; shown without a
 * name, its rule then its values: t_i / n = (1.13, 1.21) s   2 values.
 */
function shownAlone(line: FormLine, host: ModuleHost): LineResult {
  const withoutName = new Set([...line.shown].filter((w) => w !== STEP_KIND.name)) as ShownSteps
  // (Nothing it defines is the sheet's: it has no name.)
  const { defines: _defines, ...shown } = host.inScratchScope(() => host.evaluateLine(`${UNNAMED} ${ASSIGN} ${line.text.trim()}`, withoutName))
  return shown
}

/** Parts as typed. */
const partsText = (parts: readonly Part[]) => parts.map(textOfPart).join('')

/** Parts split at a delimiter at their top level (not in a call's, a member's or a label's brackets), each piece's text, trimmed. */
const piecesAt = (parts: readonly Part[], delimiter: string): string[] => piecesOf(parts, delimiter).map(partsText)

/** Decimal places a number has as typed, or as worked out (to a sensible precision): 0.10 → 2, 2 → 0. */
const decimalsOf = (n: string) => {
  const parts = readNumber(n)
  return parts?.power === undefined ? parts?.fraction?.length ?? 0 : 0
}

/**
 * A range's values, each as typed (so its sig figs are its decimal places):
 * `0 s:2.0 s:0.1 s` → 0.0 s, 0.1 s, …, 2.0 s. From and to must be given; the
 * step is 1 if it isn't; each is in the from's unit (or converted to it).
 */
function rangeValues(parts: string[]): { values: string[]; figures: (number | undefined)[] } | { error: string } {
  const [fromText, toText, stepText] = parts
  if (!fromText || !toText) return { error: `A range needs where it starts and ends: ${WRITTEN.range} (only a step can be left out).` }
  const read = [fromText, toText, stepText || '1'].map((p) => RANGE_PART.exec(p))
  if (read.some((r) => !r)) return { error: `A range's start, end and step are numbers, each with its unit: ${WRITTEN.range}.` }
  const [from, to, step] = read as RegExpExecArray[]
  const unit = from[2]
  // Each in the from's unit: its number as typed if it's in that unit, else converted (then its decimals as worked out).
  let numbers: { value: number; decimals: number }[]
  try {
    numbers = [from, to, step].map((r, i) => {
      const own = r[2] || (i === 2 && !stepText ? unit : '')
      if (own === unit) return { value: Number(r[1]), decimals: decimalsOf(r[1]) }
      if (!unit || !own) throw new Error()
      const value = magnitude(quantity(Number(r[1]), own), unit)
      return { value, decimals: decimalsOf(String(Number(value.toPrecision(12)))) }
    })
  } catch {
    return { error: `A range's start, end and step must be in units that convert to each other: ${WRITTEN.range}.` }
  }
  const [a, b, d] = numbers
  if (d.value === 0) return { error: 'A range\'s step can\'t be 0.' }
  if ((b.value - a.value) * d.value < 0) return { error: 'A range\'s step goes away from its end: make it negative to count down.' }
  // (A little slack, so 0:2.0:0.1 reaches 2.0 though 20 × 0.1 isn't exactly 2 in binary.)
  const count = Math.floor((b.value - a.value) / d.value + 1e-9) + 1
  if (count > MOST_RANGE_VALUES) return { error: `That range is ${count} values: a series can be made of at most ${MOST_RANGE_VALUES}.` }
  const decimals = Math.max(a.decimals, b.decimals, d.decimals)
  const typed = Array.from({ length: count }, (_, k) => (a.value + k * d.value).toFixed(decimals))
  const values = typed.map((n) => `${n}${unit ? ` ${unit}` : ''}`)
  // A whole number with a unit ending in 0 has every digit significant, as the range counts in ones (10 s, not 1 × 10¹ s).
  // (Without a unit, a whole number is exact already.)
  const figures = typed.map((n) => {
    const parts = readNumber(n)!
    return decimals === 0 && unit && endsInUncountedZeros(parts) ? significandDigits(parts).length : undefined
  })
  return { values, figures }
}

/** A series' name on a line of its own, `t` (or a slice, `t[2:4]`): the series, its values listed. */
export class SeriesShownForm extends LineForm {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    if (!IS_NAME.test(line.text) || host.has(line.text)) return undefined
    const rows = host.seriesRows(line.text)
    if (!rows.size) return undefined
    return { tex: listedTex(host, line.shown, line.text, [...rows.values()]) }
  }
}

export class SeriesForm extends LineForm {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    const shape = lineShape(line.text)
    const target = shape.target
    // `G(L, T) = [4 * pi^2 * L / T^2]`: a function that works row by row, defined as any function is (rowFunctionBody).
    if (target?.kind === NODE_KIND.functionHead) return undefined
    // What its values share, after its brackets: `[1, 2] s pm 0.1 s`.
    const withSharing = withShared(shape.valueParts)
    if (withSharing && 'error' in withSharing) return { tex: '', error: withSharing.error }
    const shared = withSharing?.shared
    // `g = G(L, T)`, a call to one given series: its rule, with what it's given in place of its parameters.
    // (A series' largest or smallest in a rule, `[D / max(D)]`, is the member it picks, before it goes row by row.)
    const picks = shared || bracketedParts(shape.valueParts) === undefined ? undefined : withPicks(shape.valueParts, host)
    if (picks && 'error' in picks) return { tex: '', error: picks.error }
    const inner = bracketedParts(withSharing?.list ?? (picks ? picks.parts : shape.valueParts))
      ?? (target?.kind === NODE_KIND.assigned ? rowCall(host, shape.valueParts) : undefined)
    // Another series, or a slice of one: `z = m[2:4]` (read already as the series it is).
    const other = inner === undefined && target?.kind === NODE_KIND.assigned && IS_NAME.test(shape.value) && !host.has(shape.value)
      ? host.seriesRows(shape.value) : undefined
    if (inner === undefined && !other?.size) return undefined
    // `[t / n]` on a line of its own: shown, as any line without = is, and kept under no name.
    if (!target && inner !== undefined) return shownAlone(line, host)
    if (target?.kind !== NODE_KIND.assigned) {
      return { tex: '', error: `Name the series: ${WRITTEN.listed}, or ${WRITTEN.rule} to work one out from others.` }
    }
    const { name } = target
    // Its display name is the series' (`t:"Time" = …`), not each value's; the rest of its settings are its values'.
    const named = host.nameSeries(name, target.settings)
    if ('error' in named) return { tex: '', error: named.error }
    const nameSettings = named.settings
    const nameTex = seriesNameTex(host, name)

    // A series made again replaces the one before (a lookup of another's, too).
    const before = host.seriesRows(name)
    // (Another series' rows as the variables they are, read before this one's are emptied: z = z, z a slice of m, is
    // m's; t = t[2:3] is t's own. Of its own, each value is copied now, before it's forgotten.)
    const picked = [...(other?.values() ?? [])].map((m) => host.lookedUp(m) ?? m)
    const own = new Set([...before.values()].map((m) => host.lookedUp(m) ?? m))
    const copies = picked.some((m) => own.has(m)) ? picked.map((m) => {
      const source = host.variable(m)
      return source && { ...Object.fromEntries(SPREAD_KEEPS.map((k) => [k, source[k]])), value: source.value, sf: source.sf }
    }) : undefined
    host.setView(name, [])
    const forgetBefore = (kept: (n: number, member: string) => boolean) => {
      for (const [n, member] of before) if (!kept(n, member)) host.forget(member)
    }

    if (other?.size) {
      // Made from itself, t = t (or a slice of itself, t = t[2:3]): its values copied in place, each the value
      // itself, as a spread one is; a lookup of its own members would look itself up for ever.
      if (copies) {
        forgetBefore(() => false)
        copies.forEach((copy, i) => copy && host.store(seriesMemberName(name, i + 1), copy))
      } else {
        forgetBefore(() => false)
        host.setView(name, picked)
      }
      const rows = picked.map((_, i) => i + 1)
      const members = rows.map((n) => seriesMemberName(name, n))
      return {
        tex: seriesLine(line.shown, nameTex, seriesNameTex(host, shape.value), valuesWithCount(host, members)),
        defines: definitions(name, rows),
      }
    }

    // Each value is assigned as the name would be, with its settings: m[3]:3 = ….
    // (And a range's whole numbers' sig figs, figures[n - 1], unless the name's settings say how many.)
    let figures: (number | undefined)[] = []
    const ownFigures = nameSettings.some((s) => s.shape === SETTING_SHAPE.figures)
    const assigned = (n: number) => `${seriesMemberName(name, n)}${[...nameSettings.map((s) => s.text), ...(figures[n - 1] && !ownFigures ? [String(figures[n - 1])] : [])]
      .map((s) => `${SETTING_MARK}${s}`).join('')}`
    // (What's in its brackets.)
    const innerParts = inner!
    if (piecesOf(innerParts, MATRIX_ROWS).length > 1) {
      return { tex: '', error: `Square brackets make a series, a list of values: ${WRITTEN.listed}. A ; between rows (a matrix) isn't one.` }
    }
    let args = piecesOf(innerParts, SEPARATOR).filter((a) => a.length > 0)
    if (!args.length) {
      return { tex: '', error: `Give the series its values, ${WRITTEN.listed}, a rule, ${WRITTEN.rule}, or a range, ${WRITTEN.range}.` }
    }

    // Another series' values, spread in place: `[...x, 11 s]` (each the value itself: see `copy`).
    let spread = new Set<number>()
    if (args.some(isSpread)) {
      const spreading = spreadValues(host, args)
      if ('error' in spreading) return { tex: '', error: spreading.error }
      args = spreading.values
      spread = spreading.spread
    }

    // A range, `[0:2.0:0.1] s`: its values, listed.
    const range = args.length === 1 && !tokensIn(args[0]).some((t) => t.text === CONDITION) ? piecesAt(args[0], SLICE_COLON) : []
    if (range.length > 1) {
      if (range.length > 3) return { tex: '', error: `A range is from, to and step: ${WRITTEN.range}.` }
      // (Its from, to and step in the shared unit, each that's a number alone: `[0:300:30] s`.)
      const made = rangeValues(shared?.unit ? range.map((p) => (NUMBER_ONLY.test(p) ? `${p} ${shared.unit}` : p)) : range)
      if ('error' in made) return { tex: '', error: made.error }
      // (Each value a line it makes, read as any line is.)
      args = made.values.map((v) => lexExpression(v))
      figures = made.figures
    }

    // (A list in the list, a matrix's row, isn't a value.)
    if (args.some((a) => bracketedParts(a) !== undefined)) {
      return { tex: '', error: `A series' values are single values: ${WRITTEN.listed}. A list in it (a matrix's row) isn't one.` }
    }

    // Worked out from other series (one value that uses one), or its values listed.
    const usedBy = args.map((a) => seriesUsedIn(host, a))
    const fromSeries = usedBy.some((u) => u.size > 0)
    if (fromSeries && args.length > 1) {
      return { tex: '', error: `A series is its values listed, ${WRITTEN.listed}, or one rule that uses other series, ${WRITTEN.rule}: not both.` }
    }
    if (fromSeries && shared) {
      return { tex: '', error: `A rule's values are worked out, with the units and uncertainties that gives them: ${WRITTEN.rule}, with nothing after its brackets.` }
    }
    // Each listed value with what they share (a spread one is another's value, as it is): the text of the line it makes.
    const typed = args.map((a, i) => (shared && !spread.has(i) ? sharing(a, shared) : partsText(a)))

    const made: number[] = []
    const errors: string[] = []
    const work = (n: number, value: string, label: string) => {
      const result = host.evaluateLine(`${assigned(n)} = ${value}`, SHOWN_STEPS.value)
      if (result.error) errors.push(`${label}: ${result.error}`)
      else made.push(n)
    }

    let rule: string | undefined
    let warning: string | undefined
    if (fromSeries) {
      const expr = args[0]
      const used = usedBy[0]
      const rows = sharedRows(used)
      const counts = [...used].map(([id, r]) => ({ id: typedName(id), count: r.size }))
      if (!rows.length) {
        const which = counts.length > 1 ? `${spoken(counts.map((c) => c.id))} have no rows in common` : `${counts[0].id} has no values`
        return { tex: '', error: `${which}, so there's nothing to work out ${name} from.` }
      }
      if (counts.some((c) => c.count !== rows.length)) {
        const said = counts.map((c) => `${c.id} has ${c.count} value${c.count === 1 ? '' : 's'}`)
        const all = counts.length === 2 ? 'both' : 'they all'
        warning = `${spoken(said)}: ${name} uses the ${rows.length} rows ${all} have. Slice them to choose: `
          + `${counts[0].id}${MEMBER_INDEX.open}1${SLICE_COLON}${rows.length}${MEMBER_INDEX.close}.`
      }
      for (const n of rows) work(n, partsText(rowValuesWritten(expr, used, n)), `Row ${n}`)
      // The rule, with each series as its member in row i: m_i = F_i / g. (A slice or condition's rows, F[2:4], as its series: F_i.)
      const symbolic = inRowI(host, used.keys())
      // (Its constants as their values' names, @g as g, as a line shows them.)
      rule = host.expressionTex(ruleText(rowValuesWritten(expr, symbolic, 0), host))
    } else {
      // A value spread from another series is that value, its uncertainty the very same (so y[1] − x[1] is
      // exactly 0); unless the name's settings change how it's shown, when it's worked out as typed.
      const copy = (n: number, of: string) => {
        const source = host.variable(of)
        if (!source) return work(n, of, `Value ${n}`)
        const kept = Object.fromEntries(SPREAD_KEEPS.map((k) => [k, source[k]]))
        host.store(seriesMemberName(name, n), { ...kept, value: source.value, sf: source.sf })
        made.push(n)
      }
      typed.forEach((value, i) => (spread.has(i) && !nameSettings.length ? copy(i + 1, value) : work(i + 1, value, `Value ${i + 1}`)))
    }

    // Its values this line didn't make are gone.
    forgetBefore((n, member) => made.includes(n) && member === seriesMemberName(name, n))

    const error = rowErrors(errors, (n) => `${n} more`)
    if (!made.length) return { tex: '', error }
    const values = valuesWithCount(host, made.map((n) => seriesMemberName(name, n)))
    // (A rule's left-hand side, beside it, is the series' member in row i, v_i, by its display name if it has one;
    // the series' name, v, beside its values alone.)
    const lhs = rule && line.shown.has(STEP_KIND.sym) ? withSubscriptTex(nameTex, ROW_INDEX) : nameTex
    return {
      tex: seriesLine(line.shown, lhs, rule, values),
      error,
      warning,
      defines: definitions(name, made),
    }
  }
}

/**
 * A series taken apart, `[a, b, ...rest] = x`: a = x[1], b = x[2], and rest the
 * series of the rest, x[3:] (a lookup, renumbered from 1, as a slice is). The
 * rest, if there is one, comes last; without one, x must have just as many values.
 */
export class UnpackedSeriesForm extends LineForm {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    // (As the lexer reads it: its names' brackets tokens, not a list.)
    const sides = piecesOf(unreadExpression(line.parts), ASSIGN)
    if (sides.length !== 2) return undefined
    const inner = bracketedParts(sides[0])
    if (inner === undefined) return undefined
    const of = partsText(sides[1])
    const rows = IS_NAME.test(of) && !host.has(of) ? host.seriesRows(of) : new Map<number, string>()
    if (!rows.size) return { tex: '', error: `What's taken apart is a series: ${WRITTEN.unpacked}, with x a series.` }
    const members = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, m]) => m)

    const names = piecesAt(inner, SEPARATOR)
    const restAt = names.findIndex((n) => n.startsWith(SPREAD))
    const rest = restAt < 0 ? undefined : names[restAt].slice(SPREAD.length).trim()
    const single = restAt < 0 ? names : names.slice(0, restAt)
    if (restAt >= 0 && restAt !== names.length - 1) return { tex: '', error: `Only the last name can gather the rest: ${WRITTEN.unpacked}.` }
    const bad = [...single, ...(rest === undefined ? [] : [rest])].find((n) => !IS_NAME.test(n))
    if (bad !== undefined) return { tex: '', error: `"${bad}" isn't a name to take a value into: ${WRITTEN.unpacked}.` }
    if (members.length < single.length || (rest === undefined && members.length !== single.length)) {
      const wanted = rest === undefined ? `${single.length}` : `at least ${single.length}`
      return { tex: '', error: `${typedName(of)} has ${members.length} value${members.length === 1 ? '' : 's'}, but this takes ${wanted}.` }
    }

    // Each name its value: shown as a line assigning it would show it, and kept as the value itself.
    const shown: string[] = []
    const defines: Definition[] = []
    // (Each shown as a value is, its name and value, as many of them as the line's steps show.)
    const asValue = new Set([...line.shown].filter((w) => SHOWN_STEPS.value.has(w))) as ShownSteps
    for (const [i, name] of single.entries()) {
      const result = host.evaluateLine(`${name} = ${members[i]}`, asValue)
      if (result.error) return { tex: '', error: `${name}: ${result.error}` }
      // (Kept as the value itself, as a spread value is: name − x[1] is exactly 0.)
      const source = host.variable(members[i])
      if (source) host.store(name, { ...Object.fromEntries(SPREAD_KEEPS.map((k) => [k, source[k]])), value: source.value, sf: source.sf })
      shown.push(result.tex)
      defines.push({ name })
    }
    // The rest, a series of its own: a lookup of the values left.
    if (rest !== undefined) {
      const left = members.slice(single.length)
      for (const [, member] of host.seriesRows(rest)) host.forget(member)
      // (A series made again, without a display name: any it had before is gone.)
      host.nameSeries(rest, [])
      host.setView(rest, [])
      host.setView(rest, left)
      const restMembers = left.map((_, i) => seriesMemberName(rest, i + 1))
      shown.push(left.length ? listedTex(host, line.shown, rest, restMembers) : `${symbolTex(rest)}${SERIES_TEX.equals}\\left(\\right)`)
      defines.push(...definitions(rest, left.map((_, i) => i + 1)))
    }
    return { tex: shown.join(UNPACKED_BETWEEN), defines }
  }
}

/** Between the names a series is taken apart into, as shown: a = 1 s, rest = (2, 3) s. */
const UNPACKED_BETWEEN = ',\\qquad '
