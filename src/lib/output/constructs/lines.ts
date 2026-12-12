/**
 * The constructs for single lines of a sheet: headings, prose, raw LaTeX, gaps,
 * and calculations.
 */
import { BLOCK_KIND, type CalcBlock, type HeadingBlock, type LatexBlock, type RuleBlock, type SpacerBlock, type TextBlock } from '../../sheet/blocks.ts'
import { moduleFigureKind, type TraceLine } from '../../engine/index.ts'
import { centredEquation, errorComment, gather, headingLine, segmentsToLatex, type Equation } from '../latexKit.ts'
import { segmentsText, titleOrNone, titleSegments, type Segments } from '../../sheet/segments.ts'
import { PARA_BORDER, SPACING, baseProps, equation, fontSizeOf, headingParagraph, picture, segmentRuns, type Ctx, type Item } from '../docxKit.ts'
import { Construct, type LatexOut } from './construct.ts'

/**
 * Text's LaTeX, with its error as a comment above it if it has one (a `{{x}}`
 * that can't be worked out, kept as typed): the text is still the sheet's, so
 * it stays, and the comment says what's wrong, as a calculation's does.
 */
const withErrorNoted = (b: { line: number, text: Segments, error?: string }, latex: string): string =>
  b.error ? `${errorComment(b.line, segmentsText(b.text), b.error)}\n${latex}` : latex

/** A line of the working inside a call, as an equation: its note (the engine's words, not a sheet's line) as it's drawn. */
const traced = (t: TraceLine): Equation => ({ tex: t.tex, note: t.note === undefined ? undefined : titleOrNone(titleSegments(t.note)) })

/** `# Title`, `## Title`, `### Title`: a section, a subsection, a bold heading. */
export class HeadingConstruct extends Construct<HeadingBlock> {
  readonly kind = BLOCK_KIND.heading

  latex(b: HeadingBlock, out: LatexOut): string {
    return withErrorNoted(b, headingLine(b.level, segmentsToLatex(b.text), out.o.numberSections))
  }

  docx(b: HeadingBlock, ctx: Ctx): Item[] {
    return [headingParagraph(ctx, b.level, segmentRuns(b.text), b.number)]
  }
}

/**
 * A text block's own headings, by level (1 the largest): not numbered, and
 * smaller than the sheet's. LaTeX: each one's font, on a line of its own, with
 * a little room above and below. Word: how much larger than the text (in
 * half-points), and whether italic.
 */
const TEXT_HEADINGS = {
  1: { latex: '\\large\\bfseries', sizeStep: 4, italic: false },
  2: { latex: '\\bfseries', sizeStep: 0, italic: false },
  3: { latex: '\\bfseries\\itshape', sizeStep: 0, italic: true },
} as const
type TextHeadingLevel = keyof typeof TEXT_HEADINGS

/** How far in a text block's quote is set (twips: half an inch). */
const QUOTE_INDENT = 720

/** LaTeX's environment for a quote. */
const QUOTE_ENVIRONMENT = 'quote'

/**
 * `> Prose`, and a paragraph of a @text block: text with `$…$` maths;
 * in a text block, also a heading of its own (not numbered) or a quote.
 */
export class TextConstruct extends Construct<TextBlock> {
  readonly kind = BLOCK_KIND.text

  latex(b: TextBlock): string {
    // (As in a title: a name's subscript, v_0, and `$…$` as maths.)
    const text = segmentsToLatex(b.text)
    if (b.heading) {
      const { latex } = TEXT_HEADINGS[b.heading as TextHeadingLevel]
      return withErrorNoted(b, `\\par\\medskip\\noindent{${latex} ${text}\\par}\\nobreak\\smallskip`)
    }
    return withErrorNoted(b, b.quote ? `\\begin{${QUOTE_ENVIRONMENT}}\n${text}\n\\end{${QUOTE_ENVIRONMENT}}` : text)
  }

  docx(b: TextBlock, ctx: Ctx): Item[] {
    if (b.heading) {
      const { sizeStep, italic } = TEXT_HEADINGS[b.heading as TextHeadingLevel]
      const size = sizeStep ? fontSizeOf(ctx.o) + sizeStep : undefined
      return [{ props: { ...baseProps(ctx), keepNext: true, ...SPACING.title }, content: segmentRuns(b.text, { bold: true, italic, size }) }]
    }
    if (b.quote) {
      return [{ props: { ...baseProps(ctx), indent: ctx.indent + QUOTE_INDENT, border: PARA_BORDER.left }, content: segmentRuns(b.text) }]
    }
    return [{ props: baseProps(ctx), content: segmentRuns(b.text) }]
  }
}

