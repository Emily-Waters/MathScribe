/**
 * An expression's structure, read from its parts (the lexer's tokens and
 * nodes, lexer.ts): which operator applies to what, as mathjs reads it (its
 * parser, parse.js, function by function), with MathScribe's own `delta x`,
 * `pm`, and an equation's `=` (`@solve(v^2 = 2 a d, d)`). The design doc's step 2: what a statement says becomes nodes, so a
 * symbol, a display name or a printer can work on a term rather than on text.
 *
 *   2.0 kg * g + F_0     binary(binary(quantity * g) + F_0)
 *   x > 0 ? x : 0        conditional(binary(x > 0) ? x : 0)
 *   t[1:3]               index(t [ range(1 : 3) ])
 *
 * Lossless: each node holds the run of parts it was read from, in order, so the
 * text is unchanged; the spaces and line breaks between terms stay in the
 * smallest node around both. A call's arguments are read inside it. Parts that
 * fit nowhere are kept in an `error` node, and a term that should be there and
 * isn't is a `missing` node holding nothing, so any text reads.
 *
 * mathjs reads the text the engine writes for it (engine/core/writer.ts), so a
 * rule here that turns on how a part is written follows the writer: a number
 * written as typed (`2`, a constant to mathjs) or kept as typed (`2.0`, written
 * `lit("2.0")`, a call to it) reads differently in `1/2 x` and `1.0/2.0 x`.
 */
import {
  ASSIGN, BINARY_LEVELS, KEYWORD, MEMBER_DOT, OPERATOR, POSTFIX_OPERATORS, POWER_OPERATORS, PREFIX_OPERATORS, RANGE_COLON, RANGE_LEVEL,
  ROUND_BRACKETS, ROW_SEPARATOR, SEPARATOR, SQUARE_BRACKETS, TERNARY, UNCERTAINTY_WORDS,
} from '../syntax.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode } from './nodes.ts'
import { levelled } from './topLevel.ts'

/** Tokens that only lay an expression out: between its terms, never one of them. */
const LAYOUT: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.indent, TOKEN_KIND.comment, TOKEN_KIND.note])

/** Whether a part only lays the expression out. */
const isLayout = (p: Part) => isToken(p) && LAYOUT.has(p.t)

/** The core's kinds of token: any other is a module's (a species, a call's settings). */
const CORE_TOKENS: ReadonlySet<string> = new Set(Object.values(TOKEN_KIND))

/** Calls the lexer has made nodes of, whose arguments are read inside them. */
const CALLS: ReadonlySet<string> = new Set([NODE_KIND.call, NODE_KIND.openCall])

/** A term with no node of its own: one part as it is (a number, a name, a quantity). */
const ATOM = ''

/**
 * A node being read: its kind, the run of parts it covers (`from` to `to`,
 * indices into the parts being read; a missing term covers none, `to` = `from` - 1),
 * and the nodes read inside it.
 */
interface Span {
  readonly kind: string
  readonly from: number
  readonly to: number
  readonly children: readonly Span[]
}

/** What's known of a term for mathjs's rules: whether it's a constant to mathjs, or an operator, and which. */
interface Term extends Span {
  /** A number written as typed (`2`, not `2.0`): a constant to mathjs. */
  readonly constant?: boolean
  /** The operator, for a term that's one applied (a prefix's, a postfix's, a binary's). */
  readonly operator?: string
}

/** Whether a number is written for mathjs as typed (`2`), so is a constant to it, rather than kept as typed (`2.0`, `lit("2.0")`). */
const writtenAsTyped = (text: string) => String(Number(text)) === text

/**
 * Parts read as an expression: the same parts, in the same order, with each
 * term that's more than one part a node of its own (see the top of this file).
 */
export function readExpression(parts: readonly Part[]): Part[] {
  return new ExpressionReader(parts).read()
}

