/**
 * The chemistry module's kinds of node and token, each with the rules that
 * make it (grammar.ts), and its rule for a quantity's; the species token and
 * the quantity it's in answer how they're written (writers.ts), a formula in
 * text how it's typeset.
 */
import {
  CONTENT, KindExtension, type ModulePart, NODE_KIND, NodeKind, TOKEN_CATEGORY, TOKEN_ROLE, TokenKind, type Typeset, type WriteAt, type Written, type BuildAt, type Built, type Shown,
} from '../../lib/plugin.ts'
import {
  CHEM_NODE, CHEM_TOKEN, FORMULA_RULE, REACTION_TOLD, SPECIES_AFTER_UNIT, SPECIES_CONTEXT, SPECIES_LINE_TOLD, SPECIES_OPENER_TOLD, SPECIES_RULE,
} from './grammar.ts'
import { formulaText } from './chemistry.ts'
import { builtQuantity, builtSpecies, writtenQuantity, writtenSpecies } from './writers.ts'

/**
 * A formula in braces in an expression: the species a value is of, or a
 * compound. After a unit (`mol {EDTA}`, an amount; `g/mol {H2O}`, a molar
 * mass) or a value (`n_1 {H2O}`) it's given to it; after neither, as typed.
 */
class SpeciesToken extends TokenKind {
  constructor() {
    super({
      kind: CHEM_TOKEN.species,
      describes: 'A formula in braces in an expression: the species a value is of (5.00 g {H2O}), or a compound (@chem.substance({H2O}))',
      category: TOKEN_CATEGORY.opaque, role: TOKEN_ROLE.formula, lexRules: [SPECIES_RULE],
    })
  }

  override write(at: WriteAt, base: () => Written): Written {
    return writtenSpecies(at) ?? base()
  }

  override build(at: BuildAt, base: () => Built): Built {
    return builtSpecies(at) ?? base()
  }
}

/** After a unit, a species is part of its quantity: `2.0 mol {EDTA}`, mol of EDTA; written with it, `(2.0 * unit("mol molEDTA"))`. */
class SpeciesQuantity extends KindExtension {
  constructor() {
    super({ kind: NODE_KIND.quantity, describes: 'a species after its unit, part of it: 2.0 mol {EDTA}', parseRules: [SPECIES_AFTER_UNIT] })
  }

  override write(at: WriteAt, base: () => Written): Written {
    return writtenQuantity(at) ?? base()
  }

  override build(at: BuildAt, base: () => Built): Built {
    return builtQuantity(at) ?? base()
  }
}

/** A formula in braces in text, `{Na^+}`: typeset as inline maths (or a species' name as the word). */
class FormulaToken extends TokenKind {
  constructor() {
    super({
      kind: CHEM_TOKEN.formula,
      describes: 'A formula in braces in text, {Na^+} in prose or a heading; or a reaction on a line of its own',
      category: TOKEN_CATEGORY.opaque, role: TOKEN_ROLE.formula, textRules: [FORMULA_RULE],
    })
  }

  override typeset(typed: string, _base: () => Typeset | undefined, shown: Shown): Typeset {
    return { text: formulaText(typed, shown) }
  }
}

/** The chemistry module's kinds of node and token, and its rule for a quantity's. */
export const CHEM_PARTS: readonly ModulePart[] = [
  new NodeKind({ kind: CHEM_NODE.speciesOpener, describes: 'An @chem.species block’s opener: @chem.species {', line: SPECIES_OPENER_TOLD }),
  new NodeKind({
    kind: CHEM_NODE.speciesEntry, describes: 'A species’ name in an @chem.species block: dietzeite = {7Ca(IO3)2*8CaCrO4}',
    fills: { name: SPECIES_CONTEXT, content: CONTENT.noted },
  }),
  new NodeKind({ kind: CHEM_NODE.species, describes: 'An @chem.species block: its opener, its names, and its }' }),
  new NodeKind({ kind: CHEM_NODE.speciesLine, describes: 'One species named on a line of its own: @chem.species dietzeite = {…}', line: SPECIES_LINE_TOLD }),
  new NodeKind({ kind: CHEM_NODE.reaction, describes: 'A reaction on a line of its own, drawn: {2 H2 + O2 -> 2 H2O}', line: REACTION_TOLD }),
  new SpeciesToken(),
  new FormulaToken(),
  new SpeciesQuantity(),
]
