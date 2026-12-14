/**
 * The reader of each kind of node in a sheet's tree (the core's: a module's are
 * its own). The tree says what each line is, and which lines a block holds.
 */
import {
  BLOCK_CLOSE, BLOCK_OPEN, CONSTANTS_BLOCK, EXACT_SETTING, LATEX_BLOCK, LAYOUT_STYLE, LAYOUT_SYNTAX, STEPS_SYNTAX, DISPLAY, SIGIL,
  COMMENT_START, HEADING_MARK, KEYWORD, LAYOUTS_IN_PROSE, TITLED_BLOCK, bracesBalance, titledOpenerText, type TitledOpener,
} from '../syntax.ts'
import {
  BLOCK_KIND, HEADING_LEVEL, SYMBOL_KIND, type Block, type CalcBlock, type CardBlock, type CardEntry, type DefinedName, type GroupBlock, type HeadingLevel,
  type SectionTitle, type ImportBlock, type LayoutBlock,
} from '../sheet/blocks.ts'
import { mathsSegments, titleOrNone, titleSegments, type Segments } from '../sheet/segments.ts'
import { NODE_KIND, TOKEN_KIND, isToken, openerWords, statementOf, textOf, type Part, type SyntaxNode } from '../tree/index.ts'
import { importOf, lineShape, returnedOf } from '../tree/shapes.ts'
import { RETURN_OUTSIDE, RETURN_WITHOUT_VALUE, type FunctionBody } from '../engine/index.ts'
import { constantDeclarationOf, readCsv } from './lineSyntax.ts'
import { NodeReader, SheetWideReader, bodyLines, declaredIn, noteOf, openerOf, type Line, type LineContext, type TreeItem } from './reader.ts'
import { MarkdownReader } from './markdown.ts'
import type { SheetReader } from './sheetReader.ts'

// ---------------------------------------------------------------------------
// Read before anything else: what applies to the whole sheet
// ---------------------------------------------------------------------------

/**
 * Declarations, `@c:4` or `@a_0:3 to angstrom` on a line of its own: they apply
 * to the whole sheet, constants defined from them included, so they're read
 * before the constants. The first declaration of a constant wins; later ones get
 * a warning. (The line itself is worked out as a calculation, where it's written.)
 */
class DeclarationsReader extends NodeReader {
  // (It reads no node: a declaration is worked out as a calculation where it's written.)
  readonly kinds = []

  override prepare(sheet: SheetReader): void {
    // (Each statement, at any depth, from the tree: a line of prose that looks like one isn't one.)
    for (const item of sheet.allItems()) {
      const d = constantDeclarationOf(item.node)
      if (!d || d.precision === '0') continue
      const line = item.line.number
      const first = sheet.declaredAt.get(d.key)
      if (first !== undefined) {
        sheet.duplicateDeclarations.set(line, `${SIGIL}${d.name} is already declared on line ${first}; this line doesn't change it.`)
        continue
      }
      sheet.declaredAt.set(d.key, line)
      sheet.declarations.set(line, d)
      if (d.precision !== undefined) {
        sheet.calc.declareConstantPrecision(d.key, d.precision === EXACT_SETTING ? EXACT_SETTING : Number(d.precision))
      }
      if (d.unit !== undefined) sheet.calc.declareConstantUnit(d.key, d.unit)
    }
  }

  override readsAhead(item: TreeItem): boolean {
    return constantDeclarationOf(item.node) !== null
  }

  read(): void {}
}

/** An `@constants { }` block's title, on its card. */
export const CONSTANTS_TITLE = 'Constants'

/** Every `@constants { }` block's constants, defined first, so `@name` works anywhere in the sheet, above the block too. */
class ConstantsReader extends SheetWideReader<CardBlock> {
  readonly kinds = [NODE_KIND.constants]