/** What a line names before its `=`: a name and its settings, a one-line function's head, names to unpack into (shapes.ts). */
const TARGETS: ReadonlySet<string> = new Set([NODE_KIND.assigned, NODE_KIND.functionHead, NODE_KIND.unpack])

/**
 * A statement's parts with its expression read (readExpression): what's after
 * the `=` following what it names (`m = 2.0 kg`), or after `return` (`return
 * x^2`), or all of it (`delta x / x`). What comes before is kept as it is.
 */
export function readStatement(parts: readonly Part[]): Part[] {
  const said = parts.flatMap((p, i) => (isLayout(p) ? [] : [i]))
  const [first, second] = said
  const firstPart = parts[first]
  let start = 0
  if (firstPart !== undefined && !isToken(firstPart) && TARGETS.has(firstPart.kind) && isDelimiterPart(parts[second], ASSIGN)) start = second + 1
  else if (firstPart !== undefined && isToken(firstPart) && firstPart.t === TOKEN_KIND.keyword && firstPart.text === KEYWORD.return) start = first + 1
  return [...parts.slice(0, start), ...readExpression(parts.slice(start))]
}

/** Whether a part is the delimiter `d`. */
const isDelimiterPart = (p: Part | undefined, d: string) => !!p && isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === d

/** The kinds of node an expression's structure is read into (the lexer's own nodes, a call, a quantity, aren't among them). */
export const EXPRESSION_KINDS: ReadonlySet<string> = new Set([
  NODE_KIND.binary, NODE_KIND.prefix, NODE_KIND.postfix, NODE_KIND.group, NODE_KIND.list, NODE_KIND.index, NODE_KIND.member,
  NODE_KIND.conditional, NODE_KIND.range, NODE_KIND.delta, NODE_KIND.uncertainty, NODE_KIND.error, NODE_KIND.missing,
])

/** Parts with their expression's structure taken out again: as the lexer read them, each call's arguments too. */
export function unreadExpression(parts: readonly Part[]): Part[] {
  return parts.flatMap((p): Part[] => {
    if (isToken(p)) return [p]
    if (EXPRESSION_KINDS.has(p.kind)) return unreadExpression(p.parts)
    return CALLS.has(p.kind) ? [{ kind: p.kind, parts: unreadExpression(p.parts) }] : [p]
  })
}

/** Reading one run of parts (an expression, or a call's arguments) into spans, then nodes. */
class ExpressionReader {
  private readonly parts: readonly Part[]
  /** The parts that aren't layout, by their index in `parts`. */
  private readonly items: readonly number[]
  private at = 0
  /** Calls whose arguments were read, in place of the call the lexer made, by index. */
  private readonly replaced = new Map<number, Part>()
  /** How many brackets deep the reader is, and the depth a conditional's `:` is at (mathjs's nestingLevel and conditionalLevel). */
  private depth = 0
  private conditionalAt: number | undefined

  constructor(parts: readonly Part[]) {
    this.parts = parts
    this.items = parts.flatMap((p, i) => (isLayout(p) ? [] : [i]))
  }

  read(): Part[] {
    if (!this.items.length) return [...this.parts]
    const spans: Span[] = [this.expression()]
    // (Whatever's left is kept as it is, in one node: the expression ended before it.)
    if (this.at < this.items.length) spans.push(this.rest(this.items.length))
    return this.build(0, this.parts.length - 1, spans)
  }

  // ---------------------------------------------------------------------------
  // Looking at the parts
  // ---------------------------------------------------------------------------

  /** The index (in `parts`) of the item `ahead` items on, if there is one. */
  private index(ahead = 0): number | undefined {
    return this.items[this.at + ahead]
  }

  /** The text of the token `ahead` items on, if it's a token (not a node, nor past the end). */
  private text(ahead = 0): string | undefined {
    const i = this.index(ahead)
    if (i === undefined) return undefined
    const p = this.parts[i]
    return isToken(p) ? p.text : undefined
  }

