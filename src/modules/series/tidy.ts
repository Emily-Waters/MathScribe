/**
 * A series tidied when the sheet is formatted: what its values have in common,
 * a unit, a species, an uncertainty, written once after its brackets, as a
 * series reads it (series.ts's `withShared`):
 *
 *   t = [1.52 s pm 0.01 s, 1.48 s pm 0.01 s, 950 ms pm 0.01 s]
 *   t = [1.52, 1.48, 950 ms] s pm 0.01 s
 *
 *   t = [0 s:300 s:30 s]      t = [0:300:30] s
 *
 * A value's own comes before what's shared, so one that's different keeps its
 * own (950 ms). Only what every value has is moved, as one without it would take
 * the shared one, and only what more than half of them (two at least) have the
 * same. Only values written as numbers are (`1.52 s pm 0.01 s`, not `x`), their
 * uncertainty a number or a name (`0.013 m pm δx`), and only a series with
 * nothing after its brackets yet: what it says is unchanged.
 */
import {
  ASSIGN, KEYWORD, MEMBER_INDEX, NODE_KIND, OPERATOR, SEPARATOR, SLICE_COLON, TOKEN_KIND, closesBracket, closingIndex, opensBracket, splitWithin,
  type FormatRule, type SheetStatement, type SheetToken, type TextChange, isCoreKind, isLayout, sheetTokens,
} from '../../lib/plugin.ts'

/** A statement's token, where it is in the sheet's text, and which of its lines it's on; or a unit, whole (wholeUnits). */
type Placed = SheetToken

/** What a unit's tokens are, taken together as one (wholeUnits). */
const WHOLE_UNIT = NODE_KIND.unit

/** Tokens with each unit's (its words, powers and marks) taken together as one: `m/s^2` is one value's unit. */
function wholeUnits(tokens: readonly Placed[]): Placed[] {
  const out: Placed[] = []
  for (const token of tokens) {
    const last = out.at(-1)
    if (token.parent?.kind !== NODE_KIND.unit) out.push(token)
    else if (last?.t === WHOLE_UNIT && last.parent === token.parent) out[out.length - 1] = { ...last, text: last.text + token.text }
    else out.push({ ...token, t: WHOLE_UNIT })
  }
  return out
}

const isSaid = (p: Placed) => !isLayout(p)
const isLabel = (p: Placed | undefined) => p !== undefined && !isCoreKind(p.t)
const isDelimiter = (p: Placed | undefined, text: string) => p?.t === TOKEN_KIND.delimiter && p.text === text
const endOf = (p: Placed) => p.at + p.text.length
const textsOf = (ps: readonly Placed[]) => ps.map((p) => p.text).join(' ')

/** A value's uncertainty, as written: `pm 0.01 s`, `pm 0.01` (in the value's unit) or `pm 2%`. */
interface WrittenUncertainty {
  /** Where it's written, from the end of what's before its pm to its end. */
  readonly from: number
  readonly to: number
  /** What it is, the same for two that are: its number, and its unit (the value's, if it has none) or `%`. */
  readonly key: string
  /** Its number, as written. */
  readonly number: string
  /** How it's written after its number: without a unit (in the value's), with one, or as a percentage. */
  readonly bare: boolean
  readonly percent: boolean
  /** It, written with its unit: `0.01 s`, `2%`. */
  readonly whole: string
}

/** A value written as a number: `1.52 s {KHP} pm 0.01 s`. */
interface WrittenValue {
  readonly number: Placed
  readonly unit?: Placed
  readonly labels: readonly Placed[]
  readonly uncertainty?: WrittenUncertainty
}

/** A value's parts, if it's a number with (any of) a unit, labels and an uncertainty, and nothing else. */
function writtenValue(value: readonly Placed[]): WrittenValue | undefined {
  const said = value.filter(isSaid)
  let i = isDelimiter(said[0], OPERATOR.subtract) ? 1 : 0
  if (said[i]?.t !== TOKEN_KIND.number) return undefined
  const number = said[i++]
  const unit = said[i]?.t === WHOLE_UNIT ? said[i++] : undefined
  const labels: Placed[] = []
  while (isLabel(said[i])) labels.push(said[i++])
  if (i === said.length) return { number, unit, labels }
  // `pm`, then a number, and its unit or %, and the value's labels if any.
  const last = said[i - 1]
  if (said[i].t !== TOKEN_KIND.keyword || said[i].text !== KEYWORD.pm) return undefined
  const rest = said.slice(i + 1)
  // A name for it, `pm δx` (a value of its own, with its unit), on the value's line and nothing after it.
  if (rest.length === 1 && rest[0].t === TOKEN_KIND.word && rest[0].line === last.line) {
    const name = rest[0].text
    return { number, unit, labels, uncertainty: { from: endOf(last), to: endOf(rest[0]), key: name, number: name, bare: false, percent: false, whole: name } }
  }
  if (rest[0]?.t !== TOKEN_KIND.number) return undefined
  let j = 1
  const ownUnit = rest[j]?.t === WHOLE_UNIT ? rest[j++] : undefined
  const percent = !ownUnit && isDelimiter(rest[j], OPERATOR.percent)
  if (percent) j++
  const ownLabels: Placed[] = []
  while (isLabel(rest[j])) ownLabels.push(rest[j++])
  // (Nothing else, its labels the value's, and all on the value's line.)
  if (j !== rest.length || (ownLabels.length && textsOf(ownLabels) !== textsOf(labels)) || rest.some((p) => p.line !== last.line)) return undefined
  const resolved = ownUnit?.text ?? unit?.text
  const whole = percent ? `${rest[0].text}${OPERATOR.percent}` : [rest[0].text, resolved].filter(Boolean).join(' ')
  const uncertainty = { from: endOf(last), to: endOf(rest.at(-1)!), key: whole, number: rest[0].text, bare: !ownUnit && !percent, percent, whole }
  return { number, unit, labels, uncertainty }
}