  override prepare(sheet: SheetReader): void {
    const { calc } = sheet
    for (const item of sheet.allItems()) {
      if (item.node.kind !== NODE_KIND.constants) continue
      const opener = item.line.parts
      const entries: CardEntry[] = []
      /** Precision declarations in the block, shown once all its constants exist. */
      const declarations: number[] = []
      for (const { node, line: { number, trimmed: text, parts: entry } } of item.body) {
        if (node.kind === NODE_KIND.comment || !text || text.startsWith(HEADING_MARK)) continue
        if (constantDeclarationOf(node)) {
          declarations.push(entries.length)
          entries.push({ line: number, source: entry.body, note: noteOf(entry), tex: '' })
          continue
        }
        entries.push({ line: number, source: entry.body, note: noteOf(entry), ...calc.defineConstant(entry.body) })
      }
      for (const k of declarations) {
        const e = entries[k]
        const result = calc.evaluate(e.source)
        entries[k] = {
          ...e, ...result,
          info: result.error ? undefined : sheet.declarationInfo(e.line),
          warning: sheet.duplicateDeclarations.get(e.line) ?? result.warning,
        }
      }
      const line = item.line.number
      // Each constant is usable anywhere as `@name`.
      const defines = entries.flatMap((e): DefinedName[] => {
        const { target } = lineShape(e.source)
        return target?.kind === NODE_KIND.assigned ? [{ name: `${SIGIL}${target.name}`, kind: SYMBOL_KIND.constant, line: e.line, tex: e.tex }] : []
      })
      this.prepared.set(item.line.index, {
        kind: BLOCK_KIND.card, title: CONSTANTS_TITLE, line, endLine: item.last + 1, note: noteOf(opener), entries, defines,
        error: item.closer ? undefined : `The ${SIGIL}${CONSTANTS_BLOCK} block on line ${line} is missing its closing ${BLOCK_CLOSE}.`,
      })
    }
  }
}

// ---------------------------------------------------------------------------
// Lines of text
// ---------------------------------------------------------------------------

/** `# Title`, `## Title`, `### Title`: a heading, numbered as LaTeX numbers sections and subsections. */
class HeadingReader extends NodeReader {
  readonly kinds = [NODE_KIND.heading]

  read({ node, line }: TreeItem, sheet: SheetReader): void {
    const heading = headingIn(node)!
    addHeading(sheet, line, heading.level, heading.text)
  }
}

const isTokenKind = (part: Part | undefined, t: string) => !!part && isToken(part) && part.t === t

/** The text of parts, as typed, without the spaces at its ends. */
const trimmedText = (parts: readonly Part[]) => parts.map(textOf).join('').trim()

/**
 * A heading's level and text, from its node's tokens: a heading line's, all
 * after its `#`s (`## Title`), or a block opener's title after them
 * (`@scope(## Title) {`); undefined if it has no `#`s.
 */
function headingIn(node: SyntaxNode): { level: HeadingLevel; text: string } | undefined {
  const at = node.parts.findIndex((p) => isTokenKind(p, TOKEN_KIND.marks))
  if (at < 0) return undefined
  const after = node.parts.slice(at + 1)
  const end = after.findIndex((p) => (isToken(p) ? p.t !== TOKEN_KIND.space : p.kind !== NODE_KIND.title))
  const text = trimmedText(node.kind === NODE_KIND.heading || end < 0 ? after : after.slice(0, end))
  return { level: Math.min(textOf(node.parts[at]).length, HEADING_LEVEL.paragraph) as HeadingLevel, text }
}

/**
 * A titled block's opener, `@scope(## Kinematics) {` or `@text {`, read from
 * its tokens: which block (its `blockName`), and its title as written between
 * its brackets (`## Kinematics`; '' without one); undefined if it isn't one.
 */
function titledIn(opener: SyntaxNode): TitledOpener | undefined {
  const said = opener.parts.filter((p) => !isTokenKind(p, TOKEN_KIND.space))
  const [named, ...rest] = said
  const name = named && !isToken(named) && named.kind === NODE_KIND.blockName ? textOf(named).slice(SIGIL.length) : ''
  if (!TITLED_BLOCK.has(name) || !isTokenKind(rest.at(-1), TOKEN_KIND.blockOpen)) return undefined
  const between = rest.slice(0, -1)
  if (!between.length) return { name, title: '' }
  const [open, close] = [between[0], between.at(-1)]
  if (between.length < 2 || !isTokenKind(open, TOKEN_KIND.delimiter) || !isTokenKind(close, TOKEN_KIND.delimiter)) return undefined
  return { name, title: trimmedText(opener.parts.slice(opener.parts.indexOf(open) + 1, opener.parts.indexOf(close!))) }
}