  /** The token `ahead` items on, if it's one. */
  private token(ahead = 0) {
    const i = this.index(ahead)
    if (i === undefined) return undefined
    const p = this.parts[i]
    return isToken(p) ? p : undefined
  }

  /** Whether the next item is an operator (a delimiter or a keyword) among `ops`. */
  private isOperator(ops: readonly string[], ahead = 0): boolean {
    const t = this.token(ahead)
    return !!t && (t.t === TOKEN_KIND.delimiter || t.t === TOKEN_KIND.keyword) && ops.includes(t.text)
  }

  /** Whether the next item is the delimiter `d`. */
  private isDelimiter(d: string, ahead = 0): boolean {
    const t = this.token(ahead)
    return !!t && t.t === TOKEN_KIND.delimiter && t.text === d
  }

  /** Whether the next item is the keyword `word`. */
  private isKeyword(word: string, ahead = 0): boolean {
    const t = this.token(ahead)
    return !!t && t.t === TOKEN_KIND.keyword && t.text === word
  }

  /** Whether the next item ends what's being read: a closing bracket, a separator, or the end. */
  private atEnd(ahead = 0): boolean {
    const t = this.token(ahead)
    if (this.index(ahead) === undefined) return true
    return !!t && t.t === TOKEN_KIND.delimiter && ENDS.has(t.text)
  }

  /**
   * Whether the next item starts a term mathjs reads as a name (a symbol to its
   * tokenizer): a name, a call, MathScribe's `@` names and `delta`, a number kept
   * as typed (written `lit(…)`), a module's value; or a round bracket (a group, or
   * a quantity, written in brackets). Not a number written as typed, a string,
   * nor an operator.
   */
  private startsName(ahead = 0): boolean {
    const i = this.index(ahead)
    if (i === undefined) return false
    const p = this.parts[i]
    if (!isToken(p)) return true
    switch (p.t) {
      case TOKEN_KIND.number: return !writtenAsTyped(p.text)
      case TOKEN_KIND.string: return false
      case TOKEN_KIND.keyword: return isUncertaintyWord(p.text)
      case TOKEN_KIND.delimiter: return p.text === ROUND_BRACKETS.open
      default: return true
    }
  }

  /** Whether the next item is a number written as typed: a constant to mathjs. */
  private isConstantNumber(ahead = 0): boolean {
    const t = this.token(ahead)
    return !!t && t.t === TOKEN_KIND.number && writtenAsTyped(t.text)
  }

  // ---------------------------------------------------------------------------
  // Spans
  // ---------------------------------------------------------------------------

  /** A node of `kind` from the first of `children` to the last (or from `from` to `to`, when given). */
  private span(kind: string, children: readonly Span[], from = children[0].from, to = children.at(-1)!.to, extra: Partial<Term> = {}): Term {
    return { kind, from, to, children, ...extra }
  }

  /**
   * The next item, as a term of its own (no node), and on past it. Letters the
   * lexer couldn't place, a token each, are one name where they touch, as mathjs
   * reads them: `32pi` is 32 times pi.
   */
  private atom(): Term {
    const i = this.index()!
    const constant = this.isConstantNumber()
    this.at++
    let to = i
    if (this.isUnknown(i)) {
      while (this.index() === to + 1 && this.isUnknown(to + 1)) {
        to++
        this.at++
      }
    }
    return { kind: ATOM, from: i, to, children: [], constant }
  }

  /**
   * A conversion's unit, `to km/h`, with what a module reads as part of a unit
   * after it, `to mmol {EDTA}` (a species): one term, its parts beside the `to`,
   * as its writers read them, not a product.
   */
  private unit(): Term {
    const from = this.index()!
    this.at++
    let to = from
    while (this.token()?.t !== undefined && !CORE_TOKENS.has(this.token()!.t)) {
      to = this.index()!
      this.at++
    }
    return { kind: ATOM, from, to, children: [] }
  }

