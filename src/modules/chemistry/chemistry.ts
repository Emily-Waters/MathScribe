/**
 * Chemistry: formulas, written as MathScribe writes them, and species as part
 * of a unit.
 *
 * A formula goes in single braces, in text, headings, titles, notes and
 * display names, and on a line of its own as a reaction:
 *
 *   > The {Na^+} concentration was {{c_Na}}.       ({{…}}, two braces, is a value)
 *   {OH^-(aq) + H3O^+(aq) -> 2 H2O(l)}
 *
 * Inside: counts as digits (H2O), a charge after ^ (Ca^2+, OH^-; Na+ too), a
 * state in brackets ((aq)), a coefficient before (2 H2O), arrows (->, <=>), a
 * hydrate's dot as * (CuSO4*5H2O). It's drawn with mhchem (\ce{…}), whose
 * notation this is, so LaTeX and Word get proper chemistry.
 *
 * After a unit, a formula is the species the amount is of: `2.0 mol {EDTA}`,
 * `0.100 M {NaOH}`, `5.00 g {NaOH}`. Each species is a unit of its own (see
 * speciesUnit), so mol EDTA ÷ mol EDTA cancels, `(1 mol {X}) / (1 mol {EDTA})`
 * is a mole ratio, and adding mol Na⁺ to mol Cl⁻ is an error, as adding metres
 * to seconds is.
 *
 * A substance's molar mass, `X.M` for `X = @chem.substance({CuSO4*5H2O})`, is
 * the sum of its elements' (see formula.ts, and elements.ts): `@chem.mm.Na`,
 * the module's own constants.
 */
import { type ElementSymbol } from './elements.ts'
import { addAtoms, readFormula, readTerm, speciesKey, type AtomCounts } from './formula.ts'
import { ExplainedError, MEMBER_DOT, isTokenOf, oneOf, regex, rewriteParts, SIGIL, src, TEX_GROUP, token, type Part, type Shown } from '../../lib/plugin.ts'
import { CHEM_TOKEN } from './grammar.ts'
import {
  AFTER_A_NAME, BETWEEN_SPECIES, CE_COMMAND, CHEM_FUNCTION, CHEM_NAMESPACE, COUNT, ELECTRON, FORMULA_MARK, FORMULA_SPACE,
  FORMULA_SUBSCRIPT, REACTION_ARROW, SPECIES_BRACES, SUM_ARROW, SPECIES_DISPLAY, SPECIES_DISPLAYS, SPECIES_FUNCTION, type SpeciesDisplay,
} from './syntax.ts'

/** A formula as LaTeX, drawn by mhchem: `Ca^2+` → \ce{Ca^2+}. */
export const formulaTex = (formula: string) => `${CE_COMMAND}${TEX_GROUP.open}${formula.trim()}${TEX_GROUP.close}`

/** Whether a subscript in words is a formula (see FORMULA_SUBSCRIPT). */
export const isFormulaSubscript = (subscript: string) => FORMULA_SUBSCRIPT.test(subscript.trim())

/**
 * Whether a subscript of a variable's name is a formula: two or more
 * characters of element symbols and counts (`n_H2`, `n_H2O`, `c_NaCl`, `m_Na`),
 * which read as a formula (readFormula) with nothing wrong.
 * A single letter (`F_N`, `T_C`) or labels that aren't elements (`v_AB`) stay
 * as the physics they usually are.
 */
export function isNameFormula(subscript: string): boolean {
  return subscript.length >= 2 && !('error' in readFormula(subscript).atoms)
}

/**
 * A formula in text, `{Na^+}`, as text to draw: inline maths, ${\ce{Na^+}}$, or
 * a species' name shown as the word. (Braced, so a subscript put after it, a
 * display name's `Count of {CuSO4}` as a series' member, goes on the whole
 * formula: LaTeX won't take one straight after the subscript a formula can end
 * in.)
 */
export function formulaText(typed: string, shown: Shown): string {
  const inside = typed.slice(SPECIES_BRACES.open.length, -SPECIES_BRACES.close.length)
  // A species' name on its own is shown as its declaration (or the line) says: as the word, or its formula.
  const names = speciesNamesWhere(shown)
  const named = names?.named(inside.trim())
  if (named && displayWhere(shown, named) === SPECIES_DISPLAY.name) return named.name
  return `$${TEX_GROUP.open}${formulaTex(names?.expandFormula(inside) ?? inside)}${TEX_GROUP.close}$`
}