/** The parts of a node after its first token of a kind (its `>`, its `{`, its `return`). */
const partsAfter = (node: SyntaxNode, t: string) => node.parts.slice(node.parts.findIndex((p) => isTokenKind(p, t)) + 1)

/** A heading's number, as LaTeX numbers sections and subsections (none for a bold paragraph). */
function headingNumber(sheet: SheetReader, level: HeadingLevel): string | undefined {
  // Mirror LaTeX's counters: a new section resets the subsection count.
  if (level === HEADING_LEVEL.section) {
    sheet.section++
    sheet.subsection = 0
    return `${sheet.section}`
  }
  if (level === HEADING_LEVEL.subsection) {
    sheet.subsection++
    return `${sheet.section}.${sheet.subsection}`
  }
  return undefined
}

/** Add a heading, numbered as LaTeX numbers sections and subsections. */
function addHeading(sheet: SheetReader, line: Line, level: HeadingLevel, text: string): void {
  sheet.add({ kind: BLOCK_KIND.heading, line: line.number, level, number: headingNumber(sheet, level), ...sheet.drawnWithValues(text) })
}

/** `> Some prose`: a paragraph. */
class TextReader extends NodeReader {
  readonly kinds = [NODE_KIND.paragraph]

  read({ node, line }: TreeItem, sheet: SheetReader): void {
    sheet.add({ kind: BLOCK_KIND.text, line: line.number, ...sheet.drawnWithValues(trimmedText(partsAfter(node, TOKEN_KIND.marker))) })
  }
}

/** `@latex { … }`: raw LaTeX, up to a `}` on its own line, or all on this one. */
class LatexReader extends NodeReader {
  readonly kinds = [NODE_KIND.latex, NODE_KIND.latexBlock]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const rest = trimmedText(partsAfter(item.node.kind === NODE_KIND.latex ? item.node : openerOf(item), TOKEN_KIND.blockOpen))
    if (item.node.kind === NODE_KIND.latex) {
      // (Its `}` is the one after the LaTeX's own braces: `\frac{a}{b}` alone isn't closed.)
      const closed = rest.endsWith(BLOCK_CLOSE) && bracesBalance(rest.slice(0, -BLOCK_CLOSE.length))
      sheet.add({
        kind: BLOCK_KIND.latex, line: line.number, latex: closed ? rest.slice(0, -BLOCK_CLOSE.length).trim() : rest,
        error: closed ? undefined : `${SIGIL}${LATEX_BLOCK} on one line ends with its ${BLOCK_CLOSE}: ${SIGIL}${LATEX_BLOCK} ${BLOCK_OPEN} \\frac{a}{b} ${BLOCK_CLOSE}.`,
      })
      return
    }
    const latex = bodyLines(item).map((l) => l.trimmed).filter(Boolean).join('\n')
    sheet.add({
      kind: BLOCK_KIND.latex, line: line.number, endLine: item.last + 1, latex,
      error: !item.closer ? `The ${SIGIL}${LATEX_BLOCK} block on line ${line.number} is missing its closing ${BLOCK_CLOSE}.`
        : !latex ? `The ${SIGIL}${LATEX_BLOCK} block on line ${line.number} is empty: put the LaTeX before its ${BLOCK_CLOSE}.` : undefined,
    })
    sheet.blankRun = 0
  }
}

// ---------------------------------------------------------------------------
// Blocks whose body is the lines indented under them
// ---------------------------------------------------------------------------

/** `@import("run1.csv")`: the file's rows are every following line indented further. */
class ImportReader extends NodeReader {
  readonly kinds = [NODE_KIND.import]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const { note } = line
    const imported = importOf(openerOf(item).parts)!
    // The rows are the lines straight under it, indented further (the tree's: a blank line ends them).
    const rowLines = item.body.flatMap((b) => b.rows)
    const rows = rowLines.map((r) => r.trimmed)
    if (rows.length) sheet.blankRun = 0
    const endLine = item.last + 1
    const block: ImportBlock = {
      kind: BLOCK_KIND.import, line: line.number, endLine, name: imported.name, file: imported.file, columns: [], rows: 0, note,
      hidden: sheet.context.display === DISPLAY.hidden,
    }
    if (rows.length) {
      const csv = readCsv(rows)
      const defined = csv.error ? { columns: [], error: csv.error } : sheet.calc.defineData(csv.columns, imported.name)
      Object.assign(block, { columns: defined.columns, rows: csv.rows, error: defined.error })
    } else if (imported.file !== undefined) {
      block.error = `The data from ${imported.file} is missing: choose the file again.`
    }
    sheet.add(block)
  }
}

