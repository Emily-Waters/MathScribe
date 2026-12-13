/** Unit literals (`9.81 m/s^2` as a number times a unit) and numbers kept as typed. */
import { KEYWORD, MEMBER_DOT, NAME, NAME_CHAR, OPERATOR, ROUND_BRACKETS, SOME_SPACES, SPACES, inClass, lit, regex, src } from '../../syntax.ts'
import {
  LIBRARY_IN, convert, formatValue, inSI, isValuelessUnit, quantity, sameDimension, unitNames as libraryUnitNames, unitParts, unitText,
} from '../../maths/library/index.ts'
import { DERIVED_UNITS } from './normalise.ts'
import { MESSAGE_DIGITS } from './numbers.ts'

const { open: OPEN, close: CLOSE } = ROUND_BRACKETS

/** mathjs's built-in constants. Series sums never take these names. */
export const BUILTIN_CONSTANT_NAMES = new Set([
  'pi', 'PI', 'e', 'E', 'tau', 'phi', 'i', 'Infinity', 'NaN',
  'LN2', 'LN10', 'LOG2E', 'LOG10E', 'SQRT1_2', 'SQRT2', 'true', 'false', 'null',
])

// ---------------------------------------------------------------------------
// Unit literals
//
// mathjs resolves a symbol from the scope before treating it as a unit, so after
// `m = 2 kg`, the text `9.81 m/s^2` would multiply by the mass. To keep plain
// text natural, a unit written directly after a number is always a unit:
// `9.81 m/s^2` is written `(9.81 * unit("m/s^2"))` for mathjs (writer.ts).
// A compound unit has no spaces (`kg*m/s^2`); a space ends it, so `5 kg * m`
// multiplies by a variable m.
// ---------------------------------------------------------------------------

/** Single-letter units that are far more often meant as variables. */
export const UNIT_DENYLIST = new Set(['b', 'B'])

/**
 * The micro prefix as typed: the micro sign µ, or the Greek μ often typed for
 * it, before a unit's name. mathjs writes micro as u, so `3.0 µm` is 3.0 um.
 */
export const MICRO_SIGN = regex(src`^[µμ](?=[A-Za-z])`)
/** A unit's name with a typed micro sign written as mathjs's u: `µm` → um. */
export const withMicroPrefix = (id: string) => id.replace(MICRO_SIGN, 'u')

/** Whether a word is a unit (used after a number, or after `to`). µ counts as the micro prefix. */
export function isUnitName(id: string): boolean {
  id = withMicroPrefix(id)
  if (UNIT_DENYLIST.has(id)) return false
  try {
    return isValuelessUnit(id)
  } catch {
    return false
  }
}

/** Prefixed units people type often (mathjs lists units without their prefixes). */
export const COMMON_PREFIXED = [
  'km', 'cm', 'mm', 'um', 'nm', 'pm', 'kg', 'mg', 'ug', 'mL', 'kJ', 'MJ', 'kPa', 'MPa', 'kN',
  'kHz', 'MHz', 'GHz', 'mA', 'kV', 'mV', 'kW', 'MW', 'ms', 'us', 'ns', 'kmol', 'mmol', 'keV', 'MeV',
]

/** Unit names for completions: the library's units plus common prefixed ones. */
export function unitNames(): string[] {
  const units = libraryUnitNames()
  const known = new Set(units)
  // Leave out plural spellings (angstroms, hours) when the singular is there too.
  const singular = units.filter((u) => !(u.length > 3 && u.endsWith('s') && known.has(u.slice(0, -1))))
  return [...new Set([...singular, ...COMMON_PREFIXED])].filter(isUnitName)
}

/** What a unit is, in SI: "1 angstrom = 1e-10 m", or null if it's not a unit (or is SI already). */
export function describeUnit(name: string): string | null {
  if (!isUnitName(name)) return null
  try {
    const u = quantity(1, name)
    // Temperature scales have an offset: "1 degC = 274.15 K" would mislead.
    if (unitParts(u).some((p) => p.offset)) return null
    const si = inSI(u)
    // In a derived unit where one fits (1 eV = 1.6e-19 J), else in base units (1 N = 1 kg m/s^2).
    const derived = DERIVED_UNITS.find((d) => sameDimension(si, d) && unitText(d) !== name)
    const text = formatValue(derived ? convert(si, unitText(derived)) : si, { precision: MESSAGE_DIGITS })
    return text === `1 ${name}` ? null : `1 ${name} = ${text}`
  } catch {
    return null
  }
}

/** Pieces of a unit expression, read one after another: a power (`^2`, `^(-1)`), the first unit, then `/unit` or `*unit`. */
export const POWER = regex(src`\^(${lit(OPEN)}-?\d+(?:\.\d+)?${lit(CLOSE)}|-?\d+(?:\.\d+)?)`, 'y')
/** (A unit ends where a name or a call would go on: `2 mλ` has no unit.) */
const NOT_GOING_ON = src`(?!${NAME_CHAR}|${lit(OPEN)})`
/** A unit's name, which may start with a typed micro sign (µm). */
export const UNIT_WORD = src`(?:[µμ](?=[A-Za-z]))?[A-Za-z]+`
export const FIRST_UNIT = regex(src`${SPACES}(${UNIT_WORD})${NOT_GOING_ON}`, 'y')
/** What joins one unit of a compound one to the next: `*`, `/` or `·`. */
const UNIT_JOINER = src`[*/·]`
export const NEXT_UNIT = regex(src`(${UNIT_JOINER})(${UNIT_WORD})${NOT_GOING_ON}`, 'y')
/** A joiner and an opening bracket: where a group of units may start, `/(`. */
const GROUP_OPENS = regex(src`(${UNIT_JOINER})${lit(OPEN)}`, 'y')
/**
 * The next unit of a conversion's, after spaces: a product, as mathjs reads one
 * (`to N m` is newton metres). Only after `to`: after a number, a space ends the
 * unit, as in `1/2 m v^2` (tree/lexer.ts unitAt).
 */
