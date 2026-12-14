/**
 * A substance, `H2SO4 = @chem.substance({H2SO4})`: a formula, and an amount
 * of it, whose members are what follows from the two.
 *
 *   H2SO4.M        its molar mass, the sum of its elements': 2 M_H + M_S + 4 M_O
 *   H2SO4.n        its amount: 1 mol, until one is set
 *   H2SO4.m        its mass, n × M
 *   H2SO4.H.n      an element's amount in it: 2 mol H for each mol of it
 *   H2SO4.H.m      that element's mass, H.n × H.M
 *   H2SO4.H.M      the element's molar mass
 *   H2SO4.H.w      the element's mass fraction, H.m / m
 *
 * Any amount or mass can be set (`H2SO4.n = 2.00 mol`, `H2SO4.m = 5.00 g`,
 * `H2SO4.H.m = 0.10 g`): the substance's amount follows from it, and every
 * member from that, from that line on (a sheet is read top to bottom, as a
 * variable assigned again is). A member on a line of its own shows how it's
 * worked out, back to what was set.
 *
 * Members are variables under the substance's name (H2SO4__H__n), worked out
 * by lines the module writes for the engine, so sig figs, uncertainty and
 * species units are the core's, as on any line.
 */
import {
  SHOWN_STEPS, expandDots, type FormLine, builtinName, isBuiltinPart, isToken, lexExpression, LINE_STAGE, LineForm, type LineResult, isQuantity,
  MEMBER_DOT, memberName, memberPath, type ModuleHost, NODE_KIND, NUMBER, SIGIL, UNIT, unitParts, ASSIGN, ROUND_BRACKETS, regex, src,
  TOKEN_KIND, textOf, type Part, saidParts, workKey,
} from '../../lib/plugin.ts'
import { CHEM_ID, CHEM_TOKEN } from './grammar.ts'
import { CHEM_CHANGE, type ChemChange } from './changes.ts'
import { formulaTex, isSpeciesUnit, molarMassSum } from './chemistry.ts'
import { readTerm, type AtomCounts } from './formula.ts'
import { CHEM_FUNCTION, CHEM_NAMESPACE, SPECIES_BRACES, SPECIES_FUNCTION } from './syntax.ts'
import type { ElementSymbol } from './elements.ts'

/** A substance's own members: its amount, mass and molar mass. */
export const SUBSTANCE_MEMBER = { amount: 'n', mass: 'm', molarMass: 'M' } as const
/** Each of its elements' members: the element's amount and mass in it, its molar mass, and its mass fraction. */
export const ELEMENT_MEMBER = { amount: 'n', mass: 'm', molarMass: 'M', massFraction: 'w' } as const

/** The amount a substance has until one is set: 1 mol, exact. */
const DEFAULT_AMOUNT = '1'


/** The call that makes a substance, as typed: `@chem.substance`. */
const SUBSTANCE_CALL = `${SIGIL}${CHEM_NAMESPACE}${MEMBER_DOT}${CHEM_FUNCTION.substance}`

/** Whether a part is the token `text`. */
const isText = (p: Part | undefined, text: string) => !!p && isToken(p) && p.text === text

/**
 * A substance's definition, read from its line's parts: a name node of a plain
 * name, its `=`, and a call of `@chem.substance` ending in its `)` and nothing
 * else: the name, and its formula if what's in the call's brackets is one, in
 * braces. (A formula with a bracket of its own not closed, `{Ca(OH2}`, leaves
 * the lexer's call open, though its `)` is there: still the definition, whose
 * formula then says what's wrong with it.)
 */
function substanceDefinitionOf(parts: readonly Part[]): { name: string; written?: string } | undefined {
  const top = saidParts(parts)
  if (top.length !== 3) return undefined
  const [target, assign, call] = top
  if (isToken(target) || target.kind !== NODE_KIND.assigned || target.parts.length !== 1 || !isToken(target.parts[0])) return undefined
  if (!isText(assign, ASSIGN) || isToken(call) || (call.kind !== NODE_KIND.call && call.kind !== NODE_KIND.openCall)) return undefined
  const [callee] = call.parts
  if (!isBuiltinPart(callee) || builtinName(callee) !== SUBSTANCE_CALL) return undefined
  if (!isText(call.parts[1], ROUND_BRACKETS.open) || !isText(call.parts.at(-1), ROUND_BRACKETS.close)) return undefined
  const inside = saidParts(call.parts.slice(2, -1))
  const [formula] = inside
  const written = inside.length === 1 && isToken(formula) && formula.t === CHEM_TOKEN.species ? formula.text.slice(1, -1) : undefined
  return { name: target.parts[0].text, written }
}

