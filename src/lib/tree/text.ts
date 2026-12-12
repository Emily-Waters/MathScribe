/**
 * A statement that says text (prose, a paragraph, a heading), read as one:
 * its lines' text joined, as the readers join a paragraph's, read into tokens
 * whole (so markup written over a line break, `$a +` ⏎ `b$`, is read as it's
 * meant), its emphasis paired into bold and italic nodes, and each line break
 * put back where it is (TOKENS.md, "A paragraph is read whole"). Each line keeps
 * its own tokens too (the editor reads a sheet a line at a time): this is the
 * statement's reading, as an expression's statement is read into nodes
 * (expressions.ts).
 *
 *   > The *ramp* is $\mu_k     its lines          a quote's two lines
 *   > \approx 0.05$.           its text, joined   The *ramp* is $\mu_k \approx 0.05$.
 *                              its statement      `>`, ` `, `The `, italic[`*`, `ramp`, `*`],
 *                                                 ` is `, overLines[`$\mu_k`, ⏎, `>`, ` `, `\approx 0.05$`], `.`
 */
import { EMPHASIS_MARK, EMPHASIS_MARKS, MATHS_MARK, MOST_EMPHASIS_MARKS, SUBSCRIPT, regex, src, subscriptOf } from '../syntax.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode, type Token } from './nodes.ts'
import { node, partText } from './lexer.ts'
import { textTokens } from './lines.ts'
import { tokensOf } from './tokens.ts'

/** What joins a paragraph's lines' text, as its reader joins them: a space. */
const LINE_JOIN = ' '

/** The tokens a line's text starts after: its indentation, its mark, and the spaces after them. */
const BEFORE_TEXT: ReadonlySet<string> = new Set([TOKEN_KIND.indent, TOKEN_KIND.marker, TOKEN_KIND.marks, TOKEN_KIND.space])

/** The tokens after a line's text: the spaces after it, and what ends the line. */
const AFTER_TEXT: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.eol])

/** Where a line's text is in it: from one offset to another. */
interface Region {
  readonly from: number
  readonly to: number
}

/**
 * Where a line's text is: after its indentation, its mark and the spaces after
 * it, up to the spaces after it. A quote's keeps the spaces after its `>` but
 * one (`>  two` says ` two`), as its reader reads it. A comment has none.
 */
function regionOf(line: SyntaxNode): Region | undefined {
  if (line.kind === NODE_KIND.comment) return undefined
  const tokens = tokensOf(line.parts)
  let first = 0
  while (first < tokens.length && BEFORE_TEXT.has(tokens[first].token.t)) first++
  let last = tokens.length - 1
  while (last >= first && AFTER_TEXT.has(tokens[last].token.t)) last--
  let from = first < tokens.length ? tokens[first].at : tokens.reduce((n, t) => n + t.token.text.length, 0)
  const to = last >= first ? tokens[last].at + tokens[last].token.text.length : from
  // (A quote's text: from one space after its `>`.)
  const mark = tokens.findIndex((t) => t.token.t === TOKEN_KIND.marker)
  const space = tokens[mark + 1]
  if (line.kind === NODE_KIND.quote && mark >= 0 && space?.token.t === TOKEN_KIND.space) from = Math.min(from, space.at + 1)
  return { from, to: Math.max(from, to) }
}

/** The lines that say text, each with where its text is (a comment says none). */
function saidIn(lines: readonly SyntaxNode[]): { line: SyntaxNode; region: Region }[] {
  return lines.flatMap((line) => {
    const region = regionOf(line)
    return region ? [{ line, region }] : []
  })
}

/** Lines' text, as one: each line's, joined by a space, as a paragraph's reader joins them. */
export const joinedText = (lines: readonly SyntaxNode[]): string =>
  saidIn(lines).map(({ line, region }) => partsBetween(line, region.from, region.to).map(partText).join('')).join(LINE_JOIN)

