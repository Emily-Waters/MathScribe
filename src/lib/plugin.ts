/**
 * The module API: everything a module (a plugin, MathScribe's own included)
 * may use of MathScribe, in one place. A module imports from here, from its
 * own folder, and from the public face (`index.ts`) of a module it `requires`;
 * nothing else (boundaries.test.ts checks).
 *
 * A module is a class extending `EngineModule`, overriding the hooks it needs
 * (each documented where it's declared, in engine/core/module.ts), with a
 * folder of its own under src/modules/ whose `index.ts` exports it as its
 * default. That's all: it's found and installed from there.
 *
 * What's here, by what it's for:
 *   the module itself      EngineModule, LineForm, ModuleHost, ModulePart, …
 *   the sheet's language   syntax (words, names, patterns: syntax/*), the `@` tree (builtins)
 *   the tree               nodes and tokens, lex and text rules, contexts, line shapes
 *   reading a sheet        NodeReader, SheetWideReader, blocks
 *   working lines out      the maths library's interface (values, expressions, units), results, sig figs, LaTeX
 *   its own kinds of block a construct (LaTeX and Word, with the kits `latexKit` and `docxKit`) and a
 *                          view (the Rendered tab, with Tex, Title, BlockMessages, useLineLink)
 *   the editor             CodeMirror extensions (`Extension`)
 */

// The language's settings: a call's settings declared once, each a kind of Setting (lib/language/settings.ts),
// from which they're read, written back, and listed in their error. (First: it needs nothing, and a
// module's settings, which the outputs' files reach through its public face, are declared with it as it loads.)
export {
  ChoiceSetting, FlagSetting, NameSetting, RowsSetting, Setting, SettingsSpec, SwitchSetting, TextSetting, TitleSetting, SETTING_WORD,
  formatRowRange, joinSettings, parseRowRange, parseTitle, settingParts, titleSetting, type KeysOf, type SettingAbout,
  type SettingDescription, type SettingsDescription, type SettingsPanel, type SettingsState, type SettingValue,
} from './language/settings.ts'
// (The language tree's topics: what a module says about its features, with examples the tests check.)
export { TERM_KIND, type LanguageEntry, type LanguageExample, type LanguageTerm, type LanguageTopic, type PlacedTopic, type TermKind } from './language/tree.ts'
// (settingsTopic: a call's settings as a topic of the tree, made from their declarations.)
export { settingsTopic, type SettingsTopicPlace } from './language/reference.ts'

// The module itself, and what the engine offers it.
export {
  EngineModule, LINE_STAGE, LINE_STAGES, LineForm, LineStep, SETTING_PLACE, registerModules,
  type DerivedVariable, type DisplayName, type InstallableModule, type LineInProgress, type LineStage, BlockKind, CallTex, LineSetting, MathsFunction, mathsFunctions, type ModuleClass, Topic, topicParts, Unit, type FormLine, type LookSetting, type ModuleHost, type ModulePart, type PreparedLine, type SettingPlace,
  type TupleLook, TupleLooks, type FigurePicture, type FunctionBodyRewrite, FigureKind, type RowFunction,
} from './engine/core/module.ts'
// (withModuleTokens: text not from a sheet's line, a display name's or a text value's, with every module's token in it as the module draws it, as a sheet's text has them: a kind's typeset.)
export { withModuleTokens } from './engine/core/module.ts'

// The sheet's language: its words and patterns, and what's built in under `@`.
export * from './syntax.ts'
// (LaTeX's own vocabulary: what a module looks for in LaTeX it reads, and its marks, `TEX_LIST`, `TEX_THIN_SPACE`.)
export * from './latex/syntax.ts'
// (Between a path's folders: for the list of modules, which finds each module's folder from its path.)
export { PATH_SEPARATOR } from './data/syntax.ts'
export { BlockMember, ConstantMember, FunctionMember, LineFormMember, Namespace, type Expansion, type MadeByCall, type MadeMember, type Member } from './builtins.ts'
export { isNamespaceConstant, type BuiltinConstant, type NamespaceConstant } from './constants.ts'
export {
  JOIN, NAME_KIND, nameAs, RESERVED_NAMESPACES, builtinFunctionName, memberName, memberPath, isWithin, memberOf, readableMembers,
  SLICE_COLON, describeName, sliceBounds, seriesMemberName, seriesStatName, heldName, typedName, whereName, unpackedColumnName,
} from './sheet/names.ts'

