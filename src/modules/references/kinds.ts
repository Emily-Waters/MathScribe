/**
 * The references module's kinds of node and token, each with the rules that
 * make it (grammar.ts); a citation typesets itself from a sheet's references.
 */
import { type ModulePart, NodeKind, TOKEN_CATEGORY, TokenKind, type Typeset } from '../../lib/plugin.ts'
import { CITATION_RULE, REFERENCES_FILLED, REFERENCES_NODE, REFERENCES_OPENER_TOLD, REFERENCES_TOKEN } from './grammar.ts'
import type { SheetReferences } from './reader.ts'
import { CITATION, citedOf } from './syntax.ts'

/** A citation in text, `@cite[1]`, typeset as the sheet's style cites it: `(Smith, 2020)`. */
class CitationToken extends TokenKind {
  /** The sheet's references, as its reader finds them, wherever they're written. */
  private readonly references: SheetReferences

  constructor(references: SheetReferences) {
    super({
      kind: REFERENCES_TOKEN.citation, describes: 'A citation of the sheet’s references in text: @cite[1], @cite[1, 3], @cite[1 p 23]',
      category: TOKEN_CATEGORY.opaque, textRules: [CITATION_RULE],
    })
    this.references = references
  }

  override typeset(typed: string): Typeset {
    const cites = this.references.cite(citedOf(CITATION.exec(typed)!.groups!.cited))
    return 'text' in cites ? cites : { text: typed, error: `${typed}: ${cites.error}` }
  }
}

/** The references module's kinds of node and token, a citation of `references` (a sheet's). */
export const referencesParts = (references: SheetReferences): readonly ModulePart[] => [
  new NodeKind({ kind: REFERENCES_NODE.opener, describes: 'An @references block’s opener, with its style in its brackets: @references(style mla) {', line: REFERENCES_OPENER_TOLD }),
  new NodeKind({ kind: REFERENCES_NODE.entry, describes: 'A reference in an @references block: author "Smith, John", year 2020, title "Physics"', fills: REFERENCES_FILLED }),
  new NodeKind({ kind: REFERENCES_NODE.block, describes: 'An @references block: its opener, its references, and its }' }),
  new CitationToken(references),
]
