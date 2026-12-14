/**
 * The sheet's own functions, as the Calculator keeps them: defining one
 * (`f(a, b) = a * b + 1`, or a function's block, `f(x, y) = { … }`, with its
 * parameters' casts and its result's settings), what's kept about each, and
 * finding the calls to them in an expression. (Showing a call's working runs the Calculator's line evaluator
 * again, inside the function, so that stays in the Calculator: traceCall.)
 */
import {
  call, compile, evaluateCompiled, isCall, isConstant, isSymbol, multiply, paren, symbol, transform, type CallExpr, type CompiledExpr, type Expr, type Value,
} from '../../maths/library/index.ts'
import { parameterDeltas } from './propagation.ts'
import { argumentUncertaintyName } from '../../sheet/names.ts'
import { EXACT } from '../../maths/sigfigs.ts'
import { EXACT_SETTING, PERCENT, STEPS_SYNTAX, type StepsChain } from '../../syntax.ts'
import { nestBrackets } from '../../maths/brackets.ts'
import { SETTING_PLACE, moduleSettingProblem, type FunctionBodyRewrite, type Shown, type TupleLook } from './module.ts'
import { TEX_IMPLIES } from '../../latex/syntax.ts'
import { messageOf, type LineResult } from './results.ts'
import { symbolTex, unitTex, resultUnitTex, withSubscriptTex } from './tex.ts'
import { innerValues, type InScope, type Variables } from './scope.ts'
import type { FunctionBody, UserFunction } from './functions.ts'
import { toDisplayUnit, declarationOf, isDisplayNameSetting, type Declaration } from './declarations.ts'
import { parseParam, isValidUnit, castArgument } from './numbers.ts'
import { keyFunction } from './kept.ts'
import type { TargetSetting } from '../../tree/shapes.ts'
import type { Part } from '../../tree/nodes.ts'
import { lexExpression } from '../../tree/lexer.ts'
import { textOf } from '../../tree/codec.ts'

/** What the sheet's functions need of the Calculator they're defined in. */
export interface SheetFunctionsHost extends Pick<InScope, 'value' | 'store'> {
  /** The variables in scope here, which a function defined now reads from. */
  variables(): Variables
  /** An expression with its `@name`s written out, or what's wrong with one. */
  expandConstants(text: string): { text: string; error?: string }
  /** An expression's parts with its `@name`s written out, or what's wrong with one. */
  expandConstantParts(parts: readonly Part[]): { parts: readonly Part[]; error?: string }
  /** An expression as typed, read as mathjs reads it. */
  parse(text: string): Expr
  /** An expression as LaTeX, its numbers as typed. */
  tex(node: Expr): string
  /** Where a function's head and calls are shown (a unit's labels are shown by it; a message words them so). */
  shown(): Shown
  /** The look a function's result settings give the tuples it returns (`f(x):ijk`), if a module's does. */
  lookSetting(settings: readonly string[] | undefined): TupleLook | undefined
  /** The look a module reads from how a function's body is written (a vector typed in it), if any. */
  lookOfWritten(expression: string): TupleLook | undefined
  /** A body in a module's notation as the expression it comes to (`@solve(F = m a, a)` is F / m), if it's one (EngineModule.functionBody). */
  functionBody(body: readonly Part[], params: readonly string[]): FunctionBodyRewrite | { error: string } | undefined
  /** An expression's value, worked out in scope. */
  valueOf(node: Expr): unknown
  /** The uncertainty of an expression worked out as `value` (a zero like it if none). */
  uncertaintyOf(node: Expr, value: unknown): unknown
  /** A call to a function's block that isn't being shown (from inside a mathjs expression: a recursive one), worked out: what it gives back. */
  callQuietly(name: string, def: UserFunction, args: readonly unknown[]): unknown
  /** The display name a head's settings give the function (`f(x):"Force"`), as LaTeX, if any; or what's wrong with it. */
  displayName(declaration: Declaration): { tex?: string } | { error: string }
}

export class SheetFunctions {
  private readonly host: SheetFunctionsHost
  /** What's kept about each function, keyed by the callable stored in the scope. */
  private readonly defs = new WeakMap<object, UserFunction>()

  constructor(host: SheetFunctionsHost) {
    this.host = host
  }

  /** What's kept about a value, if it's one of the sheet's functions. */
  of(value: unknown): UserFunction | undefined {
    return typeof value === 'function' ? this.defs.get(value) : undefined
  }

  /** What's kept about the function a name holds in scope, if it's one of the sheet's. */
  named(name: string): UserFunction | undefined {
    return this.of(this.host.value(name))
  }

  /** Whether a name in scope is one of the sheet's functions. */
  has(name: string): boolean {
    return this.named(name) !== undefined
  }

