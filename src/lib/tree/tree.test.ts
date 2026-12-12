/** A sheet as a tree: text → tree → text exactly, through JSON too; its kinds declared; its lines cached. */
import { describe, expect, it } from 'vitest'
import { SAMPLE } from '../content/sample.ts'
import { treeExamples } from '../language/tree.ts'
import { LIBRARY } from '../content/library.ts'
import {
  CORE_OWNER, NODE_KIND, SCHEMA, TOKEN_KIND, declareNodeKinds, ownedKinds, ownerOf, isBlockKind, declaredNodeKinds, decode, encode, isCallKind, isSheetTree, isToken, schemaId, splitLines,
  blockParts, statementNodeOf, statementOf, textOf, treeProblems, type Part, type SheetTree, type SyntaxNode,
  fillTokens, fillValues, openerWords, openerWordsIn, outsideMaths, splitInlineMath, wordPieces,
} from './index.ts'
import { SERIES_TOKEN } from '../../modules/series/grammar.ts'
import { clearLineCache, notedOf } from './lines.ts'
import { unreadExpression } from './expressions.ts'
import { splitNote } from '../syntax.ts'
import { CHEM_ID, CHEM_NODE, CHEM_TOKEN } from '../../modules/chemistry/grammar.ts'
// (The engine installs its modules as it loads: chemistry's kinds of line are then the tree's.)
import { languageTopics } from '../engine/index.ts'

/** Text → tree → text, and text → tree → JSON → tree → text. */
const roundTrips = (source: string) => {
  const tree = encode(source)
  expect(decode(tree)).toBe(source)
  expect(decode(JSON.parse(JSON.stringify(tree)) as SheetTree)).toBe(source)
}

/** Sheets as written: the sample, every Reference example and every Library entry. */
const SHEETS: [string, string][] = [
  ['the sample sheet', SAMPLE],
  ...treeExamples(languageTopics()).map(({ topic, entry, example }): [string, string] => [`${topic.title} ${entry}`, example.source]),
  ...LIBRARY.flatMap((t) => t.entries.map((e): [string, string] => [`${t.title}: ${e.source.slice(0, 30)}`, e.source])),
]

/**
 * Text of every kind, as it is in the repository: the source files and docs.
 * (Any text is a sheet to the tree: one that doesn't read as anything still round-trips.)
 */
const FILES = import.meta.glob<string>(['../../**/*.{ts,tsx,css}', '../../../*.md'], { query: '?raw', import: 'default', eager: true })

/** Characters that tend to break things: every line ending, tabs, braces, `#`, `//`, non-ASCII. */
const TRICKY = ['\n', '\r\n', '\r', '\t', ' ', '  ', '{', '}', '#', '//', '@', 'x', '=', '2.0 m', 'é', 'ψ', '→', '{Na^+}', '<3, 4>', '\u0000', '😀']

/** A small seeded random number generator (mulberry32), so a failing case can be found again. */
function random(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}

/** A part as `kind:text` for a token, `kind(…)` for a node. */
const partSaid = (p: Part): string => (isToken(p) ? `${p.t}:${p.text}` : `${p.kind}(${p.parts.map(partSaid).join(' ')})`)

describe('a sheet as a tree', () => {
  it('gives back every sheet exactly, through JSON too', () => {
    for (const [, source] of SHEETS) roundTrips(source)
  })

  it('gives back any text exactly: every file in the repository', () => {
    const files = Object.values(FILES)
    expect(files.length).toBeGreaterThan(50)
    for (const text of files) roundTrips(text)
    // (Every file in the repository takes a while: 35–50 s on a slower machine running the whole suite, the repository growing.)
  }, 90_000)

  it('keeps every kind of line ending, blank lines, tabs and trailing spaces', () => {
    for (const source of ['', '\n', '\r\n', '\r', '\n\n', 'a', 'a\n', 'a\r\nb\rc\nd', '\tx = 1  \t', '   \n\t\n', '  // a comment  \r\n']) {
      roundTrips(source)
    }
  })

  it('gives back random text exactly', () => {
    const next = random(20261115)
    for (let n = 0; n < 500; n++) {
      const length = Math.floor(next() * 40)
      roundTrips(Array.from({ length }, () => TRICKY[Math.floor(next() * TRICKY.length)]).join(''))
    }
  })

  it('reads a line into an entry: its indentation, its statement, and what follows what it says', () => {
    const [line, blank, comment, noted] = encode('  m = 2.0 kg  \r\n\t\n// note\nx = 1  // one').body
    expect(line).toEqual({
      kind: NODE_KIND.entry,
      parts: [
        { t: TOKEN_KIND.indent, text: '  ' },
        {
          kind: NODE_KIND.calc,
          parts: [
            // (What it says, as an expression: lexer.test.ts.)
            // (What it assigns to, before its `=`: shapes.ts.)
            { kind: NODE_KIND.assigned, parts: [{ t: TOKEN_KIND.word, text: 'm' }] },
            { t: TOKEN_KIND.space, text: ' ' }, { t: TOKEN_KIND.delimiter, text: '=' },
            { t: TOKEN_KIND.space, text: ' ' },
            { kind: NODE_KIND.quantity, parts: [{ t: TOKEN_KIND.number, text: '2.0' }, { t: TOKEN_KIND.space, text: ' ' }, { kind: NODE_KIND.unit, parts: [{ t: TOKEN_KIND.word, text: 'kg' }] }] },
          ],
        },
        { t: TOKEN_KIND.space, text: '  ' }, { t: TOKEN_KIND.eol, text: '\r\n' },
      ],
    })
    expect(blank).toEqual({ kind: NODE_KIND.entry, parts: [{ t: TOKEN_KIND.indent, text: '\t' }, { kind: NODE_KIND.blank, parts: [] }, { t: TOKEN_KIND.eol, text: '\n' }] })
    expect(statementNodeOf(comment).kind).toBe(NODE_KIND.comment)
    // (A note is the entry's, after its statement.)
    expect(noted.parts.slice(1).map((p) => (isToken(p) ? `${p.t}:${p.text}` : p.kind))).toEqual([`${TOKEN_KIND.space}:  `, `${TOKEN_KIND.note}:// one`])
  })

  it('makes each line’s entry once, shared between trees as its line is', () => {
    const [a] = encode('m = 2.0 kg\nx = 1').body
    const [b] = encode('m = 2.0 kg\ny = 2').body
    expect(a).toBe(b)
  })

  it('splits text into lines that join back into it', () => {
    expect(splitLines('a\r\nb\n')).toEqual([{ text: 'a', eol: '\r\n' }, { text: 'b', eol: '\n' }, { text: '', eol: '' }])
  })
})

