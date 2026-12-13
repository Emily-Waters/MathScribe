/**
 * The maths library's text, as the adapter (mathjs.ts) writes and reads it:
 * the symbol each operator is written with, the units with a look of their own,
 * and how mathjs words the errors MathScribe tells apart. Written out once,
 * here, so the adapter's code names them; nothing outside the adapter reads
 * this file but through the library's interface (index.ts).
 */
import { inClass, lit, regex, src } from '../../syntax/patterns.ts'
import { QUOTE } from '../../syntax/punctuation.ts'
import type { Op } from './mathjs.ts'

/** The symbol each operator is written with (an OperatorExpr needs both, and the library's types check they match). */
export const OP_SYMBOL = {
  add: '+',
  subtract: '-',
  multiply: '*',
  divide: '/',
  pow: '^',
  unaryMinus: '-',
  unaryPlus: '+',
  to: 'to',
} as const satisfies Record<Op, string>

/** Between a unit's units, as the library reads them: `kg m s^-2`. */
export const UNIT_JOIN = ' '

/** Units with a look of their own, as LaTeX and as plain text (others are their name, upright). */
export const UNIT_LOOKS: Readonly<Record<string, { tex: string; text: string }>> = {
  deg: { tex: '^{\\circ}', text: '°' },
  // A temperature's degree sign hangs on an empty group, so it keeps its space from the number: 20 °C, beside 30°.
  degC: { tex: '{}^{\\circ}\\mathrm{C}', text: '°C' },
  celsius: { tex: '{}^{\\circ}\\mathrm{C}', text: '°C' },
  degF: { tex: '{}^{\\circ}\\mathrm{F}', text: '°F' },
  fahrenheit: { tex: '{}^{\\circ}\\mathrm{F}', text: '°F' },
  ohm: { tex: '\\Omega', text: 'Ω' },
  angstrom: { tex: '\\text{\\AA}', text: 'Å' },
  angstroms: { tex: '\\text{\\AA}', text: 'Å' },
}

/**
 * mathjs's words before a name with no value, `Undefined symbol x`. The adapter
 * says it so too, for a library function's name used as a value (`diff` with no
 * brackets, where the sheet has no diff of its own), so it's read as any name
 * with no value is.
 */
export const UNDEFINED_SYMBOL = 'Undefined symbol'

/** mathjs's wording of each error MathScribe tells apart (its messages are the only way it says which). */
export const MATHJS_SAYS = {
  undefinedName: regex(src`^${UNDEFINED_SYMBOL} (\S+)$`),
  undefinedFunction: regex(src`^Undefined function (\S+)$`),
  unitsDiffer: regex(src`^Units do not match$`),
  /** A number and a quantity added, subtracted or compared (1 + 2 m): the library's type error, naming its function. */
  numberAndUnit: regex(src`^Unexpected type of argument in function (?:add|subtract|compare|equal|unequal|smaller|larger)\w* .*\bUnit\b`),
  /** A value with a unit given to a function of a plain number (log, exp): the library's type error, its expected types a number's. */
  needsNumber: regex(src`^Unexpected type of argument in function \w+ \(expected: number\b.*actual: Unit\b`),
  cannotConvert: regex(src`^Units do not match \('(.+)' != '[-+\d.e]+\s*(.*)'\)$`),
  /** Text it couldn't read as an expression: each such message ends with where, in the text it was given. */
  syntax: regex(src`\(char \d+\)$`),
  /**
   * Calls gone too deep, as the browser says it (and the library passes it on):
   * Chrome's and Safari's words, then Firefox's. (Not any RangeError: the library
   * throws those for values of the wrong size too, `cross` of vectors of four.)
   */
  tooDeep: regex(src`^(?:Maximum call stack size exceeded|too much recursion)`),
} as const

/** What starts an escape in the library's text in quotes: `\"`. */
export const TEXT_ESCAPE = '\\'

/** Text in quotes in an expression, `"a \"b\""`, its escapes kept whole. */
export const TEXT_LITERAL = regex(
  src`${lit(QUOTE)}(?:${lit(TEXT_ESCAPE)}[^]|[^${inClass(QUOTE, TEXT_ESCAPE)}])*${lit(QUOTE)}`, 'g',
)

/** An escape in text in quotes: a backslash, with the quote or backslash it escapes, if it's before one. */
export const ESCAPE_IN_TEXT = regex(src`${lit(TEXT_ESCAPE)}(?<escaped>[${inClass(QUOTE, TEXT_ESCAPE)}])?`, 'g')
