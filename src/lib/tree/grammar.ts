/**
 * How a sheet's lines are read into nodes: the grammar, declared as data the
 * core and each module add to (as kinds are, in registry.ts).
 *
 *   LineSyntax   a kind of line: where it can be (its contexts), how to tell
 *                one (the opener it is, or matches, from what it starts and
 *                ends with), and what it opens, if anything (a body)
 *   Context      what a line is inside (the sheet, prose, raw LaTeX,
 *                constants, imported data), and the kind its lines are
 *
 * A line is offered to the syntaxes of its context in order (a module's first,
 * as a module's readers are), and the first that matches is its kind; a line
 * that opens a body (`@scope(Title) {`, `@import(…)`) makes a node holding
 * itself and the lines of its body, up to where the body ends.
 */
import type { NotedLine } from '../syntax.ts'
import { LINE_CONTEXT, type SyntaxNode } from './nodes.ts'
import type { LineLead } from './lines.ts'

/** A line split into what it says and its note (as syntax/notes.ts reads it): what a syntax needs of it. */
export type { NotedLine }

/** How a body ends: at its `}`; at a `}` on its own (raw LaTeX); at the first line not indented further (a blank one too, or not). */
export const BODY_END = {
  /** The first `}` line of its own (a block in the sheet: blocks inside it end at theirs first). */
  closer: 'closer',
  /** The first line starting with `}` (the innermost block's: prose holds no blocks but a layout's, which ends at its own). */
  brace: 'brace',
  /** The first line that's `}` and nothing else (raw LaTeX has braces of its own). */
  braceAlone: 'braceAlone',
  /** The first line that's blank or not indented further (imported data's rows). */
  indent: 'indent',
  /**
   * The line closing the brackets its opener left open (a continued line's);
   * or, if they're never closed, before the first line that's blank or not
   * indented further and doesn't start by closing a bracket.
   */
  brackets: 'brackets',
} as const
export type BodyEnd = (typeof BODY_END)[keyof typeof BODY_END]

/** How a line's content is read into tokens. */
export const CONTENT = {
  /** Its text, then its note (`m = 2.0 kg  // mass`). */
  noted: 'noted',
  /** As `noted`, its text read as an expression into tokens (lexer.ts): a calculation, a constant. */
  expression: 'expression',
  /**
   * As `expression`, for a line carrying on an expression whose brackets are
   * open: its tokens as the lexer reads them, but not read for what it assigns
   * (`v = x / t` there is one of `@table(…)`'s columns, not the line's own name).
   */
  continuation: 'continuation',
  /** All one token: raw LaTeX, imported data (a `//` in it is the text's). */
  whole: 'whole',
  /** Text, as `whole`, but with each value in it, `{{c_Na}}`, read as an expression (outside `$…$` maths): prose. */
  text: 'text',
  /**
   * A row of cells, each its text as `text`, between `|`s (outside inline maths
   * and values): a typed table's row, `1 | {{m_1}} | pale blue`.
   */
  cells: 'cells',
  /** A heading's `#`s, then its title (all of it: a `#` in a title is the title's; values in it as in `text`). */
  heading: 'heading',
  /** A block's opener: its `@` name if it has one, its title and its `{`, then its note (`@list Steps {  // to do`, `Forces {`). */
  opener: 'opener',
  /** A function's block's opener: its head read as an expression is, then its `{`, then its note (`f(x, y) = {  // speed`). */
  functionOpener: 'functionOpener',
  /** A heading's `#`s, then the rest as an `opener` (`# Kinematics {  // part 1`). */
  headedOpener: 'headedOpener',
  /** A raw block's opener: its `@` name and its `{`, then its text all one token (`@latex { \frac{a}{b} }`, on one line). */
  rawOpener: 'rawOpener',
} as const
export type Content = (typeof CONTENT)[keyof typeof CONTENT]

/** What a continued line's body becomes in the tree: one statement's node, not a node holding lines (see CONTINUED). */
export const STATEMENT_BODY = 'statement'

/** What a line opens: the node that holds it and its body, the body's context, and how the body ends. */
export interface Body {
  /** The kind of node holding the line and its body (for a continued line's, STATEMENT_BODY: they become one statement's node). */
  readonly node: string
  /** What the body's lines are inside. */
  readonly context: string
  readonly ends: BodyEnd
}

/**
 * What a line that's an expression opens when it leaves a round or square
 * bracket open, in any context (stream.ts): the lines carrying it on, up to the
 * one closing its brackets.
 *
 *   val = [
 *       1234,
 *       5678
 *   ]
 *
 * Its lines aren't held by a node of their own: they're one statement, whose
 * node (codec.ts) is its first line's kind and holds all their parts.
 */
export const CONTINUED: Body = { node: STATEMENT_BODY, context: LINE_CONTEXT.continued, ends: BODY_END.brackets }

/**
 * A block's opener as a kind of line declares it: its `@` name's words, alone
 * with its `{` (`@chem.species {`, words chem and species); `argument`: its last
 * word can have brackets (`@references(style mla) {`).
 */
export interface OpenerTold {
  readonly words: readonly string[]
  readonly argument?: boolean
}