  /** Whether the part at index `i` is a letter the lexer couldn't place. */
  private isUnknown(i: number): boolean {
    const p = this.parts[i]
    return isToken(p) && p.t === TOKEN_KIND.unknown
  }

  /** A term that should be here and isn't: a node holding nothing, before the next item (or at the end). */
  private missing(): Term {
    const at = this.index() ?? this.parts.length
    return { kind: NODE_KIND.missing, from: at, to: at - 1, children: [] }
  }

  /** The items from here up to (not including) item number `until`, kept in an error node. */
  private rest(until: number): Term {
    const from = this.index()!
    const to = this.items[until - 1]
    this.at = until
    return { kind: NODE_KIND.error, from, to, children: [] }
  }

  // ---------------------------------------------------------------------------
  // The grammar (mathjs's parse.js, loosest first)
  // ---------------------------------------------------------------------------

  /**
   * An expression: an equation's sides, `v^2 = 2 a d` (in `@solve(…)`; the `=`
   * after a line's name is the line's, not its expression's), each a value.
   */
  private expression(): Term {
    const left = this.uncertain()
    if (!this.isDelimiter(ASSIGN)) return left
    this.at++
    return this.span(NODE_KIND.binary, [left, this.atEnd() ? this.missing() : this.uncertain()], undefined, undefined, { operator: ASSIGN })
  }

  /** A value, and its uncertainty after `pm` (MathScribe's, looser than anything mathjs has). */
  private uncertain(): Term {
    const value = this.conditional()
    if (!this.isKeyword(KEYWORD.pm)) return value
    this.at++
    return this.span(NODE_KIND.uncertainty, [value, this.atEnd() ? this.missing() : this.conditional()])
  }

  /** `condition ? value : otherwise` (parseConditional), its values conditionals too. */
  private conditional(): Term {
    let node = this.binary(0)
    while (this.isDelimiter(TERNARY.condition)) {
      const outer = this.conditionalAt
      this.conditionalAt = this.depth
      this.at++
      const value = this.conditional()
      this.conditionalAt = undefined
      if (!this.isDelimiter(TERNARY.otherwise)) {
        this.conditionalAt = outer
        return this.span(NODE_KIND.conditional, [node, value, this.missing()])
      }
      this.at++
      const otherwise = this.conditional()
      this.conditionalAt = outer
      node = this.span(NODE_KIND.conditional, [node, value, otherwise])
    }
    return node
  }

  /**
   * Terms joined by the operators at `level` of BINARY_LEVELS and tighter, each
   * level grouping to the left; comparisons chained (`a < b < c`) as one node, as
   * mathjs reads them; a range's `:` at its level (see range).
   */
  private binary(level: number, inRange = false): Term {
    if (level >= BINARY_LEVELS.length) return this.implicit()
    if (level === RANGE_LEVEL && !inRange) return this.range()
    const ops = BINARY_LEVELS[level]
    const chained = ops.includes(OPERATOR.equal)
    const operands: Term[] = [this.binary(level + 1)]
    let operator: string | undefined
    while (this.isOperator(ops)) {
      operator = this.text()!
      this.at++
      const converts = operator === OPERATOR.to || operator === OPERATOR.in
      operands.push(this.atEnd() ? this.missing() : converts && this.token()?.t === TOKEN_KIND.unit ? this.unit() : this.binary(level + 1))
      if (!chained) operands.splice(0, 2, this.span(NODE_KIND.binary, operands.slice(0, 2), undefined, undefined, { operator }))
    }
    return operands.length > 1 ? this.span(NODE_KIND.binary, operands, undefined, undefined, { operator }) : operands[0]
  }

