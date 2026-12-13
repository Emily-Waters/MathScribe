/**
 * `@chem`: the chemistry module's members of the `@` tree.
 *
 *   @chem
 *   ├─ substance   a substance, H2SO4 = @chem.substance({H2SO4}): H2SO4.M, .n, .m, .H.n, …
 *   ├─ mm          the module's own (not typed in a sheet):
 *   │  └─ H, He, … each element's molar mass, which a substance's is worked out from
 *   ├─ total       amounts of different species added, @chem.total(n_Na, n_Cl)
 *   ├─ reaction    a balanced reaction, r = @chem.reaction({2 H2 + O2 -> 2 H2O})
 *   └─ species     the block naming species, @chem.species { … }
 */
import {
  BlockMember, ConstantMember, type Expansion, FunctionMember, LineFormMember, type MadeByCall, type MadeMember, Namespace, SIGIL, symbolTex, type Value,
  OPERATOR, callNode, groupNode, operatorBetween, type Part, type SyntaxNode, argumentsOf, isTokenOf, trimmed,
} from '../../lib/plugin.ts'
import { CHEM_TOKEN } from './grammar.ts'
import { withSpecies } from './species.ts'
import { ANY_SPECIES_FUNCTION, CHEM_FUNCTION, CHEM_NAMESPACE, SPECIES_BLOCK, SPECIES_BRACES, STOICHIOMETRIC_COEFFICIENT } from './syntax.ts'
import { ELEMENTS, MOLAR_MASS_UNIT, elementDescription, type ElementSymbol } from './elements.ts'
import { type SpeciesNames, formulaTex, parseFormula, parseReaction, reactionMemberName, splitCoefficient } from './chemistry.ts'
import { ELEMENT_MEMBER, SUBSTANCE_MEMBER } from './substance.ts'
import { REACTION_MEMBER } from './amounts.ts'

/** A formula in braces, as typed in a call's brackets: what's inside them; undefined if that isn't what's there. */
function bracedFormula(call: SyntaxNode): string | undefined {
  const [only, ...more] = trimmed(argumentsOf(call))
  if (more.length || !isTokenOf(only, CHEM_TOKEN.species)) return undefined
  const { text } = only as { text: string }
  return text.slice(SPECIES_BRACES.open.length, -SPECIES_BRACES.close.length).trim()
}

/** What each member is, in a word or two, beside it in suggestions. */
const MEMBER_DETAIL = {
  molarMass: 'molar mass', amount: 'amount', mass: 'mass', massFraction: 'mass fraction', excess: 'excess mass', yield: '% yield',
  element: 'element', coefficient: 'coefficient',
} as const

/** What a substance's own members are, and each element's in it, for suggestions. */
const SUBSTANCE_MEMBERS: readonly MadeMember[] = [
  { name: SUBSTANCE_MEMBER.molarMass, description: 'Its molar mass', detail: MEMBER_DETAIL.molarMass },
  { name: SUBSTANCE_MEMBER.amount, description: 'Its amount: 1 mol', detail: MEMBER_DETAIL.amount },
  { name: SUBSTANCE_MEMBER.mass, description: 'Its mass: 1 mol of it', detail: MEMBER_DETAIL.mass },
]
/** A reaction's species' own members: a substance's, its amount its coefficient until one's set, and a reactant's excess or a product's yield. */
const REACTION_SPECIES_MEMBERS = (reactant: boolean): readonly MadeMember[] => [
  { name: SUBSTANCE_MEMBER.molarMass, description: 'Its molar mass', detail: MEMBER_DETAIL.molarMass },
  {
    name: SUBSTANCE_MEMBER.amount, detail: MEMBER_DETAIL.amount,
    description: reactant ? 'Its amount that reacts: its coefficient, until one is set' : 'Its amount made: its coefficient, until one is set',
  },
  { name: SUBSTANCE_MEMBER.mass, description: reactant ? 'Its mass that reacts' : 'Its mass made', detail: MEMBER_DETAIL.mass },
  reactant
    ? { name: REACTION_MEMBER.excess, description: 'Its mass left over, once the limiting reactant has reacted: 0 g, until its amount is set', detail: MEMBER_DETAIL.excess }
    : { name: REACTION_MEMBER.yield, description: 'Its percent yield: what’s made over what could be, 100 % until set', detail: MEMBER_DETAIL.yield },
]
/** An element's members in what it's in: `of`, how much of that (a substance's 1 mol, a reaction's species' coefficient). */
const ELEMENT_MEMBERS = (element: string, of = '1 mol of it'): readonly MadeMember[] => [
  { name: ELEMENT_MEMBER.amount, description: `${element}'s amount in ${of}`, detail: MEMBER_DETAIL.amount },
  { name: ELEMENT_MEMBER.mass, description: `${element}'s mass in ${of}`, detail: MEMBER_DETAIL.mass },
  { name: ELEMENT_MEMBER.molarMass, description: `${element}'s molar mass`, detail: MEMBER_DETAIL.molarMass },
  { name: ELEMENT_MEMBER.massFraction, description: `${element}'s mass fraction in it`, detail: MEMBER_DETAIL.massFraction },
]

