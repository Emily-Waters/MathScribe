/**
 * A module's kinds of token and node as parts (TOKENS.md, "Declaring a module's
 * parts"): each holds what it is (its name, what it is, its category, the kind
 * it builds on) and the rules that make it, so a kind and how it's read are
 * declared together. A rule that makes or changes a kind the module doesn't
 * own (the core's `...`, a unit after a list) is declared as extending that
 * kind, so the listing shows it.
 */
import { declareLexRules, declareParseRules, type LexRule, type ParseRule } from './lexer.ts'
import { declareTextRules, type TextRule } from './lines.ts'
import { declareFormatRules, type FormatRule } from './format.ts'
import { declareContexts, declareLineSyntaxes, type ContextInfo, type LineSyntax } from './grammar.ts'
import {
  declareExtension, declareNodeKinds, declareTokenKinds, declareTokenRoles, declareValueKinds, isNodeKind, isTokenKind, ownerOf,
  type TokenCategory, type TokenRole,
} from './registry.ts'

/** The rules that make a kind, each list in the order its rules are tried. */
export interface KindRules {
  /** Rules reading an expression's text (lexer.ts): `{H2O}` read as a species. */
  readonly lexRules?: readonly LexRule[]
  /** Rules making it from what's read (lexer.ts): a call's settings after its `;`. */
  readonly parseRules?: readonly ParseRule[]
  /** Rules reading markup in text (lines.ts): `{Na^+}` in prose. */
  readonly textRules?: readonly TextRule[]
  /** Rules tidying a statement of it, a kind of line, when a sheet is formatted (format.ts): a calculation's series, its shared unit written once. */
  readonly formatRules?: readonly FormatRule[]
}

/** What any kind declares: its name (its owner's id first: `chem.species`, made with ownedKinds), what it is, what it builds on, and its rules. */
interface KindDeclared extends KindRules {
  readonly kind: string
  readonly describes: string
  /** The kind it builds on, of the same sort, the core's or a required module's (TOKENS.md, "Asking an owner"): vectors' `list`. */
  readonly base?: string
}

/** A kind of token, as declared. */
export interface TokenKindDeclared extends KindDeclared {
  readonly category: TokenCategory
  /** What it is among the sorts of thing a sheet says, if it's one (registry.ts TOKEN_ROLE): a species is a formula. */
  readonly role?: TokenRole
}

/** How a kind of line is told among a context's lines, and read (grammar.ts LineSyntax): `@chem.species {`, a reaction. */
export type LineTold = Omit<LineSyntax, 'kind'>

/** A context whose lines are each of a kind when nothing else is told (grammar.ts ContextInfo): an `@formula { }` block's, each a formula. */
export type ContextFilled = Omit<ContextInfo, 'lineKind'>

/** A kind of node, as declared. */
export interface NodeKindDeclared extends KindDeclared {
  /** Whether it's a value, which a unit after makes a quantity, as a number is: vectors' `<3.0, 4.0> N`. */
  readonly value?: boolean
  /** If it's a kind of line: how it's told among the lines of the contexts it can be in, and read. */
  readonly line?: LineTold
  /** If it's a kind of line: the context whose lines are each one, when nothing else is told (a block's entries). */
  readonly fills?: ContextFilled
}

/** What a kind holds, whichever sort it is. */
abstract class KindPart implements KindRules {
  readonly kind: string
  readonly describes: string
  readonly base?: string
  readonly lexRules: readonly LexRule[]
  readonly parseRules: readonly ParseRule[]
  readonly textRules: readonly TextRule[]
  readonly formatRules: readonly FormatRule[]

  constructor(declared: KindDeclared) {
    this.kind = declared.kind
    this.describes = declared.describes
    this.base = declared.base
    this.lexRules = declared.lexRules ?? []
    this.parseRules = declared.parseRules ?? []
    this.textRules = declared.textRules ?? []
    this.formatRules = declared.formatRules ?? []
  }
}

/** A module's kind of token: `chem.species`, read by its lexer rule from `{H2O}`. */
export class TokenKind extends KindPart {
  readonly category: TokenCategory
  readonly role?: TokenRole