/** A chain of one or two members on a plain name, `H2SO4.m`, `H2SO4.H.n`: the name and its path; undefined if it isn't one. */
function memberChainOf(part: Part): { name: string; path: string[] } | undefined {
  if (isToken(part)) return undefined
  const path: string[] = []
  let at: Part = part
  while (!isToken(at) && at.kind === NODE_KIND.member) {
    if (at.parts.length !== 3) return undefined
    const [of, dot, member]: readonly Part[] = at.parts
    if (!isText(dot, MEMBER_DOT) || !isToken(member) || member.t !== TOKEN_KIND.word) return undefined
    path.unshift(member.text)
    at = of
  }
  if (!isToken(at) || at.t !== TOKEN_KIND.word || path.length < 1 || path.length > 2) return undefined
  return { name: at.text, path }
}

/**
 * A substance's member's line, read from its parts: the member on its own,
 * `H2SO4.m`, or set, `H2SO4.H.m = 0.10 g`: the substance, the member's path,
 * and what it's set to, as typed.
 */
export function memberLineOf(parts: readonly Part[]): { name: string; path: string[]; value?: string } | undefined {
  const [line, assign] = saidParts(parts)
  if (!line) return undefined
  if (!assign) return memberChainOf(line)
  // (Set: the member the line assigns, with no settings, `H2SO4.H.m = …`.)
  if (isToken(line) || line.kind !== NODE_KIND.assigned || line.parts.length !== 1 || !isText(assign, ASSIGN)) return undefined
  const chain = memberChainOf(line.parts[0])
  if (!chain) return undefined
  const value = parts.slice(parts.indexOf(assign) + 1).map(textOf).join('').trim()
  return value ? { ...chain, value } : chain
}

/** A plain number, which a set amount or mass is read as mol or g of. */
const PLAIN_NUMBER = regex(src`^${NUMBER}$`)

/** The unit a set value with none is read in: mol for an amount, g for a mass. */
const UNIT_OF = { [SUBSTANCE_MEMBER.amount]: UNIT.mole, [SUBSTANCE_MEMBER.mass]: 'g' } as Record<string, string>

/** A substance, as defined: its formula, and its atoms. */
export interface Substance {
  readonly formula: string
  readonly atoms: AtomCounts
}

/** The sheet's substances, by name. */
export class Substances {
  private readonly byName = new Map<string, Substance>()

  /** The substances made, as text, for the module's keptState: each name and formula. */
  keptState(): string {
    return JSON.stringify([...this.byName].map(([name, s]) => [name, s.formula]))
  }

  define(name: string, s: Substance): void {
    this.byName.set(name, s)
  }

  /** A substance by name, if it's one here (defined, and its members in scope). */
  get(name: string, host: ModuleHost): Substance | undefined {
    const s = this.byName.get(name)
    return s && host.has(memberName(name, SUBSTANCE_MEMBER.molarMass)) ? s : undefined
  }

  /** A substance in text, `{{alum}}`: its formula. */
  inlineTex(name: string, host: ModuleHost): string | undefined {
    const s = this.get(name, host)
    return s && formulaTex(s.formula)
  }
}

/** A member's inside name: H2SO4, [H, n] → H2SO4__H__n. */
const inside = (name: string, ...path: string[]) => memberPath(name, path)

/**
 * What each member is worked out from, as the engine reads it (but its amount,
 * `.n`, which is set): a substance's, and a reaction's species' (reaction.ts).
 */
export function definitions(name: string, s: Substance): Map<string, string> {
  const n = inside(name, SUBSTANCE_MEMBER.amount)
  const m = inside(name, SUBSTANCE_MEMBER.mass)
  const M = inside(name, SUBSTANCE_MEMBER.molarMass)
  const out = new Map<string, string>([
    // It's a molar mass of the substance: a mass of it per amount of it, g H2SO4 / mol H2SO4.
    [M, `${SPECIES_FUNCTION.quiet}(${molarMassSum(s.atoms)}, "${s.formula}")`],
    [m, `${n} * ${M}`],
  ])
  for (const [element, count] of s.atoms) {
    const at = (member: string) => inside(name, element, member)
    out.set(at(ELEMENT_MEMBER.molarMass), `${SIGIL}${[CHEM_NAMESPACE, CHEM_FUNCTION.molarMass, element].join(MEMBER_DOT)}`)
    // (Its count, as a mole ratio: 2 mol H for each mol of H2SO4.)
    out.set(at(ELEMENT_MEMBER.amount), `${n} * (${ratio(element, count, s.formula)})`)
    out.set(at(ELEMENT_MEMBER.mass), `${at(ELEMENT_MEMBER.amount)} * ${at(ELEMENT_MEMBER.molarMass)}`)
    out.set(at(ELEMENT_MEMBER.massFraction), `${SPECIES_FUNCTION.plain}(${at(ELEMENT_MEMBER.mass)}) / ${SPECIES_FUNCTION.plain}(${m})`)
  }
  return out
}

