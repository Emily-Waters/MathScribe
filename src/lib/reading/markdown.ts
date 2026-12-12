/**
 * A `@text` block read as Markdown: paragraphs (lines running together
 * until a blank line), headings of its own (`# Method`, not numbered), bulleted
 * and numbered lists (`- item`, `1. item`, nested by indenting), quotes (`> …`),
 * rules (`---`) and displayed maths (`$$…$$`). The tree tells each kind of line
 * by its mark, and gathers a paragraph's lines (a quote's, an item's, displayed
 * maths') into one unit (tree/core.ts): this reads the kinds and units. What's
 * in the text (emphasis, links, `$…$`, `{{values}}`) is read where the text is
 * drawn (output/textSegments.ts). The syntax is in syntax/text.ts.
 */
import { DISPLAY_MATHS_MARK, LAYOUT_STYLE, LIST_MARKER, NUMBERED_MARK, TEXT_HEADING_LEVELS, bracesBalance } from '../syntax.ts'
import { BLOCK_KIND, type Block, type LatexBlock, type LayoutBlock, type TextBlock } from '../sheet/blocks.ts'
import { NODE_KIND, TOKEN_KIND, isToken, rawOf, statementOf, textOf, type Part, type SyntaxNode } from '../tree/index.ts'
import type { TreeItem } from './reader.ts'
import type { SheetReader } from './sheetReader.ts'

/** A list being read: its block, how far its items are indented, and whether it's numbered. */
interface OpenList {
  block: LayoutBlock
  indent: number
  numbered: boolean
}

/** Whether a part is a token of a kind. */
const isTokenKind = (part: Part | undefined, t: string) => !!part && isToken(part) && part.t === t

/** A line's mark at its start, if it has one: a quote's `>`, an item's `-` or `1.`, a heading's `#`s. */
const markOf = (line: SyntaxNode): Part | undefined =>
  line.parts.find((p) => isTokenKind(p, TOKEN_KIND.marker) || isTokenKind(p, TOKEN_KIND.marks))

/** What a line says after its mark, trimmed: `> what they said` → what they said. */
function textAfterMark(line: SyntaxNode): string {
  const mark = markOf(line)
  const after = mark ? line.parts.slice(line.parts.indexOf(mark) + 1) : line.parts
  return after.filter((p) => !isTokenKind(p, TOKEN_KIND.eol)).map(textOf).join('').trim()
}

/** What a quote's line says after its `>`: the spaces after it but one kept, `>  two` → ` two`. */
function quoted(line: SyntaxNode): string {
  const mark = markOf(line)!
  const next = line.parts[line.parts.indexOf(mark) + 1]
  const kept = isTokenKind(next, TOKEN_KIND.space) ? textOf(next!).slice(1) : ''
  return kept + textAfterMark(line)
}

/** The kinds of line whose text follows a mark of theirs: an item's, a heading's. */
const MARKED_TEXT: ReadonlySet<string> = new Set([NODE_KIND.bulletItem, NODE_KIND.numberedItem, NODE_KIND.textHeading])

/** What a unit's line says, as its paragraph's text: after its mark, if its kind has one. */
function lineText(line: SyntaxNode): string {
  if (line.kind === NODE_KIND.quote) return quoted(line)
  return MARKED_TEXT.has(line.kind) ? textAfterMark(line) : rawOf(line).trim()
}

/** A unit's lines that say something: its comments left out, as if they weren't there. */
const saidLines = (lines: readonly SyntaxNode[]) => lines.filter((l) => l.kind !== NODE_KIND.comment)

/** Reads a text block's items (lines, and units of lines: tree/core.ts), in order, into its children. */
export class MarkdownReader {
  private readonly sheet: SheetReader
  private readonly into: Block[]
  /** The lists open, the outermost first. */
  private lists: OpenList[] = []

  /** `into`: the text block's children. */
  constructor(sheet: SheetReader, into: Block[]) {
    this.sheet = sheet
    this.into = into
  }

  /** A blank line: it ends a list. */
  blank(): void {
    this.lists = []
  }

