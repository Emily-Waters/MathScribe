/**
 * Text as each output draws it: headings, block titles, notes and prose split
 * into plain text, subscripts and inline maths, each bold or italic or neither,
 * so the app, LaTeX and Word draw the same text the same way. A block's text
 * and title are made into them as the sheet is read (reading/), so the outputs
 * draw them and read no text; text not from a sheet's line (a note, a
 * module's words) is made into them where it's drawn. (The markup itself is in
 * syntax/text.ts; this adds the engine's modules, whose notation in a
 * subscript is drawn as maths.)
 */
import { moduleSubscriptTex } from '../engine/index.ts'
import {
  SUBSCRIPT, subscriptOf, unescapeEmphasisMarks, unescapeMathsMarks, unescapeSigils, unescapeUnderscores, words, type WordOf,
} from '../syntax.ts'
import { NODE_KIND, TOKEN_KIND, isToken, isValueNode, mathsTex, readTextParts, textOf, valueSource, type Part, type SyntaxNode, type Token } from '../tree/index.ts'
import { TEX_EMPTY_GROUP, TEX_GROUP } from '../latex/syntax.ts'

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

/** Text as it's drawn: its pieces, in order (a block's text and title carry it, made as the sheet is read). */
export type Segments = readonly TitleSegment[]

/** Text's words: what's drawn of each of its pieces, run together (for a comment or a message, which say what's wrong with it). */
export const segmentsText = (segments: Segments) => segments.map((s) => s.value).join('')

/** Text put before segments (` — ` before a note): one piece with the first, if that's plain text too. */
export function withTextBefore(text: string, segments: Segments): Segments {
  const [first, ...rest] = segments
  return first?.kind === TITLE_SEGMENT.text && sameEmphasis(first, {})
    ? [{ ...first, value: text + first.value }, ...rest]
    : [{ kind: TITLE_SEGMENT.text, value: text }, ...segments]
}

/** A title as it's drawn, none if there's nothing to draw. */
export const titleOrNone = (segments: Segments): Segments | undefined => (segments.length ? segments : undefined)

/** Maths alone, as text with only `$…$` in it is drawn (a function block's title: its signature). */
export const mathsSegments = (tex: string): Segments => [{ kind: TITLE_SEGMENT.math, value: tex }]

/** In maths, nothing to put a subscript on: the text before it is its base. */
const EMPTY_BASE = TEX_EMPTY_GROUP

/**
 * What's filled into a sheet's text as it's drawn, as the sheet has it where
 * the text is (reading/sheetReader.ts): its values, and its modules' tokens.
 */
export interface TextFills {
  /** A value, `{{V:4 to mL}}`, from its expression as typed (`V:4 to mL`) and the whole as typed: its LaTeX, or none to leave it as typed. */
  value(source: string, typed: string): string | undefined
  /** A token of a module's (a citation, a formula) as text to draw in its place, read as the sheet's text is; none to leave it as typed. */
  token(token: Token): string | undefined
}

/**
 * Headings, block titles, notes and prose, as the tree reads text
 * (tree/text.ts readTextParts): `2p_z` shows its subscript (as variable names
 * do), `m_{H2O}` a formula as its subscript, `$…$` is inline maths, `**…**`
 * and `*…*` are bold and italic, `[text](https://…)` a link, and an address
 * is as typed. With `fills` (a sheet's text), a value is its value's maths (in
 * inline maths, a group in it) and a module's token as the module draws it;
 * the rest (a value or token without, a mark nothing pairs) is the text it is.
 * Text next to text in the same emphasis is one piece.
 */
export function titleSegments(text: string, fills?: TextFills): Segments {
  const out: TitleSegment[] = []
  const add = (kind: TitleSegmentKind, value: string, emphasis: Emphasis) => {
    const prev = out.at(-1)
    if (kind === TITLE_SEGMENT.text && prev?.kind === TITLE_SEGMENT.text && sameEmphasis(prev, emphasis)) prev.value += value
    else out.push({ kind, value, ...emphasisOf(emphasis) })
  }
  const walk = (parts: readonly Part[], emphasis: Emphasis) => {
    for (const p of parts) {
      if (!isToken(p)) {
        if (p.kind === NODE_KIND.bold) walk(p.parts, { ...emphasis, bold: true })
        else if (p.kind === NODE_KIND.italic) walk(p.parts, { ...emphasis, italic: true })
        else if (p.kind === NODE_KIND.link) walk(linkWords(p), { ...emphasis, href: linkAddress(p) })
        else if (p.kind === NODE_KIND.maths) add(TITLE_SEGMENT.math, mathsTex(p, inMaths), emphasis)
        else {
          const tex = isValueNode(p) ? valueTex(p) : undefined
          if (tex !== undefined) add(TITLE_SEGMENT.math, tex, emphasis)
          else add(TITLE_SEGMENT.text, textOf(p), emphasis)
        }
        continue
      }
      // (A bold or italic node's marks are its emphasis, not its text.)
      if (p.t === TOKEN_KIND.emphasis) continue
      // (What a module draws in a token's place is read as text, in the emphasis the token's in; the token as typed, if it can't be drawn, is its text.)
      const drawn = fills?.token(p)
      if (drawn !== undefined && drawn !== p.text) {
        walk(readTextParts(drawn), emphasis)
        continue
      }
      if (p.t === TOKEN_KIND.subscript) {
        const sub = subscriptOf(p.text.slice(SUBSCRIPT.length))
        // A subscript in a module's notation (`m_{H2O}`, chemistry) is drawn as it says, in maths; anything else is a subscript of text.
        const tex = moduleSubscriptTex(sub)
        if (tex !== undefined) add(TITLE_SEGMENT.math, `${EMPTY_BASE}_{${tex}}`, emphasis)
        else add(TITLE_SEGMENT.sub, sub, emphasis)
      } else add(TITLE_SEGMENT.text, p.text, emphasis)
    }
  }
  const valueTex = (value: SyntaxNode) => fills?.value(valueSource(value), textOf(value))
  // (A value in inline maths goes into it as a group, `$v = {{v}}$`; one that can't be filled stays as typed.)
  const inMaths = (value: SyntaxNode) => {
    const tex = valueTex(value)
    return tex === undefined ? textOf(value) : `${TEX_GROUP.open}${tex}${TEX_GROUP.close}`
  }
  walk(readTextParts(text), {})
  // (Escaped marks, `\_`, `\*`, `\$`, as the marks they stand for.)
  for (const s of out) if (s.kind === TITLE_SEGMENT.text) s.value = unescapeSigils(unescapeMathsMarks(unescapeEmphasisMarks(unescapeUnderscores(s.value))))
  return out
}

/** Whether a piece is in an emphasis, and the same link. */
const sameEmphasis = (a: Emphasis, b: Emphasis) => !!a.bold === !!b.bold && !!a.italic === !!b.italic && a.href === b.href

/** Only the emphasis that's on, and a link if it's one (so text without any is as it always was). */
const emphasisOf = ({ bold, italic, href }: Emphasis): Emphasis =>
  ({ ...(bold && { bold }), ...(italic && { italic }), ...(href !== undefined && { href }) })

/** A link's words: its parts between its `[` and its `]`. */
function linkWords(link: SyntaxNode): readonly Part[] {
  const after = link.parts.slice(1)
  return after.slice(0, after.findIndex((p) => isToken(p) && p.t === TOKEN_KIND.delimiter))
}

/** A link's address. */
const linkAddress = (link: SyntaxNode) => textOf(link.parts.find((p) => isToken(p) && p.t === TOKEN_KIND.address)!)
