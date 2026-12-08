/**
 * A sheet's list of references as text, for the editor's panel (editor.tsx):
 * where it is, what it says as the panel shows it, and the text the panel
 * writes back, a reference a line:
 *
 *     @references(style mla) {
 *         author "Smith, John", year 2020, title "Physics", publisher "Wiley"
 *     }
 */
import {
  BLOCK_CLOSE, BLOCK_OPEN, INDENT, LEADING_SPACES, NODE_KIND, ROUND_BRACKETS, TOKEN_KIND, blockParts, encode, isToken, statementNodeOf, textOf,
  type Part, type SyntaxNode,
} from '../../lib/plugin.ts'
import { LIST_SETTINGS, REFERENCE_SETTINGS, type ListSettings, type Reference } from './entries.ts'
import { REFERENCES_NODE } from './grammar.ts'
import { LINE_BREAK, REFERENCES_NAME } from './syntax.ts'

/** What's in a list's opener's brackets, from its name as the tree read it (`@references(style mla)`): its settings. */
export function openerSettingsText(name: string): string | undefined {
  const rest = name.slice(REFERENCES_NAME.length)
  return rest.startsWith(ROUND_BRACKETS.open) && rest.endsWith(ROUND_BRACKETS.close)
    ? rest.slice(ROUND_BRACKETS.open.length, -ROUND_BRACKETS.close.length)
    : undefined
}

/** A list of references in a sheet's text: where its text is (offsets), the line it starts on (from 1), and how far in it is. */
export interface SheetList {
  /** The start of its opener's line (its indentation too). */
  readonly start: number
  /** Just after its `}`. */
  readonly end: number
  readonly line: number
  readonly indent: string
  /** For the ⚙: just after its opener's `{`. */
  readonly button: number
}

const lineAt = (text: string, offset: number) => text.slice(0, offset).split(LINE_BREAK).length
const indentAt = (text: string, offset: number) => LEADING_SPACES.exec(text.slice(text.lastIndexOf(LINE_BREAK, offset - 1) + 1))![0]

/** Every list of references in a sheet's text closed by its `}` (one that isn't runs to the end, so isn't offered), in order. */
export function sheetLists(text: string): SheetList[] {
  const found: SheetList[] = []
  const visit = (parts: readonly Part[], from: number) => {
    let at = from
    for (const p of parts) {
      const length = textOf(p).length
      if (!isToken(p)) {
        if (p.kind === REFERENCES_NODE.block) {
          const { head, closer } = blockParts(p)
          if (closer && textOf(closer).trimStart().startsWith(BLOCK_CLOSE)) {
            found.push({
              start: at, end: at + textOf(p).trimEnd().length, line: lineAt(text, at), indent: indentAt(text, at),
              button: at + textOf(head).indexOf(BLOCK_OPEN) + BLOCK_OPEN.length,
            })
          }
        } else if (p.parts.length && !isToken(p.parts[0])) visit(p.parts, at)
      }
      at += length
    }
  }
  visit(encode(text).body, 0)
  return found
}

/** A reference's line as the panel has it: what it says, or, if it can't be read, as written and why. */
export interface ReferenceLine {
  readonly reference: Reference
  /** A line that can't be read: as written (written back as it is until it's changed), and what's wrong with it. */
  readonly written?: string
  readonly error?: string
}

/** A list as the panel shows it: its settings (its style), its opener's note, and its references, in the order written. */
export interface ReferencesModel {
  readonly settings: ListSettings
  readonly note?: string
  readonly lines: readonly ReferenceLine[]
}

/** A list's text (from its opener to its `}`) as the panel shows it. */
export function readReferences(text: string): ReferencesModel {
  const block = encode(text.trimStart()).body[0]
  const parts = block?.kind === REFERENCES_NODE.block ? blockParts(block) : undefined
  const tokenIn = (within: readonly Part[], t: string) => within.find((p) => isToken(p) && p.t === t)
  const name = parts && tokenIn(statementNodeOf(parts.head).parts, TOKEN_KIND.blockName)
  const note = parts && tokenIn(parts.head.parts, TOKEN_KIND.note)
  const written = (parts?.body ?? [])
    .flatMap((p): SyntaxNode[] => (p.kind === NODE_KIND.entry ? [statementNodeOf(p)] : []))
    .filter((p) => p.kind === REFERENCES_NODE.entry).map((p) => textOf(p).trim()).filter(Boolean)
  const lines = written.map((line): ReferenceLine => {
    const { settings, error } = REFERENCE_SETTINGS.parse(line)
    return error ? { reference: settings, written: line, error } : { reference: settings }
  })
  return { settings: LIST_SETTINGS.parse(name && openerSettingsText(textOf(name))).settings, note: note && textOf(note), lines }
}

/** A list as text, `indent` in: its opener (its style in brackets, unless it's Harvard; its note), a reference a line, and its `}`. */
export function writeReferences({ settings, note, lines }: ReferencesModel, indent: string): string {
  const said = LIST_SETTINGS.format(settings)
  const opener = `${indent}${REFERENCES_NAME}${said ? `${ROUND_BRACKETS.open}${said}${ROUND_BRACKETS.close}` : ''} ${BLOCK_OPEN}${note ? `  ${note}` : ''}`
  // (A reference with nothing said yet is a blank line, until something is.)
  const body = lines.map((l) => `${indent}${INDENT}${l.written ?? REFERENCE_SETTINGS.format(l.reference)}`.trimEnd())
  return [opener, ...body, `${indent}${BLOCK_CLOSE}`].join(LINE_BREAK)
}
