/**
 * An expression as the maths library's nodes, built from its parts: the tree's
 * tokens and nodes (tree/lexer.ts), their structure read (tree/expressions.ts),
 * each node made by what it means through the library's interface
 * (`buildExpr`), never written out as text for the library to read again
 * (TOKENS.md, step 7c). So each of the library's nodes comes from one of ours,
 * and a change of library is the adapter's alone.
 *
 * Each kind of part has a builder, as it has a writer (writer.ts, which this
 * takes over): the core's, and a module's for its kinds (a vector, a species),
 * given its base's way. A part no one builds can't be built (NotBuilt): an
 * error the tree read (an `error` or `missing` node), or what's left to the
 * library's own reading till then.
 */
import { ASSIGN, KEYWORD, LOGARITHM, OPERATOR, UNCERTAINTY_WORDS, POSTFIX_OPERATORS, RANGE_COLON, ROUND_BRACKETS, ROW_SEPARATOR, SEPARATOR, SQUARE_BRACKETS, TERNARY } from '../../syntax.ts'
import { FN, buildExpr, type Expr } from '../../maths/library/index.ts'
import { lexExpression, node } from '../../tree/lexer.ts'
import { readExpression } from '../../tree/expressions.ts'
import { matchesDelimiter, splitParts, trimmed } from '../../tree/topLevel.ts'
import { textOf } from '../../tree/codec.ts'
import { isLayout } from '../../tree/tokens.ts'
import { NODE_KIND, TOKEN_KIND, isToken, isUnitPart, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { MORE_TERMS } from './literals.ts'
import { kindAnswer } from './module.ts'
import { singleUnit, isConversionUnit, isTokenOf, kindOf, refuseBareTuple, unitSource, type WriteNotes } from './writer.ts'

/** What can't be built from parts: the library reads it from its text, as it was written (writer.ts). */
export class NotBuilt extends Error {}

/** Where a part is being built: the parts around it, and what's built of those before it. */
export interface BuildAt {
  readonly part: Part
  /** The parts being built (the expression's, or a node's), and which one this is. */
  readonly parts: readonly Part[]
  readonly index: number
  /** What each part before it was built as (undefined for layout, or one an earlier part took). */
  readonly built: readonly (Expr | undefined)[]
  /** Build parts `from` to `to` (of the node's parts, indices into them) as one term. */
  readonly build: (parts: readonly Part[], from?: number, to?: number) => Expr
  readonly notes: WriteNotes
}

/** A part as built; `from`: the first part before it that it's built in place of (a species takes what it follows). */
export interface Built {
  readonly expr: Expr
  readonly from?: number
}

/** How the core builds a kind of part, if it builds it (undefined: it can't be built). */
type PartBuilder = (at: BuildAt) => Built | undefined

/** That parts can't be built (see NotBuilt). */
const notBuilt = (why = ''): never => {
  throw new NotBuilt(why)
}

/**
 * Parts `from` to `to` built as one term: each built by its kind (builtAs), a
 * part that's built in place of those before it taking them; one term must be left.
 */
export function buildRun(parts: readonly Part[], notes: WriteNotes, from = 0, to = parts.length - 1): Expr {
  const built: (Expr | undefined)[] = []
  const build = (inner: readonly Part[], a?: number, b?: number) => buildRun(inner, notes, a, b)
  for (let index = from; index <= to; index++) {
    const part = parts[index]
    if (isLayout(part)) continue
    const done = builtAs(kindOf(part), { part, parts, index, built, build, notes })
    if (done.from !== undefined) built.fill(undefined, done.from, index)
    built[index] = done.expr
  }
  const terms = built.filter((e): e is Expr => e !== undefined)
  return terms.length === 1 ? terms[0] : notBuilt(`${terms.length} terms`)
}

/**
 * How a part is built, as a kind of part: by the modules' extensions of the
 * kind first, each given the next's way, then by its owner, the core (its
 * builder, else not at all) or a module's kind, given its base's way.
 */
const builtAs = (kind: string, at: BuildAt): Built =>
  kindAnswer(kind, (part, base) => part.build(at, base), (own) => CORE_BUILDERS[own]?.(at) ?? notBuilt(own))

/**
 * An expression's text as the library's nodes: read into parts, their
 * structure read, and built (a line's own `name = value`, or `f(x) = body`, as
 * the library defines them); the units in it that are also variables' names,
 * followed by more terms, noted (writer.ts, `preprocess`).
 */
export function buildExpression(src: string, isVariable: (id: string) => boolean): { expr: Expr; shadowed: string[] } {
  refuseBareTuple(src)
  let kept = built.get(src)
  if (!kept) {
    // (Every unit that could be a name, kept; which are the sheet's variables is asked each time.)
    const notes: WriteNotes = { isVariable: () => true, shadowed: new Set() }
    const parts = readExpression(lexExpression(src))
    const said = parts.filter((p) => !isLayout(p))
    const [only] = said
    const isAssignment = said.length === 1 && !isToken(only) && only.kind === NODE_KIND.binary
      && operatorsIn(only.parts).some((i) => isTokenOf(only.parts[i], TOKEN_KIND.delimiter, ASSIGN))
    const expr = !said.length ? buildExpr.nothing() : isAssignment ? assigned(only as SyntaxNode, notes) : buildRun(parts, notes)
    kept = { expr, units: [...notes.shadowed] }
    // (Oldest first out: a Map keeps the order its keys were added.)
    if (built.size >= BUILT_CACHE_SIZE) built.delete(built.keys().next().value!)
    built.set(src, kept)
  }
  return { expr: kept.expr, shadowed: kept.units.filter(isVariable) }
}

/**
 * Expressions built, by their text, with the units in them that could be a
 * variable's name (see buildExpression). A sheet is worked out again on every
 * edit, nearly all of its lines as they were, and the engine reads a line's
 * text more than once as it works it out. (So an expression built is shared:
 * it's never changed in place, only copied, as `transform` and `copyExpr` do.)
 */
const built = new Map<string, { expr: Expr; units: string[] }>()

/** How many expressions are kept built (as many as the tree keeps lexed: tree/lexer.ts). */
const BUILT_CACHE_SIZE = 20_000

/**
 * A formula's sides, each built with every name a symbol (the formula module's
 * `@formula { }`): split at each `=` outside brackets, `E_k = 1/2 m v^2` →
 * `E_k`, `1/2 m v^2` (m a symbol, not metres). An empty side is undefined.
 */
export function buildFormulaSides(src: string): (Expr | undefined)[] {
  const notes: WriteNotes = { isVariable: () => false, shadowed: new Set() }
  return splitParts(lexExpression(src), matchesDelimiter(ASSIGN)).map((side) => {
    const said = trimmed(side)
    return said.length ? buildRun(readExpression(withoutUnits(said)), notes) : undefined
  })
}

/** Parts with each quantity's and unit's own parts in their place, at any depth: a formula's `2 m` is 2 and the name m. */
const withoutUnits = (parts: readonly Part[]): Part[] => parts.flatMap((p): Part[] => {
  if (isToken(p)) return [p]
  return p.kind === NODE_KIND.quantity || p.kind === NODE_KIND.unit ? withoutUnits(p.parts) : [node(p.kind, withoutUnits(p.parts))]
})

/** The unit a conversion converts to, `to km/h` (its `to` node: what's after its operator), whatever the sheet's names are. */
export function buildConversionUnit(conversion: SyntaxNode): Expr {
  const [at] = operatorsIn(conversion.parts)
  return buildRun(conversion.parts, { isVariable: () => false, shadowed: new Set() }, at + 1)
}

/** `name = value`, or `f(x, y) = body`: what's before the `=` a name, or a call of names. */
function assigned(node: SyntaxNode, notes: WriteNotes): Expr {
  const [at] = operatorsIn(node.parts)
  const target = node.parts.slice(0, at).filter((p) => !isLayout(p))
  const value = buildRun(node.parts, notes, at + 1)
  const [head] = target
  if (target.length !== 1) return notBuilt()
  if (isTokenOf(head, TOKEN_KIND.word)) return buildExpr.assign(textOf(head), value)
  if (isToken(head) || head.kind !== NODE_KIND.call) return notBuilt()
  const args = argumentsIn(head)
  const params = args.map((a) => a.filter((p) => !isLayout(p)))
  if (!isTokenOf(head.parts[0], TOKEN_KIND.word) || !params.every((p) => p.length === 1 && isTokenOf(p[0], TOKEN_KIND.word))) return notBuilt()
  return buildExpr.define(textOf(head.parts[0]), params.map((p) => textOf(p[0])), value)
}

// ---------------------------------------------------------------------------
// A node's parts
// ---------------------------------------------------------------------------

/** The operators (a delimiter or a keyword: `+`, `to`) among a node's own parts, by index. */
const operatorsIn = (parts: readonly Part[]): number[] =>
  parts.flatMap((p, i) => (isToken(p) && (p.t === TOKEN_KIND.delimiter || p.t === TOKEN_KIND.keyword) ? [i] : []))

/** A node's parts between the delimiters at `at`, each run's first and last index (a run may be empty: last before first). */
const runsBetween = (at: readonly number[], from: number, to: number): [number, number][] =>
  [from - 1, ...at, to + 1].slice(0, -1).map((start, k, all) => [start + 1, (k + 1 < all.length ? all[k + 1] : to + 1) - 1])

/** Whether a run has anything in it but layout. */
const hasTerm = (parts: readonly Part[], [from, to]: [number, number]) => parts.slice(from, to + 1).some((p) => !isLayout(p))

/** Whether a node's parts are closed by their bracket: `(`…`)`. */
const closedBy = (parts: readonly Part[], close: string) => isTokenOf(parts.at(-1), TOKEN_KIND.delimiter, close)

/** The delimiters `marks` among a node's parts between `from` and `to`, by index. */
const marksIn = (parts: readonly Part[], marks: readonly string[], from: number, to: number): number[] =>
  operatorsIn(parts).filter((i) => i >= from && i <= to && marks.includes(textOf(parts[i])))

/** A call's arguments, each its parts (none for `f()`). */
function argumentsIn(call: SyntaxNode): Part[][] {
  const open = call.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, ROUND_BRACKETS.open))
  const inside = call.parts.slice(open + 1, -1)
  if (!inside.some((p) => !isLayout(p))) return []
  const args: Part[][] = [[]]
  for (const p of inside) {
    if (isTokenOf(p, TOKEN_KIND.delimiter, SEPARATOR)) args.push([])
    else args.at(-1)!.push(p)
  }
  return args
}

