/**
 * Engine modules: what extends the engine (chemistry, for one) without the core
 * knowing about it. A module is a subclass of EngineModule that overrides the
 * hooks it needs; each hook's default leaves the engine as it is. The core
 * calls the hooks; it never imports a module.
 *
 * Two kinds of hook:
 *  - A Calculator's own (the "Per calculator" ones): called by the Calculator
 *    it was given to, with its own state (a sheet's species names).
 *  - Shared ones (the "Shared" ones): every Calculator uses one mathjs instance
 *    and one `@` tree, so units, the text that's read into them and `@` members
 *    work the same everywhere (the editor's suggestions too). These are
 *    installed once per class, by installModule (engine/index.ts installs
 *    MathScribe's when it's loaded), and must not depend on the instance's own state.
 */
import { defineFunctions, defineUnit, isCall, transform, type CallExpr, type Expr } from '../../maths/library/index.ts'
import type { InScope, Values } from './scope.ts'
import { BUILTINS, Member } from '../../builtins.ts'
import { CORE_OWNER } from '../../tree/registry.ts'
import { declareTreeParts } from '../../tree/kinds.ts'
import { KindExtension, type KindAnswers, type KindPart, type NodeKind, type TokenKind, type Typeset } from './kinds.ts'
import type { Part, SyntaxNode, Token } from '../../tree/nodes.ts'
import type { PartChange } from '../../tree/rewrite.ts'
import type { TargetSetting } from '../../tree/shapes.ts'
import { fillTokens } from '../../tree/text.ts'
import type { Contributions, SourceId } from '../../sheet/values.ts'
import type { PlacedTopic } from '../../language/tree.ts'
import type { Notation, Precision } from '../../syntax.ts'
import type { formatWithUncertainty } from '../../maths/sigfigs.ts'
import type { LineResult, ParsedLine, ShownSteps } from './results.ts'
import type { Construct } from '../../output/constructs/construct.ts'
import type { CaptionKind, CustomBlock } from '../../sheet/blocks.ts'

/** A value as shown: its number (in its display unit), formatted, and its unit. */
export interface ValueParts {
  x: number
  num: string
  unit?: string
}

/** A value and its uncertainty as shown, rounded by the uncertainty convention, with its unit. */
export type UncertainParts = ReturnType<typeof formatWithUncertainty> & { unit?: string }

/**
 * A display name, `t:"Time"`, worked out: as LaTeX (its words upright, values
 * in it as they were then), and its words as written (a template's filled in),
 * for what draws text rather than LaTeX (a plot's picture).
 */
export interface DisplayName {
  tex: string
  words: string
}

/**
 * What the core offers its modules: the Calculator's variables, and how it
 * works out, rounds and writes values. A module builds on these rather than
 * doing any of it its own way, so what it adds behaves as the rest of the sheet does.
 */
export interface ModuleHost extends InScope {
  // Variables (and InScope's: a name's value and variable, whether it's here, and storing one)
  /** Every variable's name, here. */
  names(): Iterable<string>
  /** Remove a variable, and everything kept about it. */
  forget(name: string): void
  /** A series' values by number: t[1], t[2], … as 1 → "t__1", 2 → "t__2". */
  seriesRows(base: string): ReadonlyMap<number, string>
  /** Make `base` a series that looks up these variables (a selection; see Views), or forget those under a namespace. */
  setView(base: string, names: (string | undefined)[]): void
  /** The variable a lookup's member is, through every lookup (a slice's, a condition's): t[2:3]'s second, t__3; undefined if it isn't one. */
  lookedUp(member: string): string | undefined
  clearViews(namespace: string): void
  /**
   * Give series `base` the display name among its name's settings (`t:"Time" = [...]`),
   * worked out now as a variable's is, or none if they have none (a series made
   * again without one loses it). What's left are the other settings, for its values.
   */
  nameSeries(base: string, settings: readonly TargetSetting[]): { settings: TargetSetting[] } | { error: string }
  /** Series `base`'s display name, if it was given one: shown for it in place of its name. */
  seriesName(base: string): DisplayName | undefined
  /** A new source of uncertainty, uncorrelated with every other. */
  newSource(): SourceId

  // Working out
  /** Work out a line, as the sheet would (in the scope here). */
  evaluateLine(text: string, shown: ShownSteps): LineResult
  /**
   * Work whose only lasting effect is the variables it stores (a reaction's
   * members, each worked out as a line), kept between runs: `work` is done and
   * what it read and stored recorded under `key`; on a later run, asked for
   * with the same key, in the same mode, while every name it read holds the
   * same, what it stored is stored again and its answer given, without doing
   * it. `key` says what the work is, all of what it does with what isn't a
   * variable (the lines it works out, say); what it reads of the sheet's
   * variables is seen as it's read. Its answer is kept as it is: plain data (a
   * message, not LaTeX of what's shown). Work that does more (makes an
   * uncertainty's source, sets a lookup, reads every name) is done each time.
   * See PERFORMANCE.md, step 3.
   */
  keep<T>(key: string, work: () => T): T
  /**
   * Change what module `module` (its id) holds of the sheet, its keptState
   * (a substance defined): the module's `redo` is given `change` now, and again
   * when work that made it is kept between runs, in place of doing the work.
   * Every change to what keptState says goes this way, or a line making it
   * can't be kept. `change` is plain data, never changed after.
   */
  change(module: string, change: unknown): void
  /** Work out a parsed line (an assignment or expression) the core's way: sig figs, uncertainty, working, how it's shown. */
  evaluateParsed(node: Expr, line: ParsedLine): LineResult
  /** Text as a line's expression reads it (unit literals and all), parsed. */
  parse(text: string): Expr
  /** A parsed expression's value here. */
  evaluateNode(node: Expr): unknown
  /** The unit a conversion converts to, as the library's node: `x to km/h`'s km/h (the conversion's node, a binary whose operator is `to`), whatever the sheet's names are. */
  conversionUnit(conversion: SyntaxNode): Expr
  /** Text with each `@constant` as the value it stands for (or what's wrong with one). */
  expandConstants(text: string): { text: string; error?: string }
  /** Parts with each `@constant` as the value it stands for (or what's wrong with one). */
  expandConstantParts(parts: readonly Part[]): { parts: readonly Part[]; error?: string }
  /** Whether the sheet defines a function of this name (which then wins over a built-in one). */
  isUserFunction(name: string): boolean
  /** The sheet's function of this name, if it works row by row (`G(L, T) = [4 * pi^2 * L / T^2]`: FunctionBodyRewrite.byRow). */
  rowFunction(name: string): RowFunction | undefined
  /** Each uncertainty source's contribution to an expression's value. */
  propagate(node: Expr): Contributions
  /** The sig figs an expression's value has, from the numbers in it as typed. */
  sigFigs(node: Expr): number
  /** Run `fn` in a scope of its own inside this one: what it stores is gone after. */
  inScratchScope<T>(fn: () => T): T
  /** Values to evaluate with, in a scope of their own inside this one (so setting one changes nothing here). */
  scratchValues(): Values
  /** An expression's value here, as a line would read it (`200 ms`, a variable). */
  evaluateExpression(text: string): unknown
  /** The total uncertainty from these sources, in the units of `like`. */
  total(contributions: Contributions | undefined, like: unknown): unknown

