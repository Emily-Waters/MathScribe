/**
 * Inside names: the variables MathScribe makes for itself, and how each kind is
 * named, built and read back. Every kind is built and parsed here and nowhere
 * else, so the two can't drift apart.
 *
 *   delta__F          F's uncertainty, `delta F` (δF; Delta__F is ΔF)
 *   at__c__5          the constant @c at 5 sig figs (at__c__x: @c:exact)
 *   held__x           a value a module holds for itself, shown as x (@solve's answer)
 *   unpacked__3       a tuple while `@tuple(a, b) = …` unpacks it
 *   unpacked__column2_5   row 5 of a table's unnamed column 2
 *   argument__3       the uncertainty of an argument a function's body asks for (`delta A`)
 *   a__x_1            a namespace's member, `a.x_1` (a named import or plot)
 *   t__3              a series' member, `t[3]` (a.x[3]: a__x__3)
 *   t__avg            a series' statistic, `t.avg` (as any member is)
 *
 * What each is, is kept as it's made (`MADE`), and asked of that, never read
 * back from the name: a name typed that only looks like one (`t__3`) isn't one.
 *
 * A series is made by name ([…], @import, a table's column, a condition), never
 * by numbering: t_1 and t1 are names like any other. Its members are its name
 * and a number, t[3], and its statistics members of it, t.avg, t.sum; a
 * named plot's fit is p.slope, p.intercept, p.r2 and p.chi2.
 */
import {
  CALL, EXACT_SETTING, MEMBER_DOT, MEMBER_INDEX, NAME, RANGE_COLON, SERIES_SUFFIXES, SIGIL, UNCERTAINTY_WORDS, regex, src, words,
  type Precision, type SeriesSuffix, type UncertaintyWord, type WordOf,
} from '../syntax.ts'

/** Between the parts of an inside name. */
export const JOIN = '__'

/** The first part of each kind of hidden name (besides uncertainties, which start with the word typed). */
export const HIDDEN_PREFIX = {
  constant: 'at',
  /** A value a module holds for itself, shown as the name it stands for: held__x. */
  held: 'held',
  unpacked: 'unpacked',
  /** A value put into text, `{{c_Na}}`, while it's worked out. */
  inline: 'inline',
  /** A function built in under @, as mathjs holds it: @tuple → builtin__tuple. */
  builtin: 'builtin',
  /** The uncertainty of an argument to a sheet's function whose body asks for it (`delta A`): argument__3. */
  argument: 'argument',
  /** What a call to a sheet's function given a series comes to, worked out by its body (`f(t)`): called__1. */
  called: 'called',
  /** What a function's block's return line gives back, while it's worked out: returned__value. */
  returned: 'returned',
  /** What a call makes, read for a member straight off it (`@chem.substance({H2O}).M`): made__1. */
  made: 'made',
} as const

/** A constant held at full precision: `@c:exact` → at__c__x. */
const EXACT_MARK = 'x'

/** The rows of a table's unnamed column: unpacked__column2_5. */
const COLUMN = 'column'

/** Words that start hidden names, so they can't name a namespace (delta.x would read as δx's). */
export const RESERVED_NAMESPACES: ReadonlySet<string> = new Set<string>([...UNCERTAINTY_WORDS, ...Object.values(HIDDEN_PREFIX)])

// ---------------------------------------------------------------------------
// What each made name is
// ---------------------------------------------------------------------------

/** Each kind of name made here that's asked what it is later. */
export const NAME_KIND = words({
  uncertainty: 'uncertainty', constant: 'constant', held: 'held', builtin: 'builtin', member: 'member', row: 'row', slice: 'slice', where: 'where',
})
export type NameKind = WordOf<typeof NAME_KIND>

