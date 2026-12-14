/**
 * Reading a sheet: its tree (src/lib/tree), node by node, each read by the
 * reader of its kind (readers.ts), into blocks; and what the readers share while
 * it's read: the Calculator, the blocks open around the line, the blank lines
 * before it, and the section numbers so far.
 */
import { Calculator, filledValueTex, sheetModules, shownOn, typesetToken, type CalcOptions, type EngineModule } from '../engine/index.ts'
import type { VariableSummary } from '../sheet/values.ts'
import { titleOrNone, titleSegments, type Segments } from '../sheet/segments.ts'
import { BLOCK_CLOSE, EXACT_SETTING, LAYOUT_STYLE, LAYOUT_SYNTAX, DISPLAY, SIGIL, SUB_LIST_MARKER, closesBlock } from '../syntax.ts'
import { BLOCK_KIND, type Block, type Display, type GroupBlock, type LayoutBlock } from '../sheet/blocks.ts'
import { NODE_KIND, TOKEN_KIND, blockParts, encode, fillTokens, fillValues, isBlockKind, isToken, splitLines, statementNodeOf, statementOf, type SyntaxNode, type Token } from '../tree/index.ts'
import type { ConstantDeclaration } from './lineSyntax.ts'
import { Line, SHEET_CONTEXT, readsLines, type LineContext, type NodeReader, type TreeItem } from './reader.ts'
import { lineReaders } from './readers.ts'

/** A whole sheet, evaluated: its blocks, and the variables it ends with. */
export interface Sheet {
  blocks: Block[]
  variables: VariableSummary[]
}

/** A block that holds the lines after it until it's closed: a `{ }` group, a layout block, or a sub-list. */
export type OpenBlock = GroupBlock | LayoutBlock

/** Between the parts of what's read ahead's key: a character a line can't have. */
const AHEAD_JOIN = '\n'

/** A sheet's text read into its tree: its lines, as written (without what ends each), and its items at the top. */
export interface SheetTree {
  readonly lines: readonly string[]
  readonly items: readonly TreeItem[]
}

/** A sheet's text read into its tree (the tree's reading of each line is kept, so a sheet read again is quick). */
export const sheetTree = (source: string): SheetTree => ({
  lines: splitLines(source).map((l) => l.text),
  items: itemsOf(encode(source).body, { at: 0 }),
})

export class SheetReader {
  /** The sheet's tree: as it's read, or, once a paused reading is continued, the text it's continued with (continueWith). */
  private tree: SheetTree
  readonly calc: Calculator
  /** How it's worked out (a reading continued is continued with the same). */
  readonly options: CalcOptions
  /** The sheet's blocks at the top. */
  readonly root: Block[] = []
  /** Blocks currently open, innermost last: `{ }` groups, `@list { }` layout blocks, and the sub-lists indented inside lists. */
  readonly open: OpenBlock[] = []
  /** The block a call to a function's block is being read into, while it is: its own lines' return line gives the call's value. */
  functionCall: GroupBlock | undefined
  /** Consecutive blank lines just before the line being read. */
  blankRun = 0
  /** Sections and subsections so far, as LaTeX numbers them. */
  section = 0
  subsection = 0
  /** Where each constant is declared sheet-wide (`@c:4`), by its inside name: the first declaration's line. */
  readonly declaredAt = new Map<string, number>()
  /** Each constant's sheet-wide declaration, by the line that makes it (the first for that constant). */
  readonly declarations = new Map<number, ConstantDeclaration>()
  /** Lines declaring a constant that's declared already, with the warning each gets. */
  readonly duplicateDeclarations = new Map<number, string>()
  /** The readers: the modules' first (chemistry's `@chem.species { }`), then MathScribe's own. */
  private readonly readers: readonly NodeReader[]
  /** The modules the sheet is worked out with (its own, which keep the sheet's state). */
  private readonly modules: readonly EngineModule[]
  /** The reader of each kind of node. */
  private readonly readerOf = new Map<string, NodeReader>()
  /** How many of the items at the top are read; undefined until what's read ahead is (begin). */
  private readTop: number | undefined
  /** What's read ahead of the lines, as it was (aheadKey), for a reading continued with other text. */
  private ahead = ''

