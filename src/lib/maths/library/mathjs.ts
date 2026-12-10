/**
 * The maths library's adapter, as mathjs: the only file that imports mathjs.
 * Everything else uses the interface (index.ts), MathScribe's own names for
 * what's here, so changing library means writing this file again.
 *
 * What an expression is (an `Expr`: a call's `fn` and `args`, a symbol's
 * `name`, an operator's `fn` and `op`) is mathjs's node's shape, kept as
 * MathScribe's contract: another library would be read into that shape here.
 *
 * (While the code moves behind the interface, the engine's math.ts reaches the
 * instance, `math`, directly: see "Maths library behind one interface" in TODO.md.)
 */
import {
  all, create, isAssignmentNode, isComplex, isConditionalNode, isConstantNode, isFunctionAssignmentNode, isFunctionNode, isMatrix,
  isOperatorNode, isParenthesisNode, isRelationalNode, isSymbolNode, isUnit,
  type AssignmentNode, type ConditionalNode, type ConstantNode, type EvalFunction, type FormatOptions, type FunctionAssignmentNode,
  type FunctionNode, type MathNode, type MathType, type Matrix, type OperatorNode, type ParenthesisNode,
  type SymbolNode, type Unit,
} from 'mathjs'
import { words } from '../../syntax/patterns.ts'
import { LOGARITHM } from '../../syntax/lexical.ts'
import { ESCAPE_IN_TEXT, MATHJS_SAYS, UNDEFINED_SYMBOL, OP_SYMBOL, TEXT_ESCAPE, TEXT_LITERAL, UNIT_LOOKS } from './syntax.ts'

/** The library's instance: the one every sheet works with, so units and functions added to it work everywhere. */
export const math = create(all)

// ---------------------------------------------------------------------------
// MathScribe's names for the library's kinds
// ---------------------------------------------------------------------------

/** Anything an expression gives: a number, a quantity, a tuple, text. */
export type Value = MathType
/** A number with a unit: `9.81 m/s^2`. */
export type Quantity = Unit
/** A matrix (a one-dimensional one is a tuple: isTuple). */
export type ValueMatrix = Matrix
/** A parsed expression. */
export type Expr = MathNode
/** A call: `sqrt(x)`, its `fn` (with its `name`) and `args`. */
export type CallExpr = FunctionNode
/** A name: `x`, its `name`. */
export type SymbolExpr = SymbolNode
/** An operator and what it works on: `a * b`, its `fn` (OP), `op` (OP_SYMBOL) and `args`. */
export type OperatorExpr = OperatorNode
/** A value written in it, a number or text: its `value`. */
export type ConstantExpr = ConstantNode<number | string>
/** Brackets around an expression: its `content`. */
export type ParenExpr = ParenthesisNode
/** `x = …`: its `name` and `value`. */
export type AssignExpr = AssignmentNode
/** `f(x) = …`: its `name`, `params` and `expr`. */
export type FunctionAssignExpr = FunctionAssignmentNode
/** `c ? a : b`: its `condition`, `trueExpr` and `falseExpr`. */
export type ConditionalExpr = ConditionalNode
/** An expression made ready to evaluate, again and again: `evaluate(scope)`. */
export type CompiledExpr = EvalFunction

// ---------------------------------------------------------------------------
// What each is
// ---------------------------------------------------------------------------

export const isCall = isFunctionNode
export const isSymbol = isSymbolNode
export const isOperator = isOperatorNode
export const isConstant = isConstantNode
export const isParen = isParenthesisNode
export const isAssign = isAssignmentNode
export const isFunctionAssign = isFunctionAssignmentNode
export const isConditional = isConditionalNode
/** A chain of comparisons: `a < b <= c`. */
export const isComparisonChain = isRelationalNode
export const isQuantity = isUnit
export const isValueMatrix = isMatrix
/** A value with an imaginary part, alone or in a quantity: sqrt(-4) is 2i. (MathScribe's values are real.) */
export const isComplexValue = (v: unknown): boolean => isComplex(v) || (isUnit(v) && isComplex(v.value))

// ---------------------------------------------------------------------------
// The library's names for what MathScribe works with
// ---------------------------------------------------------------------------

