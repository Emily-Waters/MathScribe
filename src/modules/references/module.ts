/**
 * References as an engine module: a sheet's list of references,
 * `@references { … }` (a reference a line, in Harvard's style or MLA's), listed
 * on a page of its own at the end of the document wherever it's written; and
 * citations of them in text, `@cite[1]`, written as the style cites them,
 * `(Smith, 2020)`, above the list too. A ⚙ after its `{` opens a panel in the
 * Output pane's place to edit it (editor.tsx).
 */
import {
  BlockMember, EngineModule, type Extension, type Member, type ModuleBlockKind, type ModuleGrammar, type ModulePart, type NodeReader, type PlacedTopic,
  type ReadsLines,
} from '../../lib/plugin.ts'
import { REFERENCES_TYPE, ReferencesConstruct } from './block.ts'
import { REFERENCES_GRAMMAR, REFERENCES_PARTS, REFERENCES_ID, REFERENCES_TOKEN } from './grammar.ts'
import { REFERENCES_TOPICS } from './language.ts'
import { referencesMenu } from './menu.ts'
import { ReferencesReader, SheetReferences } from './reader.ts'
import { CITATION, REFERENCES_BLOCK, citedOf } from './syntax.ts'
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
  override fillTextToken(kind: string, typed: string): { text: string; error?: string } | undefined {
    if (kind !== REFERENCES_TOKEN.citation) return undefined
    const cites = this.references.cite(citedOf(CITATION.exec(typed)!.groups!.cited))
    return 'text' in cites ? cites : { text: typed, error: `${typed}: ${cites.error}` }
  }

  /** Its topics of the language tree: what's said about its features, with examples the tests check (language.ts). */
  override languageTopics(): readonly PlacedTopic[] {
    return REFERENCES_TOPICS
  }

  /** Its kinds of node and token: the `@references { }` block's, and a citation in text, with the rule that reads it. */
  override parts(): readonly ModulePart[] {
    return REFERENCES_PARTS
  }

  /** Its part of a sheet's tree: the `@references { }` block. */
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