  /**
   * `source`: the sheet's text, or its tree already read. `modules`: what the
   * sheet is worked out with, every module installed unless given (a test's own, say).
   */
  constructor(source: string | SheetTree, options: CalcOptions, modules: EngineModule[] = sheetModules()) {
    // (The modules first: installing one declares its kinds of line, which reading the tree needs.)
    this.calc = new Calculator(options, modules)
    this.options = options
    this.modules = modules
    this.tree = typeof source === 'string' ? sheetTree(source) : source
    this.readers = [...modules.filter(readsLines).flatMap((m) => m.lineReaders()), ...lineReaders()]
    for (const reader of this.readers) {
      for (const kind of reader.kinds) {
        if (this.readerOf.has(kind)) throw new Error(`Two readers read "${kind}" nodes.`)
        this.readerOf.set(kind, reader)
      }
    }
  }

  /** The sheet's lines, as written (without what ends each). */
  get lines(): readonly string[] {
    return this.tree.lines
  }

  /** The sheet's tree, as items: where each node is (its lines), at the top. */
  get items(): readonly TreeItem[] {
    return this.tree.items
  }

  /** Read and evaluate the whole sheet, node by node, into blocks. */
  read(): Sheet {
    this.readUpTo(this.items.length)
    return this.end()
  }

  /**
   * Read the items at the top up to `index` (before it), or until `stop` says to
   * (asked after each): what applies to the whole sheet first, the first time.
   * Whether it got there.
   */
  readUpTo(index: number, stop?: () => boolean): boolean {
    if (this.readTop === undefined) {
      // What applies to the whole sheet, above where it's written too, first.
      for (const r of this.readers) r.prepare(this)
      this.ahead = this.aheadKey(this.tree)
      this.readTop = 0
    }
    const end = Math.min(index, this.items.length)
    while (this.readTop < end) {
      this.readItem(this.items[this.readTop++])
      if (stop?.()) break
    }
    return this.readTop >= end
  }

  /** The rest of the items read, what's open closed, and what goes after the rest added: the sheet. */
  end(): Sheet {
    this.readUpTo(this.items.length)
    this.closeAll()
    // What goes after the rest, wherever it's written, last.
    for (const r of this.readers) r.finish(this)
    // The variables are listed when first asked for (for hover information): with
    // imported data there can be thousands, and most edits never need them. (Not
    // enumerable, so code that walks the sheet's properties doesn't list them all.)
    let variables: VariableSummary[] | undefined
    return Object.defineProperty({ blocks: this.root }, 'variables', {
      get: () => (variables ??= this.calc.variables()), enumerable: false,
    }) as Sheet
  }

  /** How many items at the top are read so far. */
  get itemsRead(): number {
    return this.readTop ?? 0
  }

  /**
   * Whether a reading paused here can be continued with `next` in place of the
   * text it's reading: something is read, nothing is open, every item read is
   * in `next` as it is here (the same lines, at the same place), and what's read
   * ahead of the lines (`@constants { }`, `@c:4`, species: NodeReader.readsAhead)
   * is as it was, so all that's been worked out holds for it.
   */
  continuesWith(next: SheetTree): boolean {
    const read = this.itemsRead
    if (!read || this.open.length || this.functionCall || read > next.items.length) return false
    for (let i = 0; i < read; i++) {
      const was = this.items[i]
      const is = next.items[i]
      if (was.line.index !== is.line.index || was.last !== is.last) return false
    }
    const lines = this.items[read - 1].last + 1
    for (let i = 0; i < lines; i++) if (this.lines[i] !== next.lines[i]) return false
    return this.aheadKey(next) === this.ahead
  }

  /** The rest read from `next` (which continuesWith said this can be). */
  continueWith(next: SheetTree): void {
    this.tree = next
  }

  /** What's read ahead of the lines in `tree` (each such item's place and lines), as a key. */
  private aheadKey(tree: SheetTree): string {
    const parts: string[] = []
    for (const item of this.allItems(tree.items)) {
      if (!this.readers.some((r) => r.readsAhead(item))) continue
      parts.push(String(item.line.index), ...tree.lines.slice(item.line.index, item.last + 1))
    }
    return parts.join(AHEAD_JOIN)
  }

