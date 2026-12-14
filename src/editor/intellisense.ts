/**
 * IntelliSense for the sheet editor: completions as you type, and information
 * when you hover over a name.
 *
 * What it knows comes from the evaluated sheet (collectSymbols): the variables
 * defined above the cursor and in scope (with their values), function
 * parameters, your functions (with their signatures) and `@constants`; plus the
 * fixed vocabulary (vocabulary.ts), built-in constants and mathjs's units.
 *
 * Completions depend on what's being typed (typing.ts, from the tokens of the line so far):
 *   after `@`                 → constants, functions, blocks (and in text, the builtins called there)
 *   after `@sci.`, `@show.`   → the words a chain takes next
 *   after a number, or `to`   → units (and `percent` after `to`)
 *   `\` and a letter's name   → Greek letters (`\Delta` → Δ; see greek.ts)
 *   a name                    → variables, functions, series names, keywords
 *
 * Hovering shows what the token under the pointer is, as the tree reads its
 * line (hoverAt): a name, an `@` name or a block opener's word, a unit, a
 * keyword, a species' name in braces; in prose, its values' and calls'.
 *
 * A suggestion is accepted with Tab (or Enter too, if the setting says so), so
 * by default Enter at the end of a line always starts a new one.
 */
import {
  acceptCompletion, autocompletion, completionKeymap, snippetCompletion, startCompletion,
  type Completion, type CompletionContext, type CompletionResult,
} from '@codemirror/autocomplete'
import { Compartment, Prec, StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state'
import { EditorView, hoverTooltip, keymap, type Command } from '@codemirror/view'
import katex from '../lib/output/katex.ts'
import { isNamespaceConstant, type BuiltinConstant, type NamespaceConstant } from '../lib/constants.ts'
import {
  BUILTINS, BlockMember, ConstantMember, FunctionMember, Namespace as BuiltinNamespace, type Member, builtinFunction,
} from '../lib/builtins.ts'
import { SYMBOL_KIND, type SheetSymbol } from '../lib/sheet/sheetIndex.ts'
import { describeUnit, isUnitName, numberTex, shownOutside, symbolTex, unitNames, unitTex } from '../lib/engine/index.ts'
import { STORAGE_KEYS } from '../config.ts'
import { readStored, writeStored } from '../lib/data/storage.ts'
import {
  CURLY_BRACKETS, MEMBER_DOT, MEMBER_INDEX, NAME, NAME_CHAR, PERCENT, SERIES_STAT_SUFFIX, SIGIL,
  inClass, lit, regex, src,
} from '../lib/syntax.ts'
import { NAME_KIND, nameAs, memberName, memberOf, pathWithin, seriesMemberName, typedName } from '../lib/sheet/names.ts'
import { BUILTIN_FUNCTIONS, KEYWORDS, MATH_CONSTANTS, SERIES_SUFFIXES, SETTING_WORDS } from './vocabulary.ts'
import { NODE_KIND, TOKEN_KIND, TOKEN_ROLE, lexExpression, tokenRoleOf, tokensOf, type SyntaxNode, type TokenAt } from '../lib/tree/index.ts'
import { isProseLine } from './language.ts'
import { inDataBlock, inNamelessBlock, readAs } from './sheetLines.ts'
import { TYPING, openValueAtEnd, typingAt, type Typing } from './typing.ts'
import { greekCompletions, greekOnSpace } from './greek.ts'
import { COMPLETION_RANK, COMPLETION_TYPE, LETTERS_SO_FAR, WORD_CHARS_SO_FAR } from './syntax.ts'

// ---------------------------------------------------------------------------
// What the sheet defines
// ---------------------------------------------------------------------------

/** Replaces what the sheet defines (after each evaluation of the sheet). */
export const setSymbols = StateEffect.define<SheetSymbol[]>()

/** What the sheet defines, for suggestions and hover information. */
const symbolsField = StateField.define<SheetSymbol[]>({
  create: () => [],
  update: (value, tr) => {
    for (const e of tr.effects) if (e.is(setSymbols)) return e.value
    return value
  },
})

/** The names usable on line `n`: for each, the latest definition above it that's in scope. */
export function visibleAt(state: EditorState, n: number): Map<string, SheetSymbol> {
  const out = new Map<string, SheetSymbol>()
  const symbols = [...state.field(symbolsField)].sort((a, b) => a.line - b.line)
  for (const s of symbols) {
    if ((s.line === n || s.from <= n) && n <= s.to) out.set(s.name, s)
  }
  return out
}

// ---------------------------------------------------------------------------
// Showing information: typeset maths plus a line of text
// ---------------------------------------------------------------------------

/** The panel beside a suggestion or under a hover: typeset maths, then lines of text. */
function infoNode(tex: string | undefined, ...lines: (string | undefined)[]): HTMLElement {
  const el = document.createElement('div')
  el.className = 'cm-ms-info'
  if (tex) {
    const math = document.createElement('div')
    math.className = 'cm-ms-info__math'
    math.innerHTML = katex.renderToString(tex, { throwOnError: false, strict: 'ignore' })
    el.append(math)
  }
  for (const text of lines) {
    if (!text) continue
    const p = document.createElement('div')
    p.className = 'cm-ms-info__text'
    p.textContent = text
    el.append(p)
  }
  return el
}

// ---------------------------------------------------------------------------
// Built-in members, `@…` (see builtins.ts): suggested and described from the tree
// ---------------------------------------------------------------------------

/** A built-in constant's value, as LaTeX: c = 299792458 m/s, M_Na = 22.990 g/mol. */
const constantTex = (c: BuiltinConstant | NamespaceConstant) => {
  const digits = isNamespaceConstant(c) ? c.written : String(c.value).replace('e+', 'e')
  return `${c.tex} = ${numberTex(digits)}${c.unit ? `\\,${unitTex(c.unit, shownOutside())}` : ''}`
}

/**
 * The namespace whose members come after a path: chem, mm → @chem.mm. In a
 * chained namespace, the members already chosen are part of the path:
 * show, val → @show. Undefined if the path doesn't lead to one.
 */
function namespaceAt(path: readonly string[]): BuiltinNamespace | undefined {
  let ns = BUILTINS
  for (const name of path) {
    if (ns.chained) {
      if (!ns.member(name)) return undefined
      continue
    }
    const next = ns.member(name)
    if (!(next instanceof BuiltinNamespace)) return undefined
    ns = next
  }
  return ns
}

/** A suggestion that goes into a namespace: its name and dot, then its members are suggested straight away. */
const enterNamespace = (label: string, ns: BuiltinNamespace): Completion => ({
  label: `${label}${MEMBER_DOT}`, type: COMPLETION_TYPE.namespace, detail: ns.description,
  apply: (view, _completion, from, to) => {
    const insert = `${label}${MEMBER_DOT}`
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length } })
    startCompletion(view)
  },
})