/**
 * `H2SO4 = @chem.substance({H2SO4})`: a line of its own, whose members can
 * also be read straight off the call, `@chem.substance({H2O}).M`.
 */
class SubstanceFunction extends LineFormMember {
  constructor() {
    super(CHEM_FUNCTION.substance, '{formula}',
      'A substance: H2SO4 = @chem.substance({H2SO4}), then H2SO4.M, .n, .m, and each element’s, H2SO4.H.n, .m, .M, .w',
      `H2SO4 = ${SIGIL}${CHEM_NAMESPACE}.${CHEM_FUNCTION.substance}({H2SO4})`)
  }

  /** Typeset as its formula (M with H₂O below); its members, and each of its elements'. */
  override made(call: SyntaxNode): MadeByCall {
    const formula = bracedFormula(call) ?? ''
    const atoms = parseFormula(splitCoefficient(formula).compound)
    const elements = 'error' in atoms ? [] : [...atoms.keys()]
    return {
      tex: formulaTex(formula),
      members: ([element, ...more]) => {
        if (element === undefined) return [...SUBSTANCE_MEMBERS, ...elements.map((e) => ({ name: e, description: `${e} in it: .${e}.n, .m, .M, .w`, detail: MEMBER_DETAIL.element }))]
        return !more.length && (elements as string[]).includes(element) ? ELEMENT_MEMBERS(element) : []
      },
    }
  }
}

/** `@chem.total(n_Na, n_Cl)`: amounts of different species added, each with its species taken off. */
class TotalFunction extends FunctionMember {
  readonly parameters = 'n_1, n_2, …'

  constructor() {
    super(CHEM_FUNCTION.total, 'Amounts of different species added, as plain amounts')
  }

  expand(args: readonly (readonly Part[])[]): Expansion {
    const amounts = args.filter((a) => a.length)
    if (!amounts.length) return { error: `${this.typed} needs the amounts to add: ${this.typed}(n_Na, n_Cl).` }
    return { parts: [groupNode(operatorBetween(amounts.map((a) => [callNode(ANY_SPECIES_FUNCTION, [a])]), OPERATOR.add))] }
  }
}

/**
 * `@chem.reaction({2 H2 + O2 -> 2 H2O})`: a balanced reaction, shown; named,
 * `r = @chem.reaction(…)`, its coefficients are its members as amounts (r.H2O
 * is 2 mol H2O), for mole ratios, each with a substance's members (r.H2O.M, .m).
 * It's a line of its own (ChemistryModule reads it whole), so as part of an expression it's explained.
 */
class ReactionFunction extends FunctionMember {
  readonly parameters = '{reaction}'
  /** The sheet's species names: a named species is a member by its name (r.dietzeite). */
  private readonly names: SpeciesNames

