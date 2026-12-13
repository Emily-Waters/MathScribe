/**
 * The core's grammar: its contexts and its kinds of line, in the order a line
 * is offered them (after any module's), as the reading layer reads them.
 */
import {
  BLOCK_CLOSE, BLOCK_OPEN, DISPLAY_MATHS_MARK, LAYOUT_STYLE, PARAGRAPH_LEADING_MARK, PARAGRAPH_MARK, PROSE_LAYOUTS,
  TEXT_BULLET, TEXT_HEADING, TEXT_LEADING_MARK, TEXT_NUMBERED, TEXT_QUOTE, TEXT_RULE, TITLED_BLOCK, CONSTANTS_BLOCK, LATEX_BLOCK, type LayoutStyle, type OpenerWords,
} from '../syntax.ts'
import { HEADING_MARKS, LAYOUT_SYNTAX, STEPS_SYNTAX } from '../syntax.ts'
import { BODY_END, CONTENT, GRAMMAR_CORE, declareContexts, declareLineSyntaxes, type LineGrouping, type LineSyntax } from './grammar.ts'
import { LINE_CONTEXT, NODE_KIND, TOKEN_KIND, type SyntaxNode } from './nodes.ts'
import { isTokenOf } from './lexer.ts'
import { isLayout, tokensOf } from './tokens.ts'
import { importOf, lexLine, lineShape, returnedOf } from './shapes.ts'
import type { LineLead } from './lines.ts'

// (A heading's `#`s at the start of a line are the language's: syntax/text.ts.)
export { HEADING_MARKS }

/** A line in the sheet (or a block in it). */
const SHEET = [LINE_CONTEXT.sheet] as const

/** A line of prose: in a text block, or on a title page. */
const PROSE = [LINE_CONTEXT.prose, LINE_CONTEXT.titlePage] as const

/** Whether a line ends with a block's `{` (before its note). */
const opensBlock = (body: string) => body.endsWith(BLOCK_OPEN)

/** Whether a line opens a function's block: a function's head, its `=`, and nothing after it but the `{` (`f(x, y) = {`). */
function opensFunction(body: string): boolean {
  if (!opensBlock(body)) return false
  const shape = lineShape(body.slice(0, -BLOCK_OPEN.length))
  return shape.target?.kind === NODE_KIND.functionHead && shape.value === ''
}

