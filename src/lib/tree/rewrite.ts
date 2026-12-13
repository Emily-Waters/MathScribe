/**
 * Rewriting a line's parts: a node or token replaced by new parts, the rest
 * kept as they are, so a step of a line's pipeline changes what it says by
 * its nodes rather than by its text (TOKENS.md, step 7a).
 */
import { node } from './lexer.ts'
import { isToken, type Part } from './nodes.ts'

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
