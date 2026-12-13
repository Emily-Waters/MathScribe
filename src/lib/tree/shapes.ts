/**
 * A line's shape: what it assigns to, before its `=`, as a node holding that
 * part of its tokens (lexer.ts), so the engine, the editor and anything reading
 * a sheet's tree read it the same way, from the same tokens:
 *
 *   v:3:km/h = d / t         assigned       a name, with its settings
 *   f(x, y):3 = x^2 + y      functionHead   a one-line function's head, with settings for what it gives back
 *   @tuple(r:3, theta) = p   unpack         the names a tuple is unpacked into, each an assigned node
 *
 * A line whose left side is none of these (`x + 1 = 2`, `delta F =`) keeps its
 * tokens as they are. Like the lexer, it depends on the text alone.
 */
import { APOSTROPHE, ASSIGN, CALL, IS_NAME, KEYWORD, MEMBER_DOT, NOT_JUST_DIGITS, QUOTE, ROUND_BRACKETS, SEPARATOR, SETTING_MARK, SIGIL } from '../syntax.ts'
import { lexExpression, isTokenOf, node, partText as textOf } from './lexer.ts'
import { NODE_KIND, TOKEN_KIND, builtinName, builtinPrecision, isBuiltinPart, isToken, type Part, type SyntaxNode, type Token } from './nodes.ts'
import { matchesDelimiter, splitParts } from './topLevel.ts'

/** `@tuple`, as typed. */
const TUPLE_CALL = `${SIGIL}${CALL.tuple}`

/** `@import`, as typed. */
const IMPORT_CALL_NAME = `${SIGIL}${CALL.import}`

/** The kinds of node a line's left side can be. */
export const TARGET_KINDS: ReadonlySet<string> = new Set([NODE_KIND.assigned, NODE_KIND.functionHead, NODE_KIND.unpack])

const isSpace = (p: Part | undefined) => isTokenOf(p, TOKEN_KIND.space)
const isCall = (p: Part | undefined): p is SyntaxNode => !!p && !isToken(p) && p.kind === NODE_KIND.call

/** A (closed) call's arguments: its parts between its brackets, as read (a module's after them too: `@table(t, x; lines header)`'s settings). */
export const argumentsOf = (call: SyntaxNode): readonly Part[] => {
  const open = call.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, ROUND_BRACKETS.open))
  return call.parts.slice(open + 1, -1)
}

/** A quote that isn't closed: mathjs's quote as a delimiter of its own (a closed one is in a string token). */
export const STRAY_QUOTES: ReadonlySet<string> = new Set([QUOTE, APOSTROPHE])

/**
 * Settings after a name or a head: none, or `:`s each with a setting after it
 * (`:3:deg`, `:"Moles"`), with no space at the top, nothing empty (`x::`) and
 * no quote left open (`x:"Moles`).
 */
function areSettings(rest: readonly Part[]): boolean {
  if (rest.length === 0) return true
  if (!isTokenOf(rest[0], TOKEN_KIND.delimiter, SETTING_MARK) || rest.some(isSpace)) return false
  if (rest.some((p) => isToken(p) && p.t === TOKEN_KIND.delimiter && STRAY_QUOTES.has(p.text))) return false
  return splitAt(rest, SETTING_MARK).slice(1).every(Boolean)
}

/** A head's parameters (or the names unpacked into): no brackets inside them. */
const areParameters = (call: SyntaxNode) => !argumentsOf(call).some((p) => isCall(p))

/**
 * How many parts a name takes at the start of a left side: a word, and each
 * `.member` straight after it (`measured.g`, a namespace's member); 0 if it
 * doesn't start with a word.
 */
function nameLength(lhs: readonly Part[]): number {
  if (!isTokenOf(lhs[0], TOKEN_KIND.word)) return 0
  let end = 1
  while (isTokenOf(lhs[end], TOKEN_KIND.delimiter, MEMBER_DOT) && isTokenOf(lhs[end + 1], TOKEN_KIND.word)) end += 2
  return end
}

/** The kind of a line's left side, if it's one (see the top of this file). */
function targetKind(lhs: readonly Part[]): string | undefined {
  const [first, ...rest] = lhs
  const name = nameLength(lhs)
  if (name && areSettings(lhs.slice(name))) return NODE_KIND.assigned
  if (!isCall(first) || !areParameters(first)) return undefined
  const callee = first.parts[0]
  if (isBuiltinPart(callee) && builtinName(callee) === TUPLE_CALL && rest.length === 0) return NODE_KIND.unpack
  if (isTokenOf(callee, TOKEN_KIND.word) && areSettings(rest)) return NODE_KIND.functionHead
  return undefined
}

