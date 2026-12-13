/**
 * A sheet's lines, each read into a node. A line is read the same way wherever
 * it is, given its context (what it's inside: the sheet, prose, raw LaTeX, a
 * function's body), so what's read of a line depends only on its text and its
 * context: that's what's cached, and an edit reads again only the lines it changed.
 *
 * Nodes are frozen, so one node can stand for the same line in every tree it's
 * in (a sheet read again after an edit shares every unchanged line's node), and
 * anything worked out from a node can be kept by the node itself (a WeakMap):
 * its text (codec.ts), and later its evaluation.
 */
import {
  BLOCK_NAME, BLOCK_OPEN, BLOCK_WORD, CELL_SEPARATOR, MEMBER_DOT, ROUND_BRACKETS, COMMENT_START, EMPHASIS_MARK, ESCAPED_MARKS, LINK_ADDRESS, LINK_TEXT, TEXT_ESCAPE, TEXT_LINK, ROW_SEPARATOR, SEPARATOR, SIGIL, TITLED_HEAD, INLINE_MATHS, MATHS_MARK, NOTED_PIECE, VALUE_BRACES, SUBSCRIPT, SUBSCRIPT_IN_WORDS, TEXT_ADDRESS, ADDRESS_STARTS, isSubscriptBase, isComment, lit, readNoted, regex, SPACES, src,
  type BlockWord, type NotedLine, type OpenerWords, type SplitLine, type TitledBlockName, type TitledOpener,
} from '../syntax.ts'
import { CONTENT, contextInfo, syntaxesIn, type Body, type Content, type LineSyntax, type OpenerTold } from './grammar.ts'
import { HEADING_MARKS } from './core.ts'
import { callAt, closesBracket, isTokenOf, lexExpression, listed, node, openBrackets, opensBracket, partText, readAfter, valueAt, withValueNodes } from './lexer.ts'
import { lexLine, lineShape } from './shapes.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode, type Token } from './nodes.ts'
import { isLayout } from './tokens.ts'

/** A line, and what ends it: `\n`, `\r\n`, `\r`, or '' (the last line, if the text doesn't end with one). */
export interface SourceLine {
  text: string
  eol: string
}

/** What ends a line, in any of the ways a text can. */
const LINE_END = regex(src`\r\n|\n|\r`, 'g')

/** A text's lines, each with what ends it; joined, they're the text exactly. */
export function splitLines(source: string): SourceLine[] {
  const lines: SourceLine[] = []
  let start = 0
  for (const m of source.matchAll(LINE_END)) {
    lines.push({ text: source.slice(start, m.index), eol: m[0] })
    start = m.index + m[0].length
  }
  lines.push({ text: source.slice(start), eol: '' })
  return lines
}

/** A line's leading and trailing spaces and tabs, and what's between them. */
const EDGES = regex(src`^(${SPACES})(.*?)(${SPACES})$`, 's')

/** Spaces and tabs at the start or end of a piece. */
const SOME_SPACES = src`[ \t]+`
const LEADING_SPACE = regex(src`^${SOME_SPACES}`)
const TRAILING_SPACE = regex(src`${SOME_SPACES}$`)

const token = (t: string, text: string): Token => Object.freeze({ t, text })

/**
 * A piece of text as a token, with any spaces at its ends as space tokens; or,
 * given `lex`, as the parts it reads: an expression's tokens for what a line
 * says when it's one (lexer.ts), a title's node.
 */
function spaced(t: string, text: string, into: Part[], lex?: (text: string) => readonly Part[]): void {
  const lead = LEADING_SPACE.exec(text)?.[0] ?? ''
  const trail = text.length > lead.length ? TRAILING_SPACE.exec(text)?.[0] ?? '' : ''
  const middle = text.slice(lead.length, text.length - trail.length)
  if (lead) into.push(token(TOKEN_KIND.space, lead))
  if (middle) {
    if (lex) into.push(...lex(middle))
    else into.push(token(t, middle))
  }
  if (trail) into.push(token(TOKEN_KIND.space, trail))
}

/** How a noted line's body (what it says, before its note) is read into tokens. */
type BodyReader = (text: string, into: Part[]) => void

/** A body as it is: one token. */
const plainBody: BodyReader = (text, into) => spaced(TOKEN_KIND.body, text, into)

/** A body that's an expression: its tokens, with what it assigns to (shapes.ts). */
const expressionBody: BodyReader = (text, into) => spaced(TOKEN_KIND.body, text, into, lexLine)

/** A body carrying on an expression: its tokens as they are (lexer.ts), not read for what it assigns. */
const continuationBody: BodyReader = (text, into) => spaced(TOKEN_KIND.body, text, into, lexExpression)

/** A body carrying on an expression, after what the lines before it carry: its tokens as the rest of it (readAfter). */
const tailBody = (carried: readonly Part[]): BodyReader => (text, into) => spaced(TOKEN_KIND.body, text, into, (t) => readAfter(carried, t))

