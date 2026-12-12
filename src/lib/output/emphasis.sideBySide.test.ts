/**
 * The tree's reading of text's emphasis and markup (tree/text.ts: a paragraph
 * read whole, its emphasis paired into nodes) beside the outputs' own
 * (textSegments.ts `emphasised`), over the corpus and edge cases: the same
 * pieces, each in the same emphasis and link, before the outputs draw from the
 * tree (TOKENS.md, 4b-iv), when this goes with the outputs' reading.
 */
import { describe, expect, it } from 'vitest'
import { MATHS_MARK } from '../syntax.ts'
import {
  NODE_KIND, TOKEN_KIND, blockParts, encode, isBlockKind, isToken, statementNodeOf, statementOf, textOf, type Part, type SyntaxNode,
} from '../tree/index.ts'
import { readsText } from '../tree/grammar.ts'
import { joinedText } from '../tree/text.ts'
import { corpus, type CorpusSheet } from '../../test/sheets.ts'
import { report, sideBySide, type Unit } from '../../test/sideBySide.ts'
import { emphasised, type Emphasised } from './textSegments.ts'

/** Every entry in some of a tree's nodes, blocks' heads and bodies included. */
function entriesIn(nodes: readonly SyntaxNode[]): SyntaxNode[] {
  return nodes.flatMap((n) => {
    if (n.kind === NODE_KIND.entry) return [n]
    if (!isBlockKind(n.kind)) return []
    const { head, body, closer } = blockParts(n)
    return entriesIn([head, ...body, ...(closer ? [closer] : [])])
  })
}

/** A sheet's statements that say text, each where it starts. */
const textStatements = (sheet: CorpusSheet): Unit<SyntaxNode>[] =>
  entriesIn(encode(sheet.source).body)
    .filter((e) => readsText(statementNodeOf(e).kind))
    .map((e) => ({ at: statementOf(e).text.trim().slice(0, 60), unit: e }))

/** The tokens around a statement's text, and between its lines: its indentation, marks, spaces, comments and line endings. */
const LAYOUT: ReadonlySet<string> = new Set([
  TOKEN_KIND.indent, TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.marker, TOKEN_KIND.marks, TOKEN_KIND.comment,
])

/** Whether a part is layout (a line break's, between a statement's lines). */
const isLayoutAt = (parts: readonly Part[], i: number) => i >= 0 && isToken(parts[i]) && LAYOUT.has((parts[i] as { t: string }).t)

/** A piece as compared: its text or maths, and its emphasis and link, every one said. */
type Piece = Required<Pick<Emphasised, 'math' | 'value'>> & { bold: boolean; italic: boolean; href?: string }

/** The outputs' pieces of some text, said in full. */
const piecesOf = (pieces: readonly Emphasised[]): Piece[] =>
  pieces.map(({ math, value, bold, italic, href }) => ({ math, value, bold: !!bold, italic: !!italic, ...(href !== undefined && { href }) }))