/** Whether LaTeX uses a formula (so a LaTeX document needs mhchem). */
export const usesFormulas = (tex: string) => tex.includes(`${CE_COMMAND}${TEX_GROUP.open}`)

// ---------------------------------------------------------------------------
// Species as units
// ---------------------------------------------------------------------------

/**
 * What a species qualifies: an amount of it (mol, M) or a mass of it (g, g/L).
 * Each formula has a unit of each kind, so a molar mass, g H2O / mol H2O,
 * doesn't cancel to g/mol: a mass of H2O over an amount of H2O.
 */
export const SPECIES_KIND = { amount: 'amount', mass: 'mass' } as const
export type SpeciesKind = (typeof SPECIES_KIND)[keyof typeof SPECIES_KIND]
export const SPECIES_KINDS: readonly SpeciesKind[] = Object.values(SPECIES_KIND)

/** The start of each kind of species unit's name (mathjs's unit names are letters): amountofa, massofa. */
const SPECIES_UNIT_PREFIX: Record<SpeciesKind, string> = { amount: 'amountof', mass: 'massof' }

/** Something wrong with a value's species, explained as it should be shown. */
export class SpeciesError extends ExplainedError {}

/** A species unit: the formula it's of, and what it qualifies. */
export interface SpeciesUnit {
  formula: string
  kind: SpeciesKind
}

/** Each species unit's name by its kind and formula, and back. */
const unitByFormula: Record<SpeciesKind, Map<string, string>> = { amount: new Map(), mass: new Map() }
const speciesByUnit = new Map<string, SpeciesUnit>()

/** Letters for the nth species unit: a, b, …, z, aa, ab, … */
function letters(n: number): string {
  let s = ''
  for (let k = n + 1; k > 0; k = Math.floor((k - 1) / 26)) s = String.fromCharCode(97 + ((k - 1) % 26)) + s
  return s
}

/**
 * The unit a species is measured in, by what it qualifies and its formula;
 * and whether it's new, so the caller creates it in mathjs.
 */
export function speciesUnit(formula: string, kind: SpeciesKind): { name: string; isNew: boolean } {
  const key = speciesKey(formula)
  const known = unitByFormula[kind].get(key)
  if (known) return { name: known, isNew: false }
  const name = `${SPECIES_UNIT_PREFIX[kind]}${letters(unitByFormula[kind].size)}`
  unitByFormula[kind].set(key, name)
  speciesByUnit.set(name, { formula: key, kind })
  return { name, isNew: true }
}

/** The species a unit stands for: its formula and kind (undefined if it isn't one). */
export const speciesOf = (unitName: string): SpeciesUnit | undefined => speciesByUnit.get(unitName)

/** The formula a species unit stands for (undefined if it isn't one). */
export const formulaOf = (unitName: string): string | undefined => speciesByUnit.get(unitName)?.formula

/** Whether a unit's name is a species'. */
export const isSpeciesUnit = (unitName: string) => speciesByUnit.has(unitName)

/**
 * Which kinds a species qualifies, and how many times, in a value whose unit has
 * these powers of mass and of amount: `{H2O}` on g is a mass of H2O; on mol or M,
 * an amount; on g/mol, a molar mass (a mass of H2O per amount of H2O); on g/L, a
 * mass concentration. A unit with neither (`5.0 m {H2O}`) can't be of a species.
 *
 *   unit's mass, amount powers   →   the species' mass, amount powers
 */
export function speciesPowers(massPower: number, amountPower: number): Record<SpeciesKind, number> | null {
  if (!massPower && !amountPower) return null
  return { mass: massPower, amount: amountPower }
}

// ---------------------------------------------------------------------------
// Molar mass from a formula: a substance's, `X.M`
// ---------------------------------------------------------------------------

/**
 * A compound's molar mass as a sum of its elements' (`@chem.mm.Ca + 2 * @chem.mm.O + 2 * @chem.mm.H`),
 * in brackets, for the engine to work out: so the sum is shown as working, and
 * the sig figs follow from the atomic weights by the addition rule.
 */
export function molarMassSum(atoms: AtomCounts): string {
  const term = ([symbol, n]: [ElementSymbol, number]) => {
    // Each element's molar mass is of the element (@chem.mm.Na); in a compound's, they're
    // added as plain molar masses, and the sum is given the compound's species.
    const element = `${SIGIL}${[CHEM_NAMESPACE, CHEM_FUNCTION.molarMass, symbol].join(MEMBER_DOT)}`
    return `${SPECIES_FUNCTION.plain}(${n === 1 ? element : `${n} * ${element}`})`
  }
  return `(${[...atoms].map(term).join(' + ')})`
}

