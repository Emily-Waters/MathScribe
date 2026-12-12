/**
 * Chemistry as an engine module: species as units (`5.00 g {H2O}`), their
 * rules, a sheet's species names, and reactions (`r = @chem.reaction({…})`).
 * What it does is in chemistry.ts and species.ts; this is where the engine
 * meets it, through EngineModule's hooks.
 */
import {
  type BuiltinConstant, type CallExpr, EngineModule, type Expr, isConstant, isLitCall, isOp, isSymbol, isUnitCall, OP, type LineForm, type LineStep, type Member, type ModuleGrammar, type ModulePart,
  type ModuleHost, type NamespaceConstant, type NodeReader, type PartWriter, type ReadsLines, unwrap,
} from '../../lib/plugin.ts'

import { CHEM_WRITERS } from './writers.ts'

import { SpeciesNames, formulaTex, isFormulaSubscript, isNameFormula, isSpeciesUnit, readableSpecies, setSpeciesNames, showSpeciesOnLine, speciesOf, speciesTex, usesFormulas, formulaText } from './chemistry.ts'
import { SPECIES_RATIO_UNIT, isOneMole, isSpeciesCount, speciesOfConstant, speciesProblem, withSpecies, withoutSpecies, withoutSpeciesUnits } from './species.ts'
import { chemNamespace } from './namespace.ts'
import { isElement } from './elements.ts'
import { CHEM_GRAMMAR, CHEM_PARTS, CHEM_ID, CHEM_TOKEN } from './grammar.ts'
import { ReactionForm } from './reaction.ts'
import { SpeciesAdoption } from './adopt.ts'
import { SubstanceForm, Substances } from './substance.ts'
import { ReactionLineReader, SpeciesReader } from './readers.ts'
import { ANY_SPECIES_FUNCTION, SPECIES_DISPLAY, SPECIES_DISPLAYS, SPECIES_FUNCTION, type SpeciesDisplay } from './syntax.ts'
import { CHEMISTRY_TOPICS } from './language.ts'
import type { PlacedTopic } from '../../lib/plugin.ts'

/** A number and its unit, as a value is shown in the working: `0.002500 mol`. */
const isNumberWithUnit = (n: Expr) => isOp(n, OP.multiply) && isUnitCall(n.args[1]) && (isConstant(n.args[0]) || isSymbol(n.args[0]))

/** Whether a setting on an assigned name says how its line's named species are shown (`m:formula`). */
const isSpeciesDisplay = (setting: string): setting is SpeciesDisplay => (SPECIES_DISPLAYS as readonly string[]).includes(setting)

export class ChemistryModule extends EngineModule implements ReadsLines {
  readonly id = CHEM_ID

  /** Its topics of the language tree: what's said about its features, with examples the tests check (language.ts). */
  override languageTopics(): readonly PlacedTopic[] {
    return CHEMISTRY_TOPICS
  }

  /** The species the sheet names (`@chem.species { dietzeite = {…} }`), named before anything else is worked out. */
  readonly names = new SpeciesNames()

  /** A named reaction, `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`. */
  /** The sheet's substances, `H2SO4 = @chem.substance({H2SO4})`. */
  readonly substances = new Substances()
  /** The sheet's reactions, `r = @chem.reaction({2 H2 + O2 -> 2 H2O})`. */
  private readonly reactions = new ReactionForm(this.names)
  override readonly lineForms: readonly LineForm[] = [this.reactions, new SubstanceForm(this.substances)]
  /** A plain value given the species its line needs it to have (adopt.ts). */
  override readonly lineSteps: readonly LineStep[] = [new SpeciesAdoption()]

  /** Its lines of a sheet: species' names, and a reaction on a line of its own (see ReadsLines). */
  lineReaders(): NodeReader[] {
    return [new SpeciesReader(this.names), new ReactionLineReader(this.names)]
  }

  // -------------------------------------------------------------------------
  // Shared
  // -------------------------------------------------------------------------

  /**
   * Giving a value its species, and taking them off. (Each species' own units are
   * declared as a sheet first names it: species.ts, speciesUnitName.)
   */
  override functions() {
    return {
      adding: {
        [SPECIES_FUNCTION.shown]: withSpecies,
        [SPECIES_FUNCTION.quiet]: withSpecies,
        [ANY_SPECIES_FUNCTION]: withoutSpecies,
        [SPECIES_FUNCTION.plain]: withoutSpecies,
      },
    }
  }

  /** `@chem`: molar masses, @chem.total, @chem.reaction and the @chem.species block. */
  /** Its kinds of token and node: a species and a formula, each with the rule that reads it; and a species after a quantity's unit. */
  override parts(): readonly ModulePart[] {
    return CHEM_PARTS
  }

  /** Its part of a sheet's tree: species blocks and lines, and reactions on lines of their own. */
  override grammar(): ModuleGrammar {
    return CHEM_GRAMMAR
  }

  override builtinMembers(): Member[] {
    return [chemNamespace(this.names)]
  }

  override isLabelUnit(unitName: string): boolean {
    return isSpeciesUnit(unitName)
  }

