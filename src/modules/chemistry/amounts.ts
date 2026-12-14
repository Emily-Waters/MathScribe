/**
 * What's set on a named reaction's species, and what follows from it: a
 * species' amount or mass (`r.OH.m = 1.0 g`), and a product's percent yield
 * (`r.H2O.py = 80 %`). Each is set once; what's set has to be possible
 * together, or the line setting it is an error.
 *
 *   reactants set  the one giving the least is limiting: each species' `.n` and
 *                  `.m` are what reacts and what's made from it, and a reactant's
 *                  `.excess` is the mass of it left over
 *   products set   with no reactant set, what reacts is what they need: the
 *                  most any of them needs, at its yield
 *   a product's    `.py`, its amount over what could be made (1 until set):
 *   yield          set, its amount follows; its amount set, its yield does
 *
 * A product can't be more than what's set allows (within its last figure), nor
 * its amount and yield set to disagree. What's worked out is worked out by the
 * engine, as a line is, so sig figs, uncertainty and working are the core's.
 */
import {
  EXACT, KEYWORD, MEMBER_DOT, type LineResult, type ModuleHost, PERCENT, SHOWN_STEPS, UNIT, heldName, isQuantity, magnitudeOf, memberName, quantity,
  magnitude, sameDimension, symbolTex, unitParts, withSubscriptTex, workKey, type Quantity, type ShownSteps, type VariableFields,
} from '../../lib/plugin.ts'
import { isSpeciesUnit, SPECIES_KIND, type ReactionTerm } from './chemistry.ts'
import { speciesKey } from './formula.ts'
import { CHEM_CHANGE, type ChemChange } from './changes.ts'
import { CHEM_ID } from './grammar.ts'
import { speciesUnitName } from './species.ts'
import { SUBSTANCE_MEMBER, definitions, setValue } from './substance.ts'

/** A reaction's species' own members, past a substance's: a reactant's excess, and a product's percent yield. */
export const REACTION_MEMBER = { excess: 'excess', yield: 'py' } as const

/** What a species' amount can be set by: its amount, or its mass. */
type SetBy = typeof SUBSTANCE_MEMBER.amount | typeof SUBSTANCE_MEMBER.mass

/** The subscript a value as it was set is typeset with, after the species' and the reaction's: m_{OH,r,0}. */
const AS_SET = 0

/** What a value is held as, as it was set: r__OH__m → held__r__OH__m__set. */
const AS_SET_NAME = 'set'

/** How far apart two worked-out numbers can be and still be the same (floating point's rounding). */
const ROUNDING = 1e-9

/** A reaction's species: its member name, its term in the equation, and whether it reacts. */
export interface ReactionSpecies {
  readonly member: string
  readonly term: ReactionTerm
  readonly reactant: boolean
}

/** An amount or mass as set: what it's set by, its held name, its value and sig figs, its amount (SI), and how far its last figure lets it be out (relative). */
export interface Given {
  readonly by: SetBy
  readonly held: string
  readonly value: Quantity
  readonly sf: number
  readonly amount: number
  readonly spread: number
}

/** A product's yield before anything's set: all of it made, 100 %, exactly. */
const ALL_MADE: VariableFields = { value: 1, sf: EXACT, percent: true }

/** A yield worked out or set, kept as the fraction and shown as a percentage wherever it's shown alone (its hover). Undefined: nothing wrong. */
function asPercent(target: string, host: ModuleHost): undefined {
  host.store(target, { ...host.variable(target)!, percent: true })
  return undefined
}

/** A yield as set: its value, and how far its last figure lets it be out (relative). */
export interface Yield {
  readonly value: number
  readonly spread: number
}

/** How much of the reaction happens (its extent, SI), all reacted, and the species it's from (none: its coefficients, 1 mol of reaction). */
interface Extent {
  readonly extent: number
  readonly basis?: string
}

/** Half a value's last figure, relative to it: 1.0 → 0.05 (none for an exact one). */
function spreadOf(magnitude: number, sf: number): number {
  if (sf === EXACT || magnitude === 0) return 0
  const lastFigure = 10 ** (Math.floor(Math.log10(Math.abs(magnitude))) - sf + 1)
  return lastFigure / 2 / Math.abs(magnitude)
}

