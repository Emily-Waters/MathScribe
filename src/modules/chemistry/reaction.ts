/**
 * A named reaction, `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`: checked to
 * balance (each element's atoms, and the charge), then each species'
 * coefficient is a member, an exact amount of it: r.H2 is 2 mol H2, r.H2O
 * 2 mol H2O, so r.H2O / r.H2 is the mole ratio from H2 to H2O. A formula
 * that isn't a name (Ca(OH)2, Na^+) is a member by its letters and digits:
 * r.CaOH2, r.Na. A reaction can also be made from others, added up:
 * `overall = @chem.reaction(r1 + 2 r2 - r3)`.
 */
import {
  EXACT, type FormLine, LINE_STAGE, LineForm, type LineResult, memberName, type ModuleHost, quantity, symbolTex, UNIT, withSubscriptTex,
  ASSIGN, MEMBER_DOT, NODE_KIND, OPERATOR, ROUND_BRACKETS, SIGIL, TOKEN_KIND, isToken, type Part,
} from '../../lib/plugin.ts'
import {
  SPECIES_KIND, formulaTex, parseReaction, type Reaction, type ReactionInSum, reactionImbalance, reactionMemberName, reactionText,
  type ReactionTerm, type SpeciesNames, sumReactions,
} from './chemistry.ts'
import { speciesUnitName } from './species.ts'
import { CHEM_FUNCTION, CHEM_NAMESPACE, FORMULA_SPACE } from './syntax.ts'
import { CHEM_TOKEN } from './grammar.ts'

/** The call that makes a reaction, as typed: `@chem.reaction`. */
const REACTION_CALL = `${SIGIL}${CHEM_NAMESPACE}${MEMBER_DOT}${CHEM_FUNCTION.reaction}`

/** Tokens that only lay a line out. */
const LAYOUT: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.indent, TOKEN_KIND.comment, TOKEN_KIND.note])
const said = (parts: readonly Part[]) => parts.filter((p) => !(isToken(p) && LAYOUT.has(p.t)))

/** A part's tokens, however deep in it, without the ones that only lay it out. */
const tokensOf = (parts: readonly Part[]): Part[] => parts.flatMap((p) => (isToken(p) ? said([p]) : tokensOf(p.parts)))

/** A reaction in a sum, as written: its name, and how many times it's taken (−1 reversed). */
interface Summand {
  name: string
  times: number
}

/**
 * Reactions added up, as written in the call: `r1 + 2 r2 - r3`, each name
 * with a number in front if it's taken more than once (`2 r2`, `1/2 r2`), and
 * a minus if it's taken backwards. Undefined if that isn't what's written.
 */
function summandsOf(parts: readonly Part[]): Summand[] | undefined {
  const tokens = tokensOf(parts)
  const at = (i: number) => {
    const p = tokens[i]
    return p && isToken(p) ? p : undefined
  }
  const summands: Summand[] = []
  let i = 0
  let sign = 1
  if (at(i)?.text === OPERATOR.subtract) {
    sign = -1
    i++
  }
  for (;;) {
    let times = 1
    if (at(i)?.t === TOKEN_KIND.number) {
      times = Number(at(i)!.text)
      i++
      if (at(i)?.text === OPERATOR.divide && at(i + 1)?.t === TOKEN_KIND.number) {
        times /= Number(at(i + 1)!.text)
        i += 2
      }
    }
    const name = at(i)
    if (name?.t !== TOKEN_KIND.symbol) return undefined
    summands.push({ name: name.text, times: sign * times })
    i++
    if (i === tokens.length) return summands
    const between = at(i)?.text
    if (between === OPERATOR.add) sign = 1
    else if (between === OPERATOR.subtract) sign = -1
    else return undefined
    i++
  }
}

/** What a reaction's call is given: one formula in braces, as written inside them, or other reactions added up. */
type ReactionSource = { written: string } | { summands: Summand[] }

/**
 * A reaction's line, read from its parts: a name (no settings), its `=`, and
 * the call `@chem.reaction` of one formula in braces, or of reactions added up,
 * and nothing else. Undefined if it isn't one.
 */
function reactionOf(parts: readonly Part[]): { name: string; source: ReactionSource } | undefined {
  const top = said(parts)
  if (top.length !== 3) return undefined
  const [target, assign, call] = top
  if (isToken(target) || target.kind !== NODE_KIND.assigned || target.parts.length !== 1 || !isToken(target.parts[0])) return undefined
  if (!isToken(assign) || assign.text !== ASSIGN || isToken(call) || call.kind !== NODE_KIND.call) return undefined
  const inCall = said(call.parts)
  const [callee, open] = inCall
  const close = inCall.at(-1)
  if (inCall.length < 4 || !isToken(callee) || callee.text !== REACTION_CALL || !isToken(open) || open.text !== ROUND_BRACKETS.open) return undefined
  if (!close || !isToken(close) || close.text !== ROUND_BRACKETS.close) return undefined
  const name = target.parts[0].text
  const inside = inCall.slice(2, -1)
  const [formula] = inside
  if (inside.length === 1 && isToken(formula) && formula.t === CHEM_TOKEN.species) {
    const written = formula.text.slice(1, -1)
    return written ? { name, source: { written } } : undefined
  }
  const summands = summandsOf(inside)
  return summands ? { name, source: { summands } } : undefined
}

