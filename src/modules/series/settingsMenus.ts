/**
 * The calls whose settings have a ⚙ menu in the editor beside a plot's
 * (tableMenu.ts): series' own `@plot`, and a call of a module that requires
 * series and draws a plot (graph's `@graph`), which adds its own here through
 * series' public face. Plain data, so the worker, which loads the modules but
 * no page, loads nothing of the editor with it.
 */
import type { SettingsPanel } from '../../lib/plugin.ts'
import { PLOT_SETTINGS } from './plotSettings.ts'
import { SERIES_CALL } from './syntax.ts'

/** A call's settings menu: the call (`plot`, without its `@`), its settings' controls, and its ⚙'s tooltip and name. */
export interface SettingsMenu {
  readonly call: string
  /** Its settings (a SettingsSpec): their controls, read from their text, `save` writing it back. */
  readonly settings: { controls<C>(panel: SettingsPanel<C>, text: string | undefined, save: (text: string) => void): C[] }
  readonly title: string
  readonly label: string
}

/** Each call's menu, by the call. */
const MENUS = new Map<string, SettingsMenu>()

/** Give a call a ⚙ menu of its settings (once, as its module loads). */
export function addSettingsMenu(menu: SettingsMenu): void {
  MENUS.set(menu.call, menu)
}

/** A call's settings menu, if it has one. */
export const settingsMenuOf = (call: string): SettingsMenu | undefined => MENUS.get(call)

addSettingsMenu({ call: SERIES_CALL.plot, settings: PLOT_SETTINGS, title: 'Plot settings: rows, style, fit, axes, title', label: 'Plot settings' })
