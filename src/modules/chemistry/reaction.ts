/**
 * A named reaction, `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`: checked to
 * balance (each element's atoms, and the charge), then each species'
 * coefficient is a member, an exact amount of it: r.H2 is 2 mol H2, r.H2O
 * 2 mol H2O, so r.H2O / r.H2 is the mole ratio from H2 to H2O. A formula
 * that isn't a name (Ca(OH)2, Na^+) is a member by its letters and digits:
 * r.CaOH2, r.Na.
 */
import {
  EXACT, type FormLine, LINE_STAGE, LineForm, type LineResult, memberName, type ModuleHost, quantity, symbolTex, UNIT,
  ASSIGN, MEMBER_DOT, NODE_KIND, ROUND_BRACKETS, SIGIL, TOKEN_KIND, isToken, type Part,
} from '../../lib/plugin.ts'
import {
  SPECIES_KIND, formulaTex, parseReaction, reactionImbalance, reactionMemberName, type ReactionTerm, type SpeciesNames,
} from './chemistry.ts'
import { speciesUnitName } from './species.ts'
import { CHEM_FUNCTION, CHEM_NAMESPACE } from './syntax.ts'
import { CHEM_TOKEN } from './grammar.ts'

/** The call that makes a reaction, as typed: `@chem.reaction`. */
const REACTION_CALL = `${SIGIL}${CHEM_NAMESPACE}${MEMBER_DOT}${CHEM_FUNCTION.reaction}`

/** Tokens that only lay a line out. */
const LAYOUT: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.indent, TOKEN_KIND.comment, TOKEN_KIND.note])
const said = (parts: readonly Part[]) => parts.filter((p) => !(isToken(p) && LAYOUT.has(p.t)))

/**
 * A reaction's line, read from its parts: a name (no settings), its `=`, and
 * the call `@chem.reaction` of one formula in braces and nothing else: the
 * name, and the formula as written inside its braces. Undefined if it isn't one.
 */
function reactionOf(parts: readonly Part[]): { name: string; written: string } | undefined {
  const top = said(parts)
  if (top.length !== 3) return undefined
  const [target, assign, call] = top
  if (isToken(target) || target.kind !== NODE_KIND.assigned || target.parts.length !== 1 || !isToken(target.parts[0])) return undefined
  if (!isToken(assign) || assign.text !== ASSIGN || isToken(call) || call.kind !== NODE_KIND.call) return undefined
  const [callee, open, formula, close] = said(call.parts)
  if (said(call.parts).length !== 4 || !isToken(callee) || callee.text !== REACTION_CALL || !isToken(open) || open.text !== ROUND_BRACKETS.open) return undefined
  if (!isToken(formula) || formula.t !== CHEM_TOKEN.species || !isToken(close) || close.text !== ROUND_BRACKETS.close) return undefined
  const written = formula.text.slice(1, -1)
  return written ? { name: target.parts[0].text, written } : undefined
}

export class ReactionForm extends LineForm {
  override readonly assignsNamespace = true
  /** (As written: `@chem.reaction` isn't a namespace's member to read as an inside name.) */
  override readonly stage = LINE_STAGE.raw
  /** The sheet's species names: a named species is a member by its name (r.dietzeite). */
  private readonly names: SpeciesNames

  constructor(names: SpeciesNames) {
    super()
    this.names = names
  }

  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    // (Its parts read only for a line with the call in it at all.)
    if (!line.text.includes(REACTION_CALL)) return undefined
    const reaction = reactionOf(line.parts)
    if (!reaction) return undefined
    const { name, written } = reaction
    const tex = `${symbolTex(name)}:\\quad ${formulaTex(written)}`
    const parsed = parseReaction(written)
    if ('error' in parsed) return { tex, error: parsed.error }
    const imbalance = reactionImbalance(parsed)
    if (imbalance) return { tex, error: `{${written.trim()}}: ${imbalance}` }
    const terms = [...parsed.reactants, ...parsed.products]
    const members = new Map<string, ReactionTerm>()
    for (const t of terms) {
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
        // r.H2O is written r with H₂O below.
        symbol: `${symbolTex(name)}_{${formulaTex(t.formula)}}`,
      })
    }
    const listed = [...members].map(([member, t]) => `${name}.${member} = ${t.coefficient} mol ${t.formula}`).join(', ')
    return {
      tex,
      info: `Balanced. Each species' coefficient is an amount of it: ${listed}. A mole ratio is one over another, as in ${name}.${[...members.keys()].at(-1)} / ${name}.${[...members.keys()][0]}.`,
      defines: [...members.keys()].map((member) => ({ name: memberName(name, member) })),
    }
  }
}
