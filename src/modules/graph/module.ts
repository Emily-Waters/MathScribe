/**
 * Graphs as an engine module: `@graph(x^2, g = sin(x); x from -5 to 5)` draws
 * functions of x, with where each crosses the axes, where it breaks and where
 * two meet marked (graph.ts). It's drawn as the series module's plot, so it
 * requires that module, and is drawn by it in every output.
 */
import { EngineModule, LineFormMember, topicParts, type ModulePart } from '../../lib/plugin.ts'
import { SeriesModule, addSettingsMenu } from '../series/public.ts'
import { GraphForm } from './graph.ts'
import { GRAPH_TOPICS } from './language.ts'
import { GRAPH_FUNCTION } from './syntax.ts'
import { GRAPH_SETTINGS } from './settings.ts'

/** The graph module's id (EngineModule.id). */
export const GRAPH_ID = 'graph'

/** Its topics of the language tree (language.ts). */
const PARTS: readonly ModulePart[] = topicParts(GRAPH_TOPICS)

/** A graph's ⚙ in the editor, beside its closing bracket, as a plot's: a panel of its settings (series' settingsMenus.ts). */
addSettingsMenu({ call: GRAPH_FUNCTION, settings: GRAPH_SETTINGS, title: 'Graph settings: axes, marks, legend, title', label: 'Graph settings' })

export class GraphModule extends EngineModule {
  readonly id = GRAPH_ID
  override readonly requires = [SeriesModule]

  /** Its parts (above). */
  override parts(): readonly ModulePart[] {
    return [
      ...PARTS, new GraphForm(),
      new LineFormMember(GRAPH_FUNCTION, 'f, interval?, …; settings',
        'Draw functions of x as a graph, marking where they cross the axes, break and meet',
        '@graph(x^2, g = sin(x), sqrt(x), 0 <= x <= 4; x from -5 to 5, colour g red)'),
    ]
  }
}