/** A worked-out ratio, as a message says it. */
const said = (ratio: number) => ratio.toPrecision(SAID_FIGURES)

/** The sig figs a message gives a worked-out value to, at least. */
const SAID_FIGURES = 3

/** A value as set, `times` as big, as a message says it: in its own unit, but its species' (5.60 g). */
function saidTimes(g: Given, times: number): string {
  const unit = unitParts(g.value).filter((u) => !isSpeciesUnit(u.name)).map((u) => `${u.prefix}${u.name}`).join(' ')
  const figures = Number.isFinite(g.sf) ? Math.max(g.sf, SAID_FIGURES) : SAID_FIGURES
  return `${(magnitude(g.value) * times).toPrecision(figures)} ${unit}`
}

/** A named reaction's species' amounts: what's been set, and every member worked out from it. */
export class ReactionAmounts {
  private readonly name: string
  private readonly species: ReadonlyMap<string, ReactionSpecies>
  private given: ReadonlyMap<string, Given> = new Map()
  private yields: ReadonlyMap<string, Yield> = new Map()

  constructor(name: string, species: ReadonlyMap<string, ReactionSpecies>) {
    this.name = name
    this.species = species
  }

  /** What's set, as a change made it (ChemChange: set through the host, so a line setting one can be kept). */
  replace(given: ReadonlyMap<string, Given>, yields: ReadonlyMap<string, Yield>): void {
    this.given = given
    this.yields = yields
  }

  /** What's set, as text, for the module's keptState: each species' amount or mass as set, and each yield. */
  keptState(): string {
    return JSON.stringify([
      [...this.given].map(([member, g]) => [member, g.by, g.held, saidTimes(g, 1), g.sf, g.amount, g.spread]),
      [...this.yields].map(([member, y]) => [member, y.value, y.spread]),
    ])
  }

  /** A species' (or its member's) inside name: OH → r__OH, [OH, m] → r__OH__m. */
  private at(member: string, own?: string): string {
    const species = memberName(this.name, member)
    return own === undefined ? species : memberName(species, own)
  }

  /** As typed: r.OH.m. */
  private typed(member: string, own: string): string {
    return [this.name, member, own].join(MEMBER_DOT)
  }

  /** Each species' excess and yield before anything's set: none left over, and all of it made. */
  defaults(host: ModuleHost): string[] {
    const defined: string[] = []
    for (const [member, s] of this.species) {
      if (!s.term.atoms.size) continue
      const own = s.reactant ? REACTION_MEMBER.excess : REACTION_MEMBER.yield
      host.store(this.at(member, own), s.reactant ? this.noExcess(s) : ALL_MADE)
      defined.push(this.at(member, own))
    }
    return defined
  }

  /** None of a reactant left over: 0 g of it, exactly. */
  private noExcess(s: ReactionSpecies): VariableFields {
    return { value: quantity(0, `${UNIT.gram} ${speciesUnitName(s.term.formula, SPECIES_KIND.mass)}`), sf: EXACT }
  }

  /**
   * A species' member on a line of its own, if it's one shown its own way: a
   * product's yield, as a percentage. Undefined for the rest (the core's).
   */
  show(member: string, own: string, shown: ShownSteps, host: ModuleHost): LineResult | undefined {
    if (own !== REACTION_MEMBER.yield || !this.species.get(member)?.term.atoms.size || this.species.get(member)?.reactant) return undefined
    return host.evaluateLine(`${this.at(member, own)} ${KEYWORD.to} ${PERCENT}`, shown)
  }

