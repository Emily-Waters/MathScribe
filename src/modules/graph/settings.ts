/**
 * A graph's settings, after a semicolon in its brackets: `@graph(x^2, g = sin(x);
 * x from -5 to 5, colour g red, line g dotted, intercepts off)`. Each is
 * declared once (GRAPH_SETTINGS: how it's written and what it does), from which
 * they're read and listed in the reference.
 */
import {
  ChoiceSetting, NAME, SIGNED_NUMBER, Setting, SettingsSpec, SwitchSetting, TextSetting, TitleSetting, oneOf, regex, src, type SettingAbout, type SettingsPanel,
  type SettingsState,
} from '../../lib/plugin.ts'
import {
  LEGEND_POSITION, LINE_DASH, LINE_DASHES, PLOT_COLOUR, PLOT_COLOURS, type LegendPosition, type LineDash, type PlotColour,
} from '../series/public.ts'
import { GRAPH_SETTING } from './syntax.ts'

/** An axis's range: either end may be left out (the x axis's is −10 to 10 by itself; the y axis's too, unless the curves are all outside it). */
export interface GraphRange {
  from?: number
  to?: number
}

/** A colour chosen for one function, by its name: `colour g red`. */
export interface FunctionColour {
  name: string
  colour: PlotColour
}

/** How one function's line is drawn, by its name: `line g dotted`. */
export interface FunctionDash {
  name: string
  dash: LineDash
}

export interface GraphSettings {
  x: GraphRange
  y: GraphRange
  colours: FunctionColour[]
  dashes: FunctionDash[]
  /** Mark where each curve crosses the axes. */
  intercepts: boolean
  /** Mark where two curves meet. */
  intersections: boolean
  /** Mark where a curve breaks: its asymptotes, jumps and holes. */
  discontinuities: boolean
  /** A dot at each point marked. */
  dots: boolean
  /** Each point marked's coordinates written beside it. */
  coordinates: boolean
  /** The points marked listed under the graph. */
  list: boolean
  title?: string
  xLabel?: string
  yLabel?: string
  legend?: LegendPosition
}

export const defaultGraphSettings = (): GraphSettings => ({
  x: {}, y: {}, colours: [], dashes: [],
  intercepts: true, intersections: true, discontinuities: true, dots: true, coordinates: true, list: true,
})

/** The axes, as written in settings: `x from -5 to 5`. */
const AXES = [GRAPH_SETTING.x, GRAPH_SETTING.y] as const
type AxisName = (typeof AXES)[number]

/** `x from -5 to 5`, `y from 0`, `x to 3` (1: axis, 2: from, 3: to). */
const RANGE = regex(src`^(${oneOf(AXES)})(?:\s+${GRAPH_SETTING.from}\s+(${SIGNED_NUMBER}))?(?:\s+${GRAPH_SETTING.to}\s+(${SIGNED_NUMBER}))?$`)

/** `colour g red` (1: the function; 2: the colour). */
const COLOUR = regex(src`^${GRAPH_SETTING.colour}\s+(${NAME})\s+(${oneOf(PLOT_COLOURS)})$`)

/** `line g dotted` (1: the function; 2: how it's drawn). */
const DASH = regex(src`^${GRAPH_SETTING.line}\s+(${NAME})\s+(${oneOf(LINE_DASHES)})$`)

/** An axis's range, `x from -5 to 5` (either end may be left out): the field `x` or `y`. */
class RangeSetting extends Setting<GraphSettings> {
  readonly axis: AxisName
  constructor(axis: AxisName, about: SettingAbout) {
    super(about)
    this.axis = axis
  }
  get examples() {
    return [`${this.axis} ${GRAPH_SETTING.from} -5 ${GRAPH_SETTING.to} 5`]
  }
  read(part: string, into: GraphSettings): boolean {
    const range = RANGE.exec(part)
    if (range?.[1] !== this.axis || (range[2] === undefined && range[3] === undefined)) return false
    into[this.axis] = { from: range[2] !== undefined ? Number(range[2]) : undefined, to: range[3] !== undefined ? Number(range[3]) : undefined }
    return true
  }
  write(s: GraphSettings): string[] {
    const { from, to } = s[this.axis]
    if (from === undefined && to === undefined) return []
    return [[this.axis, ...(from !== undefined ? [GRAPH_SETTING.from, from] : []), ...(to !== undefined ? [GRAPH_SETTING.to, to] : [])].join(' ')]
  }
  protected rows<C>(panel: SettingsPanel<C>, { current, set }: SettingsState<GraphSettings>): C[] {
    const update = (patch: GraphRange) => set({ ...current(), [this.axis]: { ...current()[this.axis], ...patch } })
    const range = current()[this.axis]
    return [panel.row(this.about.label,
      panel.numberBox(range.from, 'auto', false, (from) => update({ from })), GRAPH_SETTING.to,
      panel.numberBox(range.to, 'auto', false, (to) => update({ to })))]
  }
}

