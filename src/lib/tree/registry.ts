/**
 * Every kind of node and token, declared once, with what it is and who owns it:
 * the core's, and each module's (a module declares its own kinds, as GraphQL's
 * `extend type` adds to one schema). A kind is declared once: two owners
 * declaring the same kind is an error, so modules can't clash.
 *
 * A kind's name says who owns it (TOKENS.md, "Ownership"): the core's are bare
 * (`call`, `number`), and a module's start with the module's id and a dot
 * (`chem.species`), so a saved tree shows each part's owner without the registry.
 *
 * What's declared can be listed (introspection): the editor, the docs and a
 * JSON Schema for checking trees from elsewhere are all made from it.
 */
import { NODE_KIND, TOKEN_KIND } from './nodes.ts'
import { KIND_OWNER_MARK } from './syntax.ts'
import { words, type WordOf } from '../syntax/patterns.ts'

/** Who declared a kind: the core, or a module by its id (EngineModule.id). */
export const CORE_OWNER = 'core'

/** Who owns a kind, by its name: the module whose id it starts with (`chem.species`: chem), or the core for a bare one. */
export function ownerOf(kind: string): string {
  const mark = kind.indexOf(KIND_OWNER_MARK)
  return mark < 0 ? CORE_OWNER : kind.slice(0, mark)
}

/** Whether a kind is the core's: bare, not a module's (`call`, not `chem.species`). */
export const isCoreKind = (kind: string): boolean => ownerOf(kind) === CORE_OWNER

/** A module's kinds, each named with the module's id before it: `ownedKinds('chem', { species: 'species' })` → `{ species: 'chem.species' }`. */
export function ownedKinds<O extends string, const K extends Record<string, string>>(owner: O, kinds: K): { readonly [P in keyof K]: `${O}${typeof KIND_OWNER_MARK}${K[P]}` } {
  return Object.freeze(Object.fromEntries(Object.entries(kinds).map(([key, name]) => [key, `${owner}${KIND_OWNER_MARK}${name}`]))) as never
}

/** A declared kind: its name, what it is, who declared it, and the kind it builds on, if it builds on one. */
export interface KindInfo {
  readonly kind: string
  readonly description: string
  readonly owner: string
  readonly base?: string
}

/**
 * What sort of thing a kind of token is, whoever declared it, so a rule can
 * apply to every token of a sort the same way (TOKENS.md, "Tokens"): layout
 * (spaces, indentation, line endings, notes, comments: between what's said,
 * never part of it), a word, a literal (a number, a label in quotes),
 * punctuation (an operator, a bracket, a block's brace), text (prose, raw
 * LaTeX, a title), or opaque (kept whole, read only by its owner: a formula).
 */
export const TOKEN_CATEGORY = words({
  layout: 'layout', word: 'word', literal: 'literal', punctuation: 'punctuation', text: 'text', opaque: 'opaque',
})
export type TokenCategory = WordOf<typeof TOKEN_CATEGORY>

/** A kind of token as it's declared: what it is, and its category. */
export interface TokenKindSpec {
  readonly describes: string
  readonly category: TokenCategory
}

/** A declared kind of token: as any kind, with its category. */
export interface TokenKindInfo extends KindInfo {
  readonly category: TokenCategory
}

/** The kinds declared so far, by name. */
const nodeKinds = new Map<string, KindInfo>()
const tokenKinds = new Map<string, TokenKindInfo>()

/**
 * Declare kinds into a table, each as `info` makes it from what's declared. A
 * kind named for another owner than the one declaring it (a module's without
 * its id, the core's with one), or declared by another owner already, is an error.
 */
function declare<S, I extends KindInfo>(into: Map<string, I>, what: string, owner: string, kinds: Record<string, S>, info: (kind: string, spec: S) => I): void {
  for (const [kind, spec] of Object.entries(kinds)) {
    if (ownerOf(kind) !== owner) {
      const named = owner === CORE_OWNER ? 'bare' : `${owner}${KIND_OWNER_MARK}…`
      throw new Error(`${owner} can't declare the ${what} kind "${kind}": its kinds are named ${named}.`)
    }
    const other = into.get(kind)
    if (other && other.owner !== owner) throw new Error(`The ${what} kind "${kind}" is ${other.owner}'s already, so ${owner} can't declare it too.`)
    into.set(kind, info(kind, spec))
  }
}

