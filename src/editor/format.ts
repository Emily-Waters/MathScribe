/**
 * Formatting the sheet in the editor (Ctrl/⌘+Shift+F): the tree's formatting
 * (lib/tree/format.ts) as changes to the editor's text, so the cursor and the
 * selection stay with what they were on, and it undoes in one step. The
 * modules' rewrites (a series' shared unit written once) come first, then the
 * spacing of the text they make, the two as one change.
 */
import type { Command } from '@codemirror/view'
import { ChangeSet } from '@codemirror/state'
import { applyChanges, formatChanges, rewriteChanges } from '../lib/tree/index.ts'

/** The key that formats the sheet: Ctrl+Shift+F (⌘+Shift+F on a Mac). */
export const FORMAT_KEY = 'Mod-Shift-f'

/** Format the sheet in the editor. */
export const formatDocument: Command = (view) => {
  const source = view.state.doc.toString()
  const rewrites = rewriteChanges(source)
  const rewritten = applyChanges(source, rewrites)
  const spacing = formatChanges(rewritten)
  if (!rewrites.length && !spacing.length) return true
  const changes = ChangeSet.of(rewrites, source.length).compose(ChangeSet.of(spacing, rewritten.length))
  view.dispatch({ changes, userEvent: 'format' })
  return true
}