/** Each operator's name in the library: an OperatorExpr's `fn` (`2 * x` is `multiply`). */
export const OP = {
  add: 'add',
  subtract: 'subtract',
  multiply: 'multiply',
  divide: 'divide',
  pow: 'pow',
  unaryMinus: 'unaryMinus',
  unaryPlus: 'unaryPlus',
  /** A conversion, `2 m to cm`. */
  to: 'to',
} as const
export type Op = (typeof OP)[keyof typeof OP]

/** The library's names for comparisons: `<`, `<=`, `>`, `>=`, `==`, `!=`. */
export const COMPARISONS: ReadonlySet<string> = new Set(['smaller', 'smallerEq', 'larger', 'largerEq', 'equal', 'unequal'])

// (The symbol each is written with, the units with a look of their own, and mathjs's wording of its errors: syntax.ts.)
export { OP_SYMBOL, UNIT_LOOKS }

/**
 * Functions the engine calls by name in the text it gives the library (a
 * CallExpr's `fn.name`): `9.81 m/s^2` is read as 9.81 * unit("m/s^2").
 */
export const FN = {
  unit: 'unit',
  /** A number kept as typed, so 2.00 keeps its sig figs: lit("2.00") (the engine adds it). */
  literal: 'lit',
  /** The library's own functions that @solve(…) undoes, and the engine treats specially. */
  sqrt: 'sqrt',
  cbrt: 'cbrt',
  exp: 'exp',
  log: 'log',
  log10: 'log10',
  log2: 'log2',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  asin: 'asin',
  acos: 'acos',
  atan: 'atan',
  abs: 'abs',
} as const

/** The library's built-in constants the engine uses by name. */
export const MATH_CONSTANT = { pi: 'pi', e: 'e' } as const

/** The library's other word for a conversion, besides `to`: `2 m in cm`. */
export const LIBRARY_IN = 'in'

/** Units the engine works with by name. */
export const UNIT = {
  /** Angles are worked out in radians. */
  radian: 'rad',
  mole: 'mol',
  gram: 'g',
  litre: 'L',
  /** Molarity, mol/L: made by the engine (the library doesn't have it). */
  molar: 'M',
} as const

/** The library's names for the base dimensions the engine reads. */
export const BASE_DIMENSION = { mass: 'MASS', amount: 'AMOUNT_OF_SUBSTANCE' } as const


// ---------------------------------------------------------------------------
// Expressions: read, worked out, looked through, rewritten, typeset, made
// ---------------------------------------------------------------------------

/** Names and their values that look themselves up, as a Map does (the engine's scopes). */
export interface ScopeMap {
  get(name: string): unknown
  has(name: string): boolean
  set(name: string, value: unknown): unknown
  keys(): Iterable<string>
}

/** The names an expression is worked out with, and their values. */
export type Scope = ScopeMap | Record<string, unknown>

/**
 * Expressions read, by their text. A sheet is worked out again on every edit,
 * nearly all of its lines as they were, and the engine reads a line's text more
 * than once as it works it out; reading depends on the text alone. (So an
 * expression read is shared: it's never changed in place, only copied, as
 * `transform` and `copyExpr` do.)
 */
const parsed = new Map<string, Expr>()

/** How many expressions are kept read (as many as the tree keeps lexed: tree/lexer.ts). */
const PARSED_CACHE_SIZE = 20_000

/**
 * Expressions compiled. What compiling makes depends on the library's names
 * (whether a name is a function of its own, or a unit), so it's emptied when a
 * function or unit is added.
 */
let compiled = new WeakMap<Expr, CompiledExpr>()

/**
 * Text in quotes with its backslashes as typed, so LaTeX in it is LaTeX:
 * `"$\theta$"` is \theta, where mathjs would read `\t` as a tab. Only `\"` (a
 * quote in the text) and `\\` (a backslash) are escapes.
 */
const keepBackslashes = (literal: string) =>
  literal.replace(ESCAPE_IN_TEXT, (escape, escaped?: string) => (escaped ? escape : TEXT_ESCAPE + TEXT_ESCAPE))

/** Text as an expression (as the library reads it: see `source` for writing what it reads). */
export function parse(text: string): Expr {
  const kept = parsed.get(text)
  if (kept) return kept
  const expr = math.parse(text.replace(TEXT_LITERAL, keepBackslashes))
  // (Oldest first out: a Map keeps the order its keys were added.)
  if (parsed.size >= PARSED_CACHE_SIZE) parsed.delete(parsed.keys().next().value!)
  parsed.set(text, expr)
  return expr
}

