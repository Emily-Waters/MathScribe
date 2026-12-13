/**
 * Expressions read into tokens: what a calculation says, `n = 5.00 g / M_w`,
 * as mathjs reads it, with what MathScribe and its modules add, as rules.
 *
 * The base is mathjs's own tokenizer: its kinds of token (a number, a symbol, a
 * delimiter), its delimiters (`+`, `.*`, `==`, `>>>`, …) and named delimiters
 * (`to`, `mod`, `and`, …), and its own tests for a name's letters and a number's
 * digits (math.parse.isAlpha, isDigit, …). On top of that, rules, each declared
 * with its owner, in the order they're tried (a module's first, then the core's):
 * MathScribe's `@` names, a label in quotes, `pm`; a module's own (vectors'
 * `<3.0, 4.0>`, chemistry's `{H2O}`). Then parse rules make nodes of what's
 * read, the core's first: units (`5.00 g`, as a `quantity`; `to N m`;
 * `phi:3:deg = …`, withUnits), and calls (`f(x)`, as a `call` holding its
 * arguments, withCalls); then a module's (chemistry's species after a unit,
 * part of its quantity; the series' settings after a `;` in `@table(…)`).
 *
 * A rule sees only the text, not what was read before it (a parse rule reads
 * that), so an expression's tokens depend on its text alone, and are cached
 * with its line.
 */
import {
  ASSIGN, CARRIED_JOIN, CONSTANT_PRECISION, DOTTED_NAME, MATHJS_DELIMITERS, MATHJS_NAMED_DELIMITERS, NAME, NAME_CHAR, NAME_CHAR_RE, NUMBER, ROUND_BRACKETS, ROW_SEPARATOR, SEPARATOR,
  SETTING_MARK, SIGIL, SIGN, SQUARE_BRACKETS, KEYWORD, RELATIVE_MARK, LEADING_SPACES, OPEN_VALUE_IN_TEXT, QUOTE, UNCERTAINTY_WORDS, VALUE_BRACES, VALUE_IN_TEXT, regex, scan, src, stringAt,
  BRACKET_PAIRS, CALL_IN_TEXT, CLOSING_BRACKETS,
} from '../syntax.ts'
import { FIRST_UNIT, POWER, UNIT_WORD, isUnitName, nextUnit, unitGroupAt } from '../engine/core/literals.ts'
import { isValueKind } from './registry.ts'
import { NODE_KIND, TOKEN_KIND, isBuiltinPart, isCallKind, isToken, type Part, type SyntaxNode, type Token } from './nodes.ts'

// ---------------------------------------------------------------------------
// mathjs's own (its delimiters are the language's: syntax/operators.ts)
// ---------------------------------------------------------------------------

/** A number, as mathjs reads one: digits, a decimal mark, an exponent (`2.00`, `.5`, `1.2e-3`). */
const NUMBER_AT = regex(NUMBER, 'y')

/** Round brackets (a call's, a group's). */
const OPEN = ROUND_BRACKETS.open
const CLOSE = ROUND_BRACKETS.close

/** The brackets a line can leave open, carrying it on over the lines after it (see openBrackets). */
const CARRYING_BRACKETS = [ROUND_BRACKETS, SQUARE_BRACKETS] as const
const CARRYING_OPEN: ReadonlySet<string> = new Set(CARRYING_BRACKETS.map((b) => b.open))
const CARRYING_CLOSE: ReadonlySet<string> = new Set(CARRYING_BRACKETS.map((b) => b.close))

/** Whether a delimiter opens, or closes, a bracket that carries a line on: `(`, `[`; `)`, `]`. */
export const opensBracket = (delimiter: string): boolean => CARRYING_OPEN.has(delimiter)
export const closesBracket = (delimiter: string): boolean => CARRYING_CLOSE.has(delimiter)

/** Whether text starts (after its indentation) by closing a bracket that carries a line on: `)` or `]`. */
export const startsByClosing = (text: string): boolean => CARRYING_CLOSE.has(text.trimStart().charAt(0))

/**
 * How many round and square brackets parts leave open: those opened less those
 * closed, read from the delimiter tokens at any depth (a closed call's are in
 * its node, and cancel out; one in a string is in its token). Less than 0 when
 * they close more than they open (`)` carrying on a line).
 */
