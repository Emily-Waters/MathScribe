/**
 * The list of references as a block of the references module's own: what its
 * reader made of `@references { … }` (its heading, and each reference as its
 * style lists it), written to LaTeX and Word (its construct, here) and drawn in
 * the Rendered tab (view.tsx). Wherever it's written, it's the last thing in the
 * document, on a page of its own (ReferencesReader.finish).
 *
 * In LaTeX, as it's written by hand: a new page, an unnumbered section, and the
 * references with a hanging indent:
 *
 *   \clearpage
 *   \section*{References}
 *   \begin{list}{}{\setlength{\leftmargin}{2em}\setlength{\itemindent}{-2em}}
 *       \item Smith, J. (2020) \textit{Physics}. London: Wiley.
 *   \end{list}
 */
import { BLOCK_KIND, Construct, HEADING_LEVEL, docxKit, latexKit, type CustomBlock, type DocxOut, type LatexOut } from '../../lib/plugin.ts'

/** The references module's kind of block. */
export const REFERENCES_TYPE = 'references.list'

/** What a list of references shows: its heading, and each reference as its style lists it, in that order (as a sheet's text: `*Physics*`). */
export interface ReferencesData {
  readonly heading: string
  readonly entries: readonly string[]
}

/** The pieces of a list of references in LaTeX. */
const LIST = {
  newPage: '\\clearpage',
  heading: (text: string) => `\\section*{${text}}`,
  /** A list with a hanging indent: each reference's first line out to the margin, the rest 2em in. */
  begin: '\\begin{list}{}{\\setlength{\\leftmargin}{2em}\\setlength{\\itemindent}{-2em}}',
  item: (text: string) => `\t\\item ${text}`,
  end: '\\end{list}',
} as const

/** A reference's paragraph in Word: a hanging indent, as in LaTeX (2 em, in twips), and a gap after it. */
const WORD_ENTRY = { hanging: 480, after: 120 } as const

/** A list of references in LaTeX: on a new page, under its heading. */
export function referencesLatex(data: ReferencesData): string {
  return [
    LIST.newPage,
    LIST.heading(latexKit.titleToLatex(data.heading)),
    ...(data.entries.length ? [LIST.begin, ...data.entries.map((e) => LIST.item(latexKit.titleToLatex(e))), LIST.end] : []),
  ].join('\n')
}

/** A list of references in Word: on a new page, under its heading as a section's, each with a hanging indent. */
export function referencesDocx(data: ReferencesData, ctx: docxKit.Ctx): docxKit.Item[] {
  const entry = (text: string) => ({
    xml: `<w:p><w:pPr><w:spacing w:after="${WORD_ENTRY.after}"/><w:ind w:left="${WORD_ENTRY.hanging}" w:hanging="${WORD_ENTRY.hanging}"/></w:pPr>`
      + `${docxKit.titleRuns(text)}</w:p>`,
  })
  return [
    { xml: docxKit.PAGE_BREAK },
    docxKit.headingParagraph(ctx, HEADING_LEVEL.section, docxKit.titleRuns(data.heading)),
    ...data.entries.map(entry),
  ]
}

/** A list of references: in LaTeX and Word on a page of its own (referencesLatex, referencesDocx). */
export class ReferencesConstruct extends Construct<CustomBlock> {
  readonly kind = BLOCK_KIND.custom

  latex(b: CustomBlock, _out: LatexOut): string {
    if (b.error) return latexKit.errorComment(b.line, b.source ?? '', b.error)
    return referencesLatex(b.data as ReferencesData)
  }

  docx(b: CustomBlock, ctx: docxKit.Ctx, _out: DocxOut): docxKit.Item[] {
    // Errors stay out of the document, as in the LaTeX export.
    if (b.error) return []
    return referencesDocx(b.data as ReferencesData, ctx)
  }
}
