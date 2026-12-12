/**
 * The view of layout blocks in the Rendered tab: a list (with sub-lists),
 * columns, or the lines arranged as the layout says (the app's side of
 * lib/output/constructs/layout.ts).
 */
import type { ReactNode } from 'react'
import { flowing, hasError, listItems, type LayoutBlock } from '../../lib/sheet/blocks.ts'
import { AlignedCalcView, isAlignedLine } from './lines.tsx'
import { LAYOUT_STYLE, DISPLAY } from '../../lib/syntax.ts'
import { columnParts } from '../../lib/output/constructs/columns.ts'
import { BlockMessages } from './shared.tsx'
import { RenderedBlock } from './index.tsx'
import { BlockTitle } from './blocks.tsx'

/** `@list`, `@center`, …: a list (with sub-lists), or its lines arranged as its layout says. */
export function LayoutView({ block }: { block: LayoutBlock }) {
  if (block.display === DISPLAY.hidden && !hasError(block)) return null
  // (A text block's title, a heading if written as one; a title page's, its first line; another's note.)
  const title = <BlockTitle line={block.line} title={block.title} note={block.note} section={block.section} />
  const messages = <BlockMessages line={block.line} error={block.error} warning={block.warning} />
  // In columns: each column laid out as the block is, side by side, wrapping to a new row after a row's worth.
  if (block.columns) {
    const { perRow, rows } = columnParts(block)
    return (
      <div className="layout layout--columns">
        {title}
        <div className="layout__columns" style={{ gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}>
          {rows.flat().map((part) => <LayoutView key={`${part.children[0].line}-column`} block={part} />)}
        </div>
        {messages}
      </div>
    )
  }
  if (block.style === LAYOUT_STYLE.list) {
    // (A numbered list's marker is just what HTML's own list types are named: 1, a, A, i, I.)
    const list = (children: ReactNode, start?: number) => block.marker
      ? <ol className="layout__list" type={block.marker} start={start}>{children}</ol>
      : <ul className="layout__list">{children}</ul>
    const items = listItems(block.children).map(({ item, subs }) => (
      <li key={`${item.line}-${item.kind}`}>
        <RenderedBlock block={item} />
        {subs.map((s) => <RenderedBlock key={`${s.line}-sub`} block={s} />)}
      </li>
    ))
    // A sub-list is just the list, inside its parent's item.
    if (block.nested) return list(items)
    // (A column of a numbered list carries on from the one before it.)
    return <div className="layout">{title}{list(items, block.firstNumber)}{messages}</div>
  }
  // Lined up: one grid for the block, each equation's rows in it (left of the relation, then from it on);
  // anything else across the grid, as it is.
  if (block.style === LAYOUT_STYLE.align) {
    return (
      <div className="layout layout--align">
        {title}
        <div className="layout__aligned">
          {flowing(block.children).map((b) => (isAlignedLine(b)
            ? <AlignedCalcView key={`${b.line}-aligned`} block={b} />
            : <div className="layout__aligned-other" key={`${b.line}-${b.kind}`}><RenderedBlock block={b} /></div>))}
        </div>
        {messages}
      </div>
    )
  }
  return (
    <div className={`layout layout--${block.style ?? 'plain'}`}>
      {title}
      <div className="layout__body">
        {block.children.map((b) => <RenderedBlock key={`${b.line}-${b.kind}`} block={b} />)}
      </div>
      {messages}
    </div>
  )
}