// The tree: nodes and tokens, and the rules a module adds to it.
export { LINE_CONTEXT, NODE_KIND, TOKEN_KIND, builtinName, builtinPath, builtinPrecision, isBuiltinPart, isCallKind, isToken, isUnitPart, type Part, type SyntaxNode } from './tree/nodes.ts'
export { CORE_OWNER, TOKEN_CATEGORY, TOKEN_ROLE, isCoreKind, ownedKinds, ownerOf } from './tree/registry.ts'
// A module's kinds of token and node, each with the rules that make it, and its rules for a kind it doesn't own: parts (EngineModule.parts).
export { KindExtension, NodeKind, TokenKind, type Typeset } from './engine/core/kinds.ts'
export type { ContextFilled, LineTold } from './tree/kinds.ts'
export { NOT_NAMES, bracketOf, inUnit, isLayout, isNameAt, isLayoutKind, saidParts, tokensIn, tokensOf, unitsIn, type Bracket, type TokenAt } from './tree/tokens.ts'
export { BODY_END, CONTENT } from './tree/grammar.ts'
// (opensBracket, closesBracket: whether a delimiter opens or closes a bracket, for following a call's depth over its tokens.)
// (An expression's top level, as the tree reads it: split at a delimiter, a bracket's close; instead of scanning text.)
export {
  closingIndex, equationSides, levelled, matchesDelimiter, openingIndex, piecesOf, splitFirst, splitParts, splitWithin,
  type LevelledPart, type TokenOf,
} from './tree/topLevel.ts'
export { closesBracket, lexExpression, node, opensBracket, token, withUnitsAfter, type LexRule, type ParseRule } from './tree/lexer.ts'
// (readExpression: an expression's parts with its structure read, what applies to what, for text that isn't a line's
// own: a value inside a list, an argument; a line's step has its line's already, LineInProgress.parts.
// unreadExpression: parts with that structure taken out again, as the lexer read them, for a module's own notation
// that isn't an expression: `@plot((t, x), (t2, x2))`'s datasets. readStatement: a line's, what it names kept as it is,
// for parts a step wrote flat to be read again.)
export { readExpression, readStatement, unreadExpression } from './tree/expressions.ts'
export { callNode, groupNode, joinedParts, operatorBetween, rewriteParts, type PartChange } from './tree/rewrite.ts'
export type { TextRule } from './tree/lines.ts'
// (encode: a sheet's text as its tree, for a module's part of the editor that finds its lines in it, as the series' ⚙ does;
// statementNodeOf: an entry's statement, its node of its line's kind; blockParts: a block's head, body and closer;
// sheetStatements: each thing it says, as one line over however many it's written, every token where it is.)
export { blockParts, encode, statementNodeOf, textOf, type BlockParts } from './tree/codec.ts'
// A block's `@` name in its opener, its node (blockNameIn), and what's in its brackets (blockArgument): `@table(title "Runs") {`.
export { blockArgument, blockNameIn } from './tree/lines.ts'
export { sheetStatements, sheetTokens, type PlacedToken, type SheetStatement, type SheetToken, type Statement } from './tree/statements.ts'
export type { FormatRule, TextChange } from './tree/format.ts'
// (The punctuation a line is built from, `=`, `:`, `,`, brackets, is the language's: syntax/punctuation.ts, above.)
export { SETTING_SHAPE, argumentParts, argumentTexts, argumentsOf, lineShape, soleCall, trimmed, type TargetSetting, type UnpackedName } from './tree/shapes.ts'

// Reading a sheet into blocks.
export { NodeReader, SheetWideReader, bodyLines, type ReadsLines, type TreeItem } from './reading/reader.ts'
export type { SheetReader } from './reading/sheetReader.ts'
// (HEADING_LEVEL: a section's, a subsection's, or a bold line's, for a block's own heading in the exports, docxKit.headingParagraph.)
export { BLOCK_KIND, HEADING_LEVEL, SYMBOL_KIND, type CaptionKind, type CardBlock, type CardEntry, type CustomBlock, type DefinedName } from './sheet/blocks.ts'
// (Segments: text as it's drawn, a block's note, made as the sheet is read (a line's `note`); the kits draw it: latexKit.segmentsToLatex, docxKit.segmentRuns.)
export type { Segments } from './sheet/segments.ts'
// (VariableFields: a variable as it's kept, for ModuleHost.store, as a module keeps a value as set and puts one back.)
export type { Contributions, VariableFields } from './sheet/values.ts'