/** What a made name is, as what made it said. */
type MadeName =
  /** F's uncertainty, `delta F`: the word it was asked with, and whose. */
  | { readonly kind: typeof NAME_KIND.uncertainty; readonly letter: UncertaintyWord; readonly of: string }
  /** A constant at a precision, `@c:5`: which. */
  | { readonly kind: typeof NAME_KIND.constant; readonly of: string }
  /** A value held for a name, shown as it (`held__x`): the name. */
  | { readonly kind: typeof NAME_KIND.held; readonly of: string }
  /** A built-in function, as the library holds it (`@tuple`): its name. */
  | { readonly kind: typeof NAME_KIND.builtin; readonly of: string }
  /**
   * A namespace's member, `a.x_1`: what it's a member of (`of`), and from the
   * outermost namespace, each member picked in turn (`r.H2O.m`: r, [H2O, m]).
   */
  | { readonly kind: typeof NAME_KIND.member; readonly of: string; readonly last: string; readonly namespace: string; readonly path: readonly string[] }
  /** A series' member, `t[3]`. */
  | { readonly kind: typeof NAME_KIND.row; readonly of: string; readonly n: number }
  /** The rows of a series where a condition holds, `x[t > 0.2 s]`: the series. */
  | { readonly kind: typeof NAME_KIND.where; readonly of: string }
  /** A slice of a series, `t[2:10:2]`. */
  | { readonly kind: typeof NAME_KIND.slice; readonly of: string; readonly spec: SliceSpec }

/**
 * Each name made here, and what it is, kept as it's made (TOKENS.md, step
 * 7c-iv): what a name is, is asked of what made it, never read back from its
 * text. (A name is one thing: made again, it's made the same.)
 */
const MADE = new Map<string, MadeName>()

/** A name made, kept with what it is. */
const made = (name: string, what: MadeName): string => {
  MADE.set(name, what)
  return name
}

