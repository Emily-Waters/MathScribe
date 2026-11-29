// ---------------------------------------------------------------------------
// Steps of a line's working
// ---------------------------------------------------------------------------
import { words, type WordOf } from './patterns.ts'

/**
 * The kinds of step a line's working is made of, in the order they're shown;
 * `@steps` chooses which a line shows by these words. For `F = m * a`, with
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
