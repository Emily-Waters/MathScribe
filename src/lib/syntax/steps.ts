// ---------------------------------------------------------------------------
// Steps of a line's working, and `@show` blocks, which choose them
// ---------------------------------------------------------------------------
import { MEMBER_DOT, NAME, NAME_CHAR, NAMESPACE, SIGIL } from './lexical.ts'
import { lit, named, regex, src, words, type WordOf } from './patterns.ts'
import { BLOCK_CLOSE, BLOCK_OPEN, type OpenerWords } from './blocks.ts'

/**
 * How a block shows the lines in it (its `display`, from its words, `@hidden`):
 * hidden, or as they are. (Which steps of each: `@show`, below.)
 */
export const DISPLAY = words({ hidden: 'hidden' })
export type Display = WordOf<typeof DISPLAY>

/**
 * The kinds of step a line's working is made of, in the order they're shown;
 * `@show` chooses which a line shows by these words. For `F = m * a`, with
 * `m = 2.0 kg`, `a = 3.0 m/s^2`:
 *
 *   name  the name being assigned            F
 *   sym   the expression in names; a call's   m a
 *         function's formula; `delta F`'s and
 *         `t.avg`'s formula
 *   sub   values put in                       2.0 kg × 3.0 m/s²
 *   sim   intermediate working: sums written
 *         out, partial derivatives
 *   raw   the value before rounding, only     (1/3: 0.33333…)
 *         when it differs from the rounded one
 *   val   the result, rounded                 6.0 N
 */
export const STEP_KIND = words({ name: 'name', sym: 'sym', sub: 'sub', sim: 'sim', raw: 'raw', val: 'val' })
export type StepKind = WordOf<typeof STEP_KIND>

/**
 * `unc`: every step's values carry their ± inline, `F = (6.0 ± 0.3) N`; left
 * out, none do, `F = 6.0 N`. Not a step of its own but chosen as one, by the
 * same words (a `delta F` line ignores it: its value is the uncertainty).
 */
export const UNCERTAINTY_SHOWN = 'unc'

/** A word of what a line shows: a kind of step, or `unc`. */
export type StepWord = StepKind | typeof UNCERTAINTY_SHOWN

/** Every word of what a line shows, in order: the steps, then `unc`. */
export const STEP_WORDS: readonly StepWord[] = [...STEP_KIND.words, UNCERTAINTY_SHOWN]

/** Whether a word is one of what a line shows. */
export const isStepWord = (word: string): word is StepWord => (STEP_WORDS as readonly string[]).includes(word)

/**
 * Where a `@show` chain starts, written first: `full`, every step; `only`,
 * none but the words after it; `sheet`, the sheet's `steps` setting. Without
 * one, a chain starts from the steps of the context it's written in.
 */
export const STEPS_START = words({ full: 'full', only: 'only', sheet: 'sheet' })
export type StepsStart = WordOf<typeof STEPS_START>

/** `.not`: the words after it are left out. */
export const STEPS_NOT = 'not'

/** Whether a word is one of a steps chain's: a step, `unc`, a start, or `not`. */
export const isStepsChainWord = (word: string): boolean => isStepWord(word) || STEPS_START.has(word) || word === STEPS_NOT

/** A `@show` chain, read: where it starts (none: its context), and the words it adds and leaves out. */
export interface StepsChain {
  start?: StepsStart
  add: readonly StepWord[]
  remove: readonly StepWord[]
}

/** A `@show` block's opener, read: its words as written, and its chain, or what's wrong with it. */
export interface StepsOpener {
  members: string[]
  chain?: StepsChain
  error?: string
}

/** A word written as it is in a chain, for messages: `.sub`. */
const asWord = (word: string) => `${MEMBER_DOT}${word}`

/**
 * How `@show` blocks' openers are written and read: `@show.full.not.sub {`.
 * Read left to right: a start word first if there is one, step words that add
 * their step, then `.not` and the step words it leaves out. (Its words: the
 * language tree's `@show`, builtins.ts.)
 */
export class StepsSyntax {
  /** A chain's words, each after its dot (its group: members). */
  private static readonly MEMBERS = named('members', src`(?:${lit(MEMBER_DOT)}${NAME})*`)

  /** A body in a block of its own on one line, `@show.only.name { x }` (its groups: members, inner). */
  private static readonly INLINE = regex(src`^${SIGIL}${NAMESPACE.show}${StepsSyntax.MEMBERS}(?!${NAME_CHAR})\s*${lit(BLOCK_OPEN)}${named('inner', '.*')}${lit(BLOCK_CLOSE)}$`)

  /** The block's name as written, from its words: `@show.not.sub`. */
  name(...members: readonly string[]): string {
    return [`${SIGIL}${NAMESPACE.show}`, ...members].join(MEMBER_DOT)
  }

  /** The opener as written: `@show.not.sub {`. */
  openerText(members: readonly string[]): string {
    return `${this.name(...members)} ${BLOCK_OPEN}`
  }