  // Showing values
  /** Where what's being worked out is shown: the sheet's modules, and the settings of its line that are theirs (a unit's labels are shown by them). */
  shown(): Shown
  /** A value as LaTeX, to `sf` sig figs, with its uncertainty; `forced`: its sig figs were declared. */
  valueTex(value: unknown, sf?: number, unc?: unknown, uncSf?: number, forced?: boolean): string
  /** A value's number and unit, to `sf` sig figs (null if it isn't a number or quantity); `forced`: its sig figs were declared. */
  split(value: unknown, sf: number, forced?: boolean): ValueParts | null
  /** A value and its uncertainty, rounded together (null if there's no uncertainty to show). */
  uncertainParts(value: unknown, unc: unknown, uncSf?: number): UncertainParts | null
  /** Run `fn` with numbers formatted in `notation`. */
  inNotation<T>(notation: Notation | undefined, fn: () => T): T
  /** An expression as typed, as LaTeX. */
  expressionTex(expr: string): string
  /** A parsed expression as LaTeX, its numbers as typed. */
  tex(node: Expr): string
}

/**
 * The stages a line goes through, in order: each is a step of the line's
 * pipeline, the core's steps and the modules' (LineStep). At a stage the core's
 * steps run first, then the modules', in the order the modules were given; the
 * first step to give a result (a line it works out as a whole) ends the line.
 *
 *   raw         as written: a module's line it reads itself (a reaction)
 *   names       a namespace's members as inside names: `a.x_1` → a__x_1
 *   members     once they are: `@table(t, x)`, `@plot(t, x)`, a solve system
 *   shape       what's assigned: names to unpack into, a function, a display-name template
 *   settings    the assigned name's settings, `m:3:g`, taken off it, and its display name
 *   expand      what stands for something else written out: constants (`@c:4`),
 *               a series' statistics (`t.avg`), `delta F`, `(a pm b)`, `to percent`;
 *               and the numbers as typed
 *   expression  a line a module works out once it's read this far: `x = @solve(…)`
 *   check       a call that has to be a line of its own, inside an expression
 *   work        worked out: written for mathjs, evaluated, sig figs, uncertainty, shown
 */
export const LINE_STAGE = {
  raw: 'raw', names: 'names', members: 'members', shape: 'shape', settings: 'settings',
  expand: 'expand', expression: 'expression', check: 'check', work: 'work',
} as const
export type LineStage = (typeof LINE_STAGE)[keyof typeof LINE_STAGE]

/** The stages in the order a line goes through them. */
export const LINE_STAGES: readonly LineStage[] = Object.values(LINE_STAGE)

/**
 * A line on its way through its pipeline: its text as the steps so far have
 * left it (each step can change it, as `names` writes a.x_1 as a__x_1), what
 * it was asked to show, and what the steps have read of it.
 */
export interface LineInProgress {
  /** Its text as it stands, at this step. */
  text: string
  /**
   * What it says, read from its text as it stands at this step: its tokens and
   * nodes (tree/lexer.ts, what it names before its `=` a node of its own,
   * tree/shapes.ts), its expression's structure read (tree/expressions.ts: what
   * applies to what, `t[2]` an index, `t.avg` a member). Read when first asked
   * for, again only if a step has changed the text.
   */
  readonly parts: readonly Part[]
  /** What it shows (`@show`). */
  shown: ShownSteps
  /** Whether what it shows was asked for (by a block around it). */
  explicit: boolean
  /** By the `expression` stage: what the core has read of it. */
  prepared?: PreparedLine
  /**
   * Change what it says by its parts: each `change` replaces replaced
   * (tree/rewrite.ts), its text then theirs (as `replace`).
   */
  rewrite(change: PartChange): void
  /** Change what it says to these parts, its text then theirs (their structure read again, as its text's would be: tree/expressions.ts). */
  replace(parts: readonly Part[]): void
}

/**
 * One step of a line's pipeline, at a stage (LINE_STAGE): it changes the line
 * on its way (writing something out, reading something off it), or works the
 * line out as a whole and gives its result, which ends the line. A module adds
 * its own among its parts; a LineForm is a step that only does the second.
 */
export abstract class LineStep {
  /** When it runs. */
  abstract readonly stage: LineStage

  /**
   * Whether a line it works out can be kept between runs (PERFORMANCE.md,
   * step 9): true if storing variables (and a module's work kept by
   * ModuleHost.keep, and what keptState says) is all it does that lasts, and
   * what it reads it reads through the host. A line it works out is otherwise
   * worked out every run. (A step that only changes the line on its way must
   * change nothing else either way.)
   */
  readonly keepable: boolean = false

  /** Run on the line: its result, if this step works it out, else undefined (the line, changed or not, goes on). */
  abstract run(line: LineInProgress, host: ModuleHost): LineResult | undefined
}

/**
 * What the core has read of a line by the `expression` stage: its settings
 * taken off the name (`x:3:cm = …`), and its constants and `delta F`s written
 * out. (Its numbers as typed are its nodes': typedNumber.)
 */
export interface PreparedLine {
  declaredSf?: Precision
  displayUnit?: string
  notation?: Notation
}

/** A line being worked out, as a form sees it. */
export interface FormLine {
  /** Its text, at the form's stage, without spaces at either end. */
  text: string
  /** What it says, read, as its text stands at the form's stage (see LineInProgress.parts). */
  readonly parts: readonly Part[]
  /** What it shows (`@show`). */
  shown: ShownSteps
  /** Whether what it shows was asked for (by a block around it). */
  explicit: boolean
  /** At the `expression` stage: what the core has read of it. */
  prepared?: PreparedLine
}

