/**
 * A plot as the series module's kind of figure (FigureKind): drawn above
 * its `@plot(…)` line's equations, a fit's, in the Rendered tab (plotView.tsx,
 * in the app's colours, by the module's page: page.ts), as a pgfplots graph in LaTeX (plotLatex.ts), and as a
 * picture in Word (in print colours).
 */
import { FigureKind } from '../../lib/plugin.ts'
import { PRINT_PALETTE, plotFrame, plotSvg, type PlotData } from './plotGraph.ts'
import { PLOT_PREAMBLE, plotToLatex } from './plotLatex.ts'
import { SERIES_FIGURE } from './tableData.ts'

/** A plot, in each output. */
export const PLOT_FIGURE = new FigureKind({
  type: SERIES_FIGURE.plot,
  latex: (data) => plotToLatex(data as PlotData),
  preamble: PLOT_PREAMBLE,
  picture: (data) => {
    const { width, height } = plotFrame(data as PlotData)
    return { svg: plotSvg(data as PlotData, PRINT_PALETTE), width, height, background: PRINT_PALETTE.background }
  },
})