export function openBrackets(parts: readonly Part[]): number {
  let open = 0
  for (const p of parts) {
    if (!isToken(p)) open += openBrackets(p.parts)
    else if (p.t !== TOKEN_KIND.delimiter) continue
    else if (CARRYING_OPEN.has(p.text)) open++
    else if (CARRYING_CLOSE.has(p.text)) open--
  }
  return open
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

/** What a rule knows of where it is: the text, and the span being read (not what's before it: that's a parse rule's to read). */
export interface LexState {
  readonly text: string
  /** The end of the span being read (a call's arguments end before its `)`). */
  readonly end: number
}

/** What a rule reads at a position: its parts (a token, or a node, or a few), and how much of the text they take. */
export interface Lexed {
  readonly parts: readonly Part[]
  readonly length: number
}

/** Read a span of the text (a vector's values) with the same rules. */
export type ReadSpan = (start: number, end: number) => Part[]

/** A rule: what's at a position, if it's this rule's. */
export interface LexRule {
  /** What it reads, for the schema's listing: `a unit after a number`. */
  readonly describes: string
  read(pos: number, state: LexState, span: ReadSpan): Lexed | undefined
}

/** A rule as declared: whose, and the kind it makes (or extends), if it's a module's (kinds.ts). */
export interface Declared<R> {
  readonly owner: string
  readonly rule: R
  readonly kind?: string
}

/** A rule as the schema's listing has it: whose, what it reads or makes, and the kind it makes, if it's a module's. */
export interface RuleListing {
  readonly owner: string
  readonly describes: string
  readonly kind?: string
}

/** Rules as the schema's listing has them. */
export const listed = <R extends { readonly describes: string }>(declared: readonly Declared<R>[]): RuleListing[] =>
  declared.map(({ owner, rule, kind }) => ({ owner, describes: rule.describes, ...(kind === undefined ? {} : { kind }) }))

/** The rules declared, in the order they're tried, by who declared them (the core's last). */
const rules: Declared<LexRule>[] = []

/** The core's name as an owner, whose rules are tried after every module's. */
export const LEXER_CORE = 'core'

/** Declare rules (a module's are tried before the core's, in the order they're declared), and the kind a module's make. */
export function declareLexRules(owner: string, declared: readonly LexRule[], kind?: string): void {
  const at = owner === LEXER_CORE ? rules.length : rules.findIndex((r) => r.owner === LEXER_CORE)
  rules.splice(at < 0 ? rules.length : at, 0, ...declared.map((rule) => ({ owner, rule, kind })))
  lexed.clear()
  parsedAfterCache.clear()
}

/** Every rule declared, with its owner, in the order they're tried (for the schema's listing). */
export const declaredLexRules = () => listed(rules)

/**
 * A parse rule: nodes made of what's read. It's given the parts of a span, and
 * of each call in it (the call's own parts: what's called, its brackets, its
 * arguments), innermost first, and gives them back with its nodes made (or a
 * module's opaque token, of the text of what it takes: the series' settings).
 * It makes the same parts again from parts it already made: a call's are given
 * to it as they are.
 */
export interface ParseRule {
  /** What it makes, for the schema's listing: `a call: what's called, its brackets and its arguments`. */
  readonly describes: string
  parse(parts: readonly Part[], context: ParseContext): readonly Part[]
  /** Given a span's parts only, not each call's in it: the calls rule's (a call's parts are its own already, made by it). */
  readonly spanOnly?: boolean
}

/** What a parse rule knows of the span it's given: whether it starts as the name being assigned (a line's, `@tuple(r:3, theta:deg) = …`). */
export interface ParseContext {
  readonly lhs: boolean
}

/** The parse rules declared, in the order they're applied, by who declared them (the core's first). */
const parseRules: Declared<ParseRule>[] = []

/** Declare parse rules (the core's are applied first; a module's after them, in the order they're declared), and the kind a module's make. */
export function declareParseRules(owner: string, declared: readonly ParseRule[], kind?: string): void {
  const at = owner === LEXER_CORE ? parseRules.findIndex((r) => r.owner !== LEXER_CORE) : -1
  parseRules.splice(at < 0 ? parseRules.length : at, 0, ...declared.map((rule) => ({ owner, rule, kind })))
  lexed.clear()
  parsedAfterCache.clear()
}

/** Every parse rule declared, with its owner, in the order they're applied (for the schema's listing). */
export const declaredParseRules = () => listed(parseRules)

/** Parts with each parse rule applied in turn, to each call's parts (innermost first), then to theirs. */
function parsed(parts: readonly Part[], context: ParseContext): Part[] {
  let out: readonly Part[] = parts
  for (const { rule } of parseRules) out = parsedBy(rule, out, context)
  return [...out]
}

/** Parts with one parse rule applied: to each call's in them first, then to them. */
function parsedBy(rule: ParseRule, parts: readonly Part[], context: ParseContext): readonly Part[] {
  if (rule.spanOnly) return rule.parse(parts, context)
  // (A call's parts are given to a rule after the call's made, so whether they're the name being assigned is its own concern.)
  const inner = parts.map((p) => (isToken(p) || !isCallKind(p.kind) ? p : node(p.kind, parsedBy(rule, p.parts, NOT_LHS))))
  return rule.parse(inner, context)
}

const NOT_LHS: ParseContext = { lhs: false }

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export const token = (t: string, text: string): Token => Object.freeze({ t, text })
export const node = (kind: string, parts: readonly Part[]): SyntaxNode => Object.freeze({ kind, parts: Object.freeze([...parts]) })
const one = (part: Part, length: number): Lexed => ({ parts: [part], length })

/** A value at a position. */
const VALUE_AT = regex(VALUE_IN_TEXT, 'y')

/** A value not closed at a position, running to the end of the text. */
const OPEN_VALUE_AT = regex(OPEN_VALUE_IN_TEXT, 'y')

/**
 * A value at a position in text, `{{V:4 to mL}}`, as a node (its braces, and
 * its expression's tokens between them), if there's one; or one not closed,
 * `{{c_` to the end of the text, as an openValue node (its `{{` and its
 * expression so far: the editor's, as it's typed).
 */
export function valueAt(text: string, pos: number): { node: SyntaxNode; length: number } | undefined {
  VALUE_AT.lastIndex = pos
  const m = VALUE_AT.exec(text)
  if (m) {
    const value = node(NODE_KIND.value, [
      token(TOKEN_KIND.delimiter, VALUE_BRACES.open), ...lexExpression(m.groups!.value), token(TOKEN_KIND.delimiter, VALUE_BRACES.close),
    ])
    return { node: value, length: m[0].length }
  }
  OPEN_VALUE_AT.lastIndex = pos
  const open = OPEN_VALUE_AT.exec(text)
  if (!open) return undefined
  return { node: node(NODE_KIND.openValue, [token(TOKEN_KIND.delimiter, VALUE_BRACES.open), ...lexExpression(open.groups!.value)]), length: open[0].length }
}

/** A builtin called in text at a position, up to its opening bracket. */
const CALL_AT = regex(CALL_IN_TEXT, 'y')

/**
 * A builtin called in text at a position, written bare (`@name(L)`,
 * `@show.only.name.val { F }`), as an inlineCall node of its expression's
 * tokens, if there's one: an `@` starting a word (not after a letter, a digit
 * or `_`: `a@b.org` is words), its name and path, then its bracket, to where
 * that closes (none if it never does: it's words as typed).
 */
export function callAt(text: string, pos: number): { node: SyntaxNode; length: number } | undefined {
  if (pos > 0 && NAME_CHAR_RE.test(text[pos - 1])) return undefined
  CALL_AT.lastIndex = pos
  const head = CALL_AT.exec(text)
  if (!head) return undefined
  const end = closingAt(text, pos + head[0].length - 1)
  if (end === undefined) return undefined
  const typed = text.slice(pos, end + 1)
  return { node: node(NODE_KIND.inlineCall, lexExpression(typed)), length: typed.length }
}

/** Where the bracket at a position closes (its pair, the brackets in between paired too); none if it doesn't. */
function closingAt(text: string, open: number): number | undefined {
  const closers: string[] = []
  for (let i = open; i < text.length; i++) {
    const pair = BRACKET_PAIRS.find((b) => b.open === text[i])
    if (pair) closers.push(pair.close)
    else if (CLOSING_BRACKETS.has(text[i])) {
      if (text[i] !== closers.pop()) return undefined
      if (!closers.length) return i
    }
  }
  return undefined
}

/**
 * Text that holds values (inline maths's LaTeX, a label's words), as its
 * parts: each value a value node, with `calls` a builtin called there an
 * inlineCall node, and the rest tokens of a kind (principle 7: `{{` is a value
 * wherever text is, and so is a call). (A label's calls are its words in the
 * line's tree, read as text where it's drawn: a call in a calculation's line
 * would be the line's own.)
 */
export function withValueNodes(text: string, kind: string, calls = false): Part[] {
  const parts: Part[] = []
  let from = 0
  for (let pos = 0; pos < text.length;) {
    const value = text.startsWith(VALUE_BRACES.open, pos) ? valueAt(text, pos) : calls && text[pos] === SIGIL ? callAt(text, pos) : undefined
    if (!value) {
      pos++
      continue
    }
    if (pos > from) parts.push(token(kind, text.slice(from, pos)))
    parts.push(value.node)
    pos += value.length
    from = pos
  }
  if (text.length > from) parts.push(token(kind, text.slice(from)))
  return parts
}

/** A label in quotes not closed, `"Moles in {{V`, as a node: its quote, and its words and values so far. */
const openStringNode = (typed: string): SyntaxNode => node(NODE_KIND.openString, [
  token(TOKEN_KIND.delimiter, QUOTE), ...withValueNodes(typed.slice(QUOTE.length), TOKEN_KIND.string),
])

/** A label in quotes, `"Moles of {Na^+} in {{V}}"`, as a node: its quotes, and between them its words and the values in them. */
const stringNode = (typed: string): SyntaxNode => node(NODE_KIND.string, [
  token(TOKEN_KIND.delimiter, QUOTE), ...withValueNodes(typed.slice(QUOTE.length, -QUOTE.length), TOKEN_KIND.string), token(TOKEN_KIND.delimiter, QUOTE),
])

/** An expression's text read into parts: tokens, and nodes (a quantity, a call, a module's). */
export function lexExpression(text: string): readonly Part[] {
  const cached = lexed.get(text)
  if (cached) return cached
  // (A span from the start is the line's: until its first `=`, the name being assigned. A vector's values aren't.)
  const span: ReadSpan = (start, end) => readSpan(text, start, end, start === 0, span)
  const parts = Object.freeze(span(0, text.length))
  // (Oldest first out: a Map keeps the order its keys were added.)
  if (lexed.size >= LEXED_CACHE_SIZE) lexed.delete(lexed.keys().next().value!)
  lexed.set(text, parts)
  return parts
}

/**
 * Expressions read, by their text: what's read depends on the text and the
 * rules alone, and the engine reads a line's text more than once as it works it
 * out (its shape, its numbers, what it writes for mathjs). Emptied when a rule
 * is declared.
 */
const lexed = new Map<string, readonly Part[]>()

/** How many expressions are kept read (as many as the tree keeps lines: lines.ts). */
const LEXED_CACHE_SIZE = 20_000

/** Whether a rule read something (`read` at `pos`), and kept within the span it was given, which ends at `end`. */
const withinSpan = (read: Lexed | undefined, pos: number, end: number): read is Lexed =>
  !!read && read.length > 0 && pos + read.length <= end

/**
 * What the first rule to read something at `pos` reads, within the span (one
 * that reads past it is passed over, as if it read nothing). Each rule is tried
 * only until one does: a rule reading a call or a vector reads what's inside it,
 * so trying every rule at every part read the insides of a nested one again for each.
 */
function firstRead(tried: readonly { rule: LexRule }[], pos: number, state: LexState, span: ReadSpan): Lexed | undefined {
  for (const { rule } of tried) {
    const read = rule.read(pos, state, span)
    if (withinSpan(read, pos, state.end)) return read
  }
  return undefined
}

/** A call being read: where its arguments end (at its `)`, or the span's end if it's open). */
interface OpenCall {
  readonly end: number
  readonly closed: boolean
}

/** Where a call's callee is, before the `(` at `open` in parts: a name or an @ name, with at most spaces between; -1 if the `(` isn't a call's. */
function calleeBefore(parts: readonly Part[], open: number): number {
  let at = open - 1
  if (isTokenOf(parts[at], TOKEN_KIND.space)) at--
  return isTokenOf(parts[at], TOKEN_KIND.word) || isBuiltinPart(parts[at]) ? at : -1
}

/**
 * A span read: its tokens, by the rules (readAtoms), then its nodes made, by
 * the parse rules (its units, then its calls, withCalls, then the modules').
 * `lhs`: whether the span starts as the name being assigned (a line's).
 */
function readSpan(text: string, start: number, end: number, lhs: boolean, span: ReadSpan): Part[] {
  return parsed(readAtoms(text, start, end, [], span), { lhs })
}

/**
 * A span's tokens, by the rules, before the parse rules make its nodes. While a
 * call's arguments are read, the rules are told that they end at its `)`
 * (`LexState.end`); the call is made a node afterwards, from its tokens.
 * `carried`: the calls a line carries on, opened on a line before it,
 * outermost first, each with where it ends on this line (readAfter).
 */
function readAtoms(text: string, start: number, end: number, carried: readonly OpenCall[], span: ReadSpan): Part[] {
  const parts: Part[] = []
  const calls: OpenCall[] = [...carried]
  for (let pos = start; ;) {
    const inCall = calls.at(-1)
    const spanEnd = inCall?.end ?? end
    if (pos >= spanEnd) {
      if (!inCall) break
      // The end of a call's arguments: its `)`, or (an open call's) the end of the span around it.
      calls.pop()
      if (inCall.closed) {
        parts.push(token(TOKEN_KIND.delimiter, CLOSE))
        pos += CLOSE.length
      }
      continue
    }
    const state: LexState = { text, end: spanEnd }
    // (A rule's reading counts only within the span: a `{species}` read inside a
    // call's brackets can't take the call's `)` and what's after it, which the
    // span after the call would then read again: `h({)}`.)
    const read = firstRead(rules, pos, state, span) ?? one(token(TOKEN_KIND.unknown, text[pos]), 1)
    parts.push(...read.parts)
    const opened = read.parts.length === 1 && isTokenOf(read.parts[0], TOKEN_KIND.delimiter, OPEN) ? calleeBefore(parts, parts.length - 1) : -1
    pos += read.length
    if (opened >= 0) {
      const close = closingBracket(text, pos - OPEN.length, spanEnd)
      calls.push({ end: close < 0 ? spanEnd : close, closed: close >= 0 })
    }
  }
  return parts
}

/**
 * Parts with each call made a node: what's called (a name, an @ name), the
 * spaces after it, its `(`, its arguments and its `)`; or, if nothing closes
 * its `(`, an open call, its arguments running to the end (a call carried on
 * over the lines after it, or half typed).
 */
function withCalls(parts: readonly Part[]): Part[] {
  const out: Part[] = []
  // Each `(` not closed yet: where its call's head starts in out (-1 for a group's bracket).
  const opens: number[] = []
  for (const p of parts) {
    out.push(p)
    if (isTokenOf(p, TOKEN_KIND.delimiter, OPEN)) opens.push(calleeBefore(out, out.length - 1))
    else if (isTokenOf(p, TOKEN_KIND.delimiter, CLOSE) && opens.length) {
      const head = opens.pop()!
      if (head >= 0) out.splice(head, out.length - head, node(NODE_KIND.call, out.slice(head)))
    }
  }
  while (opens.length) {
    const head = opens.pop()!
    if (head >= 0) out.splice(head, out.length - head, node(NODE_KIND.openCall, out.slice(head)))
  }
  return out
}

/**
 * What's said on a line carrying on a continued line, `text`, read as the rest
 * of it: scanned alone (its tokens don't depend on the lines before it), then
 * parsed after what the lines before it carry (carriedParts), and the parts
 * that fall on this line. So a continuation line's nodes are the ones it has
 * when the lines are joined, as the engine works them out: in `@table(` then
 * `x;` then `rows 2-3`, `rows 2-3` is the table's settings, and `x` one of its
 * arguments; in `m = 2.0` then `kg`, `kg` is a unit. What a line leaves open
 * (a `"`, a species' `{`, a vector's `<`) a later line doesn't close: each is
 * written on one line.
 */
export function readAfter(carried: readonly Part[], text: string): readonly Part[] {
  return partsFrom(parsedAfter(carried, text), carried.map(partText).join('').length + CARRIED_JOIN.length)
}

/**
 * What the lines a line carries on carry, and the line, parsed as one (with
 * a space between them, as a statement's lines are joined): the line's
 * tokens read alone, its `)`s that close a call the carried parts left open
 * ending that call's arguments for the rules, as on one line.
 */
export function parsedAfter(carried: readonly Part[], text: string): readonly Part[] {
  const key = JSON.stringify(carried) + KEY_JOIN + text
  const cached = parsedAfterCache.get(key)
  if (cached) return cached
  // The round brackets the carried parts leave open, innermost last, each closed by this line's next unmatched `)`.
  const open: boolean[] = []
  for (const [i, p] of carried.entries()) {
    if (isTokenOf(p, TOKEN_KIND.delimiter, OPEN)) open.push(calleeBefore(carried, i) >= 0)
    else if (isTokenOf(p, TOKEN_KIND.delimiter, CLOSE)) open.pop()
  }
  const scanned = scan(text)
  const closes: number[] = []
  for (let i = text.indexOf(CLOSE); i >= 0; i = text.indexOf(CLOSE, i + 1)) if (!scanned.inString(i) && scanned.opening(i) < 0) closes.push(i)
  const calls: OpenCall[] = open
    .map((call, depth) => ({ call, close: closes[open.length - 1 - depth] }))
    .flatMap(({ call, close }) => (call ? [{ end: close ?? text.length, closed: close !== undefined }] : []))
  const span: ReadSpan = (start, end) => readSpan(text, start, end, false, span)
  const atoms = readAtoms(text, 0, text.length, calls, span)
  const parts = Object.freeze(parsed([...carried, token(TOKEN_KIND.space, CARRIED_JOIN), ...atoms], { lhs: true }))
  if (parsedAfterCache.size >= LEXED_CACHE_SIZE) parsedAfterCache.delete(parsedAfterCache.keys().next().value!)
  parsedAfterCache.set(key, parts)
  return parts
}

/** Lines parsed after what's carried (parsedAfter), by both: a line is read more than once. Emptied when a rule is declared. */
const parsedAfterCache = new Map<string, readonly Part[]>()

/** Between what's carried and a line, in parsedAfter's key: a character neither can have. */
const KEY_JOIN = '\u0000'

/**
 * Where reading can start again within a span, the same as before: at a `,` or
 * `;` between its parts (each read whole, a call's settings after `;` too, made
 * one token by the series' parse rule), kept with what's after it, so what's
 * read before it doesn't matter.
 */
const RESTARTS: ReadonlySet<string> = new Set([SEPARATOR, ROW_SEPARATOR])

/**
 * The few parts that leave the parser where `parts` (a continued line's, read
 * so far) does, for parsing the line after it (parsedAfter): so a line
 * carrying on a continued line is parsed after these, not after everything
 * the lines before it said, which made reading a long continued line (a
 * series of 800 values, one a line) take time growing with the square of its
 * length. The parser's state, carried as parts: not text read again.
 *
 * What parsing the next line depends on is the span it's in (each call still
 * open, by its callee: a parse rule reads what's in a call by what it calls,
 * the series' settings), whether it's still the name being assigned (before the
 * `=`: ParseContext.lhs, for a unit after a name's `:`), and what was read
 * last (a value a unit on the next line goes with). So it's each open call's
 * head (`@plot(`), then, in the innermost span, what's said since its last `,`
 * or `;` (with it); each after an `=` where one had been read before it in
 * its span. readAfter(carriedParts(said), text) reads as the lines joined do.
 */
export function carriedParts(parts: readonly Part[]): readonly Part[] {
  const pieces: Part[] = []
  let level = parts
  let lhsAtStart = true
  const assigned = [token(TOKEN_KIND.delimiter, ASSIGN), token(TOKEN_KIND.space, CARRIED_JOIN)]
  for (;;) {
    // This span's parts, with whether it's still the name being assigned before each.
    let lhs = lhsAtStart
    const lhsBefore: boolean[] = []
    let last = -1
    for (const [i, p] of level.entries()) {
      lhsBefore.push(lhs)
      if (isTokenOf(p, TOKEN_KIND.space)) continue
      last = i
      if (isTokenOf(p, TOKEN_KIND.delimiter, ASSIGN)) lhs = false
    }
    const flipped = (at: number) => (lhsAtStart && !lhsBefore[at] ? assigned : [])
    const final = level[last]
    // Still in a call that's open: its head, then on into its arguments.
    if (final && !isToken(final) && final.kind === NODE_KIND.openCall) {
      const open = final.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, OPEN))
      pieces.push(...flipped(last), ...final.parts.slice(0, open + 1))
      level = final.parts.slice(open + 1)
      lhsAtStart = lhsBefore[last]
      continue
    }
    // The innermost span: what's said since its last `,` or `;`, with it.
    let from = 0
    for (let i = level.length - 1; i >= 0; i--) {
      if (RESTARTS.has((level[i] as Token).text) && isTokenOf(level[i], TOKEN_KIND.delimiter)) {
        from = i
        break
      }
    }
    return Object.freeze(from < level.length ? [...pieces, ...flipped(from), ...level.slice(from)] : pieces)
  }
}

