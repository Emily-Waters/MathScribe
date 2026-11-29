/**
 * What an expression is written with: mathjs's delimiters and named delimiters,
 * as in its parser (mathjs/lib/esm/expression/parse.js), which the lexer reads a
 * calculation by (tree/lexer.ts). A sheet's expressions are mathjs's language,
 * so these are its list as it is, not the sheet's punctuation by name
 * (punctuation.ts names what MathScribe's own code looks for).
 */

/** mathjs's delimiters: operators, brackets, separators. Longest first, as mathjs tries them. */
export const MATHJS_DELIMITERS = [
  '>>>',
  '.*', './', '.^', '^|', '?.', '??', '==', '!=', '<=', '>=', '<<', '>>',
  ',', '.', '(', ')', '[', ']', '{', '}', '"', '\'', ';', '+', '-', '*', '/', '%', '^', '~', '!', '&', '|', '=', ':', '?', '<', '>',
] as const

/** mathjs's conditional: `x > 0 ? x : 0` (its `:` isn't a range's or a setting's). */
export const TERNARY = { condition: '?', otherwise: ':' } as const

/** mathjs's range: `1:5`, and a series' slice, `t[2:4]`. */
export const RANGE_COLON = ':'

/** mathjs's named delimiters: words that are operators (`2 m to cm`, `a mod b`). */
export const MATHJS_NAMED_DELIMITERS = ['mod', 'to', 'in', 'and', 'xor', 'or', 'not'] as const

/** mathjs's operators, each by what it does (its parser's names for them, parse.js). */
export const OPERATOR = {
  or: 'or', xor: 'xor', and: 'and',
  bitOr: '|', bitXor: '^|', bitAnd: '&',
  equal: '==', unequal: '!=', smaller: '<', larger: '>', smallerEq: '<=', largerEq: '>=',
  leftShift: '<<', rightArithShift: '>>', rightLogShift: '>>>',
  to: 'to', in: 'in',
  add: '+', subtract: '-',
  multiply: '*', divide: '/', dotMultiply: '.*', dotDivide: './', mod: 'mod', percent: '%',
  pow: '^', dotPow: '.^',
  not: 'not', bitNot: '~',
  factorial: '!', transpose: '\'',
} as const

/**
 * mathjs's operators between two terms, by how tightly they bind, the loosest
 * first, as its parser reads them (parse.js: parseLogicalOr down to
 * parseMultiplyDivideModulus); each groups to the left (`a - b - c` is
 * `(a - b) - c`). A range's `:` sits between conversion and addition, and binds
 * looser than all of these but the conditional (see RANGE_COLON, TERNARY);
 * implicit multiplication (`2 x`, `a b`) binds tighter than any of them.
 */
export const BINARY_LEVELS: readonly (readonly string[])[] = [
  [OPERATOR.or],
  [OPERATOR.xor],
  [OPERATOR.and],
  [OPERATOR.bitOr],
  [OPERATOR.bitXor],
  [OPERATOR.bitAnd],
  [OPERATOR.equal, OPERATOR.unequal, OPERATOR.smaller, OPERATOR.larger, OPERATOR.smallerEq, OPERATOR.largerEq],
  [OPERATOR.leftShift, OPERATOR.rightArithShift, OPERATOR.rightLogShift],
  [OPERATOR.to, OPERATOR.in],
  [OPERATOR.add, OPERATOR.subtract],
  [OPERATOR.multiply, OPERATOR.divide, OPERATOR.dotMultiply, OPERATOR.dotDivide, OPERATOR.mod, OPERATOR.percent],
]

/** Where the range's `:` binds, among BINARY_LEVELS: just before addition (parseRange sits between parseConversion and parseAddSubtract). */
export const RANGE_LEVEL = BINARY_LEVELS.findIndex((level) => level.includes(OPERATOR.add))

/** mathjs's operators before a term: `-x`, `+x`, `~x`, `not x`. */
export const PREFIX_OPERATORS: readonly string[] = [OPERATOR.subtract, OPERATOR.add, OPERATOR.bitNot, OPERATOR.not]

/** mathjs's powers, which group to the right (`a^b^c` is `a^(b^c)`) and take a sign in their exponent (`2^-3`). */
export const POWER_OPERATORS: readonly string[] = [OPERATOR.pow, OPERATOR.dotPow]

/** mathjs's operators after a term: `5!`, `A'`. */
export const POSTFIX_OPERATORS: readonly string[] = [OPERATOR.factorial, OPERATOR.transpose]
