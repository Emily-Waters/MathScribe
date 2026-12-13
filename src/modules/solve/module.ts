/**
 * Solving as an engine module: one equation for an unknown (`d = @solve(v^2 =
 * 2*a*d, d)`), by rearranging it or numerically from a guess, and a system of
 * them by substitution (`@tuple(x, y) = @solve(eq_1, eq_2)`). Each answer is
 * worked out as any formula is, through the ModuleHost, so units, sig figs and
 * uncertainty carry through.
 */
import { EngineModule, type FunctionBodyRewrite, type LineForm, LineFormMember, type Member, type ModuleHost } from '../../lib/plugin.ts'
import { SOLVE_FUNCTION } from './syntax.ts'
import { SolveForm, solvedBody } from './solve.ts'
import { SolveSystemForm } from './system.ts'
import { SOLVE_TOPICS } from './language.ts'
import { topicParts, type ModulePart } from '../../lib/plugin.ts'

/** The solve module's id (EngineModule.id). */
export const SOLVE_ID = 'solve'

/** Its topics of the language tree (language.ts). */
const PARTS: readonly ModulePart[] = topicParts(SOLVE_TOPICS)

export class SolveModule extends EngineModule {
  readonly id = SOLVE_ID

  /** Its parts (above). */
  override parts(): readonly ModulePart[] {
    return PARTS
  }

  override readonly lineForms: readonly LineForm[] = [new SolveSystemForm(), new SolveForm()]

  /** `f(F, m) = @solve(F = m a, a)`: the function is the equation rearranged, F / m, shown after it. */
  override functionBody(written: string, params: readonly string[], host: ModuleHost): FunctionBodyRewrite | { error: string } | undefined {
    return solvedBody(written, params, host)
  }

  override builtinMembers(): Member[] {
    return [new LineFormMember(SOLVE_FUNCTION, 'equation, unknown, guess?',
      'Rearrange an equation for the unknown and evaluate it; @tuple(x, y) = @solve(eq, eq) solves a system',
      'x = @solve(equation, x), or @tuple(x, y) = @solve(equation, equation)')]
  }
}