/**
 * A kind of line the engine works out as a whole, rather than as an
 * assignment or expression: `@table(t, x)`, `r = @chem.reaction({…})`. A module
 * adds its own among its parts; a line goes to the first whose
 * `evaluate` takes it.
 */
export abstract class LineForm extends LineStep {
  /** When it's offered the line. */
  readonly stage: LineStage = LINE_STAGE.members

  /**
   * Whether the name it assigns is a namespace for what it makes (`p.slope`
   * of `p = @plot(…)`, `a.x_1` of a selection), rather than a variable: its
   * line then defines only what it says it does (LineResult.defines), even nothing.
   */
  readonly assignsNamespace: boolean = false

  /** The line worked out, if it's this form's; undefined if it isn't. */
  abstract evaluate(line: FormLine, host: ModuleHost): LineResult | undefined

  /**
   * A name in text, `{{r}}`, as this form shows it: a name it made that has
   * members but no value of its own (a reaction, shown as its equation).
   * Undefined leaves it to be worked out as any value.
   */
  inlineTex(_name: string, _host: ModuleHost): string | undefined {
    return undefined
  }

  /** As a step: offered the line as it stands; a form whose name is a namespace defines what it says, nothing if it says nothing. */
  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    // (Its parts the line's own, read only if the form asks for them.)
    const result = this.evaluate({
      text: line.text.trim(), shown: line.shown, explicit: line.explicit, prepared: line.prepared,
      get parts() {
        return line.parts
      },
    }, host)
    return result && this.assignsNamespace ? { ...result, defines: result.defines ?? [] } : result
  }
}

/**
 * How a tuple is shown, if not as a plain one, (3.0, 4.0) m: a look a module
 * gives it (a vector, ⟨3.0, 4.0⟩ m). The core keeps a tuple's look with it, through
 * variables and functions, and asks the module to draw it.
 */
export type TupleLook = string

/** A look a line's settings give what it assigns, and the warning when what it assigns isn't a tuple. */
export interface LookSetting {
  look: TupleLook
  notATuple: string
}

/**
 * The looks a module gives tuples, a part of it: which tuples have one, and
 * how a tuple and a name holding one are drawn in it. Each answer is
 * undefined where the look isn't this module's.
 */
export abstract class TupleLooks {
  /** Functions that make a tuple of what they're given, which typed as numbers keeps each one's sig figs: `@vector(0.50, -9.81)`. */
  abstract readonly typedFunctions: readonly string[]
  /** The look a call to one of this module's functions gives the tuple it makes. */
  abstract ofFunction(name: string): TupleLook | undefined
  /** The look a function's expression gives what it returns, from how it's written (a vector typed in it). */
  abstract ofWritten(text: string): TupleLook | undefined
  /** The look a tuple made from tuples with these looks has, if this module decides it. */
  abstract choose(looks: readonly (TupleLook | undefined)[]): TupleLook | undefined
  /** The look a line's settings (this module's) give what it assigns: `F:ijk`. */
  abstract ofSettings(settings: readonly string[]): LookSetting | undefined
  /** A tuple as LaTeX in a look of this module's: its values (each as LaTeX), and the unit they share ('' if none). */
  abstract tex(values: readonly string[], sharedUnit: string, look: TupleLook): string | undefined
  /**
   * The name of a variable holding a tuple in a look of this module's, as
   * LaTeX, given the name as it's usually typeset. A vector's name wears an
   * arrow, F_net → F⃗_net, wherever it's shown.
   */
  abstract nameTex(nameTex: string, look: TupleLook): string | undefined

  /**
   * How to write a bracketed list with commas, `(a, b)` (which isn't a
   * value), as a tuple in one of its looks: `for a vector, write <a, b>`.
   */
  bareHint(_bare: string): string | undefined {
    return undefined
  }
}

/** A variable made from the one a line assigns (F_x from F): its name, value, and which of the tuple's values it is, if one. */
/** A one-line function's body in a module's notation, as the expression it comes to (EngineModule.functionBody). */
export interface FunctionBodyRewrite {
  /** The expression, as a function's body is typed (its parts, as the lexer reads them): `F / m`. */
  expression: readonly Part[]
  /** What it follows from, as LaTeX, shown before the function's head with ⇒: `F = m a`. */
  given?: string
  /**
   * It works row by row (`G(L, T) = [4 * pi^2 * L / T^2]`, the series module's): a
   * line that's a call to it, given series, makes a series (ModuleHost.rowFunction).
   * Its definition shows its head with each row's subscript and this (`row`, i),
   * `body`, its formula in rows: G_i = 4π² L_i / T_i².
   */
  byRow?: { body: string; row: string }
}

/** A sheet's function that works row by row (FunctionBodyRewrite.byRow): its parameters, and its formula's parts as the lexer reads them. */
export interface RowFunction {
  params: readonly string[]
  expression: readonly Part[]
}

export interface DerivedVariable {
  name: string
  value: unknown
  component?: number
}

/** Where a setting on a name is written, besides a line assigning it: on a function's result, or a name being unpacked. */
export const SETTING_PLACE = { functionResult: 'functionResult', unpacked: 'unpacked' } as const
export type SettingPlace = (typeof SETTING_PLACE)[keyof typeof SETTING_PLACE]


/** A kind of module: its class, by which another module says it needs it. */
// (Whatever its constructor takes: a module makes its own state.)
export type ModuleClass = abstract new (...args: never[]) => EngineModule

/** A module's own kind of block, as declared (see BlockKind). */
export interface BlockKindDeclared {
  /** Its `type`, a `CustomBlock`'s, which the module's readers make. */
  readonly type: string
  readonly construct: Construct<CustomBlock>
  /**
   * The kind of numbered caption a block of it has, if it has one (a table with
   * a title: `Table 2: Runs`), so the Rendered tab numbers it among the sheet's
   * as the exports do (its view reads its number: useCaptionNumber).
   */
  readonly caption?: (block: CustomBlock) => CaptionKind | undefined
}

/**
 * A module's own kind of block, a part of it: its `type`, how a block of it is
 * written to LaTeX and Word (its construct), and its caption, if it has one.
 * (How it's drawn in the Rendered tab is the module's page's: ModulePage.)
 */
export class BlockKind implements BlockKindDeclared {
  readonly type: string
  readonly construct: Construct<CustomBlock>
  readonly caption?: (block: CustomBlock) => CaptionKind | undefined

