/**
 * A sheet as a tree of nodes: what was written, every character of it, in a
 * shape every part of MathScribe (the engine, the editor, modules) reads the
 * same way. Plain data, so it goes through JSON unchanged.
 *
 *   SheetTree   { schema, body }       the sheet: its schema's version, and its lines
 *   SyntaxNode  { kind, parts }        a line (later, a block), its parts in order
 *   Token       { t, text }            a run of the source's characters, of one kind
 *
 * Every character belongs to exactly one token, so the text is the tokens
 * joined in order (decode): text → tree → text gives back the text exactly.
 * Nothing in the tree is worked out from the rest (a line's name, its settings):
 * code reads that from the parts, so the tree never disagrees with itself.
 *
 * Kinds are declared once (registry.ts): the core's here, a module's by the
 * module, so the whole schema can be listed (introspection) and checked.
 */
import { SCHEMA_VERSION_MARK } from './syntax.ts'

/** A run of the source's characters, of one kind: `{ t: 'indent', text: '    ' }`. */
export interface Token {
  readonly t: string
  readonly text: string
}

/** A node: a line (or later, a block, a call), its kind and its parts in order. */
export interface SyntaxNode {
  readonly kind: string
  readonly parts: readonly Part[]
}

/** What a node holds: tokens, and nodes within it. */
export type Part = Token | SyntaxNode

/** Whether a part is a token (rather than a node). */
export const isToken = (part: Part): part is Token => 't' in part

/**
 * The schema a tree is written in, by version. When the tree's kinds change,
 * the version goes up and a tree in any other version simply isn't read: there
 * are no migrations, while MathScribe is a prototype. (Share links hold a
 * sheet's text, not its tree, so they don't depend on the version.)
 */
export const SCHEMA = { name: 'mathscribe', version: 17 } as const

/** The schema's version as a tree carries it: `mathscribe/3`. */
export const schemaId = (version: number) => `${SCHEMA.name}${SCHEMA_VERSION_MARK}${version}`

/** The schema this MathScribe reads, the only one: `mathscribe/3`. */
export const CURRENT_SCHEMA = schemaId(SCHEMA.version)

/** A whole sheet: the schema it's in, and its lines. */
export interface SheetTree {
  readonly schema: string
  readonly body: readonly SyntaxNode[]
}

// ---------------------------------------------------------------------------
// The core's kinds (a module declares its own: see registry.ts)
// ---------------------------------------------------------------------------

/** The core's kinds of token. */
export const TOKEN_KIND = {
  /** The spaces and tabs a line starts with. */
  indent: 'indent',
  /** Spaces and tabs between parts, or after the last. */
  space: 'space',
  /** What ends a line: `\n`, `\r\n` or `\r` (none on the last line, unless the text ends with one). */
  eol: 'eol',
  /** Text not read into finer parts: prose, raw LaTeX, a heading's title. */
  text: 'text',
  /** A comment, `// …`, kept as written. */
  comment: 'comment',
  /** What a line says, before its note: `m = 2.0 kg`, `@scope(Title) {`. */
  body: 'body',
  /** A note: `// the mass`, to the end of the line. */
  note: 'note',
  /** A heading's `#`s. */
  marks: 'marks',
  /** A line's mark, at its start or end: a paragraph's or a quote's `>`, a list's item's `-` or `1.`, a rule's `---`, displayed maths' `$$`. */
  marker: 'marker',
  /** LaTeX in inline maths, between its dollars and around its values: `x^2 = ` in `$x^2 = {{x^2}}$`. */
  tex: 'tex',
  /**
   * Emphasis marks in text, `*` or `**`: a run of them on its line; in a
   * statement, the marks of a bold or italic node (a mark nothing pairs is text).
   */
  emphasis: 'emphasis',
  /** A mark in text written as itself, after a `\`: `\*`, `\_`, `\$`. */
  escape: 'escape',
  /** An address: a link's, between its brackets (`https://example.com/run1` in `[the data](https://example.com/run1)`), or one in words, shown as typed. */
  address: 'address',
  /** A subscript in words, after a letter or digit: `_z` of `2p_z`, `_{max}`. */
  subscript: 'subscript',
  /** A block's opening brace, ending its opener. */
  blockOpen: 'blockOpen',
  /** A block's closing brace, its closing line's `}`. */
  blockClose: 'blockClose',
  /** Imported data's rows, as they are (indentation and line endings too). */
  rows: 'rows',

  // An expression's tokens (lexer.ts): mathjs's kinds, and MathScribe's.
  /** A number, as mathjs reads one: `2.00`, `1.2e-3`. */
  number: 'number',
  /**
   * A word: a name, as mathjs reads a symbol (`m`, `v_0`, `θ`), or one of a
   * unit's (`kg`, `s` in `kg/s^2`), as the node it's in says (NODE_KIND.unit).
   */
  word: 'word',
  /** MathScribe's `@`, before a built-in's name (NODE_KIND.builtin). */
  sigil: 'sigil',
  /** A word with a meaning of its own: mathjs's named delimiters (`to`, `mod`, …) and MathScribe's keywords (`pm`, `return`, …). */
  keyword: 'keyword',
  /** An operator, a bracket or a separator, as mathjs's delimiters: `+`, `(`, `,`, `==`. */
  delimiter: 'delimiter',
  /** A label in quotes, as a mathjs string: `"Mass of {Na^+}"`. */
  string: 'string',
  /** A character nothing reads (mathjs would say what's wrong when it's worked out). */
  unknown: 'unknown',
} as const

