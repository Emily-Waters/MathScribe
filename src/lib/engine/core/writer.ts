/**
 * An expression as mathjs reads it, written from its parts: the tree's tokens
 * and nodes (tree/lexer.ts), so what a line says is read once, by rules, and
 * the engine writes from what was read rather than searching the text again.
 *
 * Each kind of part has a writer. The core's: a quantity as its value times its
 * unit, `9.81 m/s^2` → `(9.81 * unit("m/s^2"))` (a unit written after a number
 * is always a unit, even where a variable has its name); a unit after `to` as a
 * unit; a number not written as its plain value kept as typed, `lit("2.0")`. A
 * module's kind writes its own parts (kinds.ts: a vector, a species), given its
 * base's way; a module's extension of a kind it doesn't own (a quantity of a
 * species) is asked first, given the owner's way. A part no one writes
 * otherwise is written as it's typed; a node, as its parts.
 */
import { ASSIGN, CALL, KEYWORD, LOGARITHM, SIGIL, regex, src } from '../../syntax.ts'
import { FN, source } from '../../maths/library/index.ts'
import { lexExpression } from '../../tree/lexer.ts'
import { readExpression } from '../../tree/expressions.ts'
import { matchesDelimiter, splitParts } from '../../tree/topLevel.ts'
import { textOf } from '../../tree/codec.ts'
import { argumentTexts } from '../../tree/shapes.ts'
import { NODE_KIND, TOKEN_KIND, isToken, isUnitPart, type Part } from '../../tree/nodes.ts'
import { MORE_TERMS, readUnit } from './literals.ts'
import { bareTupleHints, kindExtensions, moduleKind } from './module.ts'
import { isCoreKind } from '../../tree/registry.ts'
import { bareTuple } from './tuples.ts'
import { addLiteral } from './numbers.ts'

/** What's noticed while writing: units that are also variables' names, followed by more terms (`1/2 m v^2`: m is metres). */
export interface WriteNotes {
  readonly isVariable: (id: string) => boolean
  readonly shadowed: Set<string>
  /** Writing a formula (formulaSides): a name after a number is a symbol it multiplies, never a unit. */
  readonly symbolic?: boolean
}

/** Where a part is being written: the parts around it, and what's written of those before it. */
export interface WriteAt {
  readonly part: Part
  /** The parts being written (the expression's, or a node's), and which one this is. */
  readonly parts: readonly Part[]
  readonly index: number
  /** What each part before it was written as ('' for one an earlier part took). */
  readonly written: readonly string[]
  /** Write other parts (a node's) as an expression. */
  readonly write: (parts: readonly Part[]) => string
  readonly notes: WriteNotes
}

/** A part as written; `from`: the first part before it that it's written in place of (a species takes what it follows). */
export interface Written {
  readonly text: string
  readonly from?: number
}

/** How the core writes a kind of part, if it writes it (undefined: as it's typed). */
type PartWriter = (at: WriteAt) => Written | undefined

// ---------------------------------------------------------------------------
// For writers (a module's too)
// ---------------------------------------------------------------------------

/** The kind of a part: a token's, or a node's. */
export const kindOf = (part: Part) => (isToken(part) ? part.t : part.kind)

/** The index of the last part before `index` that isn't a space (-1 if none). */
export function partBefore(parts: readonly Part[], index: number): number {
  for (let i = index - 1; i >= 0; i--) {
    const p = parts[i]
    if (!(isToken(p) && p.t === TOKEN_KIND.space)) return i
  }
  return -1
}

/** Whether a part is a token of this kind (with this text, if given). */
export const isTokenOf = (part: Part | undefined, t: string, text?: string) =>
  !!part && isToken(part) && part.t === t && (text === undefined || part.text === text)

/** A unit, as typed, as mathjs reads it: `µm/s^(2)` → `um/s^2`. */
export const unitSource = (typed: string) => readUnit(typed, 0)?.text ?? typed

/** A value with a unit, as mathjs reads it: `(9.81 * unit("m/s^2"))`. */
export const quantitySource = source.quantity

/** A unit on its own (after `to`), as mathjs reads it: `unit("km/h")`. */
export const unitCallSource = source.unit

/** Whether the unit at `index` is a conversion's, after `to`. */
export const isConversionUnit = (parts: readonly Part[], index: number) =>
  isTokenOf(parts[partBefore(parts, index)], TOKEN_KIND.keyword, KEYWORD.to)

// ---------------------------------------------------------------------------
// The core's writers
// ---------------------------------------------------------------------------

