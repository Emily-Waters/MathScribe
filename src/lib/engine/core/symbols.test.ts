/**
 * A name's symbol from its node (symbols.ts), side by side with the engine's
 * from its hidden name (tex.ts symbolTex, through WorkingTex.nameTex): the same
 * for every name in every sheet, display names and all.
 */
import { describe, expect, it } from 'vitest'
import { SheetReader } from '../../reading/sheetReader.ts'
import { encode, statementNodeOf, isBlockKind, blockParts } from '../../tree/index.ts'
import { readsExpression } from '../../tree/grammar.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { constantRefName } from '../../sheet/names.ts'
import { EXACT_SETTING, SETTING_MARK, SIGIL } from '../../syntax.ts'
import { OPTIONS } from '../../../test/helpers.ts'
import { report, sideBySide } from '../../../test/sideBySide.ts'
import { bindingOf, symbolOf } from './symbols.ts'
import type { Calculator } from './calculator.ts'

/** Kinds of node that can be a name (a token that's a name is one too). */
const NAMES: ReadonlySet<string> = new Set([NODE_KIND.member, NODE_KIND.index, NODE_KIND.delta])

/** Every name in parts, at any depth, the outer before the inner (`t[2]`, then `t`). */
function namesIn(parts: readonly Part[]): Part[] {
  return parts.flatMap((p): Part[] => {
    if (isToken(p)) return p.t === TOKEN_KIND.symbol || p.t === TOKEN_KIND.builtin ? [p] : []
    return [...(NAMES.has(p.kind) ? [p] : []), ...namesIn(p.parts)]
  })
}

/** Every statement in a tree that says an expression, at any depth. */
function statementsIn(nodes: readonly SyntaxNode[]): SyntaxNode[] {
  return nodes.flatMap((n): SyntaxNode[] => {
    if (n.kind === NODE_KIND.entry) {
      const s = statementNodeOf(n)
      return readsExpression(s.kind) ? [s] : []
    }
    if (!isBlockKind(n.kind)) return []
    const { head, body } = blockParts(n)
    return statementsIn([head, ...body])
  })
}

/** The engine's name for what a node names: its binding, or a constant's (its precision doesn't change its symbol). */
function engineName(part: Part): string | undefined {
  if (isToken(part) && part.t === TOKEN_KIND.builtin) {
    const [name] = part.text.slice(SIGIL.length).split(SETTING_MARK)
    return constantRefName(name, EXACT_SETTING)
  }
  return bindingOf(part)
}

/** How many of each kind of name the corpus has, at least (so the comparison is of something). */
const MANY: Record<string, number> = {
  [TOKEN_KIND.symbol]: 500, [TOKEN_KIND.builtin]: 20, [NODE_KIND.member]: 20, [NODE_KIND.index]: 5, [NODE_KIND.delta]: 5,
}

/** A name in a sheet, with the calculator that worked the sheet out (its display names as they ended). */
interface NameInSheet {
  readonly part: Part
  readonly calc: Calculator
}

describe('a name’s symbol from its node', () => {
  it('is the engine’s, from its hidden name, for every name in every sheet', () => {
    const compared: Record<string, number> = {}
    const differences = sideBySide({
      units: (sheet) => {
        const reader = new SheetReader(sheet.source, OPTIONS)
        reader.read()
        const names = statementsIn(encode(sheet.source).body)
          .flatMap((s) => namesIn(s.parts))
          .filter((part) => engineName(part) !== undefined && symbolOf(part, () => undefined) !== undefined)
        for (const part of names) {
          const kind = isToken(part) ? part.t : part.kind
          compared[kind] = (compared[kind] ?? 0) + 1
        }
        return names.map((part): { at: string; unit: NameInSheet } => ({ at: engineName(part)!, unit: { part, calc: reader.calc } }))
      },
      old: ({ part, calc }) => calc.nameTex(engineName(part)!),
      new: ({ part, calc }) => symbolOf(part, (n) => calc.shownName(n)),
    })
    expect(report(differences)).toBe('')
    // (Every kind of name is compared, many times over.)
    for (const kind of [TOKEN_KIND.symbol, TOKEN_KIND.builtin, NODE_KIND.member, NODE_KIND.index, NODE_KIND.delta]) {
      expect(compared[kind] ?? 0, kind).toBeGreaterThan(MANY[kind] ?? 0)
    }
    // (Every sheet in the corpus worked out: past 5 s on a slower machine running the whole suite.)
  }, 30_000)

  it('has rules for each kind of name: a member, a statistic, an index, a slice, an uncertainty', () => {
    const reader = new SheetReader('t:"Time" = [1.0 s, 2.0 s, 3.0 s]\nx = [1.0 m, 2.0 m, 3.0 m]', OPTIONS)
    reader.read()
    const symbol = (text: string) => symbolOf(statementNodeOf(encode(text).body[0]).parts[0], (n) => reader.calc.shownName(n))
    expect(symbol('t[2]')).toBe('\\text{Time}_{2}')
    expect(symbol('t[1:2]')).toBe('\\text{Time}_{1:2}')
    expect(symbol('t.avg')).toBe('\\overline{\\text{Time}}')
    expect(symbol('x.avg')).toBe('\\bar{x}')
    expect(symbol('delta t[2]')).toBe('\\delta \\text{Time}_{2}')
    expect(symbol('@g')).toBe('g')
  })
})