  /** Calls to the sheet's own functions in `node`, innermost first (arguments before the call). */
  callsIn(node: Expr): CallExpr[] {
    const out: CallExpr[] = []
    const visit = (n: Expr) => {
      n.forEach((child) => visit(child))
      if (isCall(n) && this.has(n.fn.name)) out.push(n)
    }
    visit(node)
    return out
  }

  /**
   * `node` as it's worked out: each call in it to a function whose body uses its
   * parameters' uncertainties (`delta A`) given them after its arguments, each
   * worked out from the argument as written here (`agreement(k1, k2)` →
   * `agreement(k1, k2, δk1, δk2)`, held in hidden variables). Shown as typed:
   * this is only what's evaluated. (`node` itself, if there are no such calls.)
   */
  withArgumentUncertainties(node: Expr): Expr {
    if (!this.callsIn(node).some((c) => this.named(c.fn.name)?.deltas.length)) return node
    return transform(node, (n) => {
      const def = isCall(n) ? this.named(n.fn.name) : undefined
      if (!isCall(n) || !def?.deltas.length || n.args.length !== def.params.length) return n
      const args = n.args.map((a) => this.withArgumentUncertainties(a))
      const extras = def.deltas.map((d) => {
        const argument = args[d.param]
        const hidden = argumentUncertaintyName(this.nextArgument++)
        this.host.store(hidden, { value: this.host.uncertaintyOf(argument, this.host.valueOf(argument)), sf: EXACT })
        return symbol(hidden)
      })
      return call(n.fn, [...args, ...extras])
    })
  }

  /** The next argument uncertainty's number (argumentUncertaintyName). */
  private nextArgument = 0

  /**
   * Define a one-line function, `f(a, b) = a * b + 1`. Each call works out its
   * expression in a fresh local scope whose parent is the scope the function was
   * defined in, so it can read variables from around the definition. Calls go
   * through mathjs like any other function, so units, sig figs and uncertainty
   * propagation apply. `returnSettings`: settings for the result, written after
   * the parameters as on a variable (`f(x):3:deg`): every
   * call's result is shown (and kept) that way. `steps`: the chains of the
   * `@show` blocks around it; its body can be in one of its own,
   * `@show.only.name { x }`, whose steps no call changes.
   */
  define(name: string, paramSpecs: readonly string[], written: string, multiline: boolean, steps: readonly StepsChain[], returnSettings: readonly TargetSetting[]): LineResult {
    const inline = STEPS_SYNTAX.readInline(written)
    if (inline?.error) return { tex: '', error: inline.error }
    const typed = inline ? inline.inner : written
    const ownSteps = inline?.chain
    const head = this.head(name, paramSpecs, returnSettings, typed)
    if ('failed' in head) return head.failed
    const { params, inUnit } = head
    // A body in a module's notation is the expression it comes to (`@solve(F = m a, a)`, F / m), shown after
    // what it follows from: F = m a ⇒ f(F, m) = F/m.
    const typedParts = lexExpression(typed)
    const rewritten = this.host.functionBody(typedParts, params)
    if (rewritten && 'error' in rewritten) return { tex: head.signature, error: rewritten.error }
    const expressionParts = rewritten?.expression ?? typedParts
    const expression = expressionParts.map(textOf).join('')
    // (One that works row by row, G(L, T) = [4 * pi^2 * L / T^2], has its head in a row: G_i = 4π² L_i / T_i².)
    const byRow = rewritten?.byRow
    const shownHead = byRow && head.label !== undefined ? withSubscriptTex(head.signature, byRow.row) : head.signature
    const signature = rewritten?.given ? `{${rewritten.given}} ${TEX_IMPLIES} ${shownHead}` : shownHead
    const fail = (error: string): LineResult => ({ tex: signature, error })

    let code: CompiledExpr
    /** What it works out, as compiled: its formula, its @names written out. */
    let worked = ''
    let tex: string
    // (`delta A` of a parameter: the uncertainty of the argument A is given, set on each call.)
    const { parts: body, deltas } = parameterDeltas(expressionParts, params)
    try {
      // Constants resolve where the function is defined, so calls can see them.
      const expanded = this.host.expandConstantParts(body)
      if (expanded.error) throw new Error(expanded.error)
      worked = expanded.parts.map(textOf).join('')
      const node = this.host.parse(worked)
      code = compile(node)
      tex = `${signature} = ${byRow?.body ?? this.host.tex(node)}${inUnit}`
    } catch (e) {
      return fail(messageOf(e, this.host.shown()))
    }

    const definedIn = this.host.variables()
    // A body using its parameters' uncertainties (`delta A`) is given them after its arguments, one for each
    // (withArgumentUncertainties); called without them (from inside another function), they're none.
    const fn = (...given: unknown[]) => {
      const withUncertainties = deltas.length > 0 && given.length === params.length + deltas.length
      const args = withUncertainties ? given.slice(0, params.length) : given
      const local = this.callScope(name, head, definedIn, args)
      deltas.forEach((d, k) => local.set(d.hidden, withUncertainties
        ? given[params.length + k]
        : multiply(args[d.param] as Value, 0)))
      return shownResult(evaluateCompiled(code, local), head, this.host.shown())
    }
    const definition = nestBrackets(tex)
    const def = { ...head, head: head.signature, expression, definition, byRow: byRow && expressionParts, definedIn, multiline, steps, ownSteps, deltas }
    this.keep(name, fn, def)
    // (Work that calls it is kept by what it is, as for any variable it reads: the same everything but where it was defined, whose names a call reads as it goes.)
    keyFunction(fn, JSON.stringify({ ...def, definedIn: undefined, worked }), definedIn)
    return { tex: definition }
  }