/** Parts from a place in their text on: those after it whole, a node it falls in by its parts from there, a token it falls in from there. */
function partsFrom(parts: readonly Part[], from: number): Part[] {
  const out: Part[] = []
  let at = 0
  for (const p of parts) {
    const text = partText(p)
    const end = at + text.length
    if (end > from) {
      if (at >= from) out.push(p)
      else if (isToken(p)) out.push(token(p.t, text.slice(from - at)))
      else out.push(...partsFrom(p.parts, from - at))
    }
    at = end
  }
  return out
}

/** The text of a part (a token's, or a node's tokens joined; codec.ts's textOf keeps it with the node). */
export const partText = (part: Part): string => (isToken(part) ? part.text : part.parts.map(partText).join(''))

/** Whether a part is a token of this kind (and this text, if given). */
export const isTokenOf = (part: Part | undefined, t: string, text?: string): boolean =>
  !!part && isToken(part) && part.t === t && (text === undefined || part.text === text)

/** The index of the bracket closing the one opened at `open` (-1 if none does, before `end`). */
export function closingBracket(text: string, open: number, end: number): number {
  const close = scan(text).closing(open)
  return close < end ? close : -1
}

/**
 * A unit at a position, as MathScribe reads one after a number or `to`: one or
 * more of mathjs's units, joined by `*`, `/` or `·`, each with a power
 * (`m/s^2`, `kg*m^2`); and, after `to` (`spaced`), by spaces too, as mathjs
 * reads a conversion's unit (`to N m`, newton metres; after a number a space
 * ends it: `1/2 m v^2`). A group in brackets after a joiner is part of it when
 * all that's inside is a unit, read as after `to` (`J/(g*celsius)`, `J/(mol K)`);
 * one with anything else in it is maths (`m/(2 s)`). Its length, or 0 if there isn't one.
 */
