/**
 * What the modules show on the page: each module's page (ModulePage), declared
 * in its folder's `page.ts` and registered by src/modules/pages.ts, which only
 * the page loads (main.tsx) and the tests' setup. What works sheets out (the
 * engine, in a Web Worker: src/sheetWorker.ts) has no page, so a module's
 * page is kept apart from it: the module's class (its `index.ts`) never
 * reaches its views (boundaries.test.ts checks).
 */
import type { ReactNode } from 'react'
import type { Extension } from '@codemirror/state'
import type { CustomBlock } from '../lib/sheet/blocks.ts'

/** A module's own kind of block, drawn in the Rendered tab. */
export type BlockView = (props: { block: CustomBlock }) => ReactNode

/** A module's own kind of figure (a plot), drawn in the Rendered tab above its line's equations. */
export type FigureView = (props: { data: unknown }) => ReactNode

/** A module's page, as declared (see ModulePage). */
export interface ModulePageDeclared {
  /** How each of its kinds of block is drawn, by its type (a BlockKind's). */
  readonly blockViews?: Readonly<Record<string, BlockView>>
  /** How each of its kinds of figure is drawn, by its type (a FigureKind's). */
  readonly figureViews?: Readonly<Record<string, FigureView>>
  /**
   * What it adds to the editor, for its own syntax: CodeMirror extensions
   * (series' ⚙ menu after a table or plot, which edits its settings).
   */
  readonly editorExtensions?: readonly Extension[]
}

/**
 * What a module shows on the page, apart from what it works out: its kinds of
 * block and figure as they're drawn in the Rendered tab, and what it adds to
 * the editor. A module's folder's `page.ts` exports one as its default.
 */
export class ModulePage {
  readonly blockViews: ReadonlyMap<string, BlockView>
  readonly figureViews: ReadonlyMap<string, FigureView>
  readonly editorExtensions: readonly Extension[]

  constructor(declared: ModulePageDeclared) {
    this.blockViews = new Map(Object.entries(declared.blockViews ?? {}))
    this.figureViews = new Map(Object.entries(declared.figureViews ?? {}))
    this.editorExtensions = declared.editorExtensions ?? []
  }
}

/** The installed modules' pages. */
let pages: readonly ModulePage[] = []

/** Installed modules' pages, as they're found (src/modules/pages.ts; a test's module's, as it's installed). */
export function registerModulePages(found: readonly ModulePage[]): void {
  pages = [...pages, ...found]
}

/** How a module's kind of block is drawn, by its type (undefined if no module's page draws it). */
export const blockView = (type: string): BlockView | undefined =>
  pages.find((p) => p.blockViews.has(type))?.blockViews.get(type)

/** How a module's kind of figure is drawn, by its type (undefined if no module's page draws it). */
export const figureView = (type: string): FigureView | undefined =>
  pages.find((p) => p.figureViews.has(type))?.figureViews.get(type)

/** What the modules add to the editor. */
export const pageEditorExtensions = (): Extension[] => pages.flatMap((p) => [...p.editorExtensions])