  /**
   * `start:end` or `start:step:end` (parseRange), each part an addition; an open
   * start or end, `t[:3]`, `t[2:]`, is left out. A `:` is a conditional's, not a
   * range's, at the depth a conditional is waiting for its `:`.
   */
  private range(): Term {
    const isColon = () => this.isDelimiter(RANGE_COLON) && this.conditionalAt !== this.depth
    const parts: Term[] = []
    if (!isColon()) parts.push(this.binary(RANGE_LEVEL, true))
    if (!isColon()) return parts[0]
    const from = parts[0]?.from ?? this.index()!
    let to = this.index()!
    for (let n = 0; n < 2 && isColon(); n++) {
      to = this.index()!
      this.at++
      if (this.atEnd() || isColon()) continue
      const part = this.binary(RANGE_LEVEL, true)
      parts.push(part)
      to = part.to
    }
    return this.span(NODE_KIND.range, parts, from, to)
  }

  /**
   * Terms multiplied without an operator, `2 x`, `a b`, `2 (x + 1)`
   * (parseImplicitMultiplication): after a term, another starting with a name
   * or a round bracket; or a number written as typed, after a term that's
   * neither a constant nor an operator (but `!`'s).
   */
  private implicit(): Term {
    let node = this.rule2()
    let last = node
    for (;;) {
      const another = this.startsName()
        || (this.isConstantNumber() && !last.constant && (last.operator === undefined || last.operator === OPERATOR.factorial))
      if (!another) return node
      last = this.rule2()
      node = this.span(NODE_KIND.binary, [node, last])
    }
  }

  /**
   * A constant divided by a constant before a name, `1/2 x`, read as `(1/2) x`,
   * not `1/(2 x)` (parseRule2): the division here, the product after.
   */
  private rule2(): Term {
    let node = this.prefix()
    let last = node
    for (;;) {
      const constant = last.constant || (last.kind === NODE_KIND.prefix && last.children[0]?.kind === ATOM && (last.children[0] as Term).constant
        && [OPERATOR.subtract, OPERATOR.add, OPERATOR.bitNot].includes(last.operator as never))
      if (!(this.isDelimiter(OPERATOR.divide) && constant && this.isConstantNumber(1) && this.startsName(2))) return node
      this.at++
      last = this.prefix()
      node = this.span(NODE_KIND.binary, [node, last], undefined, undefined, { operator: OPERATOR.divide })
    }
  }

  /** An operator before a term, `-x`, `not a` (parseUnary): the term itself one too. */
  private prefix(): Term {
    if (!this.isOperator(PREFIX_OPERATORS)) return this.power()
    const operator = this.text()!
    const from = this.index()!
    this.at++
    const operand = this.atEnd() ? this.missing() : this.prefix()
    return this.span(NODE_KIND.prefix, [operand], from, undefined, { operator })
  }

  /** A power, `a^b` (parsePow): to the right, its exponent a prefixed term (`2^-3`, `a^b^c` as `a^(b^c)`). */
  private power(): Term {
    const base = this.postfix()
    if (!this.isOperator(POWER_OPERATORS)) return base
    const operator = this.text()!
    this.at++
    const exponent = this.atEnd() ? this.missing() : this.prefix()
    return this.span(NODE_KIND.binary, [base, exponent], undefined, undefined, { operator })
  }

  /**
   * A term and the operators after it, `5!`, `A'` (parseLeftHandOperators); and
   * a module's token right after a term, which is the term's, as tightly
   * (a species, `n {H2O}`, `(x + 1) {H2O}`: the value it's given to).
   */
  private postfix(): Term {
    let node = this.accessed()
    for (;;) {
      if (this.isOperator(POSTFIX_OPERATORS)) {
        const operator = this.text()!
        node = this.span(NODE_KIND.postfix, [node], node.from, this.index()!, { operator })
        this.at++
      } else if (node.to >= node.from && this.isModuleToken()) {
        node = this.span(NODE_KIND.postfix, [node], node.from, this.index()!)
        this.at++
      } else return node
    }
  }