/** `---` in a @text block: a rule across the page. */
export class RuleConstruct extends Construct<RuleBlock> {
  readonly kind = BLOCK_KIND.rule

  latex(): string {
    return '\\par\\noindent\\rule{\\linewidth}{0.4pt}\\par'
  }

  docx(_b: RuleBlock, ctx: Ctx): Item[] {
    // (An empty paragraph with a line along its bottom.)
    return [{ props: { ...baseProps(ctx), border: PARA_BORDER.bottom }, content: '' }]
  }
}

/** `@latex { … }`, or a reaction on its own line: LaTeX displayed, not worked out. */
export class LatexConstruct extends Construct<LatexBlock> {
  readonly kind = BLOCK_KIND.latex

  latex(b: LatexBlock): string {
    if (b.error) return errorComment(b.line, b.latex, b.error)
    return gather([{ tex: b.latex }])
  }

  docx(b: LatexBlock, ctx: Ctx): Item[] {
    // (Errors stay out of the document, as for calculations.)
    return b.error ? [] : [equation(ctx, b.latex)]
  }

  equation(b: LatexBlock): Equation | null {
    return b.error ? null : { tex: b.latex }
  }

  latexItem(b: LatexBlock): string {
    return b.error ? this.latex(b) : `$\\displaystyle ${b.latex}$`
  }
}

/** Two or more blank lines: a gap of one line. */
export class SpacerConstruct extends Construct<SpacerBlock> {
  readonly kind = BLOCK_KIND.spacer

  latex(): string {
    return '\\vspace{\\baselineskip}'
  }

  docx(): Item[] {
    return [{ props: { after: 0 }, content: '' }]
  }
}

/** What's said of a figure of a kind no module installed has. */
const unknownFigure = (type: string) => `No module installed has the kind of figure ${type}.`

/** A calculation: its equation (with any working inside function calls above it), and any figure a module makes of it (a plot). */
export class CalcConstruct extends Construct<CalcBlock> {
  readonly kind = BLOCK_KIND.calc

  latex(b: CalcBlock, out: LatexOut): string {
    if (b.error) return errorComment(b.line, b.source, b.error)
    if (b.hidden) return ''
    // A figure (a plot), as its module writes it, then the line's equations (a fit's, if any), centred under it as it is.
    if (b.figure) {
      const figure = moduleFigureKind(b.figure.type)?.latex(b.figure.data) ?? errorComment(b.line, b.source, unknownFigure(b.figure.type))
      return [figure, b.tex ? centredEquation({ tex: b.tex, note: b.note }) : ''].filter(Boolean).join('\n')
    }
    // The working inside a function call: indented and a little smaller, above the line.
    const working = b.trace?.length ? ['\\begin{msworking}', gather(b.trace.map(traced), out.share), '\\end{msworking}'].join('\n') : ''
    return [working, gather([{ tex: b.tex, note: b.note }], out.share)].filter(Boolean).join('\n')
  }

  docx(b: CalcBlock, ctx: Ctx): Item[] {
    // Errors stay out of the document, as in the LaTeX export.
    if (b.error || b.hidden) return []
    // A figure (a plot): its picture (if it was drawn), then the line's equations.
    if (b.figure) {
      const image = ctx.images.get(b.figure.data)
      return [...(image ? [picture(ctx, image)] : []), ...(b.tex ? [equation({ ...ctx, center: true }, b.tex, b.note)] : [])]
    }
    return [
      ...(b.trace ?? []).map(traced).map((t) => equation(ctx, t.tex, t.note, true)),
      equation(ctx, b.tex, b.note),
    ]
  }

  equation(b: CalcBlock): Equation | null {
    return !b.error && !b.hidden && !b.trace?.length && !b.figure ? { tex: b.tex, note: b.note } : null
  }

  latexItem(b: CalcBlock, out: LatexOut): string {
    if (b.error || b.trace?.length) return this.latex(b, out)
    return `$\\displaystyle ${b.tex}$${b.note ? ` \\hfill ${segmentsToLatex(b.note)}` : ''}`
  }

  notes(b: CalcBlock): Segments[] {
    return [b.note, ...(b.trace ?? []).map((t) => traced(t).note)].filter((n): n is Segments => !!n)
  }
}
