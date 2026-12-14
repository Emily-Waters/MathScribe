/**
 * The views of blocks over several lines that aren't layouts, in the Rendered
 * tab: equations under a title (`@constants { }`, species' names), imported
 * data, and a `@scope { }` block, each its title and then its lines, indented
 * with a guide down them (the app's side of lib/output/constructs/blocks.ts).
 */
import { useContext, type MouseEvent, type ReactNode } from 'react'
import {
  HEADING_LEVEL, hasError, type CardBlock, type CustomBlock, type GroupBlock, type ImportBlock, type SectionTitle,
} from '../../lib/sheet/blocks.ts'
import { DIAGNOSTIC_KIND } from '../../lib/sheet/sheetIndex.ts'
import { DISPLAY } from '../../lib/syntax.ts'
import { shownOutside, symbolTex, unitTex } from '../../lib/engine/index.ts'
import { blockView } from '../modulePages.ts'
import { BlockMessages, LineMessage, Segments, Tex } from './shared.tsx'
import { titleSegments, type Segments as SegmentList } from '../../lib/sheet/segments.ts'
import { ImportFile, useLineLink } from './context.ts'
import { RenderedBlock } from './index.tsx'

/**
 * A block's title, at the top of it: as a heading (`@scope(## Energy)`), set
 * as a heading line of its level is, numbered; otherwise plain and bold. Its
 * note beside it. Nothing if it has neither.
 */
export function BlockTitle({ line, title, note, section }: { line: number; title?: SegmentList; note?: SegmentList; section?: SectionTitle }) {
  const link = useLineLink()
  if (!title && !note) return null
  const number = section?.number && <span className="doc__heading-number">{section.number}</span>
  // (The number and title together, at the left; the note at the right.)
  const text = <span>{number}{title && <Segments of={title} />}</span>
  const aside = note && <span className="calc__note"><Segments of={note} /></span>
  if (section?.level === HEADING_LEVEL.section) return <h3 className="doc__heading doc__heading--section block__heading" {...link(line)}>{text}{aside}</h3>
  if (section?.level === HEADING_LEVEL.subsection) return <h4 className="doc__heading doc__heading--subsection block__heading" {...link(line)}>{text}{aside}</h4>
  return <p className="block__title" {...link(line)}>{text}{aside}</p>
}

/**
 * A block that holds lines of its own: its title, then its lines indented a
 * little, with a guide down their left, as an editor's indent guides (a block
 * inside it has one of its own, a step further in). In red if it has an error.
 */
function GuidedBlock({ failed, title, children, after, untitledLine }: {
  failed: boolean; title: ReactNode; children: ReactNode; after?: ReactNode; untitledLine?: number
}) {
  const link = useLineLink()
  return (
    // (Without a title, the block itself goes to the line that opens it.)
    <section className={`block${failed ? ' block--error' : ''}`} {...(untitledLine === undefined ? {} : link(untitledLine))}>
      {title}
      <div className="block__body">{children}</div>
      {after}
    </section>
  )
}

/** Equations under their title: `@constants { … }`, species' names (one on its own line, without a title). */
export function CardView({ block }: { block: CardBlock }) {
  const link = useLineLink()
  const failed = hasError(block)
  if (block.hidden && !failed) return null
  const entries = block.entries.map((e) => (
    <div className={`calc${e.error ? ' calc--error' : ''}`} key={e.line} {...link(e.line)}>
      <div className="calc__row">
        {e.tex ? <Tex latex={e.tex} display /> : <code className="calc__source">{e.source}</code>}
        {e.note && <span className="calc__note"><Segments of={e.note} /></span>}
      </div>
      <BlockMessages line={e.line} error={e.error} warning={e.warning} />
      {e.info && <p className="calc__msg calc__msg--info">{e.info}</p>}
    </div>
  ))
  if (block.single) return <>{entries}</>
  return (
    <GuidedBlock failed={failed} title={<BlockTitle line={block.line} title={titleSegments(block.title)} note={block.note} />}
      after={<BlockMessages line={block.line} error={block.error} />}>
      {entries}
    </GuidedBlock>
  )
}

/**
 * Imported data: in place of its rows, a summary: the file, and for each column
 * the variables it made and the range of its values. A button removes it.
 */
export function ImportView({ block }: { block: ImportBlock }) {
  const link = useLineLink()
  const removeImport = useContext(ImportFile)
  if (block.hidden && !block.error) return null
  const remove = (e: MouseEvent) => {
    e.stopPropagation()
    removeImport?.(block.line)
  }
  const loaded = block.columns.length > 0
  const title = (
    <p className="block__title" {...link(block.line)}>
      <span>
        <span className="import__kind">Data</span>
        {block.file ?? 'no file chosen yet: choose one in the import line'}
        {block.name && <span className="import__rows"> as <strong>{block.name}</strong></span>}
        {loaded && <span className="import__rows"> · {block.rows} row{block.rows === 1 ? '' : 's'}</span>}
      </span>
      {block.note && <span className="calc__note"><Segments of={block.note} /></span>}
      {removeImport && (
        <span className="import__actions">
          <button className="import__choose" onClick={remove} title="Remove this import and its data from the sheet">Remove</button>
        </span>
      )}
    </p>
  )
  return (
    <GuidedBlock failed={!!block.error} title={title}
      after={block.error && <LineMessage kind={DIAGNOSTIC_KIND.error} line={block.line} text={block.error} />}>
      {loaded && (
        <table className="import__columns" {...link(block.line)}>
          <tbody>
            {block.columns.map((c) => (
              <tr key={c.name}>
                <td>
                  <Tex latex={symbolTex(c.name)} />{c.unit && <> <Tex latex={`\\left[${unitTex(c.unit, shownOutside())}\\right]`} /></>}
                  {c.uncertainty && <span className="import__unc" title={`Each value's uncertainty is in column ${c.uncertainty}`}> ± {c.uncertainty}</span>}
                </td>
                <td>{c.count
                  ? <Tex latex={c.count === 1 ? symbolTex(`${c.name}_${c.first}`) : `${symbolTex(`${c.name}_${c.first}`)} \\ldots ${symbolTex(`${c.name}_${c.last}`)}`} />
                  : 'no values'}</td>
                <td>{c.min !== undefined && <Tex latex={c.min === c.max ? c.min : `${c.min} \\text{ to } ${c.max}`} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </GuidedBlock>
  )
}

/**
 * `@scope(Title) { … }`: its title (a heading, numbered, if written as one),
 * then its lines, guided (GuidedBlock); its variables are its own. A
 * function's block and a call's working are drawn so too.
 */
export function GroupView({ block }: { block: GroupBlock }) {
  if (block.display === DISPLAY.hidden && !hasError(block)) return null
  const titled = !!block.title || !!block.note
  return (
    <GuidedBlock failed={!!block.error} untitledLine={titled ? undefined : block.line}
      title={<BlockTitle line={block.line} title={block.title} note={block.note} section={block.section} />}
      after={block.error && <p className="calc__msg calc__msg--error">{block.error}</p>}>
      {block.children.map((b) => <RenderedBlock key={`${b.line}-${b.kind}`} block={b} />)}
    </GuidedBlock>
  )
}

/** A block of a module's own kind: drawn by the view its module's page gives for its `type` (ModulePage). */
export function CustomView({ block }: { block: CustomBlock }) {
  const View = blockView(block.type)
  if (block.hidden && !block.error) return null
  if (!View) return <BlockMessages line={block.line} error={`No module installed has the kind of block ${block.type}.`} />
  return <View block={block} />
}