/** The core's kinds of node: lines, and the nodes holding a line and its body. */
export const NODE_KIND = {
  /** A line with nothing on it but spaces. */
  blank: 'blank',
  /** A line that's a comment: `// check the units`. */
  comment: 'comment',
  /** A calculation, or anything else no other kind of line is: `m = 2.0 kg  // mass`. */
  calc: 'calc',
  /** `# Title`: a heading. */
  heading: 'heading',
  /** `> Some prose`. */
  paragraph: 'paragraph',
  /** `@latex { \frac{a}{b} }`: raw LaTeX on one line. */
  latex: 'latex',
  /** `}`: the end of a block. */
  blockCloser: 'blockCloser',

  /** `@scope(Title) {`: a block's opener (any other line ending in a `{` that opens no other block too). */
  blockOpener: 'blockOpener',
  /** A `{ }` block: its opener, its lines, and its `}`. */
  block: 'block',
  /** `@list {`. */
  layoutOpener: 'layoutOpener',
  /** A layout block: its opener, its lines, and its `}`. */
  layout: 'layout',
  /** `@show.not.sub {`. */
  stepsOpener: 'stepsOpener',
  /** A `@show` block: its opener, its lines, and its `}`. */
  steps: 'steps',
  /** `@text(Title) {`, `@titlepage {`: prose up to its `}`. */
  proseOpener: 'proseOpener',
  /** A line of prose in one: a paragraph's, or one carrying on a quote's or a list's item. */
  proseLine: 'proseLine',
  /** `# Method` in a text block: a heading of its own (not numbered). */
  textHeading: 'textHeading',
  /** `> what they said` in a text block: a quote's line. */
  quote: 'quote',
  /** `- item` in a text block: a bulleted list's item. */
  bulletItem: 'bulletItem',
  /** `1. item` in a text block: a numbered list's item. */
  numberedItem: 'numberedItem',
  /** `---` in a text block: a rule across the page. */
  rule: 'rule',
  /** `$$…` in a text block: displayed maths, on this line, or starting on it. */
  displayMaths: 'displayMaths',
  /** `…$$` in a text block: a line ending displayed maths that started on a line before it (elsewhere, a paragraph's line). */
  displayMathsEnd: 'displayMathsEnd',
  /** A prose block: its opener, its lines, and its `}`. */
  prose: 'prose',
  /** `@latex {`: raw LaTeX up to a `}` on its own. */
  latexOpener: 'latexOpener',
  /** A line of raw LaTeX in one. */
  latexLine: 'latexLine',
  /** A raw LaTeX block: its opener, its lines, and its `}`. */
  latexBlock: 'latexBlock',
  /** `@constants {`. */
  constantsOpener: 'constantsOpener',
  /** A constant's line in one: `rho = 1000 kg/m^3`. */
  constantLine: 'constantLine',
  /** An `@constants` block: its opener, its lines, and its `}`. */
  constants: 'constants',
  /** `f(x, y) = {`: a function's block's opener, its head and its brace. */
  functionOpener: 'functionOpener',
  /** What a function's block gives back, if it gives anything back: `return z`. */
  functionReturn: 'functionReturn',
  /** A function's block: its opener, its lines (any a `{ }` block holds), and its `}`. */
  function: 'function',
  /** `@import("run1.csv")`. */
  importLine: 'importLine',
  /** Imported data's rows, indented under it, as one node. */
  data: 'data',
  /** An import: its line, and its data. */
  import: 'import',
  /**
   * One thing a body says (the sheet's, a block's): its indentation, then its
   * statement (a node of the line's kind: a calculation, a comment, a blank
   * line, a line of prose; over several lines if its brackets were open), then
   * the spaces, note and line ending after it.
   */
  entry: 'entry',
  /** A block's body, between its head and its closer: its entries, the blocks inside it, and rows. */
  body: 'body',
  // An expression's structure (expressions.ts): each holds the run of parts it was read from.
  /** Two terms and the operator between them (none for a product written without one, `2 x`): `a + b`, `v to km/h`. */
  binary: 'binary',
  /** An operator and the term after it: `-x`, `not a`. */
  prefix: 'prefix',
  /** A term and the operator after it, `5!`, `A'`; or a module's token that's the term's, a species, `n {H2O}`. */
  postfix: 'postfix',
  /** A term in round brackets: `(a + b)`. */
  group: 'group',
  /** Values in square brackets, separated by commas (rows by semicolons): `[1, 2, 3]`. */
  list: 'list',
  /** A term and what's picked from it in square brackets: `t[2]`, `t[1:3]`. */
  index: 'index',
  /** A term and a name after a dot: `t.avg`, `a.x`. */
  member: 'member',
  /** A condition, `?`, a value, `:`, and another value: `x > 0 ? x : 0`. */
  conditional: 'conditional',
  /** A range, `start:end` or `start:step:end`: `1:3` in `t[1:3]`. */
  range: 'range',
  /** An uncertainty asked for, `delta` and what it's of: `delta x`. */
  delta: 'delta',
  /** A value and its uncertainty: `2.0 m pm 0.1 m`. */
  uncertainty: 'uncertainty',
  /** Parts that fit nowhere in an expression, kept as written (a stray `)`, text after what was said). */
  error: 'error',
  /** Where a term should be and isn't, holding nothing (`2 +`, at its end). */
  missing: 'missing',
  /** A line carrying on a line whose brackets are open: `    5678,` in `val = [`. */
  continuation: 'continuation',

  // An expression's nodes (lexer.ts).
  /** A number (or a module's value, a vector) with its unit: `5.00 g`. */
  quantity: 'quantity',
  /**
   * A unit, after a number, `to`, or a name's `:`, as mathjs's units: its
   * words, the powers and the marks joining them, `kg*m/s^2`, `J/(mol K)`.
   */
  unit: 'unit',
  /**
   * An `@` name: a built-in constant or function, `@c`, `@chem.substance`: its
   * `@`, its path (words, with the dots between them) and, a constant's, its
   * precision (NODE_KIND.precision).
   */
  builtin: 'builtin',
  /** A constant's precision, after its name: `:4`, `:exact` in `@c:4`, `@c:exact`. */
  precision: 'precision',
  /** A call: what's called, and its arguments in brackets, `f(x)`, `@chem.substance({H2O})`. */
  call: 'call',
  /**
   * A call whose closing bracket isn't on its line: what's called, its `(`, and
   * its arguments to the end of the line (`@table(` carried on over the lines
   * after it, or half typed).
   */
  openCall: 'openCall',
  /** A value in text, `{{V:4 to mL}}`: its braces, and the expression between them. */
  value: 'value',
  /**
   * A value in text not closed, its expression running to the end of the text
   * (`{{c_`, half typed): its `{{`, and its expression so far. Not filled in: it's shown as typed.
   */
  openValue: 'openValue',
  /**
   * A builtin called in text, written bare, as a value is: its expression's
   * tokens, `@name(L)`, `@show.only.name.val { F }` (`{{ }}` is for any other value).
   */
  inlineCall: 'inlineCall',
  /** A label in quotes not closed, running to the end of the line (`"Moles in {{V`, half typed): its `"`, and its words and values so far. */
  openString: 'openString',
  /** Inline maths in text, `$x^2 = {{x^2}}$`: its dollars, and between them its LaTeX and the values in it. */
  maths: 'maths',
  /** A label in quotes, `"Moles of {Na^+} in {{V}}"`: its quotes, and between them its words and the values in them. */
  string: 'string',
  /** A cell of a row of cells (CONTENT.cells): its text's tokens, without the spaces around it. */
  cell: 'cell',
  /**
   * A block's `@` name, at the start of its opener: its `@`, its words, the
   * dots between them and each one's brackets, with what's in them as text
   * (`@list(1).multiline`, `@constants`, `@chem.species`, `@latex`).
   */
  blockName: 'blockName',
  /** A block's title, in its opener: its text's tokens (`**Forces** on m_1` in `@scope(## **Forces** on m_1) {`), without the spaces around it. */
  title: 'title',
  /** A link in text, `[the data](https://example.com/run1)`: its text's tokens in `[ ]`, then its address in `( )`. */
  link: 'link',
  /** Bold text, `**heavy**`: its marks, and what's between them. */
  bold: 'bold',
  /** Italic text, `*slanted*`: its marks, and what's between them. */
  italic: 'italic',
  /**
   * A piece of text's markup written over a line break, in a paragraph read
   * whole (`$a +` ⏎ `b$`): its pieces, each a token of the markup's kind, and
   * the line break between them (what ends the line, and starts the next).
   */
  overLines: 'overLines',

  // What a line assigns to, before its `=` (lexer.ts: lexLine).
  /** A name, with its settings: `v:3:km/h`, `n_Na:"Moles of {Na^+}"`. */
  assigned: 'assigned',
  /** A one-line function's head, with settings for what it gives back: `f(x, y):3`. */
  functionHead: 'functionHead',
  /** The names a tuple is unpacked into, each with its settings: `@tuple(r:3, theta:deg)`. */
  unpack: 'unpack',
  /**
   * One of a name's or a head's settings, its `:` and what's after it: `:3`,
   * `:km/h`, `:sci`, `:"Moles of {Na^+}"`, `:massName(H2O)`, a module's `:ijk`.
   */
  setting: 'setting',
} as const

