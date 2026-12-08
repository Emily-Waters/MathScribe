/**
 * The citation styles: how each cites a reference in the text, `(Smith, 2020)`,
 * and lists it in the references at the end, each as a sheet's text is written
 * (`*…*` italics, `[…](…)` a link), so the Rendered tab and the exports draw it
 * as they draw any text.
 *
 * - Harvard (as Cite Them Right has it): `Smith, J. and Doe, J. (2020) *Physics*.
 *   2nd edn. London: Wiley.`, cited `(Smith and Doe, 2020)`; a list of References.
 * - MLA (9th edition): `Smith, John, and Jane Doe. *Physics*. 2nd ed., Wiley,
 *   2020.`, cited `(Smith and Doe)`; a list of Works Cited.
 *
 * Both list references by their first author's family name (or, without one,
 * their title), whatever order they're written in; `@cite[1]` is the first written.
 */
import { REFERENCE_TYPE, CITATION_STYLE, DOI_ADDRESS, MARK, NAME_SEPARATOR, SENTENCE_END, asTyped, italic, link, type CitationStyleName } from './syntax.ts'
import type { Reference } from './entries.ts'

/**
 * A reference as a style has it among the others: its year with a letter
 * (Harvard's 2020a, 2020b, when the same authors have two that year), or cited
 * with its title (MLA's (Smith, *Physics*), when the same authors have two works).
 */
export type Listed = Reference & { readonly citedWithTitle?: boolean }

/** How a style cites and lists references. */
export interface CitationStyle {
  /** The list's heading: `References`. */
  readonly heading: string
  /** The references as this style has them among each other, in the same order: what would cite two alike told apart. */
  distinguish(references: readonly Reference[]): Listed[]
  /** What a citation says of one reference, inside its brackets, and of the page or pages cited in it, if any (`23-25`, as typed): `Smith, 2020, p. 23`. */
  cite(r: Listed, pages?: string): string
  /** A reference as listed, as a sheet's text: `Smith, J. (2020) *Physics*. London: Wiley.` */
  entry(r: Listed): string
}

/** The letters that tell apart the same authors' works of one year: 2020a, 2020b. */
const YEAR_LETTERS = 'abcdefghijklmnopqrstuvwxyz'

/** Each group of references (by `key`, those with one) of more than one, each group in the order they're listed (by title). */
function alike(references: readonly Reference[], key: (r: Reference) => string | undefined): Reference[][] {
  const groups = new Map<string, Reference[]>()
  for (const r of references) {
    const k = key(r)
    if (k !== undefined) groups.set(k, [...(groups.get(k) ?? []), r])
  }
  const byTitle = (a: Reference, b: Reference) => (a.title ?? '').toLowerCase().localeCompare((b.title ?? '').toLowerCase())
  return [...groups.values()].filter((g) => g.length > 1).map((g) => [...g].sort(byTitle))
}

// ---------------------------------------------------------------------------
// What both share
// ---------------------------------------------------------------------------

/** An author's names: family, then given (none for an organisation's name). */
interface Name {
  family: string
  given: string[]
}

/** An author as written, `Smith, John Ronald`: their family name, and their given names. */
function nameOf(author: string): Name {
  const at = author.indexOf(NAME_SEPARATOR)
  if (at < 0) return { family: author.trim(), given: [] }
  return { family: author.slice(0, at).trim(), given: author.slice(at + NAME_SEPARATOR.length).trim().split(MARK.space).filter(Boolean) }
}