/** A line's tokens (lexer.ts), with what it assigns to, before its first `=` at the top, as a node of its kind. */
export function lexLine(text: string): readonly Part[] {
  const parts = lexExpression(text)
  const assign = parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, ASSIGN))
  if (assign < 0) return parts
  let start = 0
  while (start < assign && isSpace(parts[start])) start++
  let end = assign
  while (end > start && isSpace(parts[end - 1])) end--
  const kind = targetKind(parts.slice(start, end))
  if (!kind) return parts
  return [...parts.slice(0, start), targetNode(kind, parts.slice(start, end)), ...parts.slice(end)]
}

/**
 * A target, as a node of its kind: what it names (a word, a namespace's
 * member as a member node, `measured.g`, as an expression reads it; a head's
 * call), then each of its settings a setting node, its `:` and what's after it
 * up to the next (`v:3:km/h` → v, `:3`, `:km/h`). (An unpacking's names are
 * its call's.)
 */
function targetNode(kind: string, parts: readonly Part[]): SyntaxNode {
  if (kind === NODE_KIND.unpack) return node(kind, [unpackedCall(parts[0] as SyntaxNode)])
  const name = kind === NODE_KIND.assigned ? nameLength(parts) : 1
  let first: Part = parts[0]
  for (let i = 1; i < name; i += 2) first = node(NODE_KIND.member, [first, parts[i], parts[i + 1]])
  const rest = parts.slice(name)
  const settings: Part[][] = []
  for (const p of rest) {
    if (isTokenOf(p, TOKEN_KIND.delimiter, SETTING_MARK)) settings.push([p])
    else settings.at(-1)!.push(p)
  }
  return node(kind, [first, ...settings.map((s) => node(NODE_KIND.setting, s))])
}

/**
 * An unpacking's call, each of its names that's a name with its settings (and
 * nothing else) an assigned node: `r:3` and `theta` in `@tuple(r:3, theta)`.
 * The spaces around each, and what isn't a name (`2x`), are kept as they are.
 */
function unpackedCall(call: SyntaxNode): SyntaxNode {
  const open = call.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, ROUND_BRACKETS.open))
  const out: Part[] = []
  let entry: Part[] = []
  const flush = () => {
    let start = 0
    while (start < entry.length && isSpace(entry[start])) start++
    let end = entry.length
    while (end > start && isSpace(entry[end - 1])) end--
    const name = entry.slice(start, end)
    const assigned = targetKind(name) === NODE_KIND.assigned ? [targetNode(NODE_KIND.assigned, name)] : name
    out.push(...entry.slice(0, start), ...assigned, ...entry.slice(end))
    entry = []
  }
  for (const p of argumentsOf(call)) {
    if (!isTokenOf(p, TOKEN_KIND.delimiter, SEPARATOR)) entry.push(p)
    else {
      flush()
      out.push(p)
    }
  }
  flush()
  return node(call.kind, [...call.parts.slice(0, open + 1), ...out, call.parts.at(-1)!])
}

// ---------------------------------------------------------------------------
// Reading a line's shape
// ---------------------------------------------------------------------------

/** What a setting after a name is, by its shape: the parts after its `:`. */
export const SETTING_SHAPE = {
  /** A display name in quotes, a string: `"Moles of {Na^+}"`. */
  label: 'label',
  /** A display name a template makes, a call of a name with no brackets in its arguments: `massName(H2O)`. */
  template: 'template',
  /** Sig figs, a whole number: `3`. */
  figures: 'figures',
  /** Anything else, read by its text: a word (`exact`, `sci`, `ijk`) or a unit (`km/h`). */
  written: 'written',
} as const

/**
 * A setting after a name or a head, read from its setting node: its shape, and
 * its text as typed without its `:` (`3`, `km/h`, `"Moles"`).
 */
export type TargetSetting = { readonly text: string } & (
  | { readonly shape: typeof SETTING_SHAPE.label; /** What's between its quotes. */ readonly words: string }
  | { readonly shape: typeof SETTING_SHAPE.template; readonly template: string; /** Each as typed, trimmed. */ readonly args: readonly string[] }
  | { readonly shape: typeof SETTING_SHAPE.figures | typeof SETTING_SHAPE.written }
)

/** What a line assigns to, read: its kind, name, settings, and a head's parameters or the names unpacked into. */
export interface Target {
  readonly kind: string
  /** The name assigned, or the function's (an unpacking has none: `@tuple`'s). */
  readonly name: string
  readonly settings: readonly TargetSetting[]
  /** A function's parameters, each as typed (`x`, `m to kg`). */
  readonly entries?: readonly string[]
  /** The names unpacked into, in order. */
  readonly unpacked?: readonly UnpackedName[]
}

