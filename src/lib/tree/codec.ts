/**
 * A sheet's text to its tree (encode), and back (decode): `decode(encode(text))`
 * is the text exactly, character for character, whatever it is (line endings,
 * tabs, trailing spaces, lines that don't read as anything are kept as they are).
 * A tree is plain data, so it goes through JSON (or an HTTP request) and back unchanged.
 *
 * The tree's top level is the sheet's entries; a line that opens a body
 * (`@scope(Title) {`, `@import(…)`) makes a block: its head (the opener's entry), its
 * body (a node of the entries in it, blocks inside it as nodes of their own,
 * and rows), and its closer (the closing line's entry), if it has one. An
 * entry is one thing a body says: its indentation, its statement, and the
 * spaces, note and line ending after it. A statement is a node of its line's
 * kind holding what the line says; for one carried over several lines while its
 * brackets are open, or a unit of lines in a context that groups them (a text
 * block's paragraph: grammar.ts LineGrouping), of its first line's kind,
 * holding all its lines' parts in order, the indentation and line endings
 * inside it among them. It's built from
 * the sheet's lines read one at a time (stream.ts), as the editor reads them,
 * each line's read cached: only the grouping is done here.
 */
import { STATEMENT_BODY, contextInfo, readsExpression, readsText, type LineGrouping } from './grammar.ts'
import { readHeldText, readText } from './text.ts'
import { readStatement } from './expressions.ts'
import { CURRENT_SCHEMA, NODE_KIND, TOKEN_KIND, isToken, type Part, type SheetTree, type SyntaxNode } from './nodes.ts'
import { AFTER_SAID, keepStatementLines, splitLines } from './lines.ts'
import { LINE_ROLE, TOP, stepLine } from './stream.ts'
import './core.ts'

/**
 * A node being built: its kind (none: the sheet's top), its parts so far (a
 * block's body; a statement's lines), rows being gathered, and a block's head
 * and closer, each an entry.
 */
interface Builder {
  readonly kind?: string
  readonly parts: Part[]
  rows?: { kind: string; text: string }
  /** A unit of lines being gathered (a paragraph's, in a text block), and how its context groups them. */
  unit?: { lines: SyntaxNode[]; grouping: LineGrouping }
  readonly head?: SyntaxNode
  closer?: SyntaxNode
}

/** A sheet's text as a tree, in the current schema. */
export function encode(source: string): SheetTree {
  const open: Builder[] = [{ parts: [] }]
  let state = TOP
  /** The innermost node being built: its rows gathered into one node, and it's done. */
  const finish = () => {
    const builder = open.pop()!
    flushRows(builder)
    flushUnit(builder)
    open.at(-1)!.parts.push(builder.kind === STATEMENT_BODY ? entryOf(builder.parts as SyntaxNode[], true) : blockOf(builder))
  }
  // (A block on one line, `@center { x = a + b }`, is its pieces, each as the line it would be: stream.ts.)
  const steps = splitLines(source).flatMap((line) => {
    const step = stepLine(state, line)
    state = step.state
    return step.pieces ?? [step]
  })
  for (const step of steps) {
    // (A body that ended before this line, where the indentation did: one builder each.)
    step.ended.forEach(() => finish())
    const top = open.at(-1)!
    if (step.role === LINE_ROLE.row) {
      // (Rows are gathered into one node: its text is theirs, one token.)
      top.rows ??= { kind: contextInfo(step.context).lineKind, text: '' }
      top.rows.text += textOf(step.node)
    } else if (step.role === LINE_ROLE.line && top.kind !== STATEMENT_BODY && grouped(top, step.node, contextInfo(step.context).grouping)) {
      // (A line of a unit, a paragraph's: gathered with the unit's other lines, as one entry.)
    } else {
      flushRows(top)
      flushUnit(top)
      // A block's opener is its head, and its closer its closer, each an entry; a line, an entry of its body.
      // (A statement's lines stay lines, until they're one entry: its opener the first, its closing line the last.)
      if (step.role === LINE_ROLE.opener) {
        const kind = step.body!.node
        open.push(kind === STATEMENT_BODY ? { kind, parts: [step.node] } : { kind, parts: [], head: entryOfLine(step.node) })
      } else if (top.kind === STATEMENT_BODY) top.parts.push(step.node)
      else if (step.role === LINE_ROLE.closer) top.closer = entryOfLine(step.node)
      else top.parts.push(entryOfLine(step.node))
      if (step.role === LINE_ROLE.closer) finish()
    }
  }
  // Bodies still open at the end (not closed, or running to it).
  while (open.length > 1) finish()
  flushRows(open[0])
  flushUnit(open[0])
  return { schema: CURRENT_SCHEMA, body: open[0].parts as SyntaxNode[] }
}

/**
 * Each line's entry, by the line's node: a line's node is read once and shared
 * between trees (lines.ts), so its entry is made once and shared too.
 */
const entries = new WeakMap<SyntaxNode, SyntaxNode>()

/** A line on its own, as an entry (made once for each line's node). */
function entryOfLine(line: SyntaxNode): SyntaxNode {
  let entry = entries.get(line)
  if (!entry) {
    entry = entryOf([line], false)
    entries.set(line, entry)
  }
  return entry
}

