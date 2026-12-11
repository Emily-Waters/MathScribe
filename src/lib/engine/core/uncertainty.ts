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
  KEYWORD, NAME, RELATIVE_MARK, ROUND_BRACKETS, SETTING_MARK, SIGN, inClass, regex, src,
} from '../../syntax.ts'
import { isTokenOf, quantityTailAt } from '../../tree/lexer.ts'
import { topLevelAt } from '../../tree/topLevel.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { saidParts } from '../../tree/tokens.ts'
import { lexLine } from '../../tree/shapes.ts'
import { readStatement } from '../../tree/expressions.ts'
import { textOf } from '../../tree/codec.ts'

/** A value in text with settings on its name: `V:4 to mL` (1: the name, 2: the settings, 3: the rest). */
export const NAME_THEN_SETTINGS = regex(src`^(${NAME})((?:${SETTING_MARK}[^${inClass(SETTING_MARK)}\s]+)+)(.*)$`)

/** The signs a bracketed value can have before its number: `(-2.0 pm 0.1)`. */
const SIGNS: readonly string[] = [SIGN.minus, SIGN.plus]

/**
 * A bracketed value with its uncertainty, as read: a group of an uncertainty
 * node, a number (signed or not) `pm` a number, or a percentage of it
 * (`5%`): the value and the uncertainty as typed, and whether it's relative.
 * Undefined for any other group.
 */
function parenPmOf(group: SyntaxNode): { value: string; uncertainty: string; relative: boolean } | undefined {
  const isText = (p: Part | undefined, text: string) => !!p && isToken(p) && p.text === text
  if (!isText(group.parts.at(-1), ROUND_BRACKETS.close)) return undefined
  const inside = saidParts(group.parts.slice(1, -1))
  const [pm] = inside
  if (inside.length !== 1 || isToken(pm) || pm.kind !== NODE_KIND.uncertainty) return undefined
  const [value, , uncertainty] = saidParts(pm.parts)
  const isNumber = (p: Part | undefined) => !!p && isToken(p) && p.t === TOKEN_KIND.number
  const signed = isNumber(value) || (!!value && !isToken(value) && value.kind === NODE_KIND.prefix
    && saidParts(value.parts).length === 2 && SIGNS.includes((saidParts(value.parts)[0] as { text: string }).text) && isNumber(saidParts(value.parts)[1]))
  if (!signed || saidParts(pm.parts).length !== 3) return undefined
  if (isNumber(uncertainty)) return { value: textOf(value), uncertainty: textOf(uncertainty), relative: false }
  // (A percentage: the number, `%`, and nothing after it.)
  if (!uncertainty || isToken(uncertainty) || uncertainty.kind !== NODE_KIND.binary) return undefined
  const [number, percent, after] = saidParts(uncertainty.parts)
  const relative = isNumber(number) && isText(percent, RELATIVE_MARK) && !isToken(after) && after?.kind === NODE_KIND.missing
  return relative ? { value: textOf(value), uncertainty: textOf(number), relative } : undefined
}

/** `(2.0 pm 0.1) kg` → `2.0 kg pm 0.1 kg` (the unit as typed, with what's part of it: `mol {EDTA}`), each bracketed value found as the tree reads it. */
export function expandParenPm(src: string): string {
  if (!src.includes(KEYWORD.pm)) return src
  const found: { start: number; end: number; value: string; uncertainty: string; relative: boolean }[] = []
  const visit = (parts: readonly Part[], from: number) => {
    let at = from
    for (const p of parts) {
      const length = textOf(p).length
      if (!isToken(p)) {
        const pm = p.kind === NODE_KIND.group ? parenPmOf(p) : undefined
        if (pm) found.push({ start: at, end: at + length, ...pm })
        else visit(p.parts, at)
      }
      at += length
    }
  }
  visit(readStatement(lexLine(src)), 0)
  let out = ''
  let last = 0
  for (const f of found) {
    // (Its unit, and what's part of a quantity after one: a species, `mol {EDTA}`.)
    const unit = quantityTailAt(src, f.end)
    const u = unit ? ` ${src.slice(f.end, f.end + unit).trim()}` : ''
    out += `${src.slice(last, f.start)}${f.value}${u} ${KEYWORD.pm} ${f.uncertainty}${f.relative ? RELATIVE_MARK : u}`
    last = f.end + unit
  }
  return out + src.slice(last)
}


/** Split `value pm uncertainty` at a top-level pm. */
export function splitPm(text: string): [string, string] | null {
  const at = topLevelAt(text, (part) => isTokenOf(part, TOKEN_KIND.keyword, KEYWORD.pm))
  return at < 0 ? null : [text.slice(0, at).trim(), text.slice(at + KEYWORD.pm.length).trim()]
}
