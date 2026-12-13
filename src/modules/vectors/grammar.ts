/**
 * The vectors module's part of a sheet's tree: a vector typed `<3.0, 4.0> N`,
 * read as a node holding its values; and how that node is written for mathjs.
 */
import {
  builtinOpening, isToken, lexExpression, type LexRule, type ModulePart, NODE_KIND, node, NodeKind, type Part, regex, token, type WriteAt, type Written,
  TOKEN_KIND, ownedKinds, type BuildAt, type Built, buildExpr, piecesOf, readExpression, SEPARATOR,
} from '../../lib/plugin.ts'
import { ANGLE_BRACKETS, VECTOR_CALL, VECTOR_FUNCTION } from './syntax.ts'
import { vectorEnd } from './literals.ts'

/** The vectors module's id (EngineModule.id): its kinds are `vectors.…`. */
export const VECTORS_ID = 'vectors'

/** The vectors module's kinds of node. */
export const VECTOR_NODE = ownedKinds(VECTORS_ID, {
  /** `<3.0, 4.0>`: a vector's values in angle brackets (with a unit after it, it's in a quantity). */
  vector: 'vector',
})

const ANGLE = ANGLE_BRACKETS

const VECTOR_RULE: LexRule = {
  describes: 'a vector, <3.0, 4.0>, where a value can start (otherwise < is a comparison); a value, so a unit after it makes a quantity',
  read: (pos, state, span) => {
    if (state.text[pos] !== ANGLE.open) return undefined
    const end = vectorEnd(state.text, pos)
    if (end < 0 || end >= state.end) return undefined
    const vector = node(VECTOR_NODE.vector, [
      token(TOKEN_KIND.delimiter, ANGLE.open), ...span(pos + 1, end), token(TOKEN_KIND.delimiter, ANGLE.close),
    ])
    return { parts: [vector], length: end + 1 - pos }
  },
}

/** Whether parts hold a vector `<…>`, at any depth. */
const holdsVector = (parts: readonly Part[]): boolean =>
  parts.some((p) => !isToken(p) && (p.kind === VECTOR_NODE.vector || holdsVector(p.parts)))

/** A call to `@vector`, as typed: `@vector(`. */
const VECTOR_CALL_OPENING = regex(builtinOpening(VECTOR_CALL))

/** Whether some text has a vector written `<…>` or `@vector(…)` in it. */
export const hasVector = (src: string) => holdsVector(lexExpression(src)) || VECTOR_CALL_OPENING.test(src)

/**
 * A vector: read by its rule from `<3.0, 4.0>`, a list's values, and a value
 * (with a unit after it, `<3.0, 4.0> N`, a quantity).
 */
class VectorNode extends NodeKind {
  constructor() {
    super({ kind: VECTOR_NODE.vector, describes: 'A vector’s values in angle brackets: <3.0, 4.0>', base: NODE_KIND.list, value: true, lexRules: [VECTOR_RULE] })
  }

  /** As mathjs reads it: `<3.0, 4.0>` → VECTOR_FUNCTION(3.0, 4.0) (core/writer.ts). */
  override write({ part, write }: WriteAt, base: () => Written): Written {
    return isToken(part) ? base() : { text: `${VECTOR_FUNCTION}(${write(part.parts.slice(1, -1))})` }
  }

  /** As a call of VECTOR_FUNCTION with its values, each read as an expression (a vector's inside isn't read with the line). */
  override build({ part, build }: BuildAt, base: () => Built): Built {
    if (isToken(part)) return base()
    const values = piecesOf(part.parts.slice(1, -1), SEPARATOR)
    return { expr: buildExpr.call(VECTOR_FUNCTION, values.map((v) => build(readExpression(v)))) }
  }
}

/** The vectors module's kind of node: a vector. */
export const VECTOR_PARTS: readonly ModulePart[] = [new VectorNode()]
