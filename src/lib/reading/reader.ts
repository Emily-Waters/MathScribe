/**
 * Readers: each reads one kind of node of a sheet's tree (src/lib/tree) into
 * blocks. The tree says what each line is, and which lines a block holds, so a
 * reader is chosen by its node's kind, and a block's reader takes its lines from
 * its node rather than looking ahead through the text for its end.
 *
 * Readers go by what's written, not by the block it makes: `@latex { }` and a
 * reaction on a line of its own both make a LaTeX block, and three readers make
 * layout blocks. (How a block is written to each export is its construct's, in
 * constructs/.)
 */
import { indentOf, splitNote, type Display, type Notation, type SplitLine, type StepsChain } from '../syntax.ts'
import type { Block } from '../sheet/blocks.ts'
import { titleOrNone, titleSegments, type Segments } from '../sheet/segments.ts'
import { NODE_KIND, blockParts, statementNodeOf, type SyntaxNode } from '../tree/index.ts'
import type { SheetReader } from './sheetReader.ts'

/** A line of the sheet, where it is. */
export class Line {
  /** Its index in the sheet's lines (from 0). */
  readonly index: number
  /** As written (without what ends it); for a line carried on over several, their text joined by a space, at the first's indentation. */
  readonly raw: string
  /** Without spaces at either end. */
  readonly trimmed: string
  /** How far it's indented, in spaces. */
  readonly indent: number
  private split: SplitLine | undefined

  /** `noted`: its body and note, from its tokens (tree/lines.ts notedOf); a row of imported data has none. */
  constructor(index: number, raw: string, noted?: SplitLine) {
    this.index = index
    this.raw = raw
    this.trimmed = raw.trim()
    this.indent = indentOf(raw)
    this.split = noted
  }

  /** Its line number (from 1), as the editor shows it. */
  get number(): number {
    return this.index + 1
  }

  /** Its body and note: from its tokens, or, for a row of imported data, read from its text now. */
  get parts(): SplitLine {
    return (this.split ??= splitNote(this.trimmed))
  }

  /** Its note, the text after `//`, as it's drawn (a block's: Noted); none if it has none. */
  get note(): Segments | undefined {
    return noteOf(this.parts)
  }
}

/** A line's note (SplitLine's), as it's drawn: none if it has none. */
export const noteOf = (parts: SplitLine): Segments | undefined => titleOrNone(titleSegments(parts.note ?? ''))

/**
 * A node of the tree, where it is in the sheet: a line, or a block (its opener,
 * the lines of its body as items, and its closing line).
 */
export interface TreeItem {
  /** Its node: an entry's statement (a node of its line's kind), or a block's, or rows'. */
  readonly node: SyntaxNode
  /** Its first line: the line itself, or a block's opener (or a block of rows' first row). */
  readonly line: Line
  /** A block's body, in order (blocks in it as items of their own). */
  readonly body: readonly TreeItem[]
  /** A block's closing line, if it has one (a block that isn't closed runs to the end of the sheet). */
  readonly closer?: Line
  /** Every line of a node kept as rows (imported data's), in order. */
  readonly rows: readonly Line[]
  /** The index of its last line. */
  readonly last: number
}

/**
 * How the lines being read are shown, from the blocks they're read in (the
 * design doc's context chain): each block's opener adds what it declares
 * (`@multiline {`, `@show.not.sub {`) to its parent's, and a function's
 * block, read at a call, is read in the context of the line that calls it (drawn
 * where it's called).
 */
export interface LineContext {
  /** Whether its lines are hidden: any block's around it saying so. */
  readonly display?: Display
  /** Whether each = is on a row of its own: any block's around it saying so. */
  readonly multiline: boolean
  /** The notation its lines are shown in: the nearest block's that says. */
  readonly notation?: Notation
  /** The chains of the `@show` blocks around it, outermost first (the engine works out the steps they show: stepsOf). */
  readonly steps: readonly StepsChain[]
}

/** At the sheet's top: shown as the sheet's steps say, on one row, in the usual notation. */
export const SHEET_CONTEXT: LineContext = { multiline: false, steps: [] }

/** A context, with what a block's opener declares added to it. */
export const declaredIn = (outer: LineContext, declared: Partial<LineContext>): LineContext => ({
  display: declared.display ?? outer.display,
  multiline: outer.multiline || declared.multiline === true,
  notation: declared.notation ?? outer.notation,
  steps: declared.steps ? [...outer.steps, ...declared.steps] : outer.steps,
})

/** A block's opener: the node of its first line, `@scope(## Kinematics) {` (its tokens: its name, title, `{`). */
export const openerOf = (item: TreeItem): SyntaxNode => statementNodeOf(blockParts(item.node).head)

/** A block's body as lines: each line's item's, blank ones too, comments left out. */
export const bodyLines = (item: TreeItem): Line[] =>
  item.body.filter((b) => b.node.kind !== NODE_KIND.comment).map((b) => b.line)

/** Reads the nodes of some kinds into blocks. */
export abstract class NodeReader {
  /** The kinds of node it reads (each kind has one reader). */
  abstract readonly kinds: readonly string[]

  /** Read a node of one of its kinds: add its block (or open one). */
  abstract read(item: TreeItem, sheet: SheetReader): void

  /**
   * Before any line is read: anything that applies to the whole sheet, above
   * where it's written too (`@constants { }`, species' names).
   */
  prepare(_sheet: SheetReader): void {}

  /**
   * Whether `prepare` reads this item, wherever it is: a sheet whose reading is
   * continued from partway down, with other text below (an edit), is only
   * continued if each such item is as it was.
   */
  readsAhead(_item: TreeItem): boolean {
    return false
  }

  /**
   * After every line is read (and every block closed): anything that goes after
   * the rest of the sheet, wherever it's written (a list of references, at the
   * end of the document).
   */
  finish(_sheet: SheetReader): void {}
}

/**
 * What reads nodes of its own besides MathScribe's readers: an engine module
 * with syntax of its own (chemistry's `@chem.species { }`), whose kinds of node
 * it declares (EngineModule.grammar). Its readers prepare before the core's.
 */
export interface ReadsLines {
  lineReaders(): NodeReader[]
}

/** Whether something (an engine module) reads nodes of its own. */
export const readsLines = <T extends object>(x: T): x is T & ReadsLines => typeof (x as Partial<ReadsLines>).lineReaders === 'function'

/**
 * A block that applies to the whole sheet, above where it's written too
 * (`@constants { }`): read in `prepare`, before any line, then placed where it's written.
 */
export abstract class SheetWideReader<B extends Block> extends NodeReader {
  /** The blocks read, by the line each starts on (its place, which a reading continued with other text keeps: readsAhead). */
  protected readonly prepared = new Map<number, B>()

  /** Already read: just placed. */
  read(item: TreeItem, sheet: SheetReader): void {
    const block = this.prepared.get(item.line.index)
    if (block) sheet.add(block)
  }

  /** Its own kinds of node are read ahead. */
  override readsAhead(item: TreeItem): boolean {
    return this.kinds.includes(item.node.kind)
  }
}
