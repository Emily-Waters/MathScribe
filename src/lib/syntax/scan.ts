/**
 * A line's text scanned once for what everything that reads it has to agree
 * on: where its strings are, where its note starts, and which bracket closes
 * which. Before this, each reader (the note's, the lexer's calls, a series'
 * `]`, settings, vectors) counted quotes and brackets its own way, and an
 * escaped quote, `"a\"b"`, ended a string for some of them and not others.
 *
 * - **A string** is quoted text, `"Mass of \"A\""`: from a `"` to the next `"`
 *   not escaped (STRING_ESCAPE takes the character after it as it is). A `"`
 *   that nothing closes isn't one: it's a stray character, as the lexer reads
 *   it (a later line's `"` doesn't close it: a line is read alone).
 * - **The note** starts at the first `//` outside a string.
 * - **Brackets** pair outside strings, each kind with its own (a `(` with a
 *   `)`, counting only round ones in between), so a stray bracket of another
 *   kind doesn't move where a call ends.
 */
import { lit, regex, src, inClass } from './patterns.ts'
import { BRACKET_PAIRS, OPENING_BRACKETS, QUOTE, STRING_ESCAPE } from './punctuation.ts'
import { COMMENT_START } from './text.ts'

/** A pattern's flag for matching at one position only (its lastIndex). */
const STICKY = 'y'

/** A closed string at a position: its quotes, escapes and all. */
const STRING_AT = regex(src`${QUOTE}(?:[^${inClass(QUOTE, STRING_ESCAPE)}]|${lit(STRING_ESCAPE)}.)*${QUOTE}`, STICKY)

/** The length of the closed string starting at `pos` (0 if there's none: no `"` there, or nothing closes it). */
export function stringAt(text: string, pos: number): number {
  STRING_AT.lastIndex = pos
  return STRING_AT.exec(text)?.[0].length ?? 0
}

/** A text scanned (scan): its strings, its note and its brackets. */
export interface Scanned {
  readonly text: string
  /** Where the note starts, at its `//`; -1 if there's none. */
  readonly noteAt: number
  /** Whether the character at `at` is in a string, its quotes included. */
  inString(at: number): boolean
  /** Where the bracket opened at `open` closes; -1 if nothing closes it (or there's no opening bracket there). */
  closing(open: number): number
  /** Where the bracket closed at `close` opened; -1 if nothing opened it (or there's no closing bracket there). */
  opening(close: number): number
}

/** What opens the bracket each closing one closes: `)` → `(`. */
const OPENED_BY: ReadonlyMap<string, string> = new Map(BRACKET_PAIRS.map((pair) => [pair.close, pair.open]))

function scanText(text: string): Scanned {
  const strings: [number, number][] = []
  const closes = new Map<number, number>()
  const opens = new Map<number, number>()
  // (One stack of open brackets for each kind, by what opens it: a kind pairs with its own only.)
  const stacks = new Map<string, number[]>()
  let noteAt = -1
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const length = c === QUOTE ? stringAt(text, i) : 0
    if (length) {
      strings.push([i, i + length])
      i += length - 1
      continue
    }
    if (noteAt < 0 && text.startsWith(COMMENT_START, i)) noteAt = i
    if (OPENING_BRACKETS.has(c)) {
      const stack = stacks.get(c) ?? []
      stack.push(i)
      stacks.set(c, stack)
      continue
    }
    const closed = OPENED_BY.get(c)
    const open = closed === undefined ? undefined : stacks.get(closed)?.pop()
    if (open !== undefined) {
      closes.set(open, i)
      opens.set(i, open)
    }
  }
  return Object.freeze({
    text,
    noteAt,
    inString: (at: number) => strings.some(([start, end]) => at >= start && at < end),
    closing: (open: number) => closes.get(open) ?? -1,
    opening: (close: number) => opens.get(close) ?? -1,
  })
}

/**
 * Texts scanned, by their text: the same line is asked about by its note's
 * reader, the lexer and the modules' rules in turn. (Oldest first out.)
 */
const scannedTexts = new Map<string, Scanned>()

/** How many texts are kept scanned (as many as the lexer keeps read: lexer.ts). */
const SCANNED_CACHE_SIZE = 20_000

/** A text scanned for its strings, its note and its brackets (Scanned). */
export function scan(text: string): Scanned {
  const cached = scannedTexts.get(text)
  if (cached) return cached
  const scanned = scanText(text)
  if (scannedTexts.size >= SCANNED_CACHE_SIZE) scannedTexts.delete(scannedTexts.keys().next().value!)
  scannedTexts.set(text, scanned)
  return scanned
}