// ---------------------------------------------------------------------------
// Braced blocks: opened with `{`, closed by `}`
// ---------------------------------------------------------------------------

/** `}` with no block open (a block's own `}` is read with the block: see SheetReader.closeAt). */
class CloseReader extends NodeReader {
  readonly kinds = [NODE_KIND.blockCloser]

  read({ line }: TreeItem, sheet: SheetReader): void {
    sheet.add({ kind: BLOCK_KIND.calc, line: line.number, source: line.parts.body, tex: '', error: `Unmatched ${BLOCK_CLOSE}: no block is open here.` })
  }
}

/** The blank lines that start a new column in columns of prose (one only starts a paragraph). */
const PROSE_COLUMN_BREAK = 2

/**
 * `@text(Discussion) {` and `@titlepage {`: the lines up to the `}` are
 * prose, not calculations. A text block is Markdown (markdown.ts): lines run
 * together into paragraphs, a blank line starts a new one, and it has headings,
 * lists, quotes, rules and displayed maths of its own; inside `@columns`,
 * two blank lines start the next column, a text block of its own. On a title
 * page each line stays a line of its own, a blank line leaves a gap, and the
 * first line is the title.
 */
class ProseLayoutReader extends NodeReader {
  readonly kinds = [NODE_KIND.prose]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const { note } = line
    const titled = titledIn(openerOf(item))
    const opener = titled ? undefined : LAYOUT_SYNTAX.read(openerWords(openerOf(item)))!
    const style = opener?.style ?? LAYOUT_STYLE.text
    const titlePage = style === LAYOUT_STYLE.titlepage
    // (A text block's title, values and all, from before it, a heading's numbered as one; a title page's is its first line.)
    const heading = headingIn(openerOf(item))
    const title = sheet.titleWithValues(heading?.text ?? titled?.title ?? '')
    const section = heading ? { level: heading.level, number: headingNumber(sheet, heading.level) } : undefined
    const display = (opener?.display === DISPLAY.hidden ? opener.display : undefined) ?? sheet.hiddenHere
    const make = (at: number): LayoutBlock => ({
      kind: BLOCK_KIND.layout, line: at, style, members: opener?.members, children: [], indent: line.indent, display,
    })
    const block: LayoutBlock = {
      ...make(line.number), title: title.title, section, note, columns: opener?.columns, warning: opener?.warning, error: opener?.error ?? title.error,
    }
    // Inside `@columns`, where a blank line starts a paragraph, two start the next column: a text block of its own.
    const around = sheet.open.at(-1)
    const inColumns = !titlePage && around?.kind === BLOCK_KIND.layout && !!around.columns
    const blocks = [block]
    // A text block is Markdown (markdown.ts).
    let markdown = new MarkdownReader(sheet, block.children)
    let titleSource = ''
    let gap = false
    let blanks = 0
    for (const inner of item.body) {
      if (inner.node.kind === NODE_KIND.comment) continue
      const bodyLine = inner.line
      const { number, trimmed: text } = bodyLine
      const current = blocks.at(-1)!
      // (`@center { }` in it: some of its lines, laid out, between its paragraphs.)
      if (inner.node.kind === NODE_KIND.layout) {
        markdown.end()
        current.children.push(layoutInProse(inner, sheet))
        markdown = new MarkdownReader(sheet, current.children)
        blanks = 0
        gap = true
        continue
      }
      if (!text) {
        markdown.blank()
        gap = current.children.length > 0
        blanks++
        continue
      }
      if (blanks >= PROSE_COLUMN_BREAK && current.children.length) {
        // (On a title page in columns, the next column starts here.)
        if (current.columns && current.columns.breaks.at(-1) !== current.children.length) {
          current.columns.breaks.push(current.children.length)
          gap = false
        } else if (inColumns) {
          markdown.end()
          const next = make(number)
          blocks.push(next)
          markdown = new MarkdownReader(sheet, next.children)
          gap = false
        }
      }
      blanks = 0
      if (!titlePage) {
        markdown.read(inner)
        continue
      }
      if (!titleSource) {
        titleSource = text
        continue
      }
      if (gap) block.children.push({ kind: BLOCK_KIND.spacer, line: number })
      gap = false
      block.children.push({ kind: BLOCK_KIND.text, line: number, ...sheet.drawnWithValues(text) })
    }
    markdown.end()
    if (titlePage) {
      const firstLine = sheet.titleWithValues(titleSource)
      block.title = firstLine.title
      block.error ??= firstLine.error
    }
    sheet.blankRun = 0
    // (Each of a text block's columns ends where the next starts; the last, at its `}`.)
    blocks.forEach((b, i) => { b.endLine = i + 1 < blocks.length ? blocks[i + 1].line - 1 : item.last + 1 })
    if (!item.closer) block.error = `${LAYOUT_SYNTAX.openerOf(block)} is missing its closing ${BLOCK_CLOSE}.`
    else if (!block.children.length && !(titlePage && block.title)) {
      block.error ??= `${LAYOUT_SYNTAX.openerOf(block)} is empty: put the text that belongs to it before its ${BLOCK_CLOSE}.`
    }
    for (const b of blocks) sheet.add(b)
  }
}

