/**
 * The construct for `@layout` blocks, and one class for each layout: how its
 * lines are arranged in each export. A block with no layout (`@steps.only.name.val { }`,
 * only display settings) keeps its lines as they are.
 */
import { BLOCK_KIND, HEADING_LEVEL, listItems, type Block, type LayoutBlock } from '../../sheet/blocks.ts'
import { columnParts } from './columns.ts'
import type { Segments } from '../../sheet/segments.ts'
import { LAYOUT_STYLE, LAYOUT_SYNTAX, DISPLAY, LIST_MARKER, type LayoutStyle, type ListMarker } from '../../syntax.ts'
import { ALIGN } from '../alignment.ts'
import { BETWEEN_PARAGRAPHS, errorComment, heading as latexHeading, segmentsToLatex, titleLine } from '../latexKit.ts'
import type { LatexOptions } from '../latex.ts'
import {
  PAGE_BREAK, SPACING, TITLE_PAGE_SIZE_STEP, TITLE_STYLE, fontSizeOf, heading as docxHeading, headingParagraph, itemXml, segmentRuns,
  type Ctx, type Item,
} from '../docxKit.ts'
import { Construct, type DocxOut, type LatexOut } from './construct.ts'

/** A block's title line (as titleLine writes it, or ''), then what's under it. */
const under = (title: string, body: string) => [title, body].filter(Boolean).join(BETWEEN_PARAGRAPHS)

/**
 * One layout: how a block's lines are arranged, given its title as each export
 * writes it (a heading line: a `@text` block's title, or a block's note).
 */
abstract class Layout {
  abstract latex(b: LayoutBlock, title: string, out: LatexOut): string
  abstract docx(b: LayoutBlock, ctx: Ctx, title: Item[], out: DocxOut): Item[]

  /** Its title (and note) in LaTeX, as `latex` is given it: a heading line of its level. */
  latexTitle(b: LayoutBlock, o: LatexOptions): string {
    return titleLine(o, b.title, b.note, b.section?.level)
  }
}

/** Prose (`@text`), or no layout at all (`@steps.only.name.val`): the lines as they are, under the title. */
class PlainLayout extends Layout {
  latex(b: LayoutBlock, title: string, out: LatexOut): string {
    return under(title, out.join(b.children))
  }

  docx(b: LayoutBlock, ctx: Ctx, title: Item[], out: DocxOut): Item[] {
    return [...title, ...out.blocks(b.children, ctx)]
  }
}

/** `@layout.center`: the lines centred. */
class CenterLayout extends Layout {
  /** LaTeX's environment for it. */
  private static readonly ENVIRONMENT = 'center'

  latex(b: LayoutBlock, title: string, out: LatexOut): string {
    const env = CenterLayout.ENVIRONMENT
    return under(title, [`\\begin{${env}}`, out.join(b.children), `\\end{${env}}`].join('\n'))
  }

  docx(b: LayoutBlock, ctx: Ctx, title: Item[], out: DocxOut): Item[] {
    return [...title, ...out.blocks(b.children, { ...ctx, center: true })]
  }
}

/**
 * `@layout.align`: the equations in a row lined up at their first relation,
 * one under another (anything else between them as it is, starting a new run).
 */
class AlignLayout extends Layout {
  latex(b: LayoutBlock, title: string, out: LatexOut): string {
    return under(title, out.joinAligned(b.children))
  }

  docx(b: LayoutBlock, ctx: Ctx, title: Item[], out: DocxOut): Item[] {
    return [...title, ...out.alignedBlocks(b.children, ctx)]
  }
}

/**
 * `@layout.list`: each line an item, with sub-lists indented under them;
 * bulleted, or numbered as its marker says (`@layout.list(a)`, see LIST_MARKER).
 */
class ListLayout extends Layout {
  /** The deepest level of sub-list Word's numbering has (0, 1, 2). */
  private static readonly DEEPEST = 2