/** A block's `{`, and any spaces after it, at the end of its opener. */
const OPENING_BRACE = regex(src`${lit(BLOCK_OPEN)}${SPACES}$`)

/**
 * A block opener's body: its `@` name at the start, if it has one
 * (`@list`), its `{` at the end, and its title between.
 */
const openerBody: BodyReader = (text, into) => {
  readOpener(text, into)
}

/** A block opener's body read into its tokens (openerBody); and, if it's a titled block's (`@scope(## Kinematics) {`, `@text {`), which, and its title. */
function readOpener(text: string, into: Part[]): TitledOpener | undefined {
  let rest = text
  // (A titled block's, `@scope(## Kinematics) {`: its name, then its title in its brackets, any `#`s first.)
  const titled = TITLED_HEAD.exec(rest)
  const name = titled ? `${SIGIL}${titled.groups!.name}` : BLOCK_NAME.exec(rest)?.[0]
  if (titled?.groups!.open) {
    const { open, title, close } = titled.groups!
    into.push(blockNameNode(name!))
    spaced(TOKEN_KIND.space, rest.slice(name!.length, titled[0].length - open.length - title.length - close.length), into)
    into.push(token(TOKEN_KIND.delimiter, open))
    const marks = HEADING_MARKS.exec(title)?.[0] ?? ''
    if (marks) into.push(token(TOKEN_KIND.marks, marks))
    titleTokens(title.slice(marks.length), into)
    into.push(token(TOKEN_KIND.delimiter, close))
    rest = rest.slice(titled[0].length)
  } else if (name) {
    into.push(blockNameNode(name))
    rest = rest.slice(name.length)
  }
  const brace = OPENING_BRACE.exec(rest)
  titleTokens(brace ? rest.slice(0, brace.index) : rest, into)
  if (brace) {
    into.push(token(TOKEN_KIND.blockOpen, BLOCK_OPEN))
    spaced(TOKEN_KIND.space, brace[0].slice(BLOCK_OPEN.length), into)
  }
  return titled ? { name: titled.groups!.name as TitledBlockName, title: (titled.groups!.title ?? '').trim() } : undefined
}

/** A block's `@` name as typed (BLOCK_NAME), as its node: its `@`, then each word, with the dot before it and its brackets, what's in them a text token. */
function blockNameNode(name: string): SyntaxNode {
  const parts: Part[] = [token(TOKEN_KIND.sigil, SIGIL)]
  for (const m of name.slice(SIGIL.length).matchAll(BLOCK_WORD)) {
    const { dot, name: word, args } = m.groups!
    if (dot) parts.push(token(TOKEN_KIND.delimiter, MEMBER_DOT))
    parts.push(token(TOKEN_KIND.word, word))
    if (args === undefined) continue
    const inside = args.slice(ROUND_BRACKETS.open.length, -ROUND_BRACKETS.close.length)
    parts.push(token(TOKEN_KIND.delimiter, ROUND_BRACKETS.open))
    if (inside) parts.push(token(TOKEN_KIND.text, inside))
    parts.push(token(TOKEN_KIND.delimiter, ROUND_BRACKETS.close))
  }
  return node(NODE_KIND.blockName, parts)
}

/** A block name node's words (blockNameNode): each word, and what's in its brackets if it has them. */
export function blockWords(name: SyntaxNode): BlockWord[] {
  const words: { name: string; argument?: string }[] = []
  let inside: string | undefined
  for (const p of name.parts) {
    if (inside !== undefined) {
      if (isTokenOf(p, TOKEN_KIND.delimiter, ROUND_BRACKETS.close)) {
        words.at(-1)!.argument = inside
        inside = undefined
      } else inside += partText(p)
    } else if (isTokenOf(p, TOKEN_KIND.word)) words.push({ name: (p as Token).text })
    else if (isTokenOf(p, TOKEN_KIND.delimiter, ROUND_BRACKETS.open)) inside = ''
  }
  return words
}

/** What's in a block name's brackets, if it's one word with them (`@table(title "Runs")` → title "Runs"); undefined otherwise. */
export function blockArgument(name: SyntaxNode): string | undefined {
  const words = blockWords(name)
  return words.length === 1 ? words[0].argument : undefined
}

/** The block name node an opener's parts start with, if they do. */
export const blockNameIn = (parts: readonly Part[]): SyntaxNode | undefined => {
  const first = parts[0]
  return first && !isToken(first) && first.kind === NODE_KIND.blockName ? first : undefined
}

/**
 * A block's opener (its statement's node), read for its words: its name's, and
 * what's between them and its `{`, trimmed (undefined if nothing); undefined
 * if it doesn't start with an `@` name or end with its `{`.
 */
