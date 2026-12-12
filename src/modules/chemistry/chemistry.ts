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
 * the sum of its elements' (see parseFormula, and elements.ts): `@chem.mm.Na`,
 * the module's own constants.
 */
import { isElement, type ElementSymbol } from './elements.ts'
import { ExplainedError, MEMBER_DOT, fillTextTokens, oneOf, regex, SIGIL, src, TEX_GROUP } from '../../lib/plugin.ts'
import {
  AFTER_A_NAME, BETWEEN_SPECIES, BRACE_CLOSE, BRACE_OPEN, BRACED_SPECIES, CE_COMMAND, CHARGE, CHARGE_SUFFIX, CHEM_FUNCTION, CHEM_NAMESPACE, COEFFICIENT,
  COUNT, ELECTRON, ELEMENT_COUNT, FORMULA_MARK, FORMULA_SPACE, FORMULA_SUBSCRIPT, GROUP_BRACKETS, HYDRATE_DOT, NOT_IN_A_NAME, PLAIN_FORMULA,
  REACTION_ARROW, SPECIES_BRACES, SUM_ARROW, SPECIES_DISPLAY, SPECIES_FUNCTION, STATE_SUFFIX, SYMBOL, type SpeciesDisplay,
} from './syntax.ts'
import { CHEM_TOKEN } from './grammar.ts'

/** A formula as LaTeX, drawn by mhchem: `Ca^2+` → \ce{Ca^2+}. */
export const formulaTex = (formula: string) => `${CE_COMMAND}${TEX_GROUP.open}${formula.trim()}${TEX_GROUP.close}`

/** Whether a subscript in words is a formula (see FORMULA_SUBSCRIPT). */
export const isFormulaSubscript = (subscript: string) => FORMULA_SUBSCRIPT.test(subscript.trim())

/**
 * Whether a subscript of a variable's name is a formula: two or more
 * characters of element symbols and counts (`n_H2`, `n_H2O`, `c_NaCl`, `m_Na`).
 * A single letter (`F_N`, `T_C`) or labels that aren't elements (`v_AB`) stay
 * as the physics they usually are.
 */
export function isNameFormula(subscript: string): boolean {
  if (subscript.length < 2 || !PLAIN_FORMULA.test(subscript)) return false
  return [...subscript.matchAll(ELEMENT_COUNT)].every((m) => isElement(m[1]))
}

/**
 * Text with each formula, `{Na^+}`, as inline maths: ${\ce{Na^+}}$. (Braced, so
 * a subscript put after it, a display name's `Count of {CuSO4}` as a series'
 * member, goes on the whole formula: LaTeX won't take one straight after the
 * subscript a formula can end in.)
 */
export const withFormulas = (text: string) => fillTextTokens(text, CHEM_TOKEN.formula, formulaText)

