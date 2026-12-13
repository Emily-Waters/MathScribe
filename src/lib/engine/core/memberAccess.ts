/**
 * Names with a dot, `a.x_1`, `H2SO4.H.n`, and a series' members, `t[3]`, as
 * the inside names they stand for (a__x_1, t__3), read from the line's tokens (the lexer's, tree/lexer.ts), so what
 * a dot is (a member's, not a number's, not in a label) is the lexer's to say.
 */
import { lexExpression, node, token } from '../../tree/lexer.ts'
import { textOf } from '../../tree/codec.ts'
import { NODE_KIND, TOKEN_KIND, builtinPath, isBuiltinPart, isCallKind, isToken, type Part, type SyntaxNode, type Token } from '../../tree/nodes.ts'
import { isNameAt, tokensOf } from '../../tree/tokens.ts'
import { hasErrorNode } from '../../tree/problems.ts'
import { unreadExpression } from '../../tree/expressions.ts'
import type { LineInProgress } from './module.ts'
import { IS_DIGITS, MEMBER_DOT, MEMBER_INDEX, NAMESPACE, OPERATOR, ROUND_BRACKETS, SEPARATOR } from '../../syntax.ts'
import { JOIN, RESERVED_NAMESPACES, SLICE_COLON, type SliceSpec, memberName, seriesMemberName, sliceName } from '../../sheet/names.ts'

/** A token of a line, whether it's what a call calls (`f` in `f(x)`), whether it's a name (not a unit's word, `m` in `5 m`, or an `@` name's), and the node it's in. */
export interface LineToken {
  token: Token
  callee: boolean
  name: boolean
  parent?: SyntaxNode
}

/** A line's tokens in order, each node's in its place, each with whether it's what a call calls (its call's first part), and whether it's a name. */
export const lineTokens = (parts: readonly Part[]): LineToken[] =>
  tokensOf(parts).map((at) => ({ token: at.token, callee: at.index === 0 && !!at.parent && isCallKind(at.parent.kind), name: isNameAt(at), parent: at.parent }))

/** Whether a line's token is a name: a word, not a unit's (`m` in `5 m` is metres) or an `@` name's. */
const isName = (l: LineToken) => l.name

/**
 * The names a line's maths uses, as the tree reads them: its symbols, not a
 * unit (`5.52 V`, though there's a series V), a call's name, or a label. Of
 * its text, or of its parts as they're read already.
 */
export const symbolsIn = (said: string | readonly Part[]): string[] =>
  lineTokens(typeof said === 'string' ? lexExpression(said) : unreadExpression(said)).filter((l) => isName(l) && !l.callee).map((l) => l.token.text)

/** The names a line's maths calls, as the tree reads them: `f` and `sqrt` in `f(x) + sqrt(2)`. */
export const calleesIn = (text: string): string[] =>
  lineTokens(lexExpression(text)).filter((l) => isName(l) && l.callee).map((l) => l.token.text)

/**
 * The names a line passes whole to a call, as the tree reads them, with what each
 * call calls: `f(t, 2 * d)` → f is given t (and something that isn't a name).
 */
export function namesPassed(text: string): { callee: string; name: string }[] {
  const out: { callee: string; name: string }[] = []
  const visit = (parts: readonly Part[]) => {
    for (const p of parts) {
      if (isToken(p)) continue
      visit(p.parts)
      const [callee] = p.parts
      if (!isCallKind(p.kind) || !isToken(callee) || callee.t !== TOKEN_KIND.word) continue
      // Its arguments, between its brackets, split at each comma at their top level.
      const open = p.parts.findIndex((q) => isToken(q) && q.t === TOKEN_KIND.delimiter && q.text === ROUND_BRACKETS.open)
      let argument: Part[] = []
      const take = () => {
        const said = argument.filter((q) => !isToken(q) || q.t !== TOKEN_KIND.space)
        if (said.length === 1 && isToken(said[0]) && said[0].t === TOKEN_KIND.word) out.push({ callee: callee.text, name: said[0].text })
        argument = []
      }
      for (const q of p.parts.slice(open + 1, -1)) {
        if (isToken(q) && q.t === TOKEN_KIND.delimiter && q.text === SEPARATOR) take()
        else argument.push(q)
      }
      take()
    }
  }
  visit(lexExpression(text))
  return out
}