  /** An item of the block, not blank: a line, or a unit of lines, by its kind. */
  read(item: TreeItem): void {
    const { node } = item
    const number = item.line.number
    const { lines } = statementOf(node)
    const [first] = lines
    switch (node.kind) {
      case NODE_KIND.displayMaths:
        this.lists = []
        this.displayMaths(lines, number)
        return
      case NODE_KIND.rule:
        this.lists = []
        this.into.push({ kind: BLOCK_KIND.rule, line: number })
        return
      case NODE_KIND.textHeading: {
        this.lists = []
        const level = Math.min(textOf(markOf(first)!).length, TEXT_HEADING_LEVELS)
        this.into.push({ kind: BLOCK_KIND.text, line: number, heading: level, ...this.sheet.withValues(textAfterMark(first)) })
        return
      }
      case NODE_KIND.bulletItem:
        this.item(number, item.line.indent, undefined, lines)
        return
      case NODE_KIND.numberedItem:
        this.item(number, item.line.indent, Number(textOf(markOf(first)!).slice(0, -NUMBERED_MARK.length)), lines)
        return
      case NODE_KIND.quote:
        this.lists = []
        this.text(this.into, number, lines, { quote: true })
        return
      default:
        // (A paragraph: its lines, or one carrying on nothing, a line ending with `$$` with no displayed maths open.)
        this.text(this.into, number, lines)
    }
  }

  /** The block's end: what's open ends with it. */
  end(): void {
    this.lists = []
  }

  /** A list's item, at an indentation: in the list open there, or a list of its own (nested in the item before it, if indented further). */
  private item(line: number, indent: number, number: number | undefined, lines: readonly SyntaxNode[]): void {
    const numbered = number !== undefined
    // Lists indented further than this item end with it.
    while (this.lists.length && this.lists.at(-1)!.indent > indent) this.lists.pop()
    const open = this.lists.at(-1)
    // A different kind of list at the same indentation ends the one open there.
    if (open && open.indent === indent && open.numbered !== numbered) this.lists.pop()
    let list = this.lists.at(-1)
    if (!list || list.indent < indent) {
      const parent = list
      const block: LayoutBlock = {
        kind: BLOCK_KIND.layout, line, title: '', children: [], indent, style: LAYOUT_STYLE.list,
        ...(numbered && { marker: LIST_MARKER.number }),
        ...(numbered && number !== 1 && { firstNumber: number }),
        // (A list inside another's item follows that item: see listItems.)
        ...(parent && { nested: true }),
      }
      ;(parent ? parent.block.children : this.into).push(block)
      list = { block, indent, numbered }
      this.lists.push(list)
    }
    this.text(list.block.children, line, lines)
  }

  /** A paragraph (or a quote, or an item) in `into`: its lines run together, with `{{values}}` in it worked out. */
  private text(into: Block[], line: number, lines: readonly SyntaxNode[], fields: Partial<TextBlock> = {}): void {
    const text = saidLines(lines).map(lineText).join(' ')
    const block: TextBlock = { kind: BLOCK_KIND.text, line, text: '', ...fields }
    into.push(Object.assign(block, this.sheet.withValues(text)))
  }

  /** `$$…$$`: displayed maths, its lines from its `$$` to the one ending with `$$`, and whether its braces balance. */
  private displayMaths(lines: readonly SyntaxNode[], line: number): void {
    const block: LatexBlock = { kind: BLOCK_KIND.latex, line, latex: '' }
    this.into.push(block)
    const last = lines.length - 1
    const texts = lines.map((l) => (l.kind === NODE_KIND.comment ? '' : rawOf(l).trim()))
    texts[0] = texts[0].slice(DISPLAY_MATHS_MARK.length)
    const closes = texts[last].endsWith(DISPLAY_MATHS_MARK)
    if (closes) texts[last] = texts[last].slice(0, -DISPLAY_MATHS_MARK.length)
    block.latex = texts.map((t) => t.trim()).filter((t) => t).join('\n')
    if (!closes) block.error = `Displayed maths starting ${DISPLAY_MATHS_MARK} is missing its closing ${DISPLAY_MATHS_MARK}.`
    else {
      if (last > 0) block.endLine = line + last
      if (!block.latex) block.error = `Displayed maths has nothing between its ${DISPLAY_MATHS_MARK} marks.`
      else if (!bracesBalance(block.latex)) block.error = 'Displayed maths has a { without its } (or a } without its {).'
    }
  }
}
