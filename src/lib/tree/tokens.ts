/**
 * Tokens as everything reads them: what sort of thing a token is (its kind's
 * category, declared once in registry.ts), and every token in some parts, in
 * order, each where it is. So code asks a token what it is, `isLayout(p)`,
 * rather than keeping its own list of kinds, and walks a tree's tokens one way
 * (TOKENS.md, step 1).
 */
import { BRACKET_PAIRS, type BracketPair } from '../syntax.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode, type Token } from './nodes.ts'
import { TOKEN_CATEGORY, tokenCategoryOf } from './registry.ts'

/** Whether a kind of token is layout: spaces, indentation, line endings, notes, comments (any kind declared so). */
export const isLayoutKind = (kind: string): boolean => tokenCategoryOf(kind) === TOKEN_CATEGORY.layout

/** Whether a part is a layout token: between what's said, never part of it. (A node never is.) */
export const isLayout = (part: Part | undefined): boolean => !!part && isToken(part) && isLayoutKind(part.t)

/** Parts without their layout tokens: what's said, each part at its own level (a node kept whole). */
export const saidParts = (parts: readonly Part[]): Part[] => parts.filter((p) => !isLayout(p))

/** A bracket, as a token is one: its kind (what opens and closes it), and whether this one opens it. */
export interface Bracket {
  readonly pair: BracketPair
  readonly opens: boolean
}

/** Each bracket by its character: `(` opens round brackets, `)` closes them. */
const BRACKETS: ReadonlyMap<string, Bracket> = new Map(BRACKET_PAIRS.flatMap((pair): [string, Bracket][] => [
  [pair.open, { pair, opens: true }], [pair.close, { pair, opens: false }],
]))

/**
 * The bracket a part is, if it's one: a delimiter token that's `(`, `[`, `{` or
 * their closers. (By its text, until brackets are kinds of their own: TOKENS.md, step 3.)
 */
export const bracketOf = (part: Part | undefined): Bracket | undefined =>
  part && isToken(part) && part.t === TOKEN_KIND.delimiter ? BRACKETS.get(part.text) : undefined

/** Whether a part opens a bracket, or closes one. */
export const opensBracketPart = (part: Part | undefined): boolean => bracketOf(part)?.opens === true
export const closesBracketPart = (part: Part | undefined): boolean => bracketOf(part)?.opens === false

/** A token in some parts, and where it is: where it starts in their text, and the node it's directly in (none at the top) and its index there. */
export interface TokenAt {
  readonly token: Token
  readonly at: number
  readonly parent?: SyntaxNode
  readonly index: number
}

/** Every token in some parts, at any depth, in order (each node's in its place), each where it is; `start`, where the first starts. */
export function tokensOf(parts: readonly Part[], start = 0): TokenAt[] {
  const out: TokenAt[] = []
  let at = start
  const visit = (inner: readonly Part[], parent?: SyntaxNode) => inner.forEach((part, index) => {
    if (!isToken(part)) return visit(part.parts, part)
    out.push({ token: part, at, parent, index })
    at += part.text.length
  })
  visit(parts)
  return out
}

/** Whether a token is a unit's: one of its words, powers or marks (its parent is a unit node). */
export const inUnit = (at: TokenAt): boolean => at.parent?.kind === NODE_KIND.unit

/** The nodes whose words aren't names: a unit's (`m` in `5 m`), an `@` name's path and precision (`c` in `@c:exact`). */
export const NOT_NAMES: ReadonlySet<string> = new Set([NODE_KIND.unit, NODE_KIND.builtin, NODE_KIND.precision])

/** Whether a token is a name: a word, not one of a unit's or an `@` name's (NOT_NAMES). */
export const isNameAt = (at: Pick<TokenAt, 'token' | 'parent'>): boolean =>
  at.token.t === TOKEN_KIND.word && !NOT_NAMES.has(at.parent?.kind ?? '')

/** The units among some parts, at any depth: `m/s^2` in `2 m/s^2`, `km/h` in `x to km/h`. */
export function unitsIn(parts: readonly Part[]): SyntaxNode[] {
  return parts.flatMap((p) => (isToken(p) ? [] : p.kind === NODE_KIND.unit ? [p] : unitsIn(p.parts)))
}

/** Every token in some parts, at any depth, in order. */
export const tokensIn = (parts: readonly Part[]): Token[] => tokensOf(parts).map(({ token }) => token)
