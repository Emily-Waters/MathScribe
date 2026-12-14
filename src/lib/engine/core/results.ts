/** What evaluating a line gives back, and how its equation is laid out. */
import { TEX_IMPLIES, TEX_RELATION } from '../../latex/syntax.ts'
import { SIGIL, STEP_KIND, STEP_WORDS, STEPS_START, regex, src, words, type Notation, type Precision, type StepKind, type StepsChain, type StepWord, UNCERTAINTY_SHOWN, type WordOf } from '../../syntax.ts'
import { seriesMemberName } from '../../sheet/names.ts'
import { FunctionMember, builtinAt } from '../../builtins.ts'
import type { VariableSummary } from '../../sheet/values.ts'
import { MATHS_ERROR, mathsError, symbol, type Expr } from '../../maths/library/index.ts'
import { shownOutside, unitMismatchNotes, type LookSetting, type Shown } from './module.ts'
import { unitTextWords } from './unitWords.ts'

/**
 * The precision setting that tracks significant figures from the measured
 * values and rounds each result accordingly (rather than a fixed number of them).
 */
export const AUTO_PRECISION = 'auto'

/**
 * How many sig figs an uncertainty is quoted to with a fixed precision (with
 * AUTO_PRECISION, the convention decides: see uncertaintySigFigs).
 */
export const FIXED_UNCERTAINTY_SIG_FIGS = 2

/** Settings for evaluating a sheet (the Output options). */
export interface CalcOptions {
  /** AUTO_PRECISION, or a number: show every result to that many sig figs. */
  precision: number | typeof AUTO_PRECISION
  /**
   * The steps each line shows where no `@show` block says otherwise, and what
   * `@show.sheet` starts from (SHOWN_STEPS.sheet if not given).
   */
  steps?: readonly StepWord[]
  /**
   * Use ≈ before every rounded result. Off: ≈ only when every input is exact
   * (1/3 ≈ 0.333), since a measured result's sig figs already say it's rounded.
   */
  approxRounded?: boolean
  /**
   * Show a dot between every pair of factors (m·a). Off: products are written
   * as in a textbook, ma, ½mv², mg cos θ, with × only where it's needed to keep
   * numbers and units apart (2.0 kg × 9.81 m/s²).
   */
  productDots?: boolean
  /** How `delta F`'s working is written (UNCERTAINTY_WORKING): by partial derivatives (the default), or relatively. */
  uncertaintyWorking?: UncertaintyWorking
}

/**
 * How `delta F`'s working is written. The result is the same either way (each
 * is first-order propagation in quadrature); only the working differs:
 *
 *   derivatives   δY = √((∂Y/∂A · δA)² + (∂Y/∂B · δB)² + …), for any formula
 *   relative      δY = Y √((δA/A)² + (n δB/B)² + …) for products, quotients and
 *                 powers, and δY = √(δA² + δB²) for sums and differences, as
 *                 it's often taught; any other formula as by derivatives
 */
export const UNCERTAINTY_WORKING = words({ derivatives: 'derivatives', relative: 'relative' })
export type UncertaintyWorking = WordOf<typeof UNCERTAINTY_WORKING>

/** One step of a line's working between its expression and its result, tagged with its kind (STEP_KIND). */
export interface Step {
  kind: StepKind
  tex: string
}

/** A step of `kind`, written `tex`. */
export const stepOf = (kind: StepKind, tex: string): Step => ({ kind, tex })

/** The pieces of an equation, put together by layoutEquation. */
export interface EquationParts {
  lhs?: string
  expr: string
  steps: Step[]
  result?: string
  /** The expression is a single name (`t.avg`, `delta F`), so it reads as a left-hand side. */
  bareSymbol?: boolean
  /** The result is rounded and follows ≈, not =. */
  approx?: boolean
  /** An equation the line follows from, shown before its name with ⇒ (ParsedLine.given). */
  given?: string
}

/**
 * What a line shows (`@show`): the kinds of step (STEP_KIND), and `unc` if
 * its values carry their ± (UNCERTAINTY_SHOWN).
 */
export type ShownSteps = ReadonlySet<StepWord>