  constructor(declared: BlockKindDeclared) {
    this.type = declared.type
    this.construct = declared.construct
    this.caption = declared.caption
  }
}

/** A figure as a picture: an SVG at its size, with the colour behind it, for an output that takes pictures (Word). */
export interface FigurePicture {
  readonly svg: string
  readonly width: number
  readonly height: number
  readonly background: string
}

/** A module's own kind of figure, as declared (see FigureKind). */
export interface FigureKindDeclared {
  /** Its `type`, a line form's `figure`'s (a plot line's). */
  readonly type: string
  /** As LaTeX (a pgfplots graph). */
  readonly latex: (data: unknown) => string
  /** What a LaTeX document with one in it needs in its preamble (pgfplots). */
  readonly preamble: readonly string[]
  /** As a picture, for Word (drawn onto a canvas where there is one: lib/output/figures.ts). */
  readonly picture: (data: unknown) => FigurePicture
}

/**
 * A module's own kind of figure, a part of it: a drawing it makes of a line (a
 * plot), shown above the line's equation (CalcResult.figure). The line stays a
 * calculation, with its equation, note and messages; the figure is how its
 * data is drawn in each output. (In the Rendered tab, by the module's page: ModulePage.)
 */
export class FigureKind implements FigureKindDeclared {
  readonly type: string
  readonly latex: (data: unknown) => string
  readonly preamble: readonly string[]
  readonly picture: (data: unknown) => FigurePicture

  constructor(declared: FigureKindDeclared) {
    this.type = declared.type
    this.latex = declared.latex
    this.preamble = declared.preamble
    this.picture = declared.picture
  }
}

/** A unit a module adds to the maths library when it's installed, before its functions (see UnitDeclaration): `marsyear`, 687 day. */
export class Unit implements UnitDeclaration {
  readonly name: string
  readonly definition?: string
  readonly prefixes?: boolean

  constructor(declared: UnitDeclaration) {
    this.name = declared.name
    this.definition = declared.definition
    this.prefixes = declared.prefixes
  }
}

/** A function a module adds to the maths library, as declared (see MathsFunction). */
export interface MathsFunctionDeclared {
  readonly name: string
  /** What the library calls. */
  readonly fn: unknown
  /** Whether it takes the place of the library's own of its name (vectors' cross). */
  readonly replaces?: boolean
}

/**
 * A function a module adds to the maths library by name when it's installed,
 * so the text it writes for the engine can call it (`builtin__vector(3, 4)`);
 * or one taking the place of the library's own of its name.
 */
export class MathsFunction {
  readonly name: string
  readonly fn: unknown
  readonly replaces: boolean

  constructor(declared: MathsFunctionDeclared) {
    this.name = declared.name
    this.fn = declared.fn
    this.replaces = declared.replaces ?? false
  }
}

/**
 * How a module writes a call of a function, by its name: one of its own
 * (giving a value its species, `{H2O}`; a vector, ⟨…⟩) or the library's (a dot
 * product, a · b). Asked of the sheet's modules in the working's LaTeX.
 */
export interface CallTexDeclared {
  /** The functions it writes, by name. */
  readonly names: readonly string[]
  /**
   * The call as LaTeX, `tex` writing a node; undefined leaves it as any call
   * (and the sheet's own function of that name is written as one). Used as
   * written, as mathjs's own would be: a leading space keeps it apart from
   * what's before it, as in a sum.
   */
  readonly tex?: (node: CallExpr, tex: (n: Expr) => string, host: ModuleHost) => string | undefined
  /**
   * Whether the call isn't written, only what's inside it (giving or taking a
   * species): its first argument, unless `tex` says otherwise, and it's seen
   * through where how a node is written is asked (seeThrough).
   */
  readonly unwritten?: boolean
  /**
   * The call written as what it comes to, for a step of the working before
   * the values go in: `max(t)` as t_3, the member it picks (`\max(t) = t_3 =
   * 1.55 s`); a list's sum as its values added. `parent`: the node it's in,
   * if any. Undefined leaves it as it is.
   */
  readonly named?: (node: CallExpr, parent: Expr | null, host: ModuleHost) => Expr | undefined
}

/** How a module writes a call of a function, by its name (CallTexDeclared). */
export class CallTex implements CallTexDeclared {
  readonly names: readonly string[]
  readonly tex?: (node: CallExpr, tex: (n: Expr) => string, host: ModuleHost) => string | undefined
  readonly unwritten: boolean
  readonly named?: (node: CallExpr, parent: Expr | null, host: ModuleHost) => Expr | undefined

  constructor(declared: CallTexDeclared) {
    this.names = declared.names
    this.tex = declared.tex
    this.unwritten = declared.unwritten ?? false
    this.named = declared.named
  }

  /** A call of one of its functions as LaTeX: as `tex` says, else, if it's unwritten, its first argument; undefined leaves it as any call. */
  write(node: CallExpr, tex: (n: Expr) => string, host: ModuleHost): string | undefined {
    return this.tex?.(node, tex, host) ?? (this.unwritten ? ` ${tex(node.args[0])}` : undefined)
  }
}

/** Functions by name, each a MathsFunction (`replaces`: each the library's own of its name's replacement). */
export const mathsFunctions = (fns: Readonly<Record<string, unknown>>, replaces = false): MathsFunction[] =>
  Object.entries(fns).map(([name, fn]) => new MathsFunction({ name, fn, replaces }))

/**
 * A setting after an assigned name that's a module's (`m:formula = …`): its
 * name, what it does (for the editor's suggestions), and what's wrong with it
 * where it's written. (Shared: settings are read before a Calculator is.)
 */
export class LineSetting {
  readonly name: string
  readonly describes: string

  constructor(declared: { readonly name: string; readonly describes: string }) {
    this.name = declared.name
    this.describes = declared.describes
  }

  /** What's wrong with it after `name` where it's written (on a function's result, an unpacked name); undefined: nothing. */
  problem(_name: string, _place: SettingPlace): string | undefined {
    return undefined
  }

  /**
   * Variables it makes from the value its line assigns `name`: `F:xyz` makes
   * F_x, F_y. Throws an ExplainedError if the value can't have them.
   */
  derived(_name: string, _value: unknown): DerivedVariable[] {
    return []
  }
}

