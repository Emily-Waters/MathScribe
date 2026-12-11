/**
 * Names with a dot, `a.x_1`, `H2SO4.H.n`, and a series' members, `t[3]`, as
 * the inside names they stand for (a__x_1, t__3), read from the line's tokens (the lexer's, tree/lexer.ts), so what
 * a dot is (a member's, not a number's, not in a label) is the lexer's to say.
 */
import { lexExpression, partText } from '../../tree/lexer.ts'
import { TOKEN_KIND, builtinPath, builtinPrecision, isBuiltinPart, isCallKind, isToken, type Part, type SyntaxNode, type Token } from '../../tree/nodes.ts'
import { isNameAt, tokensOf } from '../../tree/tokens.ts'
import { IS_DIGITS, MEMBER_DOT, MEMBER_INDEX, NAMESPACE, OPERATOR, ROUND_BRACKETS, SEPARATOR, SIGIL } from '../../syntax.ts'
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
 * unit (`5.52 V`, though there's a series V), a call's name, or a label.
 */
export const symbolsIn = (text: string): string[] =>
  lineTokens(lexExpression(text)).filter((l) => isName(l) && !l.callee).map((l) => l.token.text)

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
  const read = lineTokens(lexExpression(text))
  const tokens = read.map((l) => l.token)
  let out = ''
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
        out += name
        i = end
        continue
      }
    }
    const builtin = read[i].parent
    if (t.t === TOKEN_KIND.sigil && builtin && isBuiltinPart(builtin)) {
      // An `@` name, whole: its path's dots read as members (`@chem.mm.Na` → `@chem__mm__Na`), its precision kept.
      const [namespace, ...members] = builtinPath(builtin)
      // (A `@steps` chain isn't a value: its words stay as written, for what reads it, `@steps.only.name { x }`.)
      out += !members.length || namespace === NAMESPACE.steps ? partText(builtin) : `${SIGIL}${insideName(namespace, members)}${builtinPrecision(builtin)}`
      i += tokensOf(builtin.parts).length - 1
      continue
    }
    out += t.text
  }
  return out
}