/**
 * A member as suggestions after its namespace's dot (at the top, after `@`,
 * with `prefix` @): a function, called; a namespace, called (if it can be) and
 * gone into; a constant, with its value; a block, with its braces; a layout or display setting.
 */
function memberOptions(m: Member, prefix: string): Completion[] {
  const label = `${prefix}${m.name}`
  const detail = m.description
  if (m instanceof FunctionMember) return [snippetCompletion(`${label}(\${})`, { label, type: COMPLETION_TYPE.function, detail })]
  if (m instanceof BuiltinNamespace) {
    return [
      ...(m.call ? [snippetCompletion(`${label}(\${})`, { label, type: COMPLETION_TYPE.function, detail: m.call.description })] : []),
      enterNamespace(label, m),
    ]
  }
  if (m instanceof ConstantMember) return [{ label, type: COMPLETION_TYPE.constant, detail, info: () => infoNode(constantTex(m.constant)) }]
  if (m instanceof BlockMember) return [snippetCompletion(`${label} {\n\t\${}\n}`, { label, type: COMPLETION_TYPE.keyword, detail })]
  return [{ label, type: COMPLETION_TYPE.keyword, detail }]
}

/** What a built-in member is, for its hover: a constant's value, a function's call, a block's braces. */
function memberInfo(m: Member): HTMLElement {
  if (m instanceof ConstantMember) return infoNode(constantTex(m.constant), m.description)
  if (m instanceof FunctionMember) return infoNode(undefined, m.signature, m.description)
  if (m instanceof BuiltinNamespace) return infoNode(undefined, m.typed, m.description, m.call && `${m.call.signature}: ${m.call.description}`)
  return infoNode(undefined, `${m.typed} { }`, m.description)
}

/** A brace on its own, not a value's `{{`. */
const SINGLE_BRACE = src`(?<!${lit(CURLY_BRACKETS.open)})${lit(CURLY_BRACKETS.open)}`
/** A character that isn't a brace. */
const NO_BRACES = src`[^${inClass(CURLY_BRACKETS.open, CURLY_BRACKETS.close)}]`

/**
 * In single braces, where a formula starts (just after the brace, or after a
 * space or coefficient), what's typed of a name: `{dietz`, `{2 dietz` (1: what's typed).
 */
const BRACED_SO_FAR = regex(src`${SINGLE_BRACE}(?:${NO_BRACES}*[\s\d])?([a-z]\w*|)$`)