/** Arithmetic's operators (+ − × ÷ ^): those that work a temperature on a scale with a zero of its own out in kelvin. */
export const ARITHMETIC: ReadonlySet<string> = new Set([OP.add, OP.subtract, OP.multiply, OP.divide, OP.pow])

/** The unit a temperature on a scale with a zero of its own (°C, °F) is worked out in. */
const KELVIN = 'K'

/** Whether a part is a unit alone, `unit("m/s^2")`: a unit, not a value. */
const isUnitAlone = (node: MathNode) => isFunctionNode(node) && node.fn.name === FN.unit

/** Whether a part is a number with its unit, `20.0 * unit("celsius")`: one value, as typed. */
const isNumberWithUnit = (node: MathNode) => isOperatorNode(node) && node.fn === OP.multiply && node.args.length === 2 && isUnitAlone(node.args[1])

/**
 * A temperature on a scale with a zero of its own (20 °C, 68 °F) in kelvin, as
 * arithmetic needs it (anything else as it is). The library would otherwise
 * drop the zero in a product, working 2 × 20 °C out as 40 °C.
 */
const inKelvin = (value: unknown): unknown => (onOffsetScale(value) ? value.to(KELVIN) : value)

/**
 * An expression as it's worked out: each value of arithmetic's (+ − × ÷ ^)
 * taken in kelvin if it's a temperature on a scale with a zero of its own, so
 * 75 °C − 0 °C is 75 K, and (m₁ × 0 °C + m₂ × 75 °C) / (m₁ + m₂) is a
 * temperature in K; a number with its unit, 20.0 °C, stays one value as typed.
 * (inKelvin is called as the value of its own node: it has no name to clash with a sheet's.)
 */
function withTemperaturesInKelvin(node: MathNode): MathNode {
  const inner = node.map((child) => withTemperaturesInKelvin(child))
  if (!isOperatorNode(inner) || !ARITHMETIC.has(inner.fn) || isNumberWithUnit(inner)) return inner
  const args = inner.args.map((arg) => (isUnitAlone(arg) ? arg : new math.FunctionNode(new math.ConstantNode(inKelvin as never) as never, [arg])))
  return new math.OperatorNode(inner.op as never, inner.fn as never, args, inner.implicit)
}

/**
 * The names in an expression used as values (not called) that are only the
 * library's functions: `diff` in `diff * 2`, `sqrt` with no brackets. Unless the
 * sheet has a value of that name, each is a name with no value: the library
 * would otherwise work with the function itself, and fail somewhere further on.
 */
function functionsAsValues(expr: Expr): string[] {
  const names = new Set<string>()
  expr.traverse((node, path, parent) => {
    if (!isSymbolNode(node) || (parent && isFunctionNode(parent) && path === CALLEE_PATH)) return
    if (isLibraryFunction(node.name)) names.add(node.name)
  })
  return [...names]
}

/** Where a function node keeps what it calls, as the library's traversal names it. */
const CALLEE_PATH = 'fn'

/** Whether a scope has a value of a name. */
const scopeHas = (scope: Scope, name: string) => (isScopeMap(scope) ? scope.has(name) : name in scope)
const isScopeMap = (scope: Scope): scope is ScopeMap => typeof (scope as ScopeMap).has === 'function'

/** An expression made ready to work out, again and again with different values (evaluateCompiled). */
export function compile(expr: Expr): CompiledExpr {
  let code = compiled.get(expr)
  if (!code) {
    const made = withTemperaturesInKelvin(expr).compile()
    // (A function's name used as a value is a name with no value, unless the sheet has one of that name: functionsAsValues.)
    const loose = functionsAsValues(expr)
    code = loose.length ? {
      evaluate: (scope: Scope = {}) => {
        const missing = loose.find((name) => !scopeHas(scope, name))
        if (missing !== undefined) throw new Error(`${UNDEFINED_SYMBOL} ${missing}`)
        return made.evaluate(scope)
      },
    } : made
    compiled.set(expr, code)
  }
  return code
}

/** A compiled expression worked out with these values. */
export const evaluateCompiled = (code: CompiledExpr, scope: Scope = {}): unknown => code.evaluate(scope)

/** An expression worked out with these values. */
export const evaluate = (expr: Expr, scope: Scope = {}): unknown => compile(expr).evaluate(scope)

