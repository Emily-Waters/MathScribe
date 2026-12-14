/**
 * The module API's page side: what a module may use for what it shows on the
 * page, apart from what it works out (plugin.ts). A module's page is a
 * `ModulePage`, the default export of its folder's `page.ts`: its kinds of
 * block and figure as they're drawn in the Rendered tab, and what it adds to
 * the editor. Only the page loads it: sheets are worked out in a Web Worker,
 * which has no page, so nothing a module's class (`index.ts`) loads may come
 * from here (boundaries.test.ts checks).
 *
 * What's here, by what it's for:
 *   its page               ModulePage
 *   its own kinds of block a view (the Rendered tab, with Tex, Title, BlockMessages, useLineLink),
 *                          and a panel of its own in the Output pane's place
 *   the editor             CodeMirror extensions (`Extension`), popovers, whether hints are shown
 */
export { ModulePage, registerModulePages, type BlockView, type FigureView, type ModulePageDeclared } from '../components/modulePages.ts'
export { BlockMessages, Segments as SegmentsView, Tex, Title } from '../components/blocks/shared.tsx'
export { useCaptionNumber, useLineLink } from '../components/blocks/context.ts'
// (A panel of a module's own in the Output pane's place, to edit what the sheet says another way: series' grid for a table.)
export { outputPanel, showOutputPanel, type OutputPanel, type OutputPanelProps } from '../components/outputPanel.ts'

// The editor.
export type { Extension } from '@codemirror/state'
export { closeOnPressOutside, fixedPanelPosition, placeFixedPanel, type PanelAnchor, type PanelAlignment } from '../editor/popover.ts'
// (inlineHintsShown: whether the editor shows its faint hints, a line's result after it and the like: a module's hints follow it.)
export { inlineHintsShown } from '../editor/inlineResults.ts'
