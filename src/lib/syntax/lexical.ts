/**
 * What names, numbers and the sheet's own words look like: the pieces every
 * other pattern is built from, so a change to what a name looks like is made
 * once, here.
 */
import { lit, named, regex, src, words, type WordOf } from './patterns.ts'
import { ASSIGN, ROUND_BRACKETS, SQUARE_BRACKETS } from './punctuation.ts'

/** The end of a line, as text is split into lines for editing: `\n`, or `\r\n`. (The tree's own reading takes a lone `\r` too: tree/lines.ts.) */
export const NEWLINE = regex(src`\r?\n`)

/** Spaces and tabs, as a line is indented or its tokens spaced: any number of them, or none. */
export const SPACES = src`[ \t]*`

/** Spaces and tabs between two things: at least one. */
export const SOME_SPACES = src`[ \t]+`

/** The spaces and tabs at the start of some text (none, too). */
export const LEADING_SPACES = regex(src`^${SPACES}`)

/** Greek letters (the Greek and Coptic block, U+0370 to U+03FF), which names can contain: `ΔE`, `ω_0`. */
export const GREEK_CHARS = `${String.fromCodePoint(0x370)}-${String.fromCodePoint(0x3ff)}`

/** A character that can continue a name: a letter, digit, underscore or Greek letter. */
export const NAME_CHAR = src`[\w${GREEK_CHARS}]`

/** Whether a character (or anything in some text) can continue a name. */
export const NAME_CHAR_RE = regex(NAME_CHAR)

/** A name: a letter (Latin or Greek), then letters, digits or underscores (`m`, `v_0`, `E_k`, `ΔE`). */
export const NAME = src`[A-Za-z${GREEK_CHARS}]${NAME_CHAR}*`

/** Exactly a name. */
export const IS_NAME = regex(src`^${NAME}$`)

// (Numbers are numbers.ts's.)

/**
 * Words with a meaning of their own in a line: a conversion, `2.0 m to cm`; an
 * uncertainty, `2.0 kg pm 0.1 kg`; what a function's block gives back, `return z`.
 */
export const KEYWORD = words({ to: 'to', pm: 'pm', return: 'return' })
export type Keyword = WordOf<typeof KEYWORD>

/**
 * How an uncertainty is shown, never how it's written (that's `pm`): typed in
 * a line, it's an error saying so, as `+-` is.
 */
export const PLUS_MINUS_SIGN = '±'

/**
 * What starts everything built in rather than written in the sheet: constants
 * (`@c`), functions (`@tuple(…)`, `@table(…)`), namespaces (`@chem.total(…)`,
 * `@layout.list {`) and blocks (`@scope(Title) {`, `@constants {`).
 * MathScribe's own functions are written with it; mathjs's maths isn't (sin, sqrt, norm).
 */
export const SIGIL = '@'

/**
 * Calls with a meaning of their own, besides mathjs's functions: `@import(…)`,
 * the core's built-in `@tuple(…)`, and `@inv(x)`, 1/x written as its fraction
 * flipped (m/V as V/m). (A module's are its own: `@table`, `@solve`, `@vector`.)
 */
export const CALL = words({ import: 'import', tuple: 'tuple', inv: 'inv', name: 'name' })

/** The logarithms as a sheet writes them: `ln(x)` the natural log, `log(x)` base 10, `log(x, b)` base b. */
export const LOGARITHM = words({ natural: 'ln', common: 'log' })

/** MathScribe's namespaces under @, whose members are written with a dot: `@layout.list`, `@steps.not.sub`. (An engine module adds its own: `@chem`.) */
export const NAMESPACE = words({ layout: 'layout', steps: 'steps' })

/** A call by name, up to its opening bracket: `import (`. */
const opening = (call: string) => src`${call}\s*${lit(ROUND_BRACKETS.open)}`

/** A built-in call, up to its opening bracket: `@table (` (for building patterns). */
export const builtinOpening = (call: string) => opening(`${SIGIL}${call}`)

/** `name = ` before a call that can be named: `p = @plot(…)` (its group: name). */
export const NAMED = src`(?:${named('name', NAME)}\s*${ASSIGN}\s*)`

/** Between a namespace and its member, as typed: a.x_1. */
export const MEMBER_DOT = '.'

/** A name, then any members after dots: `c`, `chem.mm.Na`, `layout.list`. */
export const DOTTED_NAME = src`${NAME}(?:${lit(MEMBER_DOT)}${NAME})*`

/** Before a subscript in a name, `v_0`; it's part of the name (v_0 is a name of its own, not a member of v). */
export const SUBSCRIPT = '_'

/** Around a series' member's number, as typed: t[3]. */
export const MEMBER_INDEX = SQUARE_BRACKETS