const CORE_WRITERS: Readonly<Record<string, PartWriter>> = {
  /** `2.0` → `lit("2.0")` (kept as typed: its significant figures), `2` → `2`. */
  [TOKEN_KIND.number]: ({ part }) => {
    const typed = textOf(part)
    return { text: String(Number(typed)) === typed ? typed : source.literal(typed) }
  },
  /** `9.81 m/s^2` → `(9.81 * unit("m/s^2"))`. */
  [NODE_KIND.quantity]: ({ part, parts, index, write, notes }) => {
    if (isToken(part)) return undefined
    const unit = part.parts.find(isUnitPart)!
    // (In a formula, `1/2 m v^2`: m is a symbol, as typed.)
    if (notes.symbolic) return { text: part.parts.map((p) => (p === unit ? textOf(p) : write([p]))).join('') }
    const source = unitSource(textOf(unit))
    // (`5 m v` reads m as metres: worth a word, if m is a variable too.)
    const rest = parts.slice(index + 1).map(textOf).join('')
    if (SINGLE_UNIT.test(source) && notes.isVariable(source) && MORE_TERMS.test(rest)) notes.shadowed.add(source)
    return { text: quantitySource(write([part.parts[0]]), source) }
  },
  /**
   * The logarithms as a sheet writes them (LOGARITHM): `ln(x)` → the library's
   * natural log, `log(x)` → its base 10, `log(x, b)` as it is. The library's own
   * names for them (log10, log2) aren't read: one way to write each.
   */
  [NODE_KIND.call]: ({ part, write }) => {
    if (isToken(part)) return undefined
    const [callee, ...rest] = part.parts
    const name = textOf(callee)
    if (LIBRARY_LOGARITHMS.has(name)) {
      throw new Error(`${name} isn't a function here: write ${LOGARITHM.common}(x) for base 10, or ${LOGARITHM.common}(x, b) for base b.`)
    }
    const written = name === LOGARITHM.natural ? FN.log
      : name === LOGARITHM.common && argumentTexts(part).length === 1 ? FN.log10 : undefined
    return written === undefined ? undefined : { text: written + write(rest) }
  },
  /** `to km/h` → `to unit("km/h")`; elsewhere, as typed (a power's number isn't a literal of its own). */
  [NODE_KIND.unit]: ({ part, parts, index }) =>
    ({ text: isConversionUnit(parts, index) ? unitCallSource(unitSource(textOf(part))) : textOf(part) }),
}

/** The library's names for logarithms that a sheet writes with log (LOGARITHM). */
const LIBRARY_LOGARITHMS: ReadonlySet<string> = new Set([FN.log10, FN.log2])

/** A unit that's one word, which could be a variable's name. */
const SINGLE_UNIT = regex(src`^[A-Za-z]+$`)

/**
 * The numbers in an expression, each by its value, as typed (`2.0`, `1.50e3`),
 * so the working shows them as they were written and counts their sig figs: its
 * number tokens, at any depth (not digits in a name, a unit, a label or an `@`
 * name's precision, `@c:4`).
 */
export function typedNumbers(src: string): Map<number, string> {
  const literals = new Map<number, string>()
  const visit = (parts: readonly Part[]) => parts.forEach((p) => {
    if (isToken(p)) {
      if (p.t === TOKEN_KIND.number) addLiteral(literals, p.text)
    } else if (p.kind !== NODE_KIND.unit && p.kind !== NODE_KIND.builtin) visit(p.parts)
  })
  visit(lexExpression(src))
  return literals
}

/** A part as it's typed: a token's text, a node's parts written. */
const asTyped = ({ part, write }: WriteAt): Written => ({ text: isToken(part) ? part.text : write(part.parts) })

/**
 * How a part is written, as a kind of part: by the modules' extensions of the
 * kind first, each given the next's way, then by its owner, the core (its
 * writer, else as typed) or a module's kind, given its base's way (as typed,
 * without one).
 */
function writtenAs(kind: string, at: WriteAt): Written {
  const owned = (): Written => {
    if (isCoreKind(kind)) return CORE_WRITERS[kind]?.(at) ?? asTyped(at)
    const own = moduleKind(kind)
    if (!own) return asTyped(at)
    return own.write(at, () => (own.base === undefined ? asTyped(at) : writtenAs(own.base, at)))
  }
  return kindExtensions(kind).reduceRight((next: () => Written, extension) => () => extension.write(at, next), owned)()
}

/** Parts as mathjs reads them, each as its kind writes it (writtenAs). */
export function writeParts(parts: readonly Part[], notes: WriteNotes): string {
  const written: string[] = []
  const write = (inner: readonly Part[]) => writeParts(inner, notes)
  parts.forEach((part, index) => {
    const done = writtenAs(kindOf(part), { part, parts, index, written, write, notes })
    if (done.from !== undefined) written.fill('', done.from, index)
    written[index] = done.text
  })
  return written.join('')
}

/**
 * An expression's text as mathjs reads it, read into parts (lexer.ts), their
 * structure read (tree/expressions.ts: what applies to what, each term a node)
 * and written by their kinds' writers, a node no one writes as its parts: the
 * printer the library reads; and the units in it that are also variables'
 * names, followed by more terms (`1/2 m v^2`: m is read as metres).
 */
export function preprocess(src: string, isVariable: (id: string) => boolean): { text: string; shadowed: string[] } {
  const bare = bareTuple(src)
  if (bare) {
    // (A module may have a way to write it: a vector, <a, b>.)
    const hints = bareTupleHints(bare)
    const written = `${SIGIL}${CALL.tuple}${bare}`
    const tuple = hints.length ? `for other coordinates, ${written}` : `write ${written}`
    throw new Error(`A bracketed list with commas, ${bare}, isn't a value: ${[...hints, tuple].join('; ')}.`)
  }
  const notes: WriteNotes = { isVariable, shadowed: new Set() }
  return { text: writeParts(readExpression(lexExpression(src)), notes), shadowed: [...notes.shadowed] }
}

/**
 * A formula's sides, each as mathjs reads it with every name a symbol (the
 * formula module's `@formula { }`): split at each `=` outside brackets, `E_k =
 * 1/2 m v^2` → `E_k`, `1/2 m v^2` (m a symbol, not metres).
 */
export function formulaSides(src: string): string[] {
  const notes: WriteNotes = { isVariable: () => false, shadowed: new Set(), symbolic: true }
  return splitParts(lexExpression(src), matchesDelimiter(ASSIGN)).map((parts) => writeParts(parts, notes).trim())
}