/**
 * A topic of the language tree a module adds (lib/language/tree.ts): a feature
 * of it, what's said about it, the rules for writing it, and whole sheets
 * showing it, placed after the core's topic it follows. The Reference tab, the
 * AI primer and the docs are made from the tree, and the tests check every
 * example in it.
 */
export class Topic {
  readonly placed: PlacedTopic

  constructor(placed: PlacedTopic) {
    this.placed = placed
  }
}

/** Topics of the language tree, each a Topic. */
export const topicParts = (placed: readonly PlacedTopic[]): Topic[] => placed.map((t) => new Topic(t))

/**
 * A part a module adds (TOKENS.md, "Declaring a module's parts"): a kind of
 * token or node of its own, its rules for another's (kinds.ts), a kind of block
 * or of figure, a unit, a function, a setting, a topic, a member of the `@`
 * tree, a step of a line's pipeline or a kind of line it works out (a form).
 */
export type ModulePart = KindPart | BlockKind | FigureKind | Unit | MathsFunction | CallTex | TupleLooks | LineSetting | Topic | Member | LineStep

/** A module class that can be installed: made with no arguments (each sheet makes its own, keeping its own state). */
export type InstallableModule = new () => EngineModule

/**
 * A module: what extends MathScribe's core (chemistry, series, vectors, or one
 * of your own), as a subclass overriding the hooks it needs; each has a default
 * that does nothing. Its hooks come in two kinds:
 *   - shared, called on one module of each class, whichever sheet: what it adds
 *     to the language, units, notation and the editor, which hold for every sheet;
 *   - per sheet, called on the sheet's own module (each sheet makes its own,
 *     with no arguments), which keeps that sheet's state: a line's pipeline,
 *     values, and tuples.
 */
export abstract class EngineModule {
  /**
   * Its id, short and lowercase (`chem`, `series`): who owns what it declares.
   * Its kinds of node and token are named with it (`chem.species`: ownedKinds),
   * and its rules are listed under it.
   */
  abstract readonly id: string

  /**
   * The modules it builds on (a module that adds to vectors needs VectorModule):
   * they're installed before it, and a sheet given it without them is an error.
   * It may import from those modules, and only those (boundaries.test.ts checks).
   */
  readonly requires: readonly ModuleClass[] = []

  // =========================================================================
  // Shared: called on one module of each class, for every sheet
  // =========================================================================

  // -------------------------------------------------------------------------
  // What it adds when it's installed
  // -------------------------------------------------------------------------

  /**
   * What it adds, each part an instance of the class for its kind of part:
   *   - its kinds of token and node, each with the rules that make it (a kind
   *     of line with how it's told, and the context it fills), and its rules
   *     for kinds it doesn't own (declared when it's installed, in order);
   *   - its kinds of block (`BlockKind`: a `CustomBlock` its readers make,
   *     written and drawn) and of figure (`FigureKind`: a line form's drawing,
   *     a plot);
   *   - its units (`Unit`) and functions (`MathsFunction`), added to the maths
   *     library when it's installed, its units first (a unit it makes only as
   *     a sheet needs it, a species, is declared then: declareUnit);
   *   - its settings after an assigned name (`LineSetting`), and its topics of
   *     the language tree (`Topic`);
   *   - its members of the `@` tree (`Member`: `@chem`, `@vector(…)`), put in
   *     @ when it's installed;
   *   - its kinds of line it works out itself (`LineForm`: a reaction, a
   *     table), and its other steps of a line's pipeline (`LineStep`: what it
   *     changes on a line on its way, at a stage, after the core's steps
   *     there).
   * A sheet's module lists its own (its forms keep the sheet's state: its
   * reactions), so make them here, fresh, each time it's asked.
   */
  parts(): readonly ModulePart[] {
    return []
  }

  /** Anything else it does once, when the first module of its class is installed (after its units and functions). */
  install(): void {}

  // -------------------------------------------------------------------------
  // Hooks asked with text (a name's subscript, a message), which no part is
  // about: a subscript's text is read by one reader (syntax/nameParts.ts),
  // the module judging what it is. (A label unit answers for itself:
  // LabelUnit, declared with its unit.)
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // Units
  // -------------------------------------------------------------------------

  /** A sentence added to the explanation of units that don't match. */
  readonly unitMismatchNote: string | undefined = undefined

  // -------------------------------------------------------------------------
  // How its notation is written: LaTeX, and messages (a message is the maths
  // library's text, so it's read as text: explained, its names as written)
  // -------------------------------------------------------------------------

  /** A subscript in words as LaTeX, if it's in this module's notation (`m_{H2O}`, chemistry). */
  subscriptTex(_subscript: string): string | undefined {
    return undefined
  }

  /**
   * A subscript of a variable's name as LaTeX, if it's in this module's notation
   * (`n_H2O`, chemistry); `inPath`: it's a namespace or member in a member's
   * path (`H2SO4.H.n`), where a name stands for a thing rather than a label.
   */
  nameSubscriptTex(_subscript: string, _inPath: boolean): string | undefined {
    return undefined
  }

  /**
   * (The module's, not a part's: asked of the whole document.)
   * What a LaTeX document needs in its preamble for this module's notation, if
   * its LaTeX (`tex`, the document's body) uses any: lines of the preamble,
   * a comment then a package (chemistry's formulas, `\ce{…}`, need mhchem).
   */
  latexPreamble(_tex: string): string[] {
    return []
  }

  /**
   * A line's message (its names as the sheet wrote them already) explained in
   * this module's terms, if it has something to say: a named plot's missing
   * `p.slope`, which a plot has only with a fit. Undefined leaves it to the next.
   */
  explainMessage(_message: string): string | undefined {
    return undefined
  }

  /**
   * A namespace's member as this module typesets it, given each member picked
   * in turn (`path`) and the namespace as TeX (`ns`): a named plot's fit,
   * `p.r2` → R²_p. Undefined leaves it as any member is typeset (x_{a}).
   */
  memberTex(_path: readonly string[], _ns: string): string | undefined {
    return undefined
  }

  // =========================================================================
  // Per sheet: called on the sheet's own module, which keeps the sheet's state
  // =========================================================================

  // -------------------------------------------------------------------------
  // A line's pipeline
  // -------------------------------------------------------------------------

  /** A line's parts before anything reads them (a species' name as its formula): the same parts if it changes nothing. */
  rewriteLine(parts: readonly Part[]): readonly Part[] {
    return parts
  }

