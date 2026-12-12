/**
 * Text as each output draws it: headings, block titles, notes and prose split
 * into plain text, subscripts and inline maths, each bold or italic or neither,
 * so the app, LaTeX and Word draw the same text the same way. (The markup itself
 * is in syntax/text.ts; this adds the engine's modules, whose notation in a
 * subscript is drawn as maths.)
 */
import { moduleSubscriptTex } from '../engine/index.ts'
import {
  MATHS_MARK, TEXT_ADDRESS, TEXT_SUBSCRIPT, subscriptOf, unescapeEmphasisMarks, unescapeMathsMarks, unescapeUnderscores, words, type WordOf,
} from '../syntax.ts'
import { NODE_KIND, TOKEN_KIND, isToken, readTextParts, textOf, type Part, type SyntaxNode } from '../tree/index.ts'
import { TEX_EMPTY_GROUP } from '../latex/syntax.ts'

/** Each kind of piece of text: plain text, a subscript, or inline maths. */
export const TITLE_SEGMENT = words({ text: 'text', sub: 'sub', math: 'math' })
export type TitleSegmentKind = WordOf<typeof TITLE_SEGMENT>

/** The emphasis a piece of text is in (`**bold**`, `*italic*`), and the address it links to (`[text](https://…)`). */
export interface Emphasis {
  bold?: boolean
  italic?: boolean
  href?: string
}

/** A piece of text, of one kind, in its emphasis. */
export interface TitleSegment extends Emphasis {
  kind: TitleSegmentKind
  value: string
}

/** In maths, nothing to put a subscript on: the text before it is its base. */
const EMPTY_BASE = TEX_EMPTY_GROUP

/**
 * Headings, block titles, notes and prose: `2p_z` shows its subscript (as
 * variable names do), `m_{H2O}` a formula as its subscript, `$…$` is inline
 * maths, `**…**` and `*…*` are bold and italic, and `[text](https://…)` a link.
 */
export function titleSegments(text: string): TitleSegment[] {
  const out: TitleSegment[] = []
  for (const piece of emphasised(text)) {
    const emphasis = emphasisOf(piece)
    const plain = (s: string) => {
      if (s) out.push({ kind: TITLE_SEGMENT.text, value: unescapeMathsMarks(unescapeEmphasisMarks(unescapeUnderscores(s))), ...emphasis })
    }
    if (piece.math) {
      out.push({ kind: TITLE_SEGMENT.math, value: piece.value, ...emphasis })
      continue
    }
    // An address in the text (`https://example.com/run_1`) is as typed: no subscripts in it.
    const addresses = [...piece.value.matchAll(TEXT_ADDRESS)].map((a) => ({ from: a.index, to: a.index + a[0].length }))
    const inAddress = (at: number) => addresses.some((a) => at >= a.from && at < a.to)
    let last = 0
    for (const m of piece.value.matchAll(TEXT_SUBSCRIPT)) {
      if (inAddress(m.index)) continue
      plain(piece.value.slice(last, m.index))
      const sub = subscriptOf(m.groups!.subscript)
      // A subscript in a module's notation (`m_{H2O}`, chemistry) is drawn as it says, in maths; anything else is a subscript of text.
      const tex = moduleSubscriptTex(sub)
      out.push(tex !== undefined
        ? { kind: TITLE_SEGMENT.math, value: `${EMPTY_BASE}_{${tex}}`, ...emphasis }
        : { kind: TITLE_SEGMENT.sub, value: sub, ...emphasis })
      last = m.index + m[0].length
    }
    plain(piece.value.slice(last))
  }
  return out
}

/** Only the emphasis that's on, and a link if it's one (so text without any is as it always was). */
const emphasisOf = ({ bold, italic, href }: Emphasis): Emphasis =>
  ({ ...(bold && { bold }), ...(italic && { italic }), ...(href !== undefined && { href }) })

// ---------------------------------------------------------------------------
// Emphasis
// ---------------------------------------------------------------------------

/** Text or inline maths, in its emphasis. */
interface Emphasised extends Emphasis {
  math: boolean
  value: string
}

/**
 * Text split into its maths, emphasis and links, as the tree reads it
 * (tree/text.ts readTextParts): bold and italic nodes, a link's words, maths;
 * the rest (a value, a formula, a mark nothing pairs) as the text it is.
 * Text next to text in the same emphasis is one piece.
 */
function emphasised(text: string): Emphasised[] {
  const out: Emphasised[] = []
  const add = (math: boolean, value: string, emphasis: Emphasis) => {
    const prev = out.at(-1)
    if (!math && prev && !prev.math && !!prev.bold === !!emphasis.bold && !!prev.italic === !!emphasis.italic && prev.href === emphasis.href) prev.value += value
    else out.push({ math, value, bold: !!emphasis.bold, italic: !!emphasis.italic, href: emphasis.href })
  }
  const walk = (parts: readonly Part[], emphasis: Emphasis) => {
    for (const p of parts) {
      if (isToken(p)) {
        // (A bold or italic node's marks are its emphasis, not its text.)
        if (p.t === TOKEN_KIND.emphasis) continue
        if (p.t === TOKEN_KIND.maths) add(true, p.text.slice(MATHS_MARK.length, -MATHS_MARK.length), emphasis)
        else add(false, p.text, emphasis)
      } else if (p.kind === NODE_KIND.bold) walk(p.parts, { ...emphasis, bold: true })
      else if (p.kind === NODE_KIND.italic) walk(p.parts, { ...emphasis, italic: true })
      else if (p.kind === NODE_KIND.link) walk(linkWords(p), { ...emphasis, href: linkAddress(p) })
      else add(false, textOf(p), emphasis)
    }
  }
  walk(readTextParts(text), {})
  return out
}

/** A link's words: its parts between its `[` and its `]`. */
function linkWords(link: SyntaxNode): readonly Part[] {
  const after = link.parts.slice(1)
  return after.slice(0, after.findIndex((p) => isToken(p) && p.t === TOKEN_KIND.delimiter))
}

/** A link's address. */
const linkAddress = (link: SyntaxNode) => textOf(link.parts.find((p) => isToken(p) && p.t === TOKEN_KIND.address)!)
