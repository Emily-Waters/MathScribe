/**
 * A name's symbol, worked out from its node in the tree (tree/expressions.ts):
 * the design doc's step 5, a rule for each kind of name rather than a hidden
 * name parsed back apart.
 *
 *   t[2]          index      the series as shown, its number below: Time₂
 *   t[1:3]        index      the series as shown, the slice below: Time₁:₃
 *   t.avg         member     a statistic, made from the series as shown: Time with a bar
 *   delta t[2]    delta      δ before what it's of, as shown: δ Time₂
 *   @g            builtin    the constant's own symbol
 *
 * What a node refers to, its binding, is the variable the engine keeps for it,
 * by the engine's name for it (bindingOf: until the engine reads the tree's
 * nodes itself, step 6, the name its text rewrites make, t__2, delta__x). A
 * binding's display name wins (`shown`); otherwise the node's rule makes its
 * symbol from its parts' symbols.
 */
import { IS_DIGITS, MEMBER_DOT, SERIES_SUFFIXES, SETTING_MARK, SIGIL, type SeriesSuffix, type UncertaintyWord } from '../../syntax.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { SLICE_COLON, memberName, seriesMemberName, sliceName, typedSlice, uncertaintyName, type SliceSpec } from '../../sheet/names.ts'
import { builtinConstant } from '../../builtins.ts'
import { statisticTex, symbolTex, withSubscriptTex, type ShownName } from './tex.ts'

/** Tokens that only lay an expression out. */
const LAYOUT: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.indent, TOKEN_KIND.comment, TOKEN_KIND.note])

/** A node's parts that say something: not its layout. */
const said = (node: SyntaxNode): Part[] => node.parts.filter((p) => !(isToken(p) && LAYOUT.has(p.t)))

/** A constant written with `@`, if a token is one (`@g`, `@G:5`, a sheet's own `@rho`): its name. Not a namespace's member (`@chem.mm.Na`). */
function constantOf(part: Part): string | undefined {
  if (!isToken(part) || part.t !== TOKEN_KIND.builtin) return undefined
  const [name] = part.text.slice(SIGIL.length).split(SETTING_MARK)
  return name.includes(MEMBER_DOT) ? undefined : name
}

/** What's in an index's brackets, if it's a member's number (`3`) or a slice (`2:4`, `::2`); undefined if it's anything else. */
function indexOf(node: SyntaxNode): number | SliceSpec | undefined {
  const inside = said(node).slice(2, -1)
  if (inside.length !== 1) return undefined
  const [at] = inside
  const whole = (p: Part | undefined) => (p && isToken(p) && p.t === TOKEN_KIND.number && IS_DIGITS.test(p.text) ? Number(p.text) : undefined)
  if (isToken(at)) return whole(at)
  if (at.kind !== NODE_KIND.range) return undefined
  // (A slice is from:to:step, each part maybe left out.)
  const values: (number | undefined)[] = [undefined]
  for (const p of said(at)) {
    if (isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === SLICE_COLON) values.push(undefined)
    else if (whole(p) !== undefined && values.at(-1) === undefined) values[values.length - 1] = whole(p)
    else return undefined
  }
  const [from, to, step] = values
  return values.length > 3 || step === 0 ? undefined : { from, to, step }
}

/**
 * The variable a node refers to, by the engine's name for it: a name's own;
 * a member's (a__x, t__avg); a series' member's or
 * slice's (t__2, t__slice_f1_t3); an uncertainty's (delta__x). Undefined for
 * anything that isn't a name.
 */
export function bindingOf(part: Part): string | undefined {
  if (isToken(part)) return part.t === TOKEN_KIND.symbol ? part.text : undefined
  const [first] = said(part)
  switch (part.kind) {
    case NODE_KIND.member: {
      const base = bindingOf(first)
      const name = said(part).at(-1)
      return base && name && isToken(name) ? memberName(base, name.text) : undefined
    }
    case NODE_KIND.index: {
      const base = bindingOf(first)
      const at = indexOf(part)
      if (base === undefined || at === undefined) return undefined
      return typeof at === 'number' ? seriesMemberName(base, at) : sliceName(base, at)
    }
    case NODE_KIND.delta: {
      const of = said(part)[1]
      const inner = of && bindingOf(of)
      return inner && isToken(first) ? uncertaintyName(first.text as UncertaintyWord, inner) : undefined
    }
    default:
      return undefined
  }
}

/** Whether a word is a series' statistic (`avg`, `std`). */
const isStatistic = (word: string): word is SeriesSuffix => word in SERIES_SUFFIXES

/**
 * A name's symbol, as LaTeX: its binding's display name, if it has one
 * (`shown`); otherwise its kind's rule, made from its parts' symbols (see the
 * top of this file). A constant is its own symbol, whatever its precision.
 * Undefined for a node that isn't a name.
 */
export function symbolOf(part: Part, shown: ShownName): string | undefined {
  const constant = constantOf(part)
  if (constant !== undefined) return builtinConstant(constant)?.tex ?? symbolTex(constant)
  const binding = bindingOf(part)
  if (binding === undefined) return undefined
  const own = shown(binding)
  if (own !== undefined) return own
  if (isToken(part)) return symbolTex(part.text, shown)
  const parts = said(part)
  const of = (p: Part) => symbolOf(p, shown)!
  switch (part.kind) {
    case NODE_KIND.delta:
      return `\\${(parts[0] as { text: string }).text} ${of(parts[1])}`
    case NODE_KIND.index: {
      const at = indexOf(part)!
      return withSubscriptTex(of(parts[0]), typeof at === 'number' ? at : typedSlice(at))
    }
    case NODE_KIND.member: {
      const name = (parts.at(-1) as { text: string }).text
      if (isStatistic(name)) {
        // (A series with a display name has its statistics made from it.)
        const named = shown(bindingOf(parts[0])!)
        return statisticTex(name, named ?? of(parts[0]), named !== undefined)
      }
      // (A namespace's member, as its inside name is typeset: x_a, a module's own.)
      return symbolTex(binding!, shown)
    }
  }
  return undefined
}