/**
 * `@center {` inside prose: its lines up to its `}` are prose too,
 * Markdown, laid out as it says (`LAYOUTS_IN_PROSE`; any other layout is an
 * error, its lines still read).
 */
function layoutInProse(item: TreeItem, sheet: SheetReader): LayoutBlock {
  const { line } = item
  const opener = LAYOUT_SYNTAX.read(openerWords(openerOf(item)))!
  const block: LayoutBlock = {
    kind: BLOCK_KIND.layout, line: line.number, note: line.note, style: opener.style, members: opener.members, children: [],
    indent: line.indent, display: sheet.hiddenHere, endLine: item.last + 1, error: opener.error, warning: opener.warning,
  }
  let markdown = new MarkdownReader(sheet, block.children)
  for (const inner of item.body) {
    if (inner.node.kind === NODE_KIND.comment) continue
    if (inner.node.kind === NODE_KIND.layout) {
      markdown.end()
      block.children.push(layoutInProse(inner, sheet))
      markdown = new MarkdownReader(sheet, block.children)
    } else if (inner.line.trimmed) markdown.read(inner)
    else markdown.blank()
  }
  markdown.end()
  const written = LAYOUT_SYNTAX.openerOf(block)
  if (!opener.style || !LAYOUTS_IN_PROSE.has(opener.style)) {
    const allowed = [...LAYOUTS_IN_PROSE].map((s) => LAYOUT_SYNTAX.openerText([s])).join(' or ')
    block.error ??= `${written} doesn't go in prose: only ${allowed} does (a list is written - item).`
  } else if (!item.closer) block.error ??= `${written} is missing its closing ${BLOCK_CLOSE}.`
  else if (!block.children.length) block.error ??= `${written} is empty: put the text that belongs to it before its ${BLOCK_CLOSE}.`
  return block
}

/**
 * `@list(1) {`, `@sci.multiline {`, `@align.sym.val {`: the lines up to its `}`
 * are laid out together, shown as its words say, the steps of each too (and
 * stay in scope after it).
 */
class LayoutReader extends NodeReader {
  readonly kinds = [NODE_KIND.layout]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const { note } = line
    const opener = LAYOUT_SYNTAX.read(openerWords(openerOf(item)))!
    const block: LayoutBlock = {
      kind: BLOCK_KIND.layout, line: line.number, note, style: opener.style, marker: opener.marker, members: opener.members, children: [], indent: line.indent,
      columns: opener.columns,
      display: opener.display ?? sheet.hiddenHere,
      multiline: opener.multiline,
      notation: opener.notation,
      error: opener.error,
      warning: opener.warning,
    }
    sheet.add(block)
    sheet.open.push(block)
    readBody(item, sheet, { display: opener.display, multiline: opener.multiline, notation: opener.notation, steps: opener.steps && [opener.steps] })
  }
}

/**
 * `@show.not.sub {`: the lines up to its `}` show the steps its chain says
 * (the language tree's `@show`), laid out as they are (and stay in scope after it).
 */
