/**
 * The series module's part of a sheet's tree: the settings after a `;` in a
 * table or plot (`@plot(t, x; fit linear, x from 0 to 2)`), kept as
 * one token: they have a language of their own (tableSettings.ts,
 * plotSettings.ts), which the ⚙ menus read and write; and a typed table,
 * `@table { … }`, its lines each a row of cells.
 */
import {
  BODY_END, CONTENT, LEADING_SPACES, LINE_CONTEXT, type LexRule, MEMBER_INDEX, type ModuleGrammar, NAME_CHAR_RE, SIGIL, closesBracket, token,
  TOKEN_CATEGORY, TOKEN_KIND, TOKEN_ROLE, TokenKind, KindExtension, NodeKind, type ModulePart, NODE_KIND, type ParseRule, type SyntaxNode, isCallKind, isToken, isTokenOf, node, ownedKinds,
  textOf, type Part, withUnitsAfter,
} from '../../lib/plugin.ts'
import { SERIES_CALL, SETTINGS_START, SPREAD, TYPED_TABLE_OPENER } from './syntax.ts'
import { SERIES_FORMAT_RULES } from './tidy.ts'

/** The series module's id (EngineModule.id): its kinds are `series.…`. */
export const SERIES_ID = 'series'

/** The series module's kinds of node: a typed table's. */
export const SERIES_NODE = ownedKinds(SERIES_ID, {
  /** `@table {`, or `@table(title "Runs") {`. */
  tableOpener: 'tableOpener',
  /** A row of a typed table: `1 | 12.3 g | pale blue`. */
  tableRow: 'tableRow',
  /** A typed table: its opener, its rows, and its `}`. */
  table: 'table',
})

/** The context of a typed table's lines: each a row of cells. */
const TABLE_CONTEXT = 'typedTable'

/** The series module's kinds of token. */
export const SERIES_TOKEN = ownedKinds(SERIES_ID, {
  /** The settings after a `;`: `fit linear, x from 0 to 2`. */
  settings: 'settings',
})


/** The calls with settings after a `;`, as typed: `@table`, `@plot`. */
const CALLS: ReadonlySet<string> = new Set(Object.values(SERIES_CALL).map((c) => `${SIGIL}${c}`))

/**
 * A call to `@table` or `@plot` with what's after the first `;` directly in it
 * (up to its `)`, or to the end if it's open) as one settings token, after any
 * spaces: they're read by their own language (tableSettings.ts, plotSettings.ts).
 */
function withSettings(call: SyntaxNode): SyntaxNode {
  const start = call.parts.findIndex((p) => isTokenOf(p, TOKEN_KIND.delimiter, SETTINGS_START))
  if (start < 0) return call
  const end = call.kind === NODE_KIND.call ? call.parts.length - 1 : call.parts.length
  const rest = call.parts.slice(start + 1, end).map(textOf).join('')
  const lead = LEADING_SPACES.exec(rest)![0]
  const settings = rest.slice(lead.length)
  return node(call.kind, [
    ...call.parts.slice(0, start + 1), ...(lead ? [token(TOKEN_KIND.space, lead)] : []),
    ...(settings ? [token(SERIES_TOKEN.settings, settings)] : []), ...call.parts.slice(end),
  ])
}

const SETTINGS_RULE: ParseRule = {
  describes: 'the settings after a ; in @table(…) or @plot(…), as one token',
  parse: (parts) => parts.map((p) => (!isToken(p) && isCallKind(p.kind) && CALLS.has(textOf(p.parts[0])) ? withSettings(p) : p)),
}

/**
 * Whether a `]`, after the parts `before` it, closes a list (not a member's
 * index): its `[` doesn't follow a name or a bracket (`t[1] m`: m there is a
 * name). A `]` whose `[` isn't in the parts closes one on a line before (a
 * series over several lines, read after what's carried, which leaves its `[`
 * out): a list's, as a member's index isn't written over lines.
 */