/** A text statement's pieces, as the tree reads it: each line break a space (as its lines are joined), its paired marks left out. */
function treePieces(statement: SyntaxNode): Piece[] {
  const out: Piece[] = []
  let started = false
  /** The line breaks since the last text: each line's ending, less a comment's own line. */
  let breaks = 0
  const add = (math: boolean, value: string, style: { bold: boolean; italic: boolean; href?: string }) => {
    if (started) for (; breaks > 0; breaks--) addText(' ', style)
    breaks = 0
    started = true
    const prev = out.at(-1)
    if (!math && prev && !prev.math && prev.bold === style.bold && prev.italic === style.italic && prev.href === style.href) prev.value += value
    else out.push({ math, value, ...style })
  }
  const addText = (value: string, style: { bold: boolean; italic: boolean; href?: string }) => {
    const prev = out.at(-1)
    if (prev && !prev.math && prev.bold === style.bold && prev.italic === style.italic && prev.href === style.href) prev.value += value
    else out.push({ math: false, value, ...style })
  }
  const walk = (parts: readonly Part[], style: { bold: boolean; italic: boolean; href?: string }) => {
    for (const p of parts) {
      if (isToken(p)) {
        if (LAYOUT.has(p.t)) breaks += p.t === TOKEN_KIND.eol ? 1 : p.t === TOKEN_KIND.comment ? -1 : 0
        else if (p.t === TOKEN_KIND.emphasis) continue
        else if (p.t === TOKEN_KIND.maths) add(true, p.text.slice(MATHS_MARK.length, -MATHS_MARK.length), style)
        else add(false, p.text, style)
        continue
      }
      if (p.kind === NODE_KIND.bold) walk(p.parts, { ...style, bold: true })
      else if (p.kind === NODE_KIND.italic) walk(p.parts, { ...style, italic: true })
      else if (p.kind === NODE_KIND.link) {
        const address = p.parts.find((q) => isToken(q) && q.t === TOKEN_KIND.address)!
        // (Its text's words: between its `[` and its `]`.)
        const rest = p.parts.slice(1)
        walk(rest.slice(0, rest.findIndex((q) => isToken(q) && q.t === TOKEN_KIND.delimiter)), { ...style, href: textOf(address) })
      } else if (p.kind === NODE_KIND.overLines) {
        // (Its pieces, each line break between them a space.)
        const text = p.parts.map((q, i) => (isToken(q) && LAYOUT.has(q.t) ? (isLayoutAt(p.parts, i - 1) ? '' : ' ') : textOf(q))).join('')
        const maths = p.parts.some((q) => isToken(q) && q.t === TOKEN_KIND.maths)
        add(maths, maths ? text.slice(MATHS_MARK.length, -MATHS_MARK.length) : text, style)
      } else add(false, textOf(p), style)
    }
  }
  walk(statement.parts, { bold: false, italic: false })
  return out
}

/** Text statements in a text block, each a line or lines: the hard cases, by hand. */
const EDGES: CorpusSheet = {
  name: 'emphasis edge cases',
  source: [
    '@text {',
    ...[
      'a **bold** and *italic* word', '***both***', '**v_0 is *about* $3 m$**', '2 * 3 = 6', 'a *b', '\\*not\\*', '****', '**a *b**',
      'see [the **data**](https://example.com/run_1) now', '*a [b* c](https://x.y)', '[the *data*](https://a.b) *x*',
      '**a** **b**', '*$x$*', '\\**a*', 'x*y*z', '* a *', '**a*b***', '*a **b** c*', '***a* b**', '***a** b*', '*a**', '**a*',
      '{{x}} *{{y}}*', 'a*{Na^+}*b',
    ].flatMap((line) => [`    ${line}`, '']),
    '    > *a quote', '    > over two lines*', '',
    '    $a +', '    b$ over a line break', '',
    '    [a link', '    over lines](https://x.y)', '',
    '    **bold', '    // a comment', '    still bold**', '',
    '    - *an item', '      carried on*', '',
    '    >  two *spaces*', '    >', '    > after *one*', '',
    '}',
    '> A **bold** paragraph, *really*.',
    '# A *heading* with $x$',
  ].join('\n'),
}

/**
 * Where the two differ, as decided: emphasis doesn't pair across a link's
 * brackets in the tree (as in CommonMark), where the outputs' reading paired it.
 */
const KNOWN = new Set(['*a [b* c](https://x.y)'])

describe('the tree’s reading of emphasis, beside the outputs’', () => {
  it('reads every text statement of the corpus, and the hard cases, to the same pieces', () => {
    const differences = sideBySide({
      sheets: [...corpus(), EDGES],
      units: textStatements,
      old: (entry: SyntaxNode) => piecesOf(emphasised(joinedText(statementOf(entry).lines))),
      new: (entry: SyntaxNode) => treePieces(statementNodeOf(entry)),
    })
    expect(report(differences.filter((d) => !KNOWN.has(d.at)))).toBe('')
    expect(differences.map((d) => d.at)).toEqual([...KNOWN])
  })
})
