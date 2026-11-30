/**
 * The views of single lines of a sheet in the Rendered tab: headings, prose,
 * raw LaTeX, gaps, and calculations (the app's side of lib/output/constructs/lines.ts).
 */
import { BLOCK_KIND, type Block, type CalcBlock, type HeadingBlock, type LatexBlock, type RuleBlock, type TextBlock } from '../../lib/sheet/blocks.ts'
import { alignedRows } from '../../lib/output/latexKit.ts'
import { splitInlineMath } from '../../lib/syntax.ts'
import { moduleFigureKind, type ResultBlock } from '../../lib/engine/index.ts'
import { BlockMessages, Tex, Title } from './shared.tsx'
import { useLineLink } from './context.ts'

/** `# Title`: a section, subsection or bold heading, numbered as in the exports. */
export function HeadingView({ block }: { block: HeadingBlock }) {
  const link = useLineLink()
  const number = block.number && <span className="doc__heading-number">{block.number}</span>
  const text = <Title text={block.text} />
  // (A value in it that couldn't be worked out is explained under it.)
  const error = <BlockMessages line={block.line} error={block.error} />
  if (block.level === 1) return <><h3 className="doc__heading doc__heading--section" {...link(block.line)}>{number}{text}</h3>{error}</>
  if (block.level === 2) return <><h4 className="doc__heading doc__heading--subsection" {...link(block.line)}>{number}{text}</h4>{error}</>
  return <><p className="doc__heading doc__heading--bold" {...link(block.line)}>{text}</p>{error}</>
}

/** Prose, with `$…$` maths: a paragraph, or in a @text block a heading of its own or a quote. */
export function TextView({ block }: { block: TextBlock }) {
  const link = useLineLink()
  const text = block.heading
    ? <p className={`doc__text-heading doc__text-heading--${block.heading}`} {...link(block.line)}><Title text={block.text} bold /></p>
    : <p className="doc__text" {...link(block.line)}><Title text={block.text} /></p>
  return (
    <>
      {block.quote ? <blockquote className="doc__quote">{text}</blockquote> : text}
      <BlockMessages line={block.line} error={block.error} />
    </>
  )
}

/** `---` in a @text block: a rule across the page. */
export function RuleView({ block }: { block: RuleBlock }) {
  const link = useLineLink()
  return <hr className="doc__rule" {...link(block.line)} />
}

/** `@latex { … }`, or a reaction: displayed LaTeX. */
export function LatexView({ block }: { block: LatexBlock }) {
  const link = useLineLink()
  return (
    <div className="calc" {...link(block.line)}>
      {block.latex && <Tex latex={block.latex} display />}
      <BlockMessages line={block.line} error={block.error} />
    </div>
  )
}

/** A gap of one line. */
export function SpacerView() {
  return <div className="doc__spacer" aria-hidden="true" />
}

/** A figure a module makes of a line (a plot), drawn by its kind's view. */
function FigureView({ figure }: { figure: ResultBlock }) {
  const kind = moduleFigureKind(figure.type)
  if (!kind) return <p className="calc__msg calc__msg--error">{`No module installed has the kind of figure ${figure.type}.`}</p>
  const View = kind.view
  return <View data={figure.data} />
}

/** Whether a line is set as rows of `@layout.align`'s grid: an equation shown on its own (no working above it, figure or error). */
export const isAlignedLine = (b: Block): b is CalcBlock =>
  b.kind === BLOCK_KIND.calc && !b.hidden && !b.error && !b.trace?.length && !b.figure && !!b.tex

/**
 * A line in `@layout.align`: its rows in the block's grid, lined up at their
 * relation (what's left of it on the right of its column, from it on, on the
 * left of the next), then anything to say about it across both.
 */
export function AlignedCalcView({ block }: { block: CalcBlock }) {
  const link = useLineLink()
  const rows = alignedRows(block.tex)
  return (
    <div className="calc calc--aligned" {...link(block.line)}>
      {rows.map((r, i) => (
        <div className="calc__aligned-row" key={i}>
          <span className="calc__aligned-left">{r.left && <Tex latex={r.left} display />}</span>
          <span className="calc__aligned-right">
            {/* (An empty group before the relation, so it's spaced as one between two things.) */}
            {r.right && <Tex latex={`{}${r.right}`} display />}
            {i === rows.length - 1 && block.note && <span className="calc__note"><Title text={block.note} /></span>}
          </span>
        </div>
      ))}
      <BlockMessages line={block.line} warning={block.warning} />
      <InfoMessage info={block.info} />
    </div>
  )
}

/** What's said about a line that isn't wrong (`info`), its `$…$` as maths. */
function InfoMessage({ info }: { info?: string }) {
  if (!info) return null
  return (
    <p className="calc__msg calc__msg--info">
      {splitInlineMath(info).map((seg, i) => (seg.math ? <Tex key={i} latex={seg.value} /> : <span key={i}>{seg.value}</span>))}
    </p>
  )
}

/** A calculation: the working inside function calls, a figure (a plot), its equation, and anything to say about it. */
export function CalcView({ block }: { block: CalcBlock }) {
  const link = useLineLink()
  // Hidden lines stay hidden unless something went wrong.
  if (block.hidden && !block.error) return null
  return (
    <div className={`calc${block.error ? ' calc--error' : ''}`} {...link(block.line)}>
      {block.trace && (
        <div className="calc__trace" title="Working inside the function">
          {block.trace.map((t, i) => (
            <div className="calc__row" key={i}>
              <Tex latex={t.tex} display />
              {t.note && <span className="calc__note"><Title text={t.note} /></span>}
            </div>
          ))}
        </div>
      )}
      {block.figure && <FigureView figure={block.figure} />}
      {(block.tex || !block.figure) && (
        // (A figure's equations, a plot's fits', are centred under it, as the figure is.)
        <div className={`calc__row${block.figure ? ' calc__row--centred' : ''}`}>
          {block.tex
            ? <Tex latex={block.tex} display />
            : <code className="calc__source">{block.source}</code>}
          {block.note && <span className="calc__note"><Title text={block.note} /></span>}
        </div>
      )}
      <BlockMessages line={block.line} error={block.error} warning={block.warning} />
      <InfoMessage info={block.info} />
    </div>
  )
}
