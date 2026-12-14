/**
 * A reaction, `@chem.reaction({2 H2 + O2 -> 2 H2O})`, shown, or a named one,
 * `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`: checked to balance (each element's atoms, and the charge), then each species'
 * coefficient of a named one is a member, an exact amount of it: r.H2 is 2 mol H2, r.H2O
 * 2 mol H2O, so r.H2O / r.H2 is the mole ratio from H2 to H2O. A formula
 * that isn't a name (Ca(OH)2, Na^+) is a member by its letters and digits:
 * r.CaOH2, r.Na. A reaction can also be made from others, added up:
 * `overall = @chem.reaction(r1 + 2 r2 - r3)`.
 */
import {
  EXACT, SHOWN_STEPS, type FormLine, LINE_STAGE, LineForm, type LineResult, memberName, type ModuleHost, quantity, symbolTex, UNIT, withSubscriptTex, workKey,
  ASSIGN, MEMBER_DOT, NODE_KIND, OPERATOR, ROUND_BRACKETS, SIGIL, TOKEN_KIND, builtinName, isBuiltinPart, isLayout, isNameAt, isToken, type Part, saidParts, tokensOf,
} from '../../lib/plugin.ts'
import {
  SPECIES_KIND, formulaTex, parseReaction, type Reaction, type ReactionInSum, reactionImbalance, reactionText,
  type ReactionTerm, type SpeciesNames, sumReactions,
} from './chemistry.ts'
import { speciesUnitName } from './species.ts'
import { SUBSTANCE_MEMBER, definitions, memberLineOf } from './substance.ts'
import { ReactionAmounts, type ReactionSpecies } from './amounts.ts'
import { readFormula, speciesKey } from './formula.ts'
import { CHEM_FUNCTION, CHEM_NAMESPACE, FORMULA_SPACE } from './syntax.ts'
import { CHEM_ID, CHEM_TOKEN } from './grammar.ts'
import { CHEM_CHANGE, type ChemChange } from './changes.ts'

/** The call that makes a reaction, as typed: `@chem.reaction`. */
const REACTION_CALL = `${SIGIL}${CHEM_NAMESPACE}${MEMBER_DOT}${CHEM_FUNCTION.reaction}`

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
  const placed = tokensOf(parts).filter((t) => !isLayout(t.token))
  const at = (i: number) => placed[i]?.token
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
    // (A name, not a unit's word, `2 m` is metres, or an `@` name's.)
    if (!isNameAt(placed[i])) return undefined
    summands.push({ name: name.text, times: sign * times })
    i++
    if (i === placed.length) return summands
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
 * A reaction's line, read from its parts: the call `@chem.reaction` of one
 * formula in braces, or of reactions added up, and nothing else, after a name
 * (no settings) and its `=` if it's given one. Undefined if it isn't one.
 */