/** One of an unpacking's names: as typed (`r:3`), and read, if it's a name with its settings (an assigned node). */
export interface UnpackedName {
  readonly text: string
  readonly target?: Target
}

/** A line, read for its shape: what it assigns to, if anything, and what's after its `=`. */
export interface LineShape {
  readonly target?: Target
  /** The text up to and through the `=` ('' without a target). */
  readonly head: string
  /** The text after the `=` (spaces at its ends taken off); without a target, the whole line's. */
  readonly value: string
  /** The value's parts (without the spaces at its ends). */
  readonly valueParts: readonly Part[]
}

/** Parts split at each top-level part that's this delimiter, each piece's text. */
function splitAt(parts: readonly Part[], delimiter: string): string[] {
  const pieces: string[] = ['']
  for (const p of parts) {
    if (isTokenOf(p, TOKEN_KIND.delimiter, delimiter)) pieces.push('')
    else pieces[pieces.length - 1] += textOf(p)
  }
  return pieces
}

/** A setting node, read by its shape (see SETTING_SHAPE). */
function settingOf(setting: SyntaxNode): TargetSetting {
  const parts = setting.parts.slice(1)
  const text = parts.map(textOf).join('')
  const only = parts.length === 1 ? parts[0] : undefined
  if (only && !isToken(only) && only.kind === NODE_KIND.string) {
    return { shape: SETTING_SHAPE.label, text, words: only.parts.slice(1, -1).map(textOf).join('') }
  }
  if (isCall(only) && isTokenOf(only.parts[0], TOKEN_KIND.word) && areParameters(only)) {
    const args = splitAt(argumentsOf(only), SEPARATOR).map((a) => a.trim())
    return { shape: SETTING_SHAPE.template, text, template: (only.parts[0] as Token).text, args }
  }
  if (isTokenOf(only, TOKEN_KIND.number) && !NOT_JUST_DIGITS.test(text)) return { shape: SETTING_SHAPE.figures, text }
  return { shape: SETTING_SHAPE.written, text }
}

/** A target's setting nodes, read. */
const settingsOf = (parts: readonly Part[]): TargetSetting[] =>
  parts.flatMap((p) => (!isToken(p) && p.kind === NODE_KIND.setting ? [settingOf(p)] : []))

/** A target node, read. */
export function readTarget(target: SyntaxNode): Target {
  const [first, ...rest] = target.parts
  const settings = settingsOf(rest)
  if (isToken(first)) return { kind: target.kind, name: first.text, settings }
  // (A namespace's member, `measured.g`, by its name as written.)
  if (first.kind === NODE_KIND.member) return { kind: target.kind, name: textOf(first), settings }
  const name = textOf((first as SyntaxNode).parts[0])
  const args = argumentsOf(first as SyntaxNode)
  // (`f()` has one entry, empty: a function's parameters leave it out; an unpacking says it isn't a name.)
  if (target.kind !== NODE_KIND.unpack) return { kind: target.kind, name, settings, entries: splitAt(args, SEPARATOR).map((e) => e.trim()) }
  const unpacked: UnpackedName[] = [{ text: '' }]
  for (const p of args) {
    if (isTokenOf(p, TOKEN_KIND.delimiter, SEPARATOR)) unpacked.push({ text: '' })
    else {
      const last = unpacked.pop()!
      const read = !isToken(p) && p.kind === NODE_KIND.assigned ? readTarget(p) : last.target
      unpacked.push({ text: last.text + textOf(p), target: read })
    }
  }
  return { kind: target.kind, name, settings, unpacked: unpacked.map((u) => ({ text: u.text.trim(), ...(u.target && { target: u.target }) })) }
}

/**
 * Lines read for their shape, by their tokens: the lexer keeps those by text
 * (and makes them again when a rule is declared, which leaves these behind), and
 * the engine reads a line's shape several times as it works it out, on every edit.
 */
const shapes = new WeakMap<readonly Part[], LineShape>()

/** A line's shape, from its text (see lexLine). (Shared, so frozen.) */
export function lineShape(text: string): LineShape {
  const lexed = lexExpression(text)
  const kept = shapes.get(lexed)
  if (kept) return kept
  const shape = Object.freeze(readShape(text))
  if (shape.target) Object.freeze(shape.target)
  shapes.set(lexed, shape)
  return shape
}