/**
 * Every step, as a line in error shows; only the name and value, as a table's
 * cells and a series' values are worked out; and the sheet's default (the
 * `steps` setting's), every step but the value before rounding.
 */
export const SHOWN_STEPS = {
  every: new Set<StepWord>(STEP_WORDS) as ShownSteps,
  value: new Set<StepWord>([STEP_KIND.name, STEP_KIND.val, UNCERTAINTY_SHOWN]) as ShownSteps,
  sheet: new Set<StepWord>(STEP_WORDS.filter((w) => w !== STEP_KIND.raw)) as ShownSteps,
}

/**
 * The steps a chain shows, written where `context`'s are shown: from where it
 * starts (`full`, every step; `only`, none; `sheet`, the sheet's; or the
 * context's), with its words added, then those after `.not` left out.
 */
export function stepsAfter(context: ShownSteps, chain: StepsChain, sheet: ShownSteps): ShownSteps {
  const start = chain.start === STEPS_START.full ? SHOWN_STEPS.every
    : chain.start === STEPS_START.only ? new Set<StepWord>()
      : chain.start === STEPS_START.sheet ? sheet : context
  const shown = new Set([...start, ...chain.add])
  for (const word of chain.remove) shown.delete(word)
  return shown
}

/**
 * The steps a line shows, from the chains of the `@show` blocks around it,
 * outermost first, applied to the sheet's (so the nearest `full`, `only` or
 * `sheet` sets them, and the chains inside it change them).
 */
export const stepsOf = (chains: readonly StepsChain[], sheet: ShownSteps): ShownSteps =>
  chains.reduce((shown, chain) => stepsAfter(shown, chain, sheet), sheet)

/** Whether a line shows any of its working (in names, values put in, or between), so it's worth working out. */
export const showsWorking = (shown: ShownSteps) =>
  shown.has(STEP_KIND.sym) || shown.has(STEP_KIND.sub) || shown.has(STEP_KIND.sim)

/** Join the parts of a calculation with `=`, keeping the steps `shown`. */
export function layoutEquation(shown: ShownSteps, p: EquationParts, multiline = false): string {
  // (A bare name with nothing assigned, `delta F`, `t.avg`: its expression is the line's name.)
  const expressionIsName = p.bareSymbol === true && p.lhs === undefined
  const parts = [
    shown.has(STEP_KIND.name) ? p.lhs : undefined,
    // (With no result, a value typed as it is, the expression is the value: shown as its value is.)
    shown.has(STEP_KIND.sym) || (p.result === undefined && shown.has(STEP_KIND.val)) || (expressionIsName && shown.has(STEP_KIND.name)) ? p.expr : undefined,
    ...p.steps.filter((s) => shown.has(s.kind)).map((s) => s.tex),
    shown.has(STEP_KIND.val) ? p.result : undefined,
  ]
  const shownParts = parts.filter((s): s is string => !!s)
  // Steps that differ only in spacing (`- 2.0` vs `-2.0`) look the same, so show one.
  const key = (s: string) => s.replace(ALL_SPACE, '')
  const steps = shownParts.filter((s, i) => i === 0 || key(s) !== key(shownParts[i - 1]))
  // An equation it follows from goes before its name (with it, shown or not), in braces so its = isn't one of
  // the line's, where it's lined up or broken: {F = m a} ⇒ a = F/m.
  if (p.given && p.lhs && shown.has(STEP_KIND.name)) steps[0] = `{${p.given}} ${TEX_IMPLIES} ${steps[0]}`
  // The relation before each step after the first: =, or ≈ before a rounded result.
  const rels = steps.slice(1).map((s, i) =>
    p.approx && i === steps.length - 2 && s === p.result ? TEX_RELATION.approx : TEX_RELATION.equals)
  // .multiline: each `=` on its own row, lined up (a single = stays on one line).
  if (multiline && steps.length > 2) {
    const rows = steps.slice(1).map((s, i) => `&${rels[i]} ${s}`)
    return `\\begin{aligned}${steps[0]} ${rows.join(' \\\\ ')}\\end{aligned}`
  }
  return steps.reduce((out, s, i) => (i === 0 ? s : `${out} ${rels[i - 1]} ${s}`), '')
}