  /** Whether the next item is a module's token (a species, a call's settings): not one of the core's kinds. */
  private isModuleToken(): boolean {
    const t = this.token()
    return !!t && !CORE_TOKENS.has(t.t)
  }

  /**
   * A term and what's picked from it (parseAccessors): `t[2]` and `t[1:3]`
   * (its index, read as a list), `t.avg` (a member, a name after a dot).
   */
  private accessed(): Term {
    let node = this.primary()
    for (;;) {
      if (this.isDelimiter(SQUARE_BRACKETS.open)) {
        const { children, to } = this.bracketed(SQUARE_BRACKETS.close)
        node = this.span(NODE_KIND.index, [node, ...children], node.from, to)
      } else if (this.isDelimiter(MEMBER_DOT) && this.token(1)?.t === TOKEN_KIND.symbol) {
        this.at++
        const name = this.atom()
        node = this.span(NODE_KIND.member, [node, name])
      } else return node
    }
  }

  /**
   * A term on its own (parseSymbol, parseParentheses, parseMatrix): a group in
   * round brackets, a list in square ones, `delta` and what it's of, a call (its
   * arguments read inside it), or one part as it is; nothing, where a term should be.
   */
  private primary(): Term {
    if (this.atEnd()) return this.missing()
    if (this.isDelimiter(ROUND_BRACKETS.open)) {
      const { children, from, to } = this.bracketed(ROUND_BRACKETS.close)
      return this.span(NODE_KIND.group, children, from, to)
    }
    if (this.isDelimiter(SQUARE_BRACKETS.open)) {
      const { children, from, to } = this.bracketed(SQUARE_BRACKETS.close)
      return this.span(NODE_KIND.list, children, from, to)
    }
    if (this.token()?.t === TOKEN_KIND.keyword && isUncertaintyWord(this.text()!)) {
      const from = this.index()!
      this.at++
      const of = this.accessed()
      return this.span(NODE_KIND.delta, [of], from)
    }
    // (An operator that goes between or after terms where a term should be, `2 * * x`: the term is missing, as
    // mathjs says, "Value expected"; the operator is read after it, or kept in an error node. A module's delimiter
    // that starts a term, the series' spread `[...x]`, is a term as it was.)
    if (this.isOperator(AFTER_A_TERM)) return this.missing()
    const i = this.index()!
    const p = this.parts[i]
    if (!isToken(p) && CALLS.has(p.kind)) this.replaced.set(i, readCall(p))
    return this.atom()
  }

  /**
   * What's between a bracket here and its closing one: terms separated by commas
   * and semicolons (a list's rows), each an expression; parts that fit nowhere
   * kept in an error node. A bracket never closed ends at the end.
   */
  private bracketed(close: string): { children: Term[]; from: number; to: number } {
    const from = this.index()!
    this.at++
    this.depth++
    const outer = this.conditionalAt
    this.conditionalAt = undefined
    const children: Term[] = []
    while (!this.isDelimiter(close) && this.index() !== undefined) {
      if (this.isDelimiter(SEPARATOR) || this.isDelimiter(ROW_SEPARATOR)) {
        this.at++
        continue
      }
      const before = this.at
      children.push(this.expression())
      // (A term followed by what can't follow it: the rest, up to a separator or the bracket, kept as it is.)
      if (!this.isDelimiter(close) && !this.isDelimiter(SEPARATOR) && !this.isDelimiter(ROW_SEPARATOR) && this.index() !== undefined) {
        let until = this.at
        while (until < this.items.length && !this.isSeparatorOrClose(until - this.at, close)) until++
        children.push(this.rest(until))
      }
      if (this.at === before) this.at++
    }
    this.depth--
    this.conditionalAt = outer
    const closed = this.isDelimiter(close)
    const to = closed ? this.index()! : (this.items[this.at - 1] ?? from)
    if (closed) this.at++
    return { children, from, to }
  }