export function openerWords(opener: SyntaxNode): OpenerWords | undefined {
  const name = blockNameIn(opener.parts)
  const brace = opener.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.blockOpen))
  if (!name || brace < 0) return undefined
  const title = opener.parts.slice(1, brace).map(partText).join('').trim()
  return title ? { words: blockWords(name), title } : { words: blockWords(name) }
}

/** A line's body read as a block's opener (openerBody), for its words (openerWords); undefined if it isn't one. */
export const openerWordsIn = (body: string): OpenerWords | undefined => openerRead(body)?.words

/** Whether a body could be a block's opener: it starts with an `@` and ends with a `{` (most lines are passed over at once). */
const mayOpen = (body: string) => body.startsWith(SIGIL) && body.trimEnd().endsWith(BLOCK_OPEN)

/** A body read as a block's opener: its tokens, its words, and the titled block it is, if it is one; undefined if it can't be an opener. */
interface OpenerRead {
  readonly text: string
  readonly parts: readonly Part[]
  readonly words?: OpenerWords
  readonly titled?: TitledOpener
}

function openerRead(body: string): OpenerRead | undefined {
  if (!mayOpen(body)) return undefined
  const parts: Part[] = []
  const titled = readOpener(body, parts)
  return { text: body, parts, words: openerWords(node(NODE_KIND.blockOpener, parts)), titled }
}

/**
 * What a line starts and ends with, read once, for which kind of line it is
 * (LineSyntax.matches): a heading's `#`s; its `@` name, with what's after it;
 * whether what it says ends with a block's `{`; and the block's opener it is,
 * if it's one: its words and its title, and the titled block it is
 * (`@scope(## Kinematics) {`). (The opener's tokens are kept for its node.)
 */
export interface LineLead {
  /** A heading's `#`s at its start ('' if it has none). */
  readonly marks: string
  /** Its `@` name at its start (`@latex`, `@columns(2).list`), its words, and what's written after it; undefined without one. */
  readonly name?: { readonly words: readonly BlockWord[]; readonly after: string }
  /** Whether what it says, before its note, ends with a block's `{`. */
  readonly opens: boolean
  /** What it says read as a block's opener, its words and title, if it starts with an `@` name and ends with its `{`. */
  readonly opener?: OpenerWords
  /** The titled block it opens, with its title (`@scope(## Kinematics) {`, `@text {`), if it's one. */
  readonly titled?: TitledOpener
}

/** A line's lead, as read (LineLead), with its body's opener tokens, kept for its node. */
interface ReadLead extends LineLead {
  readonly read?: OpenerRead
}

/** A line's lead (LineLead): `trimmed`, the line; `split`, it split into its body and note; `body`, its body as written (with any spaces before its note). */
function readLead(trimmed: string, split: () => NotedLine, body: () => string): ReadLead {
  const marks = HEADING_MARKS.exec(trimmed)?.[0] ?? ''
  const name = BLOCK_NAME.exec(trimmed)?.[0]
  const said = split().body
  const read = mayOpen(said) ? openerRead(body()) : undefined
  return {
    marks,
    name: name === undefined ? undefined : { words: blockWords(blockNameNode(name)), after: trimmed.slice(name.length) },
    opens: said.endsWith(BLOCK_OPEN),
    opener: read?.words,
    titled: read?.titled,
    read,
  }
}

/** Whether a block's opener is the one a kind of line declares (OpenerTold): its words, none with brackets but the last if it may, and no title. */
export function isOpenerOf(opener: OpenerWords | undefined, told: OpenerTold): boolean {
  if (!opener || opener.title !== undefined || opener.words.length !== told.words.length) return false
  return opener.words.every((w, i) => w.name === told.words[i] && (w.argument === undefined || (told.argument === true && i === told.words.length - 1)))
}

/** Whether a line is of a kind (LineSyntax): the opener it declares, else its matches. */
function tells(syntax: LineSyntax, trimmed: string, split: () => NotedLine, lead: () => LineLead): boolean {
  return syntax.opener ? isOpenerOf(lead().opener, syntax.opener) : syntax.matches!(trimmed, split, lead)
}

/** A block's title: the spaces around it, and between them a title node of its text's tokens, as a line's text is read. */
function titleTokens(text: string, into: Part[]): void {
  spaced(NODE_KIND.title, text, into, (said) => {
    const parts: Part[] = []
    textTokens(said, parts)
    return [node(NODE_KIND.title, parts)]
  })
}

/**
 * A function's block's opener's body: its head as an expression's tokens, with
 * what it assigns to (`f(x, y) =`, a functionHead), then its `{` at the end.
 */
const functionOpenerBody: BodyReader = (text, into) => {
  const brace = OPENING_BRACE.exec(text)
  expressionBody(brace ? text.slice(0, brace.index) : text, into)
  if (brace) {
    into.push(token(TOKEN_KIND.blockOpen, BLOCK_OPEN))
    spaced(TOKEN_KIND.space, brace[0].slice(BLOCK_OPEN.length), into)
  }
}