/** Names in a list, as a style joins them: `A`, `A and B`, `A, B and C` (`lastJoin` before the last). */
const listed = (names: readonly string[], lastJoin: string) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(MARK.comma)}${lastJoin}${names.at(-1)}`

/** Text that ends a sentence: with a period, unless it ends with one already (or a `?`, `!`). */
const sentence = (text: string) => (SENTENCE_END.test(text) ? text : `${text}${MARK.period}`)

/** Sentences, joined: each ended, the empty ones left out. */
const sentences = (...parts: (string | undefined)[]) => parts.filter((p): p is string => !!p).map(sentence).join(MARK.space)

/** A range of pages, `45-67`, with an en dash, as it's set: 45–67. */
const pageRange = (pages: string) => pages.replaceAll(MARK.hyphen, MARK.dash)

/** Whether pages are a range (several pages), `45-67`, or one page. */
const isRange = (pages: string) => pages.includes(MARK.hyphen)

/** An edition as an ordinal: 2 → 2nd, 3 → 3rd, 11 → 11th; one that isn't a number as written (`Revised`). */
function ordinal(edition: string): string {
  const n = Number(edition)
  if (!Number.isInteger(n)) return edition
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${n}${teen ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

/** Where a reference is on the web: its DOI's address, or its own. */
const addressOf = (r: Reference) => (r.doi ? `${DOI_ADDRESS}${r.doi}` : r.url)

/** A reference's title as typed, its marks kept (`*`, `_`). */
const titleOf = (r: Reference) => (r.title ? asTyped(r.title) : undefined)

/** In quotes: `open` and `close`, around `text`. */
const quoted = (text: string, q: { open: string; close: string }) => `${q.open}${text}${q.close}`

/** In brackets: `(2020)`. */
const bracketed = (text: string) => `${MARK.open}${text}${MARK.close}`

// ---------------------------------------------------------------------------
// Harvard
// ---------------------------------------------------------------------------

/** Harvard's words. */
const HARVARD = {
  heading: 'References',
  and: ' and ',
  etAl: ' et al.',
  noDate: 'no date',
  edition: 'edn',
  pages: 'pp.',
  page: 'p.',
  available: 'Available at:',
  accessed: 'Accessed:',
  /** The most authors named; with more, the first and et al. */
  most: 3,
} as const

/** A given name as an initial: John → J. (Jean-Paul → J.) */
const initial = (given: string) => `${given[0]}${MARK.period}`

/** An author as Harvard lists them: `Smith, J.R.`; an organisation as named. */
function harvardName(author: string): string {
  const { family, given } = nameOf(author)
  return given.length ? `${family}${MARK.comma}${given.map(initial).join('')}` : family
}

/** Authors as Harvard names them (`list`: each as listed, or in a citation by family name): up to three, then the first and et al. */
function harvardAuthors(authors: readonly string[], name: (author: string) => string): string {
  if (authors.length > HARVARD.most) return `${name(authors[0])}${HARVARD.etAl}`
  return listed(authors.map(name), HARVARD.and)
}

/** Who a Harvard citation names: `Smith and Doe`, `Smith et al.`; a reference without an author, its title. */
const harvardCited = (r: Reference) => (r.authors.length ? harvardAuthors(r.authors, (a) => nameOf(a).family) : italic(titleOf(r) ?? ''))

const harvard: CitationStyle = {
  heading: HARVARD.heading,

  /** Works whose citations would read alike, the same names and year, with a letter after the year, in title order: 2020a, 2020b (no date a). */
  distinguish(references) {
    const letters = new Map<Reference, string>()
    for (const group of alike(references, (r) => `${harvardCited(r)}${MARK.comma}${r.year ?? HARVARD.noDate}`)) {
      group.forEach((r, i) => letters.set(r, YEAR_LETTERS[i]))
    }
    return references.map((r) => {
      const letter = letters.get(r)
      return letter === undefined ? r : { ...r, year: r.year ? `${r.year}${letter}` : `${HARVARD.noDate} ${letter}` }
    })
  },

  cite(r, pages) {
    const who = harvardCited(r)
    // (The page or pages after the year: (Smith, 2020, p. 23), (Smith, 2020, pp. 23–25).)
    const at = pages ? `${MARK.comma}${isRange(pages) ? HARVARD.pages : HARVARD.page} ${pageRange(pages)}` : ''
    return `${who}${MARK.comma}${r.year ?? HARVARD.noDate}${at}`
  },

  entry(r) {
    const title = titleOf(r)
    const year = bracketed(r.year ?? HARVARD.noDate)
    // (Without an author, the title goes first, in their place.)
    const who = r.authors.length ? harvardAuthors(r.authors, harvardName) : title && italic(title)
    const lead = `${who ? `${who} ` : ''}${year}`
    const online = r.url || r.doi
      ? `${HARVARD.available} ${link(addressOf(r)!, addressOf(r)!)}${r.accessed ? ` ${bracketed(`${HARVARD.accessed} ${r.accessed}`)}` : ''}`
      : undefined
    const ownTitle = r.authors.length ? title : undefined
    if (r.type === REFERENCE_TYPE.article) {
      const where = [
        ownTitle && quoted(ownTitle, MARK.single),
        r.publication && `${italic(asTyped(r.publication))}${r.volume ? `${MARK.comma}${r.volume}` : ''}${r.issue ? bracketed(r.issue) : ''}`,
        r.pages && `${isRange(r.pages) ? HARVARD.pages : HARVARD.page} ${pageRange(r.pages)}`,
      ].filter(Boolean).join(MARK.comma)
      return sentences(where ? `${lead} ${where}` : lead, online)
    }
    if (r.type === REFERENCE_TYPE.website) {
      return sentences(ownTitle ? `${lead} ${italic(ownTitle)}` : lead, r.publication && asTyped(r.publication), online)
    }
    const published = [r.place && asTyped(r.place), r.publisher && asTyped(r.publisher)].filter(Boolean).join(MARK.colon)
    return sentences(
      ownTitle ? `${lead} ${italic(ownTitle)}` : lead,
      r.edition && `${ordinal(r.edition)} ${HARVARD.edition}`,
      published,
      online,
    )
  },
}

// ---------------------------------------------------------------------------
// MLA
// ---------------------------------------------------------------------------

/** MLA's words. */
const MLA = {
  heading: 'Works Cited',
  and: ' and ',
  /** Before the second of two authors, as listed. */
  andListed: ', and ',
  etAl: ' et al.',
  listedEtAl: ', et al',
  edition: 'ed.',
  volume: 'vol.',
  issue: 'no.',
  pages: 'pp.',
  page: 'p.',
  accessed: 'Accessed',
  /** The most authors named; with more, the first and et al. */
  most: 2,
} as const

/** The first author as MLA lists them, family name first: `Smith, John`; any other given names first: `Jane Doe`. */
function mlaName(author: string, first: boolean): string {
  const { family, given } = nameOf(author)
  if (!given.length) return family
  return first ? `${family}${MARK.comma}${given.join(MARK.space)}` : `${given.join(MARK.space)} ${family}`
}

/** Authors as MLA lists them: `Smith, John`, `Smith, John, and Jane Doe`, `Smith, John, et al`. */
function mlaAuthors(authors: readonly string[]): string {
  if (authors.length > MLA.most) return `${mlaName(authors[0], true)}${MLA.listedEtAl}`
  return authors.map((a, i) => mlaName(a, i === 0)).join(MLA.andListed)
}

/** An article's or page's title as MLA quotes it, its period inside the quotes: “On Springs.” */
const mlaQuoted = (title: string) => quoted(sentence(title), MARK.double)

/** Who an MLA citation names: `Smith and Doe`, `Smith et al.` (undefined without an author). */
function mlaCited(r: Reference): string | undefined {
  if (!r.authors.length) return undefined
  const families = r.authors.map((a) => nameOf(a).family)
  return families.length > MLA.most ? `${families[0]}${MLA.etAl}` : families.join(MLA.and)
}

/** A title as MLA cites it: a book's in italics, an article's or page's in quotes. */
const mlaCitedTitle = (r: Reference) => {
  const title = titleOf(r) ?? ''
  return r.type === REFERENCE_TYPE.book ? italic(title) : quoted(title, MARK.double)
}

const mla: CitationStyle = {
  heading: MLA.heading,

  /** Works by the same authors, whose citations would read alike, cited with their titles: (Smith, *Physics*). */
  distinguish(references) {
    const titled = new Set(alike(references, mlaCited).flat())
    return references.map((r) => (titled.has(r) ? { ...r, citedWithTitle: true } : r))
  },

  cite(r, pages) {
    // (The page or pages after a space alone, no p.: (Smith 23–25).)
    const at = pages ? `${MARK.space}${pageRange(pages)}` : ''
    const who = mlaCited(r)
    // (Without an author, the title alone; with one whose other works are cited too, after a comma.)
    if (!who) return `${mlaCitedTitle(r)}${at}`
    return `${who}${r.citedWithTitle ? `${MARK.comma}${mlaCitedTitle(r)}` : ''}${at}`
  },

  entry(r) {
    const title = titleOf(r)
    const who = r.authors.length ? sentence(mlaAuthors(r.authors)) : undefined
    const titled = title && (r.type === REFERENCE_TYPE.book ? sentence(italic(title)) : mlaQuoted(title))
    const address = addressOf(r)
    // (Its container, the journal or site, then what says where in it, as one sentence of parts between commas.)
    const container = [
      r.publication && italic(asTyped(r.publication)),
      r.type === REFERENCE_TYPE.book && r.edition && `${ordinal(r.edition)} ${MLA.edition}`,
      r.volume && `${MLA.volume} ${r.volume}`,
      r.issue && `${MLA.issue} ${r.issue}`,
      r.publisher && asTyped(r.publisher),
      r.year,
      r.pages && `${isRange(r.pages) ? MLA.pages : MLA.page} ${pageRange(r.pages)}`,
      address && link(address, address),
    ].filter(Boolean).join(MARK.comma)
    const accessed = r.type === REFERENCE_TYPE.website && r.accessed ? `${MLA.accessed} ${r.accessed}` : undefined
    return [who, titled, container && sentence(container), accessed && sentence(accessed)].filter(Boolean).join(MARK.space)
  },
}

/** Each style, by its name. */
export const CITATION_STYLES_BY_NAME: Readonly<Record<CitationStyleName, CitationStyle>> = {
  [CITATION_STYLE.harvard]: harvard,
  [CITATION_STYLE.mla]: mla,
}

/** A citation of some references, in a style: `(Smith, 2020; Lee, 2019)`. */
export const citation = (style: CitationStyle, cited: readonly { reference: Listed; pages?: string }[]) =>
  bracketed(cited.map((c) => style.cite(c.reference, c.pages)).join(MARK.between))

/** What a reference is listed by: its first author's family name, or its title; then its year (2020a before 2020b); then its title. */
const sortKey = (r: Reference) =>
  [r.authors.length ? nameOf(r.authors[0]).family : r.title ?? '', r.year ?? '', r.title ?? ''].join(MARK.space).toLowerCase()

/** References in the order a style lists them: by their first author's family name (or title), then year, then title. */
export const listOrder = <R extends Reference>(references: readonly R[]): R[] =>
  [...references].sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
