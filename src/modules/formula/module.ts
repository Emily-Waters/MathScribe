/**
 * Formulas as an engine module: `@formula { F = m * a }`, a card of formulas
 * typeset with every name a symbol, never worked out. A sheet states its
 * relations here, rather than in raw LaTeX (`@latex`), and works values out on
 * calculation lines.
 */
import { BlockMember, EngineModule, type Member, type ModulePart, type NodeReader, type ReadsLines, topicParts } from '../../lib/plugin.ts'
import { FORMULA_PARTS, FORMULA_ID } from './grammar.ts'
import { FORMULA_TOPICS } from './language.ts'
import { FormulaReader } from './readers.ts'
import { FORMULA_BLOCK } from './syntax.ts'

export class FormulaModule extends EngineModule implements ReadsLines {
  readonly id = FORMULA_ID

  /** Its kinds of node, the `@formula { }` block's, and its topics of the language tree (language.ts). */
  override parts(): readonly ModulePart[] {
    return [...FORMULA_PARTS, ...topicParts(FORMULA_TOPICS)]
  }

  /** Its lines of a sheet: the formulas in an `@formula { }` block (see ReadsLines). */
  lineReaders(): NodeReader[] {
    return [new FormulaReader()]
  }

  override builtinMembers(): Member[] {
    return [new BlockMember(FORMULA_BLOCK, 'Formulas, typeset and not worked out, every name a symbol: F = m * a')]
  }
}
