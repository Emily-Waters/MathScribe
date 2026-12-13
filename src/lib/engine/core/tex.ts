/** Names, numbers and units as LaTeX. */
import { AGGREGATE_KIND } from '../../sheet/values.ts'
import { builtinConstant } from '../../builtins.ts'
import {
  GREEK_BY_CHAR, GREEK_BY_NAME, GREEK_CHARS, IS_DIGITS, OPERATOR, ROUND_BRACKETS, SCIENTIFIC, SERIES_SUFFIXES, inClass, lit, regex, src, type SeriesSuffix,
} from '../../syntax.ts'
import {
  ENDS_IN_BARE_SUBSCRIPT, SUBSCRIPT_TAIL, endingSubscript, TEX_GROUP, TEX_LIST, TEX_SUPERSCRIPT, TEX_THIN_SPACE, TEX_UNIT_DOT,
} from '../../latex/syntax.ts'
import { NAME_KIND, nameMade, statisticOf, typedSlice, describedName } from '../../sheet/names.ts'
import {
  FN, UNIT_LOOKS, UNIT_PREFIX, isCall, isConstant, unitPartsOf, type CallExpr, type ConstantExpr, type Expr, type UnitPart,
} from '../../maths/library/index.ts'
import { isLabelUnit, labelUnitTex, moduleMemberTex, moduleNameSubscriptTex } from './module.ts'

// ---------------------------------------------------------------------------
// LaTeX helpers
// ---------------------------------------------------------------------------

/** A Greek letter in a name, as a piece of its own (to split `ΔE` into Δ and E). */
export const GREEK_LETTER = regex(src`([${GREEK_CHARS}])`)

/**
 * One part of a name, as LaTeX: Greek letters (spelled out, `theta`, or typed,
 * θ) as their commands, single letters and digits as they are, words upright.
 * A typed Greek letter goes in front of the rest: `ΔE` → \Delta E, `Δforce` →
 * \Delta \mathrm{force}.
 */
export function namePart(s: string): string {
  if (GREEK_BY_NAME.has(s)) return `\\${s}`
  if (GREEK_LETTER.test(s)) {
    return s.split(GREEK_LETTER).filter(Boolean).map((piece) => {
      if (!GREEK_LETTER.test(piece)) return namePart(piece)
      const name = GREEK_BY_CHAR.get(piece)
      return name ? `\\${name}` : piece
    }).join(' ')
  }
  if (s.length === 1 || IS_DIGITS.test(s)) return s
  return `\\mathrm{${s}}`
}

/** A name of letters then digits, `a2`, `ω1` (1: the letters, 2: the digits), which reads a₂. */
export const TRAILING_DIGITS = regex(src`^([A-Za-z${GREEK_CHARS}]+?)(\d+)$`)

/**
 * How a name is shown in place of its symbol, if it is: its display name
 * (`a:"Acceleration"`, a series' `t:"Time"`), as LaTeX; undefined if it has none.
 */
export type ShownName = (name: string) => string | undefined

/** TeX with a subscript put on it, after any subscript it ends in: (v_{0}, 2) → v_{0,2}. */
export function withSubscriptTex(tex: string, subscript: string | number): string {
  // (One written without braces, as a display name may be, T^2_1, too: T^2_{1,2}, not a second subscript.)
  const ending = endingSubscript(tex)
  if (ending) return `${ending.base}_{${ending.subscript}${TEX_LIST}${subscript}}`
  const bare = ENDS_IN_BARE_SUBSCRIPT.exec(tex)
  return bare ? `${bare[1]}_{${bare[2]}${TEX_LIST}${subscript}}` : `${tex}_{${subscript}}`
}

/**
 * A namespace's member, by the namespace's LaTeX (`ns`) and each member picked
 * from it in turn (`[x_1]`, `[H, n]`): the namespace first in the subscript, x_{a,1}.
 * (Also a member of what a call makes, read off it, `@chem.substance({H2O}).M`:
 * its namespace typeset as the call says, FunctionMember.made.)
 */
export function memberTex(ns: string, path: readonly string[]): string {
  // A member a module typesets its own way (a named plot's fit: p.r2 → R²_p).
  const own = moduleMemberTex(path, ns)
  if (own !== undefined) return own
  // A member's member, H2SO4.H.n: the last part, with the others below it, innermost first (n with H, H₂SO₄).
  if (path.length > 1) {
    const last = path.at(-1)!
    const parts = path.slice(0, -1).reverse().map((p) => moduleNameSubscriptTex(p, true) ?? namePart(p))
    return `${symbolTex(last)}_{${[...parts, ns].join(TEX_LIST)}}`
  }
  const tex = symbolTex(path[0])
  const ending = endingSubscript(tex)
  return ending ? `${ending.base}_{${ns}${TEX_LIST}${ending.subscript}}` : `${tex}_{${ns}}`
}

