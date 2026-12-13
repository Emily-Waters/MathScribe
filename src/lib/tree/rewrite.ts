/**
 * Rewriting a line's parts: a node or token replaced by new parts, the rest
 * kept as they are, so a step of a line's pipeline changes what it says by
 * its nodes rather than by its text (TOKENS.md, step 7a).
 */
import { node, token } from './lexer.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode } from './nodes.ts'
import { ROUND_BRACKETS, SEPARATOR, SPACE } from '../syntax/punctuation.ts'

/**
 * What a part is replaced by, if `change` replaces it (its parts aren't then
 * looked into); undefined leaves it, a node's parts asked in turn.
 */
export type PartChange = (part: Part) => readonly Part[] | undefined

/**
 * Parts with each that `change` replaces replaced, the rest as they were: a
 * node is made anew only if a part inside it changed, and the parts given
 * back are the same array if none did.
 */
export function rewriteParts(parts: readonly Part[], change: PartChange): readonly Part[] {
  let changed = false
  const out: Part[] = []
  for (const part of parts) {
    const replaced = change(part)
    if (replaced) {
      out.push(...replaced)
      changed ||= replaced.length !== 1 || replaced[0] !== part
      continue
    }
    if (isToken(part)) {
      out.push(part)
      continue
    }
    const inner = rewriteParts(part.parts, change)
    if (inner === part.parts) out.push(part)
    else {
      out.push(node(part.kind, inner))
      changed = true
    }
  }
  return changed ? Object.freeze(out) : parts
}

// ---------------------------------------------------------------------------
// Parts a step writes
// ---------------------------------------------------------------------------

/** A space between parts. */
const SPACE_TOKEN = token(TOKEN_KIND.space, SPACE)

/** Pieces of parts one after another, `between` each two: `a, b` (between: a comma and a space). */
export const joinedParts = (pieces: readonly (readonly Part[])[], between: readonly Part[]): Part[] =>
  pieces.flatMap((piece, i) => (i ? [...between, ...piece] : [...piece]))

/** An operator between pieces, a space either side: `a + b`. */
export const operatorBetween = (pieces: readonly (readonly Part[])[], operator: string): Part[] =>
  joinedParts(pieces, [SPACE_TOKEN, token(TOKEN_KIND.delimiter, operator), SPACE_TOKEN])

/** A call of a function by its name, its arguments' parts between its brackets, a comma and a space between each: `f(a, b)`. */
export const callNode = (name: string, args: readonly (readonly Part[])[]): SyntaxNode => node(NODE_KIND.call, [
  token(TOKEN_KIND.word, name), token(TOKEN_KIND.delimiter, ROUND_BRACKETS.open),
  ...joinedParts(args, [token(TOKEN_KIND.delimiter, SEPARATOR), SPACE_TOKEN]),
  token(TOKEN_KIND.delimiter, ROUND_BRACKETS.close),
])

/** Parts in round brackets, a group: `(a + b)`. */
export const groupNode = (parts: readonly Part[]): SyntaxNode =>
  node(NODE_KIND.group, [token(TOKEN_KIND.delimiter, ROUND_BRACKETS.open), ...parts, token(TOKEN_KIND.delimiter, ROUND_BRACKETS.close)])
