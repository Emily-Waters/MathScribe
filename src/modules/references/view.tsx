/**
 * A list of references in the Rendered tab, as it is in the exports (block.ts):
 * after the rest of the sheet, below a line for the page it starts, its heading
 * as a section's, and each reference with a hanging indent.
 */
import {
  type CustomBlock,
} from '../../lib/plugin.ts'
import { BlockMessages, Title, useLineLink } from '../../lib/pluginPage.ts'
import type { ReferencesData } from './block.ts'
import './view.css'

export function ReferencesView({ block }: { block: CustomBlock }) {
  const link = useLineLink()
  const { heading, entries } = block.data as ReferencesData
  return (
    <div className={`ms-references${block.error ? ' calc--error' : ''}`} {...link(block.line)}>
      {/* (Its own page in the exports: a line across, here.) */}
      <hr className="ms-references__page" title="A new page, in the exports" />
      <h3 className="doc__heading doc__heading--section block__heading">{heading}</h3>
      {entries.map((e, i) => <p key={i} className="ms-references__entry"><Title text={e} /></p>)}
      <BlockMessages line={block.line} error={block.error} warning={block.warning} />
    </div>
  )
}