describe('statements', () => {
  it('reads a call over several lines as one statement: its text as one line, its notes as one line’s', () => {
    const [node] = encode('val = [  // readings\n    1234,\n    // the second\n    5678,\n]  // in mm\nw = 1').body
    const s = statementOf(node)
    expect(s.kind).toBe(NODE_KIND.calc)
    expect(s.lines).toHaveLength(5)
    // (Comments left out, and the trailing comma before the closing bracket; a note stays where it's written.)
    expect(s.text).toBe('val = [  // readings 1234, 5678 ]  // in mm')
    expect(s.noted).toEqual({ body: 'val = [ 1234, 5678 ]', note: 'readings in mm' })
  })

  it('has every token of its lines, each where it is', () => {
    const [node] = encode('y = max(\n    1,\n    2\n)').body
    const { tokens, lines } = statementOf(node)
    const two = tokens.find((t) => t.token.text === '2')!
    expect([two.line, two.at]).toEqual([2, 4])
    expect(lines.map((_, i) => tokens.filter((t) => t.line === i).map((t) => t.token.text).join(''))).toEqual(lines.map((l) => textOf(l)))
  })

  it('is one entry over several lines, its statement of its first line’s kind holding its lines’ parts in order', () => {
    const source = 'val = [  // readings\n    1234,\n    // the second\n    5678,\n]  // in mm\nw = 1'
    const [entry, next] = encode(source).body
    const statement = statementNodeOf(entry)
    expect(statement.kind).toBe(NODE_KIND.calc)
    // (The entry's parts, its statement's in place of it, its expression's structure taken out, are its lines';
    // the last line's note and ending are the entry's.)
    const unread = unreadExpression(statement.parts)
    expect(entry.parts.flatMap((p) => (p === statement ? unread : [p]))).toEqual(statementOf(entry).lines.flatMap((l) => l.parts))
    expect(unread.filter((p) => isToken(p) && p.t === TOKEN_KIND.eol)).toHaveLength(4)
    // (Its expression read across its lines: one list.)
    expect(statement.parts.filter((p) => !isToken(p)).map((p) => (p as SyntaxNode).kind)).toEqual([NODE_KIND.assigned, NODE_KIND.list])
    expect(textOf(next)).toBe('w = 1')
  })

  it('reads a statement from JSON as it does one just read', () => {
    for (const source of ['val = [  // readings\n    1234,\n    // the second\n    5678,\n]  // in mm\nw = 1', 'y = max(\n    1,\n    2\n)', '@table(\n    t,\n    v = x / t\n)']) {
      const [node] = encode(source).body
      const [fromJson] = (JSON.parse(JSON.stringify(encode(source))) as SheetTree).body
      const { lines: _lines, ...read } = statementOf(node)
      const { lines, ...again } = statementOf(fromJson)
      expect(again).toEqual(read)
      expect(lines.map((l) => l.kind)).toEqual(statementOf(node).lines.map((l) => l.kind))
    }
  })

  it('reads a line as itself, and each statement once', () => {
    const [node] = encode('  m = 2.0 kg  // mass\n').body
    expect(statementOf(node)).toMatchObject({ text: '  m = 2.0 kg  // mass', noted: { body: 'm = 2.0 kg', note: 'mass' } })
    expect(statementOf(node)).toBe(statementOf(node))
  })
})

