/**
 * What references show on the page (a ModulePage, which only the page loads):
 * the list as it's drawn in the Rendered tab (view.tsx), and in the editor, a ⚙
 * after the list's `{`, which opens its panel (menu.ts).
 */
import { ModulePage } from '../../lib/pluginPage.ts'
import { REFERENCES_TYPE } from './block.ts'
import { ReferencesView } from './view.tsx'
import { referencesMenu } from './menu.ts'

export default new ModulePage({
  blockViews: { [REFERENCES_TYPE]: ReferencesView },
  editorExtensions: [referencesMenu],
})
