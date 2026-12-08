/**
 * A reference, as written in `@references { … }`: a line of its own, each of
 * what it says a setting, declared once here (REFERENCE_SETTINGS), from which
 * it's read, written back by the editor's panel, and described in the reference:
 *
 *     @references(style harvard) {
 *         author "Smith, John", author "Doe, Jane", year 2020, title "Physics", publisher "Wiley", place "London"
 *         type article, author "Lee, Ann", year 2019, title "On springs", publication "Journal of Physics", volume 12, issue 3, pages 45-67
 *     }
 *
 * What's said is the same whatever the style: the style says how it's written
 * (styles.ts). Its list's own setting, the style, is in its opener's brackets
 * (LIST_SETTINGS).
 */
import {
  ChoiceSetting, NameSetting, QUOTE, Setting, SettingsSpec, TextSetting, regex, src, type SettingsPanel,
} from '../../lib/plugin.ts'
import { CITATION_STYLE, REFERENCE_TYPE, REFERENCE_WORD, STYLE_WORD, type CitationStyleName, type ReferenceType } from './syntax.ts'

/** A reference: what's cited, and what's known of it (each field as typed; unset if it isn't said). */
export interface Reference {
  type: ReferenceType
  /** Each author as written: `Smith, John` (family name, then given names), or an organisation's name alone. */
  authors: readonly string[]
  year?: string
  title?: string
  /** The journal an article is in, or the website a page is on. */
  publication?: string
  publisher?: string
  place?: string
  edition?: string
  volume?: string
  issue?: string
  pages?: string
  doi?: string
  url?: string
  /** When a page on the web was looked at: `4 March 2026`. */
  accessed?: string
}

/** A reference with nothing said of it yet (a book, as one is unless it says). */
export const emptyReference = (): Reference => ({ type: REFERENCE_TYPE.book, authors: [] })

/** An author, `author "Smith, John"`, said once for each, in order (in the panel, a row of boxes each). */
class AuthorSetting extends Setting<Reference> {
  readonly examples = [`${REFERENCE_WORD.author} ${QUOTE}Smith, John${QUOTE}`]
  read(part: string, into: Reference): boolean {
    const m = AUTHOR.exec(part)
    if (!m) return false
    if (m[1].trim()) into.authors = [...into.authors, m[1].trim()]
    return true
  }
  write(s: Reference): string[] {
    // (A name can't hold a quote mark: it ends the name.)
    return s.authors.filter((a) => a.trim()).map((a) => `${REFERENCE_WORD.author} ${QUOTE}${a.replaceAll(QUOTE, '')}${QUOTE}`)
  }
  // (The panel has a box for each author's names, of its own: ReferencesEditor.)
  protected rows<C>(_panel: SettingsPanel<C>): C[] {
    return []
  }
}

/** An author as written: `author "Smith, John"` (its group: the name). */
const AUTHOR = regex(src`^${REFERENCE_WORD.author}\s+${QUOTE}([^${QUOTE}]*)${QUOTE}$`)

/** What a kind of reference is, for the panel and the reference. */
export const REFERENCE_TYPES = [
  { value: REFERENCE_TYPE.book, label: 'Book', means: 'a book: its publisher, and where it was published' },
  { value: REFERENCE_TYPE.article, label: 'Journal article', means: 'an article in a journal: its volume, issue and pages' },
  { value: REFERENCE_TYPE.website, label: 'Web page', means: 'a page on the web: its address, and when it was looked at' },
] as const

/** A reference's line's settings: what it says, each in the order it's written back. */
export const REFERENCE_SETTINGS = new SettingsSpec<Reference>('reference', emptyReference, [
  new ChoiceSetting(REFERENCE_WORD.type, 'type', REFERENCE_TYPES, REFERENCE_TYPE.article,
    { label: 'Type', summary: 'What\'s cited: a book (unless it says), a journal article or a web page.' }),
  new AuthorSetting({ label: 'Authors', summary: 'An author, family name first: one for each, in the order they\'re credited; or an organisation.' }),
  new NameSetting(REFERENCE_WORD.year, 'year', '2020', { label: 'Year', summary: 'The year it was published.' }),
  new TextSetting(REFERENCE_WORD.title, 'title', 'Fundamentals of Physics', { label: 'Title', summary: 'Its title.' }),
  new TextSetting(REFERENCE_WORD.publication, 'publication', 'Journal of Physics',
    { label: 'Journal or website', summary: 'The journal an article is in, or the website a page is on.' }),
  new TextSetting(REFERENCE_WORD.publisher, 'publisher', 'Wiley', { label: 'Publisher', summary: 'Who published it.' }),
  new TextSetting(REFERENCE_WORD.place, 'place', 'London', { label: 'Place', summary: 'Where a book was published.' }),
  new NameSetting(REFERENCE_WORD.edition, 'edition', '2', { label: 'Edition', summary: 'A book\'s edition, after the first: 2.' }),
  new NameSetting(REFERENCE_WORD.volume, 'volume', '12', { label: 'Volume', summary: 'A journal\'s volume.' }),
  new NameSetting(REFERENCE_WORD.issue, 'issue', '3', { label: 'Issue', summary: 'A journal\'s issue.' }),
  new NameSetting(REFERENCE_WORD.pages, 'pages', '45-67', { label: 'Pages', summary: 'The pages an article is on: 45-67.' }),
  new NameSetting(REFERENCE_WORD.doi, 'doi', '10.1000/xyz123', { label: 'DOI', summary: 'An article\'s DOI, without https://doi.org/.' }),
  new TextSetting(REFERENCE_WORD.url, 'url', 'https://example.com/page', { label: 'Address', summary: 'Where it is on the web.' }),
  new TextSetting(REFERENCE_WORD.accessed, 'accessed', '4 March 2026', { label: 'Accessed', summary: 'When a page on the web was looked at.' }),
])

/** The fields of a reference that are one word (a year, a volume, pages): what's typed is kept without spaces. */
export const WORD_FIELDS: ReadonlySet<keyof Reference> = new Set(['year', 'edition', 'volume', 'issue', 'pages', 'doi'])

/** The list's own settings, in its opener's brackets: its style. */
export interface ListSettings {
  style: CitationStyleName
}

/** The styles, for the panel and the reference. */
export const CITATION_STYLES = [
  { value: CITATION_STYLE.harvard, label: 'Harvard', means: 'author and year, (Smith, 2020); a list of References' },
  { value: CITATION_STYLE.mla, label: 'MLA', means: 'the author alone, (Smith); a list of Works Cited' },
] as const

/** The list's settings, `@references(style mla)`. */
export const LIST_SETTINGS = new SettingsSpec<ListSettings>('references', () => ({ style: CITATION_STYLE.harvard }), [
  new ChoiceSetting(STYLE_WORD, 'style', CITATION_STYLES, CITATION_STYLE.mla,
    { label: 'Style', summary: 'How references are cited and listed: Harvard (unless it says) or MLA.' }),
])
