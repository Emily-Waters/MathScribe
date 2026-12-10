/**
 * Tokens as everything reads them: what sort of thing a token is (its kind's
 * category, declared once in registry.ts), and every token in some parts, in
 * order, each where it is. So code asks a token what it is, `isLayout(p)`,
 * rather than keeping its own list of kinds, and walks a tree's tokens one way
 * (TOKENS.md, step 1).
 */
import { isToken, type Part, type SyntaxNode, type Token } from './nodes.ts'
import { TOKEN_CATEGORY, tokenCategoryOf } from './registry.ts'

/** Whether a kind of token is layout: spaces, indentation, line endings, notes, comments (any kind declared so). */
export const isLayoutKind = (kind: string): boolean => tokenCategoryOf(kind) === TOKEN_CATEGORY.layout

/** Whether a part is a layout token: between what's said, never part of it. (A node never is.) */
export const isLayout = (part: Part | undefined): boolean => !!part && isToken(part) && isLayoutKind(part.t)

/** Parts without their layout tokens: what's said, each part at its own level (a node kept whole). */
export const saidParts = (parts: readonly Part[]): Part[] => parts.filter((p) => !isLayout(p))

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

/** Every token in some parts, at any depth, in order. */
export const tokensIn = (parts: readonly Part[]): Token[] => tokensOf(parts).map(({ token }) => token)