  /** LaTeX's environments for it. */
  private static readonly ENVIRONMENT = { numbered: 'enumerate', bulleted: 'itemize' } as const

  /**
   * LaTeX's enumerate, level by level (0 the top): each level's counter, the
   * marker it numbers with unless told otherwise, and its label around the
   * number (`(a)` at the second level, `1.` at the others).
   */
  private static readonly ENUMERATE = [
    { counter: 'enumi', marker: LIST_MARKER.number, label: (n: string) => `${n}.` },
    { counter: 'enumii', marker: LIST_MARKER.lowerLetter, label: (n: string) => `(${n})` },
    { counter: 'enumiii', marker: LIST_MARKER.lowerRoman, label: (n: string) => `${n}.` },
    { counter: 'enumiv', marker: LIST_MARKER.upperLetter, label: (n: string) => `${n}.` },
  ] as const

  /** How LaTeX writes a counter's value with each marker. */
  private static readonly LATEX_NUMBERING: Readonly<Record<ListMarker, string>> = {
    [LIST_MARKER.number]: 'arabic',
    [LIST_MARKER.lowerLetter]: 'alph',
    [LIST_MARKER.upperLetter]: 'Alph',
    [LIST_MARKER.lowerRoman]: 'roman',
    [LIST_MARKER.upperRoman]: 'Roman',
  }

  latex(b: LayoutBlock, title: string, out: LatexOut): string {
    return under(title, this.list(b, 0, out))
  }

  /** A list as LaTeX's itemize or enumerate (and its sub-lists inside it, a level deeper). */
  private list(b: LayoutBlock, level: number, out: LatexOut): string {
    const env = b.marker ? ListLayout.ENVIRONMENT.numbered : ListLayout.ENVIRONMENT.bulleted
    const body = listItems(b.children).map(({ item, subs }) =>
      [`\\item ${out.item(item)}`, ...subs.map((s) => listLayoutOf(s)?.list(s as LayoutBlock, level + 1, out) ?? out.block(s))]
        .filter(Boolean).join('\n')).join('\n')
    const enumerate = ListLayout.ENUMERATE[Math.min(level, ListLayout.ENUMERATE.length - 1)]
    // Its marker, if it isn't the one LaTeX numbers this level with anyway.
    const label = b.marker && b.marker !== enumerate.marker
      ? `\\renewcommand{\\label${enumerate.counter}}{${enumerate.label(`\\${ListLayout.LATEX_NUMBERING[b.marker]}{${enumerate.counter}}`)}}`
      : ''
    // (A column of a numbered list carries on from the one before it.)
    const carryOn = b.marker && b.firstNumber && b.firstNumber > 1 ? `\\setcounter{${enumerate.counter}}{${b.firstNumber - 1}}` : ''
    return [`\\begin{${env}}`, label, carryOn, body, `\\end{${env}}`].filter(Boolean).join('\n')
  }

  docx(b: LayoutBlock, ctx: Ctx, title: Item[], out: DocxOut): Item[] {
    return [...title, ...this.items(b, ctx, 0, out)]
  }

  /** A list's items as Word list paragraphs (and the sub-lists indented under them, a level deeper). */
  private items(b: LayoutBlock, ctx: Ctx, level: number, out: DocxOut): Item[] {
    // (A column of a numbered list carries on from the one before it.)
    ctx.nums.push({ marker: b.marker, start: level === 0 ? b.firstNumber : undefined })
    const id = ctx.nums.length
    // List text starts at the numbering's indent; equations' notes still reach the margin.
    const itemCtx: Ctx = { ...ctx, indent: 0, inList: true }
    return listItems(b.children).flatMap(({ item, subs }) => {
      const own = out.block(item, itemCtx)
      const first = own[0]
      const marked: Item[] = first && !('xml' in first)
        ? [{ props: { ...first.props, num: { id, level }, indent: undefined }, content: first.content }, ...own.slice(1)]
        : [{ props: { num: { id, level } }, content: '' }, ...own]
      const nested = subs.flatMap((s) => {
        const sub = s.kind === BLOCK_KIND.layout ? listLayoutOf(s) : undefined
        return sub ? sub.items(s as LayoutBlock, ctx, Math.min(level + 1, ListLayout.DEEPEST), out) : out.block(s, itemCtx)
      })
      return [...marked, ...nested]
    })
  }
}

