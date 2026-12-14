import {
  DECIMAL_POINT, EXPONENT_AT, EXPONENT_MARK, NOTATION, TRAILING_FRACTION_ZEROS, TRAILING_POINT, ZERO, ZERO_POWER, ZEROS_BEFORE_POWER,
  endsInUncountedZeros, hasPointOrPower, readNumber, significandDigits, trailingZerosOf, type Notation,
} from '../syntax.ts'

/**
 * Significant-figure helpers, following the usual textbook rules:
 *   - leading zeros never count; zeros between digits always count
 *   - trailing zeros count only when there is a decimal point (`2.50`, `300.`)
 *   - scientific notation counts the mantissa (`3.00e2` → 3)
 */

/** Sig figs of an exact number (a counting number or formula coefficient). */
export const EXACT = Infinity

/** The most significant digits a number (a 64-bit float) holds. */
export const MAX_DIGITS = 15

/** The most decimal places toFixed can write. */
const MAX_DECIMALS = 100

/** From here up, toFixed writes scientific notation itself, so plain digits can't be had. */
const MAX_PLAIN = 1e21

/** Its power of ten, for comparing with a value's magnitude. */
const MAX_PLAIN_EXPONENT = 20

/**
 * A value with an uncertainty shares a power of ten when its own is at least
 * this, or at most the negative one (as a value without one switches to
 * scientific notation outside 10⁻³ … 10⁶; see FIXED_FORMAT in engine.ts).
 */
const SHARED_EXPONENT_FROM = { above: 5, below: -4 }

/**
 * A whole number whose trailing zeros don't count is written plainly below this
 * (30 to 1 sig fig is "30", as typed), and in scientific notation from here up,
 * as other values are (FIXED_FORMAT's 10⁶ in engine/core/numbers.ts).
 */
const PLAIN_WHOLE_BELOW = 1e6

/**
 * Count the significant figures in a number as typed, e.g. "0.0250" → 3 (its
 * parts read by readNumber). Text that isn't a number has none to count: EXACT.
 */
export function countSigFigs(literal: string): number {
  const n = readNumber(literal)
  if (!n) return EXACT
  const digits = significandDigits(n)
  // All zeros: "0" → 1, "0.00" → 2
  if (!digits) return Math.max(1, n.fraction?.length ?? 0)
  return n.fraction !== undefined ? digits.length : digits.length - trailingZerosOf(digits).length
}

/**
 * The decimal place of a number's last significant digit, as typed (as
 * lastPlace counts it: -1 for tenths): "75.0" → -1, "300" → 2, "1.5e2" → 1;
 * and, unlike lastPlace, a zero's: "0" → 0, "0.00" → -2. Text that isn't a
 * number has no last place (-Infinity).
 */
export function decimalPlaceOf(literal: string): number {
  const n = readNumber(literal)
  if (!n) return -Infinity
  // (A whole number's trailing zeros don't count, so its last place is above them: "300" → 2.)
  const digits = significandDigits(n)
  const uncounted = n.fraction === undefined && digits ? trailingZerosOf(digits).length : 0
  return (n.power ?? 0) - (n.fraction?.length ?? 0) + uncounted
}

/** True for whole numbers like "300" whose trailing zeros are ambiguous. */
export function hasAmbiguousZeros(literal: string): boolean {
  const n = readNumber(literal)
  return !!n && endsInUncountedZeros(n)
}

/**
 * Decimal place of the last significant digit: 0 for units, -2 for hundredths,
 * 2 for hundreds. Exact values have no last place (-Infinity).
 */
export function lastPlace(x: number, sf: number): number {
  if (!Number.isFinite(sf) || !Number.isFinite(x) || x === 0) return -Infinity
  return Math.floor(Math.log10(Math.abs(x))) - sf + 1
}

/**
 * Sig figs a value has when its last significant digit is at `place`.
 * Zero or less means the value is smaller than its own uncertainty, as when
 * subtracting nearly equal measurements (12.52 − 12.5).
 */