/** Where a name is defined, for its information panel. */
const where = (s: SheetSymbol) => `Defined on line ${s.line}`

/** The information panel for a name the sheet defines. */
function symbolInfo(s: SheetSymbol): HTMLElement {
  switch (s.kind) {
    case SYMBOL_KIND.variable:
      // (Its value as its line left it: the definition visible where it's hovered, so its value there;
      // and what it is, if what defined it says: a series how many values it has, a call's member
      // what it is (r.H2O.m, its mass made), its line's note what it's written as.)
      return infoNode(s.tex, s.about, where(s))
    case SYMBOL_KIND.parameter:
      return infoNode(undefined, `Parameter of the function on line ${s.line}`)
    case SYMBOL_KIND.function:
      return infoNode(s.tex, `${s.name}(${s.params ?? ''})`, `${where(s)}. Ctrl+Click a call to go there.`)
    case SYMBOL_KIND.constant:
      return infoNode(s.tex, `Your constant, ${where(s).toLowerCase()}`)
    case SYMBOL_KIND.braced:
      return infoNode(s.tex, s.about ?? where(s))
    case SYMBOL_KIND.namespace:
      return infoNode(undefined, s.about, where(s))
  }
}

// ---------------------------------------------------------------------------
// Completions
// ---------------------------------------------------------------------------

/** A series' member, as the suggestion list shows it: t[n]. */
const MEMBER_N = `${MEMBER_INDEX.open}n${MEMBER_INDEX.close}`

/** Every unit, as a suggestion with what it is (1 N = 1 kg m/s^2). */
const unitOptions: Completion[] = unitNames().map((name) => ({
  label: name,
  type: COMPLETION_TYPE.unit,
  detail: describeUnit(name)?.replace(`1 ${name} = `, '= ') ?? undefined,
}))

/** A symbol under another name (its value and information kept). */
const renamed = (s: SheetSymbol, name: string): SheetSymbol =>
  Object.defineProperty({ ...s, name }, 'tex', { get: () => s.tex, enumerable: false }) as SheetSymbol

/**
 * The members of namespace `ns` reached straight from it, named as written
 * after the dot: run1__x_1 → x_1. A member's own members (r.H3O.n) are
 * offered after its dot, not here.
 */
function membersOf(symbols: SheetSymbol[], ns: string): SheetSymbol[] {
  return symbols.flatMap((s) => {
    const [member, ...deeper] = pathWithin(s.name, ns) ?? []
    return member !== undefined && !deeper.length ? [renamed(s, member)] : []
  })
}

/** Each namespace in namespace `ns` (or at the top), and what's in it, as typed after its dot (series by name: x, not x[1] … x[40]). */
function namespaces(symbols: SheetSymbol[], ns?: string): Map<string, string[]> {
  const out = new Map<string, Set<string>>()
  for (const s of symbols) {
    // (A series' member is its series': a.x[3] is in a as x.)
    const name = nameAs(s.name, NAME_KIND.row)?.of ?? s.name
    const root = ns ?? memberOf(name)?.namespace
    const path = root === undefined ? undefined : pathWithin(name, root)
    const [inner, member] = ns === undefined ? [root, path?.[0]] : path ?? []
    if (inner === undefined || member === undefined) continue
    const set = out.get(inner) ?? new Set<string>()
    set.add(member)
    out.set(inner, set)
  }
  return new Map([...out].map(([inner, set]) => [inner, [...set]]))
}

/**
 * A namespace as a suggestion (`p` of `p.slope`, `H3O` of `r.H3O.n`), listing
 * what's after its dot. Below the values (COMPLETION_RANK), so after a dot the list is
 * grouped, the values and then what holds more, each in alphabetical order.
 */
const namespaceOption = (label: string, members: string[]): Completion => ({
  label, type: COMPLETION_TYPE.namespace, detail: members.map((m) => `${MEMBER_DOT}${m}`).join(' '), boost: COMPLETION_RANK.holder,
  info: () => infoNode(undefined, `Holds ${members.map((m) => `${label}${MEMBER_DOT}${m}`).join(', ')}: type a dot after it for them.`),
})

/**
 * Suggestions for names the sheet defines: variables, parameters and
 * functions, with a series offered as itself (t) and as t[n] for its
 * members (t__1, t__2, …), rather than member by member; its statistics are
 * offered after its name and a dot (seriesStatOptions).
 */