  /**
   * Define a function's block: a `{ }` block with a name and parameters,
   * whose lines (any a block holds) are read again at each call, by the reader
   * that defined it (`body`), in a scope of the call's own inside the one it's
   * defined in; it can call itself. A call gives back what its `return` line
   * says, or nothing (it only shows its working, on a line of its own). The
   * Calculator makes each call (traceCall, and callQuietly for a call it isn't
   * showing); what the definition shows is the reader's. Its result:
   * the function's signature as LaTeX, or what's wrong with its head.
   * `written`: its lines as written, and where: its key (keyFunction).
   */
  defineBlock(name: string, paramSpecs: readonly string[], body: FunctionBody, multiline: boolean, steps: readonly StepsChain[], returnSettings: readonly TargetSetting[], written: string): LineResult {
    const head = this.head(name, paramSpecs, returnSettings, '')
    if ('failed' in head) return head.failed
    const definedIn = this.host.variables()
    const fn = (...args: unknown[]) => {
      if (args.length !== head.params.length) throw new Error(wrongArguments(name, head.params, args))
      return this.host.callQuietly(name, this.of(fn)!, args)
    }
    const def = { ...head, head: head.signature, expression: '', definition: head.signature, body, definedIn, multiline, steps, deltas: [] }
    this.keep(name, fn, def)
    // (Work that calls it is kept by its lines as written, as a one-line function's is by its formula: what a call reads, it reads as it goes.)
    keyFunction(fn, JSON.stringify({ ...def, body: undefined, definedIn: undefined, written }), definedIn)
    return { tex: head.signature }
  }

  /** A call's own scope, inside the one its function was defined in, with each parameter set to its argument (cast). */
  private callScope(name: string, head: FunctionHead, definedIn: Variables, args: readonly unknown[]) {
    const { params, casts } = head
    if (args.length !== params.length) throw new Error(wrongArguments(name, params, args))
    const local = innerValues(definedIn)
    params.forEach((p, i) => local.set(p, castArgument(p, casts[i], args[i], this.host.shown())))
    return local
  }

  /**
   * An expression with each call to a one-line function (`only` those it says, if
   * given) written out as its formula, the arguments in place of its parameters:
   * g(m), for g(m) = 4 pi^2 / m, is (4 pi^2 / (m)). So its derivative can be
   * worked out, and a call shown as its formula. A function's block, one that casts
   * its arguments or uses their uncertainties stays a call.
   */
  inlined(node: Expr, only: (name: string) => boolean = () => true): Expr {
    return transform(node, (n) => {
      if (!isCall(n) || !only(n.fn.name)) return n
      const def = this.named(n.fn.name)
      if (!def || def.body || def.deltas.length || def.casts.some(Boolean) || def.params.length !== n.args.length) return n
      const expanded = this.host.expandConstants(def.expression)
      if (expanded.error) return n
      const args = n.args.map((a) => this.inlined(a, only))
      const body = this.inlined(this.host.parse(expanded.text), only)
      return paren(transform(body, (m, path) => {
        const at = isSymbol(m) && path !== 'fn' ? def.params.indexOf(m.name) : -1
        // (An argument that's more than a name or a number in brackets, so it stays whole: 2 (a + b).)
        return at < 0 ? m : isSymbol(args[at]) || isConstant(args[at]) ? args[at] : paren(args[at])
      }))
    })
  }

