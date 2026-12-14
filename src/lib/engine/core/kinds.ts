/**
 * A module's kinds of token and node, and its rules for a kind it doesn't own,
 * as the parts it lists (EngineModule.parts): the tree's (tree/kinds.ts: what a
 * kind is and the rules that make it), with what the engine asks of a part of
 * that kind (TOKENS.md, "Asking an owner"). Each answer is given `base`: what
 * the kind's base would answer (an extension's, what the kind's owner would),
 * so a kind answers only where it differs; saying nothing is answering as
 * `base` does.
 */
import {
  KindExtension as TreeKindExtension, NodeKind as TreeNodeKind, TokenKind as TreeTokenKind,
} from '../../tree/kinds.ts'
import type { WriteAt, Written } from './writer.ts'
import type { BuildAt, Built } from './builder.ts'
import type { Shown } from './module.ts'

/** A token in a sheet's text as it's drawn in its place, and what's wrong if it can't be (the text then the token as typed). */
export interface Typeset {
  readonly text: string
  readonly error?: string
}

/** What the engine asks of a kind about one of its parts. */
export interface KindAnswers {
  /** How the part is written as the maths library reads it (writer.ts): `<3.0, 4.0>` → VECTOR_FUNCTION(3.0, 4.0). */
  write(at: WriteAt, base: () => Written): Written
  /** How the part is built as the maths library's node (builder.ts): `<3.0, 4.0>` → a call of VECTOR_FUNCTION with 3.0 and 4.0. */
  build(at: BuildAt, base: () => Built): Built
  /**
   * A token of the kind in a sheet's text (prose, a heading, a title, a
   * table's cell), as the sheet has it, read as the sheet's text is: a
   * citation, `@cite[1]`, as `(Smith, 2020)`, from the sheet's references
   * wherever they're written; a formula, `{Na^+}`, as inline maths (a
   * species the sheet names by its name, as the line `shown` on says).
   * Undefined: as typed.
   */
  typeset(typed: string, base: () => Typeset | undefined, shown: Shown): Typeset | undefined
}

/** A module's kind of token: `chem.species`, read from `{H2O}`, and written as the species a value is of. */
export class TokenKind extends TreeTokenKind implements KindAnswers {
  write(_at: WriteAt, base: () => Written): Written {
    return base()
  }

  build(_at: BuildAt, base: () => Built): Built {
    return base()
  }

  typeset(_typed: string, base: () => Typeset | undefined, _shown: Shown): Typeset | undefined {
    return base()
  }
}

/** A module's kind of node: `vectors.vector`, read from `<3.0, 4.0>`, and written as a vector. */
export class NodeKind extends TreeNodeKind implements KindAnswers {
  write(_at: WriteAt, base: () => Written): Written {
    return base()
  }

  build(_at: BuildAt, base: () => Built): Built {
    return base()
  }

  typeset(_typed: string, base: () => Typeset | undefined, _shown: Shown): Typeset | undefined {
    return base()
  }
}

/**
 * A module's rules for a kind it doesn't own, and its answers for that kind's
 * parts where they're its case: asked before the kind's owner, whose answer is
 * its `base` (a quantity of a species, written by chemistry; any other, the core's way).
 */
export class KindExtension extends TreeKindExtension implements KindAnswers {
  write(_at: WriteAt, base: () => Written): Written {
    return base()
  }

  build(_at: BuildAt, base: () => Built): Built {
    return base()
  }

  typeset(_typed: string, base: () => Typeset | undefined, _shown: Shown): Typeset | undefined {
    return base()
  }
}

/** A module's part about kinds: a kind of its own, or what it adds to another's. */
export type KindPart = TokenKind | NodeKind | KindExtension