/** What a made name is, if it's one of `kind`. */
const madeAs = <K extends NameKind>(name: string, kind: K): Extract<MadeName, { kind: K }> | undefined => {
  const what = MADE.get(name)
  return what?.kind === kind ? (what as Extract<MadeName, { kind: K }>) : undefined
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------

/** F's uncertainty, as typed: `delta F` → delta__F, `Delta F` → Delta__F. */
export const uncertaintyName = (letter: UncertaintyWord, of: string) => made(`${letter}${JOIN}${of}`, { kind: NAME_KIND.uncertainty, letter, of })

/** The constant @name at a precision: `@c:5` → at__c__5. */
export const constantRefName = (name: string, digits: Precision) =>
  made(`${HIDDEN_PREFIX.constant}${JOIN}${name}${JOIN}${digits === EXACT_SETTING ? EXACT_MARK : digits}`, { kind: NAME_KIND.constant, of: name })

/**
 * A function built in under @, as mathjs holds it: `@tuple(…)` → builtin__tuple(…).
 * (A name the sheet can't write, so its own functions never clash with one.)
 */
export const builtinFunctionName = (name: string) => made(`${HIDDEN_PREFIX.builtin}${JOIN}${name}`, { kind: NAME_KIND.builtin, of: name })

/** The function `@tuple(…)` makes a tuple with. */
export const TUPLE_FUNCTION = builtinFunctionName(CALL.tuple)

/** The function `@inv(x)` works 1/x out with. */
export const INV_FUNCTION = builtinFunctionName(CALL.inv)

/**
 * A value a module holds for itself, typeset as `x` and not listed as one of
 * the sheet's variables: x → held__x (@solve's answer, before it's assigned).
 */
export const heldName = (x: string) => made(`${HIDDEN_PREFIX.held}${JOIN}${x}`, { kind: NAME_KIND.held, of: x })

/** A tuple being unpacked (the `id`th). */
export const unpackedName = (id: number) => `${HIDDEN_PREFIX.unpacked}${JOIN}${id}`

/** Row `row` of a table's unnamed column `column`. */
export const unpackedColumnName = (column: number, row: number) =>
  seriesMemberName(`${HIDDEN_PREFIX.unpacked}${JOIN}${COLUMN}${column}`, row)

/** The uncertainty of an argument to a call (the `id`th), as the call is given it: argument__3. */
export const argumentUncertaintyName = (id: number) => `${HIDDEN_PREFIX.argument}${JOIN}${id}`

/** What the `id`th call on a line to a sheet's function given a series comes to: called__1. */
export const calledName = (id: number) => `${HIDDEN_PREFIX.called}${JOIN}${id}`

/** The `id`th thing a call makes, read for a member straight off the call (FunctionMember.made): made__1. */
export const madeName = (id: number) => `${HIDDEN_PREFIX.made}${JOIN}${id}`

/** A value in text while it's worked out (there's only ever one at a time). */
export const INLINE_VALUE_NAME = `${HIDDEN_PREFIX.inline}${JOIN}value`

/** What a function's block's return line gives back, while it's worked out (in the call's own scope). */
export const RETURNED_NAME = `${HIDDEN_PREFIX.returned}${JOIN}value`

/** A namespace's member: `a.x_1` → a__x_1. */
export const memberName = (namespace: string, member: string) => {
  // (A member's member, r.H2O.m: its path from the outermost namespace, r, H2O__m.)
  const outer = madeAs(namespace, NAME_KIND.member)
  const path = outer ? { namespace: outer.namespace, path: [...outer.path, member] } : { namespace, path: [member] }
  return made(`${namespace}${JOIN}${member}`, { kind: NAME_KIND.member, of: namespace, last: member, ...path })
}

/** A namespace's member's member, by its path: r, [H2O, m] → r__H2O__m (each made a member of the one before). */
export const memberPath = (namespace: string, path: readonly string[]) => path.reduce(memberName, namespace)

/**
 * A member's path within namespace `ns`, each member picked after it in turn:
 * r__H2O__m in r → [H2O, m]; in r__H2O → [m] (undefined if it isn't a member within it).
 */
export function pathWithin(name: string, ns: string): string[] | undefined {
  const path: string[] = []
  for (let what = madeAs(name, NAME_KIND.member); what; what = madeAs(what.of, NAME_KIND.member)) {
    path.unshift(what.last)
    if (what.of === ns) return path
  }
  return undefined
}

/** Whether a made name is in namespace `ns`, at any depth: p__x__3 and p__slope are p's (a series' row of a member, a member's member). */
export function isWithin(name: string, ns: string): boolean {
  for (let what = MADE.get(name); what && (what.kind === NAME_KIND.member || what.kind === NAME_KIND.row); what = MADE.get(what.of)) {
    if (what.of === ns) return true
  }
  return false
}

/**
 * A constant's inside name, as typed with or without its namespaces: `c` → c,
 * `chem.mm.Na` → chem__mm__Na (`chem__mm.Na`, with its first dot read already, too).
 */
export const constantKey = (typed: string) => typed.replaceAll(MEMBER_DOT, JOIN)

/** A constant's name as typed, from its inside name: chem__mm__Na → chem.mm.Na. */
export const typedConstant = (key: string) => key.replaceAll(JOIN, MEMBER_DOT)


/** Member `n` of a series, `t[3]`: t, 3 → t__3. */
export const seriesMemberName = (base: string, n: number) => made(`${base}${JOIN}${n}`, { kind: NAME_KIND.row, of: base, n })

/** A series' statistic, `t.avg`: t, avg → t__avg. */
export const seriesStatName = (base: string, suffix: SeriesSuffix) => memberName(base, suffix)

/**
 * The rows of a series where a condition holds, `x[t > 0.2 s]`, as a series of
 * its own: x__where3 (its number, one per series and condition: see the series
 * module's where.ts, which says how it's written and shown, describeName).
 */
export const whereName = (base: string, id: number) => made(`${base}${JOIN}${WHERE}${id}`, { kind: NAME_KIND.where, of: base })

/** What marks the rows where a condition holds, in their inside name: x__where3. */
const WHERE = 'where'

/** The series a name of the rows where a condition holds is of: x__where3 → x (undefined if it isn't one). */
export const whereOf = (name: string): string | undefined => madeAs(name, NAME_KIND.where)?.of

/**
 * Names made for something written in a way a name can't hold (a condition,
 * `x[t > 0.2 s]`), with how each is written and typeset; declared as they're
 * made (describeName), so messages and the output name them as written.
 */
const described = new Map<string, { readonly typed: string; readonly tex: string }>()

/** Say how a made name is written (`x[t > 0.2 s]`) and typeset. */
export const describeName = (name: string, typed: string, tex: string) => {
  described.set(name, { typed, tex })
}

/** How a made name is written and typeset, if it was described (describeName). */
export const describedName = (name: string) => described.get(name)

/**
 * Which of a series' members a slice takes, `t[2:10:2]`: from and to (by
 * number, both kept; below 0 from the end, `t[:-2]` all but the last), and
 * every `step`th; any can be left out.
 */
export interface SliceSpec {
  readonly from?: number
  readonly to?: number
  readonly step?: number
}

/** A slice's inside name: the series, `slice`, and each part given, marked by its letter: t[2:10:2] → t__slice_f2_t10_s2 (t[:-2]: t__slice_tm2, `m` its minus). */
const SLICE = { word: 'slice', from: 'f', to: 't', step: 's', between: '_', minus: 'm' } as const

/** A slice's bound in its inside name: 2, or m2 for −2. */
const sliceBound = (n: number) => (n < 0 ? `${SLICE.minus}${-n}` : String(n))

/** A slice of a series, `t[2:10:2]`, as the series it stands for: t__slice_f2_t10_s2 (t[::2]: t__slice_s2). */
export const sliceName = (base: string, spec: SliceSpec) =>
  made(`${base}${JOIN}${SLICE.word}${([[SLICE.from, spec.from], [SLICE.to, spec.to], [SLICE.step, spec.step]] as const)
    .map(([mark, n]) => (n === undefined ? '' : `${SLICE.between}${mark}${sliceBound(n)}`)).join('')}`, { kind: NAME_KIND.slice, of: base, spec })

/** A slice's series and what it takes: t__slice_f2_t10 → t, { from: 2, to: 10 } (null if it isn't one). */
export function parseSliceName(name: string): { of: string; spec: SliceSpec } | null {
  const slice = madeAs(name, NAME_KIND.slice)
  return slice ? { of: slice.of, spec: slice.spec } : null
}

/** Whether a name is a slice's, or one of its members' or statistics'. */
export const mayBeSlice = (name: string): boolean => {
  const what = MADE.get(name)
  return what?.kind === NAME_KIND.slice || ((what?.kind === NAME_KIND.row || what?.kind === NAME_KIND.member) && MADE.get(what.of)?.kind === NAME_KIND.slice)
}

/** A slice as typed: t[2:10:2], t[::2], t[3:]. */
export const typedSlice = (spec: SliceSpec) =>
  [spec.from, spec.to, ...(spec.step === undefined ? [] : [spec.step])].map((n) => (n === undefined ? '' : String(n))).join(SLICE_COLON)

/** Between a slice's from, to and step, as typed: t[2:10:2]. */
export const SLICE_COLON = RANGE_COLON

/**
 * The members a slice takes, of a series' members in order of their numbers
 * (each with its number): those from `from` to `to`, then every `step`th of them.
 */
/** A slice's from and to as members' numbers, one below 0 counted back from `last` (−1 is `last`). */
export function sliceBounds(spec: SliceSpec, last: number): { from?: number; to?: number } {
  const at = (n: number | undefined) => (n === undefined || n >= 0 ? n : last + 1 + n)
  return { from: at(spec.from), to: at(spec.to) }
}

export function sliceOf<T>(members: readonly (readonly [number, T])[], spec: SliceSpec): T[] {
  const { from, to } = sliceBounds(spec, members.reduce((last, [n]) => Math.max(last, n), 0))
  const kept = members.filter(([n]) => (from === undefined || n >= from) && (to === undefined || n <= to))
  return kept.filter((_, i) => i % (spec.step ?? 1) === 0).map(([, m]) => m)
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

const UNPACKED_START = `${HIDDEN_PREFIX.unpacked}${JOIN}`

/** A series' member's series and number: t__1 → t, 1; run1__x__12 → run1__x, 12 (null if it isn't one). */
export function parseNumberedName(name: string): { base: string; n: number } | null {
  const row = madeAs(name, NAME_KIND.row)
  return row ? { base: row.of, n: row.n } : null
}

/** Whose uncertainty a hidden name holds, and the word it was asked for with (null if it isn't one). */
export function parseUncertaintyName(name: string): { letter: UncertaintyWord; of: string } | null {
  const unc = madeAs(name, NAME_KIND.uncertainty)
  return unc ? { letter: unc.letter, of: unc.of } : null
}

export const isUncertaintyName = (name: string) => parseUncertaintyName(name) !== null

/** The constant a hidden name holds (null if it isn't one). */
export const parseConstantRefName = (name: string): string | null => madeAs(name, NAME_KIND.constant)?.of ?? null

/** The name a held value is shown as (null if it isn't one): held__x → x. */
export const parseHeldName = (name: string): string | null => madeAs(name, NAME_KIND.held)?.of ?? null

export const isUnpackedName = (name: string) => name.startsWith(UNPACKED_START)

/** A series' statistic's series and suffix: t__avg → t, avg (null if it isn't one: a member named as a statistic is one). */
export function parseSeriesStatName(name: string): { base: string; suffix: SeriesSuffix } | null {
  const member = madeAs(name, NAME_KIND.member)
  return member && Object.hasOwn(SERIES_SUFFIXES, member.last) ? { base: member.of, suffix: member.last as SeriesSuffix } : null
}

/** Hidden variables: made for the sheet's own use, not listed as its variables. */
export const isHiddenName = (name: string) =>
  isUncertaintyName(name) || parseConstantRefName(name) !== null || parseHeldName(name) !== null || isUnpackedName(name)
  || name === INLINE_VALUE_NAME || isArgumentUncertaintyName(name) || name.startsWith(`${HIDDEN_PREFIX.called}${JOIN}`)

/** Whether a name is an argument's uncertainty, as a call is given it (argument__3). */
export function isArgumentUncertaintyName(name: string): boolean {
  return name.startsWith(`${HIDDEN_PREFIX.argument}${JOIN}`)
}

/**
 * A namespace's member's namespace and each member picked from it in turn, from
 * the outermost: a__x_1 → a, [x_1]; r__H2O__m → r, [H2O, m]; a member of a
 * namespace's series, a__x__3 → a, [x, 3] (null if it isn't one).
 */
export function parseMemberName(name: string): { namespace: string; path: readonly string[] } | null {
  const member = madeAs(name, NAME_KIND.member)
  if (member) return { namespace: member.namespace, path: member.path }
  const row = madeAs(name, NAME_KIND.row)
  const of = row && madeAs(row.of, NAME_KIND.member)
  return of ? { namespace: of.namespace, path: [...of.path, String(row.n)] } : null
}

// (Members as typed, `a.x_1`, are read into their inside names from the line's tokens: engine/core/memberAccess.ts.)

/** A member as typed: a__x_1 → a.x_1, t__3 → t[3], builtin__tuple → @tuple (other names as they are). */
export function typedName(name: string): string {
  const said = described.get(name)
  if (said) return said.typed
  const slice = parseSliceName(name)
  if (slice) return `${typedName(slice.of)}${MEMBER_INDEX.open}${typedSlice(slice.spec)}${MEMBER_INDEX.close}`
  const numbered = parseNumberedName(name)
  if (numbered) return `${typedName(numbered.base)}${MEMBER_INDEX.open}${numbered.n}${MEMBER_INDEX.close}`
  // (A slice's statistic, t[2:4].avg.)
  const stat = mayBeSlice(name) ? parseSeriesStatName(name) : null
  if (stat && parseSliceName(stat.base)) return `${typedName(stat.base)}${MEMBER_DOT}${stat.suffix}`
  const builtin = madeAs(name, NAME_KIND.builtin)
  if (builtin) return `${SIGIL}${builtin.of}`
  const m = parseMemberName(name)
  // (A member's member, H2SO4__H__n, as typed: H2SO4.H.n.)
  return m ? [m.namespace, ...m.path].join(MEMBER_DOT) : name
}

/** Inside names in a message written back as typed: a__x_1 → a.x_1. */
export const readableMembers = (text: string) => text.replace(regex(src`\b${NAME}`, 'g'), typedName)
