/**
 * What's being typed at the cursor, for the editor's suggestions: read from the
 * tokens of the half-typed line, as the sheet's tree reads it (src/lib/tree), so
 * the editor reads a line the way the engine does rather than with patterns of
 * its own. `@chem.mm.N` is an `@` name being typed in @chem.mm; `2.5 ang` a unit
 * after a number; `phi:3:de` a setting on a name; `run1.x_` a member of run1.
 */
import { NODE_KIND, TOKEN_KIND, isBuiltinPart, isToken, type Part, type SyntaxNode } from '../lib/tree/index.ts'
import { ASSIGN, CALL, DECIMAL_POINT, KEYWORD, MEMBER_DOT, ROUND_BRACKETS, SEPARATOR, SETTING_MARK, SIGIL, lit, regex, src } from '../lib/syntax.ts'
import { LETTERS_AT_END, LETTERS_SO_FAR } from './syntax.ts'
import { words, type WordOf } from '../lib/syntax/patterns.ts'
import { memberName } from '../lib/sheet/names.ts'

/** What can be being typed, each with its own suggestions. */
export const TYPING = words({
  /** A note, `// the mass`: nothing's suggested in one. */
  note: 'note',
  /** An `@` name: `@h`, `@chem.mm.N`, `@sci.` (its namespaces' path, and what's typed of the next). */
  builtin: 'builtin',
  /** A setting after a `:` on a name being assigned, unpacked, or a function's result: `phi:3:de`. */
  setting: 'setting',
  /** A unit, after a number or `to`: `2.5 ang`, `y to per`. */
  unit: 'unit',
  /** A namespace's member, after its name and a dot: `run1.x_`, `r.H3O.` (namespace: its inside name, r__H3O). */
  member: 'member',
  /** A name: a variable, a function, a keyword. */
  name: 'name',
})
export type TypingKind = WordOf<typeof TYPING>

/** What's being typed: its kind, and `typed`, the text it replaces (just before the cursor). */
export type Typing =
  | { readonly kind: typeof TYPING.note; readonly typed: '' }
  | {
    readonly kind: typeof TYPING.builtin; readonly typed: string; readonly path: readonly string[]; readonly lineStart: boolean
    /** After a call and a dot, `@chem.substance({H2O}).H.`: the call, and the members already chosen after it. */
    readonly call?: { readonly node: SyntaxNode; readonly members: readonly string[] }
  }
  | { readonly kind: typeof TYPING.setting; readonly typed: string }
  | { readonly kind: typeof TYPING.unit; readonly typed: string; readonly afterTo: boolean }
  | { readonly kind: typeof TYPING.member; readonly typed: string; readonly namespace: string }
  | { readonly kind: typeof TYPING.name; readonly typed: string }

/**
 * A piece of the half-typed line: a token, or a whole call whose brackets are
 * closed (`f(x)`, `@chem.mm({H2O})`), which is what's before a `.` or `:` after it.
 */
interface Piece {
  readonly t: string
  readonly text: string
  /** A closed call: what it calls (its first part's text). */
  readonly callee?: string
  /** A closed call: whether what it calls is an `@` name. */
  readonly builtinCall?: boolean
  /** A closed call: the call itself, as the tree reads it. */
  readonly node?: SyntaxNode
}

/** Each token of the parts, in order, with a closed call kept whole, and a unit (`m/s^2`, as typed so far). */
function piecesOf(parts: readonly Part[]): Piece[] {
  return parts.flatMap((p): Piece[] => {
    if (isToken(p)) return [p]
    if (p.kind === NODE_KIND.call) return [callPiece(p)]
    // (A unit, and an `@` name with its dots and precision, are each one piece.)
    if (p.kind === NODE_KIND.unit || p.kind === NODE_KIND.builtin) return [{ t: p.kind, text: textOf(p) }]
    return piecesOf(p.parts)
  })
}

const textOf = (p: Part): string => (isToken(p) ? p.text : p.parts.map(textOf).join(''))

function callPiece(call: SyntaxNode): Piece {
  const head = call.parts[0]
  return {
    t: NODE_KIND.call, text: textOf(call), callee: textOf(head), builtinCall: isBuiltinPart(head),
    node: call,
  }
}

/** Spaces, between pieces or at the start. */
const isSpace = (p: Piece | undefined) => p?.t === TOKEN_KIND.space || p?.t === TOKEN_KIND.indent
const isDelimiter = (p: Piece | undefined, text: string) => p?.t === TOKEN_KIND.delimiter && p.text === text

/** Letters only: what's typed of a setting or a unit. */
const LETTERS = LETTERS_SO_FAR
/** A number ending in a digit (or a digit and its point), as a unit can follow: `2.5`, `3.`, not `1e`. */
const ENDS_IN_DIGIT = regex(src`\d${lit(DECIMAL_POINT)}?$`)

/** A word that can be what's typed of a name or a unit: as a name, a unit or a keyword reads it so far. */
const isWord = (p: Piece | undefined) => p?.t === TOKEN_KIND.word || p?.t === NODE_KIND.unit || p?.t === TOKEN_KIND.keyword