/** A formula in text, `{Na^+}`, as text to draw: inline maths (see withFormulas), or a species' name shown as the word. */
export function formulaText(typed: string): string {
  const inside = typed.slice(SPECIES_BRACES.open.length, -SPECIES_BRACES.close.length)
  // A species' name on its own is shown as its declaration (or the line) says: as the word, or its formula.
  const named = activeSpeciesNames?.named(inside.trim())
  if (named && (lineSpeciesDisplay ?? named.display) === SPECIES_DISPLAY.name) return named.name
  return `$${TEX_GROUP.open}${formulaTex(activeSpeciesNames?.expandFormula(inside) ?? inside)}${TEX_GROUP.close}$`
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

/** A formula as a species is known by: spaces don't matter (`Na^+` and `Na ^+` are one species). */
export const speciesKey = (formula: string) => formula.replace(ALL_SPACE, '')

/** Every run of spaces in some text. */
const ALL_SPACE = regex(src`\s+`, 'g')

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

/** A species unit's name, anywhere in some text. */
const SPECIES_UNIT_NAME = regex(src`\b${oneOf(Object.values(SPECIES_UNIT_PREFIX))}[a-z]+\b`, 'g')

/** Text with species units written as their formulas: `mol amountofa` → mol EDTA. */
export const readableSpecies = (text: string) =>
  text.replace(SPECIES_UNIT_NAME, (name) => { const f = formulaOf(name); return f === undefined ? name : speciesText(f) })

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

/** How many of each element a formula has, in the order they first appear. */
export type AtomCounts = Map<ElementSymbol, number>

/** Add `times` of each atom in `from` to `into`. */
function addAtoms(into: AtomCounts, from: AtomCounts, times: number): void {
  for (const [symbol, n] of from) into.set(symbol, (into.get(symbol) ?? 0) + n * times)
}

/** One part of a formula (no hydrate dots), its atoms counted: `Ca(OH)2` → Ca 1, O 2, H 2. */
function countPart(part: string, formula: string): AtomCounts | { error: string } {
  /** Each group open at this point: its atoms, and the bracket that closes it. */
  const open: { atoms: AtomCounts; closer: string }[] = [{ atoms: new Map(), closer: '' }]
  let i = 0
  const readCount = () => {
    const m = COUNT.exec(part.slice(i))
    if (!m) return 1
    i += m[0].length
    return Number(m[0])
  }
  while (i < part.length) {
    const c = part[i]
    if (Object.hasOwn(GROUP_BRACKETS, c)) {
      open.push({ atoms: new Map(), closer: GROUP_BRACKETS[c] })
      i++
    } else if (open.length > 1 && c === open.at(-1)!.closer) {
      i++
      const group = open.pop()!
      addAtoms(open.at(-1)!.atoms, group.atoms, readCount())
    } else if (SYMBOL.test(part.slice(i))) {
      const symbol = SYMBOL.exec(part.slice(i))![0]
      if (!isElement(symbol)) return { error: `{${formula}} has ${symbol}, which isn't an element. (Symbols are case-sensitive: Co is cobalt, CO is carbon and oxygen.)` }
      i += symbol.length
      addAtoms(open.at(-1)!.atoms, new Map([[symbol, 1]]), readCount())
    } else {
      return { error: `{${formula}}: "${c}" can't be read as part of a formula.` }
    }
  }
  if (open.length > 1) return { error: `{${formula}} is missing a closing ${open.at(-1)!.closer}.` }
  return open[0].atoms
}

/**
 * A formula's coefficient, if it has one (`2 H2O` → 2 and H2O); otherwise the
 * formula as it is. In a formula of parts joined by a dot, a number written
 * against the first part is that part's count, as the one after each dot is:
 * `7Ca(IO3)2*8CaCrO4` is 7 Ca(IO3)2 and 8 CaCrO4 (dietzeite). With a space, it's
 * a coefficient of the whole: `2 CuSO4*5H2O`. In a reaction (`inReaction`) a
 * number in front is always a coefficient, `2KAl(SO4)2*12H2O` 2 of alum, as
 * a balanced equation is written; a named species keeps its own (parseReaction).
 */
export function splitCoefficient(formula: string, inReaction = false): { coefficient?: string; compound: string } {
  const m = COEFFICIENT.exec(formula)
  if (!m || (!inReaction && !m[2] && HYDRATE_DOT.test(m[3]))) return { compound: formula }
  return { coefficient: m[1], compound: m[3] }
}

/**
 * The atoms in a compound's formula, as MathScribe writes formulas: counts as
 * digits (`H2O`), groups in brackets (`Ca(OH)2`, `K4[Fe(CN)6]`), a hydrate's dot
 * as `*` (`CuSO4*5H2O`). A charge (`SO4^2-`) and state (`(aq)`) are left out, as
 * they don't change the molar mass. A coefficient (`2 H2O`) is taken off first
 * (splitCoefficient), so here one is an error.
 */
export function parseFormula(formula: string): AtomCounts | { error: string } {
  const compact = formula.replace(ALL_SPACE, '').replace(STATE_SUFFIX, '').replace(CHARGE_SUFFIX, '')
  if (!compact) return { error: 'The formula is empty: write one in the braces, as in {H2O}.' }
  const parts = compact.split(HYDRATE_DOT)
  // (A formula of one part can't start with a number: that's a coefficient, which splitCoefficient takes off.)
  if (parts.length === 1 && COUNT.test(compact)) {
    return { error: `{${formula.trim()}} starts with a coefficient. Give the formula of one compound and multiply in the calculation: H2O = @chem.substance({H2O}), then 2 * H2O.M.` }
  }
  const atoms: AtomCounts = new Map()
  for (const raw of parts) {
    if (!raw) return { error: `{${formula.trim()}} has a hydrate's * with nothing on one side.` }
    // In a formula of parts, a number before a part is how many of it: 5H2O, and 7Ca(IO3)2 in 7Ca(IO3)2*8CaCrO4.
    const multiplier = COUNT.exec(raw)?.[0]
    const part = multiplier ? raw.slice(multiplier.length) : raw
    const counted = countPart(part, formula.trim())
    if ('error' in counted) return counted
    addAtoms(atoms, counted, multiplier ? Number(multiplier) : 1)
  }
  return atoms
}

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

/** A reaction's species as a member name, by its letters and digits: H2O → H2O, Ca(OH)2 → CaOH2, Na^+ → Na. */
export const reactionMemberName = (formula: string) => formula.replace(STATE_SUFFIX, '').replace(NOT_IN_A_NAME, '')

/** A coefficient's value: `2` → 2, `1/2` → 0.5. */
function coefficientValue(text: string): number {
  const [top, bottom] = text.split(FORMULA_MARK.fraction).map(Number)
  return bottom ? top / bottom : top
}

/** A formula's charge: Na^+ → 1, SO4^2- → −2, Cl- → −1, H2O → 0. */
function chargeOf(formula: string): number {
  const m = CHARGE.exec(formula.replace(STATE_SUFFIX, '').trim())
  if (!m) return 0
  const sign = (m[2] ?? m[3]) === FORMULA_MARK.minus ? -1 : 1
  return sign * (m[1] ? Number(m[1]) : 1)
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
      const { coefficient, compound } = isNamed(written) ? { coefficient: undefined, compound: written } : splitCoefficient(written, true)
      // An electron, in a half-reaction: no atoms, a charge of −1.
      const electron = compound.replace(CHARGE_SUFFIX, '').trim() === ELECTRON
      const atoms: AtomCounts | { error: string } = electron ? new Map() : parseFormula(compound)
      if ('error' in atoms) return atoms
      terms.push({ coefficient: coefficient ? coefficientValue(coefficient) : 1, formula: speciesKey(compound), atoms, charge: chargeOf(compound) })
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
    if (!('error' in parseFormula(name))) return `{${name}} is a formula already, so it can't name a species: choose a name that isn't one (a lowercase word, as in dietzeite).`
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
   * Text with each name in braces as its formula: `5.00 g {dietzeite}` →
   * `5.00 g {7Ca(IO3)2*8CaCrO4}`, and in a reaction, `{2 dietzeite -> …}`. A name
   * counts where a formula would start: at the start of the braces, or after a
   * space or a coefficient. (A value in braces, `{{x}}`, is left alone.)
   */
  expand(text: string): string {
    if (!this.byName.size || !text.includes(SPECIES_BRACES.open)) return text
    return text.replace(BRACED, (_whole: string, inside: string) => `{${this.expandFormula(inside)}}`)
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

/** A formula in single braces, not a value's `{{…}}` (1: what's inside). */
const BRACED = regex(src`(?<!${BRACE_OPEN})${BRACED_SPECIES}(?!${BRACE_CLOSE})`, 'g')

/** The sheet's species names while it's worked out and drawn: units and messages show a named species by its name. */
let activeSpeciesNames: SpeciesNames | undefined

/** How named species are shown on the line being worked out, if it says (`m:formula = …`). */
let lineSpeciesDisplay: SpeciesDisplay | undefined

/** Use a sheet's species names, for showing units and messages. */
export const setSpeciesNames = (names: SpeciesNames | undefined) => {
  activeSpeciesNames = names
}

/** Show the line being worked out's species as it says (or, with none, as each name's declaration says). */
export const showSpeciesOnLine = (display: SpeciesDisplay | undefined) => {
  lineSpeciesDisplay = display
}

/** A species as it's shown, as LaTeX: its name, upright, if it has one and is shown by it; else its formula. */
export function speciesTex(formula: string): string {
  const named = activeSpeciesNames?.nameOf(formula)
  const display = lineSpeciesDisplay ?? named?.display
  return named && display === SPECIES_DISPLAY.name ? `\\mathrm{${named.name}}` : formulaTex(formula)
}

/** A species as it's written in a message: its name, if it has one and is shown by it; else its formula. */
function speciesText(formula: string): string {
  const named = activeSpeciesNames?.nameOf(formula)
  const display = lineSpeciesDisplay ?? named?.display
  return named && display === SPECIES_DISPLAY.name ? named.name : formula
}
