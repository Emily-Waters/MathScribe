/**
 * The list of references' panel, in the Output pane's place (an OutputPanel),
 * opened by its ⚙ in the editor (menu.ts). It edits the sheet's text, so the
 * text is always what's shown: each change writes the list back (text.ts), and
 * a change typed in the editor is read into the panel.
 *
 * At its top, the style; then each reference, numbered as it's cited
 * (`@cite[1]`): its type, a pair of boxes for each author (family name, given
 * names), and boxes for what its type says (a book's publisher, an article's
 * journal and pages, a page's address), with the reference as the style lists it
 * under them. The boxes are the same whatever the style.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Title, type OutputPanel, type OutputPanelProps } from '../../lib/pluginPage.ts'
import { CITATION_STYLES, REFERENCE_SETTINGS, REFERENCE_TYPES, WORD_FIELDS, emptyReference, type Reference } from './entries.ts'
import { CITATION_STYLES_BY_NAME } from './styles.ts'
import { NAME_SEPARATOR, REFERENCE_TYPE, REFERENCES_NAME, citationText, type CitationStyleName, type ReferenceType } from './syntax.ts'
import { readReferences, sheetLists, writeReferences, type ReferenceLine, type ReferencesModel } from './text.ts'
import './editor.css'

/** Which panel it is (a sheet has one list), so the ⚙ can tell whether it's open. */
export const REFERENCES_PANEL_KEY = 'references'

/** What the pane's header calls it. */
const PANEL_TITLE = 'References'

/** The list's panel, in the Output pane's place. */
export function referencesPanel(): OutputPanel {
  return { title: PANEL_TITLE, key: REFERENCES_PANEL_KEY, view: (props) => <ReferencesEditor {...props} /> }
}

/** The boxes a reference has (besides its type and authors), each with its label and an example, in the order shown. */
interface Field {
  readonly key: keyof Omit<Reference, 'type' | 'authors'>
  readonly label: string
  readonly placeholder: string
}

const FIELD = {
  year: { key: 'year', label: 'Year', placeholder: '2020' },
  title: { key: 'title', label: 'Title', placeholder: 'Fundamentals of Physics' },
  journal: { key: 'publication', label: 'Journal', placeholder: 'Journal of Physics' },
  website: { key: 'publication', label: 'Website', placeholder: 'NIST' },
  publisher: { key: 'publisher', label: 'Publisher', placeholder: 'Wiley' },
  place: { key: 'place', label: 'Place', placeholder: 'London' },
  edition: { key: 'edition', label: 'Edition', placeholder: '2 (after the first)' },
  volume: { key: 'volume', label: 'Volume', placeholder: '12' },
  issue: { key: 'issue', label: 'Issue', placeholder: '3' },
  pages: { key: 'pages', label: 'Pages', placeholder: '45-67' },
  doi: { key: 'doi', label: 'DOI', placeholder: '10.1000/xyz123' },
  url: { key: 'url', label: 'Address', placeholder: 'https://example.com/page' },
  accessed: { key: 'accessed', label: 'Accessed', placeholder: '4 March 2026' },
} as const satisfies Record<string, Field>

/** The boxes each type of reference has. */
const FIELDS_OF: Record<ReferenceType, readonly Field[]> = {
  [REFERENCE_TYPE.book]: [FIELD.year, FIELD.title, FIELD.edition, FIELD.publisher, FIELD.place, FIELD.url, FIELD.accessed],
  [REFERENCE_TYPE.article]: [FIELD.year, FIELD.title, FIELD.journal, FIELD.volume, FIELD.issue, FIELD.pages, FIELD.doi, FIELD.url, FIELD.accessed],
  [REFERENCE_TYPE.website]: [FIELD.year, FIELD.title, FIELD.website, FIELD.url, FIELD.accessed],
}

/** An author's names as the panel has them: family, then given (as typed, spaces and all). */
function splitName(author: string): [string, string] {
  const at = author.indexOf(NAME_SEPARATOR)
  if (at < 0) return [author, '']
  const given = author.slice(at + NAME_SEPARATOR.length)
  return [author.slice(0, at), given.trimStart()]
}

