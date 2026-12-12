/**
 * The references module's topics of the language tree (lib/language/tree.ts):
 * the list of references and citing them, and what a reference says (from its
 * declarations, entries.ts), with sheets showing each, which the Reference tab
 * shows live and the tests check.
 */
import type { LanguageEntry, PlacedTopic } from '../../lib/plugin.ts'
import { LIST_SETTINGS, REFERENCE_SETTINGS } from './entries.ts'

/** A sheet with a list of references whose only reference says `said`. */
const sample = (said: string) => ['> As shown @cite[1].', '@references {', `    ${said}`, '}'].join('\n')

/** What a reference says, each setting an entry, from its declaration. */
const referenceEntries: LanguageEntry[] = REFERENCE_SETTINGS.describe().settings.map((s) => ({
  syntax: s.examples,
  explain: s.values ? `${s.summary} ${s.values.map((v) => `${v.value}: ${v.means}`).join('; ')}.` : s.summary,
  examples: [{ source: sample(s.examples.join(', ')) }],
}))

/** The list's style, from its declaration. */
const styleEntries: LanguageEntry[] = LIST_SETTINGS.describe().settings.map((s) => ({
  syntax: s.examples.map((e) => `@references(${e}) {`),
  explain: s.values ? `${s.summary} ${s.values.map((v) => `${v.value}: ${v.means}`).join('; ')}.` : s.summary,
  examples: [{ source: ['> As shown @cite[1].', `@references(${s.examples[0]}) {`, '    author "Smith, John", year 2020, title "Physics"', '}'].join('\n') }],
}))

/** Its topics, each placed after the core's topic it follows. */
export const REFERENCES_TOPICS: readonly PlacedTopic[] = [
  {
    id: 'references',
    title: 'References',
    after: 'layout',
    entries: [
      {
        explain: '@references { … } is the sheet\'s list of references, a reference a line; @cite[1] in text cites '
          + 'the first, as the list\'s style does: (Smith and Doe, 2020) in Harvard\'s, (Smith and Doe) in MLA\'s.',
        rules: [
          'The list goes on a page of its own at the end of the document, wherever it\'s written; a citation works '
            + 'above it too.',
          'A sheet has one @references block.',
          'A citation works wherever text does: in prose, a heading, a title, a note, a display name or a text value '
            + '(not inside $…$ maths).',
          '@cite[n] cites the nth reference as written in the block (the list itself is in the style\'s order, by '
            + 'author); @cite[1, 3] cites two at once.',
          'A page or pages cited go after p: @cite[1 p 23], @cite[1 p 23-25], @cite[1 p 23, 2]. Harvard writes (Smith, 2020, p. 23), '
            + 'MLA (Smith 23).',
          'Two works whose citations would read alike are told apart: Harvard puts a letter after the year, '
            + '(Smith, 2020a) and (Smith, 2020b), in title order, in the list too; MLA adds the title, (Smith, *Physics*).',
          'Each reference says what\'s known of it, separated by commas: an author "Family, Given" for each, in order, '
            + 'year, title, and what its type needs. The same line suits either style.',
          'Its ⚙ in the editor opens a panel to choose the style and fill in each reference.',
          'A citation goes in text: a paragraph, a heading, a typed table\'s cell.',
        ],
        examples: [{
          source: [
            '> Hooke\'s law holds for small extensions @cite[1], as later measured @cite[2 p 50-52].',
            '@references {',
            '    author "Smith, John", author "Doe, Jane", year 2020, title "Fundamentals of Physics", publisher "Wiley", place "London", edition 2',
            '    type article, author "Lee, Ann", year 2019, title "On springs", publication "Journal of Physics", volume 12, issue 3, pages 45-67',
            '}',
          ].join('\n'),
        }],
      },
      ...styleEntries,
    ],
  },
  { id: 'reference-entries', title: 'What a reference says', after: 'references', entries: referenceEntries },
]