  /** Whether the item `ahead` on is a separator, or the closing bracket `close`. */
  private isSeparatorOrClose(ahead: number, close: string): boolean {
    return this.isDelimiter(close, ahead) || this.isDelimiter(SEPARATOR, ahead) || this.isDelimiter(ROW_SEPARATOR, ahead)
  }

  // ---------------------------------------------------------------------------
  // Nodes
  // ---------------------------------------------------------------------------

  /** The parts from `from` to `to`, with each span among `spans` (in order) a node in its place. */
  private build(from: number, to: number, spans: readonly Span[]): Part[] {
    const out: Part[] = []
    let i = from
    for (const s of [...spans].sort((a, b) => a.from - b.from || a.to - b.to)) {
      for (; i < s.from; i++) out.push(this.partAt(i))
      // (A term with no node of its own is its parts as they are: one, or a name's letters.)
      if (s.kind === ATOM) for (let a = s.from; a <= s.to; a++) out.push(this.partAt(a))
      else out.push(this.node(s))
      i = Math.max(i, s.to + 1)
    }
    for (; i <= to; i++) out.push(this.partAt(i))
    return out
  }

  /** A part as read: a call's with its arguments read, or as it is. */
  private partAt(i: number): Part {
    return this.replaced.get(i) ?? this.parts[i]
  }

  /** A span as a node (not an atom: build puts its parts in place). */
  private node(s: Span): Part {
    return Object.freeze({ kind: s.kind, parts: Object.freeze(this.build(s.from, s.to, s.children)) })
  }
}

/** mathjs's operators that only go between terms or after one (`*`, `^`, `!`), never before one (`-` can: PREFIX_OPERATORS). */
const AFTER_A_TERM: readonly string[] = [...BINARY_LEVELS.flat(), ...POWER_OPERATORS, ...POSTFIX_OPERATORS]
  .filter((op) => !PREFIX_OPERATORS.includes(op))

/** Ends what's being read: a closing bracket, or a separator. */
const ENDS: ReadonlySet<string> = new Set([ROUND_BRACKETS.close, SQUARE_BRACKETS.close, SEPARATOR, ROW_SEPARATOR])

/** Whether a word asks for an uncertainty: `delta`, `Delta`. */
const isUncertaintyWord = (word: string) => (UNCERTAINTY_WORDS as readonly string[]).includes(word)

/**
 * A call the lexer made, with its arguments read: what's called, its `(`, each
 * argument (between commas and semicolons) an expression, and its `)` if it has
 * one (an open call, `@table(` carried over lines, has none yet).
 */
function readCall(call: SyntaxNode): SyntaxNode {
  const open = call.parts.findIndex((p) => isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === ROUND_BRACKETS.open)
  if (open < 0) return call
  const last = call.parts.length - 1
  const end = call.parts[last]
  const closed = last > open && isToken(end) && end.t === TOKEN_KIND.delimiter && end.text === ROUND_BRACKETS.close
  const inside = call.parts.slice(open + 1, closed ? last : undefined)
  // (Each argument read as an expression; the separators between them kept where they are. Only the call's own: a
  // `,` in a group or a list inside an argument, `f((a, b), [1, 2])`, is that bracket's, read with it.)
  const read: Part[] = []
  let run: Part[] = []
  const flush = () => {
    read.push(...readExpression(run))
    run = []
  }
  for (const { part: p, depth } of levelled(inside)) {
    if (depth === 0 && isToken(p) && p.t === TOKEN_KIND.delimiter && (p.text === SEPARATOR || p.text === ROW_SEPARATOR)) {
      flush()
      read.push(p)
    } else run.push(p)
  }
  flush()
  return Object.freeze({ kind: call.kind, parts: Object.freeze([...call.parts.slice(0, open + 1), ...read, ...(closed ? [call.parts[last]] : [])]) })
}
