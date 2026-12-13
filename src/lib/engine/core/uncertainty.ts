/**
 * Uncertainty syntax:
 *
 *   m = 2.0 kg pm 0.1 kg     (pm only: ± is how a result is shown, not written)
 *   m = (2.0 pm 0.1) kg
 *   m = 2.0 kg pm 0.1        uncertainty takes the value's unit
 *   m = 2.0 kg pm 5%         relative uncertainty
 *   delta F / Delta F        the uncertainty of F, rendered δF / ΔF as typed
 *
 * (Each delta F, @c and value a module holds, such as @solve's answer, is in a hidden variable: see names.ts.)
 */
import {
  KEYWORD, NAME, RELATIVE_MARK, SETTING_MARK, SPACE, inClass, regex, src,
} from '../../syntax.ts'
import { bracketedUncertainty, isTokenOf, token } from '../../tree/lexer.ts'
import { rewriteParts } from '../../tree/rewrite.ts'
import { unreadExpression } from '../../tree/expressions.ts'
import { trimmed } from '../../tree/shapes.ts'
import { splitFirst } from '../../tree/topLevel.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part } from '../../tree/nodes.ts'

/** A value in text with settings on its name: `V:4 to mL` (1: the name, 2: the settings, 3: the rest). */
export const NAME_THEN_SETTINGS = regex(src`^(${NAME})((?:${SETTING_MARK}[^${inClass(SETTING_MARK)}\s]+)+)(.*)$`)

/**
 * Parts with each bracketed value with its uncertainty written out: `(2.0 pm
 * 0.1) kg` → `2.0 kg pm 0.1 kg` (a quantity of its group: its unit, with
 * what's part of it, `mol {EDTA}`), `(2.0 pm 5%) kg` → `2.0 kg pm 5%`, and
 * one with no unit, `(2.0 pm 0.1)` → `2.0 pm 0.1` (a group).
 */
export function parenPmWritten(parts: readonly Part[]): readonly Part[] {
  const space = token(TOKEN_KIND.space, SPACE)
  return rewriteParts(parts, (p) => {
    if (isToken(p)) return undefined
    const [group, ...rest] = p.kind === NODE_KIND.quantity ? p.parts : [p]
    if (isToken(group) || group.kind !== NODE_KIND.group) return undefined
    const pm = bracketedUncertainty(unreadExpression(group.parts))
    if (!pm) return undefined
    const unit = trimmed(rest)
    const withUnit = (value: readonly Part[]) => (unit.length ? [...value, space, ...unit] : [...value])
    return [
      ...withUnit(pm.value), space, token(TOKEN_KIND.keyword, KEYWORD.pm), space,
      ...(pm.relative ? [pm.uncertainty, token(TOKEN_KIND.delimiter, RELATIVE_MARK)] : withUnit([pm.uncertainty])),
    ]
  })
}

/** `value pm uncertainty` split at its first top-level pm, by its parts: the value's and the uncertainty's, each trimmed; undefined if there's none. */
export const pmSides = (parts: readonly Part[]): [readonly Part[], readonly Part[]] | undefined =>
  splitFirst(parts, (part) => isTokenOf(part, TOKEN_KIND.keyword, KEYWORD.pm))
