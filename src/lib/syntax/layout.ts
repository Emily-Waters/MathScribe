/**
 * Layout blocks: `@list(1).multiline {` … `}`. Their words (a layout, an
 * arrangement, display settings), each a builtin of its own, written bare and
 * chained, and LayoutSyntax, which reads and writes their openers.
 */
import type { BlockSettings, Columns, LayoutBlock } from '../sheet/blocks.ts'
import { MEMBER_DOT, NAME, NAME_CHAR, NAMESPACE, SIGIL } from './lexical.ts'
import { NOTATION, type Notation } from './settings.ts'
import { BLOCK_OPEN, TITLED_BLOCK, titledOpenerText } from './blocks.ts'
import { inClass, lit, named, oneOf, optional, regex, src, words, type WordOf } from './patterns.ts'
import { ROUND_BRACKETS } from './punctuation.ts'
import { DISPLAY, STEPS_SYNTAX, isStepsChainWord, type StepsChain } from './steps.ts'

const { open: OPEN, close: CLOSE } = ROUND_BRACKETS

// ---------------------------------------------------------------------------
// How lines are shown
// ---------------------------------------------------------------------------

/** `@multiline`: one `=` per row. */
export const MULTILINE = 'multiline'

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

/**
 * How a layout block lays out its lines: the layouts, each a block opened
 * `@list {` and closed by `}`, which arrange lines without scoping them
 * (unlike `@scope { }`), and a `@text { }` block's (blocks.ts):
 *   text        prose: lines join into paragraphs, nothing is worked out (`@text`'s,
 *               not a layout word)
 *   list        a list, bulleted, or numbered as its brackets say: list(1), list(a)
 *               (indent further for a sub-list)
 *   center      centered lines
 *   align       equations lined up at their first =, one under another (each row of
 *               an @align.multiline one at its own)
 *   titlepage   a page of its own, of prose: the first line is the title, bold and
 *               larger, and the lines under it are centered, each on its own
 */
export const LAYOUT_STYLE = words({
  text: 'text',
  list: 'list',
  center: 'center',
  align: 'align',
  titlepage: 'titlepage',
})
export type LayoutStyle = WordOf<typeof LAYOUT_STYLE>

/**
 * How a numbered list's items are marked, written in its brackets as its first
 * item would be: `@list(1)` 1, 2, 3; `(a)` a, b, c; `(A)` A, B, C; `(i)`
 * i, ii, iii; `(I)` I, II, III. A list without brackets is bulleted.
 */
export const LIST_MARKER = words({ number: '1', lowerLetter: 'a', upperLetter: 'A', lowerRoman: 'i', upperRoman: 'I' })
export type ListMarker = WordOf<typeof LIST_MARKER>

/**
 * A numbered list's sub-lists' marker, from its own: 1, a and i in turn (under
 * 1 it's a; under a or A, i; under i or I, 1). A bulleted list's sub-lists are bulleted.
 */
export const SUB_LIST_MARKER: Readonly<Record<ListMarker, ListMarker>> = {
  [LIST_MARKER.number]: LIST_MARKER.lowerLetter,
  [LIST_MARKER.lowerLetter]: LIST_MARKER.lowerRoman,
  [LIST_MARKER.upperLetter]: LIST_MARKER.lowerRoman,
  [LIST_MARKER.lowerRoman]: LIST_MARKER.number,
  [LIST_MARKER.upperRoman]: LIST_MARKER.number,
}

/** The layouts whose lines are prose rather than calculations: text blocks and title pages. */
export const PROSE_LAYOUTS: ReadonlySet<LayoutStyle> = new Set([LAYOUT_STYLE.text, LAYOUT_STYLE.titlepage])

/** The layouts that go inside prose, around some of its lines: `@center { }` in a `@text` block. */
export const LAYOUTS_IN_PROSE: ReadonlySet<LayoutStyle> = new Set([LAYOUT_STYLE.center])

/**
 * How a layout block's lines are arranged on the page, besides its layout, which
 * then applies within each part: `@columns { }` sets them side by side in
 * columns, `@columns(3).list { }`.
 */
