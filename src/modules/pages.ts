/**
 * What the modules show on the page: every installed module's folder's
 * `page.ts`, whose default export is its ModulePage (its views, what it adds
 * to the editor), found and registered as this file is loaded. Only the page
 * loads it (main.tsx, after the modules), as the tests' setup does: the worker
 * sheets are worked out in has no page (src/sheetWorker.ts).
 */
import { registerModulePages, type ModulePage } from '../lib/pluginPage.ts'
import { MODULE_CLASSES, folderOf } from './index.ts'

/** Every module folder's page, by its path: `./series/page.ts`. */
const PAGES = import.meta.glob<{ default: ModulePage }>('./*/page.ts', { eager: true })

registerModulePages(Object.entries(PAGES).filter(([path]) => MODULE_CLASSES.has(folderOf(path))).map(([, page]) => page.default))
