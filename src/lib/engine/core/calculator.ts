/**
 * Calculation engine: evaluates plain-text math lines with the maths library, keeping a
 * shared scope so variables defined on one line are usable on later lines,
 * and produces LaTeX for each line (symbolic = substituted = result).
 */
import { EXACT, countSigFigs } from '../../maths/sigfigs.ts'
import { AGGREGATE_KIND, Variable, type Contributions, type SourceId, type VariableFields, type VariableSummary } from '../../sheet/values.ts'
import { BUILTINS, isReservedConstantName } from '../../builtins.ts'
import { ASSIGN, KEYWORD, RELATIVE_MARK, SETTING_MARK, EXACT_SETTING, IS_NAME, PERCENT, STEP_KIND, STEPS_SYNTAX, type StepsChain, UNCERTAINTY_SHOWN, CONSTANTS_BLOCK, LABEL_WORDS, SIGIL, SUBSCRIPT, UNCERTAINTY_WORDS, CALL, OPERATOR, PLUS_MINUS_SIGN, type Precision } from '../../syntax.ts'
import { TEX_LIST } from '../../latex/syntax.ts'
import { NAME_KIND, nameAs, INLINE_VALUE_NAME, RETURNED_NAME, JOIN, TUPLE_FUNCTION, madeName, RESERVED_NAMESPACES, calledName, isHiddenName, memberName, memberOf, readableMembers, unpackedName, uncertaintyName } from '../../sheet/names.ts'
import { dotsExpanded, expandDots, expandLineDots } from './memberAccess.ts'
import { rewriteParts, type PartChange } from '../../tree/rewrite.ts'
import { hasErrorNode } from '../../tree/problems.ts'
import { MadeMembers } from './madeMembers.ts'
import { SheetConstants } from './sheetConstants.ts'
import { DisplayNames } from './displayNames.ts'
import { SigFigs } from './sigFigs.ts'
import { Propagation, deltaRefsNamed } from './propagation.ts'
import { SeriesAggregates, seriesInMaths } from './aggregates.ts'
import { SheetFunctions } from './sheetFunctions.ts'
import { ValueTex } from './valueTex.ts'
import { WorkingTex, type ValuesInWorking } from './workingTex.ts'
import {
  FN, MATHS_ERROR, OP, UNIT, abs, baseMagnitude, isComplexValue, evaluate, exprText, findAll, fixPrefix, isAssign, isCall, isConstant, isFunctionAssign, isOp, isOperator,
  isQuantity, isSymbol, isValueMatrix, magnitude, mapValues, mathsError, multiply, parse, quantity, sameDimension, symbol, transform,
  unitText, valuesOf, withFixedPrefix, type CallExpr, type Expr, type Quantity, type SymbolExpr, type Value,
  typedNumber,
} from '../../maths/library/index.ts'

import { nestBrackets } from '../../maths/brackets.ts'
import type { CsvColumn } from '../../data/csv.ts'

import { isTuple } from './math.ts'
import {
  EngineModule, LINE_STAGE, LINE_STAGES, LineStep, firstAnswer, moduleLineSteps, inDependencyOrder, installModule, moduleExplainedMessage, moduleInlineTex, moduleNamedWorking, tupleLooksOf, derivedVariables, withModuleTokens,
  type DerivedVariable, type DisplayName, type LineInProgress, type LineStage, type LookSetting, type ModuleHost, type Shown, type TupleLook,
} from './module.ts'
import { strayLineFormCall } from './builtinCalls.ts'
import { formulaSides, preprocess } from './writer.ts'
import { NotBuilt, buildConversionUnit, buildExpression, buildFormulaSides } from './builder.ts'
import { UNCERTAINTY_WORKING, ExplainedError, builtinCallHint, type CalcOptions, type EquationParts, layoutEquation, SHOWN_STEPS, showsWorking, stepsOf, type ShownSteps, stepOf, type Step, type TraceLine, type CalcResult, unexpectedError, type DataColumn, type LineNotation, type LineResult, type ParsedLine, readableUnitError, messageOf } from './results.ts'
import { NAME_THEN_SETTINGS, parenPmWritten, pmSides } from './uncertainty.ts'
import { subscriptPart, symbolTex, unitCallText, isLitCall, withSubscriptTex } from './tex.ts'
import { unwrap, isLiteral, isTupleLiteral, isConversion } from './nodes.ts'
import { NODE_KIND, TOKEN_KIND, builtinPath, isBuiltinPart, isToken, type Part, type SyntaxNode } from '../../tree/nodes.ts'
import { isTokenOf, lexExpression, node, token } from '../../tree/lexer.ts'
import { NOT_NAMES, isLayout, tokensIn } from '../../tree/tokens.ts'
import { lexLine, lineShape, soleCall, trimmed, type LineShape, type TargetSetting, type UnpackedName } from '../../tree/shapes.ts'
import { readExpression, readStatement, unreadExpression } from '../../tree/expressions.ts'
import { explainedSyntaxError } from './syntaxErrors.ts'
import { textOf } from '../../tree/codec.ts'
import { normalise, sameValue } from './normalise.ts'
import { Scope, Views, type InScope, type Variables, Values, innerValues } from './scope.ts'
import { SOURCE_JOIN, WorkRecording, keepWork, keptCheck, keptWork, membersKey, readsHold, sourceName, variableKey, workKey, type KeptWork } from './kept.ts'
import {
  ARGUMENT_KEY_SEPARATOR, MAX_CALL_DEPTH, MAX_TRACE_DEPTH, RETURN_OUTSIDE, RETURN_WITHOUT_VALUE, givesNothing, tooDeep, type CallFrame, type FunctionBody, type Returned, type UserFunction,
} from './functions.ts'
import { isAngleUnit, toDisplayUnit, type Declaration, type TupleName, parseTupleName, declarationOf, isDisplayNameSetting } from './declarations.ts'
import { withRows } from './rows.ts'
import { PERCENT_SCALE, isValidUnit, castArgument } from './numbers.ts'
import { isNumberWithUnit } from './products.ts'
import { readingAsChange } from './temperatures.ts'
import { uncertaintyUnitError, columnValues } from './data.ts'
import { quantityUnitWords } from './unitWords.ts'

/** Evaluates a sheet line by line, keeping its variables, their sig figs and uncertainties, and the functions it defines. */
/** A line on its way through the core's steps: what they read of it, for the steps after. */
interface CoreLine extends LineInProgress {
  /** What it assigns to (`shape`). */
  shape?: LineShape
  /** The assigned name's settings (`settings`). */
  declaration?: Declaration
  /** Its display name, as LaTeX (`settings`). */
  label?: string
  /** `to percent`, or a `:percent` setting: the result shown as a percentage (`expand`). */
  asPercent?: boolean
}

/** What a sheet's line is kept under, between runs (Calculator.keep), before its text and how it's shown. */
const SHEET_LINE = 'line'

/** The kinds of thing done that lasts besides storing and forgetting names (Calculator.apply). */
const EFFECT = { view: 'view', clearViews: 'clearViews', seriesName: 'seriesName', module: 'module' } as const

/** Something done that lasts besides storing and forgetting names, as data, so work kept between runs can do it again (Calculator.apply). */
type SheetEffect =
  | { readonly kind: typeof EFFECT.view; readonly base: string; readonly names: readonly (string | undefined)[] }
  | { readonly kind: typeof EFFECT.clearViews; readonly namespace: string }
  | { readonly kind: typeof EFFECT.seriesName; readonly base: string; readonly name: DisplayName | undefined }
  | { readonly kind: typeof EFFECT.module; readonly module: string; readonly change: unknown }

/** One of the core's steps of a line's pipeline: what it does, at its stage. */
class CoreStep extends LineStep {
  readonly stage: LineStage
  /** (What the core does lasts only in what lastingState sees: a line it works out can be kept.) */
  override readonly keepable = true
  private readonly does: (line: CoreLine) => LineResult | undefined

  constructor(stage: LineStage, does: (line: CoreLine) => LineResult | undefined) {
    super()
    this.stage = stage
    this.does = does
  }

  run(line: LineInProgress): LineResult | undefined {
    return this.does(line as CoreLine)
  }
}

export class Calculator {
  /** Selections', named plots' and slices' series, as lookups (before the scopes, which share them; a slice is of a series' rows). */
  // (Its type written, as aggregates' is: each is made with the other, which TypeScript can't always infer.)
  private readonly views: Views = new Views((base) => this.aggregates.rows(base))
  /** The sheet's variables, each with everything kept about it (a Variable: see values.ts). */
  private readonly rootVars: Variables = new Scope(undefined, this.views)
  /** The variables in scope here: the sheet's, or a `{ }` block's or function call's inside them. */
  private vars = this.rootVars
  /** Their values, as mathjs evaluates with them. */
  private scope = new Values(this.rootVars)
  /** The names in scope, read and kept, as every part below needs them (before them: each takes these as it's made). */
  private readonly inScope: InScope = {
    variable: (name) => this.vars.get(name),
    value: (name) => this.scope.get(name),
    has: (name) => this.scope.has(name),
    store: (name, fields) => this.store(name, fields),
  }
  /** Values shown: to their sig figs, in a notation, with their uncertainty, as LaTeX (valueTex.ts). */
  private readonly display = new ValueTex({ options: () => this.options, modules: () => this.modules, shown: () => this.whereShown() })
  /** Expressions as the working shows them, and each variable's value in the substitution step (workingTex.ts). */
  private readonly working = new WorkingTex({
    ...this.inScope,
    shownName: (name) => this.shownName(name),
    options: () => this.options,
    modules: () => this.modules,
    shown: () => this.whereShown(),
    moduleHost: () => this.host,
    display: () => this.display,
  })
  /** Sig figs of each call to a sheet's function's result, from its expression. */
  private readonly callSigFigs = new WeakMap<Expr, number>()
  /** The sheet's own functions: defining them, and what's kept about each (sheetFunctions.ts). */
  private readonly functions = new SheetFunctions({
    ...this.inScope,
    variables: () => this.vars,
    expandConstants: (text) => this.constants.expand(text),
    expandConstantParts: (parts) => this.constants.expandParts(parts),
    parse: (text) => this.expression(text).expr,
    tex: (node) => this.working.tex(node),
    shown: () => this.whereShown(),
    lookSetting: (settings) => this.lookSettingOf(settings)?.look,
    lookOfWritten: (expression) => firstAnswer(tupleLooksOf(this.modules), (l) => l.ofWritten(expression)),
    functionBody: (body, params) => firstAnswer(this.modules, (m) => m.functionBody(body, params, this.host)),
    valueOf: (node) => evaluate(node, this.scope),
    uncertaintyOf: (node, value) => this.uncertainty.uncertaintyOf(node, value),
    callQuietly: (name, def, args) => this.callQuietly(name, def, args),
    displayName: (declaration) => {
      const named = this.displayNameOf(declaration)
      return 'error' in named ? named : { tex: named.name?.tex }
    },
  })
  /** Nesting depth while replaying function bodies to show their working. */
  private traceDepth = 0
  /** The sheet's constants: its own, the precision and unit it gives any, and writing `@name`s out (sheetConstants.ts). */
  private readonly constants = new SheetConstants(this.inScope)
  /** Counting a result's significant figures (sigFigs.ts). */
  private readonly sigFigs = new SigFigs({
    valueOf: (node) => evaluate(node, this.scope),
    variableSigFigs: (name) => this.vars.get(name)?.sf,
    declaredSigFigs: (name) => this.functions.named(name)?.returnSf,
    tracedSigFigs: (call) => this.callSigFigs.get(call),
    isExactCount: (number, unit) => this.modules.some((m) => m.isExactCount(number, unit)),
    isSheetFunction: (name) => this.functions.has(name),
  })
  /** Each series' display name, `t:"Time" = [...]`, by its name (see ModuleHost.nameSeries). */
  private readonly seriesNames = new Map<string, DisplayName>()
  /** The series' display names as they were outside each block open here, innermost last, put back as it closes (popScope). */
  private readonly seriesNamesOutside: Map<string, DisplayName>[] = []
  /** Display names: a name's own words in place of its symbol, and the templates that make them (displayNames.ts). */
  private readonly displayNames = new DisplayNames({
    inlineValue: (source) => this.inlineValue(source),
    withModuleTokens: (text) => withModuleTokens(text, this.whereShown()),
  })
  /** Uncertainties: combining, propagating, `delta F`, and its working (propagation.ts). */
  /** How values go into the working of uncertainties and aggregates, as both need it (before them: each takes these as it's made). */
  private readonly valuesInWorking: ValuesInWorking = {
    displayNumber: (value) => this.display.split(value, EXACT)?.x,
    variableNode: (name) => this.working.variableNode(name),
    uncertaintyTex: (unc, like, uncSf) => this.display.uncertaintyTex(unc, like, uncSf),
  }
  private readonly uncertainty = new Propagation({
    ...this.inScope,
    ...this.valuesInWorking,
    isValueSymbol: (node, path): node is SymbolExpr => this.isValueSymbol(node, path),
    scratchValues: () => innerValues(this.vars),
    tex: (node) => this.working.tex(node),
    inlined: (node) => this.functions.inlined(node),
    nameTex: (name) => this.working.nameTex(name),
    uncertaintyWorking: () => this.options.uncertaintyWorking ?? UNCERTAINTY_WORKING.derivatives,
    shown: () => this.whereShown(),
  })
  /** Series aggregates: a series' members, and the sum, mean and spread a line names (aggregates.ts). */
  private readonly aggregates: SeriesAggregates = new SeriesAggregates({
    ...this.inScope,
    ...this.valuesInWorking,
    variables: () => this.vars,
    isSheetFunction: (name) => this.functions.has(name),
    selection: (base) => this.views.get(base),
    givenToCall: (base) => this.views.isFinalSeries(base),
    totalUncertainty: (contributions, like) => this.uncertainty.total(contributions, like),
    uncertainSigFigs: (value, unc) => this.display.uncertainParts(value, unc)?.sf,
    tex: (node) => this.working.tex(node),
    nameTex: (name) => this.working.seriesNameTex(name),
  })
  /** Set while evaluating a line whose sum/difference has no significant figures. */
  private options: CalcOptions
  /** What extends the engine (chemistry), each with its own hooks: see EngineModule. */
  private readonly modules: readonly EngineModule[]
  /** What the modules can do to this Calculator (see ModuleHost). */
  private readonly host: ModuleHost = {
    ...this.inScope,
    names: () => {
      // (Every name there is, which work being kept can't be checked against again.)
      this.vars.watched?.readAll()
      return this.scope.keys()
    },
    forget: (name) => this.forget(name),
    seriesRows: (base) => this.aggregates.rows(base),
    setView: (base, names) => this.apply({ kind: EFFECT.view, base, names }),
    lookedUp: (member) => this.views.resolveFully(member),
    clearViews: (namespace) => this.apply({ kind: EFFECT.clearViews, namespace }),
    change: (module, change) => this.apply({ kind: EFFECT.module, module, change }),
    nameSeries: (base, settings) => this.nameSeries(base, settings),
    seriesName: (base) => this.seriesNames.get(base),
    newSource: () => this.newSource(),
    shown: () => this.whereShown(),
    evaluateLine: (text, shown) => this.evaluateLine(text, shown, false),
    keep: (key, work) => this.keep(key, work),
    evaluateParsed: (node, line) => this.evaluateParsed(node, line),
    parse: (text) => this.expression(text).expr,
    evaluateNode: (node) => evaluate(node, this.scope) as unknown,
    conversionUnit: (conversion) => buildConversionUnit(conversion),
    expandConstants: (text) => this.constants.expand(text),
    expandConstantParts: (parts) => this.constants.expandParts(parts),
    isUserFunction: (name) => this.functions.has(name),
    rowFunction: (name) => {
      const def = this.functions.named(name)
      return def?.byRow ? { params: def.params, expression: def.byRow } : undefined
    },
    propagate: (node) => this.uncertainty.propagate(node),
    sigFigs: (node) => this.sigFigs.of(node, false),
    inScratchScope: (fn) => {
      const caller = this.vars
      this.enter(new Scope(caller))
      // (Series made in it, as views of their members, are gone after too.)
      this.views.push()
      try {
        return fn()
      } finally {
        this.views.pop()
        this.enter(caller)
      }
    },
    scratchValues: () => innerValues(this.vars),
    tex: (node) => this.working.tex(node),
    evaluateExpression: (text) => {
      // (A series' statistics in it, `t.avg`, are made as a line's are.)
      const named = expandDots(text)
      const error = this.aggregates.defineNamedIn(named)
      if (error) throw new Error(error)
      return evaluate(this.expression(named).expr, this.scope) as unknown
    },
    total: (contributions, like) => this.uncertainty.total(contributions, like),
    valueTex: (value, sf, unc, uncSf, forced) => this.display.valueTex(value, sf, unc, uncSf, forced),
    split: (value, sf, forced) => this.display.split(value, sf, forced),
    uncertainParts: (value, unc, uncSf) => this.display.uncertainParts(value, unc, uncSf),
    inNotation: (notation, fn) => this.display.inNotation(notation, fn),
    expressionTex: (expr) => this.expressionTex(expr),
  }

