/**
 * Chemistry as an engine module: species as units (`5.00 g {H2O}`), their
 * rules, a sheet's species names, and reactions (`r = @chem.reaction({…})`).
 * What it does is in chemistry.ts and species.ts; this is where the engine
 * meets it, through EngineModule's hooks.
 */
import {
  type CallExpr, EngineModule, type Expr, isConstant, isLitCall, isOp, isSymbol, isUnitCall, OP, type ModulePart, type Part,
  type NodeReader, type ReadsLines, unwrap, TEX_LIST, withSubscriptTex,
} from '../../lib/plugin.ts'
import { REACTION_MEMBER } from './amounts.ts'


import { SpeciesNames, formulaTex, isFormulaSubscript, isNameFormula, keepSpeciesNames, usesFormulas } from './chemistry.ts'
import { isOneMole, isSpeciesCount, speciesProblem, withSpecies, withoutSpecies, withoutSpeciesUnits } from './species.ts'
import { chemNamespace } from './namespace.ts'
import { isElement } from './elements.ts'
import { CHEM_ID } from './grammar.ts'
import { CHEM_PARTS } from './kinds.ts'
import { ReactionForm } from './reaction.ts'
import { SpeciesAdoption } from './adopt.ts'
import { CHEM_CHANGE, type ChemChange } from './changes.ts'
import { SubstanceForm, Substances } from './substance.ts'
import { ReactionLineReader, SpeciesReader } from './readers.ts'
import { ANY_SPECIES_FUNCTION, SPECIES_DISPLAY, SPECIES_FUNCTION, YIELD_TEX, type SpeciesDisplay } from './syntax.ts'
import { CHEMISTRY_TOPICS } from './language.ts'
import { CallTex, LineSetting, mathsFunctions, topicParts } from '../../lib/plugin.ts'

/** A number and its unit, as a value is shown in the working: `0.002500 mol`. */
const isNumberWithUnit = (n: Expr) => isOp(n, OP.multiply) && isUnitCall(n.args[1]) && (isConstant(n.args[0]) || isSymbol(n.args[0]))

/** A value given its species, `(18.02 g / 1 mol) {H2O}`, as LaTeX: the value, then the formula. */
function speciesShownTex(n: CallExpr, tex: (n: Expr) => string): string | undefined {
  if (!isConstant(n.args[1])) return undefined
  const of = unwrap(n.args[0])
  const value = tex(of)
  // (A name, or a value as typed, needs no brackets: `n_b NaOH`, `0.002500 mol NaOH`, the species after its unit.)
  const bracketed = isSymbol(of) || isConstant(of) || isLitCall(of) || isNumberWithUnit(of) ? value : `\\left(${value}\\right)`
  return ` ${bracketed}\\,${formulaTex(String(n.args[1].value))}`
}

/**
 * Its parts: its kinds of token and node (a species and a formula, each with
 * the rule that reads it; a species after a quantity's unit: kinds.ts); giving
 * a value its species, and taking them off, as functions (each species' own
 * units are declared as a sheet first names it: species.ts, speciesUnitName);
 * its settings after a name; and its topics of the language tree (language.ts).
 */
const PARTS: readonly ModulePart[] = [
  ...CHEM_PARTS,
  ...mathsFunctions({
    [SPECIES_FUNCTION.shown]: withSpecies,
    [SPECIES_FUNCTION.quiet]: withSpecies,
    [ANY_SPECIES_FUNCTION]: withoutSpecies,
    [SPECIES_FUNCTION.plain]: withoutSpecies,
  }),
  // (Taking a species off, in `@chem.total(…)`, and @chem.mm's compound as just its value (its species shows in its unit), aren't written: n_Na + n_Cl.)
  new CallTex({ names: [ANY_SPECIES_FUNCTION, SPECIES_FUNCTION.quiet], unwritten: true }),
  // (An element's term in a compound's molar mass, without its species: 15.999 g/mol, not g O/mol O.)
  new CallTex({ names: [SPECIES_FUNCTION.plain], unwritten: true, tex: (n, tex) => ` ${tex(withoutSpeciesUnits(n.args[0]))}` }),
  // (A value given its species: `(18.02 g / 1 mol) {H2O}` as the value then the formula.)
  new CallTex({ names: [SPECIES_FUNCTION.shown], tex: speciesShownTex }),
  ...Object.entries({
    [SPECIES_DISPLAY.name]: 'named species on this line shown by their names (dietzeite)',
    [SPECIES_DISPLAY.formula]: 'named species on this line shown by their formulas',
  } satisfies Record<SpeciesDisplay, string>).map(([name, describes]) => new LineSetting({ name, describes })),
  ...topicParts(CHEMISTRY_TOPICS),
]