export const LAYOUT_ARRANGEMENT = words({ columns: 'columns' })
export type LayoutArrangement = WordOf<typeof LAYOUT_ARRANGEMENT>

/**
 * How many columns a row of `@columns(n)` has: from 2 to 4 (more would be
 * too narrow on a page), 2 if a block with no breaks doesn't say.
 */
export const COLUMN_COUNT = { min: 2, max: 4, unbroken: 2 } as const

/**
 * What a layout block can have besides its layout: how every line inside is
 * shown (`@multiline {`, `@sci`), and `hidden`, which works the block out
 * without showing it. They combine with each other and with a layout:
 * `@list(1).multiline {`, `@sci.align {`.
 */
export const LAYOUT_MODIFIER = words({
  hidden: 'hidden',
  multiline: MULTILINE,
  sci: NOTATION.sci,
  dec: NOTATION.dec,
})
export type LayoutModifier = WordOf<typeof LAYOUT_MODIFIER>

/** The layouts written as words of a layout block: every one but text, which is `@text`'s. */
const LAYOUT_STYLES_WRITTEN: readonly LayoutStyle[] = LAYOUT_STYLE.words.filter((s) => s !== LAYOUT_STYLE.text)

/** A layout block's words, each a builtin of its own (`@center`): the layouts, the arrangements, then the display settings. */
export const LAYOUT_MEMBERS: readonly (LayoutStyle | LayoutArrangement | LayoutModifier)[] =
  [...LAYOUT_STYLES_WRITTEN, ...LAYOUT_ARRANGEMENT.words, ...LAYOUT_MODIFIER.words]

/** Whether a name is a layout block's word. */
const isLayoutMember = (name: string) => (LAYOUT_MEMBERS as readonly string[]).includes(name)

// ---------------------------------------------------------------------------
// Openers
// ---------------------------------------------------------------------------

/** A layout block's opener, read: its members as written, and the layout and settings they give. */
export interface LayoutOpener extends BlockSettings {
  members: string[]
  style?: LayoutStyle
  /** `columns`, `columns(n)`: the lines in columns (the breaks are found as the block is read). */
  columns?: Columns
  /** `list(1)`, `list(a)`: a numbered list's marker (a list without one is bulleted). */
  marker?: ListMarker
  /** Step words on the chain, `@align.sym.val`: the steps its lines show (a `@show` chain's, in the order written). */
  steps?: StepsChain
  /** A word that isn't a layout block's or a step. */
  error?: string
  /** Members that clash, such as .sci with .dec: the block still works, as described. */
  warning?: string
}

/** A word as written, read: its name, and what's in its brackets if it has them (`columns(3)` → columns, 3). */
export interface LayoutMember {
  name: string
  argument?: string
}

/**
 * How layout blocks' openers are written and read: `@list(1).multiline {`, a
 * chain of words that starts with one of them (any after it is read, so one
 * that isn't a layout's gets a message). They combine as written; where two can't both apply (two layouts,
 * .sci with .dec, a display setting on a title page), there's a warning, and the
 * first layout and the last of the others are used. A layout block has no
 * title: it's titled by a `@scope(…)` or `@text(…)` around it.
 */
export class LayoutSyntax {
  /** One word, with what's in its brackets if it has them: `columns(3)` (its groups: name, argument). */
  private static readonly MEMBER = regex(src`(?:^|${lit(MEMBER_DOT)})${named('name', NAME)}${optional(src`${lit(OPEN)}${named('argument', src`[^${inClass(OPEN, CLOSE)}\n]*`)}${lit(CLOSE)}`)}`, 'g')

  /**
   * The block's words at the start of some text, the first a layout's, then any
   * number after dots: `@list`, `@sci.multiline`, `@columns(3).list` (its
   * group: members). Any name after the first is read as a word, so one that
   * isn't a layout's gets a message rather than being taken for something else.
   */
  private static readonly NAME = src`${SIGIL}${named('members', src`(?:${oneOf(LAYOUT_MEMBERS)})(?:\([^()\n]*\))?(?:\.${NAME}(?:\([^()\n]*\))?)*`)}(?!${NAME_CHAR})`