  /** `r.OH.m = 1.0 g`, `r.H2O.py = 80 %`: set, if it can be, and every species' members worked out again. Undefined if it isn't a species. */
  set(member: string, own: string, value: string, shown: ShownSteps, host: ModuleHost): LineResult | undefined {
    const s = this.species.get(member)
    if (!s) return undefined
    const typed = this.typed(member, own)
    if (!s.term.atoms.size) return { tex: '', error: `${typed} can't be set: an electron has only its coefficient, ${this.name}.${member}.` }
    if (own === REACTION_MEMBER.yield && s.reactant) {
      return { tex: '', error: `${typed}: a yield is a product's, and ${s.term.formula} reacts. Set its amount or mass (${this.name}.${member}.n, .m).` }
    }
    if (own === REACTION_MEMBER.yield) return this.setYield(member, value, shown, host)
    if (own === SUBSTANCE_MEMBER.amount || own === SUBSTANCE_MEMBER.mass) return this.setAmount(s, own, value, shown, host)
    return {
      tex: '',
      error: `${typed} can't be set: set a species' amount or mass (${this.name}.${member}.n, .m), or a product's yield (.py); the rest follow from them.`,
    }
  }

  /** `r.OH.m = 1.0 g`: its amount, as set. */
  private setAmount(s: ReactionSpecies, by: SetBy, value: string, shown: ShownSteps, host: ModuleHost): LineResult {
    const { member } = s
    const typed = this.typed(member, by)
    const before = this.given.get(member)
    if (before) {
      const other = before.by === by ? '' : `: ${this.typed(member, before.by)} is, and a species' amount is set once (its mass with it)`
      return { tex: '', error: `${typed} is set already${other}. A reaction's values are each set once.` }
    }
    const target = this.at(member, by)
    const previous = host.variable(target)
    const result = host.evaluateLine(`${target} = ${setValue(value, by, s.term.formula, host)}`, shown)
    if (result.error) return this.undo(target, previous, host, result)
    const set = host.variable(target)!
    const magnitude = magnitudeOf(set.value)
    const alike = previous && isQuantity(set.value) && isQuantity(previous.value) && sameDimension(set.value, previous.value)
    if (!alike || !isQuantity(set.value)) {
      return this.undo(target, previous, host, { ...result, error: `${typed} is ${by === SUBSTANCE_MEMBER.mass ? 'a mass, as 1.0 g' : 'an amount, as 0.10 mol'}.` })
    }
    if (!(magnitude > 0)) return this.undo(target, previous, host, { ...result, error: `${typed} is more than 0.` })
    const amount = by === SUBSTANCE_MEMBER.amount ? magnitude : magnitude / magnitudeOf(host.value(this.at(member, SUBSTANCE_MEMBER.molarMass)))
    const held = heldName(memberName(target, AS_SET_NAME))
    const given = new Map(this.given).set(member, { by, held, value: set.value, sf: set.sf, amount, spread: spreadOf(magnitude, set.sf) })
    const problem = this.problem(given, this.yields)
    if (problem) return this.undo(target, previous, host, { ...result, error: problem })
    host.store(held, { ...set, symbol: withSubscriptTex(symbolTex(target), AS_SET) })
    host.change(CHEM_ID, { kind: CHEM_CHANGE.amounts, name: this.name, given, yields: this.yields } satisfies ChemChange)
    return this.workedOut(result, host)
  }

  /** `r.H2O.py = 80 %`: its yield, as set. */
  private setYield(member: string, value: string, shown: ShownSteps, host: ModuleHost): LineResult {
    const typed = this.typed(member, REACTION_MEMBER.yield)
    if (this.yields.has(member)) return { tex: '', error: `${typed} is set already. A reaction's values are each set once.` }
    const target = this.at(member, REACTION_MEMBER.yield)
    const previous = host.variable(target)
    // (Shown as a percentage, as it's kept: `r.CaO.py = 0.85` is 85 %.)
    const result = host.evaluateLine(`${target} = ${value} ${KEYWORD.to} ${PERCENT}`, shown)
    if (result.error) return this.undo(target, previous, host, result)
    const set = host.variable(target)!
    if (isQuantity(set.value) || typeof set.value !== 'number') return this.undo(target, previous, host, { ...result, error: `${typed} is a number, as 80 % or 0.80.` })
    const spread = spreadOf(set.value, set.sf)
    if (!(set.value > 0) || set.value * (1 - spread) > 1 + ROUNDING) {
      return this.undo(target, previous, host, { ...result, error: `${typed} is more than 0 and at most 100 %: what's made can't be more than the reaction makes.` })
    }
    const yields = new Map(this.yields).set(member, { value: set.value, spread })
    const problem = this.problem(this.given, yields)
    if (problem) return this.undo(target, previous, host, { ...result, error: problem })
    host.change(CHEM_ID, { kind: CHEM_CHANGE.amounts, name: this.name, given: this.given, yields } satisfies ChemChange)
    return this.workedOut(result, host)
  }