  /** How the item being read is shown, from the blocks it's read in (see LineContext). */
  context: LineContext = SHEET_CONTEXT

  /**
   * Nodes read in order (a block's body, or the sheet's top), each by its kind's
   * reader, in `context` (a block's body: its own, with what its opener declares;
   * otherwise the context they're read from, a call's for a function's block).
   */
  readItems(items: readonly TreeItem[], context: LineContext = this.context): void {
    const outer = this.context
    this.context = context
    try {
      for (const item of items) this.readItem(item)
    } finally {
      this.context = outer
    }
  }

  /** Every item, at any depth, in the order they're written (for what's read before the rest). */
  *allItems(items: readonly TreeItem[] = this.items): Generator<TreeItem> {
    for (const item of items) {
      yield item
      yield* this.allItems(item.body)
    }
  }

  private readItem(item: TreeItem): void {
    const { line } = item
    if (item.node.kind === NODE_KIND.blank) {
      this.blankRun++
      return
    }
    // A comment is as if it weren't there: it doesn't end a block, or break up blank lines.
    if (item.node.kind === NODE_KIND.comment) return
    this.beforeLine(line)
    // (A kind with no reader, which the sheet's grammar doesn't put here, is read as a calculation.)
    // (A statement carried over several lines has its first line's kind: a calculation, a constant.)
    ;(this.readerOf.get(item.node.kind) ?? this.readerOf.get(NODE_KIND.calc)!).read(item, this)
  }

  /** Before a line that's read (not blank, not a comment): sub-lists that end or start at it, and the gap blank lines before it leave. */
  private beforeLine(line: Line): void {
    // A sub-list ends at the first line indented no further than the items it's under.
    while (this.inSubList() && line.indent <= (this.open.at(-1) as LayoutBlock).indent) this.closeLayout()
    // In a list, a line indented further than the items starts a sub-list.
    const top = this.open.at(-1)
    if (top?.kind === BLOCK_KIND.layout && !closesBlock(line.trimmed)) {
      top.itemIndent ??= line.indent
      if (line.indent > top.itemIndent && isList(top) && top.children.length) {
        const sub: LayoutBlock = {
          kind: BLOCK_KIND.layout, line: line.number, style: top.style, children: [], nested: true,
          marker: top.marker && SUB_LIST_MARKER[top.marker],
          indent: top.itemIndent, itemIndent: line.indent,
        }
        this.add(sub)
        this.open.push(sub)
      }
    }
    // One blank line is just for readability; two or more leave a gap in the
    // output (always one line's worth). Not at the very start of a block, not
    // before a closing brace, and not between list items.
    const parent = this.open.at(-1)
    const container = parent?.children ?? this.root
    const inList = parent?.kind === BLOCK_KIND.layout && isList(parent)
    // In columns, any blank line starts the next column instead.
    const columns = parent?.kind === BLOCK_KIND.layout ? parent.columns : undefined
    if (columns) {
      if (this.blankRun && container.length && !closesBlock(line.trimmed) && columns.breaks.at(-1) !== container.length) columns.breaks.push(container.length)
    } else if (this.blankRun >= 2 && container.length && !closesBlock(line.trimmed) && !inList) {
      this.add({ kind: BLOCK_KIND.spacer, line: line.number })
    }
    this.blankRun = 0
  }

  /**
   * A block's closing line, `}`: it ends the innermost open block (and any
   * sub-lists in it), a `{ }` group or an `@list { }`.
   */
  closeAt(closer: Line): void {
    this.beforeLine(closer)
    while (this.inSubList()) this.closeLayout()
    const block = this.open.at(-1)
    if (block?.kind === BLOCK_KIND.layout) {
      this.closeLayout(closer.number)
    } else if (block) {
      this.open.pop()
      block.locals = this.calc.popScope()
      block.endLine = closer.number
    }
  }

  // -------------------------------------------------------------------------
  // What readers share
  // -------------------------------------------------------------------------