/** Whether a kind of node is a call, closed on its line or not: its first part is what it calls. */
export const isCallKind = (kind: string): boolean => kind === NODE_KIND.call || kind === NODE_KIND.openCall

/** Whether a part is a unit: `m/s^2` after a number, `to` or a name's `:` (NODE_KIND.unit). */
export const isUnitPart = (part: Part | undefined): part is SyntaxNode => !!part && !isToken(part) && part.kind === NODE_KIND.unit

/** Whether a part is an `@` name: `@c`, `@chem.mm.Na:4` (NODE_KIND.builtin). */
export const isBuiltinPart = (part: Part | undefined): part is SyntaxNode & { readonly kind: typeof NODE_KIND.builtin } => !!part && !isToken(part) && part.kind === NODE_KIND.builtin

/** An `@` name's precision node, if it has one: `:4` in `@c:4`. */
const precisionNodeOf = (builtin: SyntaxNode): SyntaxNode | undefined =>
  builtin.parts.find((p): p is SyntaxNode => !isToken(p) && p.kind === NODE_KIND.precision)

/** An `@` name's path: its words, `chem`, `mm`, `Na` in `@chem.mm.Na:4`. */
export const builtinPath = (builtin: SyntaxNode): string[] =>
  builtin.parts.flatMap((p) => (isToken(p) && p.t === TOKEN_KIND.word ? [p.text] : []))

/** An `@` name's precision as written, its `:` too (`:4`, `:exact`); '' if it has none. */
export const builtinPrecision = (builtin: SyntaxNode): string =>
  precisionNodeOf(builtin)?.parts.map((p) => (isToken(p) ? p.text : '')).join('') ?? ''

/** An `@` name as written, without its precision: `@chem.mm.Na` in `@chem.mm.Na:4`. */
export const builtinName = (builtin: SyntaxNode): string =>
  builtin.parts.flatMap((p) => (isToken(p) ? [p.text] : [])).join('')

/** The core's contexts: what a line can be inside, which decides how it's read. */
export const LINE_CONTEXT = {
  /** The sheet, or a `{ }`, layout or function's block in it. */
  sheet: 'sheet',
  /** A `@text` block: Markdown, its lines grouped into paragraphs, quotes and list items. */
  prose: 'prose',
  /** A `@titlepage` block: each line one of its own. */
  titlePage: 'titlePage',
  /** An `@latex { }` block. */
  latex: 'latex',
  /** An `@constants { }` block. */
  constants: 'constants',
  /** Imported data's rows. */
  data: 'data',
  /** The lines carrying on a line whose brackets are open. */
  continued: 'continued',
} as const
