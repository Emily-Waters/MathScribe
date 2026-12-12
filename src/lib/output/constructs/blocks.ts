/**
 * The constructs for blocks over several lines that aren't layouts: equations
 * under a title (`@constants { }`, species' names), imported data, and a
 * `@scope { }` block. A title is a heading line, and what's under it is plain.
 */
import { BLOCK_KIND, type Block, type CardBlock, type CustomBlock, type GroupBlock, type ImportBlock } from '../../sheet/blocks.ts'
import { DISPLAY } from '../../syntax.ts'
import { titleSegments, type Segments } from '../../sheet/segments.ts'
import { errorComment, gather, titled as latexTitled, type Equation } from '../latexKit.ts'
import { moduleBlockKind } from '../../engine/index.ts'
import { equation, heading as docxHeading, titled as docxTitled, type Ctx, type Item } from '../docxKit.ts'
import { Construct, type DocxOut, type LatexOut } from './construct.ts'

/**
 * Equations under their title: `@constants { … }`, a module's (chemistry's
 * species' names). One on a line of its own is its equation, without the title.
 */
export class CardConstruct extends Construct<CardBlock> {
  readonly kind = BLOCK_KIND.card

  latex(b: CardBlock, out: LatexOut): string {
    if (b.hidden && !b.error && !b.entries.some((e) => e.error)) return ''
    const shown = b.entries.filter((e) => !e.error)
    const errors = b.entries.filter((e) => e.error).map((e) => errorComment(e.line, e.source, e.error!))
    const body = [...errors, ...(shown.length ? [gather(shown, out.share)] : [])].join('\n')
    return b.single ? body : latexTitled(out.o, titleSegments(b.title), b.note, body)
  }

  docx(b: CardBlock, ctx: Ctx): Item[] {
    if (b.hidden && !b.error) return []
    const shown = b.entries.filter((e) => !e.error)
    if (!shown.length) return []
    const equations = (inner: Ctx) => shown.map((e) => equation(inner, e.tex, e.note))
    return b.single ? equations(ctx) : docxTitled(ctx, docxHeading(titleSegments(b.title), b.note), equations)
  }

  notes(b: CardBlock): Segments[] {
    return b.entries.map((e) => e.note).filter((n): n is Segments => !!n)
  }
}

/** `@import("run1.csv")` with its rows: it only defines variables, so it isn't part of the document. */
export class ImportConstruct extends Construct<ImportBlock> {
  readonly kind = BLOCK_KIND.import

  latex(): string {
    return ''
  }

  docx(): Item[] {
    return []
  }
}

/**
 * `@scope(Title) { … }`: a block that scopes its variables. In the exports,
 * its title is a heading line (one written as a heading, `@scope(## Energy)`,
 * a subsection's, numbered as one), and its lines are as they'd be outside it.
 */
export class GroupConstruct extends Construct<GroupBlock> {
  readonly kind = BLOCK_KIND.group

  latex(b: GroupBlock, out: LatexOut): string {
    if (b.display === DISPLAY.hidden) return ''
    return latexTitled(out.o, b.title, b.note, out.join(b.children), b.section?.level)
  }

  docx(b: GroupBlock, ctx: Ctx, out: DocxOut): Item[] {
    if (b.display === DISPLAY.hidden) return []
    return docxTitled(ctx, docxHeading(b.title, b.note), (inner) => out.blocks(b.children, inner), b.section?.level, b.section?.number)
  }

  notes(b: GroupBlock, notesOf: (blocks: Block[]) => Segments[]): Segments[] {
    return notesOf(b.children)
  }
}

/** What's said of a block of a module's kind when no module installed has that kind. */
const unknownKind = (type: string) => `No module installed has the kind of block ${type}.`

/**
 * A block of a module's own kind: written by the construct its module gives for
 * its `type` (EngineModule.blockKinds).
 */
export class CustomConstruct extends Construct<CustomBlock> {
  readonly kind = BLOCK_KIND.custom

  latex(b: CustomBlock, out: LatexOut): string {
    const kind = moduleBlockKind(b.type)
    return kind ? kind.construct.latex(b, out) : errorComment(b.line, b.type, unknownKind(b.type))
  }

  docx(b: CustomBlock, ctx: Ctx, out: DocxOut): Item[] {
    return moduleBlockKind(b.type)?.construct.docx(b, ctx, out) ?? []
  }

  override equation(b: CustomBlock): Equation | null {
    return moduleBlockKind(b.type)?.construct.equation(b) ?? null
  }

  override latexItem(b: CustomBlock, out: LatexOut): string {
    return moduleBlockKind(b.type)?.construct.latexItem(b, out) ?? this.latex(b, out)
  }

  override notes(b: CustomBlock, notesOf: (blocks: Block[]) => Segments[]): Segments[] {
    return moduleBlockKind(b.type)?.construct.notes(b, notesOf) ?? []
  }
}
