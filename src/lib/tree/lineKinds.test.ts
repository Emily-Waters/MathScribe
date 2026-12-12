/**
 * A line's kind is told from its text (core.ts's matchers, a module's), before
 * its tokens are made (TOKENS.md, "A line's kind is told from its text, scanned
 * once"); then its tokens are made by its kind's own reading (lines.ts). Two
 * readings of the same syntax can drift apart: over every corpus sheet, and
 * copies of each cut short, each line's tokens must be what its kind says.
 */
import { describe, expect, it } from 'vitest'
import { BLOCK_OPEN, CONSTANTS_BLOCK, DISPLAY_MATHS_MARK, LATEX_BLOCK, SIGIL } from '../syntax.ts'
import { corpus } from '../../test/sheets.ts'
import { truncations } from '../../test/sideBySide.ts'
import {
  BODY_END, NODE_KIND, TOKEN_KIND, blockParts, declaredLineSyntaxes, encode, isBlockKind, isToken, statementNodeOf, statementOf, textOf, type Part, type SyntaxNode,
} from './index.ts'
import { importOf, returnedOf } from './shapes.ts'
import { isLayout } from './tokens.ts'

/**
 * Every line's statement node in some of a tree's nodes, blocks' heads, bodies
 * and closers included, and the lines of a statement over several (a paragraph's).
 */
function statementsIn(nodes: readonly SyntaxNode[]): SyntaxNode[] {
  return nodes.flatMap((n) => {
    if (n.kind === NODE_KIND.entry) {
      const { lines } = statementOf(n)
      return [statementNodeOf(n), ...(lines.length > 1 ? lines : [])]
    }
    if (!isBlockKind(n.kind)) return []
    const { head, body, closer } = blockParts(n)
    return statementsIn([head, ...body, ...(closer ? [closer] : [])])
  })
}

const isTokenKind = (part: Part | undefined, t: string, text?: string) =>
  !!part && isToken(part) && part.t === t && (text === undefined || part.text === text)
const isNodeKind = (part: Part | undefined, kind: string) => !!part && !isToken(part) && part.kind === kind

/** What a line's parts say: without their layout (spaces, its note). */
const saidOf = (node: SyntaxNode) => node.parts.filter((p) => !isLayout(p))

/** Whether a part is a block's `@` name (a node: its `@`, words, dots and brackets), and if `name` is given, that one: `@latex`. */
const isBlockName = (part: Part | undefined, name?: string) =>
  isNodeKind(part, NODE_KIND.blockName) && (name === undefined || textOf(part as SyntaxNode) === `${SIGIL}${name}`)

/** What each core kind of line told from its text has for tokens, as its reader reads them. */
const TOKENS_OF: Record<string, (said: readonly Part[], node: SyntaxNode) => boolean> = {
  [NODE_KIND.heading]: ([first]) => isTokenKind(first, TOKEN_KIND.marks),
  [NODE_KIND.paragraph]: ([first]) => isTokenKind(first, TOKEN_KIND.marker),
  [NODE_KIND.textHeading]: ([first]) => isTokenKind(first, TOKEN_KIND.marks),
  [NODE_KIND.quote]: ([first]) => isTokenKind(first, TOKEN_KIND.marker),
  [NODE_KIND.bulletItem]: ([first]) => isTokenKind(first, TOKEN_KIND.marker),
  [NODE_KIND.numberedItem]: ([first]) => isTokenKind(first, TOKEN_KIND.marker),
  [NODE_KIND.rule]: (said) => said.length === 1 && isTokenKind(said[0], TOKEN_KIND.marker),
  [NODE_KIND.displayMaths]: ([first]) => isTokenKind(first, TOKEN_KIND.marker, DISPLAY_MATHS_MARK),
  [NODE_KIND.displayMathsEnd]: (said) => isTokenKind(said.at(-1), TOKEN_KIND.marker, DISPLAY_MATHS_MARK),
  [NODE_KIND.latex]: ([name, open, ...rest]) =>
    isBlockName(name, LATEX_BLOCK) && isTokenKind(open, TOKEN_KIND.blockOpen) && rest.length > 0,
  [NODE_KIND.latexOpener]: (said) =>
    said.length === 2 && isBlockName(said[0], LATEX_BLOCK) && isTokenKind(said[1], TOKEN_KIND.blockOpen),
  [NODE_KIND.constantsOpener]: ([name]) => isBlockName(name, CONSTANTS_BLOCK),
  [NODE_KIND.layoutOpener]: ([name]) => isBlockName(name),
  [NODE_KIND.stepsOpener]: ([name]) => isBlockName(name),
  [NODE_KIND.proseOpener]: ([name]) => isBlockName(name),
  [NODE_KIND.functionOpener]: ([head]) => isNodeKind(head, NODE_KIND.functionHead),
  [NODE_KIND.blockCloser]: (said) => said.length === 1 && isTokenKind(said[0], TOKEN_KIND.blockClose),
  [NODE_KIND.importLine]: (_, node) => importOf(node.parts) !== undefined,
  [NODE_KIND.functionReturn]: (_, node) => returnedOf(node.parts) !== undefined,
}