/** `@layout.titlepage`: the title, large and bold, the lines centred under it, on a page of their own. */
class TitlePageLayout extends Layout {
  /**
   * How LaTeX sets it: its environment, the title's size (\LARGE, bold: about
   * 17 pt over 10 pt text, as a lab report's title usually is), and the space
   * under the title.
   */
  private static readonly LATEX = { environment: 'titlepage', titleSize: '\\LARGE', gap: '2em' } as const

  /** (Its title is set as the page's, large: the text alone, with its note.) */
  override latexTitle(b: LayoutBlock): string {
    return latexHeading(b.title ? segmentsToLatex(b.title) : '', b.note)
  }

  latex(b: LayoutBlock, title: string, out: LatexOut): string {
    const { environment, titleSize, gap } = TitlePageLayout.LATEX
    return [
      `\\begin{${environment}}`,
      '\\centering',
      '\\vspace*{\\fill}',
      title ? `{${titleSize}\\bfseries ${title}\\par}` : '',
      title && b.children.length ? `\\vspace{${gap}}` : '',
      out.join(b.children),
      '\\vspace*{\\fill}',
      `\\end{${environment}}`,
    ].filter(Boolean).join('\n')
  }

  docx(b: LayoutBlock, ctx: Ctx, _title: Item[], out: DocxOut): Item[] {
    // In Word's Title style, a way down the page; then the lines centred, then a new page.
    return [
      ...(b.title ? [{
        props: { style: TITLE_STYLE, before: SPACING.titlePage },
        content: segmentRuns(b.title, { bold: true, size: fontSizeOf(ctx.o) + TITLE_PAGE_SIZE_STEP }),
      }] : []),
      ...(b.note ? [{ props: { jc: ALIGN.center, after: SPACING.author }, content: segmentRuns(b.note) }] : []),
      ...out.blocks(b.children, { ...ctx, center: true }),
      { xml: PAGE_BREAK },
    ]
  }
}

/** Each layout's class; a block with none (`@steps.only.name.val`) keeps its lines as they are. */
const LAYOUTS: Record<LayoutStyle, Layout> = {
  text: new PlainLayout(),
  list: new ListLayout(),
  center: new CenterLayout(),
  align: new AlignLayout(),
  titlepage: new TitlePageLayout(),
}
const NO_LAYOUT = LAYOUTS[LAYOUT_STYLE.text]

/** A block's layout. */
const layoutOf = (b: LayoutBlock): Layout => (b.style ? LAYOUTS[b.style] : NO_LAYOUT)

/**
 * `@layout.column`: the block's columns (columnGrid) side by side, row by row,
 * under its title; each column laid out as the block's layout says.
 */
class ColumnArrangement extends Layout {
  /** LaTeX: each column a minipage, the gap between them LaTeX's own between columns, and a little space between rows. */
  private static readonly LATEX = { gap: '\\columnsep', rowGap: '\\medskip' } as const
  /** Word: the gap between columns, in twips (about 0.6 cm). */
  private static readonly DOCX_GAP = 340

  latex(b: LayoutBlock, title: string, out: LatexOut): string {
    const { gap, rowGap } = ColumnArrangement.LATEX
    const { perRow, rows } = columnParts(b)
    const layout = layoutOf(b)
    const width = `\\dimexpr(\\linewidth-${perRow - 1}${gap})/${perRow}\\relax`
    // (Each column's equations have its share of the line, which decides which might not fit.)
    const column = out.within(1 / perRow)
    const row = (cells: LayoutBlock[]) => `\\noindent\n${cells
      // (\vspace{0pt}: the columns' tops line up, whatever each starts with.)
      .map((part) => [`\\begin{minipage}[t]{${width}}\\vspace{0pt}`, layout.latex(part, '', column), '\\end{minipage}'].join('\n'))
      .join(`%\n\\hspace{${gap}}%\n`)}\\par`
    return under(title, rows.map(row).join(`\n${rowGap}\n`))
  }

