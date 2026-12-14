import { type CalcOptions, type EngineModule, keptCheck, shownOutside, unexpectedError } from '../engine/index.ts'
import { BLOCK_KIND } from './blocks.ts'
import { SheetReader, sheetTree, type Sheet, type SheetTree } from '../reading/sheetReader.ts'

export type { Sheet }

/**
 * Line-based document model. Each non-empty line becomes one block:
 *   # / ## / ###     → numbered \section, numbered \subsection, \textbf heading (### or more)
 *   > Some prose       → paragraph (inline $latex$ allowed)
 *   @latex { \frac{a}{b} } → displayed LaTeX, not evaluated (or over several lines, up to a `}` alone)
 *   @scope(## Title) { → opens a scoped block (title optional, a heading with #s); `}` closes it
 *   @text(Title) {     → prose: lines run into paragraphs, nothing is worked out
 *   m = 2.0 kg  // note → calculation; the text after // is shown as its description
 *   // a comment       → never shown or worked out
 *   @constants {       → constants, usable anywhere as @name; `}` closes it
 *   f(a, b) = a * b    → a function, worked out where it's called
 *
 * Layout blocks (`@list`, `@center`, …) hold the lines up to their `}`:
 *   @list(1) {   → numbered list (list: bullets, center: centered)
 *       a = …               each line is an item; indent further for a sub-list
 *   }
 *   @titlepage {  → a title page: the first line the title, the lines after it centered under it
 * They also set how the lines inside are shown, the blocks inside them too
 * (which steps of each, `@show` blocks do):
 *   .hidden  worked out, but not shown
 *   .multiline  each = on its own row, lined up
 *   .sci, .dec  results in scientific notation, or plain digits
 * They only arrange lines: variables assigned inside stay available afterwards.
 *
 * Blocks scope variables like a programming language: inside a block you can
 * read everything defined above it, but anything assigned inside is local and
 * disappears at the closing `}`, leaving outer variables of the same name untouched.
 *
 * (What each kind of block holds is in blocks.ts; how a sheet is read, in
 * reading/; what the editor is told about it, in sheetIndex.ts.)
 */

/** A sheet evaluated, and how long that took (ms), to decide when to evaluate it next. */
export function evaluateSheetTimed(source: string, options: CalcOptions, session?: SheetSession): { sheet: Sheet; ms: number } {
  const started = performance.now()
  const sheet = session ? session.evaluate(source, options) : evaluateSheetSafely(source, options)
  return { sheet, ms: performance.now() - started }
}

/**
 * A sheet evaluated, whatever happens: if reading it fails in a way nothing
 * expected, the sheet is one error saying so, rather than the app going blank.
 */
export function evaluateSheetSafely(source: string, options: CalcOptions): Sheet {
  try {
    return evaluateSheet(source, options)
  } catch (e) {
    return failed(e)
  }
}

/** A sheet that failed in a way nothing expected: one error saying so. */
const failed = (e: unknown): Sheet =>
  ({ blocks: [{ kind: BLOCK_KIND.calc, line: 1, source: '', tex: '', error: unexpectedError(e, shownOutside()) }], variables: [] })

/** Read and evaluate a whole sheet, line by line, into blocks (see reading/). */
export function evaluateSheet(source: string, options: CalcOptions, modules?: EngineModule[]): Sheet {
  return new SheetReader(source, options, modules).read()
}

/**
 * A sheet evaluated again and again as it's edited (the app's), each time from
 * where the edit is rather than from the top, where it can be: nothing a line
 * reads is below it, so all above an edit is as it was. After each evaluation,
 * while nothing else is waiting (`prepare`), the sheet is read again down to the
 * line at the top the edit was in (or the block it's in), and paused there; the
 * next evaluation, if all above that is as it was and so is what's read ahead
 * of the lines (`@constants { }`: SheetReader.continuesWith), continues that
 * reading with the new text instead of starting again. So every part of what's
 * worked out (the core's, each module's, the reader's) is kept as it was, with
 * nothing copied. With `keptCheck` on, each continued reading is checked
 * against the sheet read from the top. (PERFORMANCE.md, step 4.)
 */
export class SheetSession {
  /** The last sheet evaluated, and how. */
  private last: { tree: SheetTree; options: CalcOptions } | undefined
  /** The item at the top the last edit was in: where a reading is paused, before it. */
  private edited = 0
  /** A reading of the last sheet, paused before `edited` (or on its way there). */
  private paused: SheetReader | undefined

  /** The sheet evaluated: continued from a paused reading of the last, where that's the same above it. */
  evaluate(source: string, options: CalcOptions): Sheet {
    const tree = sheetTree(source)
    const was = this.last
    const paused = this.paused
    this.paused = undefined
    this.last = { tree, options }
    if (was) this.edited = itemEdited(was.tree, tree) ?? this.edited
    try {
      if (!paused || paused.options !== options || !paused.continuesWith(tree)) return new SheetReader(tree, options).read()
      paused.continueWith(tree)
      const sheet = paused.end()
      if (keptCheck.on) checkContinued(sheet, new SheetReader(tree, options).read())
      return sheet
    } catch (e) {
      return failed(e)
    }
  }

  /**
   * The last sheet read again, to before the item its edit was in, and paused
   * there for the next evaluation; until `stop` says to (asked after each item),
   * to go on later. Whether it's done (or there's nothing to do).
   */
  prepare(stop?: () => boolean): boolean {
    if (!this.last || !this.edited) return true
    try {
      this.paused ??= new SheetReader(this.last.tree, this.last.options)
      return this.paused.readUpTo(this.edited, stop)
    } catch {
      this.paused = undefined
      return true
    }
  }
}

/** The item at the top of `is` that the first line differing from `was` is in; undefined if none differs. */
function itemEdited(was: SheetTree, is: SheetTree): number | undefined {
  const lines = Math.max(was.lines.length, is.lines.length)
  let first = 0
  while (first < lines && was.lines[first] === is.lines[first]) first++
  if (first === lines) return undefined
  let item = 0
  while (item + 1 < is.items.length && is.items[item + 1].line.index <= first) item++
  return item
}

/** A continued reading checked against the sheet read from the top: the same blocks, or an error saying where they differ. */
function checkContinued(continued: Sheet, whole: Sheet): void {
  const a = JSON.stringify(continued.blocks)
  const b = JSON.stringify(whole.blocks)
  if (a === b) return
  let at = 0
  while (a[at] === b[at]) at++
  throw new Error(`A continued reading differs from the sheet read from the top, at: ${a.slice(at, at + 200)} / ${b.slice(at, at + 200)}`)
}