export function unitAt(text: string, pos: number, spaced = false): number {
  FIRST_UNIT.lastIndex = pos
  const first = FIRST_UNIT.exec(text)
  // (FIRST_UNIT takes spaces before the unit: a unit here starts at pos. A word of the language's own isn't a unit
  // straight after a number, though mathjs has one by its name: `2.0 pm 0.1` is an uncertainty, not picometres.)
  if (!first || first.index !== pos || first[0] !== first[1] || !isUnitName(first[1]) || KEYWORD.has(first[1])) return 0
  let end = FIRST_UNIT.lastIndex
  const power = () => {
    POWER.lastIndex = end
    if (POWER.exec(text)) end = POWER.lastIndex
  }
  power()
  for (;;) {
    const group = unitGroupAt(text, end)
    if (group) {
      if (!isWholeUnit(group.inner)) break
      end = group.end
      power()
      continue
    }
    const next = nextUnit(text, end, spaced)
    // (After a space, a word of the language's own ends it, though mathjs has a unit by its name: `to m in cm`.)
    if (!next || (next.joiner.trim() === '' && KEYWORDS.has(next.name))) break
    end = next.end
    power()
  }
  return end - pos
}

/** Whether all of a bracketed group's text (but spaces at its end) is a unit. */
function isWholeUnit(inner: string): boolean {
  const length = unitAt(inner, 0, true)
  return length > 0 && length === inner.trimEnd().length
}

