/**
 * A member read straight off a call that makes something with members
 * (FunctionMember.made), anywhere in an expression: `@chem.substance({H2O}).M`,
 * `@plot(t, x; fit linear).slope`, as `p.slope` is read off `p = @plot(…)`.
 *
 * What the call makes is made first, as if on a line of its own, under a name
 * the sheet can't write (`made__1 = @chem.substance({H2O})`, madeName), by the
 * module's line form as usual; the member is then read under that name
 * (made__1__M). Each name is described (describeName): written in what's said
 * as it's typed, and typeset with the call's own namespace LaTeX (M with H₂O
 * below), so the working reads `M_water = M_{H₂O} = 18.015 g/mol`.
 *
 * A step of the core's at the `raw` stage, first of all (a call on a line of
 * its own, `W = @chem.substance({H2O})`, has no member read off it, so is left
 * to its line form), before the line's dotted names are read.
 */
import { builtinFunction } from '../../builtins.ts'
import { NODE_KIND, isToken, type Part } from '../../tree/nodes.ts'
import { textOf } from '../../tree/codec.ts'
import { ASSIGN, MEMBER_DOT, ROUND_BRACKETS, SIGIL } from '../../syntax.ts'
import { JOIN, describeName, madeName, memberName } from '../../sheet/names.ts'
import type { LineInProgress, ModuleHost } from './module.ts'
import { SHOWN_STEPS, type LineResult } from './results.ts'
import { memberTex } from './tex.ts'

/** A chain of members on a part, `@chem.substance({H2O}).H.w`: what they're of, and their names in order; undefined if it isn't one. */
function memberChainOf(part: Part): { of: Part; path: string[] } | undefined {
  if (isToken(part) || part.kind !== NODE_KIND.member) return undefined
  const path: string[] = []
  let at: Part = part
  while (!isToken(at) && at.kind === NODE_KIND.member) {
    const [of, dot, member]: readonly Part[] = at.parts
    if (at.parts.length !== 3 || !isToken(dot) || dot.text !== MEMBER_DOT || !isToken(member)) return undefined
    path.unshift(member.text)
    at = of
  }
  return { of: at, path }
}

/** A call of a built-in function, `@chem.substance({H2O})`: the function, and what's in its brackets as typed; undefined if it isn't one. */
function builtinCallOf(part: Part) {
  if (isToken(part) || part.kind !== NODE_KIND.call) return undefined
  const [callee, open] = part.parts
  const close = part.parts.at(-1)
  if (!isToken(callee) || !callee.text.startsWith(SIGIL) || !isToken(open) || open.text !== ROUND_BRACKETS.open) return undefined
  if (!close || !isToken(close) || close.text !== ROUND_BRACKETS.close) return undefined
  const fn = builtinFunction(callee.text.slice(SIGIL.length).split(MEMBER_DOT))
  return 'error' in fn ? undefined : { fn, args: part.parts.slice(2, -1).map(textOf).join('') }
}

export class MadeMembers {
  /** How many things calls have made so far: each gets a name of its own (one can be made inside another's call). */
  private made = 0

  /** The line with each member read off a call written as the member of what the call made; what's wrong if one can't be. */
  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    if (!line.text.includes(SIGIL)) return undefined
    let error: string | undefined
    let changed = false
    const written = (within: readonly Part[]): string => within.map((p) => {
      if (isToken(p)) return p.text
      const read = error === undefined ? this.member(p, host) : undefined
      if (!read) return written(p.parts)
      if ('error' in read) {
        error = read.error
        return ''
      }
      changed = true
      return read.text
    }).join('')
    const text = written(line.parts)
    if (error !== undefined) return { tex: '', error }
    if (changed) line.text = text
    return undefined
  }

  /**
   * A part that's a member read off a call that makes something with members:
   * what's made, its member's inside name (with what follows it that isn't
   * one of the made thing's, `.avg` of a series it holds); what's wrong if it
   * can't be. Undefined if the part isn't one.
   */
  private member(part: Part, host: ModuleHost): { text: string } | { error: string } | undefined {
    const chain = memberChainOf(part)
    const call = chain && builtinCallOf(chain.of)
    const made = call?.fn.made(call.args)
    if (!chain || !call || !made) return undefined
    const typed = textOf(chain.of).trim()
    const name = madeName(++this.made)
    describeName(name, typed, made.tex)
    const result = host.evaluateLine(`${name} ${ASSIGN} ${typed}`, SHOWN_STEPS.every)
    if (result.error) return { error: result.error }
    // The longest path that's a member of it (t of a plot, before a statistic of t's, .avg).
    const { path } = chain
    let length = path.length
    const isMember = (inside: string) => host.has(inside) || host.seriesRows(inside).size > 0
    while (length > 0 && !isMember(memberName(name, path.slice(0, length).join(JOIN)))) length--
    if (length === 0) {
      // (Its members as the call says them; else every one it defined.)
      const said = made.members([]).map((m) => m.name)
      const defined = (result.defines ?? []).map((d) => d.name).filter((d) => d.startsWith(`${name}${JOIN}`))
        .map((d) => d.slice(name.length + JOIN.length).split(JOIN).join(MEMBER_DOT))
      const members = (said.length ? said : defined).map((m) => `${MEMBER_DOT}${m}`)
      const has = members.length ? `: it has ${members.join(', ')}` : ''
      return { error: `${typed}${MEMBER_DOT}${path.join(MEMBER_DOT)} isn't one of its members${has}.` }
    }
    const member = path.slice(0, length).join(JOIN)
    const inside = memberName(name, member)
    describeName(inside, [typed, ...path.slice(0, length)].join(MEMBER_DOT), made.memberTex?.(member) ?? memberTex(made.tex, member))
    return { text: [inside, ...path.slice(length)].join(MEMBER_DOT) }
  }
}