/** Text read and worked out with these values. */
export const evaluateText = (text: string, scope: Scope = {}): unknown => compile(math.parse(text)).evaluate(scope)

/** Where a part of an expression is in the part it's in: `fn` for what a call calls, `args[0]`, `content`, … */
export type ExprPath = string

/** Every part of an expression (itself too) that `test` says yes to, in order. */
export const findAll = (expr: Expr, test: (part: Expr, path: ExprPath, parent: Expr | null) => boolean): Expr[] =>
  expr.filter(test as never)

/** An expression with each part `change` gives another for replaced (itself first; a part it changes isn't looked inside). */
export const transform = (expr: Expr, change: (part: Expr, path: ExprPath, parent: Expr | null) => Expr): Expr =>
  expr.transform(change as never)

/** An expression with each of its own parts (one level down) changed by `change`; the parts' parts are `change`'s to look into. */
export const mapParts = (expr: Expr, change: (part: Expr, path: ExprPath, parent: Expr) => Expr): Expr =>
  expr.map(change as never)

/** A copy of an expression, every part of it, to change without changing it. */
export const copyExpr = (expr: Expr): Expr => expr.cloneDeep()

/** log2(x) as a sheet writes it: log(x, 2). */
const BINARY_BASE = 2

/**
 * A call as a sheet writes it, where the library's name for it isn't the
 * sheet's: its logarithms (LOGARITHM), the library's log(x) as ln(x), log10(x)
 * as log(x), log2(x) as log(x, 2). Undefined for any other part.
 */
function sheetCall(node: MathNode): MathNode | undefined {
  if (!isFunctionNode(node)) return undefined
  const [x] = node.args
  const called = (name: string, args: MathNode[]) => new math.FunctionNode(new math.SymbolNode(name), args)
  if (node.fn.name === FN.log && node.args.length === 1) return called(LOGARITHM.natural, [x])
  if (node.fn.name === FN.log10) return called(LOGARITHM.common, [x])
  if (node.fn.name === FN.log2) return called(LOGARITHM.common, [x, new math.ConstantNode(BINARY_BASE)])
  return undefined
}

/**
 * An expression as text, as the library writes it but with each call as a
 * sheet writes it (sheetCall), so it reads as the same expression again: the
 * body @solve rearranges a function's into is read as the function's.
 */
export const exprText = (expr: Expr): string =>
  expr.toString({ handler: (node: MathNode, options: object) => sheetCall(node)?.toString(options) })

/**
 * How an expression is typeset: brackets where needed, an implicit product
 * unmarked, and `handler`, which typesets a part its own way (or undefined to
 * leave it to the library), for each part, the parts it's given too.
 */
export interface TexOptions {
  readonly handler?: (part: Expr, options: TexOptions) => string | undefined
}

/** An expression as LaTeX: the library's, with `options`' handler first for each part. */
export const exprTex = (expr: Expr, options?: TexOptions): string =>
  expr.toTex(options ? ({ parenthesis: 'auto', implicit: 'hide', ...options } as object) : undefined)

/** A name: `x`. */
export const symbol = (name: string): SymbolExpr => new math.SymbolNode(name)

/** A call: what's called (a name, or the call's own `fn` to keep it), and its arguments. */
export const call = (fn: string | SymbolExpr, args: readonly Expr[]): CallExpr =>
  new math.FunctionNode(typeof fn === 'string' ? new math.SymbolNode(fn) : fn, [...args])

/** An operator and what it works on: `operator(OP.multiply, [a, b])`. */
export const operator = (op: Op, args: readonly Expr[]): OperatorExpr =>
  new math.OperatorNode(OP_SYMBOL[op] as never, op as never, [...args])

/** A value written in an expression: a number, or text. */
export const constant = (value: number | string): ConstantExpr => new math.ConstantNode(value)

/** Brackets around an expression. */
export const paren = (content: Expr): ParenExpr => new math.ParenthesisNode(content)

/** `name = value`. */
export const assign = (name: SymbolExpr, value: Expr): AssignExpr => new math.AssignmentNode(name, value)

// ---------------------------------------------------------------------------
// Algebra
// ---------------------------------------------------------------------------

/** An expression differentiated by one of its names, as an expression: d/dx of x^2 * sin(x). */
export const derivative = (expr: Expr, name: string): Expr => math.derivative(expr, name)