  constructor(options: CalcOptions, modules: readonly EngineModule[] = []) {
    this.options = options
    this.sheetSteps = options.steps ? new Set(options.steps) : SHOWN_STEPS.sheet
    // (Each module after those it requires, so their hooks are called first.)
    this.modules = inDependencyOrder(modules)
    for (const m of this.modules) installModule(m)
  }


  /** Evaluate `node`; a value typed with a unit (`1.00e-10 m`) keeps that unit for display. */
  private typedValue(node: Expr): unknown {
    const v = evaluate(node, this.scope) as unknown
    return isLiteral(node) && isQuantity(v) ? withFixedPrefix(v) : v
  }


  /** Set a variable, with everything kept about it (in the current scope). */
  private store(name: string, v: VariableFields): void {
    // A tuple with a look has its name typeset in it (a vector's with an arrow), wherever it's shown.
    const symbol = v.look === undefined || v.symbol !== undefined ? v.symbol : this.lookNameTex(name, v.look)
    const fields = symbol === v.symbol ? v : { ...v, symbol }
    // One record: it replaces whatever was kept about the name before, all of it.
    this.vars.set(name, fields instanceof Variable ? fields : new Variable(fields))
  }

  /**
   * How a name is shown in place of its symbol, if it is (see ShownName): a
   * variable's display name, or how it's typeset another way; a series' display
   * name; or a subscript on a series with one, not a name of its own (its row in
   * a rule, t_i), on that display name.
   */
  shownName(name: string): string | undefined {
    // (A formula's names are symbols, as typed: see formulaTex.)
    if (this.namesAsSymbols) return undefined
    const v = this.vars.get(name)
    const own = v?.label ?? v?.symbol ?? this.seriesNames.get(name)?.tex
    if (own !== undefined || v) return own
    // A row is one letter after the series' name, at its last `_` (that isn't a dot's join, so a namespaced
    // series' row is its too: squared.T_i, squared__T_i). Not at an earlier one: L_s_i is L_s's row, and
    // L_sec a name of its own, neither L's.
    const at = name.lastIndexOf(SUBSCRIPT)
    const row = name.slice(at + SUBSCRIPT.length)
    if (at <= 0 || [...row].length !== 1 || name.startsWith(JOIN, at - SUBSCRIPT.length)) return undefined
    const series = this.seriesNames.get(name.slice(0, at))
    return series ? withSubscriptTex(series.tex, subscriptPart(row)) : undefined
  }

  /** A name (the engine's, a hidden one too: t__2, delta__x) as the working draws it: by its display name, or one made from another's (see WorkingTex.nameTex). */
  nameTex(name: string): string {
    return this.working.nameTex(name)
  }

  /** A name as LaTeX, as a variable holding a tuple in this look has it (a vector's, F⃗), else as usual. */
  private lookNameTex(name: string, look: TupleLook | undefined): string {
    const usual = symbolTex(name)
    if (look === undefined) return usual
    return firstAnswer(tupleLooksOf(this.modules), (l) => l.nameTex(usual, look)) ?? usual
  }

  /** Make `vars` the variables in scope (entering or leaving a block or function call). */
  private enter(vars: Variables): void {
    this.vars = vars
    this.scope = new Values(vars)
  }

  /**
   * The look a tuple an expression makes has (see TupleLook): from the looks of
   * what it's made from (variables, a module's functions, the sheet's functions),
   * as the module they're from decides; undefined if none has one (a plain tuple).
   */
  private lookOf(node: Expr): TupleLook | undefined {
    const looks = findAll(node, (n) => isSymbol(n) || isCall(n)).map((n) => {
      if (isSymbol(n)) return this.vars.get(n.name)?.look
      const name = (n as CallExpr).fn.name
      const own = firstAnswer(tupleLooksOf(this.modules), (l) => l.ofFunction(name))
      if (own !== undefined) return own
      return this.functions.named(name)?.returnLook
    })
    return firstAnswer(tupleLooksOf(this.modules), (l) => l.choose(looks))
  }


  /** Whether an expression is a tuple typed value by value, as a module's function makes one (a vector, `<0.50, -9.81>`). */
  private isTypedTuple(node: Expr): boolean {
    return isTupleLiteral(node, (name) => tupleLooksOf(this.modules).some((l) => l.typedFunctions.includes(name)))
  }

  /** The look a line's settings (a module's) give a tuple it assigns: `F:ijk`. */
  private lookSettingOf(settings: readonly string[] | undefined): LookSetting | undefined {
    if (!settings?.length) return undefined
    return firstAnswer(tupleLooksOf(this.modules), (l) => l.ofSettings(settings))
  }

  /** The variables a line's settings (a module's) make from the value it assigns (`F:xyz`: F_x, F_y). */
  private derivedVariables(name: string, value: unknown, settings: readonly string[] | undefined): DerivedVariable[] {
    if (!settings?.length) return []
    return derivedVariables(this.modules, name, value, settings)
  }

  private isVariable = (id: string) => this.scope.has(id)

  private isValueSymbol(n: Expr, path: string): n is SymbolExpr {
    return isSymbol(n) && path !== 'fn' && this.scope.has(n.name)
      && typeof this.scope.get(n.name) !== 'function'
  }


  // -------------------------------------------------------------------------
  // Constants
  // -------------------------------------------------------------------------

  /**
   * Define a constant from a line of an `@constants { }` block (`rho = 998 kg/m^3`).
   * It's evaluated in a scratch scope, so it doesn't become an ordinary
   * variable, and is then available as `@rho` anywhere in the sheet.
   */
  /** Use `digits` sig figs for every `@name` in the sheet that doesn't give its own. */
  declareConstantPrecision(name: string, digits: Precision): void {
    this.constants.declarePrecision(name, digits)
  }

  /** Show every `@name` in the sheet in `unit` (from a line like `@a_0:3 to angstrom`). */
  declareConstantUnit(name: string, unit: string): void {
    this.constants.declareUnit(name, unit)
  }

  /**
   * Imported data (`@import("run1.csv")`): each column becomes a series named
   * for it, its values t[1], t[2], …, with the column's unit and their sig
   * figs as typed (a whole number without a unit is exact, as when typed).
   * A named import (`run1 = @import(…)`) puts them under its name: run1.t[1].
   * Returns what each column made, for the import's summary.
   */
  defineData(columns: CsvColumn[], namespace?: string): { columns: DataColumn[]; error?: string } {
    if (namespace && RESERVED_NAMESPACES.has(namespace)) return { columns: [], error: `${namespace} is a reserved word: choose another name for the data.` }
    // The name a column's variables go under: x, or run1.x.
    const named = (name: string) => (namespace ? memberName(namespace, name) : name)
    const bad = columns.find((c) => c.unit && !isValidUnit(c.unit))
    if (bad) return { columns: [], error: `In column ${bad.name}, "${bad.unit}" isn't a unit MathScribe knows.` }
    const badUnc = columns.map(uncertaintyUnitError).find(Boolean)
    if (badUnc) return { columns: [], error: badUnc }
    const out: DataColumn[] = []
    for (const c of columns) {
      const uncertainty = c.unc && (c.unc.percent ? `${c.unc.column} (%)` : c.unc.column)
      if (!c.values.length) {
        out.push({ name: named(c.name), unit: c.unit, count: 0, uncertainty })
        continue
      }
      // (Its rows are its series' members: run1.x[2], the member x of run1, then its row.)
      const values = columnValues({ ...c, name: named(c.name) })
      for (const v of values) {
        // Each value's uncertainty is a source of its own, as each `pm` is.
        if (v.unc !== undefined) this.store(v.name, { ...v, contributions: new Map([[this.newSource(), v.unc]]) })
        else this.store(v.name, v)
      }
      const { lowest, highest } = values.range
      out.push({
        name: named(c.name), unit: c.unit, count: values.length, uncertainty,
        first: c.values[0].row, last: c.values.at(-1)!.row,
        min: this.display.valueTex(lowest.value, lowest.sf), max: this.display.valueTex(highest.value, highest.sf),
      })
    }
    return { columns: out }
  }

  /**
   * A value for text, `{{c_Na}}`, as LaTeX: its value now, with its sig figs,
   * unit and uncertainty. Settings go on the name as on any line (`V:4`,
   * `x:sci`), and `to` converts (`V to mL`); any expression works. In a
   * `@show` block of its own, `@show.only.name.sym.val { F }`, it's its
   * line with those steps, applied after `steps` (the chains around the text).
   */
  inlineValue(source: string, steps: readonly StepsChain[] = []): { tex?: string; error?: string } {
    if (!this.evaluating) this.quietCalls.clear()
    const names = this.namesCalled(lineShape(source.trim()))
    if (names !== undefined) return this.namesShown(names)
    const inline = STEPS_SYNTAX.readInline(source)
    if (inline?.error) return { error: inline.error }
    if (inline?.chain) return this.inlineSteps(inline.inner, stepsOf([...steps, inline.chain], this.sheetSteps))
    const text = this.writtenLine(source.trim())
    // (A name a module shows itself, a reaction's: modules are asked first.)
    const own = IS_NAME.test(text) ? moduleInlineTex(this.modules, text, this.host) : undefined
    if (own !== undefined) return { tex: own }
    const settings = NAME_THEN_SETTINGS.exec(text)
    // A name on its own is read as a line of its own, so it shows as the variable
    // does (in the unit it was typed in); anything else is worked out as a value.
    const line = IS_NAME.test(text)
      ? text
      : settings
        ? `${INLINE_VALUE_NAME}${settings[2]} = ${settings[1]}${settings[3]}`
        : `${INLINE_VALUE_NAME} = ${text}`
    try {
      const result = this.evaluateLine(line, SHOWN_STEPS.value, true)
      if (result.error) return { error: readableMembers(result.error) }
      return { tex: nestBrackets(result.parts?.result ?? result.tex) }
    } finally {
      this.forget(INLINE_VALUE_NAME)
    }
  }

  /** A value for text with steps of its own (inlineValue): its line, `F = m a = 6.0 N`, showing them. */
  private inlineSteps(source: string, shown: ShownSteps): { tex?: string; error?: string } {
    const result = this.evaluateLine(this.writtenLine(source), shown, true)
    return result.error ? { error: readableMembers(result.error) } : { tex: nestBrackets(result.tex) }
  }

  /** Whether a variable's definition, worked out with the values now, still gives its value (none of them has changed since). */
  private stillGives(definition: Expr, name: string): boolean {
    try {
      return sameValue(evaluate(definition, this.scope), this.scope.get(name))
    } catch {
      return false
    }
  }

  /** What `@name(…)` is given, if a line (or a value in text) is a call to it and nothing else, each argument: `@name(L, t)` → L and t. */
  private namesCalled(shape: LineShape): string[] | undefined {
    if (shape.target) return undefined
    const call = soleCall(shape.valueParts)
    return call?.callee === NAMES_CALL ? call.argList : undefined
  }

  /**
   * `@name(L, t)`: how names are drawn, each as a line of just its name shows it with
   * only its name (`@show.only.name { L }`): L, a series' t, a function's head, ḡ_exp
   * for exp.g.avg, δL for delta L. Listed with commas.
   */
  private namesShown(args: readonly string[]): LineResult {
    const names = args.filter(Boolean)
    if (!names.length) return { tex: '', error: `Give ${NAMES_CALL} the names to show: ${NAMES_CALL}(L), or ${NAMES_CALL}(L, t).` }
    const onlyName: ShownSteps = new Set([STEP_KIND.name])
    const shown: string[] = []
    for (const name of names) {
      const r = this.evaluateLine(name, onlyName, true)
      if (r.error) return { tex: '', error: `${name}: ${r.error}` }
      shown.push(r.tex)
    }
    return { tex: shown.join(`${TEX_LIST}\\ `) }
  }