/** An element's count in a substance, as a mole ratio: `2 mol {H} / 1 mol {H2SO4}`. */
const ratio = (element: ElementSymbol, count: number, formula: string) =>
  `${count} ${UNIT.mole} {${element}} / 1 ${UNIT.mole} {${formula}}`

/**
 * A value as set, with the unit it's read in if it has none, and the species
 * it's of: `5.00` → 5.00 g {H2SO4}, `5.00 g` → 5.00 g {H2SO4} (the species
 * after its unit), `m_1 / 2` → (m_1 / 2) {H2SO4}.
 */
export function setValue(value: string, member: string, species: string, host: ModuleHost): string {
  if (PLAIN_NUMBER.test(value)) return `${value} ${UNIT_OF[member]} {${species}}`
  // (Already of a species, `5.00 g {H2SO4}`, or worked out as one, `H2.n * r.H2O / r.H2`: as written.)
  if (hasSpecies(value, host)) return value
  const parts = lexExpression(value)
  const quantity = parts.length === 1 && !isToken(parts[0]) && parts[0].kind === NODE_KIND.quantity
  return quantity ? `${value} {${species}}` : `(${value}) {${species}}`
}

/** Whether a value, as typed, is of a species already (if it can be worked out here: otherwise its line explains it). */
function hasSpecies(value: string, host: ModuleHost): boolean {
  if (value.includes(SPECIES_BRACES.open)) return true
  try {
    const v = host.evaluateExpression(expandDots(value))
    return isQuantity(v) && unitParts(v).some((u) => isSpeciesUnit(u.name))
  } catch {
    return false
  }
}

/**
 * The line form for substances: their definitions, a member set, and a member
 * on its own (shown with how it's worked out).
 */
export class SubstanceForm extends LineForm {
  override readonly assignsNamespace = true
  /** (As written: `@chem.substance` isn't a namespace's member to read, nor are its members inside names yet.) */
  override readonly stage = LINE_STAGE.raw
  private readonly substances: Substances

  constructor(substances: Substances) {
    super()
    this.substances = substances
  }

  /** (What it holds is in the module's keptState: a line it works out can be kept between runs.) */
  override readonly keepable = true