/** One equation of working from inside a function call. */
export interface TraceLine {
  tex: string
  note?: string
}

/** A line, evaluated: its LaTeX, and anything to say about it. */
export interface CalcResult {
  tex: string
  /**
   * Working from inside the sheet's functions called on this line, shown before
   * the line itself.
   */
  trace?: TraceLine[]
  /**
   * What each call on this line to a function's block shows, `f(1, 2)` with its
   * lines worked out: blocks made by the reader that defined the function
   * (FunctionBody), in the order called, for it to place before the line.
   */
  calls?: unknown[]
  /**
   * The line is only a call to a function's block, `f(1, 2)`: its block (in
   * `calls`) shows all of it, its last line the call's result, so the line
   * isn't shown again (it's still worked out, and its result kept).
   */
  shownByCall?: boolean
  error?: string
  warning?: string
  /** Something worth knowing that isn't a problem, e.g. other solutions of an equation. */
  info?: string
  /**
   * A drawing a module makes of the line, shown above its equation: a `@plot(…)`
   * line's plot (its `tex` is then the fits' equations, if any). Its kind is the
   * module's (a FigureKind).
   */
  figure?: ResultBlock
  /**
   * A line a module shows as a block of its own kind rather than as an
   * equation (`@table(…)`'s table): the line's note, messages and hiding go
   * with it. Its `tex` is then unused.
   */
  block?: ResultBlock
  /** What the line assigned, each as it stands after it: its value at this line, for the editor's hover. */
  assigned?: VariableSummary[]
  /** Its result alone, `19.6\,\mathrm{N}` (≈ if `approx`), for the editor's inline results; none for a value typed as it is. */
  result?: LineValue
  /**
   * What a select or a named plot made, for suggestions: each variable's inside
   * name (a__x_1); a series by its first and last members, the first standing
   * for `members` of them, as an import's columns are.
   */
  defines?: Definition[]
}

/** A line's result alone, and whether it's rounded (shown after ≈ rather than =). */
export interface LineValue {
  readonly tex: string
  readonly approx: boolean
}

/** A block of a module's own kind a line is shown as (CalcResult.block): its kind (a BlockKind) and what it shows. */
export interface ResultBlock {
  readonly type: string
  readonly data: unknown
}

/** A variable a line made, for suggestions (see CalcResult.defines). */
export interface Definition {
  name: string
  members?: number
}

/**
 * A call to a function there's none of, explained when it's one of MathScribe's
 * written without its @: `table(t, x)` → write @table(t, x).
 */
export function builtinCallHint(message: string): string {
  const error = mathsError(message)
  if (error.kind !== MATHS_ERROR.undefinedFunction || !(builtinAt([error.name]) instanceof FunctionMember)) return message
  return `There's no function ${error.name}: MathScribe's is written with an @, as ${SIGIL}${error.name}(…).`
}

/** A problem with a line, explained as it should be shown (not an unexpected error's message). */
export class ExplainedError extends Error {}

/**
 * An error whose message names units (a species by the sheet's name for it),
 * thrown where its line isn't known (the maths library's `to`): worded where
 * the line is shown when it's caught (messageOf), and as outside any sheet
 * if it's read as any error is.
 */
export class WordedError extends Error {
  readonly worded: (shown: Shown) => string

  constructor(worded: (shown: Shown) => string) {
    super(worded(shownOutside()))
    this.worded = worded
  }
}

/** An error's message, where its line is shown (a WordedError's, worded there). */
export const messageOf = (e: unknown, shown: Shown): string =>
  e instanceof WordedError ? e.worded(shown) : e instanceof Error ? e.message : String(e)

/** An error nothing expected, as a message for its line (where it's shown). */
export const unexpectedError = (e: unknown, shown: Shown): string =>
  `This couldn't be worked out: ${messageOf(e, shown)}`

/** A series' first and last members as Definitions (just the one, if that's all it has). */
export const seriesDefinitions = (base: string, count: number): Definition[] => (count > 1
  ? [{ name: seriesMemberName(base, 1), members: count - 1 }, { name: seriesMemberName(base, count), members: 1 }]
  : count === 1 ? [{ name: seriesMemberName(base, 1) }] : [])