export function sigFigsFromPlace(x: number, place: number): number {
  if (place === -Infinity) return EXACT
  if (!Number.isFinite(x) || x === 0) return 0
  return Math.floor(Math.log10(Math.abs(x))) - place + 1
}

/** Significant figures a double holds reliably: past them is binary noise (0.001695 is 0.00169499999…). */
const RELIABLE_DIGITS = 15

/**
 * `x` rounded to `digits` sig figs as its decimal digits say, half away from
 * zero: 0.001695 → 0.00170. (Rounding the double itself would see
 * 0.0016949999… and give 0.00169.)
 */
export function roundSig(x: number, digits: number): number {
  if (x === 0 || !Number.isFinite(x) || digits >= RELIABLE_DIGITS) return x
  const [mantissa, exponent] = Math.abs(x).toExponential(RELIABLE_DIGITS - 1).split(EXPONENT_MARK)
  const all = mantissa.replace(DECIMAL_POINT, '')
  let kept = BigInt(all.slice(0, digits))
  if (Number(all[digits]) >= 5) kept += 1n
  return Math.sign(x) * Number(`${kept}${EXPONENT_MARK}${Number(exponent) - digits + 1}`)
}

/**
 * Format to exactly `sf` significant figures, keeping trailing zeros ("2.0").
 * When plain digits would misstate the precision, a trailing decimal point marks
 * zeros that count (19.62 at 2 s.f. → "20.", 90 → "90."), and where that can't
 * (1496 at 3 s.f.), scientific notation does: "1.50e+3". Zeros that don't count
 * stay plain, as typed (30 at 1 s.f. → "30", 19620 at 3 → "19600"), below PLAIN_WHOLE_BELOW.
 */
export function formatSigFigs(value: number, sf: number, notation?: Notation): string {
  const digits = Math.min(Math.max(Math.round(sf), 1), MAX_DIGITS)
  // A zero's "sig figs" are its decimal places (see countSigFigs): 0.00 → 2 → "0.00".
  if (value === 0) return digits === 1 ? ZERO : (0).toFixed(digits)
  if (!Number.isFinite(value)) return String(value)
  const x = roundSig(value, digits)
  // (× 10⁰ goes without saying.)
  if (notation === NOTATION.sci) return x.toExponential(digits - 1).replace(ZERO_POWER, '')
  if (notation === NOTATION.dec) return decimal(x, digits)
  const plain = x.toPrecision(digits)
  // (toPrecision writes a whole number in scientific notation when it has more digits than sig figs, 30 to 1 → "3e+1".
  // Where none of its trailing zeros count, plain digits say the same, as a sheet reads them: 30 is 1 sig fig.)
  if (EXPONENT_AT.test(plain) && Math.abs(x) >= 1 && Math.abs(x) < PLAIN_WHOLE_BELOW) {
    const whole = x.toFixed(0)
    if (countSigFigs(whole) === digits) return whole
  }
  if (!EXPONENT_AT.test(plain) && x !== 0 && countSigFigs(plain) !== digits) {
    // Trailing zeros that count, as typed: 90 to 2 sig figs is "90.", the same
    // notation as input (`300.` is 3 sig figs). Where a decimal point can't say it
    // (1500 to 3 sig figs), scientific notation does: 1.50e+3.
    if (!plain.includes(DECIMAL_POINT) && countSigFigs(`${plain}${DECIMAL_POINT}`) === digits) return `${plain}${DECIMAL_POINT}`
    return x.toExponential(digits - 1)
  }
  return plain
}

/**
 * How a variable's numbers are written (`x:sci =`, `x:dec =`): always in
 * scientific notation, or always as plain decimal digits. Unset, MathScribe
 * picks: plain digits, with scientific notation for very large or small values
 * and where plain digits can't show the precision.
 */
export type { Notation }

/**
 * `x` to `digits` sig figs as plain decimal digits, however large or small:
 * 0.0000123, 19600 (where trailing zeros can't be marked as counting), 90.
 * Beyond what plain digits can reasonably show (over 1e21, or more than 100
 * decimal places), scientific notation.
 */
