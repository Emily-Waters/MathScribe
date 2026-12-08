/** Calls to built-in functions (`@tuple(…)`, `@chem.mm(…)`), written out as what they stand for. */
import { FunctionMember, builtinAt, builtinFunction } from '../../builtins.ts'
import { SIGIL } from '../../syntax.ts'
import { JOIN, constantKey } from '../../sheet/names.ts'
import { NODE_KIND, TOKEN_KIND, isCallKind, isToken, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { isTokenOf, lexExpression, partText } from '../../tree/lexer.ts'
import { argumentTexts } from '../../tree/shapes.ts'

/** A call to a built-in function in a line, as the tree reads it: its node, and where it starts in the line. */
interface PlacedCall {
  readonly node: SyntaxNode
  readonly at: number
}

/**
 * The calls to built-in functions (`@` names) in a line's parts, in the order
 * they're written: a call before any in its arguments.
 */
function* builtinCallsIn(parts: readonly Part[], at = 0): Generator<PlacedCall> {
  for (const p of parts) {
    if (!isToken(p)) {
      if (isCallKind(p.kind) && isTokenOf(p.parts[0], TOKEN_KIND.builtin)) yield { node: p, at }
      yield* builtinCallsIn(p.parts, at)
    }
    at += partText(p).length
  }
}

/** A call's function's path under @, `chem.mm` (or chem__mm, its first dot read already) → chem, mm. */
const pathOf = (call: SyntaxNode) => constantKey(partText(call.parts[0]).slice(SIGIL.length)).split(JOIN)

/**
 * A line with each call to a built-in function written out as what it stands
 * for (see builtins.ts), for the engine to work out, innermost first:
 *   `@tuple(1.0, 2.0)`         → the function mathjs makes a tuple with
 *   `@chem.mm({Ca(OH)2})`      → (@chem.mm.Ca + 2 * @chem.mm.O + 2 * @chem.mm.H)
 *   `@chem.total(n_Na, n_Cl)`  → (n_Na + n_Cl), each with its species taken off
 * A call that's a line of its own, `@table(…)`, is left for its line form.
 */
export function expandNamespaceCalls(line: string): { text: string; error?: string } {
  for (const { node, at } of builtinCallsIn(lexExpression(line))) {
    const path = pathOf(node)
    // (A name on its own that isn't a function, `@c(`, is left for the constants to explain.)
    if (path.length < 2 && !(builtinAt(path) instanceof FunctionMember)) continue
    const fn = builtinFunction(path)
    if ('error' in fn) return { text: line, error: fn.error }
    if (fn.standsAlone) continue
    return expandCallNode(line, node, at, fn)
  }
  return { text: line }
}

/** A line with one call to a built-in function (its node, at `at`) written out, and any after it. */
function expandCallNode(line: string, node: SyntaxNode, at: number, fn: FunctionMember): { text: string; error?: string } {
  if (node.kind === NODE_KIND.openCall) return { text: line, error: `${fn.typed}( is missing its closing ).` }
  // (Each argument with any call in it written out first.)
  const args: string[] = []
  for (const arg of argumentTexts(node)) {
    const written = expandNamespaceCalls(arg)
    if (written.error) return written
    args.push(written.text)
  }
  const call = fn.expand(args)
  if ('error' in call) return { text: line, error: call.error }
  // (Then the line again, read again: what's written out in place of the call reads as itself.)
  return expandNamespaceCalls(line.slice(0, at) + call.text + line.slice(at + partText(node).length))
}

/**
 * What's wrong with a line that still has a call that's a line of its own
 * (`x = 2 * @table(t)`), once no line form has taken it; undefined if it has none.
 */
export function strayLineFormCall(line: string): string | undefined {
  for (const { node } of builtinCallsIn(lexExpression(line))) {
    const fn = builtinAt(pathOf(node))
    if (fn instanceof FunctionMember && fn.standsAlone) {
      const call = fn.expand([])
      return 'error' in call ? call.error : undefined
    }
  }
  return undefined
}
