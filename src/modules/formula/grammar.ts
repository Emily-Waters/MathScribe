/**
 * The formula module's part of a sheet's tree: an `@formula { }` block, and
 * the context of its lines.
 */
import { BODY_END, CONTENT, LINE_CONTEXT, type ModulePart, NodeKind, ownedKinds } from '../../lib/plugin.ts'
import { FORMULA_OPENER } from './syntax.ts'

/** The formula module's id (EngineModule.id): its kinds are `formula.…`. */
export const FORMULA_ID = 'formula'

/** The formula module's kinds of node. */
export const FORMULA_NODE = ownedKinds(FORMULA_ID, {
  /** `@formula {`. */
  opener: 'opener',
  /** A formula in one: `F = m * a`. */
  line: 'line',
  /** An `@formula` block: its opener, its formulas, and its `}`. */
  block: 'block',
})

/** The context of an `@formula { }` block's lines: each a formula, its names symbols. */
const FORMULA_CONTEXT = 'formula'

/** The formula module's kinds of node: its block's opener, told by how it's written; its lines, each a formula; and the block. */
export const FORMULA_PARTS: readonly ModulePart[] = [
  new NodeKind({
    kind: FORMULA_NODE.opener, describes: 'An @formula block’s opener: @formula {',
    line: {
      contexts: [LINE_CONTEXT.sheet], content: CONTENT.opener,
      matches: (_, split) => FORMULA_OPENER.test(split().body),
      opens: { node: FORMULA_NODE.block, context: FORMULA_CONTEXT, ends: BODY_END.brace },
    },
  }),
  new NodeKind({ kind: FORMULA_NODE.line, describes: 'A formula in an @formula block: F = m * a', fills: { name: FORMULA_CONTEXT, content: CONTENT.expression } }),
  new NodeKind({ kind: FORMULA_NODE.block, describes: 'An @formula block: its opener, its formulas, and its }' }),
]