/**
 * Content with a note, as tokens, from its pieces as readNoted reads them:
 * `m = 2.0 kg  // mass` → body, space, note. Its body is read by `body`: as it
 * is, as an expression, or as a block's opener.
 */
function notedTokens(content: string, into: Part[], body: BodyReader = plainBody, noted = readNoted(content)): void {
  for (const p of noted.pieces) {
    const text = content.slice(p.start, p.end)
    if (p.kind === NOTED_PIECE.body) body(text, into)
    else spaced(TOKEN_KIND.note, text, into)
  }
}

/** A raw block's opener, `@latex { \frac{a}{b} }`: its name, its `{`, then its text (on one line) all one token. */
function rawOpenerTokens(content: string, into: Part[]): void {
  const name = BLOCK_NAME.exec(content)?.[0] ?? ''
  if (name) into.push(blockNameNode(name))
  const rest = content.slice(name.length)
  const at = rest.indexOf(BLOCK_OPEN)
  if (at < 0) return spaced(TOKEN_KIND.text, rest, into)
  spaced(TOKEN_KIND.space, rest.slice(0, at), into)
  into.push(token(TOKEN_KIND.blockOpen, BLOCK_OPEN))
  spaced(TOKEN_KIND.text, rest.slice(at + BLOCK_OPEN.length), into)
}

/** What each line says, read from its tokens once, by its node (nodes are frozen and shared). */
const notedLines = new WeakMap<SyntaxNode, SplitLine>()

/**
 * What a line says, from its tokens: its body, what it says between its layout
 * (`m = 2.0 kg`; '' for a comment or a blank line), and its note, its `note`
 * token's text after the `//` (`mass`), if it has one. A line read another way
 * has its `//` in its text, a heading's or LaTeX's, and no note. `leaving`: a
 * part of it left out (a trailing `,` before a `)` on the line after).
 */
export function notedOf(node: SyntaxNode, leaving = -1): SplitLine {
  const kept = leaving < 0 ? notedLines.get(node) : undefined
  if (kept) return kept
  const parts = node.parts.filter((_, i) => i !== leaving)
  const first = parts.findIndex((p) => !isLayout(p))
  const last = parts.findLastIndex((p) => !isLayout(p))
  const body = first < 0 ? '' : parts.slice(first, last + 1).map(partText).join('').trim()
  const noteToken = parts.find((p) => isTokenOf(p, TOKEN_KIND.note))
  const note = noteToken ? partText(noteToken).slice(COMMENT_START.length).trim() || undefined : undefined
  const noted = Object.freeze({ body, note })
  if (leaving < 0 && Object.isFrozen(node)) notedLines.set(node, noted)
  return noted
}

/**
 * The lines an entry and its statement were built from (codec.ts): each line as
 * it was read, its note included, so what's worked out from them isn't read
 * again; and whether they're a statement carried over several lines (read as
 * one, statements.ts), rather than a line on its own.
 */
export interface KeptLines {
  readonly lines: readonly SyntaxNode[]
  readonly carried: boolean
}

/** The lines each entry, and each entry's statement, was built from, by its node. */
const statementLines = new WeakMap<SyntaxNode, KeptLines>()

/** Keep the lines a node (an entry, or its statement) was built from. */
export const keepStatementLines = (node: SyntaxNode, kept: KeptLines) => statementLines.set(node, kept)

/** The lines a node was built from (undefined for a line's node, or a node made elsewhere, from JSON). */
export const statementLinesOf = (node: SyntaxNode): KeptLines | undefined => statementLines.get(node)

/**
 * A line's content as tokens, read as its kind reads it (`noted`: its content
 * read as a noted line, if it was already; `carried`: for a continuation line,
 * what the lines it carries on carry, lexer.ts carriedParts).
 */
function contentTokens(content: string, style: Content, into: Part[], noted?: NotedLine, syntax?: LineSyntax, carried?: readonly Part[], opened?: OpenerRead): void {
  // (A line's marks, `> words`, `$$x^2$$`: tokens of their own, around its content.)
  if (syntax?.mark || syntax?.endMark) {
    markedTokens(content, syntax, into, (rest) => contentTokens(rest, style, into))
    return
  }
  const bodyToken = syntax?.bodyToken
  if (style === CONTENT.whole) {
    into.push(token(TOKEN_KIND.text, content))
    return
  }
  if (style === CONTENT.text) {
    textTokens(content, into)
    return
  }
  if (style === CONTENT.cells) {
    cellsTokens(content, into)
    return
  }
  if (style === CONTENT.rawOpener) {
    rawOpenerTokens(content, into)
    return
  }
  if (isNoted(style)) {
    // (A line whose body is a token of its own kind, a reaction's formula, has it as that.)
    const body: BodyReader = bodyToken && style === CONTENT.noted ? (text, parts) => spaced(bodyToken, text, parts)
      : carried !== undefined && style === CONTENT.continuation ? tailBody(carried)
        : opened ? (text, parts) => (text === opened.text ? parts.push(...opened.parts) : openerBody(text, parts))
          : BODY_READER[style]
    notedTokens(content, into, body, noted)
    return
  }
  const marks = HEADING_MARKS.exec(content)![0]
  into.push(token(TOKEN_KIND.marks, marks))
  const rest = content.slice(marks.length)
  if (style === CONTENT.heading) {
    const lead = LEADING_SPACE.exec(rest)?.[0] ?? ''
    if (lead) into.push(token(TOKEN_KIND.space, lead))
    textTokens(rest.slice(lead.length), into)
  } else notedTokens(rest, into, openerBody)
}