/** A line's parts from one offset to another, as tokens (a token cut where an offset falls in it). */
function partsBetween(line: SyntaxNode, from: number, to: number): Part[] {
  const out: Part[] = []
  for (const { token, at } of tokensOf(line.parts)) {
    const start = Math.max(from, at)
    const end = Math.min(to, at + token.text.length)
    if (start < end) out.push(start === at && end === at + token.text.length ? token : tokenOf(token.t, token.text.slice(start - at, end - at)))
  }
  return out
}

const tokenOf = (t: string, text: string): Token => Object.freeze({ t, text })

/** Where a line break is in a paragraph's joined text (its joining space), and its parts in the lines: the end of one, the start of the next. */
interface Break {
  readonly at: number
  readonly parts: readonly Part[]
}

/**
 * Lines that say text, as one statement's parts: each line's parts before its
 * text, the text of them all read whole, with its emphasis paired, and each
 * line break where it is, then the last line's parts after its text. Joined,
 * the parts are the lines' text exactly.
 */
export function readText(lines: readonly SyntaxNode[]): Part[] {
  const said = saidIn(lines)
  if (!said.length) return lines.flatMap((l) => l.parts)
  const texts = said.map(({ line, region }) => partsBetween(line, region.from, region.to).map(partText).join(''))
  const joined = texts.join(LINE_JOIN)
  // Each line break: what's after one line's text, every line between (a comment), and what's before the next's.
  const breaks: Break[] = []
  let at = 0
  for (let n = 0; n + 1 < said.length; n++) {
    at += texts[n].length
    const [a, b] = [lines.indexOf(said[n].line), lines.indexOf(said[n + 1].line)]
    const parts = [
      ...partsBetween(said[n].line, said[n].region.to, Infinity),
      ...lines.slice(a + 1, b).flatMap((l) => l.parts),
      ...partsBetween(said[n + 1].line, 0, said[n + 1].region.from),
    ]
    breaks.push({ at, parts })
    at += LINE_JOIN.length
  }
  const read: Part[] = []
  textTokens(joined, read)
  const first = said[0]
  const last = said.at(-1)!
  const lastAt = lines.indexOf(last.line)
  return [
    ...lines.slice(0, lines.indexOf(first.line)).flatMap((l) => l.parts),
    ...partsBetween(first.line, 0, first.region.from),
    ...withBreaks(pairEmphasis(read, joined), 0, breaks),
    ...partsBetween(last.line, last.region.to, Infinity),
    ...lines.slice(lastAt + 1).flatMap((l) => l.parts),
  ]
}

/** The tokens split over a line break as they are, each piece on its line: text, and LaTeX in a maths node. */
const SPLIT_AS_TEXT: ReadonlySet<string> = new Set([TOKEN_KIND.text, TOKEN_KIND.tex])

/**
 * Parts read from a paragraph's joined text, starting at `start` in it, with
 * each line break put back in place of its joining space: a token a break
 * falls in is cut there, its pieces (if it's markup, and there's one on
 * either side) an overLines node holding them and the break.
 */
function withBreaks(parts: readonly Part[], start: number, breaks: readonly Break[]): Part[] {
  const out: Part[] = []
  let at = start
  for (const part of parts) {
    const length = partText(part).length
    const inside = breaks.filter((b) => b.at >= at && b.at < at + length)
    if (!inside.length) out.push(part)
    else if (!isToken(part)) out.push(node(part.kind, withBreaks(part.parts, at, inside)))
    else {
      const pieces: Part[] = []
      let from = 0
      let said = 0
      for (const b of inside) {
        const piece = part.text.slice(from, b.at - at)
        if (piece) {
          pieces.push(tokenOf(part.t, piece))
          said++
        }
        pieces.push(...b.parts)
        from = b.at - at + LINE_JOIN.length
      }
      const piece = part.text.slice(from)
      if (piece) {
        pieces.push(tokenOf(part.t, piece))
        said++
      }
      // (Text over a line break is text on each line; markup over one, `{Na^+` ⏎ `}`, is one thing. Maths's LaTeX
      // is split as text is: its maths node, `$a +` ⏎ `b$`, is the one thing.)
      if (!SPLIT_AS_TEXT.has(part.t) && said > 1) out.push(node(NODE_KIND.overLines, pieces))
      else out.push(...pieces)
    }
    at += length
  }
  return out
}

