/**
 * A name's parts, read once (`TOKENS.md`, principle 6: one reader per small
 * language): its base and its subscripts, and a word of it in pieces, a Greek
 * letter (spelled out, `theta`, or typed, θ) a piece of its own. Whatever
 * shows a name (its LaTeX, a plot's SVG) asks this, and never reads a name's
 * text itself.
 *
 *   v_0      v, subscript 0 (written)      a2     a, subscript 2 (digits)
 *   F_net_x  F, net and x (written)        v1x    v, subscript 1x (labels)
 *   T2_i     T, 2 (digits) then i (written)
 */
import { regex, src } from './patterns.ts'
import { GREEK_CHARS, SUBSCRIPT } from './lexical.ts'
import { GREEK_BY_CHAR, GREEK_BY_NAME } from './greek.ts'

/** How a subscript was written, which says how it's shown. */
export const NAME_SUBSCRIPT = {
  /** Digits run on after the letters, `a2`: shown as they are. */
  digits: 'digits',
  /** A number then letters run on after one letter, `v1x`: labels, each as itself. */
  labels: 'labels',
  /** After a `_`, `v_0`, `F_net`: a module may show it its own way (a formula, `n_H2O`). */
  written: 'written',
} as const
export type NameSubscriptKind = (typeof NAME_SUBSCRIPT)[keyof typeof NAME_SUBSCRIPT]

/** One subscript of a name, and how it was written. */
export interface NameSubscript {
  readonly text: string
  readonly kind: NameSubscriptKind
}

/** A name's parts: its base (`F` of `F_net`), and its subscripts, in order. */
export interface NameParts {
  readonly base: string
  readonly subscripts: readonly NameSubscript[]
}

/** A name of letters then digits, `a2`, `ω1` (1: the letters, 2: the digits). */
const TRAILING_DIGITS = regex(src`^([A-Za-z${GREEK_CHARS}]+?)(\d+)$`)

/** One letter, then a number and letters, without an underscore: `v1x` (1: the letter, 2: the rest). */
const NUMBERED_LABEL = regex(src`^([A-Za-z${GREEK_CHARS}])(\d+[A-Za-z]+)$`)

/** Each name read so far, and its parts: each read once. */
const READ = new Map<string, NameParts>()

/** A name's base and subscripts (see the top of this file). */
export function readName(name: string): NameParts {
  let parts = READ.get(name)
  if (!parts) {
    parts = partsOf(name)
    READ.set(name, parts)
  }
  return parts
}

function partsOf(name: string): NameParts {
  const digits = TRAILING_DIGITS.exec(name)
  if (digits) return { base: digits[1], subscripts: [{ text: digits[2], kind: NAME_SUBSCRIPT.digits }] }
  const labelled = NUMBERED_LABEL.exec(name)
  if (labelled) return { base: labelled[1], subscripts: [{ text: labelled[2], kind: NAME_SUBSCRIPT.labels }] }
  // (An empty subscript, `F__x`'s, isn't one.)
  const [base, ...rest] = name.split(SUBSCRIPT)
  const written = rest.filter(Boolean).map((text) => ({ text, kind: NAME_SUBSCRIPT.written }))
  if (!written.length) return { base, subscripts: [] }
  // A base ending in digits keeps them first in the subscript, as it alone reads: T2 is T₂, so T2_i is T_{2,i}.
  const baseDigits = TRAILING_DIGITS.exec(base)
  return baseDigits
    ? { base: baseDigits[1], subscripts: [{ text: baseDigits[2], kind: NAME_SUBSCRIPT.digits }, ...written] }
    : { base, subscripts: written }
}

/** One piece of a word of a name: a Greek letter (its LaTeX name, `Delta`), or other text. */
export interface NamePiece {
  readonly text: string
  readonly greek?: string
}

/** A Greek letter typed in a word, as a piece of its own (to split `ΔE` into Δ and E). */
const GREEK_LETTER = regex(src`([${GREEK_CHARS}])`)

/**
 * A word of a name (its base, or a subscript) in pieces: a Greek letter spelled
 * out (`theta`) is one piece, and each typed Greek letter is one, the text
 * around it others (`Δforce` → Δ, force; `Δtheta` → Δ, theta, each Greek).
 */
export function namePieces(word: string): NamePiece[] {
  const spelled = GREEK_BY_NAME.has(word) ? word : undefined
  if (spelled || !GREEK_LETTER.test(word)) return [{ text: word, greek: spelled }]
  return word.split(GREEK_LETTER).filter(Boolean).map((piece) => {
    const typed = GREEK_BY_CHAR.get(piece)
    return typed ? { text: piece, greek: typed } : { text: piece, greek: GREEK_BY_NAME.has(piece) ? piece : undefined }
  })
}