// ---------------------------------------------------------------------------
// Reactions: `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`
// ---------------------------------------------------------------------------

/** One species of a reaction, with its coefficient. */
export interface ReactionTerm {
  /** How many of it, from the balanced equation (1 if none is written). */
  coefficient: number
  /** Its formula, as its species is known (with its charge and state, as written). */
  formula: string
  atoms: AtomCounts
  /** Its charge: Na^+ is 1, SO4^2- is −2. */
  charge: number
}

/** A reaction: what reacts, and what it makes. */
export interface Reaction {
  reactants: ReactionTerm[]
  products: ReactionTerm[]
}

/** A coefficient's value: `2` → 2, `1/2` → 0.5. */
function coefficientValue(text: string): number {
  const [top, bottom] = text.split(FORMULA_MARK.fraction).map(Number)
  return bottom ? top / bottom : top
}

/**
 * A reaction as written, `2 H2 + O2 -> 2 H2O`, read into its species and their
 * coefficients. A number in front of a species is its coefficient, unless the
 * species as written is a named one's formula (`isNamed`): a name in the
 * reaction is its formula by now, and dietzeite's 7Ca(IO3)2*8CaCrO4 starts
 * with a count of its own.
 */
export function parseReaction(text: string, isNamed: (formula: string) => boolean = () => false): Reaction | { error: string } {
  const sides = text.split(REACTION_ARROW)
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) {
    return { error: `{${text.trim()}} isn't a reaction: write what reacts, an arrow, and what it makes, as in {2 H2 + O2 -> 2 H2O}.` }
  }
  const side = (part: string): ReactionTerm[] | { error: string } => {
    const terms: ReactionTerm[] = []
    for (const written of part.trim().split(BETWEEN_SPECIES)) {
      const { coefficient, formula } = isNamed(written) ? { coefficient: undefined, formula: readFormula(written) } : readTerm(written, true)
      // An electron, in a half-reaction: no atoms, a charge of −1.
      const atoms: AtomCounts | { error: string } = formula.isElectron ? new Map() : formula.atoms
      if ('error' in atoms) return atoms
      terms.push({ coefficient: coefficient ? coefficientValue(coefficient) : 1, formula: formula.key, atoms, charge: formula.charge })
    }
    return terms
  }
  const reactants = side(sides[0])
  if ('error' in reactants) return reactants
  const products = side(sides[1])
  if ('error' in products) return products
  return { reactants, products }
}

/** Each element's atoms on one side of a reaction, coefficients included. */
function atomsOnSide(terms: ReactionTerm[]): AtomCounts {
  const out: AtomCounts = new Map()
  for (const t of terms) addAtoms(out, t.atoms, t.coefficient)
  return out
}

/** A number of atoms, or a charge, as it's shown: whole numbers as they are, others to a few places. */
const countText = (n: number) => String(Number(n.toPrecision(6)))

/**
 * What doesn't balance in a reaction, or undefined if it balances: each
 * element's atoms, and the total charge, the same on both sides.
 */
export function reactionImbalance(r: Reaction): string | undefined {
  const left = atomsOnSide(r.reactants)
  const right = atomsOnSide(r.products)
  const problems: string[] = []
  for (const symbol of new Set([...left.keys(), ...right.keys()])) {
    const a = left.get(symbol) ?? 0
    const b = right.get(symbol) ?? 0
    if (Math.abs(a - b) > BALANCE_TOLERANCE) problems.push(`${symbol} has ${countText(a)} on the left and ${countText(b)} on the right`)
  }
  const charge = (terms: ReactionTerm[]) => terms.reduce((sum, t) => sum + t.coefficient * t.charge, 0)
  const [qa, qb] = [charge(r.reactants), charge(r.products)]
  if (Math.abs(qa - qb) > BALANCE_TOLERANCE) problems.push(`the charge is ${countText(qa)} on the left and ${countText(qb)} on the right`)
  return problems.length ? `It isn't balanced: ${problems.join('; ')}.` : undefined
}

/** How far apart two counts can be and still balance (fractional coefficients, 1/2 O2). */
const BALANCE_TOLERANCE = 1e-9