/**
 * A unit's text (unitAt's) as a unit node of its atoms: its words, its
 * powers' numbers, its spaces, and each mark between them (`*`, `/`, `·`, `^`,
 * a bracket, a power's `-`): `kg*m/s^2` → `kg` `*` `m` `/` `s` `^` `2`.
 */
function unitNode(text: string): SyntaxNode {
  const parts: Part[] = []
  for (let pos = 0; pos < text.length;) {
    const spaces = spacesAt(text, pos)
    const word = spaces ? undefined : sticky(UNIT_WORD_AT, text, pos)
    const number = spaces || word ? undefined : sticky(NUMBER_AT, text, pos)
    const atom = spaces ? token(TOKEN_KIND.space, text.slice(pos, pos + spaces))
      : word ? token(TOKEN_KIND.word, word)
        : number ? token(TOKEN_KIND.number, number)
          : token(TOKEN_KIND.delimiter, text[pos])
    parts.push(atom)
    pos += atom.text.length
  }
  return node(NODE_KIND.unit, parts)
}

/**
 * An `@` name's text (`@chem.mm.Na`) and its precision's (`:4`, or ''), as a
 * builtin node of their atoms: its `@`, its path's words and the dots between
 * them, and a precision node of its `:` and its number or word.
 */
function builtinNode(name: string, precision: string): SyntaxNode {
  const parts: Part[] = [token(TOKEN_KIND.sigil, SIGIL)]
  for (let pos = SIGIL.length; pos < name.length;) {
    const word = sticky(NAME_AT, name, pos)
    const atom = word ? token(TOKEN_KIND.word, word) : token(TOKEN_KIND.delimiter, name[pos])
    parts.push(atom)
    pos += atom.text.length
  }
  if (precision) {
    const value = precision.slice(SETTING_MARK.length)
    const kind = sticky(NUMBER_AT, value, 0) === value ? TOKEN_KIND.number : TOKEN_KIND.word
    parts.push(node(NODE_KIND.precision, [token(TOKEN_KIND.delimiter, SETTING_MARK), token(kind, value)]))
  }
  return node(NODE_KIND.builtin, parts)
}