/** An expression made simpler, as an expression (`2 * x + x` → 3 x); `rules`: the library's own, given back to it as they are. */
export const simplify = (expr: Expr, rules?: unknown): Expr =>
  (rules === undefined ? math.simplify(expr) : math.simplify(expr, rules as never))

/**
 * What the library reads, written by MathScribe (writer.ts): a number with
 * its unit, a unit alone, and a number kept as typed (so 2.00 keeps its sig figs).
 */
export const source = {
  /** `9.81 m/s^2` → `(9.81 * unit("m/s^2"))`. */
  quantity: (value: string, unit: string) => `(${value} * ${FN.unit}("${unit}"))`,
  /** A unit on its own (after `to`): `unit("km/h")`. */
  unit: (unit: string) => `${FN.unit}("${unit}")`,
  /** A number as typed, `2.00` → `lit("2.00")`: worth 2, but written 2.00. */
  literal: (typed: string) => `${FN.literal}("${typed}")`,
} as const

// ---------------------------------------------------------------------------
// Values: quantities, tuples and arithmetic
// ---------------------------------------------------------------------------

/** A one-dimensional matrix: a tuple like (x, y, z). */
export const isTuple = (v: unknown): v is ValueMatrix => isMatrix(v) && (v as Matrix).size().length === 1

/** A quantity: a number in a unit, `quantity(9.81, 'm/s^2')`, or a unit's text alone, `quantity('m/s^2')` (one of it). */
export function quantity(value: number | string, unit?: string): Quantity {
  return unit === undefined ? math.unit(value as string) : math.unit(value as number, unit)
}

/** A quantity's number in a unit (`magnitude(q, 'cm')`), or in its own (no unit given; '' for a unitless one). */
export const magnitude = (q: Quantity, unit?: string): number => q.toNumber(unit)

/**
 * Whether a value is a temperature on a scale with a zero of its own, 20 °C or
 * 68 °F (a reading, which arithmetic works out in kelvin), rather than a
 * quantity with such a unit among others (J/(g·°C), where a degree is a size).
 */
export function onOffsetScale(value: unknown): value is Quantity {
  if (!isUnit(value) || value.units.length !== 1) return false
  const [part] = value.units
  return !!part.unit.offset && part.power === 1
}

/** A temperature's number in kelvin (onOffsetScale's: 20 °C is 293.15; its baseMagnitude, as the library keeps it, is 20). */
export const kelvinOf = (q: Quantity): number => q.toNumber(KELVIN)

/** A quantity's number in its unit's base, the SI units its dimension is made of (null if it has none). */
export const baseMagnitude = (q: Quantity): number | null => q.value

/** A quantity in another unit of its kind, by its text or as another quantity's. */
export const convert = (q: Quantity, unit: string | Quantity): Quantity => q.to(unit as string)

/** A quantity's unit, as text: `m/s^2`. */
export const unitText = (q: Quantity): string => q.formatUnits()

/** Whether two quantities are of one kind (a length and a length), whatever their units. */
export const sameDimension = (a: Quantity, b: Quantity): boolean => a.equalBase(b)

/**
 * One unit of a quantity's, with its power: `m` and `s`, -2, of m/s^2; its
 * prefix (`k` of km, '' for none); `offset`: one with a zero of its own (°C).
 */
export interface UnitPart {
  readonly name: string
  readonly prefix: string
  readonly power: number
  readonly offset: boolean
}

/** A quantity's units, each with its power. */
export const unitParts = (q: Quantity): UnitPart[] => q.units.map((p) => ({
  name: p.unit.name,
  // (mathjs's types call `prefix` a string; at runtime it's a { name } object.)
  prefix: (p.prefix as unknown as { name?: string } | undefined)?.name ?? '',
  power: p.power,
  offset: !!p.unit.offset,
}))

/** A copy of a quantity with another number in its unit's base (baseMagnitude). */
export function withBaseMagnitude(q: Quantity, base: number): Quantity {
  const u = q.clone()
  u.value = base
  return u
}

/** A quantity in SI units. */
export const inSI = (q: Quantity): Quantity => q.toSI()

/** A copy of a quantity, to change without changing it. */
export const copyQuantity = (q: Quantity): Quantity => q.clone()