const SYNTAXES: LineSyntax[] = [
  {
    kind: NODE_KIND.constantsOpener, contexts: SHEET, content: CONTENT.opener,
    opener: { words: [CONSTANTS_BLOCK] },
    opens: { node: NODE_KIND.constants, context: LINE_CONTEXT.constants, ends: BODY_END.brace },
  },
  {
    // `# Kinematics {`: not a heading, but a block written as one, which its reader says to write as `@scope(# Kinematics) {`.
    kind: NODE_KIND.blockOpener, contexts: SHEET, content: CONTENT.headedOpener,
    matches: (_, _split, lead) => lead().marks !== '' && lead().opens,
    opens: { node: NODE_KIND.block, context: LINE_CONTEXT.sheet, ends: BODY_END.closer },
  },
  { kind: NODE_KIND.heading, contexts: SHEET, content: CONTENT.heading, matches: (_, _split, lead) => lead().marks !== '' },
  {
    kind: NODE_KIND.paragraph, contexts: SHEET, content: CONTENT.text, mark: PARAGRAPH_LEADING_MARK,
    matches: (trimmed) => trimmed.startsWith(PARAGRAPH_MARK),
  },
  {
    kind: NODE_KIND.latexOpener, contexts: SHEET, content: CONTENT.rawOpener,
    matches: (_, _split, lead) => isRawOpener(lead(), true),
    opens: { node: NODE_KIND.latexBlock, context: LINE_CONTEXT.latex, ends: BODY_END.braceAlone },
  },
  { kind: NODE_KIND.latex, contexts: SHEET, content: CONTENT.rawOpener, matches: (_, _split, lead) => isRawOpener(lead(), false) },
  {
    kind: NODE_KIND.importLine, contexts: SHEET, content: CONTENT.expression,
    matches: (_, split) => importOf(lexLine(split().body)) !== undefined,
    opens: { node: NODE_KIND.import, context: LINE_CONTEXT.data, ends: BODY_END.indent },
  },
  { kind: NODE_KIND.blockCloser, contexts: SHEET, content: CONTENT.noted, matches: (_, split) => split().body === BLOCK_CLOSE },
  {
    // `@text(Discussion) {`: lines of prose, Markdown, not calculations.
    kind: NODE_KIND.proseOpener, contexts: SHEET, content: CONTENT.opener,
    matches: (_, _split, lead) => lead().titled?.name === TITLED_BLOCK.text || proseLayoutOf(lead().opener) === LAYOUT_STYLE.text,
    opens: { node: NODE_KIND.prose, context: LINE_CONTEXT.prose, ends: BODY_END.brace },
  },
  {
    // `@titlepage {`: lines of prose, each one of its own.
    kind: NODE_KIND.proseOpener, contexts: SHEET, content: CONTENT.opener,
    matches: (_, _split, lead) => proseLayoutOf(lead().opener) !== undefined,
    opens: { node: NODE_KIND.prose, context: LINE_CONTEXT.titlePage, ends: BODY_END.brace },
  },
  {
    kind: NODE_KIND.layoutOpener, contexts: SHEET, content: CONTENT.opener,
    matches: (_, _split, lead) => LAYOUT_SYNTAX.read(lead().opener) !== null,
    opens: { node: NODE_KIND.layout, context: LINE_CONTEXT.sheet, ends: BODY_END.closer },
  },
  {
    // `@center {` in prose: some of its lines, laid out (its reader says which layouts go there).
    kind: NODE_KIND.layoutOpener, contexts: PROSE, content: CONTENT.opener,
    matches: (_, _split, lead) => LAYOUT_SYNTAX.read(lead().opener) !== null,
    opens: { node: NODE_KIND.layout, context: LINE_CONTEXT.prose, ends: BODY_END.brace },
  },
  {
    kind: NODE_KIND.stepsOpener, contexts: SHEET, content: CONTENT.opener,
    matches: (_, _split, lead) => STEPS_SYNTAX.read(lead().opener) !== null,
    opens: { node: NODE_KIND.steps, context: LINE_CONTEXT.sheet, ends: BODY_END.closer },
  },
  {
    // `f(x, y) = {`: a function written over several lines, a block whose lines are worked out at each call.
    kind: NODE_KIND.functionOpener, contexts: SHEET, content: CONTENT.functionOpener,
    matches: (_, split, lead) => lead().opens && opensFunction(split().body),
    opens: { node: NODE_KIND.function, context: LINE_CONTEXT.sheet, ends: BODY_END.closer },
  },
  {
    // `@scope(## Kinematics) {`; any other line ending in a `{` is read as one too, which its reader says to write so.
    kind: NODE_KIND.blockOpener, contexts: SHEET, content: CONTENT.opener,
    matches: (_, _split, lead) => lead().opens,
    opens: { node: NODE_KIND.block, context: LINE_CONTEXT.sheet, ends: BODY_END.closer },
  },
  // (What a function gives back, `return z`; anywhere else, its reader says it belongs in a function.)
  { kind: NODE_KIND.functionReturn, contexts: SHEET, content: CONTENT.expression, matches: (_, split) => returnedOf(lexLine(split().body)) !== undefined },
]

/** The prose layout a block's opener is, `@titlepage {`: undefined if it's none. */
function proseLayoutOf(opener: OpenerWords | undefined): LayoutStyle | undefined {
  const style = LAYOUT_SYNTAX.read(opener)?.style
  return style !== undefined && PROSE_LAYOUTS.has(style) ? style : undefined
}

/**
 * Whether a line is a raw block's opener (`@latex {`), its `@` name alone
 * then its `{`: `alone`, with nothing after the `{` (its lines follow), or
 * with its text after it, on one line (`@latex { \frac{a}{b} }`).
 */
function isRawOpener(lead: LineLead, alone: boolean): boolean {
  const name = lead.name
  if (!name || name.words.length !== 1 || name.words[0].name !== LATEX_BLOCK || name.words[0].argument !== undefined) return false
  const after = name.after.trimStart()
  return alone ? after === BLOCK_OPEN : after.startsWith(BLOCK_OPEN)
}

/** A line in a text block. */
const TEXT = [LINE_CONTEXT.prose] as const

/**
 * The kinds of line in a text block (Markdown), each with its mark as a token
 * (syntax/text.ts): any other line is prose, a paragraph's or one carrying on
 * what's before it. (In the order its reader read them: displayed maths first.)
 */