/** What an imported column made: its variables (name_first … name_last) and the range of its values. */
export interface DataColumn {
  name: string
  unit?: string
  /** How many values (empty cells are skipped). */
  count: number
  /** The rows of its first and last values, so its variables run name_first … name_last. */
  first?: number
  last?: number
  /** The smallest and largest values, as LaTeX. */
  min?: string
  max?: string
  /** The column its uncertainties came from: `dx`, or `dx (%)`. */
  uncertainty?: string
}

/**
 * `.sci` / `.dec` for a line: the nearest layout block's. A name's `:sci` or
 * `:dec` beats a variable's own notation (`x` after `x:sci = …`), which beats
 * the block's.
 */
export interface LineNotation {
  block?: Notation
}

/** Internal result of evaluating a line, with the pieces of its equation. */
export interface LineResult extends CalcResult {
  parts?: EquationParts
  /** Sig figs of the result. */
  sf?: number
  /** The notation the result is shown in. */
  notation?: Notation
}

/** A parsed line ready for evaluateParsed, with what the text stage worked out. */
export interface ParsedLine {
  uncNode?: Expr
  percent: boolean
  warnings: string[]
  /** What the line shows (`@show`). */
  shown: ShownSteps
  explicit: boolean
  /** Left-hand side to show when the line isn't an assignment (`@solve(…, d)` shows `d = …`). */
  lhs?: string
  /** Lines to show before this one. */
  prelude?: TraceLine[]
  /**
   * An equation the line follows from, as LaTeX, shown before its name with ⇒:
   * `F = m a ⇒ a = F/m = …` (@solve's). It goes with the name, shown or not.
   */
  given?: string
  info?: string
  /** Sig figs declared on the left-hand side: `m:3 = …`. */
  declaredSf?: Precision
  /** `… to percent`: show the (unitless) result ×100 with a % sign. */
  asPercent?: boolean
  /** `phi:deg = …`: show (and keep) the result in this unit. */
  displayUnit?: string
  /** `x:sci = …`, `x:dec = …`: the notation the result (and the variable) is shown in. */
  notation?: Notation
  /** The look a line's settings give a tuple it assigns (`F:ijk = …`: see TupleLook). */
  look?: LookSetting
  /** `n_Na:"Moles of {Na^+}" = …`: its display name, as LaTeX. */
  label?: string
}

/** Every run of spaces in some text (to compare steps that differ only in spacing). */
const ALL_SPACE = regex(src`\s+`, 'g')

/** Marks a SymbolExpr whose name is pre-rendered TeX (used for substituted values). */
export const RAW = '\u0001'
/** A node standing for pre-rendered TeX. */
export const rawNode = (tex: string) => symbol(RAW + tex)

/** Relative step for numerical derivatives, as a fraction of each uncertainty. */
export const STEP = 1e-4

/**
 * The library's unit errors, said plainly: a value converted with `to` to a
 * unit of another kind ("This is in (kg m^2) / (s^4 A), which can't be
 * converted to J."), values in different units added or compared, or a value
 * with a unit given to a function of a plain number (`log(5.0 m)`).
 */
export function readableUnitError(problem: unknown, shown: Shown): string {
  const error = mathsError(problem)
  if (error.kind === MATHS_ERROR.cannotConvert) {
    return `This is in ${error.from ? unitTextWords(error.from, shown) : 'no unit'}, which can't be converted to ${unitTextWords(error.to, shown)}. Check the units of the values it uses.`
  }
  if (error.kind === MATHS_ERROR.unitsDiffer) {
    return ['The units don\'t match: values in different units (or one with a unit and one without) can\'t be added, subtracted or compared.', ...unitMismatchNotes()].join(' ')
  }
  if (error.kind === MATHS_ERROR.needsNumber) {
    return 'This function takes a plain number, and it’s given a value with a unit: divide the value by its unit first, as in log(c / 1.000 M) or exp(t / 1 s).'
  }
  return messageOf(problem, shown)
}