/**
 * Lines as one entry: their indentation, then their statement, a node of the
 * first line's kind holding their parts in order up to what follows what they
 * say (the spaces, note and line ending after it), which are the entry's. A
 * statement carried over several lines (`carried`) holds the indentation, line
 * endings and notes inside it. A statement that says an expression (a
 * calculation, a constant) has it read into nodes (expressions.ts). The lines
 * are kept with the entry and with its statement (keepStatementLines), each as it was read.
 */
function entryOf(lines: readonly SyntaxNode[], carried: boolean): SyntaxNode {
  const kind = lines[0].kind
  // (A statement that says text is read whole, its lines' text as one; a title's or a cell's text is read as one too: text.ts.)
  const parts = readsText(kind) ? readText(lines) : readHeldText(lines.flatMap((line) => line.parts))
  const [first] = parts
  const start = first && isToken(first) && first.t === TOKEN_KIND.indent ? 1 : 0
  const followsSaid = (p: Part) => isToken(p) && AFTER_SAID.has(p.t)
  let end = parts.length
  while (end > start && followsSaid(parts[end - 1])) end--
  // (A statement that says an expression has it read into nodes: what applies to what.)
  const said = parts.slice(start, end)
  const statement = Object.freeze({ kind, parts: Object.freeze(readsExpression(kind) ? readStatement(said) : said) })
  const entry = Object.freeze({ kind: NODE_KIND.entry, parts: Object.freeze([...parts.slice(0, start), statement, ...parts.slice(end)]) })
  const kept = { lines, carried }
  keepStatementLines(entry, kept)
  keepStatementLines(statement, kept)
  return entry
}

/** An entry's statement: the one node among its parts. */
export const statementNodeOf = (entry: SyntaxNode): SyntaxNode => entry.parts.find((p): p is SyntaxNode => !isToken(p))!

/** A block, built: its head, its body (the entries and blocks in it, and rows), and its closer if it has one (one not closed runs to the end). */
function blockOf(builder: Builder): SyntaxNode {
  const body = Object.freeze({ kind: NODE_KIND.body, parts: Object.freeze(builder.parts) })
  const parts = builder.closer ? [builder.head!, body, builder.closer] : [builder.head!, body]
  return Object.freeze({ kind: builder.kind!, parts: Object.freeze(parts) })
}

/** The parts of a block: its head (the entry of its opener), its body's parts, and its closer (the entry of its closing line), if it has one. */
export interface BlockParts {
  readonly head: SyntaxNode
  readonly body: readonly SyntaxNode[]
  readonly closer?: SyntaxNode
}

/** A block's parts (see BlockParts). */
export function blockParts(block: SyntaxNode): BlockParts {
  const [head, body, closer] = block.parts as readonly SyntaxNode[]
  return { head, body: body.parts as readonly SyntaxNode[], closer }
}

/**
 * Whether a line is gathered into a unit, in a context whose lines are grouped
 * (a text block's paragraphs): it carries on the unit open, or starts one (the
 * unit open before it, if any, done).
 */
function grouped(builder: Builder, line: SyntaxNode, grouping: LineGrouping | undefined): boolean {
  if (!grouping) return false
  const { unit } = builder
  if (unit && unit.grouping === grouping && grouping.carriesOn(unit.lines, line)) {
    unit.lines.push(line)
    return true
  }
  flushRows(builder)
  flushUnit(builder)
  if (!grouping.starts(line)) return false
  builder.unit = { lines: [line], grouping }
  return true
}

/** A unit gathered in a node being built, as one entry in its parts: a line's own, or one statement of its lines. */
function flushUnit(builder: Builder): void {
  if (!builder.unit) return
  const { lines } = builder.unit
  builder.parts.push(lines.length === 1 ? entryOfLine(lines[0]) : entryOf(lines, true))
  builder.unit = undefined
}

/** Rows gathered in a node being built, as one node in its parts. */
function flushRows(builder: Builder): void {
  if (!builder.rows) return
  const { kind, text } = builder.rows
  builder.parts.push(Object.freeze({ kind, parts: Object.freeze([Object.freeze({ t: TOKEN_KIND.rows, text })]) }))
  builder.rows = undefined
}

/**
 * Each node's text, kept by the node: nodes are frozen and shared between trees
 * (see lines.ts), so an unchanged line's text is joined once.
 */
const texts = new WeakMap<SyntaxNode, string>()

/** A part's text: a token's own, or a node's parts joined. */
export function textOf(part: Part): string {
  if (isToken(part)) return part.text
  let text = texts.get(part)
  if (text === undefined) {
    text = part.parts.map(textOf).join('')
    // (Only frozen nodes are kept: a node made elsewhere, from JSON, may still change.)
    if (Object.isFrozen(part)) texts.set(part, text)
  }
  return text
}

/** A tree's text, exactly as it was encoded from. Throws for a tree in any schema but this MathScribe's. */
export function decode(tree: SheetTree): string {
  if (tree.schema !== CURRENT_SCHEMA) throw new Error(`A tree in schema "${tree.schema}" can't be read: this is ${CURRENT_SCHEMA}.`)
  return tree.body.map(textOf).join('')
}
