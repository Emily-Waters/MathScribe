/**
 * The sheet language's shared vocabulary: the words and patterns that the
 * engine, the sheet's structure and the editor (highlighting, completions) all
 * have to agree on. Each concept has a file of its own in syntax/; this gathers
 * them, for code that uses several.
 *
 *   patterns.ts   how patterns and word lists are written (src, named, words)
 *   punctuation.ts  brackets, `=`, `:`, `,`, `;` and quotes, each written out once
 *   operators.ts  mathjs's delimiters and named delimiters, which expressions are read by
 *   numbers.ts    how a number is written: its point, exponent, sign and zeros, and patterns for its figures
 *   markdown.ts   Markdown as documents are written in it: fences, tables, headings, escaping, anchors
 *   lexical.ts   names, numbers, the sheet's own words, @, calls, members
 *   greek.ts      Greek letters
 *   nameParts.ts  a name read into its base and subscripts, and a word of it into pieces
 *   numberParts.ts  a number read into its sign, digits, fraction and power of ten
 *   settings.ts   what follows a `:`, display names, uncertainty and series words
 *   text.ts       comments, and markup in text: subscripts, {{values}}, $maths$
 *   blocks.ts     braces, @latex { }, the import line, indentation
 *   constants.ts  @constants { }, @c as written, sheet-wide declarations
 *   notes.ts      the note after a line, `// weight`
 *   scan.ts       a line scanned once: its strings, its note, which bracket closes which
 *   layout.ts     layout blocks: their members (how lines are shown), and LayoutSyntax for their openers
 *   steps.ts      the kinds of step a line's working is made of (`@show`' words)
 */
export * from './syntax/patterns.ts'
export * from './syntax/punctuation.ts'
export * from './syntax/operators.ts'
export * from './syntax/numbers.ts'
export * from './syntax/markdown.ts'
export * from './syntax/lexical.ts'
export * from './syntax/greek.ts'
export * from './syntax/nameParts.ts'
export * from './syntax/numberParts.ts'
export * from './syntax/settings.ts'
export * from './syntax/text.ts'
export * from './syntax/blocks.ts'
export * from './syntax/constants.ts'
export * from './syntax/notes.ts'
export * from './syntax/scan.ts'
export * from './syntax/layout.ts'
export * from './syntax/steps.ts'