/**
 * Some text read as a line's is: its tokens (maths, values, links, a module's
 * formulas), its emphasis paired into nodes. The one reading of text, which
 * the outputs draw from (sheet/segments.ts), whether it's from a sheet's
 * line or not (a note, a plot's label).
 */
export function readTextParts(text: string): Part[] {
  return pairEmphasis(textParts(text), text)
}

/** Some text's tokens as the tree reads text, its emphasis not paired (what's between marks is the same either way). */
function textParts(text: string): Part[] {
  const parts: Part[] = []
  textTokens(text, parts)
  return parts
}

/** A piece of text: inline maths (without its dollars) or the plain text between. */
export interface MathsPiece {
  readonly math: boolean
  readonly value: string
}

/**
 * Text split into its inline maths, `$…$` (without the dollars), and the text
 * between, where the tree reads maths in text (so `\$` is a plain dollar, and a
 * dollar in a value, `{{…}}`, is the value's). Text not from a sheet's line
 * (an info line, a text value, a display name) is read as a line's text is.
 */
export function splitInlineMath(text: string): MathsPiece[] {
  const out: MathsPiece[] = []
  let plain = ''
  for (const p of textParts(text)) {
    if (!isMaths(p)) {
      plain += partText(p)
      continue
    }
    if (plain) out.push({ math: false, value: plain })
    plain = ''
    out.push({ math: true, value: mathsTex(p) })
  }
  if (plain) out.push({ math: false, value: plain })
  return out
}

/** Whether a part is inline maths. */
const isMaths = (p: Part): p is SyntaxNode => !isToken(p) && p.kind === NODE_KIND.maths

/** Inline maths's LaTeX as typed, between its dollars: its values as typed in it, or as `value` makes them. */
export const mathsTex = (maths: SyntaxNode, value: (node: SyntaxNode) => string = partText): string =>
  maths.parts.slice(1, -1).map((p) => (!isToken(p) && p.kind === NODE_KIND.value ? value(p) : partText(p))).join('')

/** Text with `fix` made to each part outside its inline maths (the maths left as it is), as splitInlineMath reads it. */
export const outsideMaths = (text: string, fix: (part: string) => string): string =>
  splitInlineMath(text).map((p) => (p.math ? `${MATHS_MARK}${p.value}${MATHS_MARK}` : fix(p.value))).join('')

/**
 * Text with each token of a kind in it (a module's, as its text rule reads it:
 * a formula, `{Na^+}`, a citation, `@cite[1]`) as `fill` makes it; the rest as
 * it is. Only what the tree reads as that token is filled: not in inline maths,
 * a value, a subscript's braces or an address.
 */
export function fillTextTokens(text: string, kind: string, fill: (typed: string) => string): string {
  return fillTokens(text, (t) => (t.t === kind ? fill(t.text) : undefined))
}

/** Text with each token in it as `fill` makes it, if it makes it (a module's, of any kind: see fillTextTokens); the rest as it is. */
export function fillTokens(text: string, fill: (token: Token) => string | undefined): string {
  return textParts(text).map((p) => (isToken(p) ? fill(p) ?? p.text : partText(p))).join('')
}

/**
 * Text with each value in it, `{{V:4 to mL}}`, as `fill` makes it from its
 * expression as typed (`V:4 to mL`), the whole value as typed, and whether
 * it's in inline maths (`$v = {{v}}$`, where it goes in as LaTeX, not as maths
 * of its own); the rest as it is. A value is what the tree reads as a value
 * node.
 */
export function fillValues(text: string, fill: (source: string, typed: string, inMaths: boolean) => string): string {
  const filled = (p: Part, inMaths: boolean): string => {
    if (isToken(p)) return p.text
    if (p.kind === NODE_KIND.value) return fill(valueSource(p), partText(p), inMaths)
    return isMaths(p) ? p.parts.map((q) => filled(q, true)).join('') : partText(p)
  }
  return textParts(text).map((p) => filled(p, false)).join('')
}

/** A value node's expression as typed: what's between its braces. */
export const valueSource = (value: SyntaxNode) => value.parts.slice(1, -1).map(partText).join('')