function nameOptions(visible: SheetSymbol[]): Completion[] {
  // Each series: how many members it has, and its first and last numbers.
  const series = new Map<string, { count: number; first: number; last: number }>()
  for (const s of visible) {
    const m = nameAs(s.name, NAME_KIND.row)
    if (s.kind !== SYMBOL_KIND.variable || !m) continue
    const known = series.get(m.of)
    series.set(m.of, known
      ? { count: known.count + (s.members ?? 1), first: Math.min(known.first, m.n), last: Math.max(known.last, m.n) }
      : { count: s.members ?? 1, first: m.n, last: m.n })
  }

  // A series' members aren't listed one by one (an imported column can have
  // thousands); the series offers t[n] for them instead, below.
  const options: Completion[] = visible
    // (Nor is a namespace, `p` of `p.slope`: its members are, as p.slope.)
    .filter((s) => s.kind !== SYMBOL_KIND.namespace)
    .filter((s) => !(s.kind === SYMBOL_KIND.variable && nameAs(s.name, NAME_KIND.row)))
    .map((s) => (s.kind === SYMBOL_KIND.function
      ? snippetCompletion(`${s.name}(\${})`, {
        label: s.name, type: COMPLETION_TYPE.function, detail: `(${s.params ?? ''})`, info: () => symbolInfo(s), boost: COMPLETION_RANK.function,
      })
      : { label: s.name, type: COMPLETION_TYPE.variable, detail: s.kind === SYMBOL_KIND.parameter ? SYMBOL_KIND.parameter : s.detail, info: () => symbolInfo(s), boost: COMPLETION_RANK.value }))

  for (const [base, { count, first, last }] of series) {
    const typed = typedName(base)
    const detail = `series (${count})`
    const range = `${symbolTex(seriesMemberName(base, first))} \\ldots ${symbolTex(seriesMemberName(base, last))}`
    // The series itself: what @table and @plot take, and a series can be made of, and a line of its own shows.
    options.push({
      label: typed, type: COMPLETION_TYPE.variable, detail, boost: COMPLETION_RANK.value,
      info: () => infoNode(range, `A series of ${count} values: ${typed}${MEMBER_DOT} for its statistics (${typed}${MEMBER_DOT}${SERIES_STAT_SUFFIX.avg}), `
        + `${typed}${MEMBER_INDEX.open}${first}${MEMBER_INDEX.close} for one of them.`),
    })
    // t[n]: one of its values; accepting it types the brackets, ready for the number.
    options.push(snippetCompletion(`${typed}${MEMBER_INDEX.open}\${n}${MEMBER_INDEX.close}`, {
      label: `${typed}${MEMBER_N}`, type: COMPLETION_TYPE.variable, detail, boost: COMPLETION_RANK.function,
      info: () => infoNode(range, `One of the series' ${count} values: its number in brackets, ${typed}${MEMBER_INDEX.open}${first}${MEMBER_INDEX.close}.`),
    }))
  }
  return options
}

/** A series' statistics, offered after its name and a dot (`t.`): avg, count, std, …, each as its member's name. */
const seriesStatOptions = (count: number): Completion[] =>
  SERIES_SUFFIXES.map(({ suffix, description }) => ({
    label: suffix.slice(MEMBER_DOT.length), type: COMPLETION_TYPE.variable, detail: `series (${count})`, info: description, boost: COMPLETION_RANK.statistic,
  }))

/** An `@` name being typed at the end of text, `@na` of `> as @na`, `@show.on`: from where a word starts, as the tree reads one. */
const BUILTIN_TYPED_IN_TEXT = regex(src`(?<!${NAME_CHAR})${lit(SIGIL)}(?:${NAME}${lit(MEMBER_DOT)})*${NAME_CHAR}*$`)

/**
 * A builtin being typed in text, `> as @na`, `# Plotting @show.only.`: what
 * it is, read as an `@` name being typed on a line of its own is (typingAt),
 * from the line's last token if it's text; undefined if none is.
 */
function builtinTypedInText(read: SyntaxNode): Typing | undefined {
  const last = tokensOf([read]).at(-1)?.token
  const typed = last?.t === TOKEN_KIND.text ? BUILTIN_TYPED_IN_TEXT.exec(last.text)?.[0] : undefined
  const typing = typed === undefined ? undefined : typingAt(lexExpression(typed))
  return typing?.kind === TYPING.builtin ? typing : undefined
}

/** Whether a builtin is called in text, as a value is drawn there: a function or a namespace, not a constant alone (a word), a block or a layout's word. */
const calledInText = (m: Member): boolean => !(m instanceof ConstantMember) && !(m instanceof BlockMember) && !m.chains