/** Whether a token is a member's dot. */
const isDot = (t: Token | undefined) => t?.t === TOKEN_KIND.delimiter && t.text === MEMBER_DOT

/** Whether a token is this bracket of a member's number, `[` or `]`. */
const isIndex = (t: Token | undefined, bracket: string) => t?.t === TOKEN_KIND.delimiter && t.text === bracket

/** A whole number, as a member's is written: t[3]. */
const WHOLE_NUMBER = IS_DIGITS

/**
 * What's in a series' brackets, from token `at` (after the `[`): one member's
 * number, `3`, or a slice, `2:4`, `2:10:2`, `::2`, `3:`, `:-2` (any part left
 * out; a bound below 0 counts from the end, `-1` the last member);
 * and where its `]` is. Undefined if it's anything else.
 */
function readIndex(tokens: readonly Token[], at: number): { at: number | SliceSpec; close: number } | undefined {
  const parts: (number | undefined)[] = []
  let current: number | undefined
  /** Whether the number being read has a minus before it. */
  let negative = false
  let i = at
  for (; i < tokens.length; i++) {
    const t = tokens[i]
    if (isIndex(t, MEMBER_INDEX.close)) break
    if (t.t === TOKEN_KIND.delimiter && t.text === OPERATOR.subtract && current === undefined && !negative) negative = true
    else if (t.t === TOKEN_KIND.number && WHOLE_NUMBER.test(t.text) && current === undefined) current = negative ? -Number(t.text) : Number(t.text)
    else if (t.t === TOKEN_KIND.delimiter && t.text === SLICE_COLON && parts.length < 2 && !(negative && current === undefined)) {
      parts.push(current)
      current = undefined
      negative = false
    } else if (t.t !== TOKEN_KIND.space) return undefined
  }
  if (i >= tokens.length || (negative && current === undefined)) return undefined
  parts.push(current)
  // (Only a slice's bounds count from the end: one member is by its number.)
  if (parts.length === 1) return parts[0] === undefined || parts[0] < 0 ? undefined : { at: parts[0], close: i }
  const [from, to, step] = parts
  // (Every 0th member is nothing to take, and a step goes forwards.)
  if (step !== undefined && step < 1) return undefined
  return { at: { from, to, step }, close: i }
}

/** A name and its members as its inside name, unless its namespace is one of MathScribe's own (`delta`): a, [x_1] → a__x_1. */
const insideName = (namespace: string, members: readonly string[]) =>
  (RESERVED_NAMESPACES.has(namespace) ? [namespace, ...members].join(MEMBER_DOT) : memberName(namespace, members.join(JOIN)))

/**
 * Text with each `a.x_1` as its inside name, a__x_1 (a member's member too:
 * H2SO4.H.n → H2SO4__H__n), each series' member, `t[3]`, as its, t__3
 * (a.x[3] → a__x__3; a statistic, `t.avg`, is a member like any other), and
 * each slice of a series, `t[2:4]`, as the series it is (t__slice_f2_t4, sliceName),
 * leaving labels in quotes alone. A built-in's dots are read the same way:
 * `@chem.mm.Na` → `@chem__mm__Na` (see constantKey, which takes either).
 */
export function expandDots(text: string): string {
  if (!text.includes(MEMBER_DOT) && !text.includes(MEMBER_INDEX.open)) return text
  return dotsInTokens(lineTokens(lexExpression(text))).map(textOf).join('')
}

/**
 * A run of tokens, each node's in its place, with each name and what's picked
 * from it after it (`a`, `.`, `x_1`, `[`, `3`, `]`) as its inside name, a word,
 * and each `@` name with dots as its (see expandDots); the rest as they are.
 */
function dotsInTokens(read: readonly LineToken[]): Part[] {
  const tokens = read.map((l) => l.token)
  const out: Part[] = []
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    if (isName(read[i])) {
      // A name, then each `.member`, `[3]` or `[2:4]` straight after it, in turn.
      let name = t.text
      let members: string[] = []
      const flush = () => {
        if (members.length) name = insideName(name, members)
        members = []
      }
      let end = i
      for (;;) {
        if (isDot(tokens[end + 1]) && tokens[end + 2]?.t === TOKEN_KIND.word) {
          members.push(tokens[end + 2].text)
          end += 2
          continue
        }
        const index = isIndex(tokens[end + 1], MEMBER_INDEX.open) ? readIndex(tokens, end + 2) : undefined
        if (!index) break
        flush()
        name = typeof index.at === 'number' ? seriesMemberName(name, index.at) : sliceName(name, index.at)
        end = index.close
      }
      flush()
      if (end > i) {
        out.push(token(TOKEN_KIND.word, name))
        i = end
        continue
      }
    }
    const builtin = read[i].parent
    if (t.t === TOKEN_KIND.sigil && builtin && isBuiltinPart(builtin)) {
      out.push(...dotsExpanded(builtin)!)
      i += tokensOf(builtin.parts).length - 1
      continue
    }
    out.push(t)
  }
  return out
}