function reactionOf(parts: readonly Part[]): { name?: string; source: ReactionSource } | undefined {
  const top = saidParts(parts)
  if (top.length !== 1 && top.length !== 3) return undefined
  const [target, assign] = top
  const call = top.at(-1)!
  if (top.length === 3) {
    if (isToken(target) || target.kind !== NODE_KIND.assigned || target.parts.length !== 1 || !isToken(target.parts[0])) return undefined
    if (!isToken(assign) || assign.text !== ASSIGN) return undefined
  }
  if (isToken(call) || call.kind !== NODE_KIND.call) return undefined
  const inCall = saidParts(call.parts)
  const [callee, open] = inCall
  const close = inCall.at(-1)
  if (inCall.length < 4 || !isBuiltinPart(callee) || builtinName(callee) !== REACTION_CALL || !isToken(open) || open.text !== ROUND_BRACKETS.open) return undefined
  if (!close || !isToken(close) || close.text !== ROUND_BRACKETS.close) return undefined
  const name = top.length === 3 && !isToken(target) && isToken(target.parts[0]) ? target.parts[0].text : undefined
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
  private readonly reactions = new Map<string, { reaction: Reaction; written: string; member: string; amounts: ReactionAmounts }>()

  constructor(names: SpeciesNames) {
    super()
    this.names = names
  }

  /** The reactions made, as text, for the module's keptState: each name, as written, the member it's known by, and what's set of its amounts. */
  keptState(): string {
    return JSON.stringify([...this.reactions].map(([name, r]) => [name, r.written, r.member, r.amounts.keptState()]))
  }

  /** (What it holds is in the module's keptState: a line it works out can be kept between runs.) */
  override readonly keepable = true

  /** A change to the reactions made, or what's set of their amounts (ChemistryModule.redo). */
  redo(change: ChemChange): void {
    if (change.kind === CHEM_CHANGE.reaction) {
      const { name, reaction, written, member, species } = change
      this.reactions.set(name, { reaction, written, member, amounts: new ReactionAmounts(name, species) })
    } else if (change.kind === CHEM_CHANGE.amounts) this.reactions.get(change.name)?.amounts.replace(change.given, change.yields)
  }

  /** A reaction by name, if it's one here (made, and its members in scope). */
  private known(name: string, host: ModuleHost) {
    const known = this.reactions.get(name)
    return known && host.has(memberName(name, known.member)) ? known : undefined
  }

  /** A reaction in text, `{{r}}`: its equation, as written (an overall one, as it adds up). */
  override inlineTex(name: string, host: ModuleHost): string | undefined {
    const known = this.known(name, host)
    return known && formulaTex(known.written)
  }

  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    // (Its parts read only for a line with the call in it at all, or a member.)
    if (!line.text.includes(REACTION_CALL)) return line.text.includes(MEMBER_DOT) ? this.member(line, host) : undefined
    const read = reactionOf(line.parts)
    if (!read) return undefined
    const { name, source } = read
    /** How it's shown: its equation, after its name if it has one. */
    const shown = (written: string) => (name === undefined ? formulaTex(written) : `${symbolTex(name)}:\\quad ${formulaTex(written)}`)
    if ('written' in source) {
      const tex = shown(source.written)
      const parsed = parseReaction(source.written, (formula) => this.names.nameOf(formula) !== undefined)
      if ('error' in parsed) return { tex, error: parsed.error }
      const imbalance = reactionImbalance(parsed)
      if (imbalance) return { tex, error: `{${source.written.trim()}}: ${imbalance}` }
      // (Shown only: without a name, it has no members.)
      if (name === undefined) return { tex, info: 'Balanced.' }
      return this.define(name, parsed, source.written.trim(), tex, 'Balanced.', host)
    }
    const sum: ReactionInSum[] = []
    for (const { name: of, times } of source.summands) {
      const known = this.known(of, host)
      if (!known) {
        return { tex: name === undefined ? '' : symbolTex(name), error: `${of} isn't a reaction: make it first, as in ${of} = ${REACTION_CALL}({2 H2 + O2 -> 2 H2O}).` }
      }
      sum.push({ reaction: known.reaction, times })
    }
    const added = source.summands.map((s, i) => summandText(s, i === 0)).join(FORMULA_SPACE)
    const overall = sumReactions(sum)
    if ('error' in overall) return { tex: name === undefined ? '' : symbolTex(name), error: `${added}: ${overall.error}` }
    const written = reactionText(overall)
    const tex = shown(written)
    if (name === undefined) return { tex, info: `${added} is {${written}}.` }
    return this.define(name, overall, written, tex, `${added} is {${written}}.`, host)
  }

  /**
   * A species' member set, `r.OH.m = 1.0 g` (amounts.ts), or one shown its own
   * way on a line of its own (`r.H2O.py`); undefined for any other line.
   */
  private member(line: FormLine, host: ModuleHost): LineResult | undefined {
    const read = memberLineOf(line.parts)
    if (!read || read.path.length !== 2) return undefined
    const amounts = this.known(read.name, host)?.amounts
    if (!amounts) return undefined
    const [member, own] = read.path
    return read.value === undefined ? amounts.show(member, own, line.shown, host) : amounts.set(member, own, read.value, line.shown, host)
  }

  /** A balanced reaction's coefficients as its members, `r.H2O`; what's said first in its message. */
  private define(name: string, reaction: Reaction, written: string, tex: string, said: string, host: ModuleHost): LineResult {
    const members = new Map<string, ReactionTerm>()
    const species = new Map<string, ReactionSpecies>()
    for (const t of [...reaction.reactants, ...reaction.products]) {
      const member = this.names.nameOf(t.formula)?.name ?? readFormula(t.formula).memberName
      const other = members.get(member)
      if (other && other.formula !== t.formula) {
        return { tex, error: `${other.formula} and ${t.formula} would both be ${name}.${member}: write one of them differently.` }
      }
      members.set(member, t)
      species.set(member, { member, term: t, reactant: reaction.reactants.includes(t) })
    }
    const defined: string[] = []
    // Each species' coefficient, stored, then its own members' lines, worked out from it: the same each run while
    // the reaction is, so kept between runs (ModuleHost.keep), under what's stored and the lines.
    const plan = [...members].map(([member, t]) => {
      const species = memberName(name, member)
      // (An electron has no atoms, so no more members.)
      const own = t.atoms.size ? [...definitions(species, { formula: speciesKey(t.formula), atoms: t.atoms })] : []
      defined.push(species, ...(t.atoms.size ? [memberName(species, SUBSTANCE_MEMBER.amount)] : []), ...own.map(([inside]) => inside))
      return { member, t, species, lines: own.map(([inside, definition]) => `${inside} = ${definition}`) }
    })
    const key = workKey(...plan.flatMap((p) => [p.species, p.t.coefficient, p.t.formula, ...p.lines]))
    const error = host.keep(key, () => {
      for (const { member, t, species, lines } of plan) {
        const coefficient = {
          value: quantity(t.coefficient, `${UNIT.mole} ${speciesUnitName(t.formula, SPECIES_KIND.amount)}`),
          sf: EXACT,
          // r.H2O is written r with H₂O below (r_1.H2O with 1, H₂O).
          symbol: withSubscriptTex(symbolTex(name), formulaTex(t.formula)),
        }
        host.store(species, coefficient)
        if (!t.atoms.size) continue
        // Its own members, as a substance's (substance.ts): .n, its coefficient; .M, .m, and each element's, from that.
        host.store(memberName(species, SUBSTANCE_MEMBER.amount), coefficient)
        for (const line of lines) {
          const worked = host.evaluateLine(line, SHOWN_STEPS.every)
          if (worked.error) return `${name}.${member}: ${worked.error}`
        }
      }
      return undefined
    })
    if (error) return { tex, error }
    // Each reactant's excess and each product's yield, until an amount, mass or yield is set (amounts.ts).
    const amounts = new ReactionAmounts(name, species)
    defined.push(...amounts.defaults(host))
    const keys = [...members.keys()]
    host.change(CHEM_ID, { kind: CHEM_CHANGE.reaction, name, reaction, written, member: keys[0], species } satisfies ChemChange)
    const listed = [...members].map(([member, t]) => `${name}.${member} = ${t.coefficient} mol ${t.formula}`).join(', ')
    return {
      tex,
      info: `${said} Each species' coefficient is an amount of it: ${listed}. A mole ratio is one over another, as in ${name}.${keys.at(-1)} / ${name}.${keys[0]}. `
        + `Each species has a substance's members too, from its coefficient: ${name}.${keys[0]}.M, .n, .m, and each element's.`,
      defines: defined.map((d) => ({ name: d })),
    }
  }
}