/** Suggestions for what’s being typed, from where the cursor is on the line. */
export function complete(ctx: CompletionContext): CompletionResult | null {
  const line = ctx.state.doc.lineAt(ctx.pos)
  const before = line.text.slice(0, ctx.pos - line.from)
  if (inDataBlock(ctx.state.doc, line.number)) return null
  // The line so far, read in its place. Prose has no names, except in a value being typed: `{{c_`.
  const read = readAs(ctx.state.doc, line.number, before).node
  const value = openValueAtEnd(read.parts)
  // `{dietz…`: the names the sheet defines to write in braces (chemistry's species'), where one starts (in prose too).
  const bracedSoFar = BRACED_SO_FAR.exec(before)
  if (bracedSoFar) {
    const named = [...visibleAt(ctx.state, line.number).values()].filter((s) => s.kind === SYMBOL_KIND.braced)
    if (named.length) {
      return {
        from: ctx.pos - bracedSoFar[1].length,
        options: named.map((s): Completion => ({ label: s.name, type: COMPLETION_TYPE.variable, detail: s.detail, info: () => symbolInfo(s) })),
        validFor: WORD_CHARS_SO_FAR,
      }
    }
  }
  // `@na` in text (prose, a heading, a title, a label): a builtin called bare there, as on a line of its own.
  const inText = value ? undefined : builtinTypedInText(read)
  if (!value && !inText && (isProseLine(before) || inNamelessBlock(ctx.state.doc, line.number))) return null

  // What's being typed, from the tokens of the line so far (or of the value being typed in text, `{{c_`).
  const typing = inText ?? typingAt(value ?? read.parts)
  const from = ctx.pos - (typing?.typed.length ?? 0)

  if (typing?.kind === TYPING.note) return null

  // `\…`: a Greek letter, typed as its character.
  const greek = greekCompletions(before, ctx.pos)
  if (greek) return greek
  if (!typing) return null

  switch (typing.kind) {
    // `@…`, `@chem.…`, `@sci.…`: the members of the namespace being typed in. Blocks, and
    // a layout's words, only at the start of a line, where blocks open; in a chained
    // namespace or a chain of words, the members not chosen yet.
    case TYPING.builtin: {
      const { path, lineStart, call } = typing
      // `@chem.substance({H2O}).`: the members of what the call makes (FunctionMember.made).
      const fn = call ? builtinFunction(path) : undefined
      const made = fn && !('error' in fn) ? fn.made(call!.node) : undefined
      if (made) {
        const options = made.members(call!.members).map((m): Completion => ({ label: m.name, type: COMPLETION_TYPE.variable, detail: m.detail, info: m.description }))
        return options.length ? { from, options, validFor: WORD_SO_FAR } : null
      }
      if (call?.members.length) return null
      // `@sci.`: the words that chain with the first (a layout block's, and step words), not chosen yet.
      const first = path.length ? BUILTINS.member(path[0]) : undefined
      if (first?.chains && BUILTINS.resolve(path)) {
        if (!lineStart || inText) return null
        const chosen = new Set(path)
        const options = first.chainable.filter((m) => !chosen.has(m.name)).flatMap((m) => memberOptions(m, ''))
        return { from, options, validFor: WORD_CHARS_SO_FAR }
      }
      const ns = namespaceAt(path)
      if (!ns || (ns.atLineStart && !lineStart && !inText)) return null
      const top = ns === BUILTINS
      const chosen = new Set(path)
      const members = ns.members.filter((m) => (inText ? calledInText(m) : lineStart || !m.atLineStart) && !(ns.chained && chosen.has(m.name)))
      const custom = top && !inText ? [...visibleAt(ctx.state, line.number).values()].filter((s) => s.kind === SYMBOL_KIND.constant) : []
      return {
        from,
        options: [
          ...members.flatMap((m) => memberOptions(m, top ? SIGIL : '')),
          ...custom.map((s): Completion => ({ label: s.name, type: COMPLETION_TYPE.constant, detail: 'your constant', info: () => symbolInfo(s) })),
        ],
        validFor: top ? BUILTIN_SO_FAR : WORD_CHARS_SO_FAR,
      }
    }

    // After a `:` on the name being assigned (`phi:3:de`): a display unit, `exact`, `sci` or `dec`.
    // (…on a name being unpacked, or on a function's result.)
    case TYPING.setting:
      if (!typing.typed && !ctx.explicit) return null
      return {
        from,
        options: [
          ...SETTING_WORDS.map((s): Completion => ({ label: s.name, type: s.name === PERCENT ? COMPLETION_TYPE.unit : COMPLETION_TYPE.keyword, detail: s.description })),
          ...unitOptions,
        ],
        validFor: LETTERS_SO_FAR,
      }

    // After a number or `to`, or in a compound unit (`m/s`): a unit.
    case TYPING.unit:
      if (!typing.typed && !ctx.explicit) return null
      return {
        from,
        options: typing.afterTo
          ? [{ label: PERCENT, type: COMPLETION_TYPE.unit, detail: SETTING_WORDS.find((s) => s.name === PERCENT)!.description }, ...unitOptions]
          : unitOptions,
        validFor: LETTERS_SO_FAR,
      }

    // `a.`: a namespace's members (a slice's series, a named import's columns, a named plot's fit);
    // `t.`: a series' statistics (and anything else it holds: x.slope, from a plot's fit).
    case TYPING.member: {
      const visible = visibleNames(ctx.state, line.number)
      const members = membersOf(visible, typing.namespace)
      const count = visible.reduce((n, s) => n + (nameAs(s.name, NAME_KIND.row)?.of === typing.namespace ? (s.members ?? 1) : 0), 0)
      // (A member that's a value and holds more, r.OH and r.OH.n, is offered as its value.)
      const own = new Set(members.filter((m) => m.kind !== SYMBOL_KIND.namespace).map((m) => m.name))
      const inner = [...namespaces(visible, typing.namespace)].filter(([name]) => !own.has(name)).map(([name, held]) => namespaceOption(name, held))
      const options = [...nameOptions(members.filter((m) => !nameAs(m.name, NAME_KIND.row))), ...inner, ...(count ? seriesStatOptions(count) : [])]
      if (!options.length) return null
      return { from, options, validFor: WORD_SO_FAR }
    }

    case TYPING.name:
      return { from, options: allNameOptions(visibleNames(ctx.state, line.number)), validFor: WORD_SO_FAR }
  }
}

