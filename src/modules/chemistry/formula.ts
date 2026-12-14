/**
 * A formula, read once (`TOKENS.md`, principle 6: one reader per small
 * language): what's inside a species' braces, `{SO4^2-(aq)}`, `{CuSO4*5H2O}`,
 * read into the species it is (its formula without spaces), its charge, its
 * atoms and the name it has as a member. Whatever needs a formula's pieces (a
 * substance's molar mass, a reaction's balance, a species' name) asks this,
 * and never reads a formula's text itself.
 *
 *   SO4^2-(aq)   state aq, charge −2, atoms S 1, O 4
 *   CuSO4*5H2O   a hydrate's two parts: CuSO4, and 5 of H2O
 *   e^-          an electron, in a half-reaction: no atoms, charge −1
 *
 * A coefficient before a formula, `2 H2O`, is the term's, not the formula's:
 * readTerm takes it off.
 */
import { isElement, type ElementSymbol } from './elements.ts'
import { regex, src } from '../../lib/plugin.ts'
import { CHARGE, CHARGE_SUFFIX, COEFFICIENT, COUNT, ELECTRON, FORMULA_MARK, GROUP_BRACKETS, HYDRATE_DOT, NOT_IN_A_NAME, STATE_SUFFIX, SYMBOL } from './syntax.ts'

/** How many of each element a formula has, in the order they first appear. */
export type AtomCounts = Map<ElementSymbol, number>

/** A formula's parts (see the top of this file). */
export interface Formula {
  /** As written, trimmed: what a message quotes. */
  readonly written: string
  /** Without its spaces: the species it is (`Na^+` and `Na ^+` are one). */
  readonly key: string
  /** Its charge: Na^+ is 1, SO4^2- is −2, H2O is 0. */
  readonly charge: number
  /** Whether it's an electron, `e^-`. */
  readonly isElectron: boolean
  /** Its letters and digits, as a reaction's member is named: Ca(OH)2 → CaOH2, Na^+ → Na. */
  readonly memberName: string
  /** Its atoms (charge and state left out, as they don't change its molar mass), or what's wrong with it. */
  readonly atoms: AtomCounts | { error: string }
}

/** A term of a reaction or a substance, as written: its coefficient, if it has one, and its formula. */
export interface FormulaTerm {
  /** How many of it, as written: `2`, `1/2`. */
  readonly coefficient?: string
  readonly formula: Formula
}

/** Every run of spaces in some text. */
const ALL_SPACE = regex(src`\s+`, 'g')

/** A formula as a species is known by: spaces don't matter (`Na^+` and `Na ^+` are one species). */
export const speciesKey = (formula: string) => formula.replace(ALL_SPACE, '')

/** Each formula read so far, by its text: each read once. */
const READ = new Map<string, Formula>()

/** A formula's parts (see the top of this file). */
export function readFormula(text: string): Formula {
  let formula = READ.get(text)
  if (!formula) {
    formula = partsOf(text)
    READ.set(text, formula)
  }
  return formula
}

function partsOf(text: string): Formula {
  const written = text.trim()
  const key = speciesKey(text)
  const unstated = key.replace(STATE_SUFFIX, '')
  const charge = CHARGE.exec(unstated)
  const sign = charge && (charge[2] ?? charge[3]) === FORMULA_MARK.minus ? -1 : 1
  const body = unstated.replace(CHARGE_SUFFIX, '')
  return {
    written,
    key,
    charge: charge ? sign * (charge[1] ? Number(charge[1]) : 1) : 0,
    isElectron: body === ELECTRON,
    memberName: unstated.replace(NOT_IN_A_NAME, ''),
    atoms: atomsOf(body, written),
  }
}

/**
 * A term's coefficient, if it has one (`2 H2O` → 2 and H2O); otherwise the
 * formula as it is. In a formula of parts joined by a dot, a number written
 * against the first part is that part's count, as the one after each dot is:
 * `7Ca(IO3)2*8CaCrO4` is 7 Ca(IO3)2 and 8 CaCrO4 (dietzeite). With a space, it's
 * a coefficient of the whole: `2 CuSO4*5H2O`. In a reaction (`inReaction`) a
 * number in front is always a coefficient, `2KAl(SO4)2*12H2O` 2 of alum, as
 * a balanced equation is written; a named species keeps its own (parseReaction).
 */
export function readTerm(text: string, inReaction = false): FormulaTerm {
  const m = COEFFICIENT.exec(text)
  if (!m || (!inReaction && !m[2] && HYDRATE_DOT.test(m[3]))) return { formula: readFormula(text) }
  return { coefficient: m[1], formula: readFormula(m[3]) }
}

/** Add `times` of each atom in `from` to `into`. */
export function addAtoms(into: AtomCounts, from: AtomCounts, times: number): void {
  for (const [symbol, n] of from) into.set(symbol, (into.get(symbol) ?? 0) + n * times)
}

/**
 * The atoms in a formula's body (its charge and state taken off), as MathScribe
 * writes formulas: counts as digits (`H2O`), groups in brackets (`Ca(OH)2`,
 * `K4[Fe(CN)6]`), a hydrate's dot as `*` (`CuSO4*5H2O`). A coefficient (`2 H2O`)
 * is a term's (readTerm), so here one is an error. (`written`: the formula, for messages.)
 */
function atomsOf(body: string, written: string): AtomCounts | { error: string } {
  if (!body) return { error: 'The formula is empty: write one in the braces, as in {H2O}.' }
  const parts = body.split(HYDRATE_DOT)
  // (A formula of one part can't start with a number: that's a coefficient, which readTerm takes off.)
  if (parts.length === 1 && COUNT.test(body)) {
    return { error: `{${written}} starts with a coefficient. Give the formula of one compound and multiply in the calculation: H2O = @chem.substance({H2O}), then 2 * H2O.M.` }
  }
  const atoms: AtomCounts = new Map()
  for (const raw of parts) {
    if (!raw) return { error: `{${written}} has a hydrate's * with nothing on one side.` }
    // In a formula of parts, a number before a part is how many of it: 5H2O, and 7Ca(IO3)2 in 7Ca(IO3)2*8CaCrO4.
    const multiplier = COUNT.exec(raw)?.[0]
    const part = multiplier ? raw.slice(multiplier.length) : raw
    const counted = countPart(part, written)
    if ('error' in counted) return counted
    addAtoms(atoms, counted, multiplier ? Number(multiplier) : 1)
  }
  return atoms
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