  constructor(names: SpeciesNames) {
    super(CHEM_FUNCTION.reaction, 'A balanced reaction, shown: @chem.reaction({2 H2 + O2 -> 2 H2O}); named, r = @chem.reaction(…), r.H2O / r.H2 is a mole ratio')
    this.names = names
  }

  expand(): Expansion {
    return {
      error: `${this.typed}({…}) is written on a line of its own: ${this.typed}({2 H2 + O2 -> 2 H2O}) shows it; named, r = ${this.typed}({2 H2 + O2 -> 2 H2O}), `
        + `r.H2O / r.H2 is a mole ratio; or with a species read straight off it, ${this.typed}({2 H2 + O2 -> 2 H2O}).H2O.`,
    }
  }

  /** Its species' coefficients, each typeset as ν with the species below. */
  override made(call: SyntaxNode): MadeByCall {
    const written = bracedFormula(call)
    const parsed = written === undefined ? undefined : parseReaction(written, (formula) => this.names.nameOf(formula) !== undefined)
    const terms = !parsed || 'error' in parsed ? [] : [...parsed.reactants, ...parsed.products]
    const reactants = !parsed || 'error' in parsed ? [] : parsed.reactants
    const named = terms.map((t) => ({ term: t, name: this.names.nameOf(t.formula)?.name ?? reactionMemberName(t.formula), reactant: reactants.includes(t) }))
    const members = named.map(({ term, name }) => ({ name, description: `${term.coefficient} mol ${term.formula}, its coefficient`, detail: MEMBER_DETAIL.coefficient }))
    // (Each species has a substance's members too, from its coefficient, and each of its elements': an electron has none.)
    const ownMembers = ([species, element, ...more]: readonly string[]): readonly MadeMember[] => {
      const found = named.find((n) => n.name === species)
      const atoms = found?.term.atoms
      if (!found || !atoms?.size || more.length) return []
      if (element === undefined) return [...REACTION_SPECIES_MEMBERS(found.reactant), ...[...atoms.keys()].map((e) => ({ name: e, description: `${e} in it: .${e}.n, .m, .M, .w`, detail: MEMBER_DETAIL.element }))]
      return atoms.has(element as ElementSymbol) ? ELEMENT_MEMBERS(element, 'its coefficient’s amount of it') : []
    }
    return { tex: symbolTex(STOICHIOMETRIC_COEFFICIENT), members: (path) => (path.length ? ownMembers(path) : members) }
  }
}

/** Each element's molar mass, `@chem.mm.Na`: its weight as IUPAC writes it, in g/mol. */
const elementMembers = () => (Object.keys(ELEMENTS) as ElementSymbol[]).map((symbol) => new ConstantMember(symbol, {
  value: Number(ELEMENTS[symbol].weight),
  written: ELEMENTS[symbol].weight,
  unit: MOLAR_MASS_UNIT,
  tex: `M_{${formulaTex(symbol)}}`,
  description: elementDescription(symbol),
  given: (value) => withSpecies(value as Value, symbol),
}))

/** What to write instead of `@chem.mm`, which is the module's own. */
const MOLAR_MASS_INSTEAD = 'a molar mass is a substance’s: H2O = @chem.substance({H2O}), then H2O.M (and an element’s, H2O.H.M).'

/** `@chem`, made fresh (a member belongs to one tree); `names`, the sheet's species names. */
export const chemNamespace = (names: SpeciesNames) => new Namespace(CHEM_NAMESPACE, 'Substances (@chem.substance), total( ), reactions and species names', [
  new SubstanceFunction(),
  new Namespace(CHEM_FUNCTION.molarMass, 'Each element’s molar mass, which a substance’s is worked out from', elementMembers(), { internal: MOLAR_MASS_INSTEAD }),
  new TotalFunction(),
  new ReactionFunction(names),
  new BlockMember(SPECIES_BLOCK, 'Names for species, usable wherever braces take a formula: dietzeite = {7Ca(IO3)2*8CaCrO4}, then {dietzeite}'),
])
