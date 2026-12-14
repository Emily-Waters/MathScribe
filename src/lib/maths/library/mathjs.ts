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
import { Lru } from '../../lru.ts'
import { words } from '../../syntax/patterns.ts'
import { LOGARITHM } from '../../syntax/lexical.ts'
import { OPERATOR } from '../../syntax/operators.ts'
import { ESCAPE_IN_TEXT, MATHJS_SAYS, UNDEFINED_SYMBOL, OP_SYMBOL, TEXT_ESCAPE, TEXT_LITERAL, UNIT_JOIN, UNIT_LOOKS } from './syntax.ts'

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

/** The library's names for the unit prefixes the engine shows its own way: micro, `u` (um), shown µ. */
export const UNIT_PREFIX = { micro: 'u' } as const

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

/**
 * An expression with each part `change` gives another for replaced (itself
 * first; a part it changes isn't looked inside). A part it leaves, and all
 * inside it, is the same part (expressions are never changed in place), so
 * what's known of it, a number's form as typed (typedNumber), stays.
 */
export const transform = (expr: Expr, change: (part: Expr, path: ExprPath, parent: Expr | null) => Expr): Expr => {
  const walk = (part: Expr, path: ExprPath, parent: Expr | null): Expr => {
    const changed = change(part, path, parent)
    if (changed !== part) return changed
    let same = true
    const mapped = part.map((child, at) => {
      const next = walk(child, at, part)
      same &&= next === child
      return next
    })
    return same ? part : mapped
  }
  return walk(expr, null as never, null)
}

/** An expression with each of its own parts (one level down) changed by `change`; the parts' parts are `change`'s to look into. */
export const mapParts = (expr: Expr, change: (part: Expr, path: ExprPath, parent: Expr) => Expr): Expr =>
  expr.map(change as never)

/**
 * What's known of a part of an expression past what the library keeps of it,
 * from what it was built from: a number's form as typed (typedNumber), a
 * module's own (chemistry's species' units). Kept with the part wherever it
 * goes: a transform leaves it the same part, and copyExpr copies it.
 */
export interface ExprMark<T> {
  /** Mark a part (it's given back). */
  set(expr: Expr, value: T): Expr
  /** What a part is marked with, if it is. */
  get(expr: Expr): T | undefined
}

/** Every kind of mark, for copyExpr to copy. */
const MARKS: WeakMap<Expr, unknown>[] = []

/** A kind of mark of its own (made once, where what it marks is built). */
export function exprMark<T>(): ExprMark<T> {
  const marked = new WeakMap<Expr, T>()
  MARKS.push(marked)
  return {
    set: (expr, value) => {
      marked.set(expr, value)
      return expr
    },
    get: (expr) => marked.get(expr),
  }
}

/** A copy of an expression, every part of it, to change without changing it (what's marked of its parts copied too). */
export const copyExpr = (expr: Expr): Expr => {
  const copy = expr.cloneDeep()
  const [from, to] = [expr, copy].map((e) => e.filter(() => true))
  for (const marked of MARKS) {
    from.forEach((part, i) => {
      if (marked.has(part)) marked.set(to[i], marked.get(part))
    })
  }
  return copy
}

/**
 * Each number built from what a sheet says, as typed (`0.0004`, `2`): so it's
 * shown and counted as typed wherever its node goes, never looked up by its
 * value (which two numbers can share).
 */
const TYPED = exprMark<string>()

/** A number as it was typed, if it's one built from what a sheet says (buildExpr.number); undefined for one worked out. */
export const typedNumber = (expr: Expr): string | undefined => TYPED.get(expr)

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
/**
 * A value as text that's the same exactly when the value is: its kind, its
 * numbers and units, and how a quantity is kept (a fixed prefix, its units as
 * given), inside a tuple or matrix too. Undefined for a function (what one is
 * can't be told from it).
 */
export function valueKey(value: unknown): string | undefined {
  if (typeof value === 'function') return undefined
  let functionInside = false
  const text = JSON.stringify(value, function (this: Record<string, unknown>, key: string, json: unknown) {
    const held = this[key]
    if (typeof held === 'function') functionInside = true
    return isQuantity(held) ? { ...held.toJSON(), asGiven: held.skipAutomaticSimplification === true } : json
  })
  return functionInside ? undefined : text ?? String(value)
}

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
// Expressions built from what a sheet says (core/builder.ts): each by what it
// means, as the tree reads it, the operators by the sheet's own (OPERATOR)
// ---------------------------------------------------------------------------

