/** What's kept about the sheet's functions and constants. */
import { type Contributions } from '../../sheet/values.ts'
import { KEYWORD, type Notation, type StepsChain } from '../../syntax.ts'
import type { TupleLook } from './module.ts'
import type { ParameterDelta } from './propagation.ts'
import type { TargetSetting } from '../../tree/shapes.ts'
import type { Part } from '../../tree/nodes.ts'
import { type Variables } from './scope.ts'

/** What's kept about a function the sheet defines, `f(x) = …`, to show its working. */
export interface UserFunction {
  params: string[]
  /** Each parameter's cast unit (`m to kg` → 'kg'), if it has one. */
  casts: (string | undefined)[]
  /** What it works out, as typed: `a * b + 1` (none for a function's block: its `body` says). */
  expression: string
  /**
   * Its definition as LaTeX, `f(x) = x^2 + x` (a function's block's: its signature), which a line of just its
   * name shows with the step in names; without it, its head alone (`head`): f(x), or its display name.
   */
  definition: string
  head: string
  /**
   * It works row by row (FunctionBodyRewrite.byRow): a line that's a call to it,
   * given series, makes a series. Its formula's parts, as the lexer reads them.
   */
  byRow?: readonly Part[]
  /** A function's block's lines, read at each call (none for a one-line function). */
  body?: FunctionBody
  definedIn: Variables
  /** Defined in @multiline: every line that calls it is laid out one = per row. */
  multiline: boolean
  /**
   * The chains of the `@show` blocks around where it's written: the steps its
   * working shows unless a `@show` block around a call says otherwise (a
   * call's are applied after these; see Calculator.traceCall).
   */
  steps: readonly StepsChain[]
  /** A one-line function's body's own chain, `f(x) = @show.only.name { x }`, applied last: no call changes it. */
  ownSteps?: StepsChain
  /** Sig figs declared for the result (`f(x):3 = …`), which every call's result has. */
  returnSf?: number
  /** Notation declared for the result (`f(x):sci = …`). */
  returnNotation?: Notation
  /** The look of a tuple it returns: declared (`f(x):ijk = …`), or from how its body is written (a vector typed in it). */
  returnLook?: TupleLook
  /** Unit declared for the result (`f(x):mol/L = …`), which every call's result is shown in. */
  returnUnit?: string
  /** The settings on its head but its display name (`f(x):dec:km` → dec, km): a function's block's return line has them. */
  returnSettings: readonly TargetSetting[]
  /** Its parameters' uncertainties its body uses (`delta A`), which a call is given after its arguments. */
  deltas: readonly ParameterDelta[]
}

/**
 * A function's block's lines (`f(x, y) = { … }`), read at a call by the reader
 * that defined the function, in the scope the Calculator has made for the call
 * (its parameters set, its return line's to fill: Calculator.returnLine): what
 * they show, a block of the reader's own, titled by the call as LaTeX
 * (`title`), which the Calculator only hands on (CalcResult.calls).
 */
export type FunctionBody = (title: string) => unknown

/** A constant defined in an `@constants { }` block. */
export interface CustomConstant {
  value: unknown
  /** Its sig figs were declared (`rho:2 = …`). */
  declared?: boolean
  /** Sig figs as typed (Infinity for an exact integer). */
  sf: number
  contributions: Contributions
  uncSf?: number
}

/** How deep to show working for functions that call functions. */
export const MAX_TRACE_DEPTH = 6

/** How deep calls to functions' blocks can go, one inside another (a function calling itself), before it's taken to never stop. */
export const MAX_CALL_DEPTH = 200

/** What's kept about a call to a function's block while it's made (Calculator.runBody). */
export interface CallFrame {
  def: UserFunction
  /** The call as LaTeX, as written where it's made (`f(p, 2.0)`): its return line is shown as it. */
  title: string
  /** What its return line gave back. */
  returned?: Returned
  /** What went wrong with its return line. */
  failed?: string
}

/** What a function's block's return line gives back: its value, with its sig figs and uncertainty. */
export interface Returned {
  value: unknown
  sf: number
  contributions?: Contributions
}

/** What's said of a return line read outside a call to its function's block (or in a block inside it). */
export const RETURN_OUTSIDE = `${KEYWORD.return} says what a function's block gives back, on a line of its own block: f(x) = { … ${KEYWORD.return} x^2 }.`

/** What's said of a return line with nothing after `return`. */
export const RETURN_WITHOUT_VALUE = `Say what the function gives back after ${KEYWORD.return}: ${KEYWORD.return} z (or leave the line out, to give nothing back).`

/** What's said of a call, in an expression or given a name, to a function's block that gives nothing back. */
export const givesNothing = (name: string) =>
  `${name} gives nothing back (its block has no ${KEYWORD.return} line), so it can only be called on a line of its own: ${name}(…).`

/** What's said of calls to a function's block that go too deep, one inside another. */
export const tooDeep = (name: string) =>
  `${name} was called more than ${MAX_CALL_DEPTH} times, each inside the last: does it call itself without ever stopping?`

/** Between a call's arguments, as text, in what tells one call from another (no value's text has it). */
export const ARGUMENT_KEY_SEPARATOR = '\u0000'