/** A unit's word at a position: `kg`, `µm`. */
const UNIT_WORD_AT = regex(UNIT_WORD, 'y')

/** Spaces and tabs at a position: their length. */
const spacesAt = (text: string, pos: number) => LEADING_SPACES.exec(text.slice(pos))![0].length


/**
 * A unit at a position (after spaces, if any): its parts (the spaces, and its
 * unit node), and how much of the text they take. Undefined if there's no unit
 * there. (What a module reads as part of a quantity after its unit, a species,
 * a parse rule adds.)
 */
export function unitPartsAt(text: string, pos: number, end = text.length): Lexed | undefined {
  const gap = spacesAt(text, pos)
  const start = pos + gap
  const unit = start < end ? unitAt(text, start) : 0
  if (!unit) return undefined
  const parts: Part[] = [...(gap ? [token(TOKEN_KIND.space, text.slice(pos, start))] : []), unitNode(text.slice(start, start + unit))]
  return { parts, length: gap + unit }
}

/** Whether a call's `(` follows a callee that ends at `at`, after spaces or not. */
const callFollows = (text: string, at: number): boolean => text[at + spacesAt(text, at)] === OPEN

/**
 * A match of a sticky pattern (one made with the `y` flag, once) at a position,
 * or undefined. (Making the pattern at each call cost a pattern compiled at nearly
 * every part read.)
 */
function sticky(pattern: RegExp, text: string, pos: number): string | undefined {
  pattern.lastIndex = pos
  return pattern.exec(text)?.[0]
}

/** The flag that makes a pattern match only where it's told to start (its lastIndex): `y`. */
const STICKY = 'y'
/** A name at a position: MathScribe's names, as mathjs reads symbols (letters, Greek too, digits and _ after the first). */
const NAME_AT = regex(NAME, STICKY)
/** A name after `@`, and its members after dots: `@chem.mm.Na`, `@tuple`. */
const BUILTIN_AT = regex(src`${SIGIL}${DOTTED_NAME}`, STICKY)
/** A constant's precision after its name: `@c:4`, `@c:exact`. */
const PRECISION_AT = regex(CONSTANT_PRECISION, STICKY)
/** Words with a meaning of their own: mathjs's named delimiters, MathScribe's keywords, and `delta F`. */
const KEYWORDS: ReadonlySet<string> = new Set<string>([...MATHJS_NAMED_DELIMITERS, ...KEYWORD.words, ...UNCERTAINTY_WORDS])
/** A word ends here (no more name characters after it). */
const WORD_END = regex(src`(?!${NAME_CHAR})`, STICKY)

const isWordEnd = (text: string, at: number) => {
  WORD_END.lastIndex = at
  return WORD_END.test(text)
}