/** What a kind builds on, in its listing: nothing, or `{ base }`. */
const basedOn = (base: string | undefined) => (base === undefined ? {} : { base })

/** Declare kinds of node, each with what it is (`{ speciesBlock: 'Names for species, …' }`), and the kind they build on, if any. */
export const declareNodeKinds = (owner: string, kinds: Record<string, string>, base?: string) =>
  declare(nodeKinds, 'node', owner, kinds, (kind, description): KindInfo => ({ kind, description, owner, ...basedOn(base) }))

/** Declare kinds of token, each with what it is and its category, and the kind they build on, if any. */
export const declareTokenKinds = (owner: string, kinds: Record<string, TokenKindSpec>, base?: string) =>
  declare(tokenKinds, 'token', owner, kinds, (kind, { describes, category }): TokenKindInfo => ({ kind, description: describes, owner, category, ...basedOn(base) }))

/** A module's rules for a kind it doesn't own (kinds.ts KindExtension): whose, the kind, and what they add to it. */
export interface ExtensionInfo {
  readonly owner: string
  readonly kind: string
  readonly describes: string
}

/** The extensions declared, in the order they were. */
const extensions: ExtensionInfo[] = []

/** Declare that a module's rules extend a kind it doesn't own (the kind is declared already, by another owner). */
export const declareExtension = (owner: string, kind: string, describes: string) => {
  extensions.push({ owner, kind, describes })
}

/** Every extension declared, in the order they were (for the schema's listing). */
export const declaredExtensions = (): readonly ExtensionInfo[] => [...extensions]

/** A kind of token's category; undefined for a kind no one has declared (in a tree from elsewhere: check.ts says so). */
export const tokenCategoryOf = (kind: string): TokenCategory | undefined => tokenKinds.get(kind)?.category

/**
 * What a module's kind of token is, among the sorts of thing a sheet says
 * (so the editor, or anything else reading a tree, can treat it as one): a
 * formula (`{H2O}`), or text that's words rather than maths (a plot's settings).
 */
export const TOKEN_ROLE = words({ formula: 'formula', text: 'text' })
export type TokenRole = WordOf<typeof TOKEN_ROLE>

/** The role of each module's kind of token that has one. */
const tokenRoles = new Map<string, TokenRole>()

/** Declare what a module's kinds of token are (TOKEN_ROLE). */
export function declareTokenRoles(roles: Readonly<Record<string, TokenRole>>): void {
  for (const [kind, role] of Object.entries(roles)) tokenRoles.set(kind, role)
}

/** What a kind of token is, if it's a module's with a role declared. */
export const tokenRoleOf = (kind: string): TokenRole | undefined => tokenRoles.get(kind)

/** The kinds of node a module declares as values, which a unit after makes a quantity: vectors' `<3.0, 4.0> N`. */
const valueKinds = new Set<string>()

/** Declare a module's kinds of node that are values (see valueKinds). */
export function declareValueKinds(kinds: readonly string[]): void {
  for (const kind of kinds) valueKinds.add(kind)
}

/** Whether a kind of node is a value a unit can follow, as a number is (a module's: valueKinds). */
export const isValueKind = (kind: string): boolean => valueKinds.has(kind)

/** Every kind of node declared, in the order they were. */
export const declaredNodeKinds = (): readonly KindInfo[] => [...nodeKinds.values()]

/** Every kind of token declared, in the order they were. */
export const declaredTokenKinds = (): readonly TokenKindInfo[] => [...tokenKinds.values()]

/** Whether a kind of node, or of token, is declared. */
export const isNodeKind = (kind: string) => nodeKinds.has(kind)
export const isTokenKind = (kind: string) => tokenKinds.has(kind)

