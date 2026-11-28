/**
 * What a function written over several lines looks like: its block, opened by
 * its head and a brace (`f(x, y) = {`), and the line that ends it, saying what
 * it gives back (`return z`). (A one-line function, `f(x) = …`, is read by its
 * head alone: tree/shapes.ts.)
 */
import { KEYWORD } from './lexical.ts'
import { named, optional, regex, src } from './patterns.ts'

/** A function's return line: `return`, then what it gives back (its group: value, none if it's left out). */
export const RETURN_LINE = regex(src`^${KEYWORD.return}${optional(src`\s+${named('value', '.*')}`)}$`)