/** A piece of words: a subscript (as typed after its `_`, without braces), or the text between. */
export interface WordPiece {
  readonly sub: boolean
  readonly value: string
}

/**
 * Words (a display name's, a plot's label) as their text and subscripts, as the
 * tree reads text: `Mass of m_ball` → `Mass of m`, then `ball` lowered;
 * `F_net_x` → `F`, `net`, `x` (each subscript after the one before, as its own
 * piece). A subscript in a link's words counts; one in a value, `{{t_0}}`, or an
 * address doesn't: they stay as typed. The rest (marks, maths) is its text.
 */
export function wordPieces(text: string): WordPiece[] {
  const out: WordPiece[] = []
  const walk = (parts: readonly Part[]) => {
    for (const p of parts) {
      if (!isToken(p)) {
        if (p.kind === NODE_KIND.value) addText(partText(p))
        else walk(p.parts)
      } else if (p.t === TOKEN_KIND.subscript) out.push({ sub: true, value: subscriptOf(p.text.slice(SUBSCRIPT.length)) })
      else addText(p.text)
    }
  }
  const addText = (value: string) => {
    const prev = out.at(-1)
    if (prev && !prev.sub) out[out.length - 1] = { sub: false, value: prev.value + value }
    else out.push({ sub: false, value })
  }
  walk(textParts(text))
  return out
}

// ---------------------------------------------------------------------------
// Emphasis
// ---------------------------------------------------------------------------

/** What a mark (`*` or `**`) turned out to do: open emphasis, close it, or nothing (it's just text). */
const MARK_ROLE = { open: 'open', close: 'close', text: 'text' } as const
type MarkRole = (typeof MARK_ROLE)[keyof typeof MARK_ROLE]

/** One emphasis's marks in a run of them: `*` (1) or `**` (2), and what they do. */
interface Mark {
  readonly size: number
  role: MarkRole
}

/** A space, or other whitespace: what emphasis can't open before, or close after. */
const WHITESPACE = regex(src`\s`)

/** Whether a character is one emphasis can open before, or close after (not a space; maths counts). */
const touches = (c: string | undefined) => c !== undefined && !WHITESPACE.test(c)

/** The last index of an item that passes `test` (undefined if none does). */
function lastIndex<T>(items: readonly T[], test: (item: T) => boolean): number | undefined {
  for (let i = items.length - 1; i >= 0; i--) if (test(items[i])) return i
  return undefined
}

/**
 * A run of `length` marks: what it closes of the marks still `open` (if it
 * comes after something), nearest first, the same kind first (`**a *b**` is
 * bold, with a plain `*`), and what it opens (if it comes before something),
 * added to `open`. Marks opened inside one it closes close nothing: they're text.
 */
function runMarks(open: Mark[], length: number, canClose: boolean, canOpen: boolean): Mark[] {
  if (length > MOST_EMPHASIS_MARKS) return [{ size: length, role: MARK_ROLE.text }]
  const marks: Mark[] = []
  let left = length
  while (canClose && left > 0) {
    const at = lastIndex(open, (o) => o.size === left) ?? lastIndex(open, (o) => o.size <= left)
    if (at === undefined) break
    const opener = open[at]
    open.splice(at)
    opener.role = MARK_ROLE.open
    marks.push({ size: opener.size, role: MARK_ROLE.close })
    left -= opener.size
  }
  if (left > 0 && canOpen) {
    // `***` opens bold, then italic inside it (so `***both***` closes them in the right order).
    const sizes = left === MOST_EMPHASIS_MARKS ? [EMPHASIS_MARKS.bold, EMPHASIS_MARKS.italic] : [left]
    for (const size of sizes) {
      const mark: Mark = { size, role: MARK_ROLE.text }
      open.push(mark)
      marks.push(mark)
    }
  } else if (left > 0) marks.push({ size: left, role: MARK_ROLE.text })
  return marks
}

/** The kinds of node whose text emphasis is paired in, as the text around it: a link's (its text's words). */
const IN_TEXT: ReadonlySet<string> = new Set([NODE_KIND.link])