/** How each kind of noted content's body is read. */
const BODY_READER = {
  [CONTENT.noted]: plainBody,
  [CONTENT.expression]: expressionBody,
  [CONTENT.continuation]: continuationBody,
  [CONTENT.opener]: openerBody,
  [CONTENT.functionOpener]: functionOpenerBody,
} as const satisfies Partial<Record<Content, BodyReader>>

/** The kinds of content read as a noted line: a body, then a note. */
type NotedContent = keyof typeof BODY_READER
const isNoted = (style: Content): style is NotedContent => style in BODY_READER

/** The kinds of content whose body is an expression: whatever brackets it leaves open carry it on over the lines after it. */
const EXPRESSION_CONTENT: ReadonlySet<Content> = new Set([CONTENT.expression, CONTENT.continuation])

/** A module's rule for markup in text (chemistry's formulas, `{Na^+}`): what it reads at a position, if anything. */
export interface TextRule {
  /** What it reads, for the schema's listing. */
  readonly describes: string
  /** The characters what it reads can start with: it's tried only at one of them. */
  readonly starts: string
  read(pos: number, text: string): { parts: Part[]; length: number } | undefined
}

/** The modules' rules for text, by who declared them, tried after inline maths and values. */
const textRules: { owner: string; rule: TextRule; kind?: string }[] = []

/** Declare a module's rules for markup in text, and the kind they make (lines read before are read again). */
export function declareTextRules(owner: string, declared: readonly TextRule[], kind?: string): void {
  textRules.push(...declared.map((rule) => ({ owner, rule, kind })))
  clearLineCache()
}

/** Every text rule declared, with its owner (for the schema's listing). */
export const declaredTextRules = () => listed(textRules)

/** Inline maths at a position. */
const MATHS_AT = regex(INLINE_MATHS, 'y')

/**
 * Inline maths, `$x^2 = {{x^2}}$`, as a node: its dollars, and between them
 * its LaTeX, with each value in it a value node (principle 7: `{{` is a value
 * wherever text is, maths included).
 */
const mathsNode = (typed: string): SyntaxNode => node(NODE_KIND.maths, [
  token(TOKEN_KIND.delimiter, MATHS_MARK), ...withValueNodes(typed.slice(MATHS_MARK.length, -MATHS_MARK.length), TOKEN_KIND.tex, true), token(TOKEN_KIND.delimiter, MATHS_MARK),
])

/** A link at a position. */
const LINK_AT = regex(TEXT_LINK, 'y')

/** The kinds of token a link's text can be made of: words, as typed (maths or a value in it makes no link, as sheet/segments.ts reads one). */
const LINK_TEXT_KINDS: ReadonlySet<string> = new Set([TOKEN_KIND.text, TOKEN_KIND.emphasis, TOKEN_KIND.escape, TOKEN_KIND.subscript, TOKEN_KIND.address])

/** An address in words at a position. */
const ADDRESS_AT = regex(TEXT_ADDRESS, 'y')
/** A subscript in words at a position (its `_`). */
const SUBSCRIPT_AT = regex(SUBSCRIPT_IN_WORDS, 'y')

/** Markup at a position that matches a pattern there: its text as one token of a kind. */
function tokenAt(pattern: RegExp, t: string, text: string, pos: number): { parts: Part[]; length: number } | undefined {
  pattern.lastIndex = pos
  const m = pattern.exec(text)
  return m ? { parts: [token(t, m[0])], length: m[0].length } : undefined
}

/** A link at a position, `[the data](https://…)`, as a node: its brackets, its text's tokens and its address; undefined if there's none. */
function linkAt(text: string, pos: number): { parts: Part[]; length: number } | undefined {
  LINK_AT.lastIndex = pos
  const m = LINK_AT.exec(text)
  if (!m) return undefined
  const { text: linked, url } = m.groups!
  const words: Part[] = []
  textTokens(linked, words)
  if (!words.every((p) => isToken(p) && LINK_TEXT_KINDS.has(p.t))) return undefined
  const link = node(NODE_KIND.link, [
    token(TOKEN_KIND.delimiter, LINK_TEXT.open), ...words, token(TOKEN_KIND.delimiter, LINK_TEXT.close),
    token(TOKEN_KIND.delimiter, LINK_ADDRESS.open), token(TOKEN_KIND.address, url), token(TOKEN_KIND.delimiter, LINK_ADDRESS.close),
  ])
  return { parts: [link], length: m[0].length }
}