  /** The opener: `@list {`, `@sci.multiline {` (its groups: members, and title, words before the `{`, which a layout block can't have). */
  private static readonly OPENER = regex(src`^${LayoutSyntax.NAME}${optional(src`\s+${named('title', '.*?')}`)}\s*\{$`)

  /** The words that take something in brackets: `columns(3)`, `list(a)`. */
  private static readonly BRACKETED: ReadonlySet<string> = new Set([LAYOUT_ARRANGEMENT.columns, LAYOUT_STYLE.list])

  /** The block's name as written, from its words: `@list`, `@sci.multiline`. */
  name(...members: string[]): string {
    return `${SIGIL}${members.join(MEMBER_DOT)}`
  }

  /** The opener as written: `@list {`. */
  openerText(members: readonly string[]): string {
    return `${this.name(...members)} ${BLOCK_OPEN}`
  }

  /** A block's opener as written, for messages: `@list {` (a `@show` block's, `@show.not.sub {`; a text block's, `@text(Discussion) {`). */
  openerOf(b: LayoutBlock): string {
    if (b.steps) return STEPS_SYNTAX.openerText(b.steps)
    // (A text block's title as its words: what's drawn of each of its pieces.)
    if (b.style === LAYOUT_STYLE.text) return titledOpenerText(TITLED_BLOCK.text, b.title?.map((s) => s.value).join(''))
    return this.openerText(b.members ?? [b.style ?? LAYOUT_STYLE.list])
  }

  /** An opener, `@list(1).multiline {`, read; null if the line isn't one. */
  read(body: string): LayoutOpener | null {
    const groups = LayoutSyntax.OPENER.exec(body)?.groups
    if (!groups) return null
    const parts = this.members(groups.members)
    const members = parts.map((p) => p.written)
    const opener: LayoutOpener = { members }
    const names = parts.map((p) => p.name)
    // (Still read as prose, so its lines aren't taken for calculations too.)
    if (names.includes(LAYOUT_STYLE.text)) {
      const others = members.filter((_, i) => names[i] !== LAYOUT_STYLE.text)
      const around = others.length ? `, inside ${this.openerText(others)}` : ''
      return { ...opener, style: LAYOUT_STYLE.text, error: `Prose is a ${SIGIL}${TITLED_BLOCK.text} block of its own: ${titledOpenerText(TITLED_BLOCK.text, groups.title ?? '')}${around}.` }
    }
    const unknown = names.find((x) => !isLayoutMember(x) && !isStepsChainWord(x))
    if (unknown) {
      return { ...opener, error: `${this.name(...members)}: ${unknown} isn't a layout's word or a step; a layout's are ${LAYOUT_MEMBERS.join(', ')}, and the steps are ${SIGIL}${NAMESPACE.show}'s.` }
    }
    // (Step words choose the steps its lines show, as a `@show` chain does.)
    const stepWords = names.filter((x) => !isLayoutMember(x))
    if (stepWords.length) {
      const read = STEPS_SYNTAX.wordsOf(stepWords, this.name(...members))
      if (read.error) return { ...opener, error: read.error }
      opener.steps = read.chain
    }
    if (groups.title) {
      return { ...opener, error: `${this.name(...members)} takes no title: put it on a block around it, ${titledOpenerText(TITLED_BLOCK.scope, groups.title)} (or ${titledOpenerText(TITLED_BLOCK.text, groups.title)} for prose).` }
    }
    // Only columns and list take something in brackets.
    const bracketed = parts.find((p) => p.argument !== undefined && !LayoutSyntax.BRACKETED.has(p.name))
    if (bracketed) return { ...opener, error: this.noBrackets(asMember(bracketed.name)) }
    const column = parts.findLast((p) => p.name === LAYOUT_ARRANGEMENT.columns)
    const counted = columnCount(column?.argument)
    if (counted.error) return { ...opener, error: counted.error }
    if (column) opener.columns = { count: counted.count, breaks: [] }
    const list = parts.find((p) => p.name === LAYOUT_STYLE.list)
    const marked = this.marker(asMember(LAYOUT_STYLE.list), list?.argument)
    if (marked.error) return { ...opener, error: marked.error }
    opener.marker = marked.marker
    const styles = names.filter(LAYOUT_STYLE.has)
    const modifiers = names.filter(LAYOUT_MODIFIER.has)
    const notations = modifiers.filter(NOTATION.has) as Notation[]
    opener.style = styles[0]
    opener.display = modifiers.includes(LAYOUT_MODIFIER.hidden) ? DISPLAY.hidden : undefined
    opener.multiline = modifiers.includes(LAYOUT_MODIFIER.multiline) || undefined
    opener.notation = notations.at(-1)
    const name = this.name(...members)
    const shown = [...modifiers.filter((x) => x !== LAYOUT_MODIFIER.hidden).map(asMember), ...stepWords.map((w) => `${MEMBER_DOT}${w}`)]
    const warnings = [
      styles.length > 1 && `${name} has more than one layout; it's laid out as ${asMember(styles[0])}.`,
      notations.length > 1 && `${name} has both ${NOTATION.words.map(asMember).join(' and ')}; the last, ${asMember(notations.at(-1)!)}, is used.`,
      opener.style && PROSE_LAYOUTS.has(opener.style) && shown.length > 0
        && `Nothing in ${this.name(opener.style)} is worked out, so ${shown.join(', ')} does nothing there.`,
      counted.warning,
    ].filter((w): w is string => !!w)
    if (warnings.length) opener.warning = warnings.join(' ')
    return opener
  }

