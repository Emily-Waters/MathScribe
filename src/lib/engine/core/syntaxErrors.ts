/**
 * A line the library couldn't read, said in MathScribe's words: what's wrong,
 * from the line's tree (tree/problems.ts), in place of the library's message
 * (`Unexpected end of expression (char 30)`, its place counted in the text
 * written for it). A line it could read is never looked at here.
 */
import { KEYWORD, QUOTE, ROUND_BRACKETS, SQUARE_BRACKETS } from '../../syntax.ts'
import { MATHS_ERROR, mathsError } from '../../maths/library/index.ts'
import { NODE_KIND, SYNTAX_PROBLEM, firstSyntaxProblem, type SyntaxProblem } from '../../tree/index.ts'
import { readStatement } from '../../tree/expressions.ts'
import { lexLine } from '../../tree/shapes.ts'

/** The closing brackets, each with the one it closes. */
const OPENER_OF: Readonly<Record<string, string>> = {
  [ROUND_BRACKETS.close]: ROUND_BRACKETS.open,
  [SQUARE_BRACKETS.close]: SQUARE_BRACKETS.open,
}

/** The opening brackets, each with the one that closes it. */
const CLOSER_OF: Readonly<Record<string, string>> = {
  [ROUND_BRACKETS.open]: ROUND_BRACKETS.close,
  [SQUARE_BRACKETS.open]: SQUARE_BRACKETS.close,
  [QUOTE]: QUOTE,
}

/**
 * A line's error, with the library's message for a line it couldn't read put in
 * MathScribe's words, from the line as typed (`input`); any other error, or one
 * the tree finds nothing wrong for, as it is.
 */
export function explainedSyntaxError(error: string | undefined, input: string): string | undefined {
  if (error === undefined || mathsError(error).kind !== MATHS_ERROR.syntax) return error
  const problem = firstSyntaxProblem(readStatement(lexLine(input)))
  return problem ? syntaxMessage(problem) : error
}

/** What's wrong, said plainly, with what to write. */
export function syntaxMessage(problem: SyntaxProblem): string {
  const { kind, text, after, within } = problem
  if (kind === SYNTAX_PROBLEM.unclosed) {
    const close = ROUND_BRACKETS.close
    if (text.length > ROUND_BRACKETS.open.length) return `${text} is never closed: add a ${close} after what's passed to it.`
    return `A ${text} is never closed: add a ${CLOSER_OF[text] ?? close} where what's in it ends.`
  }
  if (kind === SYNTAX_PROBLEM.unexpected) {
    const opener = OPENER_OF[text.charAt(0)]
    if (opener) return `There's a ${text.charAt(0)} with no ${opener} before it to close.`
    return after
      ? `${text} can't come straight after ${after}: is something missing between them, such as an operator (*, +)?`
      : `${text} can't start a calculation.`
  }
  if (within === NODE_KIND.conditional) return 'A condition needs a value for each case, after its ? and its : (x > 0 ? x : 0).'
  if (after === KEYWORD.to) return `A unit is missing after ${KEYWORD.to}: 2.0 m ${KEYWORD.to} cm.`
  return after ? `A value is missing after ${after}.` : 'A value is missing.'
}