/** The library's name for each operator between two terms, by the sheet's (parse.js's names for them). */
const BINARY_FN: Readonly<Record<string, string>> = {
  [OPERATOR.or]: 'or', [OPERATOR.xor]: 'xor', [OPERATOR.and]: 'and',
  [OPERATOR.bitOr]: 'bitOr', [OPERATOR.bitXor]: 'bitXor', [OPERATOR.bitAnd]: 'bitAnd',
  [OPERATOR.equal]: 'equal', [OPERATOR.unequal]: 'unequal', [OPERATOR.smaller]: 'smaller', [OPERATOR.larger]: 'larger',
  [OPERATOR.smallerEq]: 'smallerEq', [OPERATOR.largerEq]: 'largerEq',
  [OPERATOR.leftShift]: 'leftShift', [OPERATOR.rightArithShift]: 'rightArithShift', [OPERATOR.rightLogShift]: 'rightLogShift',
  [OPERATOR.to]: OP.to, [OPERATOR.in]: OP.to,
  [OPERATOR.add]: OP.add, [OPERATOR.subtract]: OP.subtract,
  [OPERATOR.multiply]: OP.multiply, [OPERATOR.divide]: OP.divide, [OPERATOR.dotMultiply]: 'dotMultiply', [OPERATOR.dotDivide]: 'dotDivide',
  [OPERATOR.mod]: 'mod', [OPERATOR.percent]: 'mod',
  [OPERATOR.pow]: OP.pow, [OPERATOR.dotPow]: 'dotPow',
}

/** The library's name for each operator before a term, by the sheet's. */
const PREFIX_FN: Readonly<Record<string, string>> = {
  [OPERATOR.subtract]: OP.unaryMinus, [OPERATOR.add]: OP.unaryPlus, [OPERATOR.bitNot]: 'bitNot', [OPERATOR.not]: 'not',
}

/** The library's name for each operator after a term, by the sheet's. */
const POSTFIX_FN: Readonly<Record<string, string>> = { [OPERATOR.factorial]: 'factorial', [OPERATOR.transpose]: 'ctranspose' }

/** The comparisons, which chain (`a < b < c`): two terms are an operator, more a chain. */
const CHAINED: ReadonlySet<string> = new Set([
  OPERATOR.equal, OPERATOR.unequal, OPERATOR.smaller, OPERATOR.larger, OPERATOR.smallerEq, OPERATOR.largerEq,
])

/** An operator node as the library makes a percentage's (its types leave out the last argument, that it is one). */
const PercentageNode = math.OperatorNode as unknown as new (op: string, fn: string, args: Expr[], implicit: boolean, isPercentage: boolean) => Expr

/** How the library's reader tells a name's characters (parse.js's isAlpha and isDigit, kept on its parse function). */
const READS_AS = math.parse as unknown as { isAlpha(c: string, prev: string, next: string): boolean; isDigit(c: string): boolean }

/** What a percentage is out of. */
const PER_CENT = 100

/** The names the library reads as constants, not symbols (parse.js's CONSTANTS and NUMERIC_CONSTANTS). */
const NAMED_CONSTANTS: Readonly<Record<string, unknown>> = { true: true, false: false, null: null, undefined, NaN, Infinity }

/** Whether a number written as typed is worth what it says (`2`), so is a constant; else it's kept as typed (`2.0`, a literal). */
const worthAsTyped = (typed: string) => String(Number(typed)) === typed

/**
 * Expressions made by what they mean (the tree's nodes, core/builder.ts),
 * as the library would read them from their text: each is what `parse`
 * would make of what `source` writes, so a sheet's expression is never
 * written out as text to be read again.
 */