/** A kind of line. */
export interface LineSyntax {
  /** The kind of node the line is. */
  readonly kind: string
  /** The contexts it can be in. */
  readonly contexts: readonly string[]
  /** How its content is read into tokens. */
  readonly content: Content
  /**
   * Whether a line is one of these, if it isn't told by `opener` alone: given
   * the line, trimmed; split into its body and note; and its lead, what it
   * starts and ends with, read once (lines.ts LineLead: its `#`s, its `@`
   * name, its `{`, the block's opener it is). Each read when it's asked for.
   */
  readonly matches?: (trimmed: string, split: () => NotedLine, lead: () => LineLead) => boolean
  /** The block's opener it is, if that's what tells it: `@chem.species {` (see OpenerTold). */
  readonly opener?: OpenerTold
  /** What it opens, if anything: the lines after it are its body. (Declared, so the schema can list it.) */
  readonly opens?: Body
  /** The kind of token what it says is, before its note, if not `body` (a reaction's: a formula). */
  readonly bodyToken?: string
  /** The mark it starts with, a token of its own before its content (`>` of `> The mass is {{m}}.`, `-` of `- item`). */
  readonly mark?: RegExp
  /** The mark it can end with, a token of its own after its content (displayed maths' `$$`). */
  readonly endMark?: string
}

/**
 * How a context's lines are grouped into units, each one statement over its
 * lines (codec.ts): a paragraph's lines in a text block, read as one.
 */
export interface LineGrouping {
  /** Whether a line starts a unit (a line that doesn't is an entry of its own). */
  starts(line: SyntaxNode): boolean
  /** Whether a line carries on a unit, given its lines so far (one that doesn't ends it). */
  carriesOn(unit: readonly SyntaxNode[], line: SyntaxNode): boolean
}

/** A context: what a line is inside, and what its lines are when no syntax of it matches. */
export interface ContextInfo {
  readonly name: string
  /** The kind of a line in it that no syntax matches. */
  readonly lineKind: string
  readonly content: Content
  /** Whether its lines are kept as one block of text rather than a node each (imported data's rows). */
  readonly raw?: boolean
  /** How its lines are grouped into units, if they are (a text block's paragraphs). */
  readonly grouping?: LineGrouping
}

/** The syntaxes declared, in the order a line is offered them, by who declared them (the core's last). */
const syntaxes: { owner: string; syntax: LineSyntax }[] = []
const contexts = new Map<string, ContextInfo>()

/** The core's name as an owner, whose syntaxes come after every module's. */
export const GRAMMAR_CORE = 'core'

/** Declare kinds of line (a module's are offered a line before the core's, in the order they're declared). */
export function declareLineSyntaxes(owner: string, declared: readonly LineSyntax[]): void {
  const at = owner === GRAMMAR_CORE ? syntaxes.length : syntaxes.findIndex((s) => s.owner === GRAMMAR_CORE)
  syntaxes.splice(at < 0 ? syntaxes.length : at, 0, ...declared.map((syntax) => ({ owner, syntax })))
}

/** Declare contexts. */
export function declareContexts(declared: readonly ContextInfo[]): void {
  for (const c of declared) {
    if (contexts.has(c.name)) throw new Error(`The context "${c.name}" is declared already.`)
    contexts.set(c.name, c)
  }
}

/** The syntaxes a line in a context is offered, in order. */
export const syntaxesIn = (context: string): LineSyntax[] =>
  syntaxes.filter((s) => s.syntax.contexts.includes(context)).map((s) => s.syntax)

/** A context, by name. */
export function contextInfo(name: string): ContextInfo {
  const c = contexts.get(name)
  if (!c) throw new Error(`There's no context "${name}".`)
  return c
}

/** Every syntax declared, with its owner, in the order a line is offered them (for the schema's listing). */
export const declaredLineSyntaxes = () => syntaxes.map(({ owner, syntax }) => ({
  owner, kind: syntax.kind, contexts: syntax.contexts, content: syntax.content, opens: syntax.opens,
}))

/**
 * Whether a kind of node holds lines (a block: what a line opens), rather than
 * being a line (whose nodes are its expression's: a quantity, a call).
 */
export const isBlockKind = (kind: string) => kind === CONTINUED.node || syntaxes.some((s) => s.syntax.opens?.node === kind)

/** Every context declared (for the schema's listing). */
export const declaredContexts = (): readonly ContextInfo[] => [...contexts.values()]

/** The ways of reading a line's content that read it as an expression. */
const EXPRESSION_CONTENTS: ReadonlySet<Content> = new Set([CONTENT.expression, CONTENT.continuation])

/**
 * Whether a kind of line says an expression (a calculation, a constant, a
 * return line, a module's formula line), so its statement reads its expression
 * into nodes (expressions.ts): as its syntax, or the context it's a line of, declares.
 */
export const readsExpression = (kind: string): boolean =>
  syntaxes.some(({ syntax }) => syntax.kind === kind && EXPRESSION_CONTENTS.has(syntax.content))
  || [...contexts.values()].some((c) => c.lineKind === kind && EXPRESSION_CONTENTS.has(c.content))

/** The ways of reading a line's content that read it as text (a heading's title too). */
const TEXT_CONTENTS: ReadonlySet<Content> = new Set([CONTENT.text, CONTENT.heading])

/**
 * Whether a kind of line says text (prose, a paragraph, a heading), so its
 * statement reads its text's emphasis into nodes, and a paragraph's lines are
 * read as one (text.ts): as its syntax, or the context it's a line of, declares.
 */
export const readsText = (kind: string): boolean =>
  syntaxes.some(({ syntax }) => syntax.kind === kind && TEXT_CONTENTS.has(syntax.content))
  || [...contexts.values()].some((c) => c.lineKind === kind && TEXT_CONTENTS.has(c.content))