export const SPACED_UNIT = regex(src`${SOME_SPACES}(${UNIT_WORD})${NOT_GOING_ON}`, 'y')

/** The next unit of a compound one: what joins it to the one before (`*`, `/`, `·`, or spaces), its name, and where it ends. */
export interface NextUnit {
  readonly joiner: string
  readonly name: string
  readonly end: number
}

/**
 * The next unit of a compound one at `at`, joined by `*`, `/` or `·`, or, if
 * `spaced` (a conversion's), by spaces; undefined if what's there isn't one.
 */
export function nextUnit(text: string, at: number, spaced: boolean): NextUnit | undefined {
  NEXT_UNIT.lastIndex = at
  const joined = NEXT_UNIT.exec(text)
  if (joined) return isUnitName(joined[2]) ? { joiner: joined[1], name: joined[2], end: NEXT_UNIT.lastIndex } : undefined
  if (!spaced) return undefined
  SPACED_UNIT.lastIndex = at
  const next = SPACED_UNIT.exec(text)
  if (!next || !isUnitName(next[1])) return undefined
  return { joiner: next[0].slice(0, -next[1].length), name: next[1], end: SPACED_UNIT.lastIndex }
}

/** A bracketed group after a joiner, `/(g*celsius)`: the joiner, what's inside the brackets, and where the group ends. */
export interface UnitGroup {
  readonly joiner: string
  readonly inner: string
  readonly end: number
}

/**
 * The bracketed group after a joiner at `at` (`/(g*celsius)` in `J/(g*celsius)`),
 * whatever is inside it; undefined if there's none, or it isn't closed. Whether
 * what's inside is a unit is for the reader to say (tree/lexer.ts unitAt, readUnit).
 */
export function unitGroupAt(text: string, at: number): UnitGroup | undefined {
  GROUP_OPENS.lastIndex = at
  const opens = GROUP_OPENS.exec(text)
  if (!opens) return undefined
  const start = GROUP_OPENS.lastIndex
  let depth = 1
  for (let i = start; i < text.length; i++) {
    if (text[i] === OPEN) depth++
    else if (text[i] === CLOSE && --depth === 0) return { joiner: opens[1], inner: text.slice(start, i), end: i + 1 }
  }
  return undefined
}

/** How the next unit or group counts, for what was typed before it: `/` divides by it (its power turned over), anything else multiplies. */
const joinedPower = (joiner: string) => (joiner === OPERATOR.divide ? -1 : 1)

/** A power's brackets, left out of its number: `^(-1)` → -1. */
const POWER_BRACKETS = regex(src`[${inClass(OPEN, CLOSE)}]`, 'g')

/** One unit of a compound one, as it's read: its name (with its prefix, as the library spells it: um) and its power, negative below the line. */
export interface ReadUnitPart {
  readonly name: string
  readonly power: number
}

/**
 * Read a unit expression like `m/s^2` or `kg*m^2` starting at `pos`, from a unit
 * token's text, into its units, read left to right as the library reads them:
 * a `/` divides by the one unit (or group) after it, so `m/s^2` is m and s⁻².
 * A conversion's may be joined by spaces too (`N m`); a group in brackets is
 * read the same way, its power on each unit in it (`J/(mol K)`: J, mol⁻¹, K⁻¹).
 */
export function readUnit(src: string, pos: number): { parts: ReadUnitPart[]; end: number } | null {
  FIRST_UNIT.lastIndex = pos
  const first = FIRST_UNIT.exec(src)
  if (!first || !isUnitName(first[1])) return null
  let end = FIRST_UNIT.lastIndex

  /** The power after a unit or group, if it has one (1 if not). */
  const readPower = () => {
    POWER.lastIndex = end
    const p = POWER.exec(src)
    if (!p) return 1
    end = POWER.lastIndex
    return Number(p[1].replace(POWER_BRACKETS, ''))
  }
  const parts: ReadUnitPart[] = [{ name: withMicroPrefix(first[1]), power: readPower() }]

  for (;;) {
    const group = unitGroupAt(src, end)
    if (group) {
      const inner = readUnit(group.inner, 0)
      if (!inner || inner.end !== group.inner.trimEnd().length) break
      end = group.end
      const power = joinedPower(group.joiner) * readPower()
      parts.push(...inner.parts.map((p) => ({ name: p.name, power: p.power * power })))
      continue
    }
    const next = nextUnit(src, end, true)
    if (!next) break
    end = next.end
    parts.push({ name: withMicroPrefix(next.name), power: joinedPower(next.joiner) * readPower() })
  }
  return { parts, end }
}

/** Every name in a line that isn't a call: not part of a longer name, or after `.` or `\`. */
export const NAME_IN_LINE = regex(src`(?<!${NAME_CHAR}|[\\${inClass(MEMBER_DOT)}])(${NAME})${NOT_GOING_ON}`, 'g')
/** After a unit, another term (a name or a bracket), not `to` or `in`: `1/2 m v^2`. */
export const MORE_TERMS = regex(src`^[ \t]+(?!(?:${KEYWORD.to}|${LIBRARY_IN})(?!${NAME_CHAR}))(?:${NAME_CHAR}|${lit(OPEN)})`)