/** The names usable on line `n` that are suggested as names (constants are suggested after @, and braced names in braces). */
const visibleNames = (state: EditorState, n: number) =>
  [...visibleAt(state, n).values()].filter((s) => s.kind !== SYMBOL_KIND.constant && s.kind !== SYMBOL_KIND.braced)

/** Every name that can be typed: the sheet's, its namespaces, mathjs's functions and constants, and keywords. */
function allNameOptions(visible: SheetSymbol[]): Completion[] {
  // A namespace's members are offered after its name and a dot, not here; it's offered itself.
  const own = visible.filter((s) => !memberOf(s.name))
  const names = new Set(own.map((s) => s.name))
  // (A series is offered as itself already, x, even when it holds more: x.slope.)
  for (const s of own) {
    const series = nameAs(s.name, NAME_KIND.row)?.of
    if (series) names.add(series)
  }
  const options = nameOptions(own)
  for (const [ns, members] of namespaces(visible)) {
    if (!names.has(ns)) options.push(namespaceOption(ns, members))
  }

  for (const f of BUILTIN_FUNCTIONS) {
    if (names.has(f.name)) continue
    options.push(snippetCompletion(`${f.name}(\${})`, { label: f.name, type: COMPLETION_TYPE.function, detail: f.signature, info: f.description }))
  }
  for (const c of MATH_CONSTANTS) {
    if (!names.has(c.name)) options.push({ label: c.name, type: COMPLETION_TYPE.constant, detail: c.description })
  }
  for (const k of KEYWORDS) options.push({ label: k.name, type: COMPLETION_TYPE.keyword, detail: k.description, boost: COMPLETION_RANK.keyword })

  return options
}

/** What may follow a name being typed while the list stays open (Greek letters included). */
const WORD_SO_FAR = regex(src`^${NAME_CHAR}*$`)

/** What may follow `@` being typed while the list of built-ins stays open. */
const BUILTIN_SO_FAR = regex(src`^${SIGIL}\w*$`)

/** Tab accepts a suggestion when the list is open. */
export const acceptOnTab: Command = acceptCompletion

// ---------------------------------------------------------------------------
// Which keys accept a suggestion
// ---------------------------------------------------------------------------

/** Tab only (the default, so Enter always starts a new line), or Tab and Enter. */
export const ACCEPT_KEYS = [
  { id: 'tab', name: 'Tab', description: 'Enter always starts a new line, even with suggestions showing.' },
  { id: 'tab-enter', name: 'Tab or Enter', description: 'Enter accepts a suggestion while the list is showing.' },
] as const
export type AcceptKeys = (typeof ACCEPT_KEYS)[number]['id']

/** Which keys accept a suggestion, as chosen last time in this browser. */
export function loadAcceptKeys(): AcceptKeys {
  const saved = readStored(STORAGE_KEYS.acceptKeys)
  return ACCEPT_KEYS.find((k) => k.id === saved)?.id ?? 'tab'
}

/** Remember which keys accept a suggestion (if storage is blocked, until reload). */
export function saveAcceptKeys(keys: AcceptKeys): void {
  writeStored(STORAGE_KEYS.acceptKeys, keys)
}

