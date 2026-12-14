/**
 * Units and values as words, for a message: as the maths library writes them
 * (`(kg m) / s^2`, `2 mol`), but from their parts, each unit as its module
 * names it (a species by its formula or name: `mol H2O`, not the library's
 * inside name for it).
 */
import { OPERATOR, ROUND_BRACKETS, SPACE } from '../../syntax.ts'
import { formattedParts, isQuantity, unitParts, unitPartsOf, type UnitPart, type ValueFormat } from '../../maths/library/index.ts'
import { labelUnitText, type Shown } from './module.ts'
import { unitSides } from './tex.ts'

/** Between a unit's parts above its line and below it, in words: `kg / m^3`. */
const DIVIDED = `${SPACE}${OPERATOR.divide}${SPACE}`

/** One unit, in words: its name (a label unit as it names itself where it's shown), with its power if not 1. */
function unitPartWords(p: UnitPart, shown: Shown): string {
  const name = p.prefix + p.name
  const word = labelUnitText(name, shown) ?? name
  return p.power === 1 ? word : `${word}${OPERATOR.pow}${p.power}`
}

/** A unit from its parts, in words: `kg m^2`, `(J celsius) / g`, `s^-1`, `mol H2O`. */
export function unitWords(parts: readonly UnitPart[], shown: Shown): string {
  const { above, below } = unitSides(parts)
  // (More than one unit on a side of a line is bracketed.)
  const side = (ps: readonly UnitPart[]) => {
    const words = ps.map((p) => unitPartWords(p, shown)).join(SPACE)
    return below.length && ps.length > 1 ? `${ROUND_BRACKETS.open}${words}${ROUND_BRACKETS.close}` : words
  }
  return below.length ? `${side(above)}${DIVIDED}${side(below)}` : side(above)
}

/** A unit written as text (typed, or as the library writes one), in words; as it is if it isn't a unit. */
export const unitTextWords = (text: string, shown: Shown) => {
  const parts = unitPartsOf(text)
  return parts ? unitWords(parts, shown) : text
}

/** A quantity's unit, in words. */
export const quantityUnitWords = (q: unknown, shown: Shown) => (isQuantity(q) ? unitWords(unitParts(q), shown) : '')

/** A value, in words, at a precision: `2 mol H2O`, `9.81 m / s^2`. */
export function valueWords(value: unknown, format: ValueFormat, shown: Shown): string {
  const { number, unit } = formattedParts(value, format)
  return unit ? `${number}${SPACE}${unitWords(unit, shown)}` : number
}