// The core's own (every one described: TypeScript checks none is left out).
declareNodeKinds(CORE_OWNER, {
  [NODE_KIND.blank]: 'A line with nothing on it but spaces',
  [NODE_KIND.comment]: 'A comment line, // …, never shown or worked out',
  [NODE_KIND.calc]: 'A calculation: m = 2.0 kg, with any note',
  [NODE_KIND.heading]: 'A heading: # Title, ## Title, ### Title',
  [NODE_KIND.paragraph]: 'A paragraph of prose: > Some prose',
  [NODE_KIND.latex]: 'Raw LaTeX on one line: @latex { \\frac{a}{b} }',
  [NODE_KIND.blockCloser]: 'The end of a block: }',
  [NODE_KIND.blockOpener]: 'A @scope block’s opener: @scope(Title) {, @scope(## Title) { for one titled as a subsection, or @scope {',
  [NODE_KIND.block]: 'A @scope block: its opener, its lines, and its }',
  [NODE_KIND.layoutOpener]: 'A layout block’s opener: @list(1) {',
  [NODE_KIND.layout]: 'A layout block: its opener, its lines, and its }',
  [NODE_KIND.stepsOpener]: 'A @show block’s opener, choosing the steps its lines show: @show.not.sub {',
  [NODE_KIND.steps]: 'A @show block: its opener, its lines, and its }',
  [NODE_KIND.proseOpener]: 'A prose block’s opener: @text(Title) {, @titlepage {',
  [NODE_KIND.proseLine]: 'A line of prose in a prose block: a paragraph’s, or one carrying on a quote or a list’s item',
  [NODE_KIND.textHeading]: 'A heading in a text block, not numbered: # Method, ## Method',
  [NODE_KIND.quote]: 'A quote’s line in a text block: > what they said',
  [NODE_KIND.bulletItem]: 'A bulleted list’s item in a text block: - item',
  [NODE_KIND.numberedItem]: 'A numbered list’s item in a text block: 1. item',
  [NODE_KIND.rule]: 'A rule across the page in a text block: ---',
  [NODE_KIND.displayMaths]: 'Displayed maths in a text block, on its line or starting on it: $$x^2$$, $$',
  [NODE_KIND.displayMathsEnd]: 'A line ending displayed maths started on a line before it: \\int x dx$$',
  [NODE_KIND.prose]: 'A prose block: its opener, its lines, and its }',
  [NODE_KIND.latexOpener]: 'A raw LaTeX block’s opener: @latex {',
  [NODE_KIND.latexLine]: 'A line of raw LaTeX in a raw LaTeX block',
  [NODE_KIND.latexBlock]: 'A raw LaTeX block: its opener, its lines, and its } on its own',
  [NODE_KIND.constantsOpener]: 'An @constants block’s opener: @constants {',
  [NODE_KIND.constantLine]: 'A constant in an @constants block: rho = 1000 kg/m^3',
  [NODE_KIND.constants]: 'An @constants block: its opener, its constants, and its }',
  [NODE_KIND.functionOpener]: 'A function’s block’s opener: its head and its {, f(x, y) = {',
  [NODE_KIND.functionReturn]: 'What a function’s block gives back, if it gives anything back: return z',
  [NODE_KIND.function]: 'A function’s block: its opener, its lines (any a @scope block holds), and its }',
  [NODE_KIND.importLine]: 'An import line: @import("run1.csv")',
  [NODE_KIND.data]: 'Imported data’s rows, as one node',
  [NODE_KIND.import]: 'An import: its line, and its data',
  [NODE_KIND.entry]: 'One thing a body says: its indentation, its statement (a node of its line’s kind, over several lines if its brackets were open), then its note and line ending',
  [NODE_KIND.body]: 'A block’s body, between its head and its closer: its entries, the blocks inside it, and rows',
  [NODE_KIND.binary]: 'Two terms and the operator between them (none for a product written without one, 2 x): a + b, v to km/h',
  [NODE_KIND.prefix]: 'An operator and the term after it: -x, not a',
  [NODE_KIND.postfix]: 'A term and the operator after it, 5!, A\'; or a module’s token that’s the term’s, a species, n {H2O}',
  [NODE_KIND.group]: 'A term in round brackets: (a + b)',
  [NODE_KIND.list]: 'Values in square brackets, separated by commas, rows by semicolons: [1, 2, 3]',
  [NODE_KIND.index]: 'A term and what’s picked from it in square brackets: t[2], t[1:3]',
  [NODE_KIND.member]: 'A term and a name after a dot: t.avg, a.x',
  [NODE_KIND.conditional]: 'A condition, ?, a value, :, and another value: x > 0 ? x : 0',
  [NODE_KIND.range]: 'A range, start:end or start:step:end: 1:3 in t[1:3]',
  [NODE_KIND.delta]: 'An uncertainty asked for, delta and what it’s of: delta x',
  [NODE_KIND.uncertainty]: 'A value and its uncertainty: 2.0 m pm 0.1 m',
  [NODE_KIND.error]: 'Parts that fit nowhere in an expression, kept as written',
  [NODE_KIND.missing]: 'Where a term should be and isn’t, holding nothing (2 +, at its end)',
  [NODE_KIND.continuation]: 'A line carrying on a line whose brackets are open: 5678, in val = [',
  [NODE_KIND.quantity]: 'A number (or a bracketed value with its uncertainty, or a module’s value, a vector) with its unit: 5.00 g, (2.0 pm 0.1) kg',
  [NODE_KIND.call]: 'A call: what’s called, and its arguments in brackets, f(x), @chem.substance({H2O})',
  [NODE_KIND.unit]: 'A unit (after a number, to, or a name’s :): its words, powers and the marks joining them, kg*m/s^2, J/(mol K)',
  [NODE_KIND.builtin]: 'An @ name: its @, its path (words and dots) and a constant’s precision, @c, @chem.mm.Na:4',
  [NODE_KIND.precision]: 'A constant’s precision after its name, :4 or :exact in @c:4',
  [NODE_KIND.openCall]: 'A call whose closing bracket isn’t on its line: what’s called, its (, and its arguments to the end of the line, @table(',
  [NODE_KIND.value]: 'A value in text: its braces, and the expression between them, {{V:4 to mL}}',
  [NODE_KIND.openValue]: 'A value in text not closed, to the end of the text: its {{ and its expression so far, {{c_',
  [NODE_KIND.inlineCall]: 'A builtin called in text, written bare: its expression, @name(L), @show.only.name.val { F }',
  [NODE_KIND.openString]: 'A label in quotes not closed, to the end of the line: its " and its words and values so far, "Moles in {{V',
  [NODE_KIND.link]: 'A link in text: its text in [ ], then its address in ( ), [the data](https://example.com/run1)',
  [NODE_KIND.bold]: 'Bold text: its marks, and what’s between them, **heavy**',
  [NODE_KIND.italic]: 'Italic text: its marks, and what’s between them, *slanted*',
  [NODE_KIND.overLines]: 'Markup in text written over a line break, in a paragraph read whole: its pieces, and the line break between them, $a + ⏎ b$',
  [NODE_KIND.maths]: 'Inline maths in text: its dollars, and between them its LaTeX and the values in it, $x^2 = {{x^2}}$',
  [NODE_KIND.string]: 'A label in quotes: its quotes, and between them its words and the values in them, "Moles of {Na^+} in {{V}}"',
  [NODE_KIND.cell]: 'A cell of a row of cells: its text, read as text, without the spaces around it, 12.3 g in 1 | 12.3 g | pale blue',
  [NODE_KIND.blockName]: 'A block’s @ name, at the start of its opener: its @, its words, their dots and brackets, @list(1).multiline, @constants, @latex',
  [NODE_KIND.title]: 'A block’s title, in its opener: its text, read as text, without the spaces around it, **Forces** on m_1 in @scope(## **Forces** on m_1) {',
  [NODE_KIND.assigned]: 'The name a line assigns, with its settings, before its =: v:3:km/h; or one of the names it unpacks into, r:3 in @tuple(r:3, theta)',
  [NODE_KIND.functionHead]: 'A one-line function’s head, with settings for what it gives back, before its =: f(x, y):3',
  [NODE_KIND.unpack]: 'The names a tuple is unpacked into, each with its settings, before its =: @tuple(r:3, theta:deg)',
  [NODE_KIND.setting]: 'One of a name’s or a head’s settings, its : and what’s after it: :3, :km/h, :sci, :"Moles", :massName(H2O)',
} satisfies Record<(typeof NODE_KIND)[keyof typeof NODE_KIND], string>)
declareTokenKinds(CORE_OWNER, {
  [TOKEN_KIND.indent]: { describes: 'The spaces and tabs a line starts with', category: TOKEN_CATEGORY.layout },
  [TOKEN_KIND.space]: { describes: 'Spaces and tabs between parts, or after the last', category: TOKEN_CATEGORY.layout },
  [TOKEN_KIND.eol]: { describes: 'What ends a line: \\n, \\r\\n or \\r', category: TOKEN_CATEGORY.layout },
  [TOKEN_KIND.text]: { describes: 'Text not read into finer parts: prose, raw LaTeX, a heading’s title', category: TOKEN_CATEGORY.text },
  [TOKEN_KIND.comment]: { describes: 'A comment, // …', category: TOKEN_CATEGORY.layout },
  [TOKEN_KIND.body]: { describes: 'What a line says, before its note', category: TOKEN_CATEGORY.text },
  [TOKEN_KIND.note]: { describes: 'A note, // … after what a line says, to the end of the line', category: TOKEN_CATEGORY.layout },
  [TOKEN_KIND.marks]: { describes: 'A heading’s #s', category: TOKEN_CATEGORY.punctuation },
  [TOKEN_KIND.marker]: { describes: 'A line’s mark: a paragraph’s or a quote’s >, a list’s item’s - or 1., a rule’s ---, displayed maths’ $$', category: TOKEN_CATEGORY.punctuation },
  [TOKEN_KIND.tex]: { describes: 'LaTeX in inline maths, between its dollars and around its values: x^2 =  in $x^2 = {{x^2}}$', category: TOKEN_CATEGORY.text },
  [TOKEN_KIND.emphasis]: { describes: 'Emphasis marks in text, * or **: a run of them on its line; in a statement, a bold or italic node’s', category: TOKEN_CATEGORY.punctuation },
  [TOKEN_KIND.escape]: { describes: 'A mark in text written as itself, after a \\: \\*, \\_, \\$', category: TOKEN_CATEGORY.text },
  [TOKEN_KIND.address]: { describes: 'An address, a link’s or one in words, shown as typed: https://example.com/run1', category: TOKEN_CATEGORY.literal },
  [TOKEN_KIND.subscript]: { describes: 'A subscript in words, after a letter or digit: _z of 2p_z, _{max}', category: TOKEN_CATEGORY.text },
  [TOKEN_KIND.blockOpen]: { describes: 'A block’s opening brace, ending its opener', category: TOKEN_CATEGORY.punctuation },
  [TOKEN_KIND.blockClose]: { describes: 'A block’s closing brace, its closing line’s }', category: TOKEN_CATEGORY.punctuation },
  [TOKEN_KIND.rows]: { describes: 'Imported data’s rows, as they are', category: TOKEN_CATEGORY.text },
  [TOKEN_KIND.number]: { describes: 'A number, as mathjs reads one: 2.00, 1.2e-3', category: TOKEN_CATEGORY.literal },
  [TOKEN_KIND.word]: { describes: 'A word: a name, as mathjs reads a symbol (m, v_0, θ), or a unit’s (kg, s in kg/s^2), as its node says', category: TOKEN_CATEGORY.word },
  [TOKEN_KIND.sigil]: { describes: 'MathScribe’s @, before a built-in’s name: @c', category: TOKEN_CATEGORY.punctuation },
  [TOKEN_KIND.keyword]: {
    describes: 'A word with a meaning of its own: mathjs’s named delimiters (to, mod, …) and MathScribe’s keywords (pm, return, …)',
    category: TOKEN_CATEGORY.word,
  },
  [TOKEN_KIND.delimiter]: {
    describes: 'An operator, a bracket or a separator, as mathjs’s delimiters: +, (, ,, ==', category: TOKEN_CATEGORY.punctuation,
  },
  [TOKEN_KIND.string]: { describes: 'A label’s words, in its quotes and around its values: Moles of {Na^+} in  in "Moles of {Na^+} in {{V}}"', category: TOKEN_CATEGORY.literal },
  [TOKEN_KIND.unknown]: { describes: 'A character nothing reads', category: TOKEN_CATEGORY.opaque },
} satisfies Record<(typeof TOKEN_KIND)[keyof typeof TOKEN_KIND], TokenKindSpec>)