  docx(b: LayoutBlock, ctx: Ctx, title: Item[], out: DocxOut): Item[] {
    const gap = ColumnArrangement.DOCX_GAP
    const { perRow, rows } = columnParts(b)
    const layout = layoutOf(b)
    const width = ctx.width - ctx.indent
    const cellWidth = Math.floor(width / perRow)
    // (A cell's margins are inside its width: half the gap on each side.)
    const inner: Ctx = { ...ctx, width: cellWidth - gap, indent: 0 }
    const cell = (part: LayoutBlock | undefined) => {
      const items = part ? layout.docx(part, inner, [], out) : []
      // A cell has to end with a paragraph.
      if (!items.length || 'xml' in items[items.length - 1]) items.push({ props: { after: 0 }, content: '' })
      return `<w:tc><w:tcPr><w:tcW w:w="${cellWidth}" w:type="dxa"/></w:tcPr>${items.map(itemXml).join('')}</w:tc>`
    }
    const tableRows = rows.map((cells) => `<w:tr>${Array.from({ length: perRow }, (_, i) => cell(cells[i])).join('')}</w:tr>`)
    const table = `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${ctx.indent ? `<w:tblInd w:w="${ctx.indent}" w:type="dxa"/>` : ''}`
      + `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="${gap / 2}" w:type="dxa"/><w:right w:w="${gap / 2}" w:type="dxa"/></w:tblCellMar>`
      + '<w:tblLook w:val="0000"/></w:tblPr>'
      + `<w:tblGrid>${`<w:gridCol w:w="${cellWidth}"/>`.repeat(perRow)}</w:tblGrid>`
      + `${tableRows.join('')}</w:tbl>`
    // Space after it (two tables in a row would otherwise merge).
    return [...title, { xml: table }, { props: { after: 0 }, content: '' }]
  }
}
const COLUMNS = new ColumnArrangement()

/** How a block is arranged: in columns, or as its layout alone. */
const arrangementOf = (b: LayoutBlock): Layout => (b.columns ? COLUMNS : layoutOf(b))

/** A block's layout, if it's a list (a sub-list, inside another's item). */
const listLayoutOf = (b: Block): ListLayout | undefined => {
  const layout = b.kind === BLOCK_KIND.layout ? layoutOf(b) : undefined
  return layout instanceof ListLayout ? layout : undefined
}

/** `@layout.list(1) { … }` and the other layouts: lines arranged, shown as its display settings say. */
export class LayoutConstruct extends Construct<LayoutBlock> {
  readonly kind = BLOCK_KIND.layout

  latex(b: LayoutBlock, out: LatexOut): string {
    if (b.error && !b.children.length) return errorComment(b.line, LAYOUT_SYNTAX.openerOf(b), b.error)
    if (b.display === DISPLAY.hidden) return ''
    // (In columns, the title's set as its layout sets it, above them.)
    return arrangementOf(b).latex(b, layoutOf(b).latexTitle(b, out.o), out)
  }

  docx(b: LayoutBlock, ctx: Ctx, out: DocxOut): Item[] {
    if (b.display === DISPLAY.hidden || (b.error && !b.children.length)) return []
    const level = b.section?.level ?? HEADING_LEVEL.paragraph
    const title: Item[] = b.title || b.note ? [headingParagraph(ctx, level, docxHeading(b.title, b.note), b.section?.number)] : []
    return arrangementOf(b).docx(b, ctx, title, out)
  }

  notes(b: LayoutBlock, notesOf: (blocks: Block[]) => Segments[]): Segments[] {
    return notesOf(b.children)
  }
}