  /** A line that set nothing after all: what it set put back as it was, and what's wrong. */
  private undo(target: string, previous: VariableFields | undefined, host: ModuleHost, result: LineResult): LineResult {
    if (previous) host.store(target, { ...previous })
    else host.forget(target)
    return result
  }

  /** How much of the reaction happens, all reacted: from the reactants set (the least), else the products set (the most, at their yields). */
  private extent(given: ReadonlyMap<string, Given>, yields: ReadonlyMap<string, Yield>): Extent {
    const each = (reactant: boolean) => [...given]
      .filter(([member]) => this.species.get(member)!.reactant === reactant)
      .map(([member, g]) => ({ basis: member, extent: g.amount / this.species.get(member)!.term.coefficient / (yields.get(member)?.value ?? 1) }))
    const reactants = each(true)
    if (reactants.length) return reactants.reduce((least, r) => (r.extent < least.extent ? r : least))
    const products = each(false)
    if (products.length) return products.reduce((most, p) => (p.extent > most.extent ? p : most))
    return { extent: 1 }
  }

  /** What's wrong with these set together, if anything: a product more than can be made, or its amount and yield disagreeing. */
  private problem(given: ReadonlyMap<string, Given>, yields: ReadonlyMap<string, Yield>): string | undefined {
    const { extent } = this.extent(given, yields)
    const reactantsSet = [...given.keys()].filter((member) => this.species.get(member)!.reactant)
    const from = reactantsSet.length
      ? reactantsSet.map((member) => this.typed(member, given.get(member)!.by)).join(' and ')
      : 'the other products set'
    for (const [member, g] of given) {
      const s = this.species.get(member)!
      if (s.reactant) continue
      const ratio = g.amount / (s.term.coefficient * extent)
      if (ratio * (1 - g.spread) > 1 + ROUNDING) {
        return `${this.typed(member, g.by)} is more than ${from} can make: at most ${saidTimes(g, 1 / ratio)}.`
      }
      const y = yields.get(member)
      if (y && Math.abs(ratio - y.value) > ratio * g.spread + y.value * y.spread + ROUNDING) {
        return `${this.typed(member, g.by)} and ${this.typed(member, REACTION_MEMBER.yield)} disagree: with ${from}, ${this.typed(member, g.by)} is a yield of ${said(ratio)}.`
      }
    }
    return undefined
  }

  /** Every species' members worked out again from what's set; the line that set one, with what follows from it said. */
  private workedOut(result: LineResult, host: ModuleHost): LineResult {
    const error = this.recompute(host)
    return error ? { ...result, error } : { ...result, info: this.follows() }
  }

  /** What follows from what's set, as the line setting it says. */
  private follows(): string {
    const { basis } = this.extent(this.given, this.yields)
    if (basis === undefined) return `What's made is ${[...this.yields.keys()].map((m) => this.typed(m, REACTION_MEMBER.yield)).join(' and ')} of what the reaction makes.`
    const s = this.species.get(basis)!
    const by = this.typed(basis, this.given.get(basis)!.by)
    if (s.reactant) {
      return `${s.term.formula} is the limiting reactant: what reacts and what's made follow from ${by}, and each reactant's .excess is what's left of it.`
    }
    return `What reacts follows from ${by}${this.yields.has(basis) ? ` at its yield, ${this.typed(basis, REACTION_MEMBER.yield)}` : ''}.`
  }

  /** Every species' amount, mass, excess or yield, and its elements', worked out from what's set. */
  private recompute(host: ModuleHost): string | undefined {
    const { basis } = this.extent(this.given, this.yields)
    // Its lines follow from the species, the basis, what's set (by and held) and which yields are: kept by those, and what they read.
    const key = workKey(
      this.name, basis ?? '',
      ...[...this.species.values()].flatMap((s) => [s.member, s.term.coefficient, s.term.formula, String(s.reactant)]),
      ...[...this.given].flatMap(([member, g]) => [member, g.by, g.held]),
      ...this.yields.keys(),
    )
    return host.keep(key, () => this.worked(basis, host))
  }

