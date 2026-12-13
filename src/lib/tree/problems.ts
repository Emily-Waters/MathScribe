/**
 * What's wrong with a statement as written, read from its tree (expressions.ts):
 * the first term that's missing (`y = x +`), parts that fit nowhere (`y = 3 x)`,
 * kept in an error node), or a bracket that's never closed (`v = (2.0 m`). The
 * engine says it in MathScribe's words, in place of the library's message,
 * which counts its place in the text written for the library, not the sheet's.
 */
import { QUOTE, ROUND_BRACKETS, SQUARE_BRACKETS } from '../syntax.ts'
import { words, type WordOf } from '../syntax/patterns.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode } from './nodes.ts'
import { isTokenOf, partText } from './lexer.ts'
import { isLayout } from './tokens.ts'

/** The kinds of problem a statement's tree shows. */
export const SYNTAX_PROBLEM = words({ missing: 'missing', unexpected: 'unexpected', unclosed: 'unclosed' })
export type SyntaxProblemKind = WordOf<typeof SYNTAX_PROBLEM>

/** A problem in a statement, and where it is. */
export interface SyntaxProblem {
  readonly kind: SyntaxProblemKind
  /** What it's about: the parts that fit nowhere, as typed (unexpected); the bracket (or quote) never closed, a call's with its name, `sqrt(` (unclosed); '' (missing). */
  readonly text: string
  /** What's written just before it (a token's text: `+`, `to`, `=`), or '' if nothing is. */
  readonly after: string
  /** The kind of node it's in (a missing term's: a conditional's third), or undefined at the top. */
  readonly within: string | undefined
  /** Where it starts in the statement's text. */
  readonly at: number
}

/** The brackets that close each kind of node read in them: a group's, a list's, an index's. */
const BRACKETS_OF: Readonly<Record<string, { readonly open: string; readonly close: string }>> = {
  [NODE_KIND.group]: ROUND_BRACKETS,
  [NODE_KIND.list]: SQUARE_BRACKETS,
  [NODE_KIND.index]: SQUARE_BRACKETS,
}

/**
 * The first problem in a statement's parts, in the order they're written (a
 * bracket never closed before what's inside it); undefined if it reads whole.
 */
export function firstSyntaxProblem(parts: readonly Part[]): SyntaxProblem | undefined {
  let at = 0
  let after = ''
  const problemOf = (node: SyntaxNode, within: string | undefined): SyntaxProblem | undefined => {
    if (node.kind === NODE_KIND.missing) return { kind: SYNTAX_PROBLEM.missing, text: '', after, within, at }
    if (node.kind === NODE_KIND.error) return { kind: SYNTAX_PROBLEM.unexpected, text: partText(node).trim(), after, within, at }
    const open = unclosed(node)
    return open === undefined ? undefined : { kind: SYNTAX_PROBLEM.unclosed, text: open, after, within, at }
  }
  const visit = (ps: readonly Part[], within: string | undefined): SyntaxProblem | undefined => {
    for (const p of ps) {
      if (isToken(p)) {
        if (!isLayout(p)) after = p.text
        at += p.text.length
        continue
      }
      const found = problemOf(p, within) ?? visit(p.parts, p.kind)
      if (found) return found
    }
    return undefined
  }
  return visit(parts, undefined)
}

/** The bracket a node opens and never closes, as typed (a call's with its name: `sqrt(`); undefined if it closes it, or opens none. */
function unclosed(node: SyntaxNode): string | undefined {
  // (A label in quotes not closed: its quote.)
  if (node.kind === NODE_KIND.openString) return QUOTE
  if (node.kind === NODE_KIND.openCall) {
    const open = node.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, ROUND_BRACKETS.open))
    return node.parts.slice(0, open + 1).map(partText).join('')
  }
  const brackets = BRACKETS_OF[node.kind]
  if (!brackets) return undefined
  const last = node.parts.findLast((p) => !isLayout(p))
  return isTokenOf(last, TOKEN_KIND.delimiter, brackets.close) ? undefined : brackets.open
}

/** Whether some parts have a part the tree couldn't read in them, at any depth (an error node). */
export const hasErrorNode = (parts: readonly Part[]): boolean =>
  parts.some((p) => !isToken(p) && (p.kind === NODE_KIND.error || hasErrorNode(p.parts)))