  defineConstant(input: string): CalcResult {
    const internal = internalTyped(input)
    if (internal) return { tex: '', error: internal }
    const { target } = lineShape(input)
    const name = target?.kind === NODE_KIND.assigned ? target.name : undefined
    if (!name) return { tex: '', error: `Inside ${SIGIL}${CONSTANTS_BLOCK}, each line is "name = value".` }
    if (isReservedConstantName(name)) {
      return { tex: '', error: `${SIGIL}${name} is built in (a namespace, a block, a layout's word), so a constant can't be called ${name}.` }
    }
    this.pushScope()
    try {
      const result = this.evaluate(input)
      if (!result.error && this.scope.has(name)) {
        this.constants.define(name, {
          value: this.scope.get(name),
          sf: this.vars.get(name)?.sf ?? EXACT,
          contributions: this.vars.get(name)?.contributions ?? new Map(),
          uncSf: this.vars.get(name)?.uncSf,
          declared: this.vars.get(name)?.declared === true,
        })
      }
      return result
    } finally {
      this.popScope()
    }
  }

  /**
   * Define a function's block (sheetFunctions.ts defineBlock): `opener` is its
   * head and its `=` (`f(x, y) =`), `body` reads its lines at each call.
   * `multiline`: it's inside an `@multiline` block, so every line
   * calling it is laid out that way; `steps`: the chains of the `@show` blocks
   * around it (its default steps: see UserFunction.steps). Its result: the
   * function's signature as LaTeX, or what's wrong with its head. `written`:
   * its lines as written, and where (the same exactly when what a call reads is),
   * so work calling it is kept by them (keyFunction).
   */
  defineFunctionBlock(opener: string, body: FunctionBody, multiline: boolean, steps: readonly StepsChain[], written: string): LineResult {
    const { target } = lineShape(opener)
    // (The tree opens a function's block only after a function's head: this is a safeguard.)
    if (target?.kind !== NODE_KIND.functionHead) return { tex: '', error: `${opener} isn't a function's head: f(x, y) =.` }
    return this.functions.defineBlock(target.name, target.entries!.filter(Boolean), body, multiline, steps, target.settings, written)
  }

  /**
   * A line as written, typeset and not worked out: a function's block's, shown
   * where it's defined, when its parameters have no values (`a = x^2`). Empty
   * if it isn't a calculation that can be typeset so (it's then shown as typed).
   * `head`, its function's, up to its `=` (`LS(x, y) =`): what it works out is
   * read as that function's body would be, its parameters series where it uses
   * them so (x.avg, [(x - x.avg)^2].sum: Σᵢ (xᵢ − x̄)²).
   */
  writtenTex(line: string, head?: string): string {
    const { target, value: typed } = lineShape(this.writtenLine(line))
    if (target && target.kind !== NODE_KIND.assigned) return ''
    const value = head ? lineShape(this.beforeShape(`${head} ${typed}`)).value : typed
    try {
      const expanded = this.constants.expand(value)
      if (expanded.error) return ''
      const tex = this.working.tex(this.expression(expanded.text).expr)
      return nestBrackets(target ? `${symbolTex(target.name)} = ${tex}` : tex)
    } catch {
      return ''
    }
  }

  /**
   * A function's block's return line, `return z`, worked out in the call being
   * made: what it gives back is the call's, shown as the call is
   * (`f(1, 2) = z = 3`). An error outside a call (the reader only reads a
   * return line in a call's block), or with nothing after `return`.
   */
  returnLine(expression: string, steps: readonly StepsChain[] = [], multiline = false, notation: LineNotation = {}): CalcResult {
    const frame = this.callStack.at(-1)
    if (!frame) return { tex: '', error: RETURN_OUTSIDE }
    if (!expression) {
      frame.failed = RETURN_WITHOUT_VALUE
      return { tex: '', error: RETURN_WITHOUT_VALUE }
    }
    this.lhsOverride = frame.title
    try {
      // (With the settings on the function's head, `f(x):dec:km`, as a variable's line has its own: shown as every call's result is.)
      const settings = frame.def.returnSettings.map((s) => `${SETTING_MARK}${s.text}`).join('')
      const result = this.evaluate(`${RETURNED_NAME}${settings} ${ASSIGN} ${expression}`, steps, multiline, notation)
      const returned = this.vars.get(RETURNED_NAME)
      if (result.error || !returned) frame.failed = result.error ?? RETURN_WITHOUT_VALUE
      else {
        const { returnUnit } = frame.def
        frame.returned = { value: returnUnit ? toDisplayUnit(returned.value, returnUnit, this.whereShown()) : returned.value, sf: returned.sf, contributions: returned.contributions }
      }
      return { ...result, assigned: undefined }
    } finally {
      this.lhsOverride = undefined
      this.forget(RETURNED_NAME)
    }
  }

  /** The calls to functions' blocks being made, innermost last: what each gives back is its return line's. */
  private readonly callStack: CallFrame[] = []

  /**
   * Read a function's block's lines for a call (the parameters set already, in
   * the call's scope): what they show, and what its return line gave back, if
   * it has one, or what went wrong with it.
   */
  private runBody(name: string, def: UserFunction, title: string): { shown: unknown; returned?: Returned; failed?: string } {
    if (this.callStack.length >= MAX_CALL_DEPTH) throw new ExplainedError(tooDeep(name))
    const frame: CallFrame = { def, title }
    this.callStack.push(frame)
    try {
      return { shown: def.body!(title), returned: frame.returned, failed: frame.failed }
    } finally {
      this.callStack.pop()
    }
  }

  /**
   * A call to a function's block that isn't shown (from inside an expression
   * mathjs works out: a call the function makes to itself, or from a one-line
   * function's body): its lines read in a scope of their own, nothing in them
   * shown, for what it gives back. A function that gives nothing back can't be
   * used so.
   */
  private callQuietly(name: string, def: UserFunction, args: readonly unknown[]): unknown {
    // A line works its expression out more than once (its value, sig figs, uncertainty), and a function calling
    // itself twice (fib(n - 1) + fib(n - 2)) calls itself again with the same arguments: each is worked out once a line.
    const key = args.map(String).join(ARGUMENT_KEY_SEPARATOR)
    const known = this.quietCalls.get(def) ?? new Map<string, unknown>()
    this.quietCalls.set(def, known)
    if (known.has(key)) return known.get(key)
    const value = this.callQuietlyNow(name, def, args)
    known.set(key, value)
    return value
  }

  /** What each call to a function's block worked out quietly on this line gave back, by its arguments (callQuietly). */
  private readonly quietCalls = new Map<UserFunction, Map<string, unknown>>()

  /** A call worked out quietly (callQuietly), now. */
  private callQuietlyNow(name: string, def: UserFunction, args: readonly unknown[]): unknown {
    const caller = this.vars
    const depth = this.traceDepth
    // (Inside the scope it's defined in: see traceCall.)
    this.enter(new Scope(def.definedIn))
    this.views.push()
    // (Nothing inside it shows its working: calls in it are worked out quietly too.)
    this.traceDepth = MAX_TRACE_DEPTH
    try {
      def.params.forEach((p, i) => this.store(p, { value: castArgument(p, def.casts[i], args[i], this.whereShown()), sf: EXACT }))
      const { returned, failed } = this.runBody(name, def, '')
      if (failed) throw new ExplainedError(failed)
      if (!returned) throw new ExplainedError(givesNothing(name))
      return returned.value
    } finally {
      this.traceDepth = depth
      this.views.pop()
      this.enter(caller)
    }
  }

  // -------------------------------------------------------------------------
  // A call's working (the sheet's functions themselves: sheetFunctions.ts)
  // -------------------------------------------------------------------------

  /**
   * Show what happens inside a call: work out the function's expression through
   * the normal line evaluator, in a scope like the function's own, with each
   * parameter bound to its argument's value, sig figs and uncertainty. Returns
   * the working of the calls inside it, and the pieces of its expression. Its
   * working shows the steps of the `@show` blocks around where the function
   * is written, then around the call, then its body's own (UserFunction.steps).
   */
  private traceCall(call: CallExpr) {
    const def = this.functions.named(call.fn.name)
    if (!def || def.params.length !== call.args.length || this.traceDepth >= MAX_TRACE_DEPTH) return null
    const chains = [...def.steps, ...this.lineSteps, ...(def.ownSteps ? [def.ownSteps] : [])]
    const shown = stepsOf(chains, this.sheetSteps)
    const explicit = chains.length > 0

    // A series given whole, f(t): its parameter is that series (the variables it is, t__1, t__2, …), not a value.
    const series = call.args.map((a) => this.seriesGiven(a))
    // (A call a function's block makes to itself is worked out, not shown: callQuietly. Given a series, its parameter
    // is that series inside, as a one-line function's is: x.avg, [(x - x.avg)^2].sum.)
    if (def.body && this.callStack.some((f) => f.def === def)) return null
    // (A function's block's call is shown titled as it's written here, in the caller's terms.)
    const title = def.body ? this.working.tex(call) : ''
    // Arguments are worked out in the calling scope.
    let args: ({ value: unknown; sf: number; contributions: Contributions; shown?: string } | undefined)[]
    try {
      args = call.args.map((a, i) => (series[i] ? undefined : {
        // A cast parameter shows its argument converted (0.100 nm → 1.00e-10 m).
        value: castArgument(def.params[i], def.casts[i], this.typedValue(a), this.whereShown()),
        sf: this.sigFigs.of(a, false),
        contributions: this.uncertainty.propagate(a),
        // f(pi) shows π inside the function's working, not 3.14159, and a variable
        // that stays symbolic (defined in @show.only.name.sym) stays symbolic as an argument.
        shown: isSymbol(unwrap(a))
          ? this.vars.get((unwrap(a) as SymbolExpr).name)?.shown ?? this.working.constantForm(a)
          : this.working.constantForm(a),
      }))
    } catch {
      return null
    }
    // A series parameter shows as the series it was given, and so do its members and statistics: x̄ as t̄.
    const callerSeriesAliases = this.working.seriesAliases
    const seriesAliases = new Map(callerSeriesAliases)
    call.args.forEach((a, i) => {
      if (series[i]) seriesAliases.set(def.params[i], this.working.seriesAliasOf((unwrap(a) as SymbolExpr).name))
    })

    // Parameters show as the argument they were given, in the caller's terms
    // (psi_200, 2r, 1.00 Å), not as the parameter's own name.
    const callerAliases = this.working.paramAliases
    // An argument that uses the enclosing call's parameters is put in terms of
    // what those were given, so nested calls chain.
    const aliases = new Map<string, Expr>()
    // (A function with a display name isn't shown called, its formula is (workParsed): there, a parameter given a
    // value is its own name, R = t/n = 10.0 s/5, so the formula shows; one given names is them, t_total/N.)
    const labelled = this.vars.get(call.fn.name)?.label !== undefined
    call.args.forEach((a, i) => {
      if (labelled && findAll(unwrap(a), isConstant).length) return
      aliases.set(def.params[i], this.working.withAliases(unwrap(a)))
    })
    // So is a parameter's uncertainty, given a variable: δA, given k1, shows as δk1.
    def.params.forEach((p) => {
      const given = aliases.get(p)
      if (!given || !isSymbol(given)) return
      for (const letter of UNCERTAINTY_WORDS) aliases.set(uncertaintyName(letter, p), symbol(uncertaintyName(letter, given.name)))
    })

    // A tuple passed in (a vector) is shown inside the function as it is outside.
    const argLooks = call.args.map((a) => this.lookOf(a))
    // A function's block is read as its lines would be where it's called: a variable passed in is that variable,
    // everything kept about it (how it was worked out, for δK's working), under the parameter's name, and shown
    // by its own (y = v^2); a parameter given a value or an expression (no cast) is its own name (y = x^2 = 3^2).
    const passed = def.body ? call.args.map((a, i) => passedVariable(unwrap(a), def.casts[i], this.vars)) : []
    const blockAliases = new Map<string, Expr>()
    passed.forEach((v, i) => {
      if (!v) return
      const [p, given] = [def.params[i], (unwrap(call.args[i]) as SymbolExpr).name]
      blockAliases.set(p, symbol(given))
      for (const letter of UNCERTAINTY_WORDS) blockAliases.set(uncertaintyName(letter, p), symbol(uncertaintyName(letter, given)))
    })
    // The body runs in a scope of its own: inside the one the function was defined in, or a function's block's,
    // inside the calling line's, as a @scope block written there.
    const caller = this.vars
    // (Inside the scope it's defined in, a one-line function's or a block's: names are looked up where it's written,
    // as they are now, when it's called: lexical and live, as in JavaScript.)
    this.enter(new Scope(def.definedIn))
    this.views.push()
    this.traceDepth++
    this.working.paramAliases = def.body ? blockAliases : aliases
    this.working.seriesAliases = seriesAliases
    try {
      def.params.forEach((p, i) => {
        const given = series[i]
        const arg = args[i]
        if (given) {
          // (The sheet's own series of the parameter's name, if it has one, is hidden in here.)
          this.vars.shadowSeries(p)
          this.views.set(p, given, caller)
        } else if (passed[i]) {
          this.vars.set(p, passed[i]!)
        } else if (arg) {
          this.store(p, {
            value: arg.value, sf: arg.sf, contributions: arg.contributions, shown: arg.shown,
            look: isTuple(arg.value) ? argLooks[i] : undefined,
          })
        }
      })
      // A function's block: its lines read as a block's are, shown as a block before the calling line (what it
      // gives back stands for the call there, as a call given a series does, so it isn't worked out again).
      if (def.body) {
        const { shown, returned, failed } = this.runBody(call.fn.name, def, title)
        const calls = [shown]
        if (failed) return { lines: [], calls, error: `In ${call.fn.name}: ${failed}` }
        if (!returned) return { lines: [], calls, procedure: true }
        return { lines: [], calls, retSf: def.returnSf ?? returned.sf, result: { ...returned, sf: def.returnSf ?? returned.sf } }
      }
      // The function's own .multiline lays out its working too.
      const outerMultiline = this.multiline
      this.multiline = outerMultiline || def.multiline
      // (A call in its working is made in its working's steps.)
      const outerSteps = this.lineSteps
      this.lineSteps = chains
      // Given a series, the call is what its body comes to here (a function's compiled body takes only values):
      // worked out as a hidden name's line, whose value, sig figs and uncertainty the caller then uses.
      const held = series.some(Boolean) ? calledName(0) : undefined
      let r: LineResult
      try {
        r = this.evaluateLine(held ? `${held} ${ASSIGN} ${def.expression}` : def.expression, shown, explicit)
      } finally {
        this.multiline = outerMultiline
        this.lineSteps = outerSteps
      }
      const result = held && !r.error ? this.vars.get(held) : undefined
      return { lines: r.trace ?? [], calls: r.calls, ret: r.parts, shown, retSf: def.returnSf ?? r.sf, result, error: held ? r.error : undefined }
    } finally {
      this.working.paramAliases = callerAliases
      this.working.seriesAliases = callerSeriesAliases
      this.traceDepth--
      this.views.pop()
      this.enter(caller)
    }
  }

