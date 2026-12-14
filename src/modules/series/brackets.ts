/**
 * Square brackets left in a line's maths once its members are read (`t[2]` is
 * t__2 by then): a list, `x = 2 * [1, 2]`, which only a series' own line can
 * be (series.ts). Said plainly, at the `check` stage, rather than left to
 * mathjs, which would read it as a matrix.
 */
import { LINE_STAGE, type LineInProgress, type LineResult, LineStep, MEMBER_INDEX, TOKEN_KIND, isToken, type Part } from '../../lib/plugin.ts'

/** What's said of a list in a line's maths. */
const LIST_IN_MATHS = 'Square brackets make a series, the whole of a line: t = [1.0 s, 2.0 s] (or, without a name, shown and not kept). '
  + 'In a formula, use one of its values, t[2], or a statistic of them, t.avg; or add up or average a list where it is, '
  + '[1.0 s, 2.0 s].sum or .avg.'

/** Whether parts have a square bracket in them, at any depth: a list left once a line's members are read. */
const hasBracket = (parts: readonly Part[]): boolean =>
  parts.some((p) => (isToken(p) ? p.t === TOKEN_KIND.delimiter && p.text === MEMBER_INDEX.open : hasBracket(p.parts)))

export class StrayBracketsStep extends LineStep {
  /** (What it does that lasts goes through the host: a line it works out can be kept between runs.) */
  override readonly keepable = true
  readonly stage = LINE_STAGE.check

  run(line: LineInProgress): LineResult | undefined {
    // (Its parts read only if there's a bracket in its text at all.)
    return line.text.includes(MEMBER_INDEX.open) && hasBracket(line.parts) ? { tex: '', error: LIST_IN_MATHS } : undefined
  }
}