/** How long the run of emphasis marks at a position is. */
function emphasisRunAt(text: string, pos: number): number {
  let end = pos
  while (text[end] === EMPHASIS_MARK) end++
  return end - pos
}

/**
 * The markup in text at a position, as tokens: an escaped mark (`\*`), inline
 * maths, a value, a run of emphasis marks, a link, a subscript in words, an
 * address, a module's (a formula), or a builtin called bare (`@name(L)`);
 * undefined if there's none.
 */
function markupAt(text: string, pos: number): { parts: Part[]; length: number } | undefined {
  const c = text[pos]
  if (c === TEXT_ESCAPE && ESCAPED_MARKS.has(text[pos + 1])) {
    const escaped = text.slice(pos, pos + TEXT_ESCAPE.length + 1)
    return { parts: [token(TOKEN_KIND.escape, escaped)], length: escaped.length }
  }
  if (c === MATHS_MARK) {
    MATHS_AT.lastIndex = pos
    const m = MATHS_AT.exec(text)
    if (m) return { parts: [mathsNode(m[0])], length: m[0].length }
  }
  if (text.startsWith(VALUE_BRACES.open, pos)) {
    const value = valueAt(text, pos)
    if (value) return { parts: [value.node], length: value.length }
  }
  if (c === EMPHASIS_MARK) {
    const length = emphasisRunAt(text, pos)
    return { parts: [token(TOKEN_KIND.emphasis, text.slice(pos, pos + length))], length }
  }
  if (c === LINK_TEXT.open) {
    const link = linkAt(text, pos)
    if (link) return link
  }
  // (A subscript in words, `2p_z`: after a letter or digit.)
  if (c === SUBSCRIPT && isSubscriptBase(text[pos - 1])) {
    const sub = tokenAt(SUBSCRIPT_AT, TOKEN_KIND.subscript, text, pos)
    if (sub) return sub
  }
  if (ADDRESS_STARTS.has(c)) {
    const address = tokenAt(ADDRESS_AT, TOKEN_KIND.address, text, pos)
    if (address) return address
  }
  for (const { rule } of textRules) {
    if (!rule.starts.includes(c)) continue
    const read = rule.read(pos, text)
    if (read) return read
  }
  // (A builtin called bare, `@name(L)`: after the modules' rules, so a module's own reading of an `@`, `@cite[1]`, comes first.)
  if (c === SIGIL) {
    const call = callAt(text, pos)
    if (call) return { parts: [call.node], length: call.length }
  }
  return undefined
}

/**
 * Text as tokens: plain text, and its markup: inline maths, `$x^2$` (a `{{` in
 * it is the maths's, as the reader fills values in); each value, `{{V:4 to mL}}`,
 * a value node (its braces, and between them the expression's tokens, lexer.ts);
 * and a module's (chemistry's formulas, `{Na^+}`).
 */
export function textTokens(text: string, into: Part[]): void {
  let plainFrom = 0
  const plainTo = (end: number) => {
    if (end > plainFrom) into.push(token(TOKEN_KIND.text, text.slice(plainFrom, end)))
  }
  for (let pos = 0; pos < text.length;) {
    const read = markupAt(text, pos)
    if (!read) {
      pos++
      continue
    }
    plainTo(pos)
    into.push(...read.parts)
    pos += read.length
    plainFrom = pos
  }
  plainTo(text.length)
}

/**
 * A row of cells, `1 | {{m_1}} | $|x|$`: each cell a node of its text's tokens
 * (as textTokens reads them), the spaces around it outside it, and a `|` between
 * two (one in inline maths or a value is theirs, so the markup is passed over whole).
 */
function cellsTokens(content: string, into: Part[]): void {
  let from = 0
  const cell = (end: number) => {
    const text = content.slice(from, end)
    const said = text.trim()
    if (!said) {
      if (text) into.push(token(TOKEN_KIND.space, text))
      return
    }
    const lead = text.length - text.trimStart().length
    if (lead) into.push(token(TOKEN_KIND.space, text.slice(0, lead)))
    const parts: Part[] = []
    textTokens(said, parts)
    into.push(node(NODE_KIND.cell, parts))
    const tail = text.slice(lead + said.length)
    if (tail) into.push(token(TOKEN_KIND.space, tail))
  }
  for (let pos = 0; pos < content.length;) {
    if (content.startsWith(CELL_SEPARATOR, pos)) {
      cell(pos)
      into.push(token(TOKEN_KIND.delimiter, CELL_SEPARATOR))
      pos += CELL_SEPARATOR.length
      from = pos
      continue
    }
    pos += markupAt(content, pos)?.length ?? 1
  }
  cell(content.length)
}