  /** Add a block where the line is: in the innermost open block, or at the top. */
  add(b: Block): void {
    (this.open.at(-1)?.children ?? this.root).push(b)
  }

  /**
   * Text (a table's cell) with each `{{x}}` (a value node, as the tree reads text, in `$…$` too) as x's value
   * at this point in the sheet, in inline maths, and the modules' tokens (a citation, a formula, `{Na^+}`) as
   * they draw them; and what's wrong with the first token, else the first value, that can't be filled in.
   */
  withValues(written: string): { text: string; error?: string } {
    const wrong = new TextErrors()
    const text = fillTokens(written, (t) => this.tokenText(t, wrong))
    const filled = fillValues(text, (source, typed, inMaths) => {
      const tex = this.valueTex(source, typed, wrong)
      return tex === undefined ? typed : filledValueTex(tex, inMaths)
    })
    return { text: filled, error: wrong.first }
  }

  /**
   * A block's text or title as it's drawn, its segments made from its nodes: a value its value's maths here
   * (in inline maths, a group in it), a module's token as the module draws it; and what's wrong with the first
   * token, else the first value, that can't be (which stays as typed).
   */
  drawnWithValues(written: string): { text: Segments; error?: string } {
    const wrong = new TextErrors()
    const text = titleSegments(written, {
      value: (source, typed) => this.valueTex(source, typed, wrong),
      token: (t) => this.tokenText(t, wrong),
    })
    return { text, error: wrong.first }
  }

  /** What's drawn in place of a module's token in the sheet's text, as its kind typesets it with the sheet's modules (typesetToken); none: as typed. */
  private tokenText(token: Token, wrong: TextErrors): string | undefined {
    const own = typesetToken(token, shownOn(this.modules))
    if (own?.error) wrong.token(own.error)
    return own?.text
  }

  /** A value in text, `{{x}}`, as LaTeX at this point in the sheet; none if it can't be worked out. */
  private valueTex(source: string, typed: string, wrong: TextErrors): string | undefined {
    const v = this.calc.inlineValue(source, this.context.steps)
    if (v.tex === undefined) wrong.value(`${typed}: ${v.error}`)
    return v.tex
  }

  /** A block's title as it's drawn, none if it has none (drawnWithValues). */
  titleWithValues(written: string): { title?: Segments; error?: string } {
    const { text, error } = this.drawnWithValues(written)
    return { title: titleOrNone(text), error }
  }

  /** `.hidden`, if the context says it (a block hides what's in it, whatever else it says), for a block opened here. */
  get hiddenHere(): Display | undefined {
    return this.context.display === DISPLAY.hidden ? DISPLAY.hidden : undefined
  }

  /** Whether the innermost open block is a sub-list (which ends where its indentation does). */
  inSubList(): boolean {
    const top = this.open.at(-1)
    return top?.kind === BLOCK_KIND.layout && !!top.nested
  }

  /** Close the innermost layout block: at its `}` line, or for a sub-list, at its last line. */
  closeLayout(closingLine?: number): void {
    const layout = this.open.pop() as LayoutBlock
    layout.endLine = closingLine ?? (layout.children.length ? lastLine(layout.children.at(-1)!) : layout.line)
    if (!layout.children.length && !layout.nested) {
      layout.error = `${LAYOUT_SYNTAX.openerOf(layout)} is empty: put the lines that belong to it before its ${BLOCK_CLOSE}.`
    }
  }

  /** The note shown on a line declaring a constant sheet-wide (`@c:4`): what it does. */
  declarationInfo(line: number): string | undefined {
    const d = this.declarations.get(line)
    if (!d) return undefined
    const parts = [
      d.precision === undefined ? '' : d.precision === EXACT_SETTING ? 'at full precision' : `to ${d.precision} sig figs`,
      d.unit === undefined ? '' : `in ${d.unit}`,
    ].filter(Boolean).join(', ')
    const unless = d.precision === undefined ? '' : ', unless written with its own :n'
    return `Every ${SIGIL}${d.name} in this sheet uses this value, ${parts}${unless}.`
  }