export const buildExpr = {
  /** A number as typed: `2` is 2; `2.00` is kept as typed, worth 2 and written 2.00 (as `source.literal`). */
  number: (typed: string): Expr => {
    const expr = worthAsTyped(typed) ? new math.ConstantNode(Number(typed)) : new math.FunctionNode(new math.SymbolNode(FN.literal), [new math.ConstantNode(typed)])
    TYPED.set(expr, typed)
    return expr
  },
  /** A name; the library's own constants by theirs (`true`, `NaN`), as it reads them. */
  name: (name: string): Expr =>
    (name in NAMED_CONSTANTS ? new math.ConstantNode(NAMED_CONSTANTS[name] as never) : new math.SymbolNode(name)),
  /** Whether characters nothing else reads are a name, as the library reads them (`π`, not `±`): letters, then digits too. */
  isName: (text: string): boolean => {
    const chars = [...text]
    return chars.length > 0 && chars.every((c, i) => READS_AS.isAlpha(c, chars[i - 1] ?? '', chars[i + 1] ?? '') || (i > 0 && READS_AS.isDigit(c)))
  },
  /** Text in quotes, as typed between them (its `\"` a quote, its `\\` a backslash, any other backslash as it is). */
  text: (typed: string): Expr => new math.ConstantNode(typed.replace(ESCAPE_IN_TEXT, (escape, escaped?: string) => escaped ?? escape)),
  /** A unit on its own (after `to`), as the library writes units (`source.unit`). */
  unit: (unit: string): Expr => new math.FunctionNode(new math.SymbolNode(FN.unit), [new math.ConstantNode(unit)]),
  /** A value with a unit, `9.81 m/s^2` (`source.quantity`). */
  quantity: (value: Expr, unit: string | Expr): Expr =>
    new math.ParenthesisNode(new math.OperatorNode(OP_SYMBOL.multiply, OP.multiply, [value, typeof unit === 'string' ? buildExpr.unit(unit) : unit])),
  /** A call of a function by its name. */
  call: (name: string, args: readonly Expr[]): Expr => new math.FunctionNode(new math.SymbolNode(name), [...args]),
  /** An expression in round brackets. */
  group: (content: Expr): Expr => new math.ParenthesisNode(content),
  /** Terms joined by an operator, the sheet's (OPERATOR): two, or a chain of comparisons. Undefined for one the library hasn't. */
  between: (operators: readonly string[], terms: readonly Expr[]): Expr | undefined => {
    if (operators.length > 1 || terms.length !== 2) {
      if (!operators.every((o) => CHAINED.has(o))) return undefined
      return new math.RelationalNode(operators.map((o) => BINARY_FN[o]), [...terms])
    }
    const [op] = operators
    const fn = BINARY_FN[op]
    return fn === undefined ? undefined : new math.OperatorNode(op as never, fn as never, [...terms])
  },
  /** A percentage, `5 %`: the value over 100. */
  percent: (value: Expr): Expr =>
    new PercentageNode(OP_SYMBOL.divide, OP.divide, [value, new math.ConstantNode(PER_CENT)], false, true),
  /** Nothing: an empty expression. */
  nothing: (): Expr => new math.ConstantNode(undefined as never),
  /** Two terms side by side, multiplied: `2 x`. */
  product: (a: Expr, b: Expr): Expr => new math.OperatorNode(OP_SYMBOL.multiply, OP.multiply, [a, b], true),
  /** An operator before a term (`-x`), or after one (`5!`). Undefined for one the library hasn't. */
  applied: (operator: string, term: Expr, after: boolean): Expr | undefined => {
    const fn = (after ? POSTFIX_FN : PREFIX_FN)[operator]
    return fn === undefined ? undefined : new math.OperatorNode(operator as never, fn as never, [term])
  },
  /** `condition ? value : otherwise`. */
  conditional: (condition: Expr, value: Expr, otherwise: Expr): Expr => new math.ConditionalNode(condition, value, otherwise),
  /** A range, `start:end` or `start:step:end` (as written). */
  range: (start: Expr, end: Expr, step?: Expr): Expr => new math.RangeNode(start, end, step),
  /** A list in square brackets, by its rows (one row: a list of values; several: a matrix's). */
  list: (rows: readonly (readonly Expr[])[]): Expr =>
    new math.ArrayNode(rows.length === 1 ? [...rows[0]] : rows.map((row) => new math.ArrayNode([...row]))),
  /** `name = value`. */
  assign: (name: string, value: Expr): Expr => new math.AssignmentNode(new math.SymbolNode(name), value),
  /** `f(x, y) = body`: a function defined. */
  define: (name: string, params: readonly string[], body: Expr): Expr => new math.FunctionAssignmentNode(name, [...params], body),
} as const

/** An expression's shape, as text: each node's kind and what it holds (for comparing two built differently; TOKENS.md 7c). */
export const exprShape = (expr: Expr): string => JSON.stringify(expr, (_key, value: unknown) =>
  (value && typeof value === 'object' && (value as { isNode?: boolean }).isNode ? { type: (value as MathNode).type, ...value } : value))

// ---------------------------------------------------------------------------
// Algebra
// ---------------------------------------------------------------------------

/**
 * How many results of algebra are kept (a derivative, an expression made
 * simpler): a few for each formula a sheet works with.
 */
const ALGEBRA_CACHE_SIZE = 5_000

/** Between the parts of an algebra key: a character no name or shape has. */
const ALGEBRA_JOIN = '\u0000'

/** What algebra gave (an expression), or that it couldn't (what it threw, thrown again). */
type AlgebraResult = { readonly expr: Expr } | { readonly error: unknown }

/**
 * Algebra done, by what was asked (`derivative`, `simplify`), of what (the
 * expression's shape, so the same formula however it was built) and by what
 * name. Slow in the library (simplifying tries its rules over and over) and the
 * same each run, so done once, whatever asks: an uncertainty's working, a
 * solve, anything later. What the library's algebra knows of depends on its
 * names, so it's emptied as `compiled` is, when a function or unit is added.
 * What it gives is shared: like every expression, it's never changed in place
 * (`transform` and `copyExpr` make new ones).
 */