/**
 * `v_0` → v_{0}, `F_net` → F_{\mathrm{net}}, `F_net_x` → F_{\mathrm{net},x}, `theta` → \theta, `a2` → a_{2}.
 * A name made from another (its uncertainty, a series' member, slice or
 * statistic, a value held for it) is made from the other as `shown` shows it,
 * if it does: `delta a` → δ Acceleration, `t[2]` → Time₂, `t.avg` → Time with a bar.
 */
export function symbolTex(name: string, shown?: ShownName): string {
  if (name === 'Infinity') return '\\infty'
  /** The name another is made from, as it's shown: its display name, if it has one. */
  const from = (of: string) => shown?.(of) ?? symbolTex(of, shown)
  // A name made for something written another way (the rows where a condition holds), as it said it's typeset.
  const said = describedName(name)
  if (said) return said.tex
  // A name made for something, by what it is (names.ts).
  const made = nameMade(name)
  switch (made?.kind) {
    // An uncertainty, `delta a` → δa.
    case NAME_KIND.uncertainty: return `\\${made.letter} ${from(made.of)}`
    // A constant at a precision, as the constant.
    case NAME_KIND.constant: return builtinConstant(made.of)?.tex ?? symbolTex(made.of)
    // A value a module holds for itself, shown as the name it stands for (@solve's answer, held__x → x).
    case NAME_KIND.held: return from(made.of)
    // A slice of a series, t[2:4] → t_{2:4}, after any subscript the series has (a.x[2:] → x_{a,2:}).
    case NAME_KIND.slice: return withSubscriptTex(from(made.of), typedSlice(made.spec))
    // A series' member, t[3] → t₃: its number after any subscript the series has (a.x[3] → x_{a,3}, v_0[2] → v_{0,2}).
    case NAME_KIND.row: return withSubscriptTex(from(made.of), made.n)
    case NAME_KIND.member: {
      // Statistics of a series: a.avg → ā, a.std → σ_a, a.sem → σ_ā, a.count → n_a, a.sum → Σa
      const stat = statisticOf(name)
      if (stat) {
        const named = shown?.(stat.of)
        return statisticTex(stat.suffix, named ?? symbolTex(stat.of, shown), named !== undefined)
      }
      // A namespace's member, a.x_1: the namespace goes first in the subscript, x_{a,1}.
      // (A namespace in a module's notation is drawn as it: a substance's, H2SO4.m, as m with H₂SO₄ below.)
      return memberTex(moduleNameSubscriptTex(made.namespace, true) ?? namePart(made.namespace), made.path)
    }
  }
  const trailingDigits = TRAILING_DIGITS.exec(name)
  if (trailingDigits) return `${namePart(trailingDigits[1])}_{${trailingDigits[2]}}`
  // A letter, a number, then letters, `v1x`: v with 1x as its subscript.
  const numberedLabel = NUMBERED_LABEL.exec(name)
  if (numberedLabel) return `${namePart(numberedLabel[1])}_{${subscriptPart(numberedLabel[2])}}`
  // More than one subscript (`F_net_x`, a component) reads F_{net,x}.
  const [base, ...rest] = name.split('_')
  const subs = rest.filter(Boolean)
  // (A module's notation first: a formula, `n_H2O`, drawn as chemistry.)
  const sub = (s: string) => moduleNameSubscriptTex(s) ?? subscriptPart(s)
  if (!subs.length) return namePart(base)
  // (A base ending in digits keeps them first in the subscript, as it alone reads: T2 is T₂, so T2_i is T_{2,i}.)
  const digits = TRAILING_DIGITS.exec(base)
  const [letters, first] = digits ? [digits[1], [digits[2]]] : [base, []]
  return `${namePart(letters)}_{${[...first, ...subs.map(sub)].join(TEX_LIST)}}`
}

/**
 * A series' statistic, made from the series as it's shown (`base`): ā, σ_a,
 * σ_ā, n_a, Σa. From a display name (`named`), the mean's bar goes over the
 * whole of it; from a name with a subscript, the subscript stays outside the
 * bar (t_down.avg → t̄_down, a.x.avg → x̄_a).
 */