class StepsReader extends NodeReader {
  readonly kinds = [NODE_KIND.steps]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const { note } = line
    const opener = STEPS_SYNTAX.read(openerWords(openerOf(item)))!
    const block: LayoutBlock = {
      kind: BLOCK_KIND.layout, line: line.number, note, steps: opener.members, children: [], indent: line.indent,
      display: sheet.hiddenHere, error: opener.error,
    }
    sheet.add(block)
    sheet.open.push(block)
    // (A chain that's wrong changes nothing: its lines show the steps they would without it.)
    readBody(item, sheet, opener.chain ? { steps: [opener.chain] } : {})
  }
}

/**
 * `@scope(Title) {`: a block whose variables are its own, gone after its `}`.
 * Its title can be a section's (`@scope(# Kinematics) {`, `##` a
 * subsection's): numbered with the headings, and set as one. (A note goes
 * after the `{`, as on any block: `@scope(# Kinematics) {  // part 1`.) A line
 * ending in a `{` that opens no other block is read as one too, with how to
 * write it (`Kinematics {`, `# Kinematics {`, `{`).
 */
class GroupReader extends NodeReader {
  readonly kinds = [NODE_KIND.block]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const { note } = line
    const titled = titledIn(openerOf(item))
    if (titled?.name === TITLED_BLOCK.scope) {
      const heading = headingIn(openerOf(item))
      if (heading) openGroup(sheet, line, heading.text, note, { level: heading.level, number: headingNumber(sheet, heading.level) })
      else openGroup(sheet, line, titled.title, note)
    } else {
      // (Its title as written, `# Kinematics` of `# Kinematics {`, for the message; a name after @ isn't one.)
      const opener = openerOf(item)
      const written = trimmedText(opener.parts.filter((p) => !isTokenKind(p, TOKEN_KIND.blockOpen)))
      const title = written.startsWith(SIGIL) ? '' : written
      openGroup(sheet, line, (title && headingIn(opener)?.text) ?? title, note, undefined,
        `A block is opened with ${SIGIL}${TITLED_BLOCK.scope}: ${titledOpenerText(TITLED_BLOCK.scope, title || SCOPE_TITLE_EXAMPLE)}, or ${titledOpenerText(TITLED_BLOCK.scope)} for one without a title.`)
    }
    readBody(item, sheet)
  }
}

/** A title for a message's example of a `@scope` block, where the block written has none. */
const SCOPE_TITLE_EXAMPLE = '## Title'

/**
 * A `{ }` or layout block's lines, read in it (in what its opener declares,
 * added to the context it's in), then its `}` (left open, to the end of the
 * sheet, if it has none).
 */
function readBody(item: TreeItem, sheet: SheetReader, declared: Partial<LineContext> = {}): void {
  sheet.readItems(item.body, declaredIn(sheet.context, declared))
  if (item.closer) sheet.closeAt(item.closer)
}

/** Open a `@scope` block from its title as written and its opener's note, titled as a section or not. */
function openGroup(sheet: SheetReader, line: Line, written: string, note: Segments | undefined, section?: SectionTitle, error?: string): void {
  // (Values in its title are the ones from before the block.)
  const title = sheet.titleWithValues(written)
  const group: GroupBlock = {
    kind: BLOCK_KIND.group, line: line.number, title: title.title, note, children: [], locals: [],
    display: sheet.hiddenHere,
    error: error ?? title.error,
    section,
  }
  sheet.add(group)
  sheet.open.push(group)
  sheet.calc.pushScope()
}

/** Items' lines as written, each with its index: every line of each, its body's, its closer and its rows. */
const writtenLines = (items: readonly TreeItem[]): (string | number)[] => items.flatMap((i) => [
  i.line.index, i.line.raw, ...writtenLines(i.body), ...(i.closer ? [i.closer.index, i.closer.raw] : []), ...i.rows.flatMap((r) => [r.index, r.raw]),
])

/**
 * `f(x, y) = { … }`: a function's block (see SheetFunctions' defineBlock), a
 * `{ }` block with a name and parameters. Where it's written, it's a card
 * titled by its head, its calculations as written (its parameters have no
 * values yet), its return line as what the function is: `f(x, y) = z`. At each
 * call its lines are read as a block's are, into a card of the call's own,
 * which the calling line shows before it (CalcReader).
 */
