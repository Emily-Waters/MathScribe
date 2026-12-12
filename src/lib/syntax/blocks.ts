/**
 * What blocks look like: the braces that open and close them, `@scope { }` and
 * `@text { }`, `@latex { }`, the import line (whose data is indented under it),
 * and indentation. (Layout
 * blocks are in layout.ts, `@constants { }` in constants.ts.)
 */
import { CALL, LEADING_SPACES, MEMBER_DOT, NAME, NAME_CHAR, SIGIL, builtinOpening } from './lexical.ts'
import { inClass, lit, named, optional, regex, src, words, type Piece, type WordOf } from './patterns.ts'
import { CURLY_BRACKETS, QUOTE, ROUND_BRACKETS } from './punctuation.ts'

const { open: OPEN, close: CLOSE } = ROUND_BRACKETS

// ---------------------------------------------------------------------------
// Braces
// ---------------------------------------------------------------------------

/** A block's opening brace, at the end of its opener. */
export const BLOCK_OPEN = CURLY_BRACKETS.open

/** A block's closing brace, at the start of a line. */
export const BLOCK_CLOSE = CURLY_BRACKETS.close

/** What's in a block name's brackets: anything but brackets, or quoted text, which can hold them (`title "Mass (g)"`). */
export const BLOCK_ARGS = src`${lit(OPEN)}(?:${QUOTE}[^${inClass(QUOTE)}\n]*${QUOTE}|[^${inClass(OPEN, CLOSE, QUOTE)}\n])*${lit(CLOSE)}`

/**
 * A block's `@` name, at the start of its opener, with what's in its brackets
 * and any members (and what's in theirs): `@columns(3).list`, `@constants`,
 * `@chem.species`, `@latex`, `@table(title "Runs")`.
 */
export const BLOCK_NAME = regex(src`^${SIGIL}${NAME}(?:${BLOCK_ARGS})?(?:${lit(MEMBER_DOT)}${NAME}(?:${BLOCK_ARGS})?)*`)

/** Each word of a block's name, after its `@` (its groups: dot, before any but the first; name; args, with its brackets): `columns(3)`, `.list`. */
export const BLOCK_WORD = regex(src`${named('dot', optional(lit(MEMBER_DOT)))}${named('name', NAME)}${optional(named('args', BLOCK_ARGS))}`, 'g')

/** A word of a block's name, as the tree reads it: its name, and what's in its brackets if it has them (`columns(3)` → columns, 3). */
export interface BlockWord {
  readonly name: string
  readonly argument?: string
}

/** A block's opener, as the tree reads it: its name's words, and anything written between them and its `{` (a title, which only some take). */
export interface OpenerWords {
  readonly words: readonly BlockWord[]
  readonly title?: string
}

/**
 * The opener of a block named after `@`, alone on its line with its brace:
 * blockOpener(CONSTANTS_BLOCK) reads `@constants {` (a name can be a pattern:
 * `table(…)`, with what's in its brackets).
 */
export const blockOpener = (name: Piece) => regex(src`^${SIGIL}${name}\s*${lit(BLOCK_OPEN)}$`)

/** Whether a line closes a block: `}`, with anything after it. */
export const closesBlock = (text: string) => text.trimStart().startsWith(BLOCK_CLOSE)

// ---------------------------------------------------------------------------
// Titled blocks: @scope and @text
// ---------------------------------------------------------------------------

/**
 * The blocks titled by what's in their brackets: `@scope(## Kinematics) { }`,
 * whose variables are its own, gone after its `}`; and `@text(Discussion) { }`,
 * prose. The title is optional (`@scope {`), and a heading's `#`s make it one
 * at that level (`##` a subsection's), numbered with the headings; without
 * them it's a plain bold title. (The language tree's `@scope` and `@text`.)
 */
export const TITLED_BLOCK = words({ scope: 'scope', text: 'text' })
export type TitledBlockName = WordOf<typeof TITLED_BLOCK>

