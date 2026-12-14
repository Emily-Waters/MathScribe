/**
 * The series module's public face: what the rest of MathScribe uses of it (the
 * editor's ⚙ menus for a table's and a plot's settings, the plot drawn in the
 * outputs), and what a module that requires it builds on (graph draws its
 * curves as a plot). Everything else in the module is its own. It re-exports
 * the module's leaves (its syntax and settings), so importing them doesn't
 * load the engine; the class, for a module's `requires`, is the exception.
 */
export {
  TABLE_LINES, TABLE_SETTINGS, formatTableSettings, parseTableSettings, readCall, splitCallArgs, withSettingsText,
  type SeriesCall, type TableLines, type TableSettings,
} from './tableSettings.ts'
export {
  LEGEND_POSITION, LEGEND_POSITIONS, LINE_DASH, LINE_DASHES, PLOT_COLOUR, PLOT_COLOURS, PLOT_FITS, PLOT_PART, PLOT_PARTS, PLOT_SETTINGS, PLOT_STYLE, PLOT_STYLES,
  defaultPlotSettings, formatPlotSettings, parsePlotSettings, partColour, showsLegend,
  type AxisSettings, type LegendPosition, type LineDash, type PlotColour, type PlotFit, type PlotPart, type PlotSettings, type PlotStyle,
} from './plotSettings.ts'
export { CALLS_WITH_SETTINGS, SERIES_CALL, type CallWithSettings } from './syntax.ts'
// (A ⚙ menu of a call's settings, for a module whose call draws a plot: graph's `@graph`.)
export { addSettingsMenu, type SettingsMenu } from './settingsMenus.ts'
export { SERIES_BLOCK, SERIES_FIGURE, tableTex, type TableData } from './tableData.ts'
// (A plot's data, for a module that makes one and tests that look inside one: types alone, so they load nothing.)
export type { PlotAsymptote, PlotData, PlotMark, PlotPoint, PlotSeries } from './plotGraph.ts'
// (The module's class, for a module that requires it: GraphModule.requires.)
export { SeriesModule } from './module.ts'