  /** A list's marker, from what's in its brackets as written (none: bulleted), or what's wrong with it. */
  private marker(name: string, argument: string | undefined): { marker?: ListMarker; error?: string } {
    if (argument === undefined) return {}
    const written = argument.trim()
    if (LIST_MARKER.has(written)) return { marker: written }
    return { error: `${name}(…) takes how its items are numbered, as the first would be: ${LIST_MARKER.words.join(', ')}; `
      + `${written || 'nothing'} isn't one. Without brackets, ${name} is bulleted.` }
  }

  /** The message for brackets on a member that takes none. */
  private noBrackets(name: string): string {
    return `${name} takes nothing in brackets; only ${asMember(LAYOUT_ARRANGEMENT.columns)}(n) and ${asMember(LAYOUT_STYLE.list)}(1) do.`
  }

  /** The words of a chain as written, `sci.multiline` or `columns(3).list`: each as written, and read. */
  private members(chain: string): (LayoutMember & { written: string })[] {
    return [...chain.matchAll(LayoutSyntax.MEMBER)].map((m) => ({
      written: m[0].startsWith(MEMBER_DOT) ? m[0].slice(MEMBER_DOT.length) : m[0], name: m.groups!.name, argument: m.groups!.argument,
    }))
  }
}

/** Layout blocks' openers, read and written. */
export const LAYOUT_SYNTAX = new LayoutSyntax()

/** A word written as it is on its own, for messages: `@multiline`. */
const asMember = (m: string) => `${SIGIL}${m}`

/**
 * `columns`'s count, `@columns(3)`, read: a whole number from 2 to 4 (another is
 * rounded into that, with a warning), or what's wrong with it.
 */
function columnCount(argument: string | undefined): { count?: number; error?: string; warning?: string } {
  if (argument === undefined) return {}
  const written = Number(argument.trim())
  const name = `${asMember(LAYOUT_ARRANGEMENT.columns)}(n)`
  if (!argument.trim() || !Number.isFinite(written)) return { error: `${name} takes how many columns a row has, ${COLUMN_COUNT.min} to ${COLUMN_COUNT.max}: ${argument.trim() || 'nothing'} isn't a number.` }
  const count = Math.min(COLUMN_COUNT.max, Math.max(COLUMN_COUNT.min, Math.round(written)))
  return count === written ? { count } : { count, warning: `${name} has ${COLUMN_COUNT.min} to ${COLUMN_COUNT.max} columns a row; ${argument.trim()} is set as ${count}.` }
}