/** What's being typed at the end of `parts` (a line's, or a value's in text), if anything is. */
export function typingAt(parts: readonly Part[]): Typing | undefined {
  const pieces = piecesOf(parts)
  if (!pieces.length) return undefined
  // The first reader that knows what's being typed says (null: that nothing is).
  for (const read of READERS) {
    const typing = read(pieces)
    if (typing !== undefined) return typing ?? undefined
  }
  return undefined
}

/** A reader of what's being typed: what it is, null if the reader knows nothing is, or undefined if it isn't the reader's kind. */
type Reader = (pieces: readonly Piece[]) => Typing | null | undefined

/** Letters at the end of a compound unit: the `s` of `m/s`, the `m` of `N*m`. */
const UNIT_WORD_SO_FAR = LETTERS_AT_END

/**
 * `9.81 m/s`, `conc(n, V):mol/L`: the next unit of a compound one, as the
 * lexer reads the whole as a unit (after a number, `to` or a `:`); `typed`,
 * its letters so far. (Nothing's being typed after `m/s^2`.)
 */
function inUnit(pieces: readonly Piece[]): Typing | null | undefined {
  const last = pieces.at(-1)!
  if (last.t !== NODE_KIND.unit || LETTERS.test(last.text)) return undefined
  const typed = UNIT_WORD_SO_FAR.exec(last.text)?.[0]
  return typed === undefined ? null : { kind: TYPING.unit, typed, afterTo: false }
}

/**
 * The value in text being typed at the end of a line's parts, `{{c_` (an
 * openValue node, as the tree reads one not closed: in prose, a heading, inline
 * maths or a label in quotes), as its expression's parts so far; undefined if
 * the line doesn't end in one.
 */
export function openValueAtEnd(parts: readonly Part[]): readonly Part[] | undefined {
  const last = parts.at(-1)
  if (!last || isToken(last)) return undefined
  return last.kind === NODE_KIND.openValue ? last.parts.slice(1) : openValueAtEnd(last.parts)
}

/** In a note, `// the mass`: nothing. (A note runs to the end of the line: the spaces after it too.) */
function note(pieces: readonly Piece[]): Typing | null | undefined {
  return pieces.some((p) => p.t === TOKEN_KIND.note) ? { kind: TYPING.note, typed: '' } : undefined
}

/**
 * `@chem.substance({H2O}).H.n`: a member of what a call makes, read off it
 * (FunctionMember.made): the call's path, what's in its brackets, the members
 * chosen after it, and what's typed of the next. (`@chem.mm({H2O}).` too, a
 * namespace's call, whose suggestions are the namespace's.)
 */
function afterCall(pieces: readonly Piece[]): Typing | null | undefined {
  let end = pieces.length
  let typed = ''
  if (pieces[end - 1].t === TOKEN_KIND.word) {
    typed = pieces[end - 1].text
    end--
  }
  const members: string[] = []
  while (isDelimiter(pieces[end - 1], MEMBER_DOT) && pieces[end - 2]?.t === TOKEN_KIND.word) {
    members.unshift(pieces[end - 2].text)
    end -= 2
  }
  const call = pieces[end - 2]
  if (!isDelimiter(pieces[end - 1], MEMBER_DOT) || !call?.builtinCall || call.callee === undefined || !call.node) return undefined
  const lineStart = pieces.slice(0, end - 2).every(isSpace)
  const path = call.callee.slice(SIGIL.length).split(MEMBER_DOT)
  return { kind: TYPING.builtin, path, typed, lineStart, call: { node: call.node, members } }
}

/** `@chem.mm.N`, `@sci.`: the namespaces' path, and what's typed of the next member. */
function builtin(pieces: readonly Piece[]): Typing | null | undefined {
  const last = pieces.at(-1)!
  let start: number
  let path: string[]
  let typed: string
  if (last.text === SIGIL && last.t === TOKEN_KIND.unknown) {
    // `@` on its own, so far.
    typed = ''
    path = []
    start = pieces.length - 1
  } else if (last.t === NODE_KIND.builtin) {
    // `@c:4`: a constant and its precision, typed (no name's being typed).
    if (last.text.includes(SETTING_MARK)) return null
    // `@chem.mm.N`: one node, with its dots.
    const names = last.text.slice(SIGIL.length).split(MEMBER_DOT)
    typed = names.pop()!
    path = names
    start = pieces.length - 1
  } else if (isDelimiter(last, MEMBER_DOT)) {
    // `@sci.`: a name and a dot.
    const before = pieces.at(-2)
    if (before?.t !== NODE_KIND.builtin) return undefined
    path = before.text.slice(SIGIL.length).split(MEMBER_DOT)
    typed = ''
    start = pieces.length - 2
  } else {
    return undefined
  }
  const lineStart = pieces.slice(0, start).every(isSpace)
  // At the top, what's replaced is the `@` and all.
  return { kind: TYPING.builtin, path, typed: path.length ? typed : `${SIGIL}${typed}`, lineStart }
}

