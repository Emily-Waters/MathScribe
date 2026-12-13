/**
 * Vectors as an engine module: a vector is a tuple (the core's) with a look of
 * its own. Typed `<3.0, 4.0> N` (or `@vector(…)`), it's shown ⟨3.0, 4.0⟩ N, or with
 * unit vectors, (3.0 î + 4.0 ĵ) N, with `F:ijk`; `F:xyz` makes its components
 * variables (F_x, F_y); dot(a, b) and cross(a, b) are written a · b and a × b.
 * Everything that works on tuples works on vectors: this only adds how they're
 * written and shown.
 */
import {
  ARGUMENT_JOIN, type DerivedVariable, EngineModule, type Expansion, FunctionMember, tupleOfValues, type Value, type CallExpr, type Expr,
  type ModulePart, type ModuleHost, needsBrackets, SETTING_PLACE, type SettingPlace, SIDE, libraryFunction,
} from '../../lib/plugin.ts'
import { componentsOf } from './components.ts'
import { crossProduct } from './products.ts'
import { VECTOR_PARTS, VECTORS_ID } from './grammar.ts'
import { VECTOR_TUPLE_LOOKS } from './looks.ts'
import {
  COMPONENTS_SETTING, CROSS, UNIT_VECTOR_SETTING, VECTOR_BRACKETS, VECTOR_CALL, VECTOR_FUNCTION, VECTOR_PRODUCTS,
} from './syntax.ts'
import { VECTOR_TOPICS } from './language.ts'
import { CallTex, LineSetting, MathsFunction, topicParts } from '../../lib/plugin.ts'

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

/** A vector's setting after its name: for a vector, so not on an unpacked name, which gets a single value. */
class VectorSetting extends LineSetting {
  override problem(name: string, place: SettingPlace): string | undefined {
    return place === SETTING_PLACE.unpacked ? `${name}:${this.name} is for a vector, but an unpacked name gets a single value.` : undefined
  }
}

/** `:components`, its components as variables too: on the variable that stores a vector, not a function's result. */
class ComponentsSetting extends VectorSetting {
  override problem(name: string, place: SettingPlace): string | undefined {
    if (place === SETTING_PLACE.functionResult) return `${name}:${this.name} isn't available on a function; use it on the variable that stores the result.`
    return super.problem(name, place)
  }
}

/** A dot or cross product as an operator, F · d and a × b (unless the sheet has its own dot or cross). */
function productTex(n: CallExpr, tex: (n: Expr) => string, host: ModuleHost): string | undefined {
  const name = n.fn.name
  if (!isProduct(name) || n.args.length !== 2 || typeof host.value(name) === 'function') return undefined
  // (Bracketing an argument only where it needs it, such as a sum.)
  const [a, b] = n.args.map((arg, i) => {
    const written = tex(arg)
    return needsBrackets(arg, i === 0 ? SIDE.left : SIDE.right) ? `\\left(${written}\\right)` : written
  })
  return ` ${a} ${VECTOR_PRODUCTS[name]} ${b}`
}

/**
 * Its parts: a vector, `<3.0, 4.0>`, read as a node (grammar.ts);
 * VECTOR_FUNCTION(3.0, 4.0), a tuple like any other (so everything that works
 * on tuples works on it); cross(a, b) taking a vector in a plane as one in
 * space, its z 0 (products.ts), in place of the library's, which it hands
 * anything else to (taken now, before it's replaced); its settings after a
 * name; and its topics of the language tree (language.ts).
 */
const PARTS: readonly ModulePart[] = [
  ...VECTOR_PARTS,
  new MathsFunction({ name: VECTOR_FUNCTION, fn: (...values: Value[]) => tupleOfValues(values) }),
  new MathsFunction({ name: CROSS, fn: crossProduct(libraryFunction(CROSS)), replaces: true }),
  // (⟨3.0, 4.0⟩, and dot and cross products as operators, F · d and a × b.)
  new CallTex({ names: [VECTOR_FUNCTION], tex: (n, tex) => `${VECTOR_BRACKETS.open}${n.args.map(tex).join(', ')}${VECTOR_BRACKETS.close}` }),
  new CallTex({ names: Object.keys(VECTOR_PRODUCTS), tex: productTex }),
  new VectorSetting({ name: UNIT_VECTOR_SETTING, describes: 'a vector with unit vectors: (3.0 î + 4.0 ĵ) N' }),
  new ComponentsSetting({ name: COMPONENTS_SETTING, describes: 'a vector’s components as variables too: F_x, F_y, F_z' }),
  ...topicParts(VECTOR_TOPICS),
]

export class VectorModule extends EngineModule {
  readonly id = VECTORS_ID

  // -------------------------------------------------------------------------
  // Shared
  // -------------------------------------------------------------------------

  /** Its parts (above). */
  override parts(): readonly ModulePart[] {
    return [...PARTS, new VectorFunction()]
  }

  override bareTupleHint(bare: string): string {
    return `for a vector, write <${bare.slice(1, -1)}>`
  }

  // -------------------------------------------------------------------------
  // Per calculator
  // -------------------------------------------------------------------------

  override readonly tupleLooks = VECTOR_TUPLE_LOOKS

  /** `F:xyz`: its components, F_x, F_y (and F_z). */
  override derivedVariables(name: string, value: unknown, settings: readonly string[]): DerivedVariable[] {
    return settings.includes(COMPONENTS_SETTING) ? componentsOf(name, value) : []
  }
}
