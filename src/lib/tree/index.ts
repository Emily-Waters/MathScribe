/**
 * A sheet as a tree of nodes, every character of it: text → tree (encode) →
 * text (decode) exactly. Its kinds of node and token are declared once
 * (registry.ts), the core's and each module's; a tree is plain data, ready for
 * JSON, and checked (check.ts) when it comes from elsewhere. A tree is read
 * only in the current schema (nodes.ts SCHEMA): there are no migrations.
 */
import './registry.ts'
import './core.ts'

export { CURRENT_SCHEMA, LINE_CONTEXT, NODE_KIND, SCHEMA, TOKEN_KIND, builtinName, builtinPath, builtinPrecision, isBuiltinPart, isCallKind, isToken, isUnitPart, schemaId, type Part, type SheetTree, type SyntaxNode, type Token } from './nodes.ts'
export { blockParts, decode, encode, statementNodeOf, textOf, type BlockParts } from './codec.ts'
export { blockArgument, blockNameIn, blockWords, notedOf, openerWords, openerWordsIn, readLine, splitLines, trailingSeparatorAt, type ReadLine, type SourceLine } from './lines.ts'
export { lexExpression, startsByClosing } from './lexer.ts'
export {
  closingBracketAt, closingIndex, levelled, matchesDelimiter, openingIndex, splitArgs, splitEquation, splitParts, splitTopLevel, splitWithin, topLevelAt,
  type LevelledPart, type TokenOf,
} from './topLevel.ts'
export { applyChanges, formatChanges, formatSheet, rewriteChanges, type FormatRule, type TextChange } from './format.ts'
export { rawOf, sheetStatements, statementOf, statementOfLines, type PlacedToken, type SheetStatement, type Statement } from './statements.ts'
export { LINE_ROLE, TOP, stepLine, type Frame, type LineRole, type LineState, type Step } from './stream.ts'
export {
  BODY_END, CONTENT, isBlockKind, declareContexts, declareLineSyntaxes, declaredContexts, declaredLineSyntaxes, type Body, type ContextInfo, type LineSyntax,
} from './grammar.ts'
export {
  CORE_OWNER, TOKEN_ROLE, declareNodeKinds, declareTokenKinds, declaredNodeKinds, declaredTokenKinds, isCoreKind, ownedKinds, ownerOf, tokenRoleOf,
  type KindInfo, type TokenRole,
} from './registry.ts'
export { isSheetTree, treeProblems } from './check.ts'
export { NOT_NAMES, bracketOf, inUnit, isLayout, isNameAt, isLayoutKind, saidParts, tokensIn, tokensOf, unitsIn, type Bracket, type TokenAt } from './tokens.ts'
export { SYNTAX_PROBLEM, firstSyntaxProblem, hasErrorNode, type SyntaxProblem, type SyntaxProblemKind } from './problems.ts'
export { JSON_SCHEMA_DRAFT, introspect, jsonSchema, type SchemaListing, type SyntaxInfo } from './schema.ts'
export { fillTokens, fillValues, isValueNode, mathsTex, valueSource, outsideMaths, readTextParts, splitInlineMath, wordPieces, type MathsPiece, type WordPiece } from './text.ts'
export { callNode, groupNode, joinedParts, operatorBetween, rewriteParts, type PartChange } from './rewrite.ts'