  override labelUnitTex(unitName: string, alone: boolean): string | undefined {
    const species = speciesOf(unitName)
    if (!species) return undefined
    // A ratio of species alone: mol X / mol EDTA, or g Cl / g AgCl.
    // (A named species is shown by its name, or its formula, as its declaration or the line says: speciesTex.)
    return alone ? `\\mathrm{${SPECIES_RATIO_UNIT[species.kind]}}\\,${speciesTex(species.formula)}` : speciesTex(species.formula)
  }

  /** A species after a unit (`mol {EDTA}`, an amount; `g/mol {H2O}`, a molar mass) or a value (`n_1 {H2O}`): writers.ts. */
  override writers(): Readonly<Record<string, PartWriter>> {
    return CHEM_WRITERS
  }

  /** Giving or taking a species isn't written, only what it's given to. */
  override readonly unwrittenFunctions: readonly string[] = [ANY_SPECIES_FUNCTION, SPECIES_FUNCTION.quiet, SPECIES_FUNCTION.plain]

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

  /** A formula in a sheet's text, `{Na^+}`, as inline maths (or a species' name as the word). */
  override fillTextToken(kind: string, typed: string): { text: string } | undefined {
    return kind === CHEM_TOKEN.formula ? { text: formulaText(typed) } : undefined
  }

  /** Formulas, `\ce{…}`, need mhchem. */
  override latexPreamble(tex: string): string[] {
    return usesFormulas(tex) ? ['% Chemical formulas, \\ce{…}.', '\\usepackage[version=4]{mhchem}'] : []
  }

  override readableMessage(message: string): string {
    return readableSpecies(message)
  }

  override readonly unitMismatchNote = 'That includes amounts of different species (mol {Na^+} and mol {Cl^-}).'

  override readonly lineSettings: Readonly<Record<string, string>> = {
    [SPECIES_DISPLAY.name]: 'named species on this line shown by their names (dietzeite)',
    [SPECIES_DISPLAY.formula]: 'named species on this line shown by their formulas',
  } satisfies Record<SpeciesDisplay, string>


  // -------------------------------------------------------------------------
  // Per calculator
  // -------------------------------------------------------------------------

  /** A species' name in braces is its formula: `{dietzeite}` is `{7Ca(IO3)2*8CaCrO4}`. */
  override rewriteLine(text: string): string {
    return this.names.expand(text)
  }

  /** Units and messages show a named species by its name (see speciesTex). */
  override beginLine(): void {
    setSpeciesNames(this.names)
  }

  /** `m:formula = …` / `m:name = …`: how the named species on this line are shown. */
  override useLineSettings(settings: readonly string[]): void {
    showSpeciesOnLine(settings.find(isSpeciesDisplay))
  }

  override endLine(): void {
    showSpeciesOnLine(undefined)
  }

  /** A reaction in text, `{{r}}`, is its equation; a substance, `{{alum}}`, its formula. */
  override inlineNameTex(name: string, host: ModuleHost): string | undefined {
    return this.reactions.inlineTex(name, host) ?? this.substances.inlineTex(name, host)
  }

  override functionTex(n: CallExpr, tex: (n: Expr) => string): string | undefined {
    switch (n.fn.name) {
      // Taking a species off (in `@chem.total(…)`) isn't written: n_Na + n_Cl.
      case ANY_SPECIES_FUNCTION:
        return ` ${tex(n.args[0])}`
      // An element's term in a compound's molar mass, without its species (15.999 g/mol, not g O/mol O).
      case SPECIES_FUNCTION.plain:
        return ` ${tex(withoutSpeciesUnits(n.args[0]))}`
      // @chem.mm's compound as just its value (its species shows in its unit).
      case SPECIES_FUNCTION.quiet:
        return ` ${tex(n.args[0])}`
      // A value given its species: `(18.02 g / 1 mol) {H2O}` as the value then the formula.
      case SPECIES_FUNCTION.shown: {
        if (!isConstant(n.args[1])) return undefined
        const of = unwrap(n.args[0])
        const value = tex(of)
        // (A name, or a value as typed, needs no brackets: `n_b NaOH`, `0.002500 mol NaOH`, the species after its unit.)
        const bracketed = isSymbol(of) || isConstant(of) || isLitCall(of) || isNumberWithUnit(of) ? value : `\\left(${value}\\right)`
        return ` ${bracketed}\\,${formulaTex(String(n.args[1].value))}`
      }
      default:
        return undefined
    }
  }

  /** `1 mol` (per one mole, as in a molar mass), and a whole number of a species (`2 mol {H2O}`, a coefficient) are exact. */
  override isExactCount(number: Expr, unit: Expr, literals: Map<number, string>): boolean {
    return isSpeciesCount(number, unit, literals) || isOneMole(number, unit, literals)
  }

  /** A built-in constant of a species (@chem.mm.Na) is given it once rounded. */
  override constantValue(value: unknown, constant: BuiltinConstant | NamespaceConstant | undefined): unknown {
    return speciesOfConstant(value, constant)
  }

  /** A value with species follows their rules, whatever it was worked out from. */
  override valueProblem(value: unknown): string | undefined {
    return speciesProblem(value)
  }
}