/** One reaction in a sum of them, and how many times it's taken: −1 is it reversed. */
export interface ReactionInSum {
  reaction: Reaction
  times: number
}

/**
 * Reactions added up, as in Hess's law: each species' coefficients, a product's
 * counted for and a reactant's against, and what's on both sides cancels
 * (an intermediate, or the electrons of two half-reactions). What's left over
 * is the overall reaction; balanced reactions add up to a balanced one.
 */
export function sumReactions(sum: readonly ReactionInSum[]): Reaction | { error: string } {
  const net = new Map<string, ReactionTerm>()
  for (const { reaction, times } of sum) {
    for (const [terms, sign] of [[reaction.reactants, -1], [reaction.products, 1]] as const) {
      for (const t of terms) {
        const soFar = net.get(t.formula)?.coefficient ?? 0
        net.set(t.formula, { ...t, coefficient: soFar + sign * times * t.coefficient })
      }
    }
  }
  const left = [...net.values()].filter((t) => t.coefficient < -BALANCE_TOLERANCE).map((t) => ({ ...t, coefficient: -t.coefficient }))
  const right = [...net.values()].filter((t) => t.coefficient > BALANCE_TOLERANCE)
  if (!left.length || !right.length) return { error: 'Everything cancels on one side: there\'s no overall reaction left. Check which way round each reaction is taken.' }
  return { reactants: left, products: right }
}

/** The largest bottom a coefficient's fraction is written with: 1/2 O2, 3/4 O2; past it, as a decimal. */
const LARGEST_BOTTOM = 12

/** A coefficient as a reaction writes it: `2`, `1/2`, none for 1. */
function coefficientText(c: number): string {
  if (Math.abs(c - 1) < BALANCE_TOLERANCE) return ''
  for (let bottom = 1; bottom <= LARGEST_BOTTOM; bottom++) {
    const top = Math.round(c * bottom)
    if (Math.abs(top / bottom - c) < BALANCE_TOLERANCE) return `${bottom === 1 ? top : `${top}${FORMULA_MARK.fraction}${bottom}`}${FORMULA_SPACE}`
  }
  return `${countText(c)}${FORMULA_SPACE}`
}

/** A reaction written out, as it would be typed: `2 H2 + O2 -> 2 H2O`. */
export function reactionText(r: Reaction): string {
  const side = (terms: ReactionTerm[]) => terms.map((t) => `${coefficientText(t.coefficient)}${t.formula}`)
    .join(`${FORMULA_SPACE}${FORMULA_MARK.plus}${FORMULA_SPACE}`)
  return `${side(r.reactants)}${FORMULA_SPACE}${SUM_ARROW}${FORMULA_SPACE}${side(r.products)}`
}

// ---------------------------------------------------------------------------
// Species names: `@chem.species { dietzeite = {7Ca(IO3)2*8CaCrO4} }`
// ---------------------------------------------------------------------------

/** A species' name, as declared: the formula it stands for, and how it's shown unless a value says otherwise. */
export interface SpeciesName {
  name: string
  formula: string
  display: SpeciesDisplay
}

/** Words that can't name a species, as they mean something in braces already: an electron, and the states. */
const RESERVED_SPECIES_NAMES: ReadonlySet<string> = new Set([ELECTRON, 'aq', 's', 'l', 'g'])

/**
 * The species a sheet names, by name and by formula. A name stands for its
 * formula wherever braces take one, `{dietzeite}` is `{7Ca(IO3)2*8CaCrO4}`,
 * so they're the same species; it's only shown differently.
 */
export class SpeciesNames {
  private readonly byName = new Map<string, SpeciesName>()
  private readonly byFormula = new Map<string, SpeciesName>()

  /** Name a species: or what's wrong with the name or its formula. */
  define(name: string, formula: string, display: SpeciesDisplay): string | undefined {
    if (RESERVED_SPECIES_NAMES.has(name)) return `${name} means something in a formula already, so it can't name a species.`
    if (!('error' in readFormula(name).atoms)) return `{${name}} is a formula already, so it can't name a species: choose a name that isn't one (a lowercase word, as in dietzeite).`
    const own = this.byName.get(name)
    if (own) return `${name} is already the name of {${own.formula}}.`
    // (What it names needn't be a formula: a species can be any label in braces, {EDTA}, {X}.
    // A substance reads its atoms when it's defined.)
    const entry = { name, formula: speciesKey(formula), display }
    this.byName.set(name, entry)
    this.byFormula.set(entry.formula, entry)
    return undefined
  }