class FunctionReader extends NodeReader {
  readonly kinds = [NODE_KIND.function]

  read(item: TreeItem, sheet: SheetReader): void {
    const { line } = item
    const { body: opener } = line.parts
    const { note } = line
    const head = opener.slice(0, -BLOCK_OPEN.length).trim()
    // Its return line ends it: what's after it is never read.
    const end = item.body.findIndex((b) => b.node.kind === NODE_KIND.functionReturn)
    const read = end < 0 ? item.body : item.body.slice(0, end + 1)
    // (Its lines show the steps of the @show blocks around where it's written, then around the call, then their own.)
    const defined = sheet.context.steps
    const body: FunctionBody = (title) => {
      const call: GroupBlock = {
        kind: BLOCK_KIND.group, line: line.number, endLine: item.closer?.number, title: mathsSegments(title), children: [], locals: [],
        display: sheet.hiddenHere, called: true,
      }
      const outer = sheet.functionCall
      const depth = sheet.open.length
      sheet.functionCall = call
      sheet.open.push(call)
      try {
        sheet.readItems(read, { ...sheet.context, steps: [...defined, ...sheet.context.steps] })
      } finally {
        // (A block in it left open closes with it.)
        sheet.open.length = depth
        sheet.functionCall = outer
      }
      return call
    }
    // (Its lines as written, and where, are what a call reads: work calling it is kept by them.)
    const written = JSON.stringify(writtenLines([item]))
    const { tex: signature, error } = sheet.calc.defineFunctionBlock(head, body, sheet.context.multiline, defined, written)
    const shown = new Written(sheet, head, signature, end < 0 ? undefined : item.body[end])
    sheet.add({
      kind: BLOCK_KIND.group, line: line.number, endLine: item.closer?.number, title: mathsSegments(signature), note, children: shown.blocks(item.body), locals: [],
      display: sheet.hiddenHere, defines: { head, tex: signature },
      error: error ?? (item.closer ? undefined : `${head} ${BLOCK_OPEN} on line ${line.number} is missing its closing ${BLOCK_CLOSE}.`),
    })
  }
}

/**
 * A function's block's lines as its definition shows them: each calculation
 * typeset as written, its return line as what the function is, a `@scope` block
 * in it as a card of these; anything else as typed (it's read at each call).
 */
class Written {
  private readonly sheet: SheetReader
  /** Its function's head, as typed, up to its `=` (`LS(x, y) =`): its lines are read as that function's would be. */
  private readonly head: string
  private readonly signature: string
  /** Its return line, which ends it (none if it gives nothing back). */
  private readonly returns: TreeItem | undefined
  private after = false

  constructor(sheet: SheetReader, head: string, signature: string, returns: TreeItem | undefined) {
    this.sheet = sheet
    this.head = head
    this.signature = signature
    this.returns = returns
  }

  blocks(items: readonly TreeItem[]): Block[] {
    return items.flatMap((item): Block[] => {
      const { kind } = item.node
      if (kind === NODE_KIND.comment || kind === NODE_KIND.blank) return []
      const { line } = item
      const { body } = line.parts
      const { note } = line
      if (kind === NODE_KIND.block) {
        const written = titledIn(openerOf(item))?.title ?? ''
        return [{
          kind: BLOCK_KIND.group, line: line.number, endLine: item.closer?.number, title: titleOrNone(titleSegments(headingIn(openerOf(item))?.text ?? written)), note,
          children: this.blocks(item.body), locals: [],
        }]
      }
      const shown = (tex: string, error?: string): CalcBlock => ({
        kind: BLOCK_KIND.calc, line: line.number, source: body, note, tex, error: error ?? (this.after ? AFTER_RETURN : undefined),
      })
      if (kind === NODE_KIND.functionReturn) {
        const returned = returnedBy(item.node)
        if (item !== this.returns) return [shown('', NESTED_RETURN)]
        const block = returned ? shown(`${this.signature} = ${this.sheet.calc.writtenTex(returned, this.head)}`) : shown('', RETURN_WITHOUT_VALUE)
        this.after = true
        return [block]
      }
      const tex = kind === NODE_KIND.calc ? this.sheet.calc.writtenTex(body, this.head) : ''
      return [shown(tex)]
    })
  }
}