  /** Close anything left open at the end, so its locals don't leak into the top level. */
  private closeAll(): void {
    while (this.open.length) {
      const block = this.open.at(-1)!
      if (block.kind === BLOCK_KIND.layout) {
        const subList = !!block.nested
        this.closeLayout(subList ? undefined : this.lines.length)
        block.error ??= subList ? undefined : `${LAYOUT_SYNTAX.openerOf(block)} on line ${block.line} is missing its closing ${BLOCK_CLOSE}.`
        continue
      }
      this.open.pop()
      block.locals = this.calc.popScope()
      block.endLine = this.lines.length
      block.error = `Block opened on line ${block.line} is missing its closing ${BLOCK_CLOSE}.`
    }
  }
}

/** A node kept as rows (imported data's): each row, as written. */
function rowsOf(node: SyntaxNode): string[] {
  const text = node.parts.map((p) => (isToken(p) ? p.text : '')).join('')
  const rows = splitLines(text).map((l) => l.text)
  // (Its last row's line ending is its own: nothing comes after it.)
  if (rows.length > 1 && rows.at(-1) === '') rows.pop()
  return rows
}

/** A statement as the reader's line, where its first line is (tree/statements.ts: a continued line's lines are one). */
const lineOf = (node: SyntaxNode, index: number): Line => {
  const { text, noted } = statementOf(node)
  return new Line(index, text, noted)
}

/**
 * How many lines a node ends: its line endings. (A piece of a block written on
 * one line, `@center {` of `@center { x = a + b }`, ends none: the next piece is
 * on the same line.)
 */
const linesEnded = (node: SyntaxNode): number =>
  node.parts.reduce((n, p) => n + (isToken(p) ? (p.t === TOKEN_KIND.eol ? 1 : 0) : linesEnded(p)), 0)

/** Nodes as items, where each is in the sheet: `cursor.at` is the index of the next line, moved on past theirs. */
function itemsOf(nodes: readonly SyntaxNode[], cursor: { at: number }): TreeItem[] {
  return nodes.map((node): TreeItem => {
    // An entry: its statement (the nodes in it, if any, are its expression's), a line or one
    // carried over the lines after it, ending at its last line. (Its readers read its statement's kind.)
    if (node.kind === NODE_KIND.entry) {
      const line = lineOf(node, cursor.at)
      const last = cursor.at + statementOf(node).lines.length - 1
      cursor.at += linesEnded(node)
      return { node: statementNodeOf(node), line, body: [], rows: [], last }
    }
    // Rows (imported data's), one node.
    if (!isBlockKind(node.kind)) {
      const rows = rowsOf(node).map((text) => new Line(cursor.at++, text))
      return { node, line: rows[0], body: [], rows, last: cursor.at - 1 }
    }
    // A block: its head (its opener), its body, and its closer if it has one.
    const parts = blockParts(node)
    const head = lineOf(parts.head, cursor.at)
    cursor.at += linesEnded(parts.head)
    const body = itemsOf(parts.body, cursor)
    const closer = parts.closer ? lineOf(parts.closer, cursor.at) : undefined
    // (A block on one line, `@center { x = a + b }  // note`: the note after its `}` is its opener's, the block's.)
    const line = closer?.index === head.index && closer.parts.note !== undefined && head.parts.note === undefined
      ? new Line(head.index, head.raw, { ...head.parts, note: closer.parts.note })
      : head
    const last = closer ? closer.index : Math.max(line.index, cursor.at - 1)
    if (parts.closer) cursor.at += linesEnded(parts.closer)
    return { node, line, body, closer, rows: [], last }
  })
}

/** A block's last line: where it ends, or the line it's on. */
const lastLine = (b: Block): number => ('endLine' in b && b.endLine) || b.line

/** Whether a layout block is a list (bulleted or numbered), whose items can have sub-lists. */
const isList = (b: LayoutBlock) => b.style === LAYOUT_STYLE.list

/** What's wrong in some text: the first token a module can't fill in, else the first value that can't be worked out. */
class TextErrors {
  private tokenError: string | undefined
  private valueError: string | undefined

  token(error: string): void {
    this.tokenError ??= error
  }

  value(error: string): void {
    this.valueError ??= error
  }

  get first(): string | undefined {
    return this.tokenError ?? this.valueError
  }
}