function decimal(x: number, digits: number): string {
  const rounded = Number(x.toPrecision(digits))
  const place = Math.floor(Math.log10(Math.abs(rounded))) - digits + 1
  if (Math.abs(rounded) >= MAX_PLAIN || -place > MAX_DECIMALS) return x.toExponential(digits - 1)
  const s = rounded.toFixed(Math.max(0, -place))
  if (!s.includes(DECIMAL_POINT) && countSigFigs(s) !== digits && countSigFigs(`${s}${DECIMAL_POINT}`) === digits) return `${s}${DECIMAL_POINT}`
  return s
}

/**
 * A number shown at full precision (an exact value), up to `digits` digits, in
 * the given notation; trailing zeros dropped, since they don't mean anything here.
 */
export function formatExact(x: number, digits: number, notation: Notation): string {
  if (x === 0 || !Number.isFinite(x)) return String(x)
  if (notation === NOTATION.sci) {
    return x.toExponential(Math.max(digits - 1, 0)).replace(ZEROS_BEFORE_POWER, EXPONENT_MARK).replace(ZERO_POWER, '')
  }
  const s = decimal(x, digits)
  if (s.includes(EXPONENT_MARK)) return s.replace(ZEROS_BEFORE_POWER, EXPONENT_MARK)
  return s.includes(DECIMAL_POINT) ? s.replace(TRAILING_FRACTION_ZEROS, '') : s.replace(TRAILING_POINT, '')
}

// ---------------------------------------------------------------------------
// Values with an uncertainty
//
// Lab convention: quote the uncertainty to 1 significant figure, or 2 when it
// starts with a 1 (0.14, not 0.1), and round the value to the same decimal place.
// ---------------------------------------------------------------------------

/** Significant figures used to quote an uncertainty: 1, or 2 if it starts with a 1. */
export function uncertaintySigFigs(dx: number): number {
  if (!(dx > 0) || !Number.isFinite(dx)) return 1
  return dx.toExponential().startsWith('1') ? 2 : 1
}

/**
 * Format `x ± dx` by the convention above, or with the uncertainty to `uncSf`
 * significant figures if given. Very large or small values share a power of
 * ten: (1.96 ± 0.03) × 10^4. `sf` is the number of digits shown for x.
 */
export function formatWithUncertainty(
  x: number,
  dx: number,
  uncSf: number = uncertaintySigFigs(dx),
  notation?: Notation,
): { num: string; unc: string; exp?: number; sf: number } {
  // Decimal place of the uncertainty's last digit, after rounding: 0.96 → 1 (place 0).
  const place = Math.floor(Math.log10(Number(dx.toPrecision(uncSf)))) - (uncSf - 1)
  const round = (v: number) => (place < 0
    ? Math.round(v * 10 ** -place) / 10 ** -place
    : Math.round(v / 10 ** place) * 10 ** place)
  const xr = round(x)
  const dr = round(dx)
  const mag = Math.floor(Math.log10(Math.abs(xr) || dr))
  const sf = Math.max(1, mag - place + 1)
  // A shared power of ten: for very large or small values, or always (except
  // 10⁰) in scientific notation; never in decimal notation.
  const shareExp = notation === NOTATION.sci ? mag !== 0
    : notation === NOTATION.dec ? -place > MAX_DECIMALS || mag > MAX_PLAIN_EXPONENT
      : mag >= SHARED_EXPONENT_FROM.above || mag <= SHARED_EXPONENT_FROM.below
  if (shareExp) {
    const decimals = Math.max(0, mag - place)
    return { num: (xr / 10 ** mag).toFixed(decimals), unc: (dr / 10 ** mag).toFixed(decimals), exp: mag, sf }
  }
  const decimals = Math.max(0, -place)
  return { num: xr.toFixed(decimals), unc: dr.toFixed(decimals), sf }
}

/**
 * Whether a number as typed is a measurement. Integers without a unit are
 * exact (counts, and coefficients like the 2 in `2 * a`); a decimal point or
 * exponent marks a measured value. Numbers with a unit are always measured.
 */
export function isMeasuredLiteral(literal: string): boolean {
  const n = readNumber(literal)
  return !!n && hasPointOrPower(n)
}
