/**
 * References as an engine module: a sheet's list of references,
 * `@references { … }` (a reference a line, in Harvard's style or MLA's), listed
 * on a page of its own at the end of the document wherever it's written; and
 * citations of them in text, `@cite[1]`, written as the style cites them,
 * `(Smith, 2020)`, above the list too. A ⚙ after its `{` opens a panel in the
 * Output pane's place to edit it (editor.tsx).
 */
import {
  BlockMember, EngineModule, fillTextTokens, type Extension, type Member, type ModuleBlockKind, type ModuleGrammar, type NodeReader, type PlacedTopic,
  type ReadsLines,
} from '../../lib/plugin.ts'
import { REFERENCES_TYPE, ReferencesConstruct } from './block.ts'
import { REFERENCES_GRAMMAR, REFERENCES_ID, REFERENCES_TOKEN } from './grammar.ts'
import { REFERENCES_TOPICS } from './language.ts'
import { referencesMenu } from './menu.ts'
import { ReferencesReader, SheetReferences } from './reader.ts'
import { CITATION, CITE_NAME, REFERENCES_BLOCK, citedOf } from './syntax.ts'
import { ReferencesView } from './view.tsx'

/** The references module's kinds of block (one object, as blockKinds asks). */
const REFERENCES_BLOCK_KINDS: Readonly<Record<string, ModuleBlockKind>> = {
  [REFERENCES_TYPE]: { construct: new ReferencesConstruct(), view: ReferencesView },
}

export class ReferencesModule extends EngineModule implements ReadsLines {
  readonly id = REFERENCES_ID

  /** This sheet's references, as its reader finds them, for its citations. */
  private readonly references = new SheetReferences()

  /** Its lines of a sheet: the `@references { }` block (see ReadsLines). */
  lineReaders(): NodeReader[] {
    return [new ReferencesReader(this.references)]
  }

  /** A citation in text, `@cite[1]`, as the sheet's style cites it: `(Smith, 2020)`. */
  override fillText(text: string): { text: string; error?: string } {
    if (!text.includes(CITE_NAME)) return { text }
    let error: string | undefined
    const filled = fillTextTokens(text, REFERENCES_TOKEN.citation, (whole) => {
      const cites = this.references.cite(citedOf(CITATION.exec(whole)!.groups!.cited))
      if ('text' in cites) return cites.text
      error ??= `${whole}: ${cites.error}`
      return whole
    })
    return { text: filled, error }
  }

  /** Its topics of the language tree: what's said about its features, with examples the tests check (language.ts). */
  override languageTopics(): readonly PlacedTopic[] {
    return REFERENCES_TOPICS
  }

  /** Its part of a sheet's tree: the `@references { }` block, and a citation in text. */
  override grammar(): ModuleGrammar {
    return REFERENCES_GRAMMAR
  }

  /** The list of references, as a block of its own (block.ts). */
  override blockKinds(): Readonly<Record<string, ModuleBlockKind>> {
    return REFERENCES_BLOCK_KINDS
  }

  /** A ⚙ after the list's `{`, which opens its panel (menu.ts). */
  override editorExtensions(): readonly Extension[] {
    return [referencesMenu]
  }

  override builtinMembers(): Member[] {
    return [new BlockMember(REFERENCES_BLOCK, 'The sheet’s references, a line each, listed on a page of their own at the end; cite them in text with @cite[1]')]
  }
}