  /**
   * The variables a series given whole to a sheet's function is, in order (its
   * parameter then looks them up, as a slice does); undefined if the argument
   * isn't a series' name. (t, given to f(x), makes x__1 look up t__1.)
   */
  private seriesGiven(arg: Expr): string[] | undefined {
    const n = unwrap(arg)
    if (!isSymbol(n) || this.scope.has(n.name)) return undefined
    const members = this.aggregates.members(n.name)
    if (!members.length) return undefined
    // A member of a lookup (a slice's, a parameter's own series) is the variable it looks up.
    return members.map((m) => this.views.resolveFully(m) ?? m)
  }
  // -------------------------------------------------------------------------
  // Evaluation
  // -------------------------------------------------------------------------

  /** mathjs's message for a name that's a series, not a value (`2 * t`), explained: what to write instead (seriesInMaths). */
  private seriesHint(message: string): string {
    const error = mathsError(message)
    if (error.kind !== MATHS_ERROR.undefinedName) return message
    const typed = error.name
    const count = this.aggregates.members(expandDots(typed)).length
    return count ? seriesInMaths(expandDots(typed), count) : message
  }

  /**
   * Evaluate one line. `steps`: the chains of the `@show` blocks around it,
   * outermost first, which say the steps it shows (stepsOf). `multiline`:
   * `.multiline` on a block around it; `notation`: `.sci` or `.dec`. `display`:
   * how a block around it says to show it (hidden), which the blocks of calls on
   * it are shown as too: what's kept for the line is kept apart for each.
   */
  evaluate(input: string, steps: readonly StepsChain[] = [], multiline = false, notation: LineNotation = {}, display = ''): CalcResult {
    const shown = stepsOf(steps, this.sheetSteps)
    // (A line in a block that chose its steps: a variable it defines and shows no value of stays a symbol later.)
    const explicit = steps.length > 0
    // A line can be worked out while another is (a function's block's, read for a call on it): what's set for
    // the line it's in is put back after it, and the modules hear only of the outermost line.
    const outer = { multiline: this.multiline, notation: this.lineNotation, steps: this.lineSteps }
    this.lineSteps = steps
    const nested = this.evaluating++ > 0
    this.multiline = multiline
    this.lineNotation = notation
    if (!nested) {
      // (What a call worked out to on another line may not be what it works out to on this one.)
      this.quietCalls.clear()
      this.lineModuleSettings = []
    }
    try {
      // (A module's own member, typed: what to write instead. What a module writes for the engine can use it.)
      const internal = internalTyped(input)
      if (internal) return { tex: '', error: internal }
      // (A name whose line failed, used here: this line can't be what it says. See `unworked`.)
      const written = this.writtenLine(input)
      const stale = nested ? undefined : this.unworkedUse(written)
      if (stale) {
        this.noteWorked(written, false)
        return { tex: '', error: stale }
      }
      // (Each of the sheet's lines kept between runs by what it reads, as a module's work is: PERFORMANCE.md, step 9.)
      const work = () => this.evaluateLine(this.rewriteLine(input), shown, explicit)
      const worked = nested ? work() : this.keep(workKey(SHEET_LINE, input, String(explicit), display, ...shown), work)
      const { tex, warning, info, trace, calls, shownByCall, figure, block, defines, parts } = worked
      // (A line the library couldn't read: what's wrong, from the line as typed.)
      const error = explainedSyntaxError(worked.error, input)
      if (!nested) this.noteWorked(written, !error)
      // Messages name a namespace's members as typed, a.x_1 (not a__x_1), and a module's inside names as the sheet does.
      // (And it's explained in a module's terms, if one has something to say: a named plot's missing p.slope; one of
      // MathScribe's functions written without its @; a series where a value was wanted.)
      const readable = (s: string | undefined) => (s === undefined ? s
        : builtinCallHint(this.seriesHint(moduleExplainedMessage(s.includes(JOIN) ? readableMembers(s) : s))))
      // Brackets by nesting, ( ) inside [ ] inside { }, once each equation is finished.
      return {
        tex: nestBrackets(tex), error: readable(error), warning: readable(warning), info: readable(info), calls, shownByCall, figure, block, defines,
        assigned: error ? undefined : this.assignedBy(input),
        // (Its result alone, if it works one out: a value typed as it is has none.)
        result: !error && parts?.result ? { tex: nestBrackets(parts.result), approx: parts.approx === true } : undefined,
        trace: trace?.length ? trace.map((t) => ({ ...t, tex: nestBrackets(t.tex) })) : undefined,
      }
    } catch (e) {
      // Anything a line's own handling didn't catch stays that line's error, not the whole sheet's.
      // (A problem that's explained already, such as a species', is shown as it is.)
      return { tex: '', error: readableMembers(e instanceof ExplainedError ? e.message : unexpectedError(e, this.whereShown())) }
    } finally {
      this.multiline = outer.multiline
      this.lineNotation = outer.notation
      this.lineSteps = outer.steps
      if (!nested) this.lineModuleSettings = []
      this.evaluating--
    }
  }

  /** How many lines are being worked out, one inside another (see evaluate). */
  private evaluating = 0

  /** The settings of the line being worked out that are a module's (`m:formula = …`): see whereShown. */
  private lineModuleSettings: readonly string[] = []

  /** Where what's being worked out is shown: the sheet's modules, and the settings of its line that are theirs. */
  private whereShown(): Shown {
    return { modules: this.modules, settings: this.lineModuleSettings }
  }

  /**
   * A warning for `sin(30)`, if a line has one: sin, cos or tan given a number
   * without a unit (or a name holding one) bigger than a whole turn in radians,
   * which is almost always degrees written without `deg`. Only a number or a
   * name on its own: a formula, `sin(2 * pi * f * t)`, is radians on purpose.
   */
  private likelyDegrees(expr: Expr): string | undefined {
    const trig: readonly string[] = [FN.sin, FN.cos, FN.tan]
    const plain = (n: Expr): boolean => isConstant(n) || isSymbol(n)
      || isLiteral(n) || (isOp(n, OP.unaryMinus) && plain(n.args[0]))
    for (const call of findAll(expr, (n) => isCall(n) && trig.includes(n.fn.name)) as CallExpr[]) {
      const arg = call.args.length === 1 ? unwrap(call.args[0]) : undefined
      if (!arg || !plain(arg)) continue
      let value: unknown
      try {
        value = evaluate(arg, this.scope)
      } catch {
        continue
      }
      if (typeof value !== 'number' || Math.abs(value) <= FULL_TURN_RAD) continue
      // (The number as typed, 35.0, so writing it with deg keeps its sig figs.)
      const typed = isLitCall(arg) && isConstant(arg.args[0]) ? String(arg.args[0].value) : `${value}`
      const given = isSymbol(arg) ? `${arg.name}, ${typed},` : typed
      return `${call.fn.name} works in radians, so ${given} is taken as ${typed} rad. `
        + `For degrees, write it with deg: ${typed} deg.`
    }
    return undefined
  }

  /**
   * Names whose line failed, each with the name as its line assigned it and the
   * scope it was in. A failed line leaves its name as it was before (undefined,
   * an older value, or a substance's 1 mol until its amount is set), so a later
   * line using it would go on quietly with that; instead it's an error naming
   * it. A namespace's member (`HCl.n`, kept as `HCl__n`) marks the whole
   * namespace, since its other members follow from it (`HCl.m`). Working the
   * name out again, in this scope or one inside it, clears it.
   */
  private readonly unworked = new Map<string, { name: string, scope: Variables }>()

  /** What a line (as the `names` step leaves it, dots joined) assigns: the names it sets. */
  private static assignedNames(text: string): string[] {
    const { target } = lineShape(text.trim())
    if (!target || target.kind === NODE_KIND.functionHead) return []
    return target.kind === NODE_KIND.unpack
      ? (target.unpacked ?? []).flatMap((u) => u.target?.name ?? [])
      : [target.name]
  }

  /** The key a name is kept under in `unworked`: a namespace's member's namespace (HCl__n's HCl), or the name. */
  private static unworkedKey = (name: string): string => memberOf(name)?.namespace ?? name

  /** Keeps what a line set as worked out or not (see `unworked`). */
  private noteWorked(text: string, worked: boolean): void {
    for (const name of Calculator.assignedNames(text)) {
      const key = Calculator.unworkedKey(name)
      if (worked) this.unworked.delete(key)
      else this.unworked.set(key, { name, scope: this.vars })
    }
  }

  /** The error for a line using a name whose line failed (see `unworked`), if it does: not the names it assigns. */
  private unworkedUse(text: string): string | undefined {
    if (!this.unworked.size) return undefined
    const visible = (scope: Variables) => {
      for (let s: Variables | undefined = this.vars; s; s = s.parent) if (s === scope) return true
      return false
    }
    const used = (parts: readonly Part[]): string | undefined => {
      for (const p of parts) {
        if (!isToken(p)) {
          // (Not the names it assigns, or words that aren't names: a unit's, `m` in `5 m`, or an `@` name's.)
          if (p.kind === NODE_KIND.assigned || p.kind === NODE_KIND.unpack || NOT_NAMES.has(p.kind)) continue
          const inner = used(p.parts)
          if (inner) return inner
          continue
        }
        if (p.t !== TOKEN_KIND.word) continue
        const entry = this.unworked.get(Calculator.unworkedKey(p.text))
        if (entry && visible(entry.scope)) return entry.name
      }
      return undefined
    }
    const name = used(lexLine(text))
    return name === undefined ? undefined
      : `${readableMembers(name)} wasn't worked out: its line has an error, so this would go on with an old value. Fix that line first.`
  }

  /** A line's text as the modules read it before anything else does (a species' name as its formula), by its parts. */
  private rewriteLine(text: string): string {
    const parts = lexLine(text)
    const rewritten = this.modules.reduce((p, m) => m.rewriteLine(p), parts)
    return rewritten === parts ? text : rewritten.map(textOf).join('')
  }

  /**
   * A line's text written out as its pipeline's first steps would, before it's
   * read for anything else (its shape, its names): the modules' rewrite (a
   * species' name as its formula), then a name's members as words (`a.x_1` →
   * a__x_1), by its parts; a line the tree reads with an error in it by its
   * text's rewrite, as the names step does.
   */
  private writtenLine(text: string): string {
    const read = readStatement(lexLine(text))
    const rewritten: readonly Part[] = this.modules.reduce<readonly Part[]>((p, m) => m.rewriteLine(p), read)
    if (hasErrorNode(rewritten)) return expandDots(rewritten.map(textOf).join(''))
    const written = rewriteParts(rewritten, dotsExpanded)
    return written === read ? text : written.map(textOf).join('')
  }

  /** The steps the sheet's lines show, where no `@show` block says otherwise (and what `@show.sheet` starts from). */
  private readonly sheetSteps: ShownSteps

  /** The chains of the `@show` blocks around the line being evaluated (a call in a function's working: around the call, after its definition's). */
  private lineSteps: readonly StepsChain[] = []

  /** `.multiline` on a block around the line being evaluated: each `=` (and in a call's working too) on its own row. */
  private multiline = false

  /** `.sci` / `.dec` on a block around the line being evaluated. */
  private lineNotation: LineNotation = {}

  /** The left-hand side to show instead of the assigned name (set while unpacking). */
  private lhsOverride: string | undefined
  /** While unpacking: which names declare their sig figs (`@tuple(a, b:2) = …`). */
  private unpackDeclaredSf: boolean[] | undefined
  private nextUnpack = 0

  /**
   * `@tuple(a, b, c) = expr`: work out the tuple on the right (shown as
   * (a, b, c) = …), then store each of its values as a variable of its own.
   */
  private evaluateUnpack(entries: readonly UnpackedName[], rhs: string, showing: ShownSteps, explicit: boolean): LineResult {
    const parsed = entries.map(parseTupleName)
    const lhs = `\\left(${entries.map((n, i) => {
      const p = parsed[i]
      return 'error' in p ? n.text : symbolTex(p.name)
    }).join(', ')}\\right)`
    const bad = parsed.find((p) => 'error' in p)
    if (bad && 'error' in bad) return { tex: lhs, error: bad.error }
    const targets = parsed as TupleName[]
    const names = targets.map((t) => t.name)
    const twice = names.find((n, i) => names.indexOf(n) !== i)
    if (twice) return { tex: lhs, error: `${twice} is listed twice.` }

    const hidden = unpackedName(this.nextUnpack++)
    this.lhsOverride = lhs
    this.unpackDeclaredSf = targets.map((t) => t.sf !== undefined)
    let result: LineResult
    try {
      result = this.evaluateLine(`${hidden} = ${rhs}`, showing, explicit)
    } finally {
      this.lhsOverride = undefined
      this.unpackDeclaredSf = undefined
    }
    const value = this.scope.get(hidden)
    const sf = this.vars.get(hidden)?.sf ?? EXACT
    this.forget(hidden)
    if (result.error) return result
    if (!isTuple(value)) {
      return { ...result, error: `The right-hand side isn't a tuple, so it can't be unpacked into ${names.join(', ')}.` }
    }
    const values = valuesOf(value) as unknown[]
    if (values.length !== names.length) {
      return {
        ...result,
        error: `The tuple has ${values.length} value${values.length === 1 ? '' : 's'}, but ${names.length} names are given.`,
      }
    }
    // Each name's own settings: `@tuple(r:3, theta:deg) = …`.
    let converted: unknown[]
    try {
      converted = values.map((v, i) => (targets[i].unit ? toDisplayUnit(v, targets[i].unit!, this.whereShown()) : v))
    } catch (e) {
      return { ...result, error: messageOf(e, this.whereShown()) }
    }
    const shown = targets.map((t) => (t.sf === undefined
      ? { sf, forced: false, notation: t.notation }
      : { sf: t.sf === EXACT_SETTING ? EXACT : t.sf, forced: true, notation: t.notation }))
    targets.forEach(({ name }, i) => this.store(name, {
      value: converted[i], sf: shown[i].sf, declared: shown[i].forced, notation: shown[i].notation,
    }))
    // With settings on the names, the result shows each value that way.
    if (!targets.some((t) => t.sf !== undefined || t.unit || t.notation) || !result.parts) return result
    const parts = { ...result.parts, result: this.display.valuesTex(converted, shown), approx: false }
    return { ...result, parts, tex: layoutEquation(showing, parts, this.multiline) }
  }