  /** Keep a function: what's kept about it, and the callable itself, in scope by its name. */
  private keep(name: string, fn: (...given: unknown[]) => unknown, def: UserFunction & Partial<FunctionHead>): void {
    const { signature: _signature, inUnit: _inUnit, label, ...kept } = def
    this.defs.set(fn, kept)
    // (Its display name kept as a variable's is, so each call shows it: WorkingTex.)
    this.host.store(name, { value: fn, sf: EXACT, label })
  }

  /**
   * A function's head, checked (`f(x, m to kg):3`): its parameters and their
   * casts, its signature as LaTeX, and how every call's result is shown; or,
   * `failed`, what's wrong with it. `written`: what it gives back, as typed,
   * which may give the tuples it returns a look.
   */
  private head(name: string, paramSpecs: readonly string[], returnSettings: readonly TargetSetting[], written: string): FunctionHead | { failed: LineResult } {
    // `m to kg`: the argument is converted to kg on the way in.
    const parsed = paramSpecs.map(parseParam)
    const params = parsed.map((p) => p?.name ?? '')
    const casts = parsed.map((p) => p?.unit)
    const ret = returnSettings.length ? declarationOf(name, returnSettings) : null
    const settings = ret && !('error' in ret) ? ret : null
    const shownUnit = settings?.unit && settings.unit !== PERCENT ? settings.unit : undefined
    // Its display name (`T(t, n):"$T$"`) is how its head is shown, the whole of it (T = t/n), and its name at each
    // call inside an expression; a line that's just a call shows its formula in the call's place (Calculator.workParsed).
    const named = settings ? this.host.displayName(settings) : {}
    const label = 'tex' in named ? named.tex : undefined
    const signature = label ?? `${symbolTex(name)}\\left(${parsed.map((p, i) => (p
      ? `${symbolTex(p.name)}${p.unit ? `\\,[${unitTex(p.unit, this.host.shown())}]` : ''}`
      : paramSpecs[i])).join(', ')}\\right)`
    // (The unit its results are shown in is said after the equation: `… = tan⁻¹(y/x)   in °`.)
    const inUnit = shownUnit ? resultUnitTex(unitTex(shownUnit, this.host.shown())) : ''
    const fail = (error: string) => ({ failed: { tex: signature, error } })
    if (ret && 'error' in ret) return fail(ret.error)
    if ('error' in named) return fail(named.error)
    if (settings?.unit === PERCENT) return fail(`${name}:percent isn't available on a function; show a result as a percentage where it's used.`)
    for (const setting of settings?.moduleSettings ?? []) {
      const problem = moduleSettingProblem(name, setting, SETTING_PLACE.functionResult)
      if (problem) return fail(problem)
    }
    const returnUnit = shownUnit
    const returnSf = settings?.sf === EXACT_SETTING ? EXACT : settings?.sf
    const returnNotation = settings?.notation
    const returnLook = this.host.lookSetting(settings?.moduleSettings) ?? this.host.lookOfWritten(written)
    const bad = paramSpecs.find((_, i) => !parsed[i])
    if (bad !== undefined) return fail(`"${bad}" isn't a valid parameter: write a name, or "name to unit".`)
    const badUnit = casts.find((u) => u !== undefined && !isValidUnit(u))
    if (badUnit) return fail(`"${badUnit}" isn't a unit MathScribe knows.`)
    const duplicate = params.find((p, i) => params.indexOf(p) !== i)
    if (duplicate) return fail(`The parameter "${duplicate}" is listed twice.`)
    // (Its display name is the function's, not its result's: the settings its return line has are the rest.)
    const resultSettings = returnSettings.filter((s) => !isDisplayNameSetting(s))
    return { params, casts, signature, inUnit, label, returnUnit, returnSf, returnNotation, returnLook, returnSettings: resultSettings }
  }
}

/** A function's head, checked (SheetFunctions.head): what's kept of it, and its signature as LaTeX. */
type FunctionHead = Pick<UserFunction, 'params' | 'casts' | 'returnUnit' | 'returnSf' | 'returnNotation' | 'returnLook' | 'returnSettings'> & {
  /** `f(x, m\,[kg])`, as its definition shows it. */
  signature: string
  /** The unit its results are shown in, said after its equation, if it declares one. */
  inUnit: string
  /** Its display name, as LaTeX, if its head gives it one. */
  label?: string
}

/** A call's result, in the unit its function declares for it, if any (`shown`: where it's shown, for a message). */
const shownResult = (value: unknown, { returnUnit }: FunctionHead, shown: Shown) => (returnUnit ? toDisplayUnit(value, returnUnit, shown) : value)

/** What's said of a call given the wrong number of arguments. */
const wrongArguments = (name: string, params: readonly string[], given: readonly unknown[]) =>
  `${name} takes ${params.length} argument${params.length === 1 ? '' : 's'}, but was given ${given.length}.`