/**
 * A line with marks, `> words`, `$$x^2$$`: the mark it starts with, the mark
 * it ends with, each a token of its own with the spaces beside it, and between
 * them its content, read by `rest` (as its kind reads it, text or whole).
 */
function markedTokens(content: string, { mark, endMark }: LineSyntax, into: Part[], rest: (text: string) => void): void {
  const lead = mark?.exec(content)?.[0] ?? ''
  if (lead) into.push(token(TOKEN_KIND.marker, lead))
  let middle = content.slice(lead.length)
  const end = endMark && middle.endsWith(endMark) ? endMark : ''
  middle = middle.slice(0, middle.length - end.length)
  const before = LEADING_SPACE.exec(middle)?.[0] ?? ''
  const after = middle.length > before.length ? TRAILING_SPACE.exec(middle)?.[0] ?? '' : ''
  if (before) into.push(token(TOKEN_KIND.space, before))
  const said = middle.slice(before.length, middle.length - after.length)
  if (said) rest(said)
  if (after) into.push(token(TOKEN_KIND.space, after))
  if (end) into.push(token(TOKEN_KIND.marker, end))
}

/** A line, read: its node, and what it opens, if anything. */
export interface ReadLine {
  readonly node: SyntaxNode
  readonly body?: Body
  /**
   * For a line that's an expression, how many round and square brackets it
   * leaves open (fewer than 0: how many more it closes than it opens). Open
   * ones carry the line on over the lines after it (stream.ts).
   */
  readonly brackets?: number
}

/** A line read into a node, in a context, after what the lines before it carry if it carries a line on (not cached: see readLine). */
function parseLine(line: SourceLine, context: string, carried?: readonly Part[]): ReadLine {
  const [, indent, content, trailing] = EDGES.exec(line.text)!
  const parts: Part[] = []
  if (indent) parts.push(token(TOKEN_KIND.indent, indent))
  let kind: string
  let body: Body | undefined
  let brackets: number | undefined
  // (Read for its note once: for which kind of line it is, its tokens, and its reader.)
  let noted: NotedLine | undefined
  if (!content) kind = NODE_KIND.blank
  else if (isComment(content)) {
    kind = NODE_KIND.comment
    parts.push(token(TOKEN_KIND.comment, content))
  } else {
    const notedOnce = () => (noted ??= readNoted(content))
    let lead: ReadLead | undefined
    const bodyOf = () => {
      const piece = notedOnce().pieces.find((p) => p.kind === NOTED_PIECE.body)
      return piece ? content.slice(piece.start, piece.end) : ''
    }
    const leadOnce = () => (lead ??= readLead(content, notedOnce, bodyOf))
    const syntax = syntaxesIn(context).find((s) => tells(s, content, notedOnce, leadOnce))
    const info = contextInfo(context)
    kind = syntax?.kind ?? info.lineKind
    body = syntax?.opens
    const style = syntax?.content ?? info.content
    if (isNoted(style)) notedOnce()
    const start = parts.length
    // (A block's opener's tokens, as its lead read them.)
    const opened = style === CONTENT.opener ? lead?.read : undefined
    contentTokens(content, style, parts, noted, syntax, carried, opened)
    if (EXPRESSION_CONTENT.has(style)) brackets = openBrackets(parts.slice(start)) || undefined
  }
  if (trailing) parts.push(token(TOKEN_KIND.space, trailing))
  if (line.eol) parts.push(token(TOKEN_KIND.eol, line.eol))
  const read = Object.freeze({ node: Object.freeze({ kind, parts: Object.freeze(parts) }), body, brackets })
  return read
}

/** The kinds of token after what a line says: its note, the spaces before it, and its ending. */
export const AFTER_SAID: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.note, TOKEN_KIND.eol])

/**
 * Where in a line's parts the `,` is that what it says ends with (before any
 * note), or -1: `5678,` in a call carried on over several lines,
 * which a trailing comma before its `)` is allowed in.
 */
export function trailingSeparatorAt(line: SyntaxNode): number {
  for (let i = line.parts.length - 1; i >= 0; i--) {
    const p = line.parts[i]
    if (isToken(p) && AFTER_SAID.has(p.t)) continue
    return isTokenOf(p, TOKEN_KIND.delimiter, SEPARATOR) ? i : -1
  }
  return -1
}

/** The last token said in parts, at any depth (before any note); undefined if nothing's said. */
function lastSaid(parts: readonly Part[]): Token | undefined {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]
    if (!isToken(p)) {
      const said = lastSaid(p.parts)
      if (said) return said
    } else if (!AFTER_SAID.has(p.t) && p.t !== TOKEN_KIND.indent) return p
  }
  return undefined
}

