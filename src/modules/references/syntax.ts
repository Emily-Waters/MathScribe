/**
 * The references module's syntax: the list of references, `@references { … }`
 * (its style in its brackets, `@references(style mla) {`), a reference a line;
 * a citation of them in text, `@cite[1]`; and the punctuation the citation
 * styles write them with.
 */
import {
  BLOCK_ARGS, EMPHASIS_MARK, ROUND_BRACKETS, SEPARATOR, SIGIL, SQUARE_BRACKETS, SUBSCRIPT, TEXT_ESCAPE, blockOpener, inClass, lit, named, optional, regex, src,
  words, type WordOf,
} from '../../lib/plugin.ts'

/** The block of references, written after @: `@references { … }`. */
export const REFERENCES_BLOCK = 'references'

/** What it's called, as typed: `@references`. */
export const REFERENCES_NAME = `${SIGIL}${REFERENCES_BLOCK}`

/** Its opener: `@references {`, or with its settings in brackets, `@references(style mla) {`. */
export const REFERENCES_OPENER = blockOpener(src`${REFERENCES_BLOCK}${optional(BLOCK_ARGS)}`)

/** A citation, written after @: `@cite[1]`. */
export const CITE = 'cite'

/** A citation as typed starts with this: `@cite`. */
export const CITE_NAME = `${SIGIL}${CITE}`

/** What a citation cites: its references' numbers, between square brackets, `@cite[1]` or `@cite[1, 3]`. */
const CITED = src`\s*\d+(?:\s*${lit(SEPARATOR)}\s*\d+)*\s*`

/** A citation in text: `@cite[2]`, `@cite[1, 3]` (its group `cited`: the numbers). */
const CITATION_SOURCE = src`${lit(CITE_NAME)}${lit(SQUARE_BRACKETS.open)}${named('cited', CITED)}${lit(SQUARE_BRACKETS.close)}`

/** Every citation in some text. */
export const CITATIONS = regex(CITATION_SOURCE, 'g')

/** A citation at a position (for the tree: `lastIndex` set first). */
export const CITATION_AT = regex(CITATION_SOURCE, 'y')

/** A citation's numbers, from its `cited` group: `1, 3` → [1, 3]. */
export const citedNumbers = (cited: string): number[] => cited.split(SEPARATOR).map((n) => Number(n.trim()))

/** A citation as it's written, for its numbers: `@cite[1, 3]`. */
export const citationText = (numbers: readonly number[]) =>
  `${CITE_NAME}${SQUARE_BRACKETS.open}${numbers.join(`${SEPARATOR} `)}${SQUARE_BRACKETS.close}`

/** The citation styles. */
export const CITATION_STYLE = words({ harvard: 'harvard', mla: 'mla' })
export type CitationStyleName = WordOf<typeof CITATION_STYLE>

/** The kinds of reference: what's cited, which says what each style writes of it. */
export const REFERENCE_TYPE = words({ book: 'book', article: 'article', website: 'website' })
export type ReferenceType = WordOf<typeof REFERENCE_TYPE>

/** The words of a reference's line: `author "Smith, John", year 2020, title "Physics"`. */
export const REFERENCE_WORD = {
  type: 'type',
  author: 'author',
  year: 'year',
  title: 'title',
  publication: 'publication',
  publisher: 'publisher',
  place: 'place',
  edition: 'edition',
  volume: 'volume',
  issue: 'issue',
  pages: 'pages',
  doi: 'doi',
  url: 'url',
  accessed: 'accessed',
} as const

/** The word of the list's own setting: `@references(style mla)`. */
export const STYLE_WORD = 'style'

/** Between an author's family name and given names, as written: `"Smith, John Ronald"`. */
export const NAME_SEPARATOR = SEPARATOR

/**
 * The punctuation the citation styles write with: around a citation and a
 * Harvard year, between names and items, after a sentence, and around titles.
 */
export const MARK = {
  open: '(',
  close: ')',
  /** Between items in a list (names, an MLA container's parts). */
  comma: ', ',
  /** Between citations in one: `(Smith, 2020; Lee, 2019)`. */
  between: '; ',
  period: '.',
  colon: ': ',
  space: ' ',
  /** A range of pages, as typed (`45-67`) and as set (`45–67`). */
  hyphen: '-',
  dash: '–',
  /** Around an article's title: Harvard's ‘…’, MLA's “…”. */
  single: { open: '‘', close: '’' },
  double: { open: '“', close: '”' },
} as const

/** Text in italics, in a sheet's text: `*Physics*`. */
export const italic = (text: string) => `${EMPHASIS_MARK}${text}${EMPHASIS_MARK}`

/** What an address can't hold as a link's in a sheet's text (a bracket would end it), each written as the web encodes it: `(` → `%28`. */
const NOT_IN_ADDRESS = regex(src`[\s${inClass(ROUND_BRACKETS.open, ROUND_BRACKETS.close, SQUARE_BRACKETS.open, SQUARE_BRACKETS.close)}]`, 'g')

/** A character as the web encodes it in an address: `(` → `%28`. */
const encoded = (c: string) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`

/** A link in a sheet's text, `[text](address)`: its address encoded where a bracket or space would end it (`…_(Strom)/…`), its text as typed but for square brackets. */
export const link = (text: string, address: string) =>
  `${SQUARE_BRACKETS.open}${text.replace(NOT_IN_ADDRESS, (c) => (c === SQUARE_BRACKETS.open || c === SQUARE_BRACKETS.close ? encoded(c) : c))}${SQUARE_BRACKETS.close}`
  + `${ROUND_BRACKETS.open}${address.replace(NOT_IN_ADDRESS, encoded)}${ROUND_BRACKETS.close}`

/** The marks that end a sentence. */
const ENDS_SENTENCE = [MARK.period, '?', '!'] as const

/** What ends a sentence already, so no period's added after it (`Why?`). */
export const SENTENCE_END = regex(src`[${inClass(...ENDS_SENTENCE)}]$`)

/** A sheet's text's marks that what a reference says may hold (`*`, `_`), each kept as typed: `\*`. */
const TEXT_MARK = regex(src`[${inClass(EMPHASIS_MARK, SUBSCRIPT)}]`, 'g')

/** What a reference says (a title), as a sheet's text that shows it as typed: its `*` and `_` escaped, `\*`. */
export const asTyped = (text: string) => text.replace(TEXT_MARK, (mark) => `${TEXT_ESCAPE}${mark}`)

/** Where a DOI is found on the web: `https://doi.org/10.1000/xyz`. */
export const DOI_ADDRESS = 'https://doi.org/'

/** Between a sheet's lines. */
export const LINE_BREAK = '\n'