export function statisticTex(suffix: SeriesSuffix, base: string, named: boolean): string {
  switch (SERIES_SUFFIXES[suffix]) {
    case AGGREGATE_KIND.std: return `\\sigma_{${base}}`
    case AGGREGATE_KIND.sem: return named ? `\\sigma_{\\overline{${base}}}` : `\\sigma_{\\bar{${base}}}`
    case AGGREGATE_KIND.count: return `n_{${base}}`
    case AGGREGATE_KIND.sum: return `\\Sigma ${base}`
    case AGGREGATE_KIND.mean: {
      if (named) return `\\overline{${base}}`
      const sub = SUBSCRIPT_TAIL.exec(base)
      return sub ? `\\bar{${sub[1]}}${sub[2]}` : `\\bar{${base}}`
    }
  }
}

/** One letter, then a number and letters, without an underscore: `v1x` (1: the letter, 2: the rest). */
export const NUMBERED_LABEL = regex(src`^([A-Za-z${GREEK_CHARS}])(\d+[A-Za-z]+)$`)

/**
 * A short subscript made of labels rather than a word: a number and a letter
 * (`1x`, `x1`), a letter and a component (`fx`, `tx`), a capital and initial or
 * final (`Ai`, `Bf`), or two capitals (`AB`). Words (`net`, `max`, `cm`, `eq`)
 * aren't, and nor are element symbols (`Na`, `Ca`, `Mg`), which stay upright.
 */
export const LABELS = regex(src`^(?:\d+[A-Za-z]|[A-Za-z]\d+|[A-Za-z][xyz]|[A-Z][if]|[A-Z]{2})$`)

/** A subscript as LaTeX: labels each as itself (`fx` → f x, letters italic), a word upright (`net`). */
export const subscriptPart = (s: string) => (LABELS.test(s) ? [...s].map(namePart).join('') : namePart(s))

/** `1.235e+8` → 1.235 \times 10^{8} */
export function numberTex(s: string): string {
  const m = SCIENTIFIC.exec(s)
  return m ? `${m[1]} \\times 10^{${Number(m[2])}}` : s
}

/** A unit's parts, as text read into them (unitPartsOf), each text read once; undefined if it isn't a unit. */
const PARTS_OF_TEXT = new Map<string, readonly UnitPart[]>()
function partsOfText(text: string): readonly UnitPart[] | undefined {
  let parts = PARTS_OF_TEXT.get(text)
  if (parts === undefined) {
    // (Not kept when it isn't a unit yet: a species' unit is made as the sheet names it.)
    parts = unitPartsOf(text)
    if (parts) PARTS_OF_TEXT.set(text, parts)
  }
  return parts
}

/** A unit's parts above its line and below it, each with its power as it's shown there (s^-2 below as s^2). */
export interface UnitSides {
  readonly above: readonly UnitPart[]
  readonly below: readonly UnitPart[]
}

/**
 * A unit's parts above and below its line, as it's written: those with a
 * power above 0 above, the others below with their power turned over (m/s^2);
 * with none above, all stay above, each with its own power (s^-1).
 */
export function unitSides(parts: readonly UnitPart[]): UnitSides {
  const above = parts.filter((p) => p.power > 0)
  const below = parts.filter((p) => p.power < 0)
  return above.length ? { above, below: below.map((p) => ({ ...p, power: -p.power })) } : { above: below, below: [] }
}

/** Whether a unit's part is a label unit (a species: mol EDTA's EDTA). */
const isLabel = (p: UnitPart) => isLabelUnit(p.prefix + p.name)

/**
 * One part of a unit as LaTeX: a label unit as its module draws it (`alone`:
 * in a unit of labels alone), a unit with a look of its own as it (°C), the
 * micro prefix as µ (um → µm), any other upright; with its power, if not 1.
 */
function unitPartTex(p: UnitPart, alone: boolean): string {
  const name = p.prefix + p.name
  const tex = labelUnitTex(name, alone) ?? UNIT_LOOKS[name]?.tex
    ?? (p.prefix === UNIT_PREFIX.micro ? `\\mu\\mathrm{${p.name}}` : `\\mathrm{${name}}`)
  return p.power === 1 ? tex : `${tex}^{${p.power}}`
}

/**
 * A unit's parts on one side of its line, as LaTeX: joined by a dot, but a label
 * unit (a species) goes after its unit with a space: mol EDTA, M NaOH.
 */
function unitSideTex(parts: readonly UnitPart[], alone: boolean): string {
  return parts.map((p, i) => `${i === 0 ? '' : isLabel(p) ? TEX_THIN_SPACE : TEX_UNIT_DOT}${unitPartTex(p, alone)}`).join('')
}

