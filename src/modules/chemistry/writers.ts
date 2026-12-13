/**
 * How chemistry's parts of an expression are written as the maths library reads them
 * (core/writer.ts): a species gives a value its species.
 *  - After a unit, it's part of the unit: `2.0 mol {EDTA}` → (2.0 * unit("mol molEDTA")),
 *    in a quantity (the lexer reads it into one), or after `to` (`to mol {EDTA}`).
 *  - After a value (a name, a number, a call, a bracket), it's given to it:
 *    `n_1 {H2O}` → of(n_1, "H2O"), `(18.02 g / 1 mol) {H2O}` → of((…), "H2O").
 *  - After nothing it can be given to, it's left for mathjs to explain.
 */
import {
  GREEK_CHARS, inClass, isConversionUnit, isToken, isTokenOf, MEMBER_DOT, regex, src, multiply, type Part, partBefore, quantity, type Quantity, type WriteAt, type Written,
  quantitySource, ROUND_BRACKETS, textOf, TOKEN_KIND, isUnitPart, unitCallSource, unitSource, unitText, openingIndex, buildExpr, type BuildAt, type Built,
} from '../../lib/plugin.ts'
import { CHEM_TOKEN } from './grammar.ts'
import { SPECIES_UNIT, speciesUnits } from './species.ts'
import { SPECIES_FUNCTION } from './syntax.ts'

/** A species' formula, from its token: `{H2O}` → H2O. */
const formulaOf = (part: Part) => textOf(part).slice(1, -1)

/** A unit with a species, as the maths library writes it: mol and EDTA → `mol molEDTA` (each species beside the unit it qualifies). */
function speciesUnitSource(unit: string, formula: string): string {
  const u = quantity(1, unit)
  return unitText(multiply(u, quantity(1, speciesUnits(u, formula))) as Quantity)
}

/** A token that runs on into the value before it, with no space between: a name's, a number's, a member's dot. */
const RUNS_ON = regex(src`^[\w${inClass(MEMBER_DOT)}${GREEK_CHARS}]+$`)

/** Whether a part is a value a species can be given to (or a bracket closing one): a node (an `@` name's too), a name or a number. */
const isValue = (part: Part) =>
  !isToken(part) || part.t === TOKEN_KIND.word || part.t === TOKEN_KIND.number
  || isTokenOf(part, TOKEN_KIND.delimiter, CLOSE)

const CLOSE = ROUND_BRACKETS.close

/** Where the value ending at `last` starts: back to its bracket, and over what runs on into it (`r.H2O`, `2(x)`); -1 if it isn't one. */
function valueStart(parts: readonly Part[], last: number): number {
  if (!isValue(parts[last])) return -1
  let start = last
  if (isTokenOf(parts[last], TOKEN_KIND.delimiter, CLOSE)) {
    start = openingIndex(parts, last, (p) => (isToken(p) ? p : undefined))
    if (start < 0) return -1
  }
  while (start > 0 && isToken(parts[start - 1]) && RUNS_ON.test(textOf(parts[start - 1]))) start--
  return start
}

/** A quantity of a species: `2.0 mol {EDTA}` → (2.0 * unit("mol molEDTA")); undefined for one without a species. */
export function writtenQuantity({ part, write }: WriteAt): Written | undefined {
  if (isToken(part) || !part.parts.some((p) => isTokenOf(p, CHEM_TOKEN.species))) return undefined
  const unit = part.parts.find(isUnitPart)!
  const species = part.parts.filter((p) => isTokenOf(p, CHEM_TOKEN.species))
  const source = species.reduce((u, s) => speciesUnitSource(u, formulaOf(s)), unitSource(textOf(unit)))
  return { text: quantitySource(write([part.parts[0]]), source) }
}

/** A species after `to`'s unit, or after a value; undefined after neither. */
export function writtenSpecies({ part, parts, index, written }: WriteAt): Written | undefined {
  const before = partBefore(parts, index)
  if (before < 0) return undefined
  if (isUnitPart(parts[before]) && isConversionUnit(parts, before)) {
    return { text: unitCallSource(speciesUnitSource(unitSource(textOf(parts[before])), formulaOf(part))), from: before }
  }
  const start = valueStart(parts, before)
  if (start < 0) return undefined
  return { text: `${SPECIES_FUNCTION.shown}(${written.slice(start, before + 1).join('')}, "${formulaOf(part)}")`, from: start }
}

/** A quantity of a species, built: `2.0 mol {EDTA}` → the value in mol molEDTA (as writtenQuantity); undefined for one without a species. */
export function builtQuantity({ part, build }: BuildAt): Built | undefined {
  if (isToken(part) || !part.parts.some((p) => isTokenOf(p, CHEM_TOKEN.species))) return undefined
  const unit = part.parts.find(isUnitPart)!
  const species = part.parts.filter((p) => isTokenOf(p, CHEM_TOKEN.species))
  const source = species.reduce((u, s) => speciesUnitSource(u, formulaOf(s)), unitSource(textOf(unit)))
  return { expr: buildExpr.quantity(build(part.parts, 0, 0), SPECIES_UNIT.set(buildExpr.unit(source), true)) }
}

/**
 * A species after `to`'s unit, part of it; or after a value, built as given to
 * it (as writtenSpecies): what's built of the parts before it, one term.
 * Undefined after neither.
 */
export function builtSpecies({ part, parts, index, built }: BuildAt): Built | undefined {
  const before = partBefore(parts, index)
  if (before < 0) return undefined
  if (isUnitPart(parts[before]) && isConversionUnit(parts, before)) {
    return { expr: buildExpr.unit(speciesUnitSource(unitSource(textOf(parts[before])), formulaOf(part))), from: before }
  }
  const start = valueStart(parts, before)
  const value = start < 0 ? [] : built.slice(start, before + 1).filter((e) => e !== undefined)
  if (value.length !== 1) return undefined
  return { expr: buildExpr.call(SPECIES_FUNCTION.shown, [value[0]!, buildExpr.text(formulaOf(part))]), from: start }
}