  /** {@link recompute}'s lines, from the basis. */
  private worked(basis: string | undefined, host: ModuleHost): string | undefined {
    const line = (target: string, expression: string) => host.evaluateLine(`${target} = ${expression}`, SHOWN_STEPS.every).error
    const n = (member: string) => this.at(member, SUBSTANCE_MEMBER.amount)
    const coefficient = (member: string) => this.at(member)
    /** A species' amount if all of it reacted (a product's, at its full yield), from the basis's. */
    const full = (member: string): string => {
      if (basis === undefined) return coefficient(member)
      const all = this.species.get(basis)!.reactant || !this.yields.has(basis) ? n(basis) : `${n(basis)} / ${this.at(basis, REACTION_MEMBER.yield)}`
      return member === basis ? all : `(${all}) * ${coefficient(member)} / ${coefficient(basis)}`
    }
    const order = basis === undefined ? [...this.species.keys()] : [basis, ...[...this.species.keys()].filter((m) => m !== basis)]
    for (const member of order) {
      const s = this.species.get(member)!
      if (!s.term.atoms.size) continue
      const given = this.given.get(member)
      // As set, if all of it is what it has: the basis, or a product.
      const asSet = given && (member === basis || !s.reactant) ? given : undefined
      const keep: string[] = [this.at(member, SUBSTANCE_MEMBER.molarMass)]
      let error: string | undefined
      if (asSet) {
        host.store(this.at(member, asSet.by), { ...host.variable(asSet.held)!, symbol: undefined })
        keep.push(this.at(member, asSet.by))
        if (asSet.by === SUBSTANCE_MEMBER.mass) error = line(n(member), `${this.at(member, SUBSTANCE_MEMBER.mass)} / ${this.at(member, SUBSTANCE_MEMBER.molarMass)}`)
      } else if (!s.reactant && this.yields.has(member)) {
        error = line(n(member), `${this.at(member, REACTION_MEMBER.yield)} * ${full(member)}`)
      } else {
        error = line(n(member), full(member))
      }
      if (error) return `${this.name}.${member}: ${error}`
      for (const [inside, definition] of definitions(this.at(member), { formula: speciesKey(s.term.formula), atoms: s.term.atoms })) {
        if (keep.includes(inside)) continue
        error = line(inside, definition)
        if (error) return `${this.name}.${member}: ${error}`
      }
      error = s.reactant ? this.excess(s, given, host, line) : this.yieldOf(s, given, full(member), host, line)
      if (error) return `${this.name}.${member}: ${error}`
    }
    return undefined
  }

  /** A reactant's excess: what's left of it, as set, once what reacts has; none if it isn't set. */
  private excess(s: ReactionSpecies, given: Given | undefined, host: ModuleHost, line: (target: string, expression: string) => string | undefined) {
    const target = this.at(s.member, REACTION_MEMBER.excess)
    if (!given) {
      host.store(target, this.noExcess(s))
      return undefined
    }
    const left = given.by === SUBSTANCE_MEMBER.mass
      ? `${given.held} - ${this.at(s.member, SUBSTANCE_MEMBER.mass)}`
      : `(${given.held} - ${this.at(s.member, SUBSTANCE_MEMBER.amount)}) * ${this.at(s.member, SUBSTANCE_MEMBER.molarMass)}`
    return line(target, left)
  }

  /** A product's yield: as set, or its amount over what could be made (all of it, if neither's set). */
  private yieldOf(s: ReactionSpecies, given: Given | undefined, full: string, host: ModuleHost, line: (target: string, expression: string) => string | undefined) {
    if (this.yields.has(s.member)) return undefined
    const target = this.at(s.member, REACTION_MEMBER.yield)
    if (!given) {
      host.store(target, ALL_MADE)
      return undefined
    }
    return line(target, `${this.at(s.member, SUBSTANCE_MEMBER.amount)} / (${full})`) ?? asPercent(target, host)
  }
}