  /** A name's species. */
  named(name: string): SpeciesName | undefined {
    return this.byName.get(name)
  }

  /** The name a formula has, if it has one. */
  nameOf(formula: string): SpeciesName | undefined {
    return this.byFormula.get(speciesKey(formula))
  }

  /** Every named species, in the order they were named. */
  get all(): SpeciesName[] {
    return [...this.byName.values()]
  }

  /**
   * A line's parts with each name in a species' braces as its formula:
   * `5.00 g {dietzeite}` → `5.00 g {7Ca(IO3)2*8CaCrO4}`, and in a reaction,
   * `{2 dietzeite -> …}`. A name counts where a formula would start
   * (expandFormula). Only a species' braces: in a label or a string, `{dietzeite}`
   * is text, drawn as prose draws it.
   */
  expandParts(parts: readonly Part[]): readonly Part[] {
    if (!this.byName.size) return parts
    return rewriteParts(parts, (p) => {
      if (!isTokenOf(p, CHEM_TOKEN.species)) return undefined
      const { text } = p as { text: string }
      const inside = text.slice(SPECIES_BRACES.open.length, -SPECIES_BRACES.close.length)
      const expanded = this.expandFormula(inside)
      return expanded === inside ? [p] : [token(CHEM_TOKEN.species, `${SPECIES_BRACES.open}${expanded}${SPECIES_BRACES.close}`)]
    })
  }

  /**
   * What's inside a pair of braces, each name in it as its formula: `2 dietzeite`
   * → `2 7Ca(IO3)2*8CaCrO4`. A coefficient written against the name stays apart
   * from it, `2alum` → `2 KAl(SO4)2*12H2O`, so the formula's own digits don't join it.
   */
  expandFormula(inside: string): string {
    if (!this.byName.size) return inside
    return inside.replace(this.pattern(), (_m, lead: string, name: string) =>
      `${lead}${COUNT.test(lead) ? FORMULA_SPACE : ''}${this.byName.get(name)!.formula}`)
  }

  /** A name where a formula would start (1: what's before it, 2: the name). */
  private pattern(): RegExp {
    // (Names are letters, digits and underscores, so they need no escaping; longest first, so one doesn't cut another short.)
    const names = [...this.byName.keys()].sort((a, b) => b.length - a.length)
    return regex(src`(^|\s|\d)(${oneOf(names)})(?=$|${AFTER_A_NAME})`, 'g')
  }
}

/** Each sheet's species names, by the chemistry module that keeps them (the sheet's own: see keepSpeciesNames). */
const SHEET_NAMES = new WeakMap<object, SpeciesNames>()

/** Keep a sheet's species names with its chemistry module, so what's shown on the sheet finds them (speciesNamesWhere). */
export const keepSpeciesNames = (module: object, names: SpeciesNames) => {
  SHEET_NAMES.set(module, names)
}

/** The species names of the sheet something is shown on: its chemistry module's, if it has one. */
const speciesNamesWhere = (shown: Shown): SpeciesNames | undefined =>
  shown.modules.map((m) => SHEET_NAMES.get(m)).find((names) => names !== undefined)

/** Whether a setting on an assigned name says how its line's named species are shown (`m:formula`). */
export const isSpeciesDisplay = (setting: string): setting is SpeciesDisplay => (SPECIES_DISPLAYS as readonly string[]).includes(setting)

/** How a named species is shown where it's shown: as its line says (`m:formula = …`), else as its declaration says. */
const displayWhere = (shown: Shown, named: SpeciesName | undefined): SpeciesDisplay | undefined =>
  shown.settings.find(isSpeciesDisplay) ?? named?.display

/** A species as it's shown, as LaTeX: its name, upright, if it has one and is shown by it there; else its formula. */
export function speciesTex(formula: string, shown: Shown): string {
  const named = speciesNamesWhere(shown)?.nameOf(formula)
  return named && displayWhere(shown, named) === SPECIES_DISPLAY.name ? `\\mathrm{${named.name}}` : formulaTex(formula)
}

/** A species as it's written in a message: its name, if it has one and is shown by it there; else its formula. */
export function speciesText(formula: string, shown: Shown): string {
  const named = speciesNamesWhere(shown)?.nameOf(formula)
  return named && displayWhere(shown, named) === SPECIES_DISPLAY.name ? named.name : formula
}