/** The core's rules, in the order they're tried. */
const CORE_RULES: LexRule[] = [
  {
    describes: 'spaces and tabs',
    read: (pos, { text }) => {
      const n = spacesAt(text, pos)
      return n ? one(token(TOKEN_KIND.space, text.slice(pos, pos + n)), n) : undefined
    },
  },
  {
    describes: 'a label in quotes, as a node: its quotes, its words, and the values in them: "Moles of {Na^+} in {{V}}"',
    read: (pos, { text }) => {
      const length = stringAt(text, pos)
      if (length) return one(stringNode(text.slice(pos, pos + length)), length)
      // (One not closed, `"Moles in {{V` as it's typed: its words and values so far, to the end of the line.)
      return text.startsWith(QUOTE, pos) ? one(openStringNode(text.slice(pos)), text.length - pos) : undefined
    },
  },
  {
    describes: 'a number, as mathjs reads one (with a unit after it, the parse rules make a quantity: 5.00 g)',
    read: (pos, state) => {
      // (Not the end of a name: x1 is one name.)
      if (pos > 0 && NAME_CHAR_RE.test(state.text[pos - 1])) return undefined
      NUMBER_AT.lastIndex = pos
      const m = NUMBER_AT.exec(state.text)
      if (!m) return undefined
      return one(token(TOKEN_KIND.number, m[0]), m[0].length)
    },
  },
  {
    describes: 'an @ name: a built-in constant (@c), or a call to a built-in function (@chem.total(…))',
    read: (pos, state) => {
      const s = sticky(BUILTIN_AT, state.text, pos)
      if (!s) return undefined
      // (Called, `@chem.total(…)`, it's the callee alone: the call is made of its tokens, withCalls.)
      if (callFollows(state.text, pos + s.length)) return one(builtinNode(s, ''), s.length)
      // A constant, with its precision: `@c:4`.
      const precision = sticky(PRECISION_AT, state.text, pos + s.length) ?? ''
      return one(builtinNode(s, precision), s.length + precision.length)
    },
  },
  {
    describes: 'a word: a keyword (to, mod, pm, return, …), or a name (a callee too: f in f(x); a unit’s, once the parse rules make it one)',
    read: (pos, state) => {
      if (pos > 0 && NAME_CHAR_RE.test(state.text[pos - 1])) return undefined
      const word = sticky(NAME_AT, state.text, pos)
      if (!word) return undefined
      if (KEYWORDS.has(word) && isWordEnd(state.text, pos + word.length)) return one(token(TOKEN_KIND.keyword, word), word.length)
      return one(token(TOKEN_KIND.word, word), word.length)
    },
  },
  {
    describes: 'a delimiter, as mathjs reads them: an operator, a bracket, a separator',
    read: (pos, { text }) => {
      const d = MATHJS_DELIMITERS.find((m) => text.startsWith(m, pos))
      return d ? one(token(TOKEN_KIND.delimiter, d), d.length) : undefined
    },
  },
]

declareLexRules(LEXER_CORE, CORE_RULES)

/** The core's parse rules, in the order they're applied: calls, first. */
const CORE_PARSE_RULES: ParseRule[] = [
  { describes: 'a unit: after a value (a quantity: 5.00 g, <3.0, 4.0> N), after `to`, or after a `:` on the name being assigned (phi:3:deg)', parse: (parts, { lhs }) => withUnits(parts, lhs) },
  { describes: 'a call: what’s called, its brackets and its arguments (an open call, if nothing closes it)', parse: withCalls, spanOnly: true },
]

/** Parts' text, and where each starts in it (and where the last ends). */
function placed(parts: readonly Part[]): { text: string; starts: number[] } {
  const starts: number[] = []
  let at = 0
  for (const p of parts) {
    starts.push(at)
    at += partText(p).length
  }
  starts.push(at)
  return { text: parts.map(partText).join(''), starts }
}

/**
 * The unit after the part at `i` (spaces before it, or none), as unitAt reads
 * one from the parts' text: its parts, and the index of the last part it's
 * made of; undefined if there's none, or it doesn't end between parts.
 */
function unitAfter(i: number, { text, starts }: { text: string; starts: number[] }): { parts: readonly Part[]; last: number } | undefined {
  const unit = unitPartsAt(text, starts[i + 1])
  const last = unit ? starts.indexOf(starts[i + 1] + unit.length) - 1 : -1
  return unit && last > i ? { parts: unit.parts, last } : undefined
}

/**
 * Parts with the unit after each part that `takes` one made a node, after it
 * (not a quantity): a module's, the series' `[1, 2] s`, a unit its list's
 * values share. `takes` is given each part, and the parts before it, as made.
 */
export function withUnitsAfter(parts: readonly Part[], takes: (part: Part, before: readonly Part[]) => boolean): Part[] {
  const at = placed(parts)
  const out: Part[] = []
  for (let i = 0; i < parts.length; i++) {
    const unit = takes(parts[i], out) ? unitAfter(i, at) : undefined
    out.push(parts[i], ...(unit?.parts ?? []))
    if (unit) i = unit.last
  }
  return out
}

/** The signs a bracketed value can have before its number: `(-2.0 pm 0.1)`. */
const SIGNS: readonly string[] = [SIGN.minus, SIGN.plus]

/**
 * A bracketed value with its uncertainty, as the lexer reads one (its tokens,
 * the brackets too): a number, signed or not, `pm`, and a number or a
 * percentage of the value (`5%`), spaces between them or not. Its value's
 * parts (the sign with its number, as typed), the uncertainty's number, and
 * whether it's relative; undefined for any other parts. A unit after one
 * makes it a quantity, `(2.0 pm 0.1) kg` (withUnits).
 */