/** The suggestion list's keys (arrows, Escape, …), with Enter only if it accepts. */
const suggestionKeymap = (keys: AcceptKeys) =>
  Prec.highest(keymap.of(completionKeymap.filter((k) => k.key !== 'Enter' || keys === 'tab-enter')))

/** Holds the suggestion keys, so the setting can change them in a running editor. */
const suggestionKeys = new Compartment()

/** The suggestion keys for a new editor. */
export const acceptKeysSetting = (keys: AcceptKeys): Extension => suggestionKeys.of(suggestionKeymap(keys))

/** Change which keys accept a suggestion, in a running editor. */
export const reconfigureAcceptKeys = (keys: AcceptKeys) => suggestionKeys.reconfigure(suggestionKeymap(keys))

// ---------------------------------------------------------------------------
// Hover information
// ---------------------------------------------------------------------------

/**
 * Information on one of a series' members that isn't listed itself (only a
 * series' first and last are: an imported column can have thousands), from the
 * series' listed member: x[57], run1.x[57], a.x[3].
 */
function seriesMemberInfo(visible: Map<string, SheetSymbol>, name: string): HTMLElement | null {
  const numbered = nameAs(name, NAME_KIND.row)
  if (!numbered) return null
  for (const s of visible.values()) {
    if (s.kind !== SYMBOL_KIND.variable || !s.texOf || nameAs(s.name, NAME_KIND.row)?.of !== numbered.of) continue
    const tex = s.texOf(name)
    if (tex) return infoNode(tex, `${where(s)}; value at the end of its scope`)
  }
  return null
}

/**
 * The token under the pointer, at an offset on the line, among the line's tokens
 * as the tree reads it in its place (a block on one line's pieces in turn), and
 * the tokens of the node it's in; undefined if there's none.
 */
function tokenUnder(state: EditorState, n: number, offset: number): { at: TokenAt; tokens: readonly TokenAt[] } | undefined {
  const step = readAs(state.doc, n, state.doc.line(n).text)
  const tokens = tokensOf((step.pieces ?? [step]).map((s) => s.node))
  const under = (o: number) => tokens.find((t) => t.at <= o && o < t.at + t.token.text.length)
  const at = under(offset) ?? under(offset - 1)
  return at && { at, tokens }
}

/** What hovering shows: where it is in the document, and its information. */
export interface HoverInfo {
  readonly from: number
  readonly to: number
  readonly dom: HTMLElement
}

/**
 * Hover information at a position: what a name, unit, constant or keyword is,
 * from the token under the pointer as the tree reads its line (prose's values
 * and calls too); null if there's none.
 */
export function hoverAt(state: EditorState, pos: number): HoverInfo | null {
  const line = state.doc.lineAt(pos)
  if (inDataBlock(state.doc, line.number)) return null
  const found = tokenUnder(state, line.number, pos - line.from)
  if (!found) return null
  const { at: { token, at, parent }, tokens } = found
  const end = line.from + at + token.text.length
  const show = (from: number, dom: HTMLElement): HoverInfo => ({ from: line.from + from, to: end, dom })
  const visible = visibleAt(state, line.number)

  // `{dietzeite}`: a name in a formula (prose's too) that the sheet names, a species', is its formula.
  if (tokenRoleOf(token.t) === TOKEN_ROLE.formula) {
    const word = state.wordAt(pos)
    const named = word && visible.get(state.sliceDoc(word.from, word.to))
    return word && named?.kind === SYMBOL_KIND.braced ? { from: word.from, to: word.to, dom: symbolInfo(named) } : null
  }

  // A block's opener, `@sci.multiline {`, `@scope(Box) {`: its name's words up to the one under the pointer (its first, from its `@`).
  if (parent?.kind === NODE_KIND.blockName) {
    const words = tokens.filter((t) => t.parent === parent && t.token.t === TOKEN_KIND.word)
    const upTo = words.filter((t) => t.at <= at)
    const member = BUILTINS.resolve((upTo.length ? upTo : words.slice(0, 1)).map((t) => t.token.text))
    return member ? show(tokens.find((t) => t.parent === parent)!.at, memberInfo(member)) : null
  }
  // (Only a name, a unit or a keyword says anything: not prose's text, a note, a number, a bracket.)
  if (token.t !== TOKEN_KIND.word && token.t !== TOKEN_KIND.keyword) return null
  const name = token.text

  // `@c`, `@chem.mm.Na`: what the built-in member up to the word is (or, at the top, a constant of your own).
  if (parent?.kind === NODE_KIND.builtin) {
    const path = tokens.filter((t) => t.parent === parent && t.token.t === TOKEN_KIND.word && t.at <= at).map((t) => t.token.text)
    const from = tokens.find((t) => t.parent === parent)!.at
    const member = BUILTINS.resolve(path)
    if (member) return show(from, memberInfo(member))
    const own = path.length > 1 ? undefined : visible.get(`${SIGIL}${name}`)
    return own ? show(from, symbolInfo(own)) : null
  }
  // A unit: a word of a unit, as the tree reads one (after a number or `to`: m/s^2).
  if (parent?.kind === NODE_KIND.unit) {
    return isUnitName(name) ? show(at, infoNode(unitTex(name, shownOutside()), describeUnit(name) ?? `${name} (an SI unit)`)) : null
  }

  // A namespace's member, `a.x_1`, `r.H2O.m`: a word after a name and a dot (each a member's, back to the first).
  const i = tokens.findIndex((t) => t.at === at)
  const path: string[] = []
  let start = i
  while (tokens[start - 1]?.token.text === MEMBER_DOT && tokens[start - 1].parent === parent
    && tokens[start - 2]?.token.t === TOKEN_KIND.word && tokens[start - 2].parent === parent) {
    start -= 2
    path.unshift(tokens[start].token.text)
  }
  if (path.length) {
    const full = [...path, name].reduce(memberName)
    const member = visible.get(full)
    if (member) return show(tokens[start].at, symbolInfo(member))
    const inSeries = seriesMemberInfo(visible, full)
    return inSeries ? show(tokens[start].at, inSeries) : null
  }
  const symbol = visible.get(name)
  if (symbol) return show(at, symbolInfo(symbol))
  const inSeries = seriesMemberInfo(visible, name)
  if (inSeries) return show(at, inSeries)
  const builtin = BUILTIN_FUNCTIONS.find((f) => f.name === name)
  if (builtin) return show(at, infoNode(undefined, builtin.signature, builtin.description))
  const constant = MATH_CONSTANTS.find((c) => c.name === name)
  if (constant) return show(at, infoNode(undefined, constant.description))
  const keyword = KEYWORDS.find((k) => k.name === name)
  if (keyword) return show(at, infoNode(undefined, keyword.name, keyword.description))
  return null
}