/**
 * A titled block's name and its title's brackets, at the start of its opener,
 * before its `{` (its groups: name; open, title and close, if it has a title).
 * The title is everything up to the last bracket before the `{`, so it can
 * hold brackets of its own: `@scope(Mass (g)) {`.
 */
export const TITLED_HEAD = regex(
  src`^${SIGIL}${named('name', src`(?:${TITLED_BLOCK.alternation})`)}(?!${NAME_CHAR})`
  + optional(src`\s*${named('open', lit(OPEN))}${named('title', '.*')}${named('close', lit(CLOSE))}`)
  + src`(?=\s*${lit(BLOCK_OPEN)}\s*$)`,
)

/** A titled block's opener, read: which block, and its title as written (empty without one). */
export interface TitledOpener {
  name: TitledBlockName
  title: string
}

/** A titled block's opener, `@scope(## Kinematics) {`, read; null if the line isn't one. */
export function readTitled(body: string): TitledOpener | null {
  const groups = TITLED_HEAD.exec(body)?.groups
  return groups ? { name: groups.name as TitledBlockName, title: (groups.title ?? '').trim() } : null
}

/** A titled block's opener as written: `@scope(## Kinematics) {`, `@text {`. */
export const titledOpenerText = (name: TitledBlockName, title = '') =>
  `${SIGIL}${name}${title ? `${OPEN}${title}${CLOSE}` : ''} ${BLOCK_OPEN}`

/** Whether LaTeX's braces balance, each `{` closed by a later `}` (escaped ones, `\{`, don't count). */
export function bracesBalance(latex: string): boolean {
  let depth = 0
  for (let i = 0; i < latex.length; i++) {
    const c = latex[i]
    if (c === '\\') i++
    else if (c === BLOCK_OPEN) depth++
    else if (c === BLOCK_CLOSE && --depth < 0) return false
  }
  return depth === 0
}

// ---------------------------------------------------------------------------
// `@latex { … }`
// ---------------------------------------------------------------------------

/**
 * `@latex { … }`: raw LaTeX, displayed but not worked out. Its lines go up to a
 * `}` on its own line, so they can be several (`\begin{aligned} … \end{aligned}`);
 * or it's all on one line, `@latex { \frac{a}{b} }`.
 */
export const LATEX_BLOCK = 'latex'

/** The opener of an `@latex { }` block (its group: rest, anything after its brace, for one on a single line). */
export const LATEX_OPENER = regex(src`^${SIGIL}${LATEX_BLOCK}\s*${lit(BLOCK_OPEN)}${named('rest', '.*')}$`)

/** Whether a line closes an `@latex { }` block: `}` on its own (a LaTeX line can start with one). */
export const closesLatex = (line: string) => line.trim() === BLOCK_CLOSE

// ---------------------------------------------------------------------------
// The import line
// ---------------------------------------------------------------------------

/** An import's call, `@import()` or `@import("run1.csv")`, anywhere in a line (its group: file, the file's name). */
const IMPORT_BRACKETS = src`${builtinOpening(CALL.import)}\s*${optional(src`${QUOTE}${named('file', src`[^${inClass(QUOTE)}]*`)}${QUOTE}`)}\s*${lit(CLOSE)}`

/** An import's call in a line, for the editor's file button (its group: file). */
export const IMPORT_CALL = regex(IMPORT_BRACKETS)

/** An import's call with a file named in it: `@import("run1.csv")`. */
export const importCall = (fileName: string) => `${SIGIL}${CALL.import}${OPEN}${QUOTE}${fileName}${QUOTE}${CLOSE}`

// ---------------------------------------------------------------------------
// Indentation
// ---------------------------------------------------------------------------

/** Spaces per indentation level, in the editor and the sheets it writes. */
export const INDENT_WIDTH = 4

/** One indentation level, as typed by Tab. */
export const INDENT = ' '.repeat(INDENT_WIDTH)

/** How far a line is indented, counting a tab as one level. */
export const indentOf = (line: string) => LEADING_SPACES.exec(line)![0].replaceAll(TAB, INDENT).length

/** A tab, which counts as one indentation level. */
const TAB = '\t'