function closesList(part: Part, before: readonly Part[]): boolean {
  if (!isTokenOf(part, TOKEN_KIND.delimiter, MEMBER_INDEX.close)) return false
  let depth = 0
  for (let i = before.length - 1; i >= 0; i--) {
    if (isTokenOf(before[i], TOKEN_KIND.delimiter, MEMBER_INDEX.close)) depth++
    else if (isTokenOf(before[i], TOKEN_KIND.delimiter, MEMBER_INDEX.open) && depth-- === 0) {
      const said = before.slice(0, i).map(textOf).join('').trimEnd().at(-1)
      return said === undefined || !(NAME_CHAR_RE.test(said) || closesBracket(said))
    }
  }
  return true
}

/**
 * A list's `]` with the unit after it, which its values share (series.ts's
 * `withShared`): `[1, 2] s`, `[0.5, 0.6] g {NaCl}`, so it's read (and coloured)
 * as a unit, as after a number.
 */
const SHARED_UNIT_RULE: ParseRule = {
  describes: 'a unit after a list’s ], which its values share: [1, 2] s',
  parse: (parts) => withUnitsAfter(parts, closesList),
}

/** `...`, a series spread in place or the rest of one gathered, as one token (not three dots). */
const SPREAD_RULE: LexRule = {
  describes: 'a series spread in place, or the rest of one gathered: ... in [...x, 11 s] and [a, ...rest] = x',
  read: (pos, state) => (state.text.startsWith(SPREAD, pos) ? { parts: [token(TOKEN_KIND.delimiter, SPREAD)], length: SPREAD.length } : undefined),
}

/**
 * The series module's kinds of node and token, a call's settings with the rule
 * that makes them, and its rules for the core's: `...` read as one delimiter,
 * and a unit after a list's `]`, which its values share.
 */
export const SERIES_PARTS: readonly ModulePart[] = [
  new NodeKind({ kind: SERIES_NODE.tableOpener, describes: 'A typed table’s opener, with any settings in its brackets: @table(title "Runs") {' }),
  new NodeKind({ kind: SERIES_NODE.tableRow, describes: 'A row of a typed table, its cells between |s: 1 | 12.3 g | pale blue' }),
  new NodeKind({ kind: SERIES_NODE.table, describes: 'A typed table: its opener, its rows, and its }' }),
  // (A call's settings are words, read by their own language, not maths.)
  new TokenKind({
    kind: SERIES_TOKEN.settings, describes: 'The settings after a ; in @table(…) or @plot(…): fit linear, x from 0 to 2',
    category: TOKEN_CATEGORY.text, base: TOKEN_KIND.text, role: TOKEN_ROLE.text, parseRules: [SETTINGS_RULE],
  }),
  new KindExtension({ kind: TOKEN_KIND.delimiter, describes: 'a series spread in place, or the rest of one gathered: ...', lexRules: [SPREAD_RULE] }),
  new KindExtension({ kind: NODE_KIND.unit, describes: 'a unit after a list’s ], which its values share: [1, 2] s', parseRules: [SHARED_UNIT_RULE] }),
  // (When the sheet is formatted, a series' shared unit, species and uncertainty are written once, after its brackets.)
  new KindExtension({ kind: NODE_KIND.calc, describes: 'a series tidied: what its values share, written once after its brackets', formatRules: SERIES_FORMAT_RULES }),
  new KindExtension({ kind: NODE_KIND.constantLine, describes: 'a series constant tidied: what its values share, written once after its brackets', formatRules: SERIES_FORMAT_RULES }),
]

export const SERIES_GRAMMAR: ModuleGrammar = {
  contexts: [{ name: TABLE_CONTEXT, lineKind: SERIES_NODE.tableRow, content: CONTENT.cells }],
  syntaxes: [
    {
      kind: SERIES_NODE.tableOpener, contexts: [LINE_CONTEXT.sheet], content: CONTENT.opener,
      matches: (_, split) => TYPED_TABLE_OPENER.test(split().body),
      opens: { node: SERIES_NODE.table, context: TABLE_CONTEXT, ends: BODY_END.brace },
    },
  ],
}
