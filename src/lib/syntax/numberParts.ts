/**
 * A number's parts, read once (`TOKENS.md`, principle 6: one reader per small
 * language): its sign, its whole part's digits, its fraction's (if it has a
 * decimal point), and its power of ten. Whatever counts a number's figures or
 * its decimal places asks this, and never reads a number's text itself.
 *
 *   2.50     whole 2, fraction 50          300.    whole 300, fraction '' (a point)
 *   -3e8     minus, whole 3, power 8       .5      whole '', fraction 5
 *   1.96e+4  as JavaScript writes one: whole 1, fraction 96, power 4
 */
import { inClass, lit, named, optional, regex, src } from './patterns.ts'
import { DECIMAL_POINT, EXPONENT_MARK, SIGN, ZERO } from './numbers.ts'

/** A number's parts (see the top of this file). */
export interface NumberParts {
  /** Written with a minus sign. */
  readonly negative: boolean
  /** The digits before its decimal point, as typed: `0` of `0.025`, '' of `.5`. */
  readonly whole: string
  /** The digits after its decimal point, as typed; undefined without a point. */
  readonly fraction?: string
  /** Its power of ten, as written after its mark; undefined without one. */
  readonly power?: number
}

/** A number, its parts named: any sign, whole digits, a point and fraction, a power. */
const NUMBER_PARTS = regex(src`^\s*${named('sign', src`[${inClass(SIGN.plus, SIGN.minus)}]`)}?${named('whole', src`\d*`)}${optional(src`${lit(DECIMAL_POINT)}${named('fraction', src`\d*`)}`)}${optional(src`[${EXPONENT_MARK}${EXPONENT_MARK.toUpperCase()}]${named('power', src`[${inClass(SIGN.plus, SIGN.minus)}]?\d+`)}`)}\s*$`)

/** A run of zeros at the start of some digits, and at their end. */
const LEADING = regex(src`^${ZERO}+`)
const TRAILING = regex(src`${ZERO}+$`)

/** Each number read so far, and its parts (undefined: not a number). */
const READ = new Map<string, NumberParts | undefined>()

/** A number's parts, or undefined for text that isn't a number. */
export function readNumber(text: string): NumberParts | undefined {
  if (READ.has(text)) return READ.get(text)
  const groups = NUMBER_PARTS.exec(text)?.groups
  const parts = groups && (groups.whole || groups.fraction)
    ? {
        negative: groups.sign === SIGN.minus,
        whole: groups.whole,
        fraction: groups.fraction,
        power: groups.power === undefined ? undefined : Number(groups.power),
      }
    : undefined
  READ.set(text, parts)
  return parts
}

/** Whether a number is written with a decimal point or a power of ten: a measurement, `2.0`, `3e8`. */
export const hasPointOrPower = (n: NumberParts) => n.fraction !== undefined || n.power !== undefined

/** A number's digits, whole and fraction, without its leading zeros: `0.0250` → `250`. */
export const significandDigits = (n: NumberParts) => (n.whole + (n.fraction ?? '')).replace(LEADING, '')

/** A whole number's trailing zeros, which may or may not count: the `00` of `300`. */
export const trailingZerosOf = (digits: string) => TRAILING.exec(digits)?.[0] ?? ''

/** A whole number ending in zeros, which may or may not count: `300`, `-1500` (not `0`, `300.`, `3e2`). */
export const endsInUncountedZeros = (n: NumberParts) => !hasPointOrPower(n) && trailingZerosOf(significandDigits(n)) !== ''
