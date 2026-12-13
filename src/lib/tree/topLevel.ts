/**
 * An expression's top level: what's in it outside any brackets, as the tree
 * reads it. Splitting a call's arguments at their commas, an equation at its
 * `=`, a value at its `pm`, finding where a bracket closes: each is a question
 * about the top level, answered here once, of parts the caller has (never of
 * text, lexed again), rather than by a scan of the text with its own count of
 * brackets and its own idea of quotes.
 *
 * At one level, a node is one part, whatever's in it: a call (`f(a, b)`), a
 * vector (`<3.0, 4.0>`), a quantity, a species (`{Na^+}`), a label in quotes,
 * a call's settings. What's in brackets that aren't a node's (a group,
 * `(a + b)`, a list, `[1, 2]`) is a level deeper than what's around them.
 */
import { ASSIGN } from '../syntax.ts'
import { isTokenOf, partText } from './lexer.ts'
import { TOKEN_KIND, type Part, type Token } from './nodes.ts'
import { closesBracketPart, opensBracketPart } from './tokens.ts'

/** A part at its level: where it starts in the text, and how deep in brackets it is (a bracket itself at the depth outside it). */
export interface LevelledPart {
  readonly part: Part
  readonly at: number
  readonly depth: number
}

/** Some parts (one level's), each with where it starts and its depth; `start`, where the first starts. */
export function levelled(parts: readonly Part[], start = 0): LevelledPart[] {
  let at = start
  let depth = 0
  return parts.map((part) => {
    if (closesBracketPart(part)) depth--
    const placed = { part, at, depth }
    if (opensBracketPart(part)) depth++
    at += partText(part).length
    return placed
  })
}

/** Parts split at the top-level ones `isSplit` picks (which are left out): each piece's parts, in order. */
export function splitParts(parts: readonly Part[], isSplit: (part: Part) => boolean): Part[][] {
  const pieces: Part[][] = [[]]
  for (const { part, depth } of levelled(parts)) {
    if (depth === 0 && isSplit(part)) pieces.push([])
    else pieces[pieces.length - 1].push(part)
  }
  return pieces
}

/** Whether a part is the delimiter given: `,`, `;`, `=`. */
export const matchesDelimiter = (delimiter: string) => (part: Part) => isTokenOf(part, TOKEN_KIND.delimiter, delimiter)

/** Parts without the spaces at their ends. */
export function trimmed(parts: readonly Part[]): readonly Part[] {
  let start = 0
  let end = parts.length
  while (start < end && isTokenOf(parts[start], TOKEN_KIND.space)) start++
  while (end > start && isTokenOf(parts[end - 1], TOKEN_KIND.space)) end--
  return parts.slice(start, end)
}

/** Parts split at each top-level `delimiter` (left out), each piece trimmed: a call's arguments at their commas, `a, f(b, c), "d, e"` → a, f(b, c), "d, e". */
export const piecesOf = (parts: readonly Part[], delimiter: string): (readonly Part[])[] =>
  splitParts(parts, matchesDelimiter(delimiter)).map(trimmed)

/** Parts split at the first top-level one `isSplit` picks (left out): what's before it and what's after, each trimmed; undefined if there's none. */
export function splitFirst(parts: readonly Part[], isSplit: (part: Part) => boolean): [readonly Part[], readonly Part[]] | undefined {
  const at = levelled(parts).findIndex(({ part, depth }) => depth === 0 && isSplit(part))
  return at < 0 ? undefined : [trimmed(parts.slice(0, at)), trimmed(parts.slice(at + 1))]
}

/** Whether a part is an equation's `=` (or `==`): not `<=`, `>=`, `!=`, which are tokens of their own. */
const isEquals = (part: Part) => EQUATION_SIGNS.some((sign) => isTokenOf(part, TOKEN_KIND.delimiter, sign))

/** The signs between an equation's sides. */
const EQUATION_SIGNS = [ASSIGN, ASSIGN.repeat(2)] as const

/** An equation's sides, split at its one top-level `=` (or `==`), each trimmed; null if it has none, or more than one. */
export function equationSides(parts: readonly Part[]): [readonly Part[], readonly Part[]] | null {
  const sides = splitParts(parts, isEquals).map(trimmed)
  return sides.length === 2 ? [sides[0], sides[1]] : null
}

// ---------------------------------------------------------------------------
// In a flat list of tokens (a line's, or a statement's over several lines)
// ---------------------------------------------------------------------------

/** How to see an item of a flat list as a token: it is one (the default), holds one, or is a node (undefined). */
export type TokenOf<T> = (item: T) => Token | undefined

/** An item that is a token, as itself. */
const itself = <T>(item: T) => item as unknown as Token

/** Where the bracket at index `open` of a flat list closes: its index, or -1 (if it doesn't, or there's no bracket at `open`). */
export function closingIndex<T>(items: readonly T[], open: number, tokenOf: TokenOf<T> = itself): number {
  if (!opensBracketPart(tokenOf(items[open]))) return -1
  let depth = 0
  for (let i = open; i < items.length; i++) {
    const t = tokenOf(items[i])
    if (opensBracketPart(t)) depth++
    else if (closesBracketPart(t) && --depth === 0) return i
  }
  return -1
}

/** Where the bracket at index `close` of a flat list opens, back from it: its index, or -1. */
export function openingIndex<T>(items: readonly T[], close: number, tokenOf: TokenOf<T> = itself): number {
  if (!closesBracketPart(tokenOf(items[close]))) return -1
  let depth = 0
  for (let i = close; i >= 0; i--) {
    const t = tokenOf(items[i])
    if (closesBracketPart(t)) depth++
    else if (opensBracketPart(t) && --depth === 0) return i
  }
  return -1
}

/**
 * The items of a flat list after `open` and before `end` (a bracket's close, or
 * the list's end for one still open), split at the tokens `isSplit` picks that
 * are directly in it (not in a bracket inside it), which are left out.
 */
export function splitWithin<T>(items: readonly T[], open: number, end: number, isSplit: (token: Token) => boolean, tokenOf: TokenOf<T> = itself): T[][] {
  const pieces: T[][] = [[]]
  let depth = 0
  for (let i = open + 1; i < end; i++) {
    const t = tokenOf(items[i])
    if (opensBracketPart(t)) depth++
    else if (closesBracketPart(t)) depth--
    else if (depth === 0 && t && isSplit(t)) {
      pieces.push([])
      continue
    }
    pieces[pieces.length - 1].push(items[i])
  }
  return pieces
}