  /**
   * What this module holds of a sheet, as it's read so far, that a line's
   * working out can depend on, as text that's the same exactly when it is
   * (chemistry's species' names, which say what a formula in a line is): work
   * kept between runs (ModuleHost.keep) is kept with it, and done again once it
   * changes. Empty if nothing it holds changes how a line is worked out.
   */
  keptState(): string {
    return ''
  }

  /**
   * Make a change to what it holds (see keptState), given to ModuleHost.change:
   * once when it's made, and again when work that made it is kept between runs
   * (on another run's module, so made from `change` alone). Nothing by default.
   */
  redo(_change: unknown): void {}

  // -------------------------------------------------------------------------
  // Values: counted, given, checked and written
  // -------------------------------------------------------------------------

  /** Whether a number times a unit, as typed (the number's node's form: typedNumber), is an exact count (no sig-fig limit). */
  isExactCount(_number: Expr, _unit: Expr): boolean {
    return false
  }

  /** What's wrong with a line's value, by this module's rules, if anything. (The module's: a value's rules hold whatever part made it.) */
  valueProblem(_value: unknown): string | undefined {
    return undefined
  }

  /**
   * A one-line function's body written in this module's notation, as the
   * ordinary expression it comes to, which the function then is: `f(F, m) =
   * @solve(F = m a, a)` is F / m, its definition shown as F = m a ⇒ f(F, m) =
   * F/m (`given`: what it follows from, as LaTeX). What's wrong with it, if it's
   * one that can't be; undefined if it isn't one. `body`: its parts, as the
   * lexer reads them.
   */
  functionBody(_body: readonly Part[], _params: readonly string[], _host: ModuleHost): FunctionBodyRewrite | { error: string } | undefined {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// The shared hooks of every module installed
// ---------------------------------------------------------------------------

/** One module of each class, by class, for the shared hooks. */
const installed = new Map<ModuleClass, EngineModule>()

/** A module's class. */
const classOf = (module: EngineModule) => module.constructor as ModuleClass

/**
 * Modules in the order they're installed and their hooks called: each after the
 * modules it requires. Throws if one it requires isn't among them, or if they
 * require each other round in a circle.
 */
export function inDependencyOrder(modules: readonly EngineModule[]): EngineModule[] {
  const byClass = new Map(modules.map((m) => [classOf(m), m]))
  const ordered: EngineModule[] = []
  const visiting = new Set<EngineModule>()
  const visit = (m: EngineModule) => {
    if (ordered.includes(m)) return
    if (visiting.has(m)) throw new Error(`${classOf(m).name} requires itself, through the modules it requires.`)
    visiting.add(m)
    for (const needed of m.requires) {
      const dependency = byClass.get(needed)
      if (!dependency) throw new Error(`${classOf(m).name} requires ${needed.name}, which isn't among the modules given.`)
      visit(dependency)
    }
    visiting.delete(m)
    ordered.push(m)
  }
  modules.forEach(visit)
  return ordered
}

/** The module classes MathScribe works sheets out with: those registered (src/modules/index.ts registers every one there). */
const registered: InstallableModule[] = []

/**
 * Register module classes: a sheet is worked out with them from now on, and
 * their shared parts (their kinds of line and token, their `@` members, their
 * units) are installed now, so the editor knows them before any sheet is.
 */
export function registerModules(classes: readonly InstallableModule[]): void {
  registered.push(...classes.filter((c) => !registered.includes(c)))
  for (const m of inDependencyOrder(sheetModules())) installModule(m)
}

/**
 * The modules a sheet is worked out with, made fresh for each sheet: each
 * keeps the sheet's own state, such as its species' names.
 */
export const sheetModules = (): EngineModule[] => registered.map((Module) => new Module())

/** Install a module's shared hooks, if one of its class isn't installed already (the modules it requires must be). */
export function installModule(module: EngineModule): void {
  const kind = classOf(module)
  if (installed.has(kind)) return
  const missing = module.requires.find((needed) => !installed.has(needed))
  if (missing) throw new Error(`${kind.name} requires ${missing.name}: install it first.`)
  // (An id owns its kinds, so two modules can't share one, nor take the core's.)
  const same = [...installed.values()].find((m) => m.id === module.id)
  if (same || module.id === CORE_OWNER) throw new Error(`${kind.name}'s id, "${module.id}", is ${same ? `${classOf(same).name}'s` : 'the core\'s'} already.`)
  installed.set(kind, module)
  const index = partIndex(module)
  for (const unit of index.units) declareUnit(unit)
  const functions = (replaces: boolean) => Object.fromEntries(index.functions.filter((f) => f.replaces === replaces).map((f) => [f.name, f.fn]))
  defineFunctions(functions(false))
  defineFunctions(functions(true), true)
  module.install()
  for (const member of index.members) BUILTINS.add(member)
  declareTreeParts(module.id, index.parts)
}

const shared = (): EngineModule[] => [...installed.values()]

/**
 * The first module's answer to a hook that a module may answer or leave
 * (returning undefined): undefined if none answers. The modules (or a module's
 * parts) are asked in order, each only if those before it left it.
 */
export function firstAnswer<T, M = EngineModule>(modules: readonly M[], ask: (m: M) => T | undefined): T | undefined {
  for (const m of modules) {
    const answer = ask(m)
    if (answer !== undefined) return answer
  }
  return undefined
}

/** The first installed module's answer to a shared hook (see firstAnswer). */
const sharedAnswer = <T>(ask: (m: EngineModule) => T | undefined) => firstAnswer(shared(), ask)

/**
 * A unit a module adds to the maths library: its name; `definition`, what it is
 * in units the library has (`1 mol/L`), or none for a unit of its own, a new
 * kind of quantity (a species: a mass of H2O is a different thing from a mass
 * of NaCl); and whether prefixes go before it (mM, µM).
 */
export interface UnitDeclaration {
  readonly name: string
  readonly definition?: string
  readonly prefixes?: boolean
  /** What it labels, if it labels a quantity rather than measuring it (a species, mol EDTA): see LabelUnit. */
  readonly label?: LabelUnit
}

/**
 * A unit that labels a quantity rather than measuring it, as a species does
 * (mol EDTA), declared with it (UnitDeclaration.label), and how it's shown. A
 * label unit is worth exactly 1 and has no prefix: it's kept through a
 * conversion (mol EDTA to mmol is mmol EDTA), and set aside while a unit is
 * tidied.
 */
export interface LabelUnit {
  /** As LaTeX, where it's shown; `alone`: the unit has nothing else, so it's a ratio of them (mol X / mol EDTA). */
  tex(alone: boolean, shown: Shown): string
  /** In words, for a message or plain text, where it's shown: a species by its formula, H2O, or the sheet's name for it. */
  text(shown: Shown): string
}

/**
 * Where a unit or a module's token is shown: the sheet's modules (which keep
 * its state: its species' names, its references), and the settings on the
 * line it's shown on that are a module's (`m:formula = …`, how the line's
 * species are shown). Handed to what typesets itself (a LabelUnit, a kind's
 * typeset) by whatever typesets the line.
 */
export interface Shown {
  readonly modules: readonly EngineModule[]
  /** The line's settings that are a module's (its LineSettings); none off a line. */
  readonly settings: readonly string[]
}

/** Shown outside any sheet (the editor's tooltips, a message made before its line is known): the installed modules, no line. */
export const shownOutside = (): Shown => ({ modules: shared(), settings: [] })

/** Shown on a sheet, `modules` its modules, off any line (its text, a figure). */
export const shownOn = (modules: readonly EngineModule[]): Shown => ({ modules, settings: [] })

/** Each label unit declared so far, by its name. */
const labelUnits = new Map<string, LabelUnit>()

/** The units declared so far, by name: declaring one again does nothing. */
const declaredUnits = new Set<string>()

/**
 * Add a unit to the maths library, now: a module's, when it's installed
 * (its Unit parts), or when a sheet first needs it (chemistry's species, each
 * a unit of its own made the first time a sheet names it). The library's units
 * are shared by every sheet, so a unit, once declared, stays.
 */
export function declareUnit(unit: UnitDeclaration): void {
  if (declaredUnits.has(unit.name)) return
  declaredUnits.add(unit.name)
  if (unit.label) labelUnits.set(unit.name, unit.label)
  defineUnit(unit.name, unit.definition, unit.prefixes ?? false)
}

/** Whether a unit, by its name, labels a quantity (see LabelUnit). */
export const isLabelUnit = (unitName: string) => labelUnits.has(unitName)

/** A label unit as LaTeX, where it's shown (LabelUnit.tex); undefined if it isn't one. */
export const labelUnitTex = (unitName: string, alone: boolean, shown: Shown) => labelUnits.get(unitName)?.tex(alone, shown)

/** A label unit in words, where it's shown (LabelUnit.text); undefined if it isn't one. */
export const labelUnitText = (unitName: string, shown: Shown) => labelUnits.get(unitName)?.text(shown)

/** A module's parts, by what they are: its kinds and their extensions, by kind; its kinds of block and figure, by type; the rest in order. */
interface PartIndex {
  /** Its parts about the tree's kinds, in order. */
  readonly parts: readonly KindPart[]
  readonly own: ReadonlyMap<string, TokenKind | NodeKind>
  readonly extensions: ReadonlyMap<string, readonly KindExtension[]>
  readonly blocks: ReadonlyMap<string, BlockKind>
  readonly figures: ReadonlyMap<string, FigureKind>
  readonly units: readonly Unit[]
  readonly functions: readonly MathsFunction[]
  /** How it writes calls, by the function's name. */
  readonly calls: ReadonlyMap<string, CallTex>
  readonly callParts: readonly CallTex[]
  readonly looks: readonly TupleLooks[]
  readonly settings: readonly LineSetting[]
  readonly topics: readonly PlacedTopic[]
  readonly members: readonly Member[]
  /** Its steps of a line's pipeline: its forms, then its other steps. */
  readonly steps: readonly LineStep[]
  readonly forms: readonly LineForm[]
}

/** Each module's parts, listed once: a sheet's modules keep their own (a sheet's references, cited from its text). */
const partIndexes = new WeakMap<EngineModule, PartIndex>()

function partIndex(module: EngineModule): PartIndex {
  const known = partIndexes.get(module)
  if (known) return known
  const parts: KindPart[] = []
  const own = new Map<string, TokenKind | NodeKind>()
  const extensions = new Map<string, KindExtension[]>()
  const blocks = new Map<string, BlockKind>()
  const figures = new Map<string, FigureKind>()
  const units: Unit[] = []
  const functions: MathsFunction[] = []
  const calls = new Map<string, CallTex>()
  const callParts: CallTex[] = []
  const looks: TupleLooks[] = []
  const settings: LineSetting[] = []
  const topics: PlacedTopic[] = []
  const members: Member[] = []
  const forms: LineForm[] = []
  const otherSteps: LineStep[] = []
  for (const part of module.parts()) {
    if (part instanceof BlockKind) blocks.set(part.type, part)
    else if (part instanceof FigureKind) figures.set(part.type, part)
    else if (part instanceof Unit) units.push(part)
    else if (part instanceof MathsFunction) functions.push(part)
    else if (part instanceof CallTex) {
      callParts.push(part)
      for (const name of part.names) calls.set(name, part)
    }
    else if (part instanceof TupleLooks) looks.push(part)
    else if (part instanceof LineSetting) settings.push(part)
    else if (part instanceof Topic) topics.push(part.placed)
    else if (part instanceof Member) members.push(part)
    else if (part instanceof LineForm) forms.push(part)
    else if (part instanceof LineStep) otherSteps.push(part)
    else {
      parts.push(part)
      if (part instanceof KindExtension) extensions.set(part.kind, [...(extensions.get(part.kind) ?? []), part])
      else own.set(part.kind, part)
    }
  }
  const index = { parts, own, extensions, blocks, figures, units, functions, calls, callParts, looks, settings, topics, members, steps: [...forms, ...otherSteps], forms }
  partIndexes.set(module, index)
  return index
}

/**
 * What a kind answers about one of its parts (`ask`, given `base`), asked of
 * `modules`' parts (a sheet's, else the installed ones): its extensions first,
 * in the modules' order, each given the next's answer as its base; then the
 * module's kind that owns it, given its base kind's answer (or `none`'s,
 * without one). A kind no module owns, the core's, answers as `none` does.
 */
export function kindAnswer<T>(
  kind: string, ask: (part: KindAnswers, base: () => T) => T, none: (kind: string) => T, modules: readonly EngineModule[] = shared(),
): T {
  let own: TokenKind | NodeKind | undefined
  const extensions: KindExtension[] = []
  for (const module of modules) {
    const index = partIndex(module)
    own ??= index.own.get(kind)
    const its = index.extensions.get(kind)
    if (its) extensions.push(...its)
  }
  const owned = (): T => {
    if (!own) return none(kind)
    const base = own.base
    return ask(own, () => (base === undefined ? none(kind) : kindAnswer(base, ask, none, modules)))
  }
  return extensions.reduceRight((next: () => T, extension) => () => ask(extension, next), owned)()
}

/** A name in text, `{{r}}`, as the line form of `modules` that made it shows it (LineForm.inlineTex); undefined if none does. */
export const moduleInlineTex = (modules: readonly EngineModule[], name: string, host: ModuleHost) =>
  firstAnswer(modules, (m) => firstAnswer(partIndex(m).forms, (form) => form.inlineTex(name, host)))

/**
 * A line's expression with the calls in it that `modules` name (CallTex.named)
 * written as what they come to, for a step of the working before the values
 * go in: `max(t)` as t_3. Each part's calls in turn, so one's are named inside
 * another's (a list's sum of picked members). Undefined if it has none.
 */
export function moduleNamedWorking(modules: readonly EngineModule[], node: Expr, host: ModuleHost): Expr | undefined {
  let written: Expr | undefined
  for (const part of modules.flatMap((m) => partIndex(m).callParts)) {
    const named = part.named
    if (!named) continue
    let found = false
    const next = transform(written ?? node, (n, _path, parent) => {
      const it = isCall(n) && part.names.includes(n.fn.name) ? named(n, parent, host) : undefined
      if (it === undefined) return n
      found = true
      return it
    })
    if (found) written = next
  }
  return written
}

export const isUnwrittenFunction = (name: string) => shared().some((m) => partIndex(m).calls.get(name)?.unwritten)

/**
 * A call as `modules` write it (their CallTex for its function), the first
 * with something to say; undefined leaves it as any call.
 */
export const moduleCallTex = (modules: readonly EngineModule[], node: CallExpr, tex: (n: Expr) => string, host: ModuleHost) =>
  firstAnswer(modules, (m) => partIndex(m).calls.get(node.fn.name)?.write(node, tex, host))

export const moduleSubscriptTex = (subscript: string) =>
  sharedAnswer((m) => m.subscriptTex(subscript))

export const moduleNameSubscriptTex = (subscript: string, inPath = false) =>
  sharedAnswer((m) => m.nameSubscriptTex(subscript, inPath))

/**
 * Text not from a sheet's line (a display name, a text value, a table's label)
 * with each module's token in it as its kind typesets it (KindAnswers.typeset), as a
 * sheet's text has them: a formula, `{KCl}`, as inline maths, a citation as the
 * sheet's style cites it; one a module can't draw stays as typed, where it's
 * shown (`shown`: the sheet's modules, which keep its state, and its line's settings).
 */
export const withModuleTokens = (text: string, shown: Shown) =>
  fillTokens(text, (t) => typesetToken(t, shown)?.text)

/** A module's token in a sheet's text as its kind typesets it, by the parts of the modules where it's shown; undefined: as typed. */
export const typesetToken = (token: Token, shown: Shown): Typeset | undefined =>
  kindAnswer<Typeset | undefined>(token.t, (part, base) => part.typeset(token.text, base, shown), () => undefined, shown.modules)

/** What a LaTeX document's body needs in its preamble for the modules' notation. */
export const modulePreamble = (tex: string) => shared().flatMap((m) => m.latexPreamble(tex))

/** A module's steps of a line's pipeline, its forms then its other steps (its parts': a sheet's module's are its own). */
export const moduleLineSteps = (module: EngineModule): readonly LineStep[] => partIndex(module).steps

/** A module's own kind of block, by its type: its construct and view (undefined if no module installed has it). */
export const moduleBlockKind = (type: string): BlockKind | undefined =>
  sharedAnswer((m) => partIndex(m).blocks.get(type))

/** A module's own kind of figure, by its type: how it's drawn (undefined if no module installed has it). */
export const moduleFigureKind = (type: string): FigureKind | undefined =>
  sharedAnswer((m) => partIndex(m).figures.get(type))

/** Every installed module's topics of the language tree, in the order the modules are installed (its Topics). */
export const moduleLanguageTopics = (): PlacedTopic[] => shared().flatMap((m) => [...partIndex(m).topics])


/** A message as the first module with something to say explains it (EngineModule.explainMessage), or as it is. */
export const moduleExplainedMessage = (message: string) =>
  sharedAnswer((m) => m.explainMessage(message)) ?? message

/** A namespace's member as a module typesets it (EngineModule.memberTex), if one does. */
export const moduleMemberTex = (path: readonly string[], ns: string) =>
  sharedAnswer((m) => m.memberTex(path, ns))

export const unitMismatchNotes = () => shared().map((m) => m.unitMismatchNote).filter((n) => n !== undefined)

/** The settings the installed modules add after a name (their LineSettings). */
const moduleSettings = (): LineSetting[] => shared().flatMap((m) => [...partIndex(m).settings])

export const isModuleLineSetting = (setting: string) => moduleSettings().some((s) => s.name === setting)

/** The settings the modules add after a name, each with what it does: `ijk`, `formula`. */
export const moduleSettingWords = (): { name: string; description: string }[] =>
  moduleSettings().map(({ name, describes }) => ({ name, description: describes }))

export const bareTupleHints = (bare: string) => tupleLooksOf(shared()).map((l) => l.bareHint(bare)).filter((h) => h !== undefined)

/** The looks `modules` give tuples (their TupleLooks), in order. */
export const tupleLooksOf = (modules: readonly EngineModule[]): readonly TupleLooks[] => modules.flatMap((m) => partIndex(m).looks)

/** The variables a line's settings (`settings`, those of `modules`) make from the value it assigns `name` (LineSetting.derived). */
export const derivedVariables = (modules: readonly EngineModule[], name: string, value: unknown, settings: readonly string[]): DerivedVariable[] =>
  modules.flatMap((m) => partIndex(m).settings.filter((s) => settings.includes(s.name)).flatMap((s) => s.derived(name, value)))

/** What's wrong with a module's setting after `name` where it's written (its LineSetting's problem); undefined: nothing, or not a module's. */
export function moduleSettingProblem(name: string, setting: string, place: SettingPlace): string | undefined {
  for (const s of moduleSettings()) {
    const problem = s.name === setting ? s.problem(name, place) : undefined
    if (problem !== undefined) return problem
  }
  return undefined
}