// ---------------------------------------------------------------------------
// The core's builders
// ---------------------------------------------------------------------------

/** The library's names for logarithms that a sheet writes with log (LOGARITHM): not read here (writer.ts). */
const LIBRARY_LOGARITHMS: ReadonlySet<string> = new Set([FN.log10, FN.log2])

/** Letters the lexer couldn't place, touching, are one name, as the library reads them: `32pi`'s pi. */
function unknownName({ parts, index }: BuildAt): Built {
  let from = index
  while (from > 0 && isTokenOf(parts[from - 1], TOKEN_KIND.unknown)) from--
  const name = parts.slice(from, index + 1).map(textOf).join('')
  // (Characters that aren't a name's, `±`, are the library's to say what's wrong with.)
  if (!buildExpr.isName(name)) return notBuilt(TOKEN_KIND.unknown)
  return { expr: buildExpr.name(name), from: from < index ? from : undefined }
}

/**
 * An uncertainty, `pm`, where it isn't a value's of its own: inside a
 * function's body, a vector, a call (the library would read pm as picometres).
 */
const UNCERTAINTY_HERE = `${KEYWORD.pm} gives a value its uncertainty where the value is a line's, or in brackets of its own on one: `
  + `m = (2.0 ${KEYWORD.pm} 0.1) kg. Here, give the value a name on a line of its own and use its name.`