  /** An expression as typed, as TeX (an unnamed table column's header): `delta x / x` → δx/x. */
  private expressionTex(expr: string): string {
    try {
      const written = deltaRefsNamed(readExpression(lexExpression(expr))).map(textOf).join('')
      return this.working.tex(this.expression(written).expr)
    } catch {
      return `\\text{${expr}}`
    }
  }

  /**
   * A formula, typeset and not worked out (the formula module's `@formula { }`):
   * every name a symbol, never a value, a unit or a constant, and each side of
   * its `=`s set as an expression would be (`F = m * a` → F = ma).
   */
  formulaTex(line: string): { tex: string; error?: string } {
    let sides: (Expr | undefined)[] | undefined
    try {
      sides = buildFormulaSides(line)
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e
    }
    // (What the tree can't build, the library reads from its text, as written: TOKENS.md 7c.)
    const texts = sides ? undefined : formulaSides(line)
    if ((sides ?? texts!).some((s) => !s)) return { tex: '', error: 'A formula has something on each side of its =: F = m * a.' }
    // Every name a symbol, as typed: a formula states a relation, so a variable's or series' display name
    // (T:"Period", on a line before it) isn't its T.
    this.namesAsSymbols = true
    try {
      return { tex: (sides ?? texts!.map((s) => parse(s))).map((s) => this.working.tex(s!)).join(' = ') }
    } catch (e) {
      return { tex: '', error: `This formula couldn't be read: ${e instanceof Error ? e.message : String(e)}` }
    } finally {
      this.namesAsSymbols = false
    }
  }

  /** While a formula is drawn (formulaTex): no name is shown by a display name. */
  private namesAsSymbols = false

  /**
   * Work kept between runs (ModuleHost.keep, and each of the sheet's lines:
   * kept.ts): done and recorded the first time; after that, while it's asked
   * for in the same mode and every name it read holds the same, what it forgot
   * is forgotten, its effects done (apply) and what it stored stored again, in
   * place of doing it. Kept only if that's all it did that lasts: no constant
   * or display name set, no line's failure noted (lastingState), nothing a
   * module holds changed but through ModuleHost.change, and nothing done by a
   * step that doesn't say it can be (LineStep.keepable).
   * Each piece of work is its own source of uncertainties, named by its key and
   * how many times it's been asked for before in this run (withSources), so
   * what it makes is the same whether it's done or kept.
   */
  private keep<T>(key: string, work: () => T): T {
    const nth = this.asked.get(key) ?? 0
    this.asked.set(key, nth + 1)
    return this.withSources(workKey(key, nth), () => this.keptOr(workKey(key, nth), work))
  }

  /** Work kept (see keep), as the `nth` time its key's asked for in this run: `key`. */
  private keptOr<T>(key: string, work: () => T): T {
    // (Inside a call to a sheet's function, it's simply done: it's part of that.)
    if (this.callStack.length || this.traceDepth) return work()
    // (Inside other work being kept, a line's: kept as well, and what it reads read by that too.)
    const outer = this.vars.watched as WorkRecording | undefined
    const held = this.modulesHeld()
    const full = workKey(key, this.modeKey(), held)
    const known = keptWork(full)
    const holds = known !== undefined && this.stillHolds(known)
    if (holds && !keptCheck.on) {
      outer?.readKept(known, this.vars)
      for (const name of known.forgotten) this.forget(name)
      for (const effect of known.effects) this.apply(effect as SheetEffect)
      for (const [name, v] of known.stored) this.vars.set(name, v)
      return known.answer as T
    }
    const before = this.lastingState()
    const changes = this.moduleChanges
    const recording = new WorkRecording(this.vars, outer)
    this.vars.startWatching(recording)
    let answer: T
    try {
      answer = work()
    } finally {
      if (outer) this.vars.startWatching(outer)
      else this.vars.stopWatching()
    }
    if (!recording.keepable || this.lastingState() !== before) return answer
    // (What a module holds changed only through its changes, done again when the work is kept: ModuleHost.change.)
    const heldAfter = this.modulesHeld()
    if (heldAfter !== held && this.moduleChanges === changes) return answer
    const { reads, above, series, forgotten, stored, effects } = recording
    const done: KeptWork = { reads, above, series, forgotten, stored, effects, answer, held: heldAfter }
    if (holds) Calculator.checkKept(key, known, done)
    keepWork(full, done)
    return answer
  }

  /** How many times each piece of work has been asked for in this run (keep): the same work twice is two. */
  private readonly asked = new Map<string, number>()

  /** The work whose sources of uncertainty are being made, innermost last: each its name, and how many it's made. */
  private readonly sourceFrames: { name: string; made: number }[] = []

  /** Do `work` as its own source of uncertainties, `of`: each it makes is named by `of` (hashed) and its count. */
  private withSources<T>(of: string, work: () => T): T {
    this.sourceFrames.push({ name: sourceName(of), made: 0 })
    try {
      return work()
    } finally {
      this.sourceFrames.pop()
    }
  }

  /** A new source of uncertainty, the work's being done's next (see keep); outside any, the sheet's next. */
  private newSource(): SourceId {
    const frame = this.sourceFrames.at(-1) ?? this.sheetSources
    return `${frame.name}${SOURCE_JOIN}${frame.made++}`
  }

  /** A name for something a call makes (MadeMembers): the work's being done's next, named as its sources are (newSource). */
  private newMadeName(): string {
    const frame = this.sourceFrames.at(-1) ?? this.sheetSources
    return madeName(frame.made++, frame.name)
  }

  /** The sources made outside any work kept: numbered in the order they're met (an imported column's values). */
  private readonly sheetSources = { name: '', made: 0 }

  /** What a line is worked out in, that work kept for it depends on: the options, and what's set for the line it's in, and what it reads besides its names: the sheet's constants and display-name templates. */
  private modeKey(): string {
    return JSON.stringify([
      this.options, this.lineSteps, this.multiline, this.lineNotation, this.lineModuleSettings, this.namesAsSymbols,
      this.lhsOverride ?? null, this.unpackDeclaredSf ?? null, [...this.seriesNames].map(([base, name]) => [base, name.tex]),
      this.constants.keptState(), this.displayNames.keptState(),
    ])
  }

  /** What, besides its variables and what modules hold, lasts of what's done: kept work mustn't change it (see keep). */
  private lastingState(): string {
    return workKey(this.sheetSources.made, this.constants.version, this.unworked.size, this.displayNames.version)
  }

  /** What every module holds (EngineModule.keptState): work is kept with it, and may change it only through its changes (ModuleHost.change). */
  private modulesHeld(): string {
    return workKey(...this.modules.map((m) => m.keptState()))
  }

  /** How many changes modules have made to what they hold (ModuleHost.change), in this run. */
  private moduleChanges = 0

  /** Whether everything kept work read is as it was. */
  private stillHolds(known: KeptWork): boolean {
    if (!readsHold(known, this.vars)) return false
    for (const [base, was] of known.series) if (membersKey(this.aggregates.members(base)) !== was) return false
    return true
  }

  /** Work done again, checked against what was kept of it (keptCheck): an error if it differs. */
  private static checkKept(key: string, known: KeptWork, done: KeptWork): void {
    const stored = (w: KeptWork) => workKey(...[...w.stored].map(([name, v]) => workKey(name, variableKey(v) ?? '')).sort())
    const rest = (w: KeptWork) => JSON.stringify([[...w.forgotten].sort(), w.effects, w.answer, w.held])
    if (stored(known) !== stored(done) || rest(known) !== rest(done)) {
      throw new Error(`Kept work differs from the work done again, for ${key}`)
    }
  }

  /**
   * Something done that lasts besides storing and forgetting names, done (and
   * done again for work kept: keep): a lookup's series set, those of a
   * namespace cleared, a series' display name set or taken away, a module's
   * change to what it holds (EngineModule.redo). Work being kept
   * is told of it.
   */
  private apply(effect: SheetEffect): void {
    if (effect.kind === EFFECT.view) this.views.set(effect.base, [...effect.names])
    else if (effect.kind === EFFECT.clearViews) this.views.clear(effect.namespace)
    else if (effect.kind === EFFECT.module) {
      this.modules.find((m) => m.id === effect.module)?.redo(effect.change)
      this.moduleChanges++
    }
    else if (effect.name) this.seriesNames.set(effect.base, effect.name)
    else this.seriesNames.delete(effect.base)
    this.vars.watched?.effect(effect, effect.kind === EFFECT.view ? [effect.base] : undefined)
  }

  private forget(name: string): void {
    this.vars.delete(name)
  }

  /**
   * A line's pipeline: the core's steps and the modules' (their line forms and
   * other steps), in the order of their stages (LINE_STAGE), the core's first at
   * each stage. Made once, from the modules this Calculator was given.
   */
  private get steps(): readonly LineStep[] {
    if (!this.pipeline) {
      const steps: LineStep[] = [...this.coreSteps(), ...this.modules.flatMap(moduleLineSteps)]
      // (Sorting keeps the order within a stage: the core's, then each module's as given.)
      this.pipeline = steps.sort((a, b) => LINE_STAGES.indexOf(a.stage) - LINE_STAGES.indexOf(b.stage))
    }
    return this.pipeline
  }

  private pipeline: readonly LineStep[] | undefined

  /** Work a line out: through its pipeline, until a step gives its result (`work`, the last, always does). */
  private evaluateLine(input: string, shown: ShownSteps, explicit = false): LineResult {
    this.linesInLine++
    try {
      // (Without `unc`, its values are shown without their ±.)
      return this.display.showingUncertainty(shown.has(UNCERTAINTY_SHOWN), () => this.lineResult(input, shown, explicit))
    } finally {
      this.linesInLine--
    }
  }

  /**
   * How many lines are being worked out inside one another through evaluateLine: 1 for a sheet's
   * line, more for what's worked out inside it (a table's or a series' rows, by a module).
   */
  private linesInLine = 0

  /** A line evaluated (evaluateLine), with its values' ± shown or not as already set. */
  private lineResult(input: string, shown: ShownSteps, explicit: boolean): LineResult {
    const line = lineInProgress(input, shown, explicit)
    for (const step of this.steps) {
      const result = step.run(line, this.host)
      if (!result) continue
      // (Worked out by a step that can't say what lasts of it: the work it's part of isn't kept.)
      if (!step.keepable) this.vars.watched?.notKeepable()
      return result
    }
    throw new Error('A line went through every step of its pipeline without being worked out.')
  }

  /**
   * A line's text as the steps before its shape is read leave it (`names`,
   * `members`: a.x_1 as a__x_1, a module's notation written out, as a series'
   * `[(x - x.avg)^2].sum` in a function's body is), nothing worked out.
   */
  private beforeShape(text: string): string {
    const line = lineInProgress(text, SHOWN_STEPS.sheet, false)
    for (const step of this.steps) {
      if (LINE_STAGES.indexOf(step.stage) >= LINE_STAGES.indexOf(LINE_STAGE.shape)) break
      if (step.run(line, this.host)) break
    }
    return line.text
  }

  /** The core's steps of a line's pipeline, each at its stage. */
  private coreSteps(): LineStep[] {
    const step = (stage: LineStage, run: (line: CoreLine) => LineResult | undefined) => new CoreStep(stage, run)
    const made = new MadeMembers(() => this.newMadeName())
    return [
      // A member read off a call that makes something with members, `@chem.substance({H2O}).M`: of what it made.
      step(LINE_STAGE.raw, (line) => made.run(line, this.host)),
      // `a.x_1`, a namespace's member, is the variable a__x_1 inside: a word in place of its node.
      // (A line the tree reads with an error in it, `a.f(2)`, keeps its text's rewrite, and so the library's message for it.)
      step(LINE_STAGE.names, (line) => {
        expandLineDots(line)
        return undefined
      }),
      step(LINE_STAGE.shape, (line) => this.byShape(line)),
      step(LINE_STAGE.settings, (line) => this.readSettings(line)),
      step(LINE_STAGE.expand, (line) => this.expand(line)),
      // A call that's a line of its own, inside an expression: `x = 2 * @table(t)`.
      step(LINE_STAGE.check, (line) => {
        const stray = strayLineFormCall(line.text)
        return stray ? { tex: '', error: stray } : undefined
      }),
      // A series where a value is wanted: `w = 2 * t`.
      step(LINE_STAGE.check, (line) => {
        const shape = line.shape
        const assigned = shape?.target?.kind === NODE_KIND.assigned ? shape.target.name : undefined
        const series = this.aggregates.seriesAsValue(line.text, assigned)
        return series ? { tex: '', error: series } : undefined
      }),
      step(LINE_STAGE.work, (line) => this.work(line)),
    ]
  }

  /**
   * What the line assigns to, read from its tokens (tree/shapes.ts): names to
   * unpack into, a function's head, or a display-name template, each worked out
   * as a whole; or a name, which goes on.
   */
  private byShape(line: CoreLine): LineResult | undefined {
    const shape = lineShape(line.text.trim())
    line.shape = shape
    const { target } = shape
    // `@tuple(a, b, c) = …` unpacks a tuple.
    if (target?.kind === NODE_KIND.unpack && shape.value) return this.evaluateUnpack(target.unpacked!, shape.value, line.shown, line.explicit)
    if (target?.kind === NODE_KIND.functionHead && shape.value) {
      // (Bad parameters, like `g(x y)`, get defineFunction's error rather than mathjs's.)
      const params = target.entries!.filter(Boolean)
      // `massName(x) = "m_{{x}}"`: a display-name template, words in quotes.
      const words = target.settings.length ? undefined : LABEL_WORDS.exec(shape.value)?.groups?.words
      if (words !== undefined) return this.displayNames.defineTemplate(target.name, params, words)
      // `f(x, y) = …`: a function;
      // `f(x):3:deg = …`: settings for what the function gives back.
      return this.functions.define(target.name, params, shape.value, this.multiline, this.lineSteps, target.settings)
    }
    // `@name(L, t)`: how names are drawn.
    const names = this.namesCalled(shape)
    if (names !== undefined) return this.namesShown(names)
    // `f` on its own, a sheet's function: its definition, f(x) = x^2 + x, not worked out (its formula is both its
    // step in names and its value, as {{f}} shows it); its head alone (f(x), or its display name) with neither.
    const named = IS_NAME.test(line.text.trim()) ? this.functions.named(line.text.trim()) : undefined
    if (named) return { tex: line.shown.has(STEP_KIND.sym) || line.shown.has(STEP_KIND.val) ? named.definition : named.head }
    return undefined
  }