// Working lines out: the maths library (its interface, MathScribe's own names: never the library itself), values,
// results, and writing them.
export * from './maths/library/index.ts'
// (declareUnit: a unit added to the maths library when a sheet first needs it, as a species is, with what it labels
// if it's a LabelUnit; a module's units known from the start are its Unit parts. Shown: where a label unit or a
// token is shown, the sheet's modules and its line's settings; shownOutside, off any sheet.)
export { declareUnit, isLabelUnit, labelUnitText, shownOutside, type LabelUnit, type Shown, type UnitDeclaration } from './engine/core/module.ts'
export { EXACT } from './maths/sigfigs.ts'
// (workKey: the key for work kept between runs, ModuleHost.keep, from what says what the work is.)
export { workKey } from './engine/core/kept.ts'
// (tupleOfValues: a tuple, as @tuple and a vector make one: a 0 among quantities in their unit.)
export { tupleOfValues } from './engine/core/math.ts'
export { POLYNOMIAL_KIND, Solver, contains, countOccurrences } from './maths/solve.ts'
export { isRealValue, magnitudeOf, normalise, sameValue, withMagnitude } from './engine/core/normalise.ts'
export {
  ExplainedError, layoutEquation, rawNode, readableUnitError, SHOWN_STEPS, seriesDefinitions, showsWorking, type EquationParts, type ShownSteps, type Definition, type LineResult, type ResultBlock, type TraceLine,
} from './engine/core/results.ts'
export { NAME_IN_LINE } from './engine/core/literals.ts'
export {
  isConversionUnit, isTokenOf, partBefore, preprocess, quantitySource, unitCallSource, unitSource, type WriteAt, type Written,
} from './engine/core/writer.ts'
// (A kind's part built as the maths library's node (KindAnswers.build): where it is, what's built before it, and how to build parts.)
export type { BuildAt, Built } from './engine/core/builder.ts'
export { parseTupleName, type TupleName } from './engine/core/declarations.ts'
// (pmSides: a value and its uncertainty, split at a pm the tree reads at its top level, by its parts.)
export { pmSides } from './engine/core/uncertainty.ts'
export { expandDots, expandLineDots, lineTokens, symbolsIn } from './engine/core/memberAccess.ts'
export { unwrap } from './engine/core/nodes.ts'
export { SIDE, needsBrackets } from './engine/core/products.ts'
export { attachUnit, isLitCall, isUnitCall, numberTex, symbolTex, unitCallText, unitSides, unitTex, withSubscriptTex, type UnitSides } from './engine/core/tex.ts'
// (nestBrackets: an equation's grouping brackets by how deep they go, as every line's are, for LaTeX a module builds itself.)
export { nestBrackets } from './maths/brackets.ts'
// (Text not from a sheet's line, read as a line's text is: its inline maths, a display name's subscripts (wordPieces).)
export { outsideMaths, wordPieces } from './tree/text.ts'
// A module's own kinds of block: a construct for the exports, and a view for the Rendered tab.
// (And of figure, a drawing above a line's equation: FigureKind, from the engine.)
export { Construct, type DocxOut, type LatexOut } from './output/constructs/construct.ts'
export * as latexKit from './output/latexKit.ts'
export * as docxKit from './output/docxKit.ts'
// (texSvg: LaTeX as SVG text, for a picture's labels: a plot's display names, their maths and a module's notation.)
export { texSvg } from './output/svgText.ts'
export { BlockMessages, Segments as SegmentsView, Tex, Title } from '../components/blocks/shared.tsx'
export { useCaptionNumber, useLineLink } from '../components/blocks/context.ts'
// (A panel of a module's own in the Output pane's place, to edit what the sheet says another way: series' grid for a table.)
export { outputPanel, showOutputPanel, type OutputPanel, type OutputPanelProps } from '../components/outputPanel.ts'

// The editor.
export type { Extension } from '@codemirror/state'
export { closeOnPressOutside, fixedPanelPosition, placeFixedPanel, type PanelAnchor, type PanelAlignment } from '../editor/popover.ts'
// (inlineHintsShown: whether the editor shows its faint hints, a line's result after it and the like: a module's hints follow it.)
export { inlineHintsShown } from '../editor/inlineResults.ts'