/** An uncertainty asked for, `delta x`, where it can't be read: outside a line's own formula. */
const DELTA_HERE = (said: string) =>
  `${said} is an uncertainty, read in a line's formula (r = ${UNCERTAINTY_WORDS[0]} x / x) or a function's body; it can't be read here.`

/** The core's builders, by kind of part. */
const CORE_BUILDERS: Readonly<Record<string, PartBuilder>> = {
  [NODE_KIND.uncertainty]: () => {
    throw new Error(UNCERTAINTY_HERE)
  },
  [TOKEN_KIND.keyword]: ({ part }) => {
    if (textOf(part) === KEYWORD.pm) throw new Error(UNCERTAINTY_HERE)
    return undefined
  },
  [NODE_KIND.delta]: ({ part }) => {
    throw new Error(DELTA_HERE(textOf(part).trim()))
  },
  [TOKEN_KIND.number]: ({ part }) => ({ expr: buildExpr.number(textOf(part)) }),
  [TOKEN_KIND.word]: ({ part }) => ({ expr: buildExpr.name(textOf(part)) }),
  [TOKEN_KIND.unknown]: unknownName,
  [NODE_KIND.string]: ({ part }) => {
    if (isToken(part) || part.parts.length < 2) return undefined
    return { expr: buildExpr.text(part.parts.slice(1, -1).map(textOf).join('')) }
  },
  [NODE_KIND.group]: ({ part, build }) => {
    if (isToken(part) || !closedBy(part.parts, ROUND_BRACKETS.close)) return undefined
    const last = part.parts.length - 2
    if (marksIn(part.parts, [SEPARATOR, ROW_SEPARATOR], 1, last).length) return undefined
    return { expr: buildExpr.group(build(part.parts, 1, last)) }
  },
  [NODE_KIND.list]: ({ part, build }) => {
    if (isToken(part) || !closedBy(part.parts, SQUARE_BRACKETS.close)) return undefined
    const last = part.parts.length - 2
    if (!hasTerm(part.parts, [1, last])) return { expr: buildExpr.list([[]]) }
    const rows = runsBetween(marksIn(part.parts, [ROW_SEPARATOR], 1, last), 1, last)
    const items = rows.map((row) => runsBetween(marksIn(part.parts, [SEPARATOR], row[0], row[1]), row[0], row[1]))
    if (items.flat().some((run) => !hasTerm(part.parts, run))) return undefined
    return { expr: buildExpr.list(items.map((row) => row.map(([a, b]) => build(part.parts, a, b)))) }
  },
  [NODE_KIND.binary]: ({ part, build }) => {
    if (isToken(part)) return undefined
    const at = operatorsIn(part.parts)
    const last = part.parts.length - 1
    if (!at.length) {
      // Two terms side by side, multiplied: `2 x` (letters the lexer couldn't place, touching, one term).
      const terms = part.parts.flatMap((p, i) => (isLayout(p) || (isTokenOf(p, TOKEN_KIND.unknown) && isTokenOf(part.parts[i - 1], TOKEN_KIND.unknown)) ? [] : [i]))
      if (terms.length !== 2) return undefined
      return { expr: buildExpr.product(build(part.parts, 0, terms[1] - 1), build(part.parts, terms[1], last)) }
    }
    const operators = at.map((i) => textOf(part.parts[i]))
    if (operators.includes(ASSIGN)) return undefined
    const runs = runsBetween(at, 0, last)
    // A percentage, `5 %`: a `%` with nothing after it.
    const [after] = part.parts.slice(at[0] + 1).filter((p) => !isLayout(p))
    if (operators.length === 1 && operators[0] === OPERATOR.percent && !isToken(after) && after.kind === NODE_KIND.missing) {
      return { expr: buildExpr.percent(build(part.parts, 0, at[0] - 1)) }
    }
    if (!runs.every((run) => hasTerm(part.parts, run))) return undefined
    const expr = buildExpr.between(operators, runs.map(([a, b]) => build(part.parts, a, b)))
    return expr && { expr }
  },
  [NODE_KIND.prefix]: ({ part, build }) => {
    if (isToken(part)) return undefined
    const [at] = operatorsIn(part.parts)
    if (at === undefined || !hasTerm(part.parts, [at + 1, part.parts.length - 1])) return undefined
    const expr = buildExpr.applied(textOf(part.parts[at]), build(part.parts, at + 1), false)
    return expr && { expr }
  },
  [NODE_KIND.postfix]: ({ part, build }) => {
    if (isToken(part)) return undefined
    const last = part.parts.findLastIndex((p) => !isLayout(p))
    const operator = part.parts[last]
    // (A module's token after a term, a species, is built with it, by the module: `n {H2O}`.)
    if (!isTokenOf(operator, TOKEN_KIND.delimiter) || !POSTFIX_OPERATORS.includes(textOf(operator))) return { expr: build(part.parts) }
    const expr = buildExpr.applied(textOf(operator), build(part.parts, 0, last - 1), true)
    return expr && { expr }
  },
  [NODE_KIND.conditional]: ({ part, build }) => {
    if (isToken(part)) return undefined
    const at = operatorsIn(part.parts).filter((i) => [TERNARY.condition, TERNARY.otherwise].includes(textOf(part.parts[i]) as never))
    const runs = runsBetween(at, 0, part.parts.length - 1)
    if (at.length !== 2 || !runs.every((run) => hasTerm(part.parts, run))) return undefined
    const [condition, value, otherwise] = runs.map(([a, b]) => build(part.parts, a, b))
    return { expr: buildExpr.conditional(condition, value, otherwise) }
  },
  [NODE_KIND.range]: ({ part, build }) => {
    if (isToken(part)) return undefined
    const runs = runsBetween(marksIn(part.parts, [RANGE_COLON], 0, part.parts.length - 1), 0, part.parts.length - 1)
    // (An open range, `t[2:]`, is the library's to read.)
    if (runs.length < 2 || runs.length > 3 || !runs.every((run) => hasTerm(part.parts, run))) return undefined
    const [start, second, third] = runs.map(([a, b]) => build(part.parts, a, b))
    return { expr: third ? buildExpr.range(start, third, second) : buildExpr.range(start, second) }
  },
  /**
   * The logarithms as a sheet writes them (LOGARITHM): `ln(x)` → the library's
   * natural log, `log(x)` → its base 10, `log(x, b)` as it is. The library's own
   * names for them (log10, log2) aren't read: one way to write each.
   */
  [NODE_KIND.call]: ({ part, build }) => {
    if (isToken(part)) return undefined
    const callee = part.parts[0]
    if (!isTokenOf(callee, TOKEN_KIND.word) || !isTokenOf(part.parts[1], TOKEN_KIND.delimiter, ROUND_BRACKETS.open)) return undefined
    if (!closedBy(part.parts, ROUND_BRACKETS.close)) return undefined
    const name = textOf(callee)
    if (LIBRARY_LOGARITHMS.has(name)) {
      throw new Error(`${name} isn't a function here: write ${LOGARITHM.common}(x) for base 10, or ${LOGARITHM.common}(x, b) for base b.`)
    }
    const args = argumentsIn(part)
    if (args.some((a) => !a.some((p) => !isLayout(p)))) return undefined
    if (args.some((a) => a.some((p) => isTokenOf(p, TOKEN_KIND.delimiter, ROW_SEPARATOR)))) return undefined
    const called = name === LOGARITHM.natural ? FN.log : name === LOGARITHM.common && args.length === 1 ? FN.log10 : name
    return { expr: buildExpr.call(called, args.map((a) => build(a))) }
  },
  /** `9.81 m/s^2`: its value with its unit. */
  [NODE_KIND.quantity]: ({ part, parts, index, build, notes }) => {
    if (isToken(part)) return undefined
    const unit = part.parts.find(isUnitPart)!
    const value = build(part.parts, 0, 0)
    const source = unitSource(textOf(unit))
    // (`5 m v` reads m as metres: worth a word, if m is a variable too.)
    const rest = parts.slice(index + 1).map(textOf).join('')
    const single = singleUnit(textOf(unit))
    if (single !== undefined && notes.isVariable(single) && MORE_TERMS.test(rest)) notes.shadowed.add(single)
    return { expr: buildExpr.quantity(value, source) }
  },
  /** `to km/h`: the unit converted to (elsewhere, a unit isn't a term of its own). */
  [NODE_KIND.unit]: ({ part, parts, index }) =>
    (isConversionUnit(parts, index) ? { expr: buildExpr.unit(unitSource(textOf(part))) } : undefined),
}