/** An author as written from their names: `Smith, John`, or a family name (an organisation's) alone. */
const joinName = (family: string, given: string) => (given ? `${family}${NAME_SEPARATOR} ${given}` : family)

/** What's typed in a box, as a reference holds it: unset if empty; a one-word field without its spaces. */
const fieldValue = (key: Field['key'], typed: string) => {
  const value = WORD_FIELDS.has(key) ? typed.replaceAll(' ', '') : typed
  return value || undefined
}

/** What the panel says, under it. */
const HELP = `Each reference is a line of the ${REFERENCES_NAME} block. Cite one in text with its number: `
  + `${citationText([{ n: 1 }])}, a page or pages in it, ${citationText([{ n: 1, pages: '23-25' }])}, or several, ${citationText([{ n: 1 }, { n: 3 }])}. The list goes on a page of its own at the end, in the style's order.`

/**
 * The model, kept as it's typed (a box's spaces as they're typed, and a
 * reference with nothing in it yet), and written back as text; read again from
 * the text only when the text changes otherwise (typed in the editor).
 */
function useModel(text: string, indent: string, replace: (text: string) => void) {
  const [model, setModel] = useState(() => readReferences(text))
  const written = useRef(text)
  useEffect(() => {
    if (text === written.current) return
    written.current = text
    setModel(readReferences(text))
  }, [text])
  const update = (next: ReferencesModel) => {
    setModel(next)
    const t = writeReferences(next, indent)
    written.current = t
    if (t !== text) replace(t)
  }
  return [model, update] as const
}

/** The panel for the sheet's list (its first). */
function ReferencesEditor({ source, setSource, close }: OutputPanelProps) {
  const list = useMemo(() => sheetLists(source)[0], [source])
  if (!list) {
    return (
      <div className="ms-refs">
        <p className="ms-refs__help">{`There's no ${REFERENCES_NAME} block in the sheet any more.`}</p>
        <button className="ms-refs__add" onClick={close}>Back to the output</button>
      </div>
    )
  }
  const text = source.slice(list.start, list.end)
  const replace = (next: string) => setSource(`${source.slice(0, list.start)}${next}${source.slice(list.end)}`)
  return <ListEditor text={text} indent={list.indent} replace={replace} />
}