export class ChemistryModule extends EngineModule implements ReadsLines {
  readonly id = CHEM_ID

  /**
   * The species the sheet names (`@chem.species { dietzeite = {…} }`), named
   * before anything else is worked out; kept with this module, so units and
   * text shown on the sheet show a named species by its name (speciesTex).
   */
  readonly names = new SpeciesNames()

  constructor() {
    super()
    keepSpeciesNames(this, this.names)
  }

  /**
   * What it holds of the sheet so far that says how a line is read and worked
   * out (see EngineModule.keptState): the species' names (a formula in a line is
   * read by them), and the substances and reactions made (a line setting or
   * showing one's member is theirs).
   */
  override keptState(): string {
    return JSON.stringify([this.names.all, this.substances.keptState(), this.reactions.keptState()])
  }

  /** The sheet's substances, `H2SO4 = @chem.substance({H2SO4})`. */
  readonly substances = new Substances()
  /** The sheet's reactions, `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`. */
  private readonly reactions = new ReactionForm(this.names)

  /** A change to its substances or reactions (changes.ts), made through the host so a line making it can be kept. */
  override redo(change: unknown): void {
    const c = change as ChemChange
    if (c.kind === CHEM_CHANGE.substance) this.substances.define(c.name, c.substance)
    else this.reactions.redo(c)
  }

  /** Its lines of a sheet: species' names, and a reaction on a line of its own (see ReadsLines). */
  lineReaders(): NodeReader[] {
    return [new SpeciesReader(this.names), new ReactionLineReader(this.names)]
  }

  // -------------------------------------------------------------------------
  // Shared
  // -------------------------------------------------------------------------

  /** `@chem`: molar masses, @chem.total, @chem.reaction and the @chem.species block. */
  /** Its parts (CHEM_PARTS beside its other parts, above). */
  override parts(): readonly ModulePart[] {
    return [
      ...PARTS,
      // (Its kinds of line, with the sheet's reactions and substances; and a plain value given the species its line needs it to have: adopt.ts.)
      this.reactions, new SubstanceForm(this.substances), new SpeciesAdoption(),
      chemNamespace(this.names),
    ]
  }

  override subscriptTex(subscript: string): string | undefined {
    return isFormulaSubscript(subscript) ? formulaTex(subscript) : undefined
  }

  /**
   * `n_H2O`: a name's subscript that's a formula is drawn as one, H₂O (not `F_N`
   * or `v_AB`: isNameFormula). In a member's path, an element alone is one too:
   * `H2SO4.H.n`, H in H₂SO₄.
   */
  override nameSubscriptTex(subscript: string, inPath: boolean): string | undefined {
    return isNameFormula(subscript) || (inPath && isElement(subscript)) ? formulaTex(subscript) : undefined
  }

  /**
   * A reaction's product's yield, `r.H2O.py`, as it's said: % yield, with the
   * species and the reaction below (as any of a species' members has them).
   */
  override memberTex([species, own, ...more]: readonly string[], ns: string): string | undefined {
    if (own !== REACTION_MEMBER.yield || more.length) return undefined
    return withSubscriptTex(YIELD_TEX, [this.nameSubscriptTex(species, true) ?? species, ns].join(TEX_LIST))
  }

  /** Formulas, `\ce{…}`, need mhchem. */
  override latexPreamble(tex: string): string[] {
    return usesFormulas(tex) ? ['% Chemical formulas, \\ce{…}.', '\\usepackage[version=4]{mhchem}'] : []
  }

  override readonly unitMismatchNote = 'That includes amounts of different species (mol {Na^+} and mol {Cl^-}).'



  // -------------------------------------------------------------------------
  // Per calculator
  // -------------------------------------------------------------------------

  /** A species' name in braces is its formula: `{dietzeite}` is `{7Ca(IO3)2*8CaCrO4}`. */
  override rewriteLine(parts: readonly Part[]): readonly Part[] {
    return this.names.expandParts(parts)
  }

  /** `1 mol` (per one mole, as in a molar mass), and a whole number of a species (`2 mol {H2O}`, a coefficient) are exact. */
  override isExactCount(number: Expr, unit: Expr): boolean {
    return isSpeciesCount(number, unit) || isOneMole(number, unit)
  }

  /** A value with species follows their rules, whatever it was worked out from. */
  override valueProblem(value: unknown): string | undefined {
    return speciesProblem(value)
  }
}
