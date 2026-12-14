/**
 * What series show on the page (a ModulePage, which only the page loads): a
 * table and a plot as they're drawn in the Rendered tab (tableView.tsx,
 * plotView.tsx), and in the editor, a ⚙ after a table or plot whose panel
 * edits its settings (tableMenu.ts) and a series' members' names before its
 * values (memberLabels.ts).
 */
import { ModulePage } from '../../lib/pluginPage.ts'
import { SERIES_BLOCK, SERIES_FIGURE } from './tableData.ts'
import { TableView } from './tableView.tsx'
import { PlotView } from './plotView.tsx'
import { tableMenu } from './tableMenu.ts'
import { memberLabelsExtension } from './memberLabels.ts'

export default new ModulePage({
  blockViews: { [SERIES_BLOCK.table]: TableView },
  figureViews: { [SERIES_FIGURE.plot]: PlotView },
  editorExtensions: [tableMenu, memberLabelsExtension],
})