/** One function's colour, `colour g red`: the list `colours` (a later one for the same function wins). */
class FunctionColourSetting extends Setting<GraphSettings> {
  readonly examples = [`${GRAPH_SETTING.colour} f ${PLOT_COLOUR.red}`]
  override get values() {
    return PLOT_COLOURS.map((value) => ({ value, label: value, means: value }))
  }
  read(part: string, into: GraphSettings): boolean {
    const m = COLOUR.exec(part)
    if (!m) return false
    into.colours.push({ name: m[1], colour: m[2] as PlotColour })
    return true
  }
  write(s: GraphSettings): string[] {
    return s.colours.map((c) => [GRAPH_SETTING.colour, c.name, c.colour].join(' '))
  }
  protected rows<C>(): C[] {
    return []
  }
}

/** How one function's line is drawn, `line g dotted`: the list `dashes` (a later one for the same function wins). */
class FunctionDashSetting extends Setting<GraphSettings> {
  readonly examples = [`${GRAPH_SETTING.line} f ${LINE_DASH.dashed}`]
  override get values() {
    return LINE_DASHES.map((value) => ({ value, label: value, means: value }))
  }
  read(part: string, into: GraphSettings): boolean {
    const m = DASH.exec(part)
    if (!m) return false
    into.dashes.push({ name: m[1], dash: m[2] as LineDash })
    return true
  }
  write(s: GraphSettings): string[] {
    return s.dashes.map((c) => [GRAPH_SETTING.line, c.name, c.dash].join(' '))
  }
  protected rows<C>(): C[] {
    return []
  }
}

/** A graph's settings, each declared once: how it's written and what it does, in the order they're written back. */
export const GRAPH_SETTINGS = new SettingsSpec<GraphSettings>('graph', defaultGraphSettings, [
  new RangeSetting(GRAPH_SETTING.x, { label: 'X axis', summary: 'The x axis\'s range: −10 to 10 by itself, or the functions\' intervals if every one has both ends.' }),
  new FunctionColourSetting({ label: 'Colour', summary: 'A function\'s colour, by its name (each has its own by itself).' }),
  new FunctionDashSetting({ label: 'Line', summary: 'How a function\'s line is drawn, by its name: solid by itself, dashed or dotted.' }),
  new RangeSetting(GRAPH_SETTING.y, {
    label: 'Y axis',
    summary: 'The y axis\'s range: by itself, as tall as the x axis is wide (at one scale), the origin in the middle (−10 to 10 by itself), or moved to show the curves if none passes through that; with both ends set, as they say.',
  }),
  new SwitchSetting(GRAPH_SETTING.intercepts, 'intercepts', { label: 'Intercepts', summary: 'Where each curve crosses the axes is marked; intercepts off leaves them out.' }),
  new SwitchSetting(GRAPH_SETTING.intersections, 'intersections', { label: 'Intersections', summary: 'Where two curves meet is marked; intersections off leaves them out.' }),
  new SwitchSetting(GRAPH_SETTING.discontinuities, 'discontinuities', {
    label: 'Discontinuities',
    summary: 'Where a curve breaks is marked: an asymptote dashed in grey (vertical, horizontal or oblique), a jump\'s ends and a hole as dots, open where the curve doesn\'t reach; '
      + 'discontinuities off leaves them out.',
  }),
  new SwitchSetting(GRAPH_SETTING.dots, 'dots', { label: 'Dots', summary: 'A dot at each point marked; dots off leaves the dots out (their coordinates stay).' }),
  new SwitchSetting(GRAPH_SETTING.coordinates, 'coordinates', {
    label: 'Coordinates', summary: 'Each point marked has its coordinates beside it; coordinates off leaves them out (the dots stay).',
  }),
  new SwitchSetting(GRAPH_SETTING.list, 'list', { label: 'List', summary: 'The points marked are listed under the graph; list off leaves the list out.' }),
  new ChoiceSetting(GRAPH_SETTING.legend, 'legend', [
    { value: LEGEND_POSITION.topLeft, label: 'Top left', means: 'in the top left corner' },
    { value: LEGEND_POSITION.topRight, label: 'Top right', means: 'in the top right corner' },
    { value: LEGEND_POSITION.bottomLeft, label: 'Bottom left', means: 'in the bottom left corner' },
    { value: LEGEND_POSITION.bottomRight, label: 'Bottom right', means: 'in the bottom right corner' },
    { value: LEGEND_POSITION.outside, label: 'Beside the graph', means: 'beside the graph' },
    { value: LEGEND_POSITION.off, label: 'None', means: 'none' },
  ], LEGEND_POSITION.topRight, {
    label: 'Legend',
    summary: 'Where its legend goes, listing each function; without it, top left when there are several.',
  }),
  new TextSetting(GRAPH_SETTING.xlabel, 'xLabel', 'Time', { label: 'X label', summary: 'The x axis\'s name, in place of x.' }),
  new TextSetting(GRAPH_SETTING.ylabel, 'yLabel', 'Height', { label: 'Y label', summary: 'The y axis\'s name, in place of y.' }),
  new TitleSetting({ label: 'Title', summary: 'A title over the graph, quoted so it can hold commas: title "Run 1".' }),
])

/** A graph's settings from their text, or what's wrong with them (as declared: GRAPH_SETTINGS). */
export const parseGraphSettings = (text: string | undefined) => GRAPH_SETTINGS.parse(text)