/** Whether a quantity keeps the prefix it has (5.0 mm stays in mm), rather than the library choosing one. */
export const hasFixedPrefix = (q: Quantity): boolean => q.fixPrefix

/** Keep a quantity's prefix as it is, from now on: this quantity, not a copy. */
export function fixPrefix(q: Quantity): void {
  q.fixPrefix = true
}

/** A copy of a quantity that keeps the prefix it has. */
export function withFixedPrefix(q: Quantity): Quantity {
  const u = q.clone()
  u.fixPrefix = true
  return u
}

/** Keep a quantity's units as they're given, from now on (mol EDTA stays so, not simplified): this quantity, not a copy. */
export function keepUnitsAsGiven(q: Quantity): Quantity {
  q.skipAutomaticSimplification = true
  return q
}

/** The prefix the library would choose for a quantity's value (k for 1500 m), if any. */
export const bestPrefix = (q: Quantity): string | undefined =>
  (q.clone() as unknown as { _bestPrefix?: () => { name: string } | undefined })._bestPrefix?.()?.name

/** Every unit the library knows, by name. */
export const unitNames = (): string[] => Object.keys(math.Unit.UNITS)

/** Whether a unit's name is one the library knows without a number (a unit of its own, `m`, not `mm`'s prefix). */
export const isValuelessUnit = (name: string): boolean => math.Unit.isValuelessUnit(name)

/** How a value is written as text: its significant digits, its notation. */
export type ValueFormat = FormatOptions

/** A value as text, `9.81 m / s^2`, as the library writes it. */
export const formatValue = (v: unknown, format?: ValueFormat | number): string => math.format(v as MathType, format as FormatOptions)

/** A tuple of values. */
export const tupleOf = (values: readonly Value[]): ValueMatrix => math.matrix(values as never)

/** A matrix's values, in order. */
export const valuesOf = (m: ValueMatrix): Value[] => m.toArray() as Value[]

/** A matrix with each value changed. */
export const mapValues = (m: ValueMatrix, fn: (v: Value) => Value): ValueMatrix => math.map(m, fn as never) as ValueMatrix

export const add = (a: Value, b: Value): Value => math.add(a as never, b as never) as Value
export const subtract = (a: Value, b: Value): Value => math.subtract(a as never, b as never) as Value
export const multiply = (a: Value, b: Value): Value => math.multiply(a as never, b as never) as Value
export const divide = (a: Value, b: Value): Value => math.divide(a as never, b as never) as Value
export const abs = (v: Value): Value => math.abs(v as never) as Value
export const sqrt = (v: Value): Value => math.sqrt(v as never) as Value
export const isZero = (v: Value): boolean => math.isZero(v as never) as boolean
export const larger = (a: Value, b: Value): boolean => math.larger(a as never, b as never) as boolean
export const smaller = (a: Value, b: Value): boolean => math.smaller(a as never, b as never) as boolean

// ---------------------------------------------------------------------------
// Adding to the library: units and functions
// ---------------------------------------------------------------------------

/** A function as the library holds it: what it does, and how it's written in LaTeX, if it says. */
export type LibraryFunction = ((...args: never[]) => unknown) & { toTex?: unknown }

/** The library's function of a name, as it is now (to wrap it, or call it as it was). */
export const libraryFunction = (name: string): LibraryFunction => math[name as keyof typeof math] as unknown as LibraryFunction

/** Whether a name is one of the library's own (or added to it): a function, `sqrt`, or a constant, `pi`. */
export const isLibraryName = (name: string): boolean => name in math

/** Whether the library has a function of a name (`sqrt`), its own or one added to it. */
export const isLibraryFunction = (name: string): boolean => typeof (math as unknown as Record<string, unknown>)[name] === 'function'

/** Add functions to the library, by name; `replace`: in place of its own of those names. */
export function defineFunctions(functions: Readonly<Record<string, unknown>>, replace = false): void {
  math.import(functions as never, replace ? { override: true } : {})
  compiled = new WeakMap()
}

/**
 * Add a unit to the library: its name; what it is in others (`1 mol/L`), or
 * none for a unit of its own, a dimension of its own; and whether prefixes go
 * before it (mM).
 */
export function defineUnit(name: string, definition: string | undefined, prefixes: boolean): void {
  if (definition === undefined) math.createUnit(name)
  else math.createUnit(name, { definition, prefixes: prefixes ? 'short' : 'none' })
  compiled = new WeakMap()
}