/** The kinds of token only a kind told by them has: a heading's `#`s, a line's mark (a paragraph's `>`), a block's `@` name, its `{` and `}`. */
const TOLD_BY = [TOKEN_KIND.marks, TOKEN_KIND.marker, TOKEN_KIND.blockOpen, TOKEN_KIND.blockClose]

/** The kinds of line whose body ends at a brace: each, a module's too, ends with its `{`. */
const OPENS_WITH_BRACE: ReadonlySet<string> = new Set(
  declaredLineSyntaxes()
    .filter((s) => s.opens && (s.opens.ends === BODY_END.closer || s.opens.ends === BODY_END.brace || s.opens.ends === BODY_END.braceAlone))
    .map((s) => s.kind),
)

/** Every line of every corpus sheet, and of copies of each cut short, as the statement node it's read to. */
const LINES = corpus().flatMap((sheet) => [sheet, ...truncations(sheet, 3)]).flatMap((sheet) =>
  statementsIn(encode(sheet.source).body).map((node) => ({ sheet: sheet.name, node })))

describe('a line’s kind, told from its text, and its tokens agree', () => {
  it('reads lines of every core kind told from text', () => {
    const kinds = new Set(LINES.map(({ node }) => node.kind))
    for (const kind of Object.keys(TOKENS_OF)) expect(kinds.has(kind), kind).toBe(true)
  })

  it('gives each line of a core kind the tokens its kind is read by', () => {
    const wrong = LINES.filter(({ node }) => TOKENS_OF[node.kind] && !TOKENS_OF[node.kind](saidOf(node), node))
    expect(wrong.map(({ sheet, node }) => `${sheet}: ${node.kind}: ${textOf(node)}`)).toEqual([])
  })

  it('ends each opener of a block ended by a brace, a module’s too, with its {', () => {
    const wrong = LINES.filter(({ node }) => OPENS_WITH_BRACE.has(node.kind) && !isTokenKind(saidOf(node).at(-1), TOKEN_KIND.blockOpen, BLOCK_OPEN))
    expect(wrong.map(({ sheet, node }) => `${sheet}: ${node.kind}: ${textOf(node)}`)).toEqual([])
  })

  it('gives a line the tokens a kind is told by only when it’s of a kind told by them (a calculation never has a heading’s #s)', () => {
    const wrong = LINES.filter(({ node }) =>
      !TOKENS_OF[node.kind] && !OPENS_WITH_BRACE.has(node.kind) && node.parts.some((p) => isBlockName(p) || TOLD_BY.some((t) => isTokenKind(p, t))))
    expect(wrong.map(({ sheet, node }) => `${sheet}: ${node.kind}: ${textOf(node)}`)).toEqual([])
  })
})