/** Whether a side of a unit has a label after a unit: g H2O, mol H2O. */
const hasLabelled = (parts: readonly UnitPart[]) => parts.slice(1).some(isLabel)

/** A unit, from its parts (unitParts, unitPartsOf): `kg m/s^2` → \mathrm{kg}\cdot\mathrm{m}/\mathrm{s}^{2}. */
export function unitPartsTex(parts: readonly UnitPart[]): string {
  // A unit of labels alone is a ratio of them (mol X / mol EDTA): its module shows it as one.
  const alone = parts.length > 0 && parts.every(isLabel)
  const { above, below } = unitSides(parts)
  if (!below.length) return unitSideTex(above, alone)
  // With a label above the line and below it (g H2O/mol H2O, grams of water per mole of it), it's stacked,
  // so it reads as said; any other unit keeps its slash.
  if (hasLabelled(above) && hasLabelled(below)) return `\\frac{${unitSideTex(above, alone)}}{${unitSideTex(below, alone)}}`
  // Brackets matter in a denominator of more than one unit (J/(mol·K)), but not one unit and its label (g/mol H2O).
  const bracketed = below.length > 1 && !(below.length === 2 && isLabel(below[1]) && below.every((p) => p.power === 1))
  const under = unitSideTex(below, alone)
  return `${unitSideTex(above, alone)}${OPERATOR.divide}${bracketed ? `${ROUND_BRACKETS.open}${under}${ROUND_BRACKETS.close}` : under}`
}

/**
 * A unit written as text, as typed (`m/s^2`, `J/g*celsius`: read left to
 * right, each `/` dividing by the one unit after it, so J·°C/g) or as the
 * library writes one (`(kg m) / s^2`), as LaTeX: read into its parts by the
 * library (unitPartsOf), then as unitPartsTex. Text that isn't a unit is upright as it is.
 */
export function unitTex(text: string): string {
  const parts = partsOfText(text.trim())
  return parts ? unitPartsTex(parts) : `\\mathrm{${text}}`
}

/** A unit written as text, its parts above and below its line, if it has both (`kg / m^3`, `g H2O / mol H2O`); undefined if not. */
export function splitUnit(text: string): UnitSides | undefined {
  const parts = partsOfText(text.trim())
  const sides = parts && unitSides(parts)
  return sides?.below.length ? sides : undefined
}

/** The words of a piecewise value's cases: `x, if x > 0`, `0, otherwise`. */
export const CASE_WORDS = { if: 'if ', otherwise: 'otherwise' } as const

/** One case of a piecewise value, as the library writes them: its value, then when it applies. */
export const caseTex = (value: string, when: string) => `{${value.trim()}}, &\\quad{${when}}`

/** The words before the unit a function's results are shown in, said after its equation. */
export const RESULT_UNIT_WORDS = 'in '

/** A function's result unit, after its equation: `ang(y, x) = tan⁻¹(y/x)   in °`. */
export const resultUnitTex = (unit: string) => `\\quad\\text{${RESULT_UNIT_WORDS}}{}${unit}`

/**
 * Put a unit after a number: a thin space before most units, none before a
 * superscript unit like °. If the number already ends in a superscript
 * (1 × 10^{3}), the ° goes on an empty group to avoid a double superscript.
 */
export function attachUnit(num: string, unit: string): string {
  if (!unit) return num
  if (!unit.startsWith(TEX_SUPERSCRIPT)) return `${num}${TEX_THIN_SPACE}${unit}`
  return ENDS_IN_SUPERSCRIPT.test(num) ? `${num}${TEX_GROUP.open}${TEX_GROUP.close}${unit}` : `${num}${unit}`
}

/** TeX that ends in a superscript's group, `10^{3}`. */
const ENDS_IN_SUPERSCRIPT = regex(src`${lit(TEX_SUPERSCRIPT)}${lit(TEX_GROUP.open)}[^${inClass(TEX_GROUP.open, TEX_GROUP.close)}]*${lit(TEX_GROUP.close)}\s*$`)

/** A unit as the library reads it: unit("kg"). */
export const isUnitCall = (n: Expr | undefined): n is CallExpr =>
  !!n && isCall(n) && n.fn.name === FN.unit && isConstant(n.args[0])

/** The unit inside unit("kg"). */
export const unitCallText = (n: CallExpr) => String((n.args[0] as ConstantExpr).value)

/** A number kept as typed: lit("2.00"). */
export const isLitCall = (n: Expr | undefined): n is CallExpr =>
  !!n && isCall(n) && n.fn.name === FN.literal && isConstant(n.args[0])