const TEXT_SYNTAXES: LineSyntax[] = [
  {
    kind: NODE_KIND.displayMaths, contexts: TEXT, content: CONTENT.whole, mark: TEXT_LEADING_MARK.displayMaths, endMark: DISPLAY_MATHS_MARK,
    matches: (trimmed) => trimmed.startsWith(DISPLAY_MATHS_MARK),
  },
  { kind: NODE_KIND.rule, contexts: TEXT, content: CONTENT.whole, mark: TEXT_LEADING_MARK.rule, matches: (trimmed) => TEXT_RULE.test(trimmed) },
  { kind: NODE_KIND.textHeading, contexts: TEXT, content: CONTENT.heading, matches: (trimmed) => TEXT_HEADING.test(trimmed) },
  { kind: NODE_KIND.bulletItem, contexts: TEXT, content: CONTENT.text, mark: TEXT_LEADING_MARK.bullet, matches: (trimmed) => TEXT_BULLET.test(trimmed) },
  {
    kind: NODE_KIND.numberedItem, contexts: TEXT, content: CONTENT.text, mark: TEXT_LEADING_MARK.numbered,
    matches: (trimmed) => TEXT_NUMBERED.test(trimmed),
  },
  { kind: NODE_KIND.quote, contexts: TEXT, content: CONTENT.text, mark: TEXT_LEADING_MARK.quote, matches: (trimmed) => TEXT_QUOTE.test(trimmed) },
  {
    kind: NODE_KIND.displayMathsEnd, contexts: TEXT, content: CONTENT.whole, endMark: DISPLAY_MATHS_MARK,
    matches: (trimmed) => trimmed.endsWith(DISPLAY_MATHS_MARK),
  },
]

/** Lines of prose that carry on a paragraph, a quote or a list's item (a line ending in `$$` with no displayed maths open is prose too). */
const PROSE_LINES: ReadonlySet<string> = new Set([NODE_KIND.proseLine, NODE_KIND.displayMathsEnd])

/** The lines that start a unit of text: a paragraph, a quote, a list's item, and displayed maths not ended on its line. */
const STARTS_UNIT: ReadonlySet<string> = new Set([...PROSE_LINES, NODE_KIND.quote, NODE_KIND.bulletItem, NODE_KIND.numberedItem, NODE_KIND.displayMaths])

/**
 * Whether a line in displayed maths ends it: its last token ends with `$$`, its
 * mark (`\int x dx$$`, a `$$` alone) or a line of another kind's (`- x$$`, read as an item's text).
 */
function endsDisplayMaths(line: SyntaxNode): boolean {
  if (line.kind === NODE_KIND.comment) return false
  const last = tokensOf(line.parts).findLast(({ token }) => !isLayout(token))?.token
  return !!last && last.text.endsWith(DISPLAY_MATHS_MARK)
}

/** How many marks a line of displayed maths has: its `$$` at the start, and one at its end. */
const marksOn = (line: SyntaxNode) => line.parts.filter((p) => isTokenOf(p, TOKEN_KIND.marker, DISPLAY_MATHS_MARK)).length

/**
 * How a text block's lines are units, each read as one (TOKENS.md, "A
 * paragraph is read whole"): a paragraph's lines, up to a blank line or a line
 * of another kind; a quote's, its `>` lines and the prose after them; a list's
 * item's, and the prose after it; and displayed maths, every line from its
 * `$$` to the one ending with `$$`, blank ones too. A comment is among a unit's
 * lines, as if it weren't there.
 */
const TEXT_GROUPING: LineGrouping = {
  starts: (line) => STARTS_UNIT.has(line.kind) && !(line.kind === NODE_KIND.displayMaths && marksOn(line) > 1),
  carriesOn: (unit, line) => {
    const [first] = unit
    if (first.kind === NODE_KIND.displayMaths) return unit.length === 1 || !endsDisplayMaths(unit.at(-1)!)
    return PROSE_LINES.has(line.kind) || line.kind === NODE_KIND.comment || (first.kind === NODE_KIND.quote && line.kind === NODE_KIND.quote)
  },
}

declareContexts([
  // (A line in the sheet that's no other kind is a calculation.)
  { name: LINE_CONTEXT.sheet, lineKind: NODE_KIND.calc, content: CONTENT.expression },
  { name: LINE_CONTEXT.prose, lineKind: NODE_KIND.proseLine, content: CONTENT.text, grouping: TEXT_GROUPING },
  { name: LINE_CONTEXT.titlePage, lineKind: NODE_KIND.proseLine, content: CONTENT.text },
  { name: LINE_CONTEXT.latex, lineKind: NODE_KIND.latexLine, content: CONTENT.whole },
  { name: LINE_CONTEXT.constants, lineKind: NODE_KIND.constantLine, content: CONTENT.expression },
  { name: LINE_CONTEXT.data, lineKind: NODE_KIND.data, content: CONTENT.whole, raw: true },
  { name: LINE_CONTEXT.continued, lineKind: NODE_KIND.continuation, content: CONTENT.continuation },
])
declareLineSyntaxes(GRAMMAR_CORE, [...SYNTAXES, ...TEXT_SYNTAXES])