/** Whether a quantity's units cancel, leaving a number (m/mm). */
export const isDimensionless = (q: Quantity): boolean => q.dimensions.every((d) => d === 0)

/** How many of a base dimension a quantity's unit has: mass in g/mol is 1 (see BASE_DIMENSION). */
export const dimensionPower = (q: Quantity, dimension: string): number =>
  q.dimensions[math.Unit.BASE_DIMENSIONS.indexOf(dimension)] ?? 0

// ---------------------------------------------------------------------------
// What went wrong, as MathScribe reads it
// ---------------------------------------------------------------------------

/** Each kind of problem the library reports that MathScribe says something of its own about. */
export const MATHS_ERROR = words({
  /** A name there's nothing of: `x` with no value. */
  undefinedName: 'undefinedName',
  /** A call to a function there's none of: `table(t)`. */
  undefinedFunction: 'undefinedFunction',
  /** Values in different units added, subtracted or compared (or one with a unit and one without). */
  unitsDiffer: 'unitsDiffer',
  /** A value with a unit given to a function of a plain number: `log(5.0 m)`. */
  needsNumber: 'needsNumber',
  /** A value converted to a unit of another kind: `2 m to s` (`to`: the unit asked for; `from`: the value's, '' for none). */
  cannotConvert: 'cannotConvert',
  /** Text it couldn't read as an expression: `y = x +`. (Where, it says in the text written for it, not the sheet's: the tree says where in the sheet's.) */
  syntax: 'syntax',
  /** Calls gone too deep to work out: a function that calls itself without end, `f(x) = f(x)`. */
  tooDeep: 'tooDeep',
  /** Anything else: its message, as the library says it. */
  other: 'other',
})

/** A problem the library reported, by kind, with what MathScribe needs to say of it. */
export type MathsError =
  | { readonly kind: typeof MATHS_ERROR.undefinedName; readonly name: string }
  | { readonly kind: typeof MATHS_ERROR.undefinedFunction; readonly name: string }
  | { readonly kind: typeof MATHS_ERROR.unitsDiffer }
  | { readonly kind: typeof MATHS_ERROR.needsNumber }
  | { readonly kind: typeof MATHS_ERROR.cannotConvert; readonly to: string; readonly from: string }
  | { readonly kind: typeof MATHS_ERROR.syntax; readonly message: string }
  | { readonly kind: typeof MATHS_ERROR.tooDeep }
  | { readonly kind: typeof MATHS_ERROR.other; readonly message: string }


/**
 * A problem the library reported, by its kind: from the error it threw, or a
 * message that is (or was) its message as it stands, whose names MathScribe may
 * have written as the sheet does already (`Undefined symbol p.slope`).
 */
export function mathsError(problem: unknown): MathsError {
  const message = problem instanceof Error ? problem.message : String(problem)
  const name = MATHJS_SAYS.undefinedName.exec(message)?.[1]
  if (name !== undefined) return { kind: MATHS_ERROR.undefinedName, name }
  const fn = MATHJS_SAYS.undefinedFunction.exec(message)?.[1]
  if (fn !== undefined) return { kind: MATHS_ERROR.undefinedFunction, name: fn }
  if (MATHJS_SAYS.unitsDiffer.test(message) || MATHJS_SAYS.numberAndUnit.test(message)) return { kind: MATHS_ERROR.unitsDiffer }
  if (MATHJS_SAYS.needsNumber.test(message)) return { kind: MATHS_ERROR.needsNumber }
  if (MATHJS_SAYS.needsNumber.test(message)) return { kind: MATHS_ERROR.needsNumber }
  const conversion = MATHJS_SAYS.cannotConvert.exec(message)
  if (conversion) return { kind: MATHS_ERROR.cannotConvert, to: conversion[1], from: conversion[2] }
  if (MATHJS_SAYS.syntax.test(message)) return { kind: MATHS_ERROR.syntax, message }
  if (MATHJS_SAYS.tooDeep.test(message)) return { kind: MATHS_ERROR.tooDeep }
  return { kind: MATHS_ERROR.other, message }
}

/** Whether an expression is one of these operators: `isOp(n, OP.add, OP.subtract)`. */
export function isOp(n: Expr, ...ops: Op[]): n is OperatorExpr {
  return isOperatorNode(n) && (ops as string[]).includes(n.fn)
}