/** A name and what's picked from it so far: its inside name, and the members after it not yet joined to it. */
interface Chain {
  readonly name: string
  readonly members: readonly string[]
}

/** A chain's inside name, its members joined to it. */
const chainName = (chain: Chain) => (chain.members.length ? insideName(chain.name, chain.members) : chain.name)

/**
 * A name and what's picked from it, as the tree reads it (a member node, an
 * index node, in each other): `a.x_1[3]`; undefined if it isn't one all
 * through (what it's picked from isn't a name, or an index isn't a member's
 * number or a slice).
 */
function chainOf(part: Part): Chain | undefined {
  if (isToken(part)) return part.t === TOKEN_KIND.word ? { name: part.text, members: [] } : undefined
  if (part.kind === NODE_KIND.member) {
    const [of, , member] = part.parts
    const chain = chainOf(of)
    return chain && member && isToken(member) && member.t === TOKEN_KIND.word ? { name: chain.name, members: [...chain.members, member.text] } : undefined
  }
  if (part.kind === NODE_KIND.index) {
    const [of, ...bracketed] = part.parts
    const chain = chainOf(of)
    const tokens = tokensOf(bracketed).map((at) => at.token)
    const index = chain && isIndex(tokens[0], MEMBER_INDEX.open) ? readIndex(tokens, 1) : undefined
    if (!chain || !index || index.close !== tokens.length - 1) return undefined
    const name = chainName(chain)
    return { name: typeof index.at === 'number' ? seriesMemberName(name, index.at) : sliceName(name, index.at), members: [] }
  }
  return undefined
}

/**
 * A line with each `a.x_1` as its inside name, a__x_1 (dotsExpanded), by its
 * parts; a line the tree reads with an error in it, `a.f(2)`, by its text's
 * rewrite (expandDots), so the library's message is for what it says.
 */
export function expandLineDots(line: LineInProgress): void {
  if (hasErrorNode(line.parts)) line.text = expandDots(line.text)
  else line.rewrite(dotsExpanded)
}

/**
 * A line's parts with each `a.x_1` as its inside name, a__x_1, as expandDots
 * writes its text (a series' member, `t[3]`, t__3; a slice, `t[2:4]`, the
 * series it is; an `@` name's dots, `@chem.mm.Na` → `@chem__mm__Na`): each a
 * word in place of its node (TOKENS.md, step 7a).
 */
export function dotsExpanded(part: Part): readonly Part[] | undefined {
  if (isToken(part)) return undefined
  if (part.kind === NODE_KIND.member || part.kind === NODE_KIND.index) {
    const chain = chainOf(part)
    return chain ? [token(TOKEN_KIND.word, chainName(chain))] : undefined
  }
  // (A value in a label's text, `{{t.avg}}`, is its tokens, its maths not read: as expandDots reads them.)
  if (part.kind === NODE_KIND.value) {
    const read = lineTokens(part.parts)
    return read.some((l) => isDot(l.token) || isIndex(l.token, MEMBER_INDEX.open)) ? [node(part.kind, dotsInTokens(read))] : undefined
  }
  if (isBuiltinPart(part)) {
    // (A `@show` chain isn't a value: its words stay as written, for what reads it, `@show.only.name { x }`.)
    const [namespace, ...members] = builtinPath(part)
    if (!members.length || namespace === NAMESPACE.show) return [part]
    const sigil = part.parts.find((p) => isToken(p) && p.t === TOKEN_KIND.sigil)!
    const precision = part.parts.filter((p) => !isToken(p))
    return [node(part.kind, [sigil, token(TOKEN_KIND.word, insideName(namespace, members)), ...precision])]
  }
  return undefined
}