  /** `m:3 = …`, `phi:3:deg = …`: settings on the name being assigned, taken off it; and its display name. */
  private readSettings(line: CoreLine): LineResult | undefined {
    const { target } = line.shape!
    const declaration = target?.kind === NODE_KIND.assigned && target.settings.length ? declarationOf(target.name, target.settings) : null
    if (declaration && 'error' in declaration) return { tex: '', error: declaration.error }
    // Settings that are a module's: `m:formula = …`, how the named species on this line are shown.
    this.lineModuleSettings = declaration?.moduleSettings ?? []
    const label = declaration ? this.displayNameOf(declaration) : undefined
    if (label && 'error' in label) return { tex: '', error: label.error }
    line.declaration = declaration ?? undefined
    line.label = label?.name?.tex
    if (declaration) line.replace(withoutSettings(line.parts))
    return undefined
  }

  /**
   * The display name a name's settings give it, if any. It's worked out now, so
   * values in it are the ones it was computed with. (One made with a template,
   * `m_w:massName(H2O)`, is its words with the arguments put in.)
   */
  private displayNameOf(declaration: Declaration): { name?: DisplayName } | { error: string } {
    const filled = declaration.template ? this.displayNames.fillTemplate(declaration.template.name, declaration.template.args) : undefined
    if (filled && 'error' in filled) return { error: filled.error }
    const words = declaration.label ?? filled?.words
    if (words === undefined) return {}
    const { tex, error } = this.displayNames.tex(words)
    return error ? { error } : { name: { tex, words } }
  }

  /** `t:"Time" = [...]`: the series' display name kept (see ModuleHost.nameSeries), and its other settings given back. */
  private nameSeries(base: string, settings: readonly TargetSetting[]): { settings: TargetSetting[] } | { error: string } {
    const declaration = declarationOf(base, settings.filter(isDisplayNameSetting))
    const named = 'error' in declaration ? declaration : this.displayNameOf(declaration)
    if ('error' in named) return named
    this.apply({ kind: EFFECT.seriesName, base, name: named.name })
    return { settings: settings.filter((s) => !isDisplayNameSetting(s)) }
  }

  /**
   * What stands for something else, written out: constants (`@c:4`), a
   * series' statistics (`t.avg`), `to percent`, `delta F`, `(a pm b)`; and the
   * line's numbers as typed, so `2.0 kg` keeps its trailing zero.
   */
  private expand(line: CoreLine): LineResult | undefined {
    const { declaration } = line
    if (misspeltUncertainty(line.parts)) {
      return { tex: '', error: `An uncertainty is written with ${KEYWORD.pm}: 2.00 kg ${KEYWORD.pm} 0.05 kg `
        + `(${PLUS_MINUS_SIGN} is only how it's shown, and ${OPERATOR.add}${OPERATOR.subtract} would subtract it).` }
    }
    // `delta F =` asks for F's uncertainty; a trailing = is just a prompt.
    // (Its constants, and its calls to built-in functions, written out by its parts.)
    const constants = this.constants.expandParts(trimmed(withoutTrailingAssign(line.parts)))
    if (constants.error) return { tex: '', error: constants.error }
    line.replace(constants.parts)
    const cleaned = line.text
    const cleanedShape = lineShape(cleaned)
    const assignedName = cleanedShape.target?.kind === NODE_KIND.assigned ? cleanedShape.target.name : undefined
    const aggregateError = this.aggregates.defineNamedIn(cleaned, assignedName)
    if (aggregateError) return { tex: '', error: aggregateError }
    // `… to percent` isn't a mathjs unit: take it off and show the result as a percentage.
    const percent = withoutToPercent(line.parts)
    line.asPercent = percent !== undefined || declaration?.unit === PERCENT
    if (percent) line.replace(percent)
    // (`delta F`, F's uncertainty, as the hidden name that holds it, by its parts.)
    line.replace(this.uncertainty.expandDeltaRefs(line.parts))
    // (A bracketed value with its uncertainty, `(2.0 pm 0.1) kg`, written out as the value and its uncertainty, each with its unit.)
    line.replace(parenPmWritten(line.parts))
    line.prepared = {
      declaredSf: declaration?.sf,
      displayUnit: declaration?.unit === PERCENT ? undefined : declaration?.unit,
      notation: declaration?.notation,
    }
    return undefined
  }

  /**
   * An expression's text as the maths library's nodes, and the units in it that
   * are also variables' names, followed by more terms (`1/2 m v^2`: m is metres).
   */
  private expression(src: string): { expr: Expr; shadowed: string[] } {
    try {
      return buildExpression(src, this.isVariable)
    } catch (e) {
      if (!(e instanceof NotBuilt)) throw e
    }
    // (What the tree can't build, the library reads from its text, as written: TOKENS.md 7c.)
    const { text, shadowed } = preprocess(src, this.isVariable)
    return { expr: parse(text), shadowed }
  }

  /** A line worked out as an assignment or an expression: written for mathjs, evaluated, and shown. */
  private work(line: CoreLine): LineResult {
    const { declaration } = line
    const { declaredSf, displayUnit } = line.prepared!
    // Separate `value pm uncertainty` on the right-hand side.
    const lineHead = lineShape(line.text)
    const lhs = lineHead.target?.kind === NODE_KIND.assigned ? lineHead.head : ''
    const pmParts = pmSides(lhs ? lineHead.valueParts : lexExpression(line.text))
    const pm = pmParts?.map((side) => side.map(textOf).join(''))
    const percent = !!pm?.[1].endsWith(RELATIVE_MARK)

    let node: Expr
    let uncNode: Expr | undefined
    const warnings: string[] = []
    try {
      const { expr, shadowed } = this.expression(pm ? lhs + pm[0] : line.text)
      if (shadowed.length) {
        warnings.push(`"${shadowed.join('", "')}" after a number is read as a unit, not your variable. `
          + `Write 2 * ${shadowed[0]} to use the variable.`)
      }
      node = expr
      if (pm) uncNode = this.expression(percent ? pm[1].slice(0, -1) : pm[1]).expr
    } catch (e) {
      return { tex: '', error: messageOf(e, this.whereShown()) }
    }

    if (isFunctionAssign(node)) {
      const lhs = `${symbolTex(node.name)}\\left(${node.params.map((p) => symbolTex(p)).join(', ')}\\right)`
      const tex = `${lhs} = ${this.working.tex(node.expr)}`
      const warning = warnings.join(' ') || undefined
      try {
        evaluate(node, this.scope)
      } catch (e) {
        return { tex, error: messageOf(e, this.whereShown()), warning }
      }
      return { tex, warning }
    }

    const result = this.evaluateParsed(node, {
      uncNode, percent, warnings, shown: line.shown, explicit: line.explicit, declaredSf, asPercent: line.asPercent, displayUnit,
      notation: declaration?.notation, look: this.lookSettingOf(declaration?.moduleSettings), label: line.label,
    })
    return declaration?.moduleSettings && !result.error ? this.withDerived(declaration.name, result, line.shown, declaration.moduleSettings) : result
  }

  /**
   * Variables a line's settings (a module's) make from the one it assigns, as
   * `F:xyz = …` makes each component of the vector F (F_x, F_y, F_z): stored at
   * its sig figs and notation, and shown under its line (except in @show.only.name.sym,
   * which shows only the equation).
   */
  private withDerived(name: string, result: LineResult, shown: ShownSteps, settings: readonly string[]): LineResult {
    let derived: DerivedVariable[]
    try {
      derived = this.derivedVariables(name, this.scope.get(name), settings)
    } catch (e) {
      return { ...result, error: messageOf(e, this.whereShown()) }
    }
    if (!derived.length) return result
    const sf = this.vars.get(name)?.sf ?? EXACT
    const declared = this.vars.get(name)?.declared === true
    // Kept as its notation; shown as its line is (with a block's .sci or .dec too).
    const notation = this.vars.get(name)?.notation
    // Each at its sig figs, or one of a typed tuple's values, as typed.
    const typed = declared ? undefined : this.display.typedSfs.get(this.scope.get(name) as object)
    const sfs = derived.map((d) => (d.component === undefined ? undefined : typed?.[d.component]) ?? sf)
    derived.forEach((c, i) => this.store(c.name, { value: c.value, sf: sfs[i], declared, notation }))
    if (!shown.has(STEP_KIND.val)) return result
    const rows = derived.map((c, i) =>
      `${symbolTex(c.name)} &= ${this.display.inNotation(result.notation, () => this.display.valueTex(c.value, sfs[i], undefined, undefined, declared))}`)
    // (Under its name as the line shows it: F⃗, or its display name.)
    const v = this.vars.get(name)
    return { ...result, tex: withRows(result.tex, v?.label ?? v?.symbol ?? symbolTex(name), rows) }
  }

  /**
   * Evaluate a parsed line (an assignment or expression): display, substitution,
   * sig figs, uncertainty, and storing the result.
   */
  private evaluateParsed(node: Expr, ctx: ParsedLine): LineResult {
    // (What calls to functions' blocks show, however the line turns out.)
    const calls: unknown[] = []
    const result = this.workParsed(node, ctx, calls)
    return calls.length ? { ...result, calls: [...calls, ...(result.calls ?? [])] } : result
  }

