/**
 * The references module's part of a sheet's tree: the `@references { }` block,
 * its lines each a reference, kept whole (a `//` in an address is the
 * address's, not a note); and a citation in text, `@cite[1]`, as one token.
 */
import {
  BODY_END, CONTENT, LINE_CONTEXT, SIGIL, TOKEN_CATEGORY, ownedKinds, token, type ModuleGrammar, type ModulePart, NodeKind, type TextRule, TokenKind,
} from '../../lib/plugin.ts'
import { CITATION_AT, REFERENCES_OPENER } from './syntax.ts'

/** The references module's id (EngineModule.id): its kinds are `references.…`. */
export const REFERENCES_ID = 'references'

/** The references module's kinds of node. */
export const REFERENCES_NODE = ownedKinds(REFERENCES_ID, {
  /** `@references {`, or `@references(style mla) {`. */
  opener: 'opener',
  /** A reference: `author "Smith, John", year 2020, title "Physics"`. */
  entry: 'reference',
  /** An `@references` block: its opener, its references, and its `}`. */
  block: 'block',
})

/** The references module's kinds of token. */
export const REFERENCES_TOKEN = ownedKinds(REFERENCES_ID, {
  /** A citation in text: `@cite[1]`. */
  citation: 'citation',
})

/** The context of an `@references { }` block's lines: each a reference. */
const REFERENCES_CONTEXT = 'references'

/** A citation in text, `@cite[1]`: one token, which the reader fills in as the sheet's style cites it. */
const CITATION_RULE: TextRule = {
  describes: 'a citation of the sheet\'s references in text, @cite[1]',
  starts: SIGIL,
  read: (pos, text) => {
    CITATION_AT.lastIndex = pos
    const m = CITATION_AT.exec(text)
    return m ? { parts: [token(REFERENCES_TOKEN.citation, m[0])], length: m[0].length } : undefined
  },
}

/** The references module's kinds of node and token, a citation with the rule that reads it. */
export const REFERENCES_PARTS: readonly ModulePart[] = [
  new NodeKind({ kind: REFERENCES_NODE.opener, describes: 'An @references block’s opener, with its style in its brackets: @references(style mla) {' }),
  new NodeKind({ kind: REFERENCES_NODE.entry, describes: 'A reference in an @references block: author "Smith, John", year 2020, title "Physics"' }),
  new NodeKind({ kind: REFERENCES_NODE.block, describes: 'An @references block: its opener, its references, and its }' }),
  new TokenKind({
    kind: REFERENCES_TOKEN.citation, describes: 'A citation of the sheet’s references in text: @cite[1], @cite[1, 3], @cite[1 p 23]',
    category: TOKEN_CATEGORY.opaque, textRules: [CITATION_RULE],
  }),
]

export const REFERENCES_GRAMMAR: ModuleGrammar = {
  contexts: [{ name: REFERENCES_CONTEXT, lineKind: REFERENCES_NODE.entry, content: CONTENT.whole }],
  syntaxes: [
    {
      kind: REFERENCES_NODE.opener, contexts: [LINE_CONTEXT.sheet], content: CONTENT.opener,
      matches: (_, split) => REFERENCES_OPENER.test(split().body),
      opens: { node: REFERENCES_NODE.block, context: REFERENCES_CONTEXT, ends: BODY_END.brace },
    },
  ],
}