/** A line's shape, read. */
function readShape(text: string): LineShape {
  const parts = lexLine(text)
  const at = parts.findIndex((p) => !isToken(p) && TARGET_KINDS.has(p.kind))
  if (at < 0) return { head: '', value: text.trim(), valueParts: trimmed(parts) }
  const assign = parts.findIndex((p, i) => i > at && isTokenOf(p, TOKEN_KIND.delimiter, ASSIGN))
  return {
    target: readTarget(parts[at] as SyntaxNode),
    head: parts.slice(0, assign + 1).map(textOf).join(''),
    value: parts.slice(assign + 1).map(textOf).join('').trim(),
    valueParts: trimmed(parts.slice(assign + 1)),
  }
}

/** Parts without the spaces at their ends. */
export function trimmed(parts: readonly Part[]): readonly Part[] {
  let start = 0
  let end = parts.length
  while (start < end && isSpace(parts[start])) start++
  while (end > start && isSpace(parts[end - 1])) end--
  return parts.slice(start, end)
}

/** A call's arguments, each its parts without the spaces at its ends, split at the call's own commas (see argumentTexts). */
export const argumentParts = (call: SyntaxNode): (readonly Part[])[] =>
  splitParts(argumentsOf(call), matchesDelimiter(SEPARATOR)).map(trimmed)

/**
 * A call's arguments, each as typed and trimmed, split at the call's own commas
 * (not one in brackets or quotes inside an argument): `f(a, g(b, c), (d, e))`
 * → a, g(b, c), (d, e). `f()` has one, empty.
 */
export const argumentTexts = (call: SyntaxNode): string[] =>
  splitParts(argumentsOf(call), matchesDelimiter(SEPARATOR)).map((piece) => piece.map(textOf).join('').trim())

/** Parts that are one call and nothing else, read: the call's node, what it calls, its arguments' text, and each argument; undefined if they aren't. */
export function soleCall(parts: readonly Part[]): { call: SyntaxNode; callee: string; args: string; argList: string[] } | undefined {
  const [only, ...rest] = trimmed(parts)
  if (!isCall(only) || rest.length) return undefined
  return { call: only, callee: textOf(only.parts[0]), args: argumentsOf(only).map(textOf).join(''), argList: argumentTexts(only) }
}

/** An import line, read: its name, if it's given one (`run1` of `run1 = @import("run1.csv")`), and its file's, if it has one chosen. */
export interface ImportOf {
  readonly name?: string
  readonly file?: string
}

/**
 * A line's parts as an import line, `@import()` or `run1 = @import("run1.csv")`
 * (lexLine's: a name is an assigned node), read; undefined if they aren't one.
 * Its call is `@import` with no precision, its `(` straight after, and nothing
 * in its brackets but a file's name in quotes, if anything.
 */
export function importOf(parts: readonly Part[]): ImportOf | undefined {
  const all = trimmed(parts)
  const [first] = all
  let name: string | undefined
  let rest = all
  if (first && !isToken(first) && first.kind === NODE_KIND.assigned) {
    const [word, ...more] = first.parts
    if (more.length || !isTokenOf(word, TOKEN_KIND.word) || !IS_NAME.test(textOf(word))) return undefined
    const after = trimmed(all.slice(1))
    if (!isTokenOf(after[0], TOKEN_KIND.delimiter, ASSIGN)) return undefined
    name = textOf(word)
    rest = trimmed(after.slice(1))
  }
  const [call, ...beyond] = rest
  if (!isCall(call) || beyond.length) return undefined
  const [callee, open] = call.parts
  if (!isBuiltinPart(callee) || builtinName(callee) !== IMPORT_CALL_NAME || builtinPrecision(callee)) return undefined
  if (!isTokenOf(open, TOKEN_KIND.delimiter, ROUND_BRACKETS.open)) return undefined
  const args = trimmed(argumentsOf(call))
  if (!args.length) return { name }
  const [file, ...others] = args
  // (Its file, a string in quotes: its words alone, no value in them.)
  if (others.length || isToken(file) || file.kind !== NODE_KIND.string) return undefined
  const words = file.parts.slice(1, -1)
  if (!words.every((p) => isTokenOf(p, TOKEN_KIND.string))) return undefined
  const inside = words.map(textOf).join('')
  if (inside.includes(QUOTE)) return undefined
  return { name, file: inside }
}

/**
 * A line's parts as a return line, `return z` or `return` alone, read: what it
 * gives back, as typed (`z`; '' if nothing); undefined if they aren't one.
 */
export function returnedOf(parts: readonly Part[]): string | undefined {
  const [first, ...rest] = trimmed(parts)
  if (!isTokenOf(first, TOKEN_KIND.keyword, KEYWORD.return)) return undefined
  if (rest.length && !isSpace(rest[0])) return undefined
  return rest.map(textOf).join('').trim()
}