/**
 * `phi:3:de`, `ang(y, x):3:de`, `@tuple(r:3, theta:de`: a setting after a `:`
 * on a name being assigned (at the line's start), a function's result, or a
 * name being unpacked; `typed`, what's typed of it so far.
 */
function setting(pieces: readonly Piece[]): Typing | null | undefined {
  let end = pieces.length
  let typed = ''
  const last = pieces.at(-1)!
  // (A setting that's a unit, `deg`, reads as one once it's whole.)
  if (isWord(last)) {
    if (!LETTERS.test(last.text)) return undefined
    typed = last.text
    end--
  }
  if (!isDelimiter(pieces[end - 1], SETTING_MARK)) return undefined
  // Back to the start of the name and its settings: after a space, a `(` or a `,`.
  let start = end - 1
  while (start > 0 && !isSpace(pieces[start - 1]) && !isDelimiter(pieces[start - 1], ROUND_BRACKETS.open) && !isDelimiter(pieces[start - 1], SEPARATOR)) start--
  const head = pieces[start]
  const settings = pieces.slice(start + 1, end)
  // Each setting is a `:` and its value (no `=`, and no `:` without one).
  if (settings.some((p, i) => isDelimiter(p, ASSIGN) || (isDelimiter(p, SETTING_MARK) && isDelimiter(settings[i + 1], SETTING_MARK)))) return undefined
  if (!isDelimiter(settings[0], SETTING_MARK)) return undefined
  const before = pieces.slice(0, start)
  const atLineStart = before.every(isSpace)
  // A name being assigned, or a function's result: at the line's start.
  if (atLineStart && (head.t === TOKEN_KIND.word || (head.t === NODE_KIND.call && !head.builtinCall))) return { kind: TYPING.setting, typed }
  // A name being unpacked: in `@tuple(…`, at the line's start, after its `(` or a `,`.
  if (head.t !== TOKEN_KIND.word) return undefined
  const [opener, bracket, ...inside] = before.filter((p) => !isSpace(p))
  const inTuple = opener?.t === NODE_KIND.builtin && opener.text === `${SIGIL}${CALL.tuple}` && isDelimiter(bracket, ROUND_BRACKETS.open)
    && !inside.some((p) => isDelimiter(p, ROUND_BRACKETS.open) || isDelimiter(p, ROUND_BRACKETS.close) || isDelimiter(p, ASSIGN))
  return inTuple ? { kind: TYPING.setting, typed } : undefined
}

/** `2.5 ang`, `y to per`: a unit after a number or `to` and a space; `typed`, what's typed of it so far. */
function unit(pieces: readonly Piece[]): Typing | null | undefined {
  let end = pieces.length
  let typed = ''
  const last = pieces.at(-1)!
  if (isWord(last)) {
    if (!LETTERS.test(last.text)) return undefined
    typed = last.text
    end--
  }
  if (!isSpace(pieces[end - 1])) return undefined
  const after = pieces[end - 2]
  const afterTo = after?.t === TOKEN_KIND.keyword && after.text === KEYWORD.to
  const afterNumber = after?.t === TOKEN_KIND.number && ENDS_IN_DIGIT.test(after.text)
  return afterTo || afterNumber ? { kind: TYPING.unit, typed, afterTo } : undefined
}

/** `run1.x_`, `r.H3O.n`: a namespace's name (a member's, through each dot), its dot, and what's typed of a member so far. */
function member(pieces: readonly Piece[]): Typing | null | undefined {
  let end = pieces.length
  let typed = ''
  const last = pieces.at(-1)!
  if (last.t === TOKEN_KIND.word) {
    typed = last.text
    end--
  }
  if (!isDelimiter(pieces[end - 1], MEMBER_DOT)) return undefined
  const path: string[] = []
  for (let at = end - 2; pieces[at]?.t === TOKEN_KIND.word; at -= 2) {
    path.unshift(pieces[at].text)
    if (!isDelimiter(pieces[at - 1], MEMBER_DOT)) break
  }
  if (!path.length) return undefined
  return { kind: TYPING.member, typed, namespace: path.reduce(memberName) }
}

/** A name being typed (a word that isn't part of a number: `1e` is a number so far). */
function name(pieces: readonly Piece[]): Typing | null | undefined {
  const last = pieces.at(-1)!
  if (!isWord(last)) return undefined
  // (Straight after a number, `2x`, it's a product's factor, as the patterns had it: not offered;
  // nor after a dot, a member of a member, `H2SO4.H.m`.)
  if (pieces.at(-2)?.t === TOKEN_KIND.number || isDelimiter(pieces.at(-2), MEMBER_DOT)) return undefined
  return { kind: TYPING.name, typed: last.text }
}

/** The readers, in the order they're asked. */
const READERS: readonly Reader[] = [note, afterCall, builtin, inUnit, setting, unit, member, name]