/** The list: its style, and each reference. */
function ListEditor({ text, indent, replace }: { text: string; indent: string; replace: (text: string) => void }) {
  const [model, update] = useModel(text, indent, replace)
  const style = CITATION_STYLES_BY_NAME[model.settings.style]
  // (Each as listed among the others: 2020a, 2020b.)
  const listed = style.distinguish(model.lines.map((l) => l.reference))
  const setLines = (lines: readonly ReferenceLine[]) => update({ ...model, lines })
  const setLine = (i: number, line: ReferenceLine) => setLines(model.lines.map((l, j) => (j === i ? line : l)))
  const move = (i: number, by: number) => {
    const lines = [...model.lines]
    const [moved] = lines.splice(i, 1)
    lines.splice(i + by, 0, moved)
    setLines(lines)
  }

  return (
    <div className="ms-refs">
      <label className="ms-refs__style">
        <span>Style</span>
        <select value={model.settings.style} onChange={(e) => update({ ...model, settings: { style: e.target.value as CitationStyleName } })}>
          {CITATION_STYLES.map((s) => <option key={s.value} value={s.value} title={s.means}>{s.label}</option>)}
        </select>
      </label>
      {model.lines.map((line, i) => (
        <section key={i} className="ms-refs__entry" aria-label={`Reference ${i + 1}`}>
          <header className="ms-refs__entry-head">
            <span className="ms-refs__number">{`${i + 1}`}</span>
            <code className="ms-refs__cite" title="Cite it with this, in text">{citationText([{ n: i + 1 }])}</code>
            <span className="ms-refs__spacer" />
            <button className="ms-refs__tool" title="Move it up (its number changes)" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button className="ms-refs__tool" title="Move it down (its number changes)" aria-label="Move down" disabled={i === model.lines.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button className="ms-refs__tool ms-refs__remove" title={`Take away reference ${i + 1}`} aria-label={`Take away reference ${i + 1}`}
              onClick={() => setLines(model.lines.filter((_, j) => j !== i))}>×</button>
          </header>
          {line.written !== undefined
            ? <UnreadLine line={line} set={(next) => setLine(i, next)} />
            : <ReferenceBoxes reference={line.reference} set={(reference) => setLine(i, { reference })} />}
          {line.written === undefined && (
            <p className="ms-refs__preview" title={`As ${CITATION_STYLES.find((s) => s.value === model.settings.style)?.label} lists it`}>
              <Title text={style.entry(listed[i])} />
            </p>
          )}
        </section>
      ))}
      <button className="ms-refs__add" onClick={() => setLines([...model.lines, { reference: emptyReference() }])}>+ Reference</button>
      <p className="ms-refs__help">{HELP}</p>
    </div>
  )
}

/** A line that can't be read: as written, to put right, and what's wrong with it. */
function UnreadLine({ line, set }: { line: ReferenceLine; set: (line: ReferenceLine) => void }) {
  return (
    <div className="ms-refs__unread">
      <p className="ms-refs__error">{line.error}</p>
      <input
        className="ms-refs__box"
        value={line.written}
        spellCheck={false}
        aria-label="The reference as written"
        // (Kept as written until it can be read; then it's boxes again.)
        onChange={(e) => {
          const { settings, error } = REFERENCE_SETTINGS.parse(e.target.value)
          set(error ? { ...line, written: e.target.value, error } : { reference: settings })
        }}
      />
    </div>
  )
}

/** A reference's boxes: its type, its authors, and what its type says. */
function ReferenceBoxes({ reference, set }: { reference: Reference; set: (reference: Reference) => void }) {
  const authors = reference.authors.length ? reference.authors : ['']
  const setAuthors = (next: readonly string[]) => set({ ...reference, authors: next })
  const setAuthor = (i: number, family: string, given: string) => setAuthors(authors.map((a, j) => (j === i ? joinName(family, given) : a)))
  return (
    <div className="ms-refs__boxes">
      <label className="ms-refs__row">
        <span>Type</span>
        <select value={reference.type} onChange={(e) => set({ ...reference, type: e.target.value as ReferenceType })}>
          {REFERENCE_TYPES.map((t) => <option key={t.value} value={t.value} title={t.means}>{t.label}</option>)}
        </select>
      </label>
      {authors.map((author, i) => {
        const [family, given] = splitName(author)
        return (
          <div key={i} className="ms-refs__row">
            <span>{i === 0 ? 'Authors' : ''}</span>
            <span className="ms-refs__author">
              <input className="ms-refs__box" value={family} placeholder="Family name, or organisation" aria-label={`Author ${i + 1}'s family name`}
                spellCheck={false} onChange={(e) => setAuthor(i, e.target.value, given)} />
              <input className="ms-refs__box" value={given} placeholder="Given names" aria-label={`Author ${i + 1}'s given names`}
                spellCheck={false} onChange={(e) => setAuthor(i, family, e.target.value)} />
              <button className="ms-refs__tool ms-refs__remove" title={`Take away author ${i + 1}`} aria-label={`Take away author ${i + 1}`}
                disabled={authors.length <= 1 && !author} onClick={() => setAuthors(authors.filter((_, j) => j !== i))}>×</button>
            </span>
          </div>
        )
      })}
      <div className="ms-refs__row">
        <span />
        <button className="ms-refs__add" onClick={() => setAuthors([...authors, ''])}>+ Author</button>
      </div>
      {FIELDS_OF[reference.type].map((f) => (
        <label key={`${f.key}:${f.label}`} className="ms-refs__row">
          <span>{f.label}</span>
          <input className="ms-refs__box" value={reference[f.key] ?? ''} placeholder={f.placeholder} spellCheck={false}
            onChange={(e) => set({ ...reference, [f.key]: fieldValue(f.key, e.target.value) })} />
        </label>
      ))}
    </div>
  )
}