  /** A parsed line, worked out (evaluateParsed), with what calls to functions' blocks in it show put in `calls`. */
  private workParsed(node: Expr, ctx: ParsedLine, calls: unknown[]): LineResult {
    const { uncNode, percent, warnings, explicit, shown: showing } = ctx
    const assigned = isAssign(node) ? node.object.name : undefined
    const expr = isAssign(node) ? node.value : node
    // .multiline on a block around the line, or a call to a function defined in one.
    const multiline = this.multiline || this.functions.callsIn(expr).some((c) => this.functions.named(c.fn.name)?.multiline === true)
    // For `x to kN`, show `x`; the conversion shows up in the result.
    const shown = isOperator(expr) && isConversion(expr) ? expr.args[0] : expr

    // A given left-hand side, such as unpacking's (a, b, c), wins over the name assigned.
    // It's for this line only, not the working of functions it calls, so take it now.
    const override = this.lhsOverride
    this.lhsOverride = undefined
    const unpackDeclaredSf = this.unpackDeclaredSf
    this.unpackDeclaredSf = undefined
    // (Its look, once its value's known, may typeset the name another way: see lookNameTex.)
    // (Not by any display name it had before, but one made from another name's, a member's from its series', it keeps.)
    let lhsTex = override ?? (assigned ? (ctx.label ?? symbolTex(assigned, (n) => this.shownName(n))) : ctx.lhs)
    let exprTex = uncNode ? this.uncertainty.pmTex(shown, uncNode, percent) : this.working.tex(shown)
    const bare = unwrap(shown)
    /** Intermediate steps between the expression and the result. */
    const steps: Step[] = []
    // Where only the value's shown (a table's cells, a series' values), the steps are worked out
    // only if an error shows the line in full: a sheet's many such lines would otherwise make them all.
    const worksOut = showsWorking(showing)
    const later: (() => Step[])[] = []
    // (Its values in the working in a block's `.sci` or `.dec` too, as its result is: 0.0004 s, not 4 × 10⁻⁴ s, in .dec.)
    const blockNotation = this.lineNotation.block
    const inBlock = (make: () => Step[]) => (blockNotation ? () => this.display.inNotation(blockNotation, make) : make)
    const step = (make: () => Step[]) => (worksOut ? steps.push(...inBlock(make)()) : later.push(inBlock(make)))
    const parts = (result?: string): EquationParts =>
      ({ lhs: lhsTex, expr: exprTex, steps, result, bareSymbol: isSymbol(bare), given: ctx.given })
    /** The line in full, as an error shows it: with its steps, the ones left for later too. */
    const fullParts = (): EquationParts => ({ ...parts(), steps: [...steps, ...later.flatMap((make) => make())] })

    // Calls to the sheet's functions: show the working inside each one first.
    // When the whole right-hand side is one call, the line itself then reads
    // `r = f(y, z) = <its expression> = … = result`.
    // Lines shown before this one (e.g. the equation being solved), except in @sci.
    const trace: TraceLine[] = !worksOut ? [] : [...(ctx.prelude ?? [])]
    let wholeLineTraced = false
    /** For a line that's just a function call: the sig figs of what it returns. */
    let returnSf: number | undefined
    // (Worked out in @show.only.name.val too: each call's result has the sig figs of its return
    // line, which sigFigsOf needs when the call is part of a bigger expression.)
    /** Each call given a series, by its text, and the hidden name of what it came to (its body's, worked out in traceCall). */
    const seriesCalls = new Map<string, string>()
    /** Whether the line is only a call to a function's block, which its block shows (CalcResult.shownByCall). */
    let shownByCall = false
    for (const call of this.functions.callsIn(shown)) {
      const t = this.traceCall(call)
      if (!t) continue
      calls.push(...(t.calls ?? []))
      if (t.error) return { tex: layoutEquation(SHOWN_STEPS.every, fullParts(), multiline), error: t.error, trace, info: ctx.info }
      // A function's block that gives nothing back: called on a line of its own, the line is what it shows.
      if (t.procedure) {
        if (call === bare && !assigned) return { tex: '' }
        return { tex: layoutEquation(SHOWN_STEPS.every, fullParts(), multiline), error: givesNothing(call.fn.name), trace, info: ctx.info }
      }
      // (Not given a name, converted or shown as a percentage: then the line says more than its block.)
      if (call === bare && shown === expr && !assigned && !ctx.asPercent && t.calls?.length && t.result) shownByCall = true
      if (t.result) {
        const name = calledName(seriesCalls.size + 1)
        this.store(name, { value: t.result.value, sf: t.result.sf, contributions: t.result.contributions })
        seriesCalls.set(exprText(call), name)
      }
      // (Cleared when there's none: a call written the same way on another line is the same parsed call.)
      if (t.retSf !== undefined) this.callSigFigs.set(call, t.retSf)
      else this.callSigFigs.delete(call)
      if (worksOut) {
        trace.push(...t.lines)
        // A line that's a call to a one-line function: the call, then its body with the arguments in, worked out (y = sq(3.0) = 3.0² = 9.0).
        if (call === bare && t.ret) {
          // A function with a display name is shown by its formula in the call's place, as if typed there:
          // T(t, n):"$T$" = t/n, then P = T(t_total, N) is P = t_total/N = ….
          if (this.vars.get(call.fn.name)?.label !== undefined) exprTex = t.ret.expr
          // (Its function's formula, a step in names, and its working: as many of them as its own steps show.)
          if (t.ret.expr !== exprTex && t.shown!.has(STEP_KIND.sym)) steps.push(stepOf(STEP_KIND.sym, t.ret.expr))
          steps.push(...t.ret.steps.filter((s) => t.shown!.has(s.kind)))
          wholeLineTraced = true
          returnSf = t.retSf
        }
      }
    }

    // `delta F`: show how F's uncertainty is worked out.
    const uncRef = isSymbol(bare) ? nameAs(bare.name, NAME_KIND.uncertainty) : null
    const deltaOf = uncRef?.of
    if (uncRef) {
      // The uncertainty of a series mean is its standard error.
      const meanOf = this.vars.get(uncRef.of)?.agg
      step(() => (meanOf?.kind === AGGREGATE_KIND.mean
        ? this.aggregates.standardErrorWorking(meanOf)
        : this.uncertainty.deltaWorking(uncRef.of, uncRef.letter)))
    }
    // `a.sum`, `a.avg`, …: show how the series is combined.
    const agg = isSymbol(bare) ? this.vars.get(bare.name)?.agg : undefined
    if (agg) step(() => this.aggregates.working(agg))
    // A line that's just a variable's name: what it was defined as, in names (T = x + y), its step in names.
    const definition = isSymbol(bare) && !assigned && !uncRef && !agg ? this.vars.get(bare.name)?.def : undefined
    // (A call in it to a function with a display name, as its formula, as a line that's the call shows it: g = 4π²/m.)
    const labelled = (f: string) => this.vars.get(f)?.label !== undefined
    if (definition) {
      const written = unwrap(this.functions.inlined(definition, labelled))
      step(() => [stepOf(STEP_KIND.sym, this.working.tex(written))])
      // Then its values put in, T = t_1/n = 16.977 s/15: if they're still the ones it was worked out from (they give
      // its value again; one changed since, x = 5 after T = x + y, would show a working that doesn't come to it).
      const name = (bare as SymbolExpr).name
      step(() => {
        if (!findAll(written, (n, path) => this.isValueSymbol(n, path)).length || !this.stillGives(definition, name)) return []
        const substituted = transform(written, (n, path) => (this.isValueSymbol(n, path) ? this.working.variableNode(n.name) : n))
        return [stepOf(STEP_KIND.sub, this.working.tex(substituted))]
      })
    }

    // A module's calls written as the names they come to (`\max(t)` as t_3), as a step of its own, which the values go into.
    const named = wholeLineTraced ? shown : moduleNamedWorking(this.modules, shown, this.host) ?? shown
    if (named !== shown) step(() => [stepOf(STEP_KIND.sim, this.working.tex(named))])
    // Substitution and sig figs use the values from before this line runs.
    /** A call given a series, as the hidden name of what it came to (undefined if it isn't one). */
    const calledFor = (n: Expr) => (seriesCalls.size && isCall(n) ? seriesCalls.get(exprText(n)) : undefined)
    const usesVariables = findAll(named, (n, path) => this.isValueSymbol(n, path) || !!calledFor(n)).length > 0
    // (Not a line that's just a call given a series: its values put in would be only its result again, k = 36 cm = (36 ± 3) cm.)
    if (usesVariables && !isSymbol(unwrap(named)) && !calledFor(unwrap(named)) && !wholeLineTraced) {
      step(() => {
        const substituted = transform(named, (n, path) => {
          const called = calledFor(n)
          if (called) return this.working.variableNode(called)
          return this.isValueSymbol(n, path)
            ? this.working.variableNode(n.name)
            : n
        })
        // Typed numbers keep their trailing zeros here too (0.250 m, not 0.25 m).
        return [stepOf(STEP_KIND.sub, this.working.tex(substituted))]
      })
    }
    this.sigFigs.lost = false
    // A function call's precision comes from its expression (the measured numbers in it),
    // or its declared settings.
    const sf = returnSf ?? this.sigFigs.of(expr, false)
    if (this.display.autoSigFigs && this.sigFigs.lost) {
      warnings.push('This sum or difference is smaller than the precision of the values in it, '
        + 'so it has no significant figures; one is shown.')
    }
    // With a stated uncertainty or declared sig figs, those set the precision, not trailing zeros.
    if (this.display.autoSigFigs && !uncNode && ctx.declaredSf === undefined) {
      // Unpacking `@tuple(a, b:2) = @tuple(300 m, 90 deg)`: a value whose name declares
      // its sig figs is settled, like a single `b:2 = 90 deg`.
      const rhs = unwrap(expr)
      const checked = !unpackDeclaredSf
        ? [expr]
        : isCall(rhs) && rhs.fn.name === TUPLE_FUNCTION
          ? rhs.args.filter((_, i) => !unpackDeclaredSf[i])
          : unpackDeclaredSf.every(Boolean) ? [] : [expr]
      const ambiguous = checked.flatMap((n) => this.sigFigs.ambiguousLiterals(n))
      if (ambiguous.length) {
        warnings.push(`Trailing zeros in ${ambiguous.join(', ')} aren't significant. `
          + `Add a decimal point (${ambiguous[0]}.) or use scientific notation if they are.`)
      }
    }
    const radians = this.likelyDegrees(expr)
    if (radians) warnings.push(radians)
    const change = readingAsChange(expr, (n) => evaluate(n, this.scope))
    if (change) warnings.push(change)
    let warning = warnings.join(' ') || undefined

    let value: unknown
    let contributions: Contributions
    try {
      // Evaluate the right-hand side and assign ourselves, so the stored value is normalised.
      // A call to a function that declares its result's unit (`conc(n, V):mol/L`) keeps that unit, as a conversion does.
      const called = isCall(bare) ? this.scope.get(bare.fn.name) : undefined
      const declaresUnit = !!this.functions.of(called)?.returnUnit
      // A name on its own (`c`, `y = c`) is shown as the variable is: in its unit.
      const justAName = isSymbol(bare)
      // (Calls to functions using their parameters' uncertainties, `delta A`, are given them: withArgumentUncertainties.)
      // (A call given a series is what its body came to: calledFor.)
      const swapped = seriesCalls.size ? transform(expr, (n) => { const c = calledFor(n); return c ? symbol(c) : n }) : expr
      const worked = this.functions.withArgumentUncertainties(swapped)
      value = normalise(evaluate(worked, this.scope), isConversion(expr) || isLiteral(expr) || declaresUnit || justAName)
      // A value follows the modules' rules (a value with species, theirs), whatever it was worked out from.
      const problem = firstAnswer(this.modules, (m) => m.valueProblem(value))
      if (problem) throw new ExplainedError(problem)
      // (A sheet's own line: a row of a table's column, worked out inside its line, may be ∞ without spoiling the rest.)
      const unreal = this.evaluating <= 1 && this.linesInLine <= 1 ? notRealProblem(value) : undefined
      if (unreal) throw new ExplainedError(unreal)
      // A value typed with a unit keeps that unit wherever it's shown (L = 1.00e-10 m
      // stays in m, not 100 pm), as a conversion's result does.
      if (isLiteral(expr) && isQuantity(value)) fixPrefix(value)
      // So does each value of a typed tuple (a vector): <3000., 4000.> N stays in N, not kN.
      if (this.isTypedTuple(expr) && isTuple(value)) {
        value = mapValues(value, (v) => (isQuantity(v) ? withFixedPrefix(v) : v))
      }
      contributions = this.uncertainty.propagate(worked)
      if (uncNode) contributions.set(this.newSource(), this.declaredUncertainty(uncNode, value, percent))
    } catch (e) {
      const message = mathsError(e).kind === MATHS_ERROR.tooDeep
        ? 'A function here calls itself without end, so it never finishes.'
        : readableUnitError(e, this.whereShown())
      return { tex: layoutEquation(SHOWN_STEPS.every, fullParts(), multiline), error: message, warning, trace, info: ctx.info }
    }
    if (ctx.asPercent && isQuantity(value)) {
      const u = value
      if (!sameDimension(u, quantity('m/m'))) {
        return {
          tex: layoutEquation(SHOWN_STEPS.every, fullParts(), multiline), warning, trace, info: ctx.info,
          error: `This has units of ${quantityUnitWords(u, this.whereShown())}, so it can't be a percent: only a unitless `
            + 'fraction can. (A density like 4πr²ψ² needs multiplying by a Δr first.)',
        }
      }
      value = magnitude(u, '')
    }
    // `phi:deg = …`: the result in that unit (a unitless angle counts as radians). A `to` on the line,
    // `x:km = 2000. m to mm`, shows this line in its own unit (mm); the name keeps the one it declares (km).
    /** The value the name keeps: the line's own, unless its unit is declared. */
    let keptValue = value
    if (ctx.displayUnit && value !== undefined) {
      try {
        const angle = !isQuantity(value) && !isValueMatrix(value) && isAngleUnit(ctx.displayUnit)
        keptValue = toDisplayUnit(value, ctx.displayUnit, this.whereShown())
        if (!isConversion(expr)) value = keptValue
        if (angle) {
          contributions = new Map([...contributions].map(([k, c]) => [k, quantity(c as number, UNIT.radian)]))
        }
      } catch (e) {
        return { tex: layoutEquation(SHOWN_STEPS.every, fullParts(), multiline), warning, trace, info: ctx.info, error: messageOf(e, this.whereShown()) }
      }
    }
    const unc = this.uncertainty.total(contributions, value)
    // A declared `2.0 kg pm 0.1 kg` keeps the uncertainty's sig figs as typed.
    const declaredUncSf = uncNode && !percent && isLiteral(expr) ? this.literalSigFigs(uncNode) : undefined
    let shownSf = unc !== undefined ? (this.display.uncertainParts(value, unc, declaredUncSf)?.sf ?? sf) : sf

    // Declared sig figs (`m:3 = …`) replace the counted ones, and beat the global
    // setting, unless the value has an uncertainty, which sets its precision instead.
    /** A notation asked for on this line or its block (not just inherited from a variable). */
    const explicitNotation = ctx.notation ?? this.lineNotation.block
    let declaredSf: number | undefined
    if (ctx.declaredSf !== undefined && assigned) {
      if (unc !== undefined) {
        const ignored = `:${ctx.declaredSf} is ignored because ${assigned} has an uncertainty, which sets its precision.`
        warning = warning ? `${warning} ${ignored}` : ignored
      } else {
        declaredSf = ctx.declaredSf === EXACT_SETTING ? EXACT : ctx.declaredSf
        shownSf = declaredSf
        // A typed value shows at the declared precision: m:4 = 2 kg → 2.000 kg.
        if (isLiteral(expr) && Number.isFinite(declaredSf) && !explicitNotation) {
          exprTex = this.display.valueTex(value, declaredSf, undefined, undefined, true)
        }
      }
    }

    // `x:sci = …`, `x:dec = …`: the notation the result is shown in, and the
    // variable keeps. Otherwise a variable shown on its own (`x`, `x to km`,
    // `delta x`) keeps its own, and a call keeps its function's (`f(x):sci = …`).
    const callee = isCall(bare) ? this.scope.get(bare.fn.name) : undefined
    const kept = ctx.notation
      ?? (deltaOf ? this.vars.get(deltaOf)?.notation : undefined)
      ?? (isSymbol(bare) ? this.vars.get(bare.name)?.notation : undefined)
      ?? this.functions.of(callee)?.returnNotation
    // A block's `.sci` / `.dec` only change how its lines are shown, and a
    // variable's own notation beats it (see LineNotation).
    const notation = kept ?? this.lineNotation.block
    // A look the line's settings give it (`F:ijk = …`: with unit vectors). Otherwise a
    // tuple keeps the look of what it's made from (see lookOf); a plain tuple has none.
    const look = isTuple(value) ? ctx.look?.look ?? this.lookOf(expr) : undefined
    if (ctx.look && !isTuple(value) && value !== undefined) {
      warning = warning ? `${warning} ${ctx.look.notATuple}` : ctx.look.notATuple
    }
    const assignedTex = assigned ? (ctx.label ?? this.lookNameTex(assigned, look)) : undefined
    if (assignedTex !== undefined && override === undefined) lhsTex = assignedTex
    // A typed tuple keeps each value's sig figs as typed: <0.50, -9.81>
    // shows as typed, not rounded to the fewest.
    const typedTuple = this.isTypedTuple(expr)
    if (typedTuple && isTuple(value) && unc === undefined) {
      this.display.typedSfs.set(value, this.componentSigFigs(expr))
    }
    // A typed tuple is shown in the look it's given straight away: F:ijk = <3.0, 4.0> N → F = (3.0 î + 4.0 ĵ) N.
    if (ctx.look && look && typedTuple) {
      exprTex = this.display.inNotation(notation, () => this.display.inLook(look,
        () => this.display.valueTex(value, declaredSf ?? shownSf, undefined, undefined, declaredSf !== undefined)))
    }
    // A typed value is shown in the declared notation: x:sci = 12000. m → 1.2000 × 10⁴ m.
    if (explicitNotation && isLiteral(expr) && value !== undefined) {
      exprTex = this.display.inNotation(notation, () => (declaredSf !== undefined
        ? this.display.valueTex(value, declaredSf, undefined, undefined, true)
        : this.display.valueTex(value, shownSf, unc, declaredUncSf)))
    }
    // A typed value is shown in the unit its name declares, which takes precedence over the unit it's typed in:
    // x:km = 2000 m → x = 2 km. (With declared sig figs or a notation, it already is.)
    else if (ctx.displayUnit && isLiteral(expr) && value !== undefined && declaredSf === undefined) {
      exprTex = this.display.valueTex(value, shownSf, unc, declaredUncSf)
    }

    if (assigned) {
      // Defined in a block that shows no values (`@show.only.name.sym`): later substitutions keep the
      // symbol instead of the value. Otherwise, constant-only values stay symbolic.
      const keepSymbol = !ctx.shown.has(STEP_KIND.val) && explicit
      this.store(assigned, {
        value: keptValue, sf: shownSf, contributions, uncSf: declaredUncSf, declared: declaredSf !== undefined, notation: kept, look, label: ctx.label, percent: ctx.asPercent || undefined,
        shown: keepSymbol ? assignedTex : this.working.constantForm(expr),
        // (A typed value, converted or not, is kept as its value: `x` alone shows x = 2.000 km, not how it was typed.)
        def: isLiteral(expr) || (isConversion(expr) && isLiteral(expr.args[0])) ? undefined : expr,
      })
    }

    const { result, approx } = this.display.inNotation(notation, () => this.display.inLook(look, () => {
    let result: string | undefined
    if (ctx.asPercent && value !== undefined) {
      result = this.display.percentTex(value, declaredSf ?? sf, unc, declaredSf !== undefined)
    } else if (!isLiteral(expr) && value !== undefined) {
      result = deltaOf
        ? this.display.uncertaintyTex(value, this.scope.get(deltaOf), this.vars.get(deltaOf)?.uncSf)
        // A bare variable keeps its declared uncertainty precision: `m` → (2.0 ± 0.1) kg.
        : declaredSf !== undefined
          ? this.display.valueTex(value, declaredSf, undefined, undefined, true)
          : this.display.valueTex(value, sf, unc, isSymbol(bare) ? this.vars.get(bare.name)?.uncSf : undefined,
            isSymbol(bare) && this.vars.get(bare.name)?.declared === true)
    }
    // ≈ before a rounded result: always with the setting on, otherwise only when
    // every input is exact (1/3 ≈ 0.333). A value with ± already states its precision.
    let approx = false
    if (result !== undefined && unc === undefined && !deltaOf && (this.options.approxRounded || !Number.isFinite(sf))) {
      const shownValue = ctx.asPercent ? multiply(value as Value, PERCENT_SCALE) : value
      approx = this.display.isRounded(shownValue, declaredSf ?? sf, declaredSf !== undefined)
    }
    return { result, approx }
    }))
    const finalParts = { ...parts(result), approx }
    return {
      tex: layoutEquation(showing, finalParts, multiline), parts: finalParts, warning, trace,
      info: ctx.info, sf: shownSf, notation, shownByCall: shownByCall || undefined,
    }
  }