/** A summand as it's written back: `r1`, `2 r2`, `- r3`. */
const summandText = ({ name, times }: Summand, first: boolean) => {
  const size = Math.abs(times)
  const sign = times < 0 ? `${OPERATOR.subtract}${FORMULA_SPACE}` : first ? '' : `${OPERATOR.add}${FORMULA_SPACE}`
  return `${sign}${size === 1 ? '' : `${size}${FORMULA_SPACE}`}${name}`
}

export class ReactionForm extends LineForm {
  override readonly assignsNamespace = true
  /** (As written: `@chem.reaction` isn't a namespace's member to read as an inside name.) */
  override readonly stage = LINE_STAGE.raw
  /** The sheet's species names: a named species is a member by its name (r.dietzeite). */
  private readonly names: SpeciesNames
  /** The sheet's reactions by name, to add up: each as written, and a member of it (its line ran while that's in scope). */
  private readonly reactions = new Map<string, { reaction: Reaction; written: string; member: string }>()

  constructor(names: SpeciesNames) {
    super()
    this.names = names
  }

  /** A reaction by name, if it's one here (made, and its members in scope). */
  private known(name: string, host: ModuleHost) {
    const known = this.reactions.get(name)
    return known && host.has(memberName(name, known.member)) ? known : undefined
  }

  /** A reaction in text, `{{r}}`: its equation, as written (an overall one, as it adds up). */
  inlineTex(name: string, host: ModuleHost): string | undefined {
    const known = this.known(name, host)
    return known && formulaTex(known.written)
  }

  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    // (Its parts read only for a line with the call in it at all.)
    if (!line.text.includes(REACTION_CALL)) return undefined
    const read = reactionOf(line.parts)
    if (!read) return undefined
    const { name, source } = read
    if ('written' in source) {
      const tex = `${symbolTex(name)}:\\quad ${formulaTex(source.written)}`
      const parsed = parseReaction(source.written, (formula) => this.names.nameOf(formula) !== undefined)
      if ('error' in parsed) return { tex, error: parsed.error }
      const imbalance = reactionImbalance(parsed)
      if (imbalance) return { tex, error: `{${source.written.trim()}}: ${imbalance}` }
      return this.define(name, parsed, source.written.trim(), tex, 'Balanced.', host)
    }
    const sum: ReactionInSum[] = []
    for (const { name: of, times } of source.summands) {
      const known = this.known(of, host)
      if (!known) {
        return { tex: symbolTex(name), error: `${of} isn't a reaction: make it first, as in ${of} = ${REACTION_CALL}({2 H2 + O2 -> 2 H2O}).` }
      }
      sum.push({ reaction: known.reaction, times })
    }
    const added = source.summands.map((s, i) => summandText(s, i === 0)).join(FORMULA_SPACE)
    const overall = sumReactions(sum)
    if ('error' in overall) return { tex: symbolTex(name), error: `${added}: ${overall.error}` }
    const written = reactionText(overall)
    const tex = `${symbolTex(name)}:\\quad ${formulaTex(written)}`
    return this.define(name, overall, written, tex, `${added} is {${written}}.`, host)
  }

  /** A balanced reaction's coefficients as its members, `r.H2O`; what's said first in its message. */
  private define(name: string, reaction: Reaction, written: string, tex: string, said: string, host: ModuleHost): LineResult {
    const members = new Map<string, ReactionTerm>()
    for (const t of [...reaction.reactants, ...reaction.products]) {
      const member = this.names.nameOf(t.formula)?.name ?? reactionMemberName(t.formula)
      const other = members.get(member)
      if (other && other.formula !== t.formula) {
        return { tex, error: `${other.formula} and ${t.formula} would both be ${name}.${member}: write one of them differently.` }
      }
      members.set(member, t)
    }
    for (const [member, t] of members) {
      host.store(memberName(name, member), {
        value: quantity(t.coefficient, `${UNIT.mole} ${speciesUnitName(t.formula, SPECIES_KIND.amount)}`),
        sf: EXACT,
        // r.H2O is written r with H₂O below (r_1.H2O with 1, H₂O).
        symbol: withSubscriptTex(symbolTex(name), formulaTex(t.formula)),
      })
    }
    const keys = [...members.keys()]
    this.reactions.set(name, { reaction, written, member: keys[0] })
    const listed = [...members].map(([member, t]) => `${name}.${member} = ${t.coefficient} mol ${t.formula}`).join(', ')
    return {
      tex,
      info: `${said} Each species' coefficient is an amount of it: ${listed}. A mole ratio is one over another, as in ${name}.${keys.at(-1)} / ${name}.${keys[0]}.`,
      defines: keys.map((member) => ({ name: memberName(name, member) })),
    }
  }
}
