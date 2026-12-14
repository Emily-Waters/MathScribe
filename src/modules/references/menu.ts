/**
 * The ⚙ of the list of references in the editor, after its opener's `{`: it
 * opens the list's panel in the Output pane's place (editor.tsx), its style and
 * each reference's boxes; a second click closes it. (A sheet has one list: a
 * second is an error, so only the first has a ⚙.)
 */
import { type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { outputPanel, showOutputPanel } from '../../lib/pluginPage.ts'
import { REFERENCES_PANEL_KEY, referencesPanel } from './editor.tsx'
import { sheetLists } from './text.ts'

/** ⚙, drawn as text rather than an emoji. */
const COG = String.fromCodePoint(0x2699, 0xfe0e)

/** The ⚙'s tooltip and name. */
const COG_TEXT = { title: 'Edit the references: their style, and each one, in the Output pane', label: 'Edit the references' } as const

/** The ⚙ after the list's `{`. */
class CogButton extends WidgetType {
  eq() {
    return true
  }
  toDOM() {
    const button = document.createElement('button')
    button.className = 'cm-ms-import-button cm-ms-references-settings'
    button.textContent = COG
    button.title = COG_TEXT.title
    button.setAttribute('aria-label', COG_TEXT.label)
    button.addEventListener('mousedown', (e) => e.preventDefault())
    button.addEventListener('click', (e) => {
      e.preventDefault()
      showOutputPanel(outputPanel()?.key === REFERENCES_PANEL_KEY ? null : referencesPanel())
    })
    return button
  }
  ignoreEvent() {
    return true
  }
}

const button = Decoration.widget({ widget: new CogButton(), side: 1 })

/** A ⚙ after the sheet's list of references (its first: the one it uses). */
function cogButton(state: EditorState) {
  const list = sheetLists(state.doc.toString())[0]
  return list ? Decoration.set([button.range(list.button)]) : Decoration.none
}

/** The list of references' ⚙ button. */
export const referencesMenu: Extension = [
  EditorView.decorations.compute(['doc'], cogButton),
  EditorView.baseTheme({
    '.cm-ms-references-settings': { marginLeft: '10px', minWidth: '24px', padding: '0 6px', fontSize: '15px', lineHeight: '1.25' },
  }),
]
