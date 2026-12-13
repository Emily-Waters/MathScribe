/** Calls to built-in functions (`@tuple(…)`, `@chem.mm(…)`), written out as what they stand for. */
import { FunctionMember, builtinAt, builtinFunction } from '../../builtins.ts'
import { SIGIL } from '../../syntax.ts'
import { JOIN, constantKey } from '../../sheet/names.ts'
import { NODE_KIND, isBuiltinPart, isCallKind, isToken, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { lexExpression, partText } from '../../tree/lexer.ts'
import { argumentParts } from '../../tree/shapes.ts'
import { rewriteParts, type PartChange } from '../../tree/rewrite.ts'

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
      if (isCallKind(p.kind) && isBuiltinPart(p.parts[0])) yield { node: p, at }
      yield* builtinCallsIn(p.parts, at)
    }
    at += partText(p).length
  }
}

/** A call's function's path under @, `chem.mm` (or chem__mm, its first dot read already) → chem, mm. */
const pathOf = (call: SyntaxNode) => constantKey(partText(call.parts[0]).slice(SIGIL.length)).split(JOIN)

/**
 * A line's parts with each call to a built-in function written out as what it
 * stands for (see builtins.ts), for the engine to work out, its arguments
 * first; what's wrong with the first that can't be, if one can't (the parts
 * then as they were):
 *   `@tuple(1.0, 2.0)`         → the function mathjs makes a tuple with
 *   `@chem.total(n_Na, n_Cl)`  → (n_Na + n_Cl), each with its species taken off
 * A call that's a line of its own, `@table(…)`, is left for its line form.
 */
export function namespaceCallsExpanded(parts: readonly Part[]): { parts: readonly Part[]; error?: string } {
  let error: string | undefined
  const change: PartChange = (p) => {
    if (error !== undefined || isToken(p) || !isCallKind(p.kind) || !isBuiltinPart(p.parts[0])) return undefined
    const path = pathOf(p)
    // (A name on its own that isn't a function, `@c(`, is left for the constants to explain.)
    if (path.length < 2 && !(builtinAt(path) instanceof FunctionMember)) return undefined
    const fn = builtinFunction(path)
    if ('error' in fn) error = fn.error
    else if (fn.standsAlone) return undefined
    else if (p.kind === NODE_KIND.openCall) error = `${fn.typed}( is missing its closing ).`
    if (error !== undefined || 'error' in fn) return [p]
    // (Each argument with any call in it written out first.)
    const args = argumentParts(p).map((arg) => rewriteParts(arg, change))
    if (error !== undefined) return [p]
    const call = fn.expand(args)
    if ('error' in call) {
      error = call.error
      return [p]
    }
    // (What's written out in place of the call reads as itself.)
    return rewriteParts(call.parts, change)
  }
  const written = rewriteParts(parts, change)
  return error === undefined ? { parts: written } : { parts, error }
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