/** What a return line gives back, as typed: `z` of `return z` ('' if it says nothing). */
const returnedBy = (node: SyntaxNode) => returnedOf(node.parts) ?? ''

/** What's said of a return line that isn't its function's block's own line (in a block inside it). */
const NESTED_RETURN = `${KEYWORD.return} goes on a line of the function's block itself, not in a block inside it.`

/** What's said of a line in a function's block after its return line. */
const AFTER_RETURN = `A function's block ends with its ${KEYWORD.return} line: this line is never read. Move it above, or take it out.`


// ---------------------------------------------------------------------------
// Everything else: a calculation
// ---------------------------------------------------------------------------

/** What's said of a `#` after what a line says. */
const STRAY_HEADING_MARK = `${HEADING_MARK} only starts a heading, at the start of a line: write a note after ${COMMENT_START}, `
  + `m = 2.00 kg  ${COMMENT_START} mass.`

/**
 * `m = 2.0 kg  // note`: a calculation, shown as the blocks around it say; and
 * a function's block's return line, `return z`, read in a call (FunctionReader).
 * What a call on it to a function's block shows comes before it; a call that
 * gives nothing back, on a line of its own, is only that.
 */
class CalcReader extends NodeReader {
  readonly kinds = [NODE_KIND.calc, NODE_KIND.functionReturn]

  read({ node, line, last }: TreeItem, sheet: SheetReader): void {
    const { body } = line.parts
    const { note } = line
    // A `#` after what a line says isn't read (mathjs would take the rest of the line as its own comment).
    if (statementOf(node).tokens.some(({ token }) => token.t === TOKEN_KIND.unknown && token.text === HEADING_MARK)) {
      const into = sheet.open.at(-1)?.children ?? sheet.root
      into.push({ kind: BLOCK_KIND.calc, line: line.number, source: body, tex: '', note, error: STRAY_HEADING_MARK })
      return
    }
    const settings = [sheet.context.steps, sheet.context.multiline, { block: sheet.context.notation }] as const
    const open = sheet.open.at(-1)
    const { calls, ...result } = node.kind !== NODE_KIND.functionReturn ? sheet.calc.evaluate(body, ...settings, sheet.context.display)
      // (A return line counts on its function's block's own lines in a call, not in a block inside it, nor elsewhere.)
      : open && open === sheet.functionCall ? sheet.calc.returnLine(returnedBy(node), ...settings)
        : { tex: '', error: RETURN_OUTSIDE }
    const into = open?.children ?? sheet.root
    // (Each call's block is titled by the call, and goes to the line it's on.)
    for (const call of calls ?? []) into.push({ ...(call as GroupBlock), line: line.number })
    if (calls?.length && !result.tex && !result.error) return
    // (A line that's only a call to a function's block is shown by that block: still worked out, its result kept.)
    const hidden = sheet.context.display === DISPLAY.hidden || result.shownByCall === true
    const warning = sheet.duplicateDeclarations.get(line.number) ?? result.warning
    // A line a module shows as a block of its own kind (a table), with the line's note and messages.
    if (result.block) {
      const { type, data } = result.block
      into.push({
        kind: BLOCK_KIND.custom, line: line.number, endLine: last + 1, type, data, source: body, note, hidden, error: result.error, warning, info: result.info,
      })
      return
    }
    into.push({
      kind: BLOCK_KIND.calc, line: line.number, source: body, hidden, ...result,
      note,
      info: result.info ?? (result.error ? undefined : sheet.declarationInfo(line.number)),
      warning,
    })
  }
}

/**
 * The core's readers, fresh for a sheet (the sheet-wide ones keep what they
 * read), one for each kind of node. Their `prepare`s run in this order, after
 * the modules' (species' names): declarations, then the constants that may use both.
 */
export const lineReaders = (): NodeReader[] => [
  new DeclarationsReader(),
  new ConstantsReader(),
  new HeadingReader(),
  new TextReader(),
  new LatexReader(),
  new ImportReader(),
  new CloseReader(),
  new ProseLayoutReader(),
  new LayoutReader(),
  new StepsReader(),
  new GroupReader(),
  new FunctionReader(),
  new CalcReader(),
]