describe('caching', () => {
  it('reads a line once: the same line is the same node, in this tree and the next', () => {
    clearLineCache()
    const before = encode('a = 1\nb = 2\nc = 3')
    // An edit to one line: every other line's node is the one from before.
    const after = encode('a = 1\nb = 20\nc = 3')
    expect(after.body[0]).toBe(before.body[0])
    expect(after.body[1]).not.toBe(before.body[1])
    expect(after.body[2]).toBe(before.body[2])
    // (The same text twice in one sheet is one node.)
    const twice = encode('x\nx\n')
    expect(twice.body[0]).toBe(twice.body[1])
  })

  it('keeps nodes from changing, so sharing them is safe', () => {
    const node = encode('a = 1').body[0]
    expect(Object.isFrozen(node)).toBe(true)
    expect(Object.isFrozen(node.parts)).toBe(true)
    expect(Object.isFrozen(node.parts[0])).toBe(true)
  })

  it('joins a node’s text once, and a node from JSON as often as it’s asked', () => {
    const node = encode('a = 1\n').body[0]
    expect(textOf(node)).toBe('a = 1\n')
    const parsed = JSON.parse(JSON.stringify(node))
    expect(textOf(parsed)).toBe('a = 1\n')
  })
})

describe('the schema', () => {
  it('is versioned, and only a tree in a schema it knows is read', () => {
    expect(encode('x').schema).toBe(schemaId(SCHEMA.version))
    expect(() => decode({ schema: 'mathscribe/999', body: [] })).toThrow(/can't be read/)
    expect(() => decode({ schema: 'other/1', body: [] })).toThrow(/can't be read/)
  })

  it('declares every kind a tree uses, with what it is and whose it is', () => {
    const kinds = new Set(declaredNodeKinds().map((k) => k.kind))
    const walk = (nodes: readonly SyntaxNode[]): string[] =>
      nodes.flatMap((n) => [n.kind, ...walk(n.parts.filter((p): p is SyntaxNode => !isToken(p)))])
    for (const [, source] of SHEETS) for (const kind of walk(encode(source).body)) expect(kinds.has(kind)).toBe(true)
    expect(declaredNodeKinds().every((k) => k.description && k.owner)).toBe(true)
  })

  it('lets a module declare kinds of its own, named with its id, but not one that’s someone else’s', () => {
    const mine = ownedKinds('testing', { node: 'onlyNode' })
    expect(mine.node).toBe('testing.onlyNode')
    declareNodeKinds('testing', { [mine.node]: 'A node only this test declares' })
    expect(declaredNodeKinds().find((k) => k.kind === mine.node)?.owner).toBe('testing')
    expect(ownerOf(mine.node)).toBe('testing')
    expect(ownerOf(NODE_KIND.calc)).toBe(CORE_OWNER)
    // (Its kinds are named for it: not for another module, nor bare, as the core's are.)
    expect(() => declareNodeKinds('another', { [mine.node]: 'Again' })).toThrow(/its kinds are named another\.…/)
    expect(() => declareNodeKinds('another', { [NODE_KIND.calc]: 'Mine' })).toThrow(/its kinds are named another\.…/)
    expect(() => declareNodeKinds(CORE_OWNER, { [mine.node]: 'Mine' })).toThrow(/its kinds are named bare/)
  })

  it('checks a tree from elsewhere: its shape, and that its kinds are declared', () => {
    expect(isSheetTree(JSON.parse(JSON.stringify(encode(SAMPLE))))).toBe(true)
    expect(treeProblems({ schema: schemaId(SCHEMA.version), body: [{ kind: 'nope', parts: [{ t: TOKEN_KIND.text }] }] })).toEqual([
      'body[0]: "nope" isn\'t a declared kind of node',
      'body[0].parts[0]: a token without its text',
    ])
    // (No migrations: a tree in an older schema isn't read.)
    const older = schemaId(SCHEMA.version - 1)
    expect(treeProblems({ schema: older, body: [] })).toEqual([`schema: "${older}" isn't the schema this MathScribe reads (${schemaId(SCHEMA.version)})`])
    expect(() => decode({ schema: older, body: [] })).toThrow(/can't be read/)
    expect(treeProblems([])).toEqual(['the tree: not an object'])
  })
})

/** A tree's shape: each node's kind, indented by depth, its lines' first token's text after it (for the lines). */
function shape(nodes: readonly SyntaxNode[], depth = 0): string[] {
  return nodes.flatMap((n) => {
    // (An entry is shown as its statement, the node of its line's kind, as the readers read it.)
    const own = `${'  '.repeat(depth)}${n.kind === NODE_KIND.entry ? statementNodeOf(n).kind : n.kind}`
    // (A block's head, its body's entries and blocks, and its closer; and the lines of a statement over several.
    // A line's own nodes, its expression's, aren't part of the sheet's shape.)
    const block = isBlockKind(n.kind) ? blockParts(n) : undefined
    const children = block ? [block.head, ...block.body, ...(block.closer ? [block.closer] : [])]
      : statementOf(n).lines.length > 1 ? statementOf(n).lines : []
    return children.length ? [own, ...shape(children, depth + 1)] : [own]
  })
}

describe('the kinds of line, and the blocks they open', () => {
  it('reads each kind of line in the sheet', () => {
    const source = [
      '# Setup', '> Prose', '@latex { \frac{a}{b} }', 'm = 2.0 kg  // mass', '}', 'r = @tuple(1, 2)',
    ].join('\n')
    expect(shape(encode(source).body)).toEqual([
      NODE_KIND.heading, NODE_KIND.paragraph, NODE_KIND.latex, NODE_KIND.calc, NODE_KIND.blockCloser, NODE_KIND.calc,
    ])
  })

  it('holds a block’s lines in it, blocks inside it too, with its }', () => {
    const source = '@scope(Outer) {\n  a = 1\n  @scope(# Inner) {  // a note\n    b = 2\n  }\n}\nc = 3'
    expect(shape(encode(source).body)).toEqual([
      NODE_KIND.block,
      `  ${NODE_KIND.blockOpener}`, `  ${NODE_KIND.calc}`,
      `  ${NODE_KIND.block}`, `    ${NODE_KIND.blockOpener}`, `    ${NODE_KIND.calc}`, `    ${NODE_KIND.blockCloser}`,
      `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.calc,
    ])
  })

  it('reads lines in a block by what the block holds: prose, raw LaTeX, constants', () => {
    const source = [
      '@text(Notes) {', 'Some prose, x = 1 // not a note', '}',
      '@latex {', '\frac{a}{b}', '}',
      '@constants {', 'rho = 1000 kg/m^3', '}',
      'z = 1',
    ].join('\n')
    expect(shape(encode(source).body)).toEqual([
      NODE_KIND.prose, `  ${NODE_KIND.proseOpener}`, `  ${NODE_KIND.proseLine}`, `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.latexBlock, `  ${NODE_KIND.latexOpener}`, `  ${NODE_KIND.latexLine}`, `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.constants, `  ${NODE_KIND.constantsOpener}`, `  ${NODE_KIND.constantLine}`, `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.calc,
    ])
  })

  it('keeps imported data’s rows as one node, up to the first line not indented under it', () => {
    const tree = encode('@import("run.csv")\n    t (s), x (m)\n    0.1, 0.2\n\nx_avg')
    expect(shape(tree.body)).toEqual([NODE_KIND.import, `  ${NODE_KIND.importLine}`, `  ${NODE_KIND.data}`, NODE_KIND.blank, NODE_KIND.calc])
    const [data] = blockParts(tree.body[0]).body
    expect(data.parts).toEqual([{ t: TOKEN_KIND.rows, text: '    t (s), x (m)\n    0.1, 0.2\n' }])
  })

  it('reads a line’s note as a token of its own, from its first // to the end', () => {
    // (A block's title isn't an expression: what it says is one token, before its note. A # after
    // the title, or a second // in the note, is the note's.)
    // (The block's head: its opener's statement, then the spaces and note after what it says.)
    const { head } = blockParts(encode('Forces {  // the force #val // is shown').body[0])
    const opener = head.parts.flatMap((p) => (isToken(p) ? [p] : p.parts))
    expect(opener.map(partSaid)).toEqual([
      `${NODE_KIND.title}(${TOKEN_KIND.text}:Forces)`, `${TOKEN_KIND.space}: `, `${TOKEN_KIND.blockOpen}:{`, `${TOKEN_KIND.space}:  `,
      `${TOKEN_KIND.note}:// the force #val // is shown`,
    ])
    expect(statementNodeOf(head).kind).toBe(NODE_KIND.blockOpener)
  })

  it('reads a // in a quoted string as the string’s, not a note', () => {
    expect(splitNote('@import("http://example.com/a.csv")  // run 1')).toEqual({ body: '@import("http://example.com/a.csv")', note: 'run 1' })
  })

  it('gives a line’s reader its note from its tokens, a tree through JSON too', () => {
    const tree = encode('m = 2.0 kg  // mass')
    // (The line the entry was made from, as it was read.)
    const [line] = statementOf(tree.body[0]).lines
    expect(notedOf(line)).toEqual({ body: 'm = 2.0 kg', note: 'mass' })
    expect(statementOf(tree.body[0]).noted).toEqual({ body: 'm = 2.0 kg', note: 'mass' })
    const copied = JSON.parse(JSON.stringify(tree)) as typeof tree
    expect(statementOf(copied.body[0]).noted).toEqual({ body: 'm = 2.0 kg', note: 'mass' })
    // (The same as reading it from the text: the one reader, syntax/notes.ts.)
    expect(notedOf(line)).toEqual(splitNote('m = 2.0 kg  // mass'))
  })

  it('makes a block of its head, its body and its closer: the opener’s and closer’s entries, and a node of what’s between', () => {
    const [block] = encode('@scope(Box) {  // forces\n    a = 1\n    @scope(Inner) {\n        b = 2\n    }\n}  // end').body
    expect(block.parts.map((p) => (isToken(p) ? p.t : p.kind))).toEqual([NODE_KIND.entry, NODE_KIND.body, NODE_KIND.entry])
    const { head, body, closer } = blockParts(block)
    expect(statementNodeOf(head).kind).toBe(NODE_KIND.blockOpener)
    expect(body.map((p) => p.kind)).toEqual([NODE_KIND.entry, NODE_KIND.block])
    expect(statementNodeOf(closer!).kind).toBe(NODE_KIND.blockCloser)
    expect(textOf(closer!)).toBe('}  // end')
    // (One not closed has no closer: it runs to the end.)
    expect(blockParts(encode('@scope(Open) {\n  a = 1').body[0]).closer).toBeUndefined()
  })

  it('reads a titled block’s opener: its name, its title in its brackets (any #s first), then its {', () => {
    const tokens = (source: string) => statementNodeOf(blockParts(encode(source).body[0]).head).parts.map(partSaid)
    expect(tokens('@scope(## Energy (kinetic)) {  // part 2\n}')).toEqual([
      `${NODE_KIND.blockName}(${TOKEN_KIND.sigil}:@ ${TOKEN_KIND.word}:scope)`, `${TOKEN_KIND.delimiter}:(`, `${TOKEN_KIND.marks}:##`, `${TOKEN_KIND.space}: `,
      `${NODE_KIND.title}(${TOKEN_KIND.text}:Energy (kinetic))`, `${TOKEN_KIND.delimiter}:)`, `${TOKEN_KIND.space}: `, `${TOKEN_KIND.blockOpen}:{`,
    ])
    expect(tokens('@text {\n}')).toEqual([`${NODE_KIND.blockName}(${TOKEN_KIND.sigil}:@ ${TOKEN_KIND.word}:text)`, `${TOKEN_KIND.space}: `, `${TOKEN_KIND.blockOpen}:{`])
  })

  it('reads a block’s @ name as a node: its @, its words, the dots between them, and each one’s brackets, what’s in them as text', () => {
    const name = (source: string) => partSaid(statementNodeOf(blockParts(encode(source).body[0]).head).parts[0])
    expect(name('@columns( 3 ).list.sci {\n}')).toBe(
      'blockName(sigil:@ word:columns delimiter:( text: 3  delimiter:) delimiter:. word:list delimiter:. word:sci)')
    expect(name('@table(title "Mass (g)") {\n}')).toBe('blockName(sigil:@ word:table delimiter:( text:title "Mass (g)" delimiter:))')
    expect(name('@list() {\n}')).toBe('blockName(sigil:@ word:list delimiter:( delimiter:))')
    // (Read for its words: each, and what's in its brackets.)
    const opener = statementNodeOf(blockParts(encode('@columns(3).list {\n}').body[0]).head)
    expect(openerWords(opener)).toEqual({ words: [{ name: 'columns', argument: '3' }, { name: 'list' }] })
    expect(openerWordsIn('@list(1) Notes {')).toEqual({ words: [{ name: 'list', argument: '1' }], title: 'Notes' })
    expect(openerWordsIn('@list(1) Notes')).toBeUndefined()
  })

  it('reads a block that isn’t closed to the end, and a } with none open as a line', () => {
    expect(shape(encode('@scope(Open) {\n  a = 1').body)).toEqual([NODE_KIND.block, `  ${NODE_KIND.blockOpener}`, `  ${NODE_KIND.calc}`])
    expect(shape(encode('}\na = 1').body)).toEqual([NODE_KIND.blockCloser, NODE_KIND.calc])
  })

  it('carries a line whose brackets are open over the lines after it, up to the one closing them', () => {
    const source = 'val = [\n    1234,\n    5678\n]\nw = val_2'
    roundTrips(source)
    expect(shape(encode(source).body)).toEqual([
      NODE_KIND.calc, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.continuation}`, `  ${NODE_KIND.continuation}`, `  ${NODE_KIND.continuation}`,
      NODE_KIND.calc,
    ])
  })

  it('counts round and square brackets, nested, but not those in strings, notes or closed calls', () => {
    const lines = (source: string) => shape(encode(source).body)
    expect(lines('M = [\n    [1, 2],\n    [3, 4]\n]\nx = 1')).toEqual([
      NODE_KIND.calc, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.continuation}`, `  ${NODE_KIND.continuation}`, `  ${NODE_KIND.continuation}`,
      NODE_KIND.calc,
    ])
    expect(lines('y = f(a, g(\n    b\n))\nx = 1')).toEqual([
      NODE_KIND.calc, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.continuation}`, `  ${NODE_KIND.continuation}`, NODE_KIND.calc,
    ])
    expect(lines('a = f(1)\nb = "("  // (\n    c = 2')).toEqual([NODE_KIND.calc, NODE_KIND.calc, NODE_KIND.calc])
  })

  it('carries on a line in a block, closing it at the block’s indentation, and the block’s } still closes the block', () => {
    expect(shape(encode('@scope(Box) {\n    val = [\n        1,\n        2\n    ]\n}\nx = 1').body)).toEqual([
      NODE_KIND.block, `  ${NODE_KIND.blockOpener}`,
      `  ${NODE_KIND.calc}`, `    ${NODE_KIND.calc}`, `    ${NODE_KIND.continuation}`, `    ${NODE_KIND.continuation}`, `    ${NODE_KIND.continuation}`,
      `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.calc,
    ])
  })

  it('ends a bracket never closed where the indentation does, or at a blank line, not at the end of the sheet', () => {
    expect(shape(encode('x = sin(\ny = 2').body)).toEqual([NODE_KIND.calc, NODE_KIND.calc])
    expect(shape(encode('x = sin(\n    1\n\n    y = 2').body)).toEqual([
      NODE_KIND.calc, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.continuation}`, NODE_KIND.blank, NODE_KIND.calc,
    ])
    expect(shape(encode('@scope(Box) {\n    x = sin(\n}\ny = 2').body)).toEqual([
      NODE_KIND.block, `  ${NODE_KIND.blockOpener}`, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.calc,
    ])
  })

  it('reads a call over several lines into the tokens it has on one line: its callee a callee, a module’s settings its settings', () => {
    /** Every token said, at any depth, as its kind and text (not spaces, indentation, line endings or notes, which are where they're written). */
    const said = (parts: readonly Part[]): string[] => parts.flatMap((p) => {
      if (!isToken(p)) return [...(isCallKind(p.kind) ? ['call'] : []), ...said(p.parts)]
      return [TOKEN_KIND.space, TOKEN_KIND.indent, TOKEN_KIND.eol, TOKEN_KIND.note].includes(p.t as never) ? [] : [`${p.t}:${p.text}`]
    })
    const cases: [string, string][] = [
      ['@table(\n    t,\n    x;\n    rows 2-3, lines grid\n)', '@table(t, x; rows 2-3, lines grid)'],
      ['p = @plot(\n    t,\n    x;  // the run\n    fit linear\n)', 'p = @plot(t, x; fit linear)  // the run'],
      ['val = [\n    sqrt(4),\n    5678\n]', 'val = [sqrt(4), 5678]'],
    ]
    for (const [multiline, oneLine] of cases) {
      const [statement] = encode(multiline).body
      expect(said(statement.parts).filter((t) => t !== 'call'))
        .toEqual(said(encode(oneLine).body[0].parts).filter((t) => t !== 'call'))
      // (Its first line's callee is in a call, open on that line; a series' bracket is the line's own.)
      if (!oneLine.startsWith('val = [')) expect(said(statementOf(statement).lines[0].parts)).toContain('call')
    }
    const settings = statementOf(encode(cases[0][0]).body[0]).lines[3].parts.find((p) => isToken(p) && p.t === SERIES_TOKEN.settings)
    expect(settings).toEqual({ t: SERIES_TOKEN.settings, text: 'rows 2-3, lines grid' })
  })

  it('carries a call on over a value at the wrong indentation, but not over a line that stands alone', () => {
    const source = '@scope(Box) {\n    Fs = [\n0.231 N pm 0.0041 N,\n        0.300 N pm 0.0028 N\n    ]\n}'
    expect(shape(encode(source).body)).toEqual([
      NODE_KIND.block, `  ${NODE_KIND.blockOpener}`,
      `  ${NODE_KIND.calc}`, `    ${NODE_KIND.calc}`, `    ${NODE_KIND.continuation}`, `    ${NODE_KIND.continuation}`, `    ${NODE_KIND.continuation}`,
      `  ${NODE_KIND.blockCloser}`,
    ])
    // (A line assigning a name, a block's `}` and a heading each stand alone; nor does a line carry on what doesn't expect more.)
    expect(shape(encode('x = sin(\ny = 2').body)).toEqual([NODE_KIND.calc, NODE_KIND.calc])
    expect(shape(encode('@scope(Box) {\n    x = sin(\n}').body)).toEqual([
      NODE_KIND.block, `  ${NODE_KIND.blockOpener}`, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.blockCloser}`,
    ])
    expect(shape(encode('x = f(1\n2').body)).toEqual([NODE_KIND.calc, NODE_KIND.calc])
  })

  it('reads a continuation line’s tokens as they are, not for what it assigns', () => {
    const [statement] = encode('@table(\n    t,\n    v = x / t\n)').body
    const column = statementOf(statement).lines[2]
    expect(column.kind).toBe(NODE_KIND.continuation)
    expect(column.parts.some((p) => !isToken(p) && p.kind === NODE_KIND.assigned)).toBe(false)
  })

  it('carries on only expressions by their brackets: not prose (whose paragraph is a unit of its own) or a heading', () => {
    expect(shape(encode('@text(Notes) {\n    see (below\n        more\n}').body)).toEqual([
      NODE_KIND.prose, `  ${NODE_KIND.proseOpener}`, `  ${NODE_KIND.proseLine}`, `    ${NODE_KIND.proseLine}`, `    ${NODE_KIND.proseLine}`,
      `  ${NODE_KIND.blockCloser}`,
    ])
    expect(shape(encode('# Heading (one\n    x = 1').body)).toEqual([NODE_KIND.heading, NODE_KIND.calc])
  })

  it('reads a block on one line as the lines it would be: its opener, its body, its closer', () => {
    const source = '@center { x = a + b }  // note\n@scope(Box) { @show.only.name { m = 2 kg } }\ny = 2'
    expect(decode(encode(source))).toBe(source)
    expect(shape(encode(source).body)).toEqual([
      NODE_KIND.layout, `  ${NODE_KIND.layoutOpener}`, `  ${NODE_KIND.calc}`, `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.block, `  ${NODE_KIND.blockOpener}`, `  ${NODE_KIND.steps}`, `    ${NODE_KIND.stepsOpener}`, `    ${NODE_KIND.calc}`,
      `    ${NODE_KIND.blockCloser}`, `  ${NODE_KIND.blockCloser}`,
      NODE_KIND.calc,
    ])
    // (Not one: a raw block's, one whose `{` the last `}` doesn't close, or one with more than its name before its `{`.)
    expect(shape(encode('@latex { \\frac{a}{b} }').body)).toEqual([NODE_KIND.latex])
    expect(shape(encode('@scope({Na^+}) {\n    x = 1\n}').body)[0]).toBe(NODE_KIND.block)
    expect(shape(encode('@center { a } b }').body)).toEqual([NODE_KIND.calc])
  })

  it('reads a module’s own kinds of line: chemistry’s', () => {
    const source = '@chem.species {\n  dietzeite = {7Ca(IO3)2*8CaCrO4}\n}\n@chem.species edta = {EDTA^4-}\n{2 H2 + O2 -> 2 H2O}'
    expect(shape(encode(source).body)).toEqual([
      CHEM_NODE.species, `  ${CHEM_NODE.speciesOpener}`, `  ${CHEM_NODE.speciesEntry}`, `  ${NODE_KIND.blockCloser}`,
      CHEM_NODE.speciesLine, CHEM_NODE.reaction,
    ])
    expect(declaredNodeKinds().find((k) => k.kind === CHEM_NODE.species)?.owner).toBe(CHEM_ID)
  })
})

describe('a text block’s kinds of line, and its units', () => {
  /** A text block's body, as its items' kinds (a unit's lines under it), from its lines. */
  const textShape = (...lines: string[]) => {
    const [block] = encode(['@text {', ...lines.map((l) => `    ${l}`), '}'].join('\n')).body
    return shape(blockParts(block).body)
  }
  /** A line of a text block's tokens, as `kind:text`, its indentation and ending left out. */
  const tokensOfLine = (line: string) => {
    const [block] = encode(`@text {\n    ${line}\n}`).body
    const [entry] = blockParts(block).body
    return statementOf(entry).lines[0].parts
      .filter((p): p is Exclude<Part, SyntaxNode> => isToken(p) && p.t !== TOKEN_KIND.indent && p.t !== TOKEN_KIND.eol)
      .map((t) => `${t.t}:${t.text}`)
  }

  it('reads each kind of line by its mark, a token of its own', () => {
    expect(tokensOfLine('# Method')).toEqual(['marks:#', 'space: ', 'text:Method'])
    expect(tokensOfLine('> what they said')).toEqual(['marker:>', 'space: ', 'text:what they said'])
    expect(tokensOfLine('- an item')).toEqual(['marker:-', 'space: ', 'text:an item'])
    expect(tokensOfLine('12. an item')).toEqual(['marker:12.', 'space: ', 'text:an item'])
    expect(tokensOfLine('---')).toEqual(['marker:---'])
    expect(tokensOfLine('$$ F = k x $$')).toEqual(['marker:$$', 'space: ', 'text:F = k x', 'space: ', 'marker:$$'])
    expect(tokensOfLine('$$')).toEqual(['marker:$$'])
    expect(tokensOfLine('\\int x dx$$')).toEqual(['text:\\int x dx', 'marker:$$'])
    // (Not marks: no space after them, or too many `#`s.)
    expect(textShape('-item', '####### seven', '1.5 kg')).toEqual([`${NODE_KIND.proseLine}`, `  ${NODE_KIND.proseLine}`, `  ${NODE_KIND.proseLine}`, `  ${NODE_KIND.proseLine}`])
  })

  it('gathers a paragraph’s lines into one unit, up to a blank line or a line of another kind', () => {
    expect(textShape('one', 'two', '', 'three', '# Heading', 'four')).toEqual([
      NODE_KIND.proseLine, `  ${NODE_KIND.proseLine}`, `  ${NODE_KIND.proseLine}`, NODE_KIND.blank, NODE_KIND.proseLine,
      NODE_KIND.textHeading, NODE_KIND.proseLine,
    ])
    // (A comment is among its lines, as if it weren't there.)
    expect(textShape('one', '// a note', 'two')).toEqual([
      NODE_KIND.proseLine, `  ${NODE_KIND.proseLine}`, `  ${NODE_KIND.comment}`, `  ${NODE_KIND.proseLine}`,
    ])
  })

  it('gathers a quote’s lines, and a list’s item’s, with the prose after them', () => {
    expect(textShape('> one', '> two', 'three', '- item', 'more', '- next', '> quote')).toEqual([
      NODE_KIND.quote, `  ${NODE_KIND.quote}`, `  ${NODE_KIND.quote}`, `  ${NODE_KIND.proseLine}`,
      NODE_KIND.bulletItem, `  ${NODE_KIND.bulletItem}`, `  ${NODE_KIND.proseLine}`,
      NODE_KIND.bulletItem, NODE_KIND.quote,
    ])
  })

  it('gathers displayed maths from its $$ to the line ending with $$, blank lines and any kind of line too', () => {
    expect(textShape('$$', 'a', '', '- b', '$$', 'after')).toEqual([
      NODE_KIND.displayMaths, `  ${NODE_KIND.displayMaths}`, `  ${NODE_KIND.proseLine}`, `  ${NODE_KIND.blank}`,
      `  ${NODE_KIND.bulletItem}`, `  ${NODE_KIND.displayMaths}`, NODE_KIND.proseLine,
    ])
    expect(textShape('$$a', 'b$$', '$$c$$', '$$d')).toEqual([
      NODE_KIND.displayMaths, `  ${NODE_KIND.displayMaths}`, `  ${NODE_KIND.displayMathsEnd}`, NODE_KIND.displayMaths, NODE_KIND.displayMaths,
    ])
  })

  it('keeps a title page’s lines each a line of its own, read as text', () => {
    const [block] = encode('@titlepage {\n    Title\n    # not a heading\n    by me\n}').body
    expect(shape(blockParts(block).body)).toEqual([NODE_KIND.proseLine, NODE_KIND.proseLine, NODE_KIND.proseLine])
  })
})

describe('text read whole: emphasis as nodes, and markup over a line break', () => {
  /** A statement's parts as `kind:text` tokens and `kind(…)` nodes, its layout left out. */
  const said = (parts: readonly Part[]): string => parts
    .filter((p) => !isToken(p) || (p.t !== TOKEN_KIND.indent && p.t !== TOKEN_KIND.eol && p.t !== TOKEN_KIND.space))
    .map((p) => (isToken(p) ? `${p.t}:${p.text}` : `${p.kind}(${said(p.parts)})`)).join(' ')
  /** The first statement of a text block's body, from its lines. */
  const textStatement = (...lines: string[]) => {
    const [block] = encode(['@text {', ...lines.map((l) => `    ${l}`), '}'].join('\n')).body
    return statementNodeOf(blockParts(block).body[0])
  }

  it('reads a block’s title and a table’s cells as text, each on its own', () => {
    const { head, body } = blockParts(encode('@scope(## **Forces** on *m_1*) {\n    @table {\n        *a* | b*\n    }\n}').body[0])
    expect(said(statementNodeOf(head).parts)).toBe(
      'blockName(sigil:@ word:scope) delimiter:( marks:## title(bold(emphasis:** text:Forces emphasis:**) text: on  italic(emphasis:* text:m subscript:_1 emphasis:*)) delimiter:) blockOpen:{')
    const [row] = blockParts(body[0]).body
    // (A mark doesn't pair across a cell's `|`: `b*` is text.)
    expect(said(statementNodeOf(row).parts)).toBe('cell(italic(emphasis:* text:a emphasis:*)) delimiter:| cell(text:b text:*)')
    const source = '@scope(**Forces** {{x}}) {\n}\nWhat *if* {\n}'
    expect(decode(encode(source))).toBe(source)
  })

  it('pairs emphasis into bold and italic nodes, a mark nothing pairs text', () => {
    expect(said(textStatement('a **bold** and *it*').parts)).toBe(
      'text:a  bold(emphasis:** text:bold emphasis:**) text: and  italic(emphasis:* text:it emphasis:*)')
    expect(said(textStatement('***both***').parts)).toBe(
      'bold(emphasis:** italic(emphasis:* text:both emphasis:*) emphasis:**)')
    expect(said(textStatement('2 * 3 and **a *b**').parts)).toBe('text:2  text:* text: 3 and  bold(emphasis:** text:a  text:* text:b emphasis:**)')
    // (A link's brackets come first: a mark inside its text pairs only with one inside it.)
    expect(said(textStatement('*a [b* c](https://x.y)').parts)).toBe(
      'text:* text:a  link(delimiter:[ text:b text:* text: c delimiter:] delimiter:( address:https://x.y delimiter:))')
    expect(said(statementNodeOf(encode('# A *heading*').body[0]).parts)).toBe('marks:# text:A  italic(emphasis:* text:heading emphasis:*)')
  })

  it('reads a paragraph’s lines as one: emphasis and maths over a line break, each line keeping its own tokens', () => {
    const statement = textStatement('*two $a +', 'b$ lines*')
    expect(said(statement.parts)).toBe('italic(emphasis:* text:two  maths(delimiter:$ tex:a + tex:b delimiter:$) text: lines emphasis:*)')
    // (Each line as the editor reads it: on its own, its `$` and `*` no pair.)
    const [first] = statementOf(statement).lines
    expect(said(first.parts)).toBe('emphasis:* text:two $a +')
    const source = '@text {\n    > *a quote\n    >   over\n\n    two*\n    [a\n    link](https://x.y)\n}'
    expect(decode(encode(source))).toBe(source)
  })
})

describe('text not from a sheet’s line, read as a line’s text is', () => {
  it('splits text at its inline maths, a dollar escaped or in a value not maths', () => {
    expect(splitInlineMath('a $x^2$ b \\$5 {{"$y$"}}')).toEqual([
      { math: false, value: 'a ' }, { math: true, value: 'x^2' }, { math: false, value: ' b \\$5 {{"$y$"}}' },
    ])
    expect(outsideMaths('m_1 $m_2$', (part) => part.toUpperCase())).toBe('M_1 $m_2$')
  })

  it('reads the subscripts in words, not in a value or an address', () => {
    expect(wordPieces('F_net_x of {{t_0}} at https://x.y/a_b')).toEqual([
      { sub: false, value: 'F' }, { sub: true, value: 'net' }, { sub: true, value: 'x' },
      { sub: false, value: ' of {{t_0}} at https://x.y/a_b' },
    ])
    expect(wordPieces('m_{H2O}')).toEqual([{ sub: false, value: 'm' }, { sub: true, value: 'H2O' }])
  })

  it('fills in its values, the value nodes the tree reads, in inline maths too', () => {
    expect(fillValues('{{V:4 to mL}} and $x = {{x}}$', (source, typed, inMaths) => `<${source}|${typed}|${inMaths}>`))
      .toBe('<V:4 to mL|{{V:4 to mL}}|false> and $x = <x|{{x}}|true>$')
    // (One not closed, `{{x` to the end, is as typed: it's being typed.)
    expect(fillValues('so {{x', () => '<>')).toBe('so {{x')
  })

  it('fills in a module’s tokens, only where the tree reads them', () => {
    expect(fillTokens('{Na^+} and $\\{x\\}$, m_{H2O}', (t) => (t.t === CHEM_TOKEN.formula ? `<${t.text}>` : undefined))).toBe('<{Na^+}> and $\\{x\\}$, m_{H2O}')
  })
})