/** Of `keys` (one a value), the one more than half of them have, two at least; undefined if one is missing or none is. */
function mostOf(keys: readonly (string | undefined)[]): string | undefined {
  if (keys.some((k) => k === undefined)) return undefined
  const counts = new Map<string, number>()
  for (const k of keys as string[]) counts.set(k, (counts.get(k) ?? 0) + 1)
  const [best, count] = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))
  return count >= 2 && count * 2 > keys.length ? best : undefined
}

/** The changes taking a value's unit, labels and uncertainty off, each if it's the shared one. */
function takenOff(v: WrittenValue, unit: string | undefined, labels: string | undefined, uncertainty: string | undefined): TextChange[] {
  const changes: TextChange[] = []
  // (A value keeping labels of its own keeps its unit before them: `0.4 g {NaCl}`, as only a number alone takes the shared unit.)
  const keepsLabels = v.labels.length > 0 && textsOf(v.labels) !== labels
  const takesUnit = v.unit && v.unit.text === unit && !keepsLabels
  if (takesUnit) changes.push({ from: endOf(v.number), to: endOf(v.unit!), insert: '' })
  if (v.labels.length && textsOf(v.labels) === labels) changes.push({ from: endOf(v.unit ?? v.number), to: endOf(v.labels.at(-1)!), insert: '' })
  if (v.uncertainty && v.uncertainty.key === uncertainty) changes.push({ from: v.uncertainty.from, to: v.uncertainty.to, insert: '' })
  return changes
}

/** The changes tidying a statement that makes a series (see the top of this file). */
function seriesChanges(statement: SheetStatement): TextChange[] {
  const tokens = wholeUnits(sheetTokens(statement))
  const said = tokens.map((p, i) => ({ p, i })).filter(({ p }) => isSaid(p))
  // `name = [`, the name with any settings (no brackets before the `=`).
  const equals = said.findIndex(({ p }) => isDelimiter(p, ASSIGN))
  if (equals < 1 || said[0].p.t !== TOKEN_KIND.word) return []
  if (said.slice(0, equals).some(({ p }) => p.t === TOKEN_KIND.delimiter && (opensBracket(p.text) || closesBracket(p.text)))) return []
  const open = said[equals + 1]
  if (!open || !isDelimiter(open.p, MEMBER_INDEX.open)) return []
  const close = closingIndex(tokens, open.i, (p) => ({ t: p.t, text: p.text }))
  // (Nothing after its brackets but a note.)
  if (close < 0 || tokens.slice(close + 1).some(isSaid)) return []
  const values = splitWithin(tokens, open.i, close, (t) => t.t === TOKEN_KIND.delimiter && t.text === SEPARATOR, (p) => ({ t: p.t, text: p.text }))
  const suffix = (parts: (string | undefined)[]) => ({ from: endOf(tokens[close]), to: endOf(tokens[close]), insert: ` ${parts.filter(Boolean).join(' ')}` })

  // A range: its from, to and step, each in one unit.
  if (values.length === 1 && values[0].some((p) => isDelimiter(p, SLICE_COLON))) {
    const parts: Placed[][] = [[]]
    for (const p of values[0]) {
      if (isDelimiter(p, SLICE_COLON)) parts.push([])
      else parts.at(-1)!.push(p)
    }
    const written = parts.map(writtenValue)
    if (written.some((w) => !w || !w.unit || w.labels.length || w.uncertainty)) return []
    const units = new Set(written.map((w) => w!.unit!.text))
    if (units.size !== 1) return []
    const [unit] = units
    return [...written.flatMap((w) => takenOff(w!, unit, undefined, undefined)), suffix([unit])]
  }

  if (values.length < 2) return []
  const written = values.map(writtenValue)
  if (written.some((w) => !w)) return []
  const all = written as WrittenValue[]
  const unit = mostOf(all.map((w) => w.unit?.text))
  const labels = mostOf(all.map((w) => (w.labels.length ? textsOf(w.labels) : undefined)))
  let uncertainty = mostOf(all.map((w) => w.uncertainty?.key))
  const sharing = all.filter((w) => w.uncertainty && w.uncertainty.key === uncertainty)
  // Written without its unit if each value it's taken from wrote it so (it's then in each one's unit, as it was).
  const bare = sharing.every((w) => w.uncertainty!.bare)
  // (One with a unit is given the shared labels, not a value's own: a value keeping its own keeps its uncertainty too.)
  const keepsOwnLabels = (w: WrittenValue) => w.labels.length > 0 && textsOf(w.labels) !== labels
  if (uncertainty && !bare && !sharing[0].uncertainty!.percent && sharing.some(keepsOwnLabels)) uncertainty = undefined
  if (!unit && !labels && !uncertainty) return []
  const shared = uncertainty && (bare ? sharing[0].uncertainty!.number : uncertainty)
  return [
    ...all.flatMap((w) => takenOff(w, unit, labels, uncertainty)),
    suffix([unit, labels, shared && `${KEYWORD.pm} ${shared}`]),
  ]
}

/** The series module's format rules. */
export const SERIES_FORMAT_RULES: readonly FormatRule[] = [
  { describes: 'a series\' shared unit, species and uncertainty, written once after its brackets', changes: seriesChanges },
]
