/**
 * Vectors as an engine module: a vector is a tuple (the core's) with a look of
 * its own. Typed `<3.0, 4.0> N` (or `@vector(…)`), it's shown ⟨3.0, 4.0⟩ N, or with
 * unit vectors, (3.0 î + 4.0 ĵ) N, with `F:ijk`; `F:xyz` makes its components
 * variables (F_x, F_y); dot(a, b) and cross(a, b) are written a · b and a × b.
 * Everything that works on tuples works on vectors: this only adds how they're
 * written and shown.
 */
import {
  ARGUMENT_JOIN, type DerivedVariable, EngineModule, type Expansion, FunctionMember, type Member, tupleOfValues, type Value, type CallExpr, type Expr,
  type ModuleGrammar, type ModuleHost, needsBrackets, type PartWriter, SETTING_PLACE, type SettingPlace, SIDE, libraryFunction,
} from '../../lib/plugin.ts'
import { componentsOf } from './components.ts'
import { crossProduct } from './products.ts'
import { VECTOR_GRAMMAR, VECTOR_WRITERS, VECTORS_ID } from './grammar.ts'
import { VECTOR_TUPLE_LOOKS } from './looks.ts'
import {
  COMPONENTS_SETTING, CROSS, UNIT_VECTOR_SETTING, VECTOR_BRACKETS, VECTOR_CALL, VECTOR_FUNCTION, VECTOR_PRODUCTS, VECTOR_SETTINGS,
} from './syntax.ts'
import { VECTOR_TOPICS } from './language.ts'
import type { PlacedTopic } from '../../lib/plugin.ts'

/** Whether a function is a vector product, written as an operator. */
const isProduct = (name: string): name is keyof typeof VECTOR_PRODUCTS => Object.hasOwn(VECTOR_PRODUCTS, name)

/** `@vector(3.0, 4.0) N`: a vector, the same as `<3.0, 4.0> N`. */
class VectorFunction extends FunctionMember {
  readonly parameters = 'x, y, …'

  constructor() {
    super(VECTOR_CALL, 'A vector, the same as <x, y, …>')
  }

  expand(args: readonly string[]): Expansion {
    return { text: `${VECTOR_FUNCTION}(${args.join(ARGUMENT_JOIN)})` }
  }
}

export class VectorModule extends EngineModule {
  readonly id = VECTORS_ID

  /** Its topics of the language tree: what's said about its features, with examples the tests check (language.ts). */
  override languageTopics(): readonly PlacedTopic[] {
    return VECTOR_TOPICS
  }

  // -------------------------------------------------------------------------
  // Shared
  // -------------------------------------------------------------------------

  /**
   * VECTOR_FUNCTION(3.0, 4.0): a tuple like any other (so everything that works
   * on tuples works on it); and cross(a, b) taking a vector in a plane as one in
   * space, its z 0 (products.ts), in place of the library's, which it hands
   * anything else to (taken now, before it's replaced).
   */
  override functions() {
    return {
      adding: { [VECTOR_FUNCTION]: (...values: Value[]) => tupleOfValues(values) },
      replacing: { [CROSS]: crossProduct(libraryFunction(CROSS)) },
    }
  }

  /** `@vector(3.0, 4.0)`, the same as `<3.0, 4.0>`. */
  /** Its part of a sheet's tree: a vector, `<3.0, 4.0>`, read as a node. */
  override grammar(): ModuleGrammar {
    return VECTOR_GRAMMAR
  }

  override builtinMembers(): Member[] {
    return [new VectorFunction()]
  }

  /** `<3.0, 4.0>` → `VECTOR_FUNCTION(3.0, 4.0)` (with a unit, it's in a quantity: the core writes that). */
  override writers(): Readonly<Record<string, PartWriter>> {
    return VECTOR_WRITERS
  }

  override bareTupleHint(bare: string): string {
    return `for a vector, write <${bare.slice(1, -1)}>`
  }

  override readonly lineSettings: Readonly<Record<string, string>> = {
    [UNIT_VECTOR_SETTING]: 'a vector with unit vectors: (3.0 î + 4.0 ĵ) N',
    [COMPONENTS_SETTING]: 'a vector’s components as variables too: F_x, F_y, F_z',
  }

  override settingProblem(name: string, setting: string, place: SettingPlace): string | undefined {
    if (place === SETTING_PLACE.unpacked && VECTOR_SETTINGS.includes(setting)) {
      return `${name}:${setting} is for a vector, but an unpacked name gets a single value.`
    }
    if (place === SETTING_PLACE.functionResult && setting === COMPONENTS_SETTING) {
      return `${name}:${COMPONENTS_SETTING} isn't available on a function; use it on the variable that stores the result.`
    }
    return undefined
  }

  // -------------------------------------------------------------------------
  // Per calculator
  // -------------------------------------------------------------------------

  /** ⟨3.0, 4.0⟩, and dot and cross products as operators, F · d and a × b (unless the sheet has its own dot or cross). */
  override functionTex(n: CallExpr, tex: (n: Expr) => string, host: ModuleHost): string | undefined {
    const name = n.fn.name
    if (name === VECTOR_FUNCTION) return `${VECTOR_BRACKETS.open}${n.args.map(tex).join(', ')}${VECTOR_BRACKETS.close}`
    if (!isProduct(name) || n.args.length !== 2 || typeof host.value(name) === 'function') return undefined
    // (Bracketing an argument only where it needs it, such as a sum.)
    const [a, b] = n.args.map((arg, i) => {
      const written = tex(arg)
      return needsBrackets(arg, i === 0 ? SIDE.left : SIDE.right) ? `\\left(${written}\\right)` : written
    })
    return ` ${a} ${VECTOR_PRODUCTS[name]} ${b}`
  }

  override readonly tupleLooks = VECTOR_TUPLE_LOOKS

  /** `F:xyz`: its components, F_x, F_y (and F_z). */
  override derivedVariables(name: string, value: unknown, settings: readonly string[]): DerivedVariable[] {
    return settings.includes(COMPONENTS_SETTING) ? componentsOf(name, value) : []
  }
}