  /**
   * An opener, `@show.only.name.val {`, read from its words as the tree reads
   * them (openerWords); null if it isn't one. Any name is read as a word, so
   * one that isn't gets a message.
   */
  read(opener: OpenerWords | undefined): StepsOpener | null {
    const [first, ...rest] = opener?.words ?? []
    if (first?.name !== NAMESPACE.show || opener!.title !== undefined || opener!.words.some((w) => w.argument !== undefined)) return null
    return this.chainOf(rest.map((w) => w.name))
  }

  /**
   * A one-line function's body in a `@show` block of its own,
   * `@show.only.name { x }`: its chain, and the expression inside; null if
   * it isn't one. (The steps its working shows, which no call changes.)
   */
  readInline(expression: string): (StepsOpener & { inner: string }) | null {
    const groups = StepsSyntax.INLINE.exec(expression.trim())?.groups
    return groups ? { ...this.opener(groups.members), inner: groups.inner.trim() } : null
  }

  /** A chain's words as written after `@show`, `.not.sub`, read. */
  private opener(written: string): StepsOpener {
    return this.chainOf(written.split(MEMBER_DOT).slice(1))
  }

  /** A chain's words, read. */
  private chainOf(members: string[]): StepsOpener {
    const error = this.problem(members)
    return error ? { members, error } : { members, chain: this.chain(members) }
  }

  /**
   * The step words of a layout's chain, `only`, `name`, `val` of
   * `@align.only.name.val {`, read as a chain of their own, in the order
   * written; `written` is the whole opener's name, for messages.
   */
  wordsOf(members: readonly string[], written: string): { chain?: StepsChain; error?: string } {
    const error = this.problem(members, written)
    return error ? { error } : { chain: this.chain(members) }
  }

  /** What's wrong with a chain's words, if anything (`name`: the chain as written, for messages). */
  private problem(members: readonly string[], name = this.name(...members)): string | undefined {
    const words = [...STEP_WORDS, ...STEPS_START.words, STEPS_NOT].map(asWord).join(', ')
    if (!members.length) return `${name} says nothing: give it the steps to show, as ${this.name(STEP_KIND.name, STEP_KIND.val)}, or ${this.name(STEPS_START.full, STEPS_NOT, STEP_KIND.sub)}. Its words are ${words}.`
    const unknown = members.find((m) => !isStepsChainWord(m))
    if (unknown) return `${name}: ${asWord(unknown)} isn't a step. ${this.name()}'s words are ${words}; how lines are laid out is a layout's, as ${SIGIL}${DISPLAY.hidden} is, and a layout's chain takes these words too.`
    const nots = members.filter((m) => m === STEPS_NOT).length
    if (nots > 1) return `${name} has ${asWord(STEPS_NOT)} twice: the words after the first are all left out.`
    const notAt = members.indexOf(STEPS_NOT)
    const after = notAt < 0 ? [] : members.slice(notAt + 1)
    if (after.some((m) => m === STEPS_START.full)) return `${name} leaves out every step: to show nothing of these lines, use ${SIGIL}${DISPLAY.hidden}.`
    const starts = members.filter(STEPS_START.has)
    if (starts.length > 1 || (starts.length && !STEPS_START.has(members[0]))) {
      return `${name}: ${STEPS_START.words.map(asWord).join(', ')} each say where the steps start, so a chain has one, first.`
    }
    const start = starts[0] as StepsStart | undefined
    if (start === STEPS_START.only && notAt >= 0) return `${name}: ${asWord(STEPS_START.only)} shows only the steps after it, so there's nothing for ${asWord(STEPS_NOT)} to leave out.`
    const added = (notAt < 0 ? members : members.slice(0, notAt)).filter(isStepWord)
    if (start === STEPS_START.only && !added.length) return `${name} shows nothing: put the steps to show after ${asWord(STEPS_START.only)}, as ${this.name(STEPS_START.only, STEP_KIND.name, STEP_KIND.val)}.`
    if (notAt >= 0 && !after.length) return `${name} ends with ${asWord(STEPS_NOT)}: put the steps to leave out after it, as ${this.name(STEPS_NOT, STEP_KIND.sub)}.`
    const both = added.find((w) => after.includes(w))
    if (both) return `${name} both shows and leaves out ${asWord(both)}.`
    if (start === STEPS_START.full && STEP_KIND.words.every((k) => after.includes(k))) {
      return `${name} leaves out every step: to show nothing of these lines, use ${SIGIL}${DISPLAY.hidden}.`
    }
    return undefined
  }

  /** A chain's words, checked (problem), read. */
  private chain(members: readonly string[]): StepsChain {
    const notAt = members.indexOf(STEPS_NOT)
    const shown = notAt < 0 ? members : members.slice(0, notAt)
    return {
      start: STEPS_START.has(members[0]) ? members[0] : undefined,
      add: shown.filter(isStepWord),
      remove: notAt < 0 ? [] : members.slice(notAt + 1).filter(isStepWord),
    }
  }
}

/** `@show` blocks' openers, read and written. */
export const STEPS_SYNTAX = new StepsSyntax()