const algebra = new Lru<string, AlgebraResult>(ALGEBRA_CACHE_SIZE)

/** Whether algebra gave the same twice (checking what's kept): the same shape, or the same error. */
const sameAlgebra = (a: AlgebraResult, b: AlgebraResult) => ('expr' in a && 'expr' in b
  ? exprShape(a.expr) === exprShape(b.expr)
  : 'error' in a && 'error' in b && String(a.error) === String(b.error))

/** Algebra's result for a key, done with `work` the first time (thrown again if it threw). */
function algebraOf(key: string, work: () => Expr): Expr {
  const result = algebra.getOrMake(key, () => {
    try {
      return { expr: work() }
    } catch (error) {
      return { error }
    }
  }, sameAlgebra)
  if ('error' in result) throw result.error
  return result.expr
}

/** An expression differentiated by one of its names, as an expression: d/dx of x^2 * sin(x). */
export const derivative = (expr: Expr, name: string): Expr =>
  algebraOf([derivative.name, name, exprShape(expr)].join(ALGEBRA_JOIN), () => math.derivative(expr, name))

/** An expression made simpler, as an expression (`2 * x + x` → 3 x); `rules`: the library's own, given back to it as they are (not kept). */
export const simplify = (expr: Expr, rules?: unknown): Expr =>
  (rules === undefined
    ? algebraOf([simplify.name, exprShape(expr)].join(ALGEBRA_JOIN), () => math.simplify(expr))
    : math.simplify(expr, rules as never))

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

/** A unit from its units, each a name (with its prefix, `km`) and a power, as the library reads one: `kg m s^-2`. */
export const unitWritten = (parts: readonly { name: string; power: number }[]): string =>
  parts.map((p) => (p.power === 1 ? p.name : `${p.name}${OP_SYMBOL.pow}${p.power}`)).join(UNIT_JOIN)

/** A quantity's units, each with its power. */
export const unitParts = (q: Quantity): UnitPart[] => partsOf(q)

/**
 * A unit written as text, as typed (`km/h`, `J/g*celsius`: read left to right,
 * each `/` dividing by the one unit after it) or as the library writes one
 * (`(J celsius) / g`), read into its units in the order it writes them;
 * undefined if it isn't a unit.
 */
export function unitPartsOf(text: string): readonly UnitPart[] | undefined {
  let parts = PARTS_OF_TEXT.get(text)
  if (parts !== undefined) return parts
  try {
    parts = unremembered(() => partsOf(math.Unit.parse(text)))
  } catch {
    return undefined
  }
  // (Kept only once it's a unit: a species' unit is made as the sheet names it.)
  PARTS_OF_TEXT.set(text, parts)
  return parts
}

/** Each unit's text read so far, and its parts (unitPartsOf): each read once. */
const PARTS_OF_TEXT = new Map<string, readonly UnitPart[]>()

/**
 * What `read` gives, the library's "auto" unit system left as it was. The
 * library remembers the last unit of each kind it reads (a length in Å) and
 * shows later values by it, so a unit read only to look at it (to typeset it)
 * mustn't change how the values after it are shown.
 */
function unremembered<T>(read: () => T): T {
  const auto = (math.Unit as unknown as { UNIT_SYSTEMS: Record<string, Record<string, unknown>> }).UNIT_SYSTEMS.auto
  const saved = { ...auto }
  try {
    return read()
  } finally {
    for (const key of Object.keys(auto)) if (!(key in saved)) delete auto[key]
    Object.assign(auto, saved)
  }
}

const partsOf = (q: Quantity): UnitPart[] => q.units.map((p) => ({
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

/** Between a quantity's number and its unit, as the library writes it: `9.81 m / s^2`. */
const NUMBER_THEN_UNIT = ' '

/**
 * A value as the library writes it, its number as text and its unit as parts
 * (the unit it's shown in, whose prefix the library picks): `2 mm` → 2, [mm].
 * A value without a unit is all number.
 */
export function formattedParts(v: unknown, format?: ValueFormat): { number: string; unit?: readonly UnitPart[] } {
  const text = formatValue(v, format)
  const gap = isQuantity(v) ? text.indexOf(NUMBER_THEN_UNIT) : -1
  const unit = gap < 0 ? undefined : unitPartsOf(text.slice(gap + NUMBER_THEN_UNIT.length))
  return unit ? { number: text.slice(0, gap), unit } : { number: text }
}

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
  algebra.clear()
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
  algebra.clear()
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