export function bracketedUncertainty(parts: readonly Part[]): { value: readonly Part[]; uncertainty: Part; relative: boolean } | undefined {
  if (!isTokenOf(parts[0], TOKEN_KIND.delimiter, OPEN) || !isTokenOf(parts.at(-1), TOKEN_KIND.delimiter, CLOSE)) return undefined
  const inside = parts.slice(1, -1)
  if (!inside.every(isToken)) return undefined
  const said = inside.filter((p) => p.t !== TOKEN_KIND.space)
  const signed = said[0]?.t === TOKEN_KIND.delimiter && SIGNS.includes(said[0].text) ? 1 : 0
  const [number, pm, uncertainty, ...rest] = said.slice(signed)
  const isNumber = (p: Part | undefined) => isTokenOf(p, TOKEN_KIND.number)
  if (!isNumber(number) || !isTokenOf(pm, TOKEN_KIND.keyword, KEYWORD.pm) || !isNumber(uncertainty)) return undefined
  const relative = rest.length === 1 && isTokenOf(rest[0], TOKEN_KIND.delimiter, RELATIVE_MARK)
  if (rest.length && !relative) return undefined
  return { value: inside.slice(inside.indexOf(said[0]), inside.indexOf(number) + 1), uncertainty, relative }
}

/** The index of the `)` closing the `(` at `open` in parts, with no bracket between them; -1 if there's none. */
function closeAfter(parts: readonly Part[], open: number): number {
  for (let i = open + 1; i < parts.length; i++) {
    if (isTokenOf(parts[i], TOKEN_KIND.delimiter, CLOSE)) return i
    if (isTokenOf(parts[i], TOKEN_KIND.delimiter, OPEN)) return -1
  }
  return -1
}

/**
 * The quantity a bracketed value with its uncertainty and a unit after it make,
 * from the `(` at `i` (not a call's: `out`, the parts made before it), its
 * group then its unit, `(2.0 pm 0.1) kg`, and the index of its last part;
 * undefined if there's none there.
 */
function bracketedQuantity(parts: readonly Part[], i: number, out: readonly Part[], at: { text: string; starts: number[] }): { quantity: SyntaxNode; last: number } | undefined {
  if (!isTokenOf(parts[i], TOKEN_KIND.delimiter, OPEN) || calleeBefore(out, out.length) >= 0) return undefined
  const close = closeAfter(parts, i)
  const group = close > i ? parts.slice(i, close + 1) : []
  const unit = bracketedUncertainty(group) ? unitAfter(close, at) : undefined
  return unit && { quantity: node(NODE_KIND.quantity, [node(NODE_KIND.group, group), ...unit.parts]), last: unit.last }
}

/** Whether a part is a value a unit after makes a quantity: a number, or a module's value (isValueKind: a vector). */
const takesUnit = (part: Part): boolean => (isToken(part) ? part.t === TOKEN_KIND.number : isValueKind(part.kind))

/**
 * Parts with their units made nodes, as unitAt reads one from the text from
 * where it can start: after a value (a number, a module's: with it, a
 * quantity, `5.00 g`, `<3.0, 4.0> N`, a space between them or not; and
 * after a bracketed value with its uncertainty, `(2.0 pm 0.1) kg`, the
 * quantity of its group: bracketedUncertainty), after
 * `to` (spaced: `to N m`), and after a `:` on the name being assigned
 * (`phi:3:deg = …`: `lhs`, until the span's first `=`, and in a call's
 * brackets as it is before them). A unit is made only of whole parts.
 */
function withUnits(parts: readonly Part[], startLhs: boolean): Part[] {
  const at = placed(parts)
  const { text, starts } = at
  const out: Part[] = []
  // Each bracket open: whether it's a call's, and whether it was the name being assigned before it.
  const brackets: { call: boolean; lhs: boolean }[] = []
  let lhs = startLhs
  // The last part out that isn't a space.
  let prev: Part | undefined
  const push = (p: Part) => {
    out.push(p)
    if (!isTokenOf(p, TOKEN_KIND.space)) prev = p
  }
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    const bracket = bracketedQuantity(parts, i, out, at)
    if (bracket) {
      push(bracket.quantity)
      i = bracket.last
      continue
    }
    if (takesUnit(p)) {
      const unit = unitAfter(i, at)
      if (unit) {
        push(node(NODE_KIND.quantity, [p, ...unit.parts]))
        i = unit.last
        continue
      }
    } else if (!isTokenOf(p, TOKEN_KIND.space)) {
      const afterTo = isTokenOf(prev, TOKEN_KIND.keyword, KEYWORD.to)
      const setting = lhs && isTokenOf(prev, TOKEN_KIND.delimiter, SETTING_MARK)
      // (Not straight after a name's letters: `x1` is one name.)
      if ((afterTo || setting) && !(starts[i] > 0 && NAME_CHAR_RE.test(text[starts[i] - 1]))) {
        const length = unitAt(text, starts[i], afterTo)
        const last = length ? starts.indexOf(starts[i] + length) - 1 : -1
        if (last >= i) {
          push(unitNode(text.slice(starts[i], starts[i] + length)))
          i = last
          continue
        }
      }
    }
    push(p)
    if (isTokenOf(p, TOKEN_KIND.delimiter, ASSIGN)) lhs = false
    else if (isTokenOf(p, TOKEN_KIND.delimiter, OPEN)) brackets.push({ call: calleeBefore(out, out.length - 1) >= 0, lhs })
    else if (isTokenOf(p, TOKEN_KIND.delimiter, CLOSE)) {
      const bracket = brackets.pop()
      if (bracket?.call) lhs = bracket.lhs
    }
  }
  return out
}

declareParseRules(LEXER_CORE, CORE_PARSE_RULES)

/** The callee of a call node: its first token's text. */
export const calleeOf = (call: SyntaxNode): string => partText(call.parts[0])