/** The first token in parts after the line's indentation and spaces, at any depth (a note too). */
function firstToken(parts: readonly Part[]): Token | undefined {
  for (const p of parts) {
    if (!isToken(p)) {
      const first = firstToken(p.parts)
      if (first) return first
    } else if (p.t !== TOKEN_KIND.indent && p.t !== TOKEN_KIND.space) return p
  }
  return undefined
}

/**
 * Whether a line starts by closing a bracket, as its tokens say: its first token
 * after its indentation is one (`// note )` doesn't; nor does a `]` in a module's
 * settings, one token).
 */
export function startsClosing(line: SyntaxNode): boolean {
  const first = firstToken(line.parts)
  return first?.t === TOKEN_KIND.delimiter && closesBracket(first.text)
}

/**
 * Whether what a line says ends expecting more: an open bracket, or a `,` or
 * `;` (`Fs = [`, `1234,`); undefined if it says nothing (a note alone).
 */
export function endsExpecting(line: SyntaxNode): boolean | undefined {
  const said = lastSaid(line.parts)
  if (!said) return undefined
  return said.t === TOKEN_KIND.delimiter && (opensBracket(said.text) || said.text === SEPARATOR || said.text === ROW_SEPARATOR)
}

/**
 * Whether a line, in a context, would be read as a line of its own: a kind of
 * line there (a `}`, a heading, a block's opener), or one assigning a name
 * (`y = 2`). A comment, or a value (`0.231 N,`), wouldn't.
 */
export function standsAlone(text: string, context: string): boolean {
  const trimmed = text.trim()
  if (isComment(trimmed)) return false
  let noted: NotedLine | undefined
  let lead: LineLead | undefined
  const split = () => (noted ??= readNoted(trimmed))
  const bodyOf = () => {
    const piece = split().pieces.find((p) => p.kind === NOTED_PIECE.body)
    return piece ? trimmed.slice(piece.start, piece.end) : ''
  }
  const leadOnce = () => (lead ??= readLead(trimmed, split, bodyOf))
  return syntaxesIn(context).some((s) => tells(s, trimmed, split, leadOnce)) || lineShape(split().body).target !== undefined
}

/** A block's closing line, `}` with any note: read the same wherever it is. */
export function parseCloser(line: SourceLine): SyntaxNode {
  return readLine(line, CLOSER_CONTEXT).node
}

/** The context closing lines are cached under (not one a body can be in). */
const CLOSER_CONTEXT = 'closer'

// ---------------------------------------------------------------------------
// The cache
// ---------------------------------------------------------------------------

/**
 * How many lines' nodes are kept: plenty for the sheets open while editing
 * (a long one, with imported data, is a few thousand lines), and the least
 * recently read go first.
 */
export const LINE_CACHE_SIZE = 20_000

/** Between the parts of a cache key, a character a line can't have. */
const KEY_JOIN = '\u0000'

/** Lines read, by context, what's carried (a continuation line's), text and ending: least recently read first. */
const cache = new Map<string, ReadLine>()

/**
 * A line read, the cached one if this line, in this context, has been read
 * before. `carried`: for a line carrying on a continued line, what the lines
 * before it carry, which the line is read as the rest of (lexer.ts readAfter).
 */
export function readLine(line: SourceLine, context: string, carried?: readonly Part[]): ReadLine {
  const key = [context, carried ? JSON.stringify(carried) : '', line.eol, line.text].join(KEY_JOIN)
  let read = cache.get(key)
  if (read) {
    // (Read again: now the most recently read.)
    cache.delete(key)
  } else {
    read = context === CLOSER_CONTEXT ? closerLine(line) : parseLine(line, context, carried)
    if (cache.size >= LINE_CACHE_SIZE) cache.delete(cache.keys().next().value!)
  }
  cache.set(key, read)
  return read
}

/** A closing line, `}  // end`: its brace and any note, as tokens. */
function closerLine(line: SourceLine): ReadLine {
  const [, indent, content, trailing] = EDGES.exec(line.text)!
  const parts: Part[] = []
  if (indent) parts.push(token(TOKEN_KIND.indent, indent))
  const noted = readNoted(content)
  // (Its `}` is a closing brace, as its opener's `{` is an opening one: coloured, and matched, alike.)
  notedTokens(content, parts, (text, into) => spaced(TOKEN_KIND.blockClose, text, into), noted)
  if (trailing) parts.push(token(TOKEN_KIND.space, trailing))
  if (line.eol) parts.push(token(TOKEN_KIND.eol, line.eol))
  return Object.freeze({ node: Object.freeze({ kind: NODE_KIND.blockCloser, parts: Object.freeze(parts) }) })
}

/** Forget every line read (for tests). */
export const clearLineCache = () => cache.clear()