  constructor(declared: TokenKindDeclared) {
    super(declared)
    this.category = declared.category
    this.role = declared.role
  }
}

/**
 * A module's kind of node: `vectors.vector`, made by its lexer rule from
 * `<3.0, 4.0>`; or a kind of line, told by how it's written (`@chem.species {`)
 * or by the context it's in (a species' name in that block).
 */
export class NodeKind extends KindPart {
  readonly value: boolean
  readonly line?: LineTold
  readonly fills?: ContextFilled

  constructor(declared: NodeKindDeclared) {
    super(declared)
    this.value = declared.value ?? false
    this.line = declared.line
    this.fills = declared.fills
  }
}

/**
 * A module's rules for a kind it doesn't own, the core's or a required
 * module's, and what they add to it: the series' `...`, a delimiter read as
 * one token; a unit after a list's `]`, shared by its values.
 */
export class KindExtension implements KindRules {
  readonly kind: string
  readonly describes: string
  readonly lexRules: readonly LexRule[]
  readonly parseRules: readonly ParseRule[]
  readonly textRules: readonly TextRule[]
  readonly formatRules: readonly FormatRule[]

  constructor(declared: KindRules & { readonly kind: string; readonly describes: string }) {
    this.kind = declared.kind
    this.describes = declared.describes
    this.lexRules = declared.lexRules ?? []
    this.parseRules = declared.parseRules ?? []
    this.textRules = declared.textRules ?? []
    this.formatRules = declared.formatRules ?? []
  }
}

/** A part of a module's that's about the tree: a kind of its own, or its rules for another's. */
export type TreePart = TokenKind | NodeKind | KindExtension

/** Whether a kind of the same sort as a part's is declared: a token kind's base is a token kind, a node kind's a node kind. */
const isSameSort = (part: TokenKind | NodeKind, kind: string) => (part instanceof TokenKind ? isTokenKind(kind) : isNodeKind(kind))

/**
 * Declare a module's parts about the tree, in order: each kind with what it is
 * (its base, its role, whether it's a value; a kind of line, how it's told and
 * the context it fills, its lines offered in the order the parts list them),
 * then its rules, tried in the
 * order the parts list them; an extension's rules, for a kind declared already
 * by another owner.
 */
export function declareTreeParts(owner: string, parts: readonly TreePart[]): void {
  for (const part of parts) {
    if (part instanceof KindExtension) {
      if (!isNodeKind(part.kind) && !isTokenKind(part.kind)) throw new Error(`${owner} extends the kind "${part.kind}", which isn't declared.`)
      if (ownerOf(part.kind) === owner) throw new Error(`${owner} extends its own kind "${part.kind}": its rules belong to the kind itself.`)
      declareExtension(owner, part.kind, part.describes)
    } else {
      if (part.base !== undefined && !isSameSort(part, part.base)) throw new Error(`${owner}'s kind "${part.kind}" builds on "${part.base}", which isn't a declared kind of its sort.`)
      if (part instanceof TokenKind) {
        declareTokenKinds(owner, { [part.kind]: { describes: part.describes, category: part.category } }, part.base)
        if (part.role) declareTokenRoles({ [part.kind]: part.role })
      } else {
        declareNodeKinds(owner, { [part.kind]: part.describes }, part.base)
        if (part.value) declareValueKinds([part.kind])
        if (part.fills) {
          const { name, ...fills } = part.fills
          declareContexts([{ name, lineKind: part.kind, ...fills }])
        }
        if (part.line) declareLineSyntaxes(owner, [{ ...part.line, kind: part.kind }])
      }
    }
    if (part.lexRules.length) declareLexRules(owner, part.lexRules, part.kind)
    if (part.parseRules.length) declareParseRules(owner, part.parseRules, part.kind)
    if (part.textRules.length) declareTextRules(owner, part.textRules, part.kind)
    if (part.formatRules.length) declareFormatRules(owner, part.formatRules, part.kind)
  }
}