/** Hover information, as a tooltip above what's hovered. */
const hoverInfo = hoverTooltip((view, pos) => {
  const info = hoverAt(view.state, pos)
  return info && { pos: info.from, end: info.to, above: true, create: () => ({ dom: info.dom }) }
}, { hoverTime: 400 })

// ---------------------------------------------------------------------------

/** Suggestions as you type, and hover information. */
export const intellisense: Extension = [
  symbolsField,
  // The suggestion keys come from acceptKeysSetting instead of the defaults (whose Enter always accepts).
  autocompletion({ override: [complete], icons: true, defaultKeymap: false }),
  greekOnSpace,
  hoverInfo,
  // A full theme (not a base theme), so it wins over CodeMirror's built-in light
  // tooltip styles; the colours come from the app theme.
  EditorView.theme({
    '.cm-tooltip': {
      backgroundColor: 'var(--surface)',
      color: 'var(--text)',
      border: '1px solid var(--border)',
      borderRadius: '6px',
      boxShadow: '0 6px 20px rgb(0 0 0 / 0.18)',
    },
    '.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--mono)', fontSize: '13px', maxHeight: '16em' },
    '.cm-tooltip-autocomplete > ul > li': { padding: '2px 8px 2px 4px', lineHeight: '1.5' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]': { backgroundColor: 'var(--selection)', color: 'var(--text)' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li:hover': { backgroundColor: 'var(--selection-match)' },
    '.cm-tooltip .cm-tooltip-arrow:before': { borderTopColor: 'var(--border)', borderBottomColor: 'var(--border)' },
    '.cm-tooltip .cm-tooltip-arrow:after': { borderTopColor: 'var(--surface)', borderBottomColor: 'var(--surface)' },
    '.cm-completionIcon': { color: 'var(--muted)' },
    '.cm-completionDetail': { color: 'var(--muted)', fontStyle: 'normal', fontFamily: 'var(--sans)', fontSize: '12px', marginLeft: '12px' },
    '.cm-completionMatchedText': { textDecoration: 'none', fontWeight: '700' },
    '.cm-completionInfo': { padding: '6px 10px', maxWidth: '360px' },
    '.cm-ms-info': { padding: '6px 10px', maxWidth: '420px', fontFamily: 'var(--sans)', fontSize: '13px' },
    '.cm-completionInfo .cm-ms-info': { padding: '0' },
    '.cm-ms-info__math': { fontSize: '15px', marginBottom: '2px', overflowX: 'auto' },
    '.cm-ms-info__text': { color: 'var(--muted)', fontSize: '12px' },
  }),
]
