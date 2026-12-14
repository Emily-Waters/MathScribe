/** A plot in the Rendered tab (plotFigure.ts), drawn in the app's colours: it follows the theme. */
import { useMemo } from 'react'
import { THEME_PALETTE, plotFrame, plotSvg, type PlotData } from './plotGraph.ts'
import './plotView.css'

/** As wide as the output allows, up to its drawn size (a graph's, square, narrower than a plot's). */
export function PlotView({ data }: { data: unknown }) {
  const svg = useMemo(() => plotSvg(data as PlotData, THEME_PALETTE), [data])
  const { width } = plotFrame(data as PlotData)
  return <div className="plot" style={{ maxWidth: width }} dangerouslySetInnerHTML={{ __html: svg }} />
}