  /** A substance in text, `{{alum}}`: its formula. */
  override inlineTex(name: string, host: ModuleHost): string | undefined {
    return this.substances.inlineTex(name, host)
  }

  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    // (Its parts read only for a line with a substance's call, or a member, in it at all.)
    if (!line.text.includes(MEMBER_DOT)) return undefined
    const definition = substanceDefinitionOf(line.parts)
    const member = definition ? undefined : memberLineOf(line.parts)
    if (definition) return this.define(definition.name, definition.written, line, host)
    if (!member) return undefined
    const s = this.substances.get(member.name, host)
    if (!s) return undefined
    return member.value ? this.set(member.name, s, member.path, member.value, line, host) : this.show(member.name, s, member.path, line, host)
  }

  /** `H2SO4 = @chem.substance({H2SO4})`: its molar mass worked out, an amount of 1 mol, and every member. (`written`: its formula, if what's in its brackets is one, in braces.) */
  private define(name: string, written: string | undefined, line: FormLine, host: ModuleHost): LineResult {
    // (The call alone, as it's written on its line or read inline, `@chem.substance({H2O}).M`.)
    if (written === undefined) return { tex: '', error: `A substance is one formula, in braces: ${SUBSTANCE_CALL}({H2SO4}).` }
    const { coefficient, formula } = readTerm(written.trim())
    const tex = formulaTex(written)
    if (coefficient) return { tex, error: `A substance is one formula, without a count: ${SUBSTANCE_CALL}({${formula.written}}).` }
    const { atoms } = formula
    if ('error' in atoms) return { tex, error: atoms.error }
    const s: Substance = { formula: formula.key, atoms }
    host.change(CHEM_ID, { kind: CHEM_CHANGE.substance, name, substance: s } satisfies ChemChange)
    const defs = definitions(name, s)
    const M = inside(name, SUBSTANCE_MEMBER.molarMass)
    const shown = host.evaluateLine(`${M} = ${defs.get(M)}`, line.shown)
    if (shown.error) return { tex, error: shown.error }
    const error = this.amountAndMembers(name, s, `${DEFAULT_AMOUNT} ${UNIT.mole} {${s.formula}}`, host, [M])
    const elements = [...atoms.keys()]
    return {
      tex: `${formulaTex(s.formula)}:\\quad ${shown.tex}`,
      error,
      info: `${name} is 1 mol of ${s.formula} until its amount is set (${name}.n = …, or ${name}.m = …). `
        + `Its members: ${name}.M, .n, .m, and each element's, as ${name}.${elements[0]}.n, .m, .M and .w (its mass fraction).`,
      defines: [...defs.keys(), inside(name, SUBSTANCE_MEMBER.amount)].map((d) => ({ name: d })),
    }
  }

  /** `H2SO4.m = 5.00 g`: that member as set, the substance's amount from it, and every other member from that. */
  private set(name: string, s: Substance, path: string[], value: string, line: FormLine, host: ModuleHost): LineResult {
    const [first, second] = path
    const element = second === undefined ? undefined : first as ElementSymbol
    const member = second ?? first
    const settable = member === SUBSTANCE_MEMBER.amount || member === SUBSTANCE_MEMBER.mass
    if (!settable || (element !== undefined && !s.atoms.has(element))) {
      return { tex: '', error: this.unknownMember(name, s, path, true) }
    }
    const target = inside(name, ...path)
    const shown = host.evaluateLine(`${target} = ${setValue(value, member, element ?? s.formula, host)}`, line.shown)
    if (shown.error) return shown
    // The substance's amount, from what was set.
    const n = inside(name, SUBSTANCE_MEMBER.amount)
    let amount: string | undefined
    if (element === undefined) amount = member === SUBSTANCE_MEMBER.mass ? `${target} / ${inside(name, SUBSTANCE_MEMBER.molarMass)}` : undefined
    else {
      const elementAmount = member === SUBSTANCE_MEMBER.mass ? `${target} / ${inside(name, element, ELEMENT_MEMBER.molarMass)}` : target
      amount = `(${elementAmount}) / (${ratio(element, s.atoms.get(element)!, s.formula)})`
    }
    const error = this.amountAndMembers(name, s, amount, host, [target, n])
    return { ...shown, error }
  }

  /** `H2SO4.m` on its own: how it's worked out, `m = n × M = …`. (Its amount, as set, is shown as any variable is.) */
  private show(name: string, s: Substance, path: string[], line: FormLine, host: ModuleHost): LineResult | undefined {
    const target = inside(name, ...path)
    const definition = definitions(name, s).get(target)
    if (definition === undefined) {
      if (target === inside(name, SUBSTANCE_MEMBER.amount)) return undefined
      return { tex: '', error: this.unknownMember(name, s, path, false) }
    }
    return host.evaluateLine(`${target} = ${definition}`, line.shown)
  }

  /**
   * The substance's amount from `amount` (if given), then every other member from
   * it: lines that follow from its name, formula and these alone, so kept by them
   * and what they read.
   */
  private amountAndMembers(name: string, s: Substance, amount: string | undefined, host: ModuleHost, keep: string[]): string | undefined {
    return host.keep(workKey(name, s.formula, amount ?? '', ...keep), () =>
      (amount ? this.setAmount(name, amount, host) : undefined) ?? this.recompute(name, s, host, keep))
  }

  /** The substance's amount, worked out from `amount` (an expression of its members, or a value). */
  private setAmount(name: string, amount: string, host: ModuleHost): string | undefined {
    const result = host.evaluateLine(`${inside(name, SUBSTANCE_MEMBER.amount)} = ${amount}`, SHOWN_STEPS.every)
    return result.error ? `${name}.n: ${result.error}` : undefined
  }

  /** Every member worked out again from the substance's amount (but those in `keep`, set already). */
  private recompute(name: string, s: Substance, host: ModuleHost, keep: string[]): string | undefined {
    for (const [member, definition] of definitions(name, s)) {
      if (keep.includes(member)) continue
      const result = host.evaluateLine(`${member} = ${definition}`, SHOWN_STEPS.every)
      if (result.error) return result.error
    }
    return undefined
  }

  /** What a substance's members are, for a member it doesn't have (or one that can't be set). */
  private unknownMember(name: string, s: Substance, path: string[], setting: boolean): string {
    const element = [...s.atoms.keys()][0]
    const typed = `${name}${MEMBER_DOT}${path.join(MEMBER_DOT)}`
    if (setting) {
      return `${typed} can't be set: set ${name}'s amount or mass (${name}.n, ${name}.m), or an element's (${name}.${element}.n, ${name}.${element}.m); `
        + 'the rest follow from it.'
    }
    return `${typed} isn't one of ${name}'s members: ${name}.M, .n, .m, and each element's, as ${name}.${element}.n, .m, .M and .w.`
  }
}