  /** Sig figs of each value of a typed tuple (`<0.50, -9.81> m/s^2` → 2, 3). */
  private componentSigFigs(node: Expr): number[] {
    let n = unwrap(node)
    if (isOp(n, OP.multiply)) n = unwrap(n.args[0])
    return (n as CallExpr).args.map((a) => {
      const c = unwrap(a)
      return this.literalSigFigs(isOp(c, OP.unaryMinus) ? c.args[0] : c) ?? EXACT
    })
  }

  /** Sig figs of a number typed directly, with or without a unit (`0.1 kg` → 1). */
  private literalSigFigs(node: Expr): number | undefined {
    let n = unwrap(node)
    if (isNumberWithUnit(n)) n = unwrap(n.args[0])
    if (isLitCall(n)) return countSigFigs(unitCallText(n))
    if (!isConstant(n) || typeof n.value !== 'number') return undefined
    return countSigFigs(typedNumber(n) ?? String(n.value))
  }

  /** The uncertainty written after `pm`, as a quantity matching `value`. */
  private declaredUncertainty(uncNode: Expr, value: unknown, percent: boolean): unknown {
    let u = evaluate(uncNode, this.scope) as unknown
    if (percent) {
      if (typeof u !== 'number') throw new Error('A percentage uncertainty must be a plain number, like pm 5%.')
      return multiply(abs(value as Value), u / PERCENT_SCALE)
    }
    // `2.0 kg pm 0.1`: the uncertainty takes the value's unit.
    if (isQuantity(value) && typeof u === 'number') u = multiply(u, quantity(unitText(value)))
    if (isQuantity(value) !== isQuantity(u) || (isQuantity(u) && !sameDimension(u, value as Quantity))) {
      throw new Error('The uncertainty must have the same units as the value.')
    }
    return abs(u as Value)
  }

  /** Enter a nested block. */
  pushScope(): void {
    this.views.push()
    this.enter(new Scope(this.vars))
    this.seriesNamesOutside.push(new Map(this.seriesNames))
  }

  /** Leave the current block, returning the variables it defined. */
  popScope(): VariableSummary[] {
    const locals = this.describe(this.vars)
    this.views.pop()
    // (A series' display name given in the block ends with it, as its variables do.)
    const outside = this.seriesNamesOutside.pop()
    if (outside) {
      this.seriesNames.clear()
      for (const [base, name] of outside) this.seriesNames.set(base, name)
    }
    this.enter(this.vars.parent ?? this.rootVars)
    return locals
  }

  /** Top-level variables (call after every block has been closed). */
  variables(): VariableSummary[] {
    return this.describe(this.rootVars)
  }

  /**
   * A variable as it stands, summed up: its name, sig figs, and its TeX (`m =
   * 2.00 kg`), worked out when it's first asked for (a hover, say): a sheet with
   * thousands of imported values would otherwise typeset them all on every edit.
   * (A variable assigned again is a new one, so this one keeps its value.)
   */
  private summary(name: string, v: Variable): VariableSummary {
    let tex: string | undefined
    const typeset = () => {
      const unc = this.uncertainty.total(v.contributions, v.value)
      const value = v.percent ? this.display.percentTex(v.value, v.sf, unc, v.declared === true) : this.display.valueTex(v.value, v.sf, unc, v.uncSf, v.declared === true)
      return `${this.working.nameTex(name)} = ${value}`
    }
    // (Not enumerable, so code that walks a list's properties doesn't typeset them all.)
    return Object.defineProperty({ name, sf: v.sf }, 'tex', { get: () => (tex ??= typeset()), enumerable: false }) as VariableSummary
  }

  /**
   * What a line assigned, each as it stands after the line: its value at that
   * line, for the editor's hover (a variable assigned again later has its later
   * value there). [] for a line that assigns no variable (a function's, a value's).
   */
  private assignedBy(input: string): VariableSummary[] {
    const { target } = lineShape(input)
    if (!target || target.kind === NODE_KIND.functionHead) return []
    const names = target.kind === NODE_KIND.unpack
      ? (target.unpacked ?? []).flatMap((u) => u.target?.name ?? [])
      : [target.name]
    return names.flatMap((name) => {
      const v = this.vars.get(name)
      return v && typeof v.value !== 'function' ? [this.summary(name, v)] : []
    })
  }

  /**
   * Variables defined directly in `vars`, not inherited ones, and the members
   * of the selections and named plots made there (a.x_1: each the variable it
   * looks up, under its own name).
   */
  private describe(vars: Variables): VariableSummary[] {
    // Map.prototype.entries only sees this scope's own entries. Uncertainty
    // references and series aggregates are derived on demand, so not listed.
    const listed = (name: string, v: Variable) => this.summary(name, v)
    const own = [...vars.entries()]
      .filter(([name, v]) => typeof v.value !== 'function' && !isHiddenName(name) && !v.agg)
      .map(([name, v]) => listed(name, v))
    const looked = [...this.views.membersHere()].flatMap(([member, name]) => {
      const v = vars.get(name)
      return v ? [listed(member, v)] : []
    })
    return [...own, ...looked]
  }
}


/**
 * The variable an argument to a function's block is, if it's one's name and the
 * parameter takes it as it is (no cast): the parameter is then that variable.
 */
/** A whole turn, in radians: an angle bigger than it, given to sin, cos or tan as a plain number, is likely degrees. */
const FULL_TURN_RAD = 2 * Math.PI

/**
 * What's wrong with a line's value if it isn't a real, finite one: an imaginary
 * part (`sqrt(-4)` is 2i, `ln(-1)`), or infinite or undefined (`1/0`). The
 * library works either out without complaint; a lab's values are neither, so
 * it's an error rather than a result shown as if it were one.
 */
function notRealProblem(value: unknown): string | undefined {
  if (isComplexValue(value)) {
    return 'This has no real value: a square root or logarithm of a negative number, or the like, gives an imaginary one.'
  }
  const magnitude = typeof value === 'number' ? value : isQuantity(value) ? baseMagnitude(value) : undefined
  if (typeof magnitude === 'number' && !Number.isFinite(magnitude)) {
    return 'This is infinite or undefined: a division by zero, or the like.'
  }
  return undefined
}

/**
 * Whether a line writes an uncertainty some other way than `pm`: as it's shown,
 * `±`, or as `+-`, which mathjs reads as adding its negative (`2.00 kg +- 0.05 kg`
 * would quietly be 1.95 kg). A `+` and a `-` with a space between, `3 + -2`, are
 * maths as written.
 */
function misspeltUncertainty(parts: readonly Part[]): boolean {
  const tokens = tokensIn(parts)
  return tokens.some((t, i) => (t.t === TOKEN_KIND.unknown && t.text === PLUS_MINUS_SIGN)
    || (t.t === TOKEN_KIND.delimiter && t.text === OPERATOR.add
      && tokens[i + 1]?.t === TOKEN_KIND.delimiter && tokens[i + 1].text === OPERATOR.subtract))
}

/**
 * A line's parts without a `=` it ends with, as the tree reads it (its last
 * token, at the top of the statement or the expression after its name's `=`):
 * `delta F =` asks for F's uncertainty, the `=` just a prompt. (Not a `==`'s:
 * that's an operator of its own.)
 */
function withoutTrailingAssign(parts: readonly Part[]): readonly Part[] {
  const at = parts.findLastIndex((p) => !isLayout(p))
  const last = parts[at]
  if (last && isToken(last) && last.t === TOKEN_KIND.delimiter && last.text === ASSIGN) return parts.slice(0, at)
  // (Read as an equation with nothing after its `=`: `delta F =`.)
  if (last && !isToken(last) && last.kind === NODE_KIND.binary) {
    const inner = last.parts.findLastIndex((p) => !isLayout(p))
    const missing = last.parts[inner]
    const before = last.parts.slice(0, inner).findLastIndex((p) => !isLayout(p))
    const sign = last.parts[before]
    if (!isToken(missing) && missing.kind === NODE_KIND.missing && isToken(sign) && sign.text === ASSIGN) {
      return [...parts.slice(0, at), ...last.parts.slice(0, before)]
    }
  }
  return parts
}

/**
 * A line's parts as the name it assigns, without its settings, then its `=`
 * and its value, a space either side: `m:3=5 kg` → `m = 5 kg`.
 */
function withoutSettings(parts: readonly Part[]): readonly Part[] {
  const at = parts.findIndex((p) => !isToken(p) && p.kind === NODE_KIND.assigned)
  const assign = parts.findIndex((p, i) => i > at && isTokenOf(p, TOKEN_KIND.delimiter, ASSIGN))
  const target = parts[at] as SyntaxNode
  const value = parts.slice(assign + 1)
  let start = 0
  let end = value.length
  while (start < end && isTokenOf(value[start], TOKEN_KIND.space)) start++
  while (end > start && isTokenOf(value[end - 1], TOKEN_KIND.space)) end--
  return [node(target.kind, target.parts.slice(0, 1)), SPACE_TOKEN, parts[assign], SPACE_TOKEN, ...value.slice(start, end)]
}

/** A space between parts a step writes. */
const SPACE_TOKEN = token(TOKEN_KIND.space, ' ')

/** A line on its way through its pipeline, its parts read from its text when first asked for, and again only once a step has changed it. */
function lineInProgress(input: string, shown: ShownSteps, explicit: boolean): CoreLine {
  let readFrom: string | undefined
  let read: readonly Part[] = []
  return {
    text: input, shown, explicit,
    get parts() {
      if (readFrom !== this.text) {
        readFrom = this.text
        read = readStatement(lexLine(this.text))
      }
      return read
    },
    rewrite(change: PartChange) {
      const parts = rewriteParts(this.parts, change)
      if (parts !== read) this.replace(parts)
    },
    replace(parts: readonly Part[]) {
      // (Read as the reader reads them: a step's parts, `a + b` written flat, have their structure as the text's would.)
      read = readStatement(unreadExpression(parts))
      this.text = readFrom = parts.map(textOf).join('')
    },
  }
}

/** `@name(…)`, how names are drawn, as it's called (Calculator.namesShown). */
const NAMES_CALL = `${SIGIL}${CALL.name}`

/**
 * A line's parts without its `… to percent`, if what it works out is a
 * conversion to percent, as the tree reads it: the whole of its expression,
 * a space before its `to` (`ratio = 0.125 to percent` → `ratio = 0.125`;
 * `a + b to percent`, the sum's). Undefined if it isn't one.
 */
function withoutToPercent(parts: readonly Part[]): readonly Part[] | undefined {
  const at = parts.findLastIndex((p) => !isLayout(p))
  const value = parts[at]
  if (!value || isToken(value) || value.kind !== NODE_KIND.binary) return undefined
  const to = value.parts.findIndex((p) => isToken(p) && p.t === TOKEN_KIND.keyword && p.text === KEYWORD.to)
  const target = value.parts.slice(to + 1).filter((p) => !isLayout(p))
  if (to < 0 || target.length !== 1 || !isToken(target[0]) || target[0].text !== PERCENT) return undefined
  let end = to
  while (end > 0 && isLayout(value.parts[end - 1])) end--
  // (Something before it: `85 % to percent` too, whose space before `to` is its `%`'s, read as part of it.)
  if (end === 0) return undefined
  return [...parts.slice(0, at), ...value.parts.slice(0, end)]
}

function passedVariable(arg: Expr, cast: string | undefined, vars: Variables): Variable | undefined {
  return isSymbol(arg) && cast === undefined ? vars.get(arg.name) : undefined
}

/** The first `@` member in a line that's a module's own (Member.internal), as what to write instead; undefined if none is. */
function internalTyped(input: string): string | undefined {
  const visit = (parts: readonly Part[]): string | undefined => {
    for (const p of parts) {
      if (isToken(p)) continue
      if (!isBuiltinPart(p)) {
        const found = visit(p.parts)
        if (found) return found
        continue
      }
      // (`@chem.mm.Na:3`: the member, by its path.)
      const member = BUILTINS.resolve(builtinPath(p))
      if (member?.internal) return `${member.typed} isn't written in a sheet: ${member.internal}`
    }
    return undefined
  }
  return visit(lexExpression(input))
}
