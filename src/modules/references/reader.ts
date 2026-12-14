/**
 * Reading a sheet's references, `@references { … }`: before any line is (so a
 * citation above them works: `@cite[1]`), and placed after everything else,
 * wherever they're written (the list's page is the document's last). A sheet
 * has one list: another is said to be one too many, where it's written.
 */
import {
  BLOCK_CLOSE, BLOCK_KIND, NodeReader, blockArgument, blockNameIn, blockParts, statementNodeOf, type CustomBlock, type SheetReader, type TreeItem,
} from '../../lib/plugin.ts'
import { REFERENCES_TYPE, type ReferencesData } from './block.ts'
import { LIST_SETTINGS, REFERENCE_SETTINGS } from './entries.ts'
import { REFERENCES_NODE } from './grammar.ts'
import { CITATION_STYLES_BY_NAME, citation, listOrder, type CitationStyle, type Listed } from './styles.ts'
import { CITE_NAME, REFERENCES_NAME, type Cited } from './syntax.ts'

/** A sheet's references, as its reader found them: what a citation cites, and how. */
export class SheetReferences {
  /** The style they're cited in (the list's), and each reference, in the order written (`@cite[1]` the first); none without a list. */
  private list: { style: CitationStyle; references: readonly Listed[] } | undefined

  /** The sheet's list, as it's read. */
  set(style: CitationStyle, references: readonly Listed[]): void {
    this.list = { style, references }
  }

  /** No list (before a sheet's is read). */
  clear(): void {
    this.list = undefined
  }

  /** A citation of references by their numbers (from 1), with any pages, as the style writes it: `(Smith, 2020, p. 23)`; or why it can't be. */
  cite(cited: readonly Cited[]): { text: string } | { error: string } {
    const list = this.list
    if (!list) return { error: `there's no ${REFERENCES_NAME} block in the sheet to cite from.` }
    const missing = cited.find((c) => !list.references[c.n - 1])
    if (missing !== undefined) {
      const count = list.references.length
      return { error: `there's no reference ${missing.n}: the ${REFERENCES_NAME} block lists ${count === 1 ? 'one' : count}.` }
    }
    return { text: citation(list.style, cited.map((c) => ({ reference: list.references[c.n - 1], pages: c.pages }))) }
  }
}

/** A list's settings' text (what's in its opener's brackets), from its tree item. */
function listSettingsText(item: TreeItem): string | undefined {
  const name = blockNameIn(statementNodeOf(blockParts(item.node).head).parts)
  return name && blockArgument(name)
}

/** `@references { … }`: the sheet's list of references, read first and placed last. */
export class ReferencesReader extends NodeReader {
  readonly kinds = [REFERENCES_NODE.block]
  private readonly references: SheetReferences
  /** The sheet's list, once it's read (the first written). */
  private list: { item: TreeItem; block: CustomBlock } | undefined

  constructor(references: SheetReferences) {
    super()
    this.references = references
  }

  override prepare(sheet: SheetReader): void {
    this.references.clear()
    this.list = undefined
    const item = [...sheet.allItems()].find((i) => i.node.kind === REFERENCES_NODE.block)
    if (!item) return
    const { line } = item
    const { settings, error: settingsError } = LIST_SETTINGS.parse(listSettingsText(item))
    const style = CITATION_STYLES_BY_NAME[settings.style]
    let lineError: string | undefined
    const references = item.body.filter((b) => b.node.kind === REFERENCES_NODE.entry && b.line.trimmed).map((b) => {
      const read = REFERENCE_SETTINGS.parse(b.line.trimmed)
      lineError ??= read.error && `Line ${b.line.number}: ${read.error}`
      return read.settings
    })
    // (As the style has them among each other: the same authors' two works of a year told apart, 2020a and 2020b.)
    const listed = style.distinguish(references)
    this.references.set(style, listed)
    const data: ReferencesData = { heading: style.heading, entries: listOrder(listed).map((r) => style.entry(r)) }
    const error = !item.closer ? `The ${REFERENCES_NAME} block on line ${line.number} is missing its closing ${BLOCK_CLOSE}.`
      : settingsError ?? lineError
    this.list = {
      item,
      block: { kind: BLOCK_KIND.custom, type: REFERENCES_TYPE, line: line.number, endLine: item.last + 1, data, source: line.trimmed, error },
    }
  }

  /** The sheet's list, and how many it has, are read ahead. */
  override readsAhead(item: TreeItem): boolean {
    return item.node.kind === REFERENCES_NODE.block
  }

  /** The sheet's list is placed at the end (finish); another is one too many, said where it's written. */
  read(item: TreeItem, sheet: SheetReader): void {
    if (item.line.index === this.list?.item.line.index) return
    const { line } = item
    sheet.add({
      kind: BLOCK_KIND.custom, type: REFERENCES_TYPE, line: line.number, endLine: item.last + 1, data: { heading: '', entries: [] } satisfies ReferencesData,
      source: line.trimmed,
      error: `A sheet has one ${REFERENCES_NAME} block, and this one's another (the first is on line ${this.list?.item.line.number}): `
        + `put every reference in that one, and cite each with ${CITE_NAME}[n].`,
    })
  }

  /** After the rest of the sheet: the list, on its own page. */
  override finish(sheet: SheetReader): void {
    if (this.list) sheet.add(this.list.block)
  }
}
