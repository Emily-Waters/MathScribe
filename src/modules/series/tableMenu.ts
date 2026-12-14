/**
 * The ⚙ of a table or plot in the editor: after `@table(…)` or `@plot(…)`, and
 * after a typed table's `@table {`. The series module adds it to the editor
 * (SeriesModule.editorExtensions).
 *
 * - A table's opens its grid editor in the Output pane's place (tableEditor.tsx):
 *   a typed table's cells, rows and columns, or a table of series' columns, and
 *   either's settings. A second click closes it.
 * - A plot's (or another call's with a settings menu, settingsMenus.ts: a graph's) opens a small panel of its settings beside it. Changing one
 *   rewrites the settings after the semicolon in its brackets (plotSettings.ts),
 *   so the sheet's text is always what's shown. Its controls are the settings'
 *   own, as declared (PLOT_SETTINGS: each kind of setting says what its control
 *   is: settingsPanel.ts), so a setting added there is in its menu too.
 */
import { type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType } from '@codemirror/view'
import { SERIES_CALL, splitCallArgs, withSettingsText } from './public.ts'
import { settingsMenuOf } from './settingsMenus.ts'
import {
  ROUND_BRACKETS,
} from '../../lib/plugin.ts'
import { closeOnPressOutside, outputPanel, placeFixedPanel, showOutputPanel } from '../../lib/pluginPage.ts'
import { DOM_PANEL } from './settingsPanel.ts'
import { settingsCalls, sheetTables } from './tableText.ts'
import { tableEditorPanel, tablePanelKey } from './tableEditor.tsx'

/** ⚙, drawn as text rather than an emoji. */
const COG = String.fromCodePoint(0x2699, 0xfe0e)

/** A table's ⚙'s tooltip and name (a call with a settings menu has its own: settingsMenus.ts). */
const TABLE_COG = { title: 'Edit the table: its cells, columns and settings, in the Output pane', label: 'Edit the table' } as const

// ---------------------------------------------------------------------------
// A call's settings panel
// ---------------------------------------------------------------------------

/** The open panel, if any (one at a time), and how to close it. */
let openPanel: { element: HTMLElement; close: () => void } | null = null

/** Open the settings panel for the call (a plot, a graph) whose ⚙ is at `place` (just after its closing bracket), under `button`. */
function openCallSettings(view: EditorView, button: HTMLElement, place: number): void {
  openPanel?.close()
  const call = settingsCalls(view.state.doc.toString()).find((c) => c.to + ROUND_BRACKETS.close.length === place)
  const menu = call && settingsMenuOf(call.kind)
  if (!call || !menu) return
  const settingsText = splitCallArgs(view.state.doc.sliceString(call.from, call.to)).settings

  /** Write settings text between the call's brackets (the call is the one starting where it did). */
  const save = (text: string) => {
    const now = settingsCalls(view.state.doc.toString()).find((c) => c.from === call.from)
    if (!now) return
    const inside = view.state.doc.sliceString(now.from, now.to)
    const next = withSettingsText(inside, { from: 0, to: inside.length }, text)
    if (next !== inside) view.dispatch({ changes: { from: now.from, to: now.to, insert: next }, userEvent: 'input.settings' })
  }

  const panel = document.createElement('div')
  panel.className = 'options__panel cm-ms-table-menu'
  panel.setAttribute('role', 'group')
  panel.setAttribute('aria-label', menu.label)
  panel.append(...menu.settings.controls(DOM_PANEL, settingsText, save))

  // Beside the button, kept fully on screen.
  const at = button.getBoundingClientRect()
  document.body.append(panel)
  const keepPlaced = placeFixedPanel(panel, at)

  // (A press outside only closes it: it doesn't go through to the editor or what's under it.)
  const stopOutside = closeOnPressOutside((t) => panel.contains(t) || button.contains(t), () => close())
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      close()
      view.focus()
    }
  }
  const close = () => {
    keepPlaced()
    panel.remove()
    stopOutside()
    document.removeEventListener('keydown', onKey, true)
    if (openPanel?.element === panel) openPanel = null
  }
  document.addEventListener('keydown', onKey, true)
  openPanel = { element: panel, close }
}

// ---------------------------------------------------------------------------
// A table's grid editor
// ---------------------------------------------------------------------------

/** Open the grid editor of the table whose ⚙ is at `place`, or close it if it's open already. */
function toggleTableEditor(view: EditorView, place: number): void {
  const index = sheetTables(view.state.doc.toString()).findIndex((t) => t.button === place)
  if (index < 0) return
  showOutputPanel(outputPanel()?.key === tablePanelKey(index) ? null : tableEditorPanel(index))
}

// ---------------------------------------------------------------------------
// The buttons
// ---------------------------------------------------------------------------

/** The ⚙ after a table's or a call's (a plot's, a graph's) closing bracket, or a typed table's `{`: `kind`, the table's or the call's. */
class CogButton extends WidgetType {
  readonly kind: string
  constructor(kind: string) {
    super()
    this.kind = kind
  }
  eq(other: CogButton) {
    return other.kind === this.kind
  }
  toDOM(view: EditorView) {
    const text = settingsMenuOf(this.kind) ?? TABLE_COG
    const button = document.createElement('button')
    button.className = 'cm-ms-import-button cm-ms-table-settings'
    button.textContent = COG
    button.title = text.title
    button.setAttribute('aria-label', text.label)
    button.addEventListener('mousedown', (e) => e.preventDefault())
    button.addEventListener('click', (e) => {
      e.preventDefault()
      const place = view.posAtDOM(button)
      if (this.kind === SERIES_CALL.table) return toggleTableEditor(view, place)
      // A second click on the button closes its panel.
      if (openPanel) {
        openPanel.close()
        return
      }
      openCallSettings(view, button, place)
    })
    return button
  }
  ignoreEvent() {
    return true
  }
}

/** Each kind's ⚙, made once. */
const buttons = new Map<string, Decoration>()
const button = (kind: string) => buttons.get(kind) ?? buttons.set(kind, Decoration.widget({ widget: new CogButton(kind), side: 1 })).get(kind)!

/** A ⚙ after each table (typed, or of series) and each call with a settings menu: after its closing bracket (on its last line, for one over several), or its `{`. */
function cogButtons(state: EditorState) {
  const text = state.doc.toString()
  const calls = settingsCalls(text).filter((c) => settingsMenuOf(c.kind)).map((c) => button(c.kind).range(c.to + ROUND_BRACKETS.close.length))
  const tables = sheetTables(text).map((t) => button(SERIES_CALL.table).range(t.button))
  return Decoration.set([...calls, ...tables], true)
}

/** Tables' and calls' (plots', graphs') ⚙ buttons, and calls' panels. */
export const tableMenu: Extension = [
  EditorView.decorations.compute(['doc'], cogButtons),
  EditorView.baseTheme({
    '.cm-ms-table-settings': { marginLeft: '10px', minWidth: '24px', padding: '0 6px', fontSize: '15px', lineHeight: '1.25' },
  }),
]