/** A run of marks in text, and the marks it turned out to be. */
interface Run {
  readonly token: Token
  readonly marks: Mark[]
}

/**
 * Text's parts (read from `text`) with its emphasis paired: each run of marks
 * is the marks it turned out to be, a pair of them a bold or italic node around
 * what's between, and a mark nothing pairs a text token. Marks pair in one run
 * of parts: a link's text, or the text around it (as in CommonMark, a link's
 * brackets come first: `*a [b* c](…)` pairs neither `*`).
 */
export function pairEmphasis(parts: readonly Part[], text: string): Part[] {
  const runs = new Map<Token, Run>()
  let at = 0
  const scan = (inner: readonly Part[]) => {
    const open: Mark[] = []
    for (const part of inner) {
      const length = partText(part).length
      if (isToken(part) && part.t === TOKEN_KIND.emphasis) {
        runs.set(part, { token: part, marks: runMarks(open, length, touches(text[at - 1]), touches(text[at + length])) })
      } else if (!isToken(part) && IN_TEXT.has(part.kind)) {
        scan(part.parts)
        continue
      }
      at += length
    }
  }
  scan(parts)
  return paired(parts, runs)
}

/** The kind of node a pair of marks makes, by how many marks. */
const emphasisKind = (size: number) => (size === EMPHASIS_MARKS.bold ? NODE_KIND.bold : NODE_KIND.italic)

/** One run of parts with its runs' marks in place, each pair in it a node. */
function paired(parts: readonly Part[], runs: ReadonlyMap<Token, Run>): Part[] {
  /** The pairs open, each the parts from its opening mark so far; the outermost first, below what's outside them. */
  const frames: { parts: Part[] }[] = [{ parts: [] }]
  const top = () => frames.at(-1)!.parts
  for (const part of parts) {
    const run = isToken(part) ? runs.get(part) : undefined
    if (!run) {
      top().push(!isToken(part) && IN_TEXT.has(part.kind) ? node(part.kind, paired(part.parts, runs)) : part)
      continue
    }
    for (const mark of run.marks) {
      const marks = EMPHASIS_MARK.repeat(mark.size)
      if (mark.role === MARK_ROLE.open) frames.push({ parts: [tokenOf(TOKEN_KIND.emphasis, marks)] })
      else if (mark.role === MARK_ROLE.close) {
        // (Marks pair nested, in one run of parts: what a mark closes is the last opened.)
        const frame = frames.pop()!
        top().push(node(emphasisKind(mark.size), [...frame.parts, tokenOf(TOKEN_KIND.emphasis, marks)]))
      } else top().push(tokenOf(TOKEN_KIND.text, marks))
    }
  }
  return top()
}

/** The kinds of node reading text whole makes, around its tokens: emphasis, and markup over a line break. */
const TEXT_NODES: ReadonlySet<string> = new Set([NODE_KIND.bold, NODE_KIND.italic, NODE_KIND.overLines])

/** The nodes in a line that hold a piece of text of its own: a block's title, a table's cell. */
const TEXT_HOLDERS: ReadonlySet<string> = new Set([NODE_KIND.title, NODE_KIND.cell])

/**
 * A statement's parts with the text each title or cell in it holds read as a
 * line's text is, its emphasis paired into nodes (`@scope(**Forces** on m) {`):
 * each its own piece of text, so a mark doesn't pair across a cell's `|`.
 */
export function readHeldText(parts: readonly Part[]): Part[] {
  return parts.map((p) => (!isToken(p) && TEXT_HOLDERS.has(p.kind) ? node(p.kind, pairEmphasis(p.parts, partText(p))) : p))
}

/** A statement's parts with the nodes reading its text made taken out again, so its line endings are its own (for a statement from JSON). */
export function unreadText(parts: readonly Part[]): Part[] {
  return parts.flatMap((p): Part[] => {
    if (isToken(p)) return [p]
    if (TEXT_NODES.has(p.kind)) return unreadText(p.parts)
    return TEXT_HOLDERS.has(p.kind) ? [node(p.kind, unreadText(p.parts))] : [p]
  })
}
