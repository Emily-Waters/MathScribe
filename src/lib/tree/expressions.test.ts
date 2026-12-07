/**
 * An expression's structure (expressions.ts): what applies to what, as mathjs
 * reads it, each node the run of parts it was read from, so the text is unchanged.
 */
import { describe, expect, it } from 'vitest'
import { readExpression } from './expressions.ts'
import { lexExpression } from './lexer.ts'
import { encode, statementNodeOf, textOf } from './codec.ts'
import { NODE_KIND, TOKEN_KIND, isToken, type Part } from './nodes.ts'
import { ASSIGN, KEYWORD, ROW_SEPARATOR, SEPARATOR, UNCERTAINTY_WORDS } from '../syntax.ts'
import { isParen, parse, transform, exprText, type Expr } from '../maths/library/index.ts'
import { corpus } from '../../test/sheets.ts'
import { report, sideBySide, statementUnits } from '../../test/sideBySide.ts'
// (The engine installs its modules as it loads: their lex rules are then the lexer's.)
import '../engine/index.ts'

/** Tokens that only lay an expression out. */
const LAYOUT: ReadonlySet<string> = new Set([TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.indent, TOKEN_KIND.comment, TOKEN_KIND.note])

/** Parts as a short shape: each node as kind(…), each token its text, layout left out. */
const shape = (parts: readonly Part[]): string => parts.flatMap((p) => {
  if (isToken(p)) return LAYOUT.has(p.t) ? [] : [p.text]
  return [`${p.kind}(${shape(p.parts)})`]
}).join(' ')

/** An expression's text, read: its shape. */
const read = (text: string) => shape(readExpression(lexExpression(text)))

describe('an expression read into nodes', () => {
  it('binds operators as mathjs does: a product tighter than a sum, each level to the left', () => {
    expect(read('a + b * c')).toBe('binary(a + binary(b * c))')
    expect(read('a - b - c')).toBe('binary(binary(a - b) - c)')
    expect(read('v to km/h')).toBe('binary(v to km/h)')
  })

  it('reads a product written without an operator, tighter than one with', () => {
    expect(read('a b * c')).toBe('binary(binary(a b) * c)')
    expect(read('2 (x + 1)')).toBe('binary(2 group(( binary(x + 1) )))')
    // (A constant over a constant before a name is that fraction times it; a number kept as typed isn't a constant to mathjs.)
    expect(read('1/2 x')).toBe('binary(binary(1 / 2) x)')
    expect(read('1.0/2.0 x')).toBe('binary(1.0 / binary(2.0 x))')
    // (Letters touching a number, a token each to the lexer, are one name: 32 times pi.)
    expect(read('(32pi)^2')).toBe('binary(group(( binary(32 p i) )) ^ 2)')
  })

  it('reads powers to the right, a sign before a term looser than a power, and one in an exponent', () => {
    expect(read('a^b^c')).toBe('binary(a ^ binary(b ^ c))')
    expect(read('-2^2')).toBe('prefix(- binary(2 ^ 2))')
    expect(read('2^-3')).toBe('binary(2 ^ prefix(- 3))')
    expect(read('5! + A\'')).toBe('binary(postfix(5 !) + postfix(A \'))')
  })

  it('reads what’s picked from a term: an index, a range in it, a member', () => {
    expect(read('t[2] + t[1:3]')).toBe('binary(index(t [ 2 ]) + index(t [ range(1 : 3) ]))')
    expect(read('t[2:]')).toBe('index(t [ range(2 :) ])')
    expect(read('t.avg * 2')).toBe('binary(member(t . avg) * 2)')
  })

  it('reads a conditional, a comparison in it, and a range’s colon apart from its own', () => {
    expect(read('x > 0 ? x : 0')).toBe('conditional(binary(x > 0) ? x : 0)')
    expect(read('a < b < c')).toBe('binary(a < b < c)')
    expect(read('c ? t[1:2] : 0')).toBe('conditional(c ? index(t [ range(1 : 2) ]) : 0)')
  })

  it('reads a call’s arguments inside it, and groups and lists', () => {
    expect(read('f(x + 1, 2 y)')).toBe('call(f ( binary(x + 1) , binary(2 y) ))')
    expect(read('[1, 2 + 3]')).toBe('list([ 1 , binary(2 + 3) ])')
    // (A call's own commas split its arguments; one in a group or a list inside an argument is that bracket's.)
    expect(read('max([1, 2], 3)')).toBe('call(max ( list([ 1 , 2 ]) , 3 ))')
    expect(read('f((a, b), c)')).toBe('call(f ( group(( a , b )) , c ))')
  })

  it('reads MathScribe’s own: delta and what it’s of, and a value and its uncertainty', () => {
    expect(read(`${UNCERTAINTY_WORDS[0]} x / x`)).toBe('binary(delta(delta x) / x)')
    expect(read(`2.0 kg ${KEYWORD.pm} 0.1 kg`)).toBe('uncertainty(quantity(2.0 kg) pm quantity(0.1 kg))')
    // (An equation, in @solve's arguments: its = looser than anything.)
    expect(read('@solve(v^2 = 2 a d, d)')).toBe('call(@solve ( binary(binary(v ^ 2) = binary(binary(2 a) d)) , d ))')
  })

  it('keeps what fits nowhere, and marks a term that’s missing', () => {
    expect(read('2 +')).toBe('binary(2 + missing())')
    expect(read('a + b)')).toBe('binary(a + b) error())')
    expect(read('(a + b')).toBe('group(( binary(a + b))')
  })

  it('is read into the tree: each statement that says one, its name and = kept before it, half-typed too', () => {
    const statement = (text: string) => shape(statementNodeOf(encode(text).body[0]).parts)
    expect(statement('m:3 = 2.0 kg * g')).toBe('assigned(m : 3) = binary(quantity(2.0 kg) * g)')
    expect(statement('m = 2.0 kg +')).toBe('assigned(m) = binary(quantity(2.0 kg) + missing())')
    expect(statement('f(x) = x^2')).toBe('functionHead(call(f ( x ))) = binary(x ^ 2)')
    // (Prose isn't an expression.)
    expect(statement('> a + b')).not.toContain('binary')
  })

  it('gives back every expression in every sheet exactly', () => {
    for (const sheet of corpus()) {
      for (const { unit } of statementUnits(sheet)) {
        const parts = lexExpression(unit.noted?.body ?? unit.text)
        expect(readExpression(parts).map(textOf).join('')).toBe(parts.map(textOf).join(''))
      }
    }
  })
})

// ---------------------------------------------------------------------------
// Side by side with mathjs: the structure read here is the one mathjs reads.
// ---------------------------------------------------------------------------

/** Kinds of node that are one operator applied: bracketed, to check where they start and end. */
const BRACKETED: ReadonlySet<string> = new Set([NODE_KIND.binary, NODE_KIND.prefix, NODE_KIND.postfix, NODE_KIND.conditional, NODE_KIND.range, NODE_KIND.uncertainty])

/** The core's kinds of token and node: anything else is a module's, a term of its own (a vector, a formula, a call's settings). */
const CORE_TOKENS: ReadonlySet<string> = new Set(Object.values(TOKEN_KIND))
const CORE_NODES: ReadonlySet<string> = new Set(Object.values(NODE_KIND))

/** A module's term, written as a name for mathjs: the grammar reads it as one term, and mathjs has no reading of its notation. */
const MODULE_TERM = 'module__term'

/**
 * Parts written as mathjs reads them, as the engine writes them for it in the
 * ways that matter to how it parses (a number kept as typed a call, a quantity in
 * brackets, an `@` name and `delta x` one name each, a module's term a name); and
 * MathScribe's own as mathjs's nearest: `pm` as its loosest operator, `or`, an
 * equation's `=` as `==`, a call's `;` (before its settings) as `,`. With
 * `bracketed`, each node that's an operator applied in brackets of its own.
 */
function written(parts: readonly Part[], bracketed: boolean, inCall = false): string {
  let out = ''
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]
    if (isToken(p)) {
      if (LAYOUT.has(p.t)) out += p.t === TOKEN_KIND.space || p.t === TOKEN_KIND.eol || p.t === TOKEN_KIND.indent ? ' ' : ''
      else if (!CORE_TOKENS.has(p.t)) out += MODULE_TERM
      else if (p.t === TOKEN_KIND.number) out += String(Number(p.text)) === p.text ? p.text : `lit("${p.text}")`
      // (An `@` name, a constant's precision too, `@G:5`, as one name.)
      else if (p.t === TOKEN_KIND.builtin) out += `builtin__${p.text.slice(1).split('.').join('__').split(':').join('__')}`
      else if (p.t === TOKEN_KIND.unit) out += 'unit("u")'
      else if (p.t === TOKEN_KIND.keyword && p.text === KEYWORD.pm) out += ' or '
      else if (p.t === TOKEN_KIND.delimiter && p.text === ASSIGN) out += ' == '
      else if (inCall && p.t === TOKEN_KIND.delimiter && p.text === ROW_SEPARATOR) out += SEPARATOR
      // (`delta x`, flat: one name, the layout after `delta` left out.)
      else if (p.t === TOKEN_KIND.keyword && (UNCERTAINTY_WORDS as readonly string[]).includes(p.text)) {
        out += 'delta__'
        while (i + 1 < parts.length && isToken(parts[i + 1]) && LAYOUT.has((parts[i + 1] as { t: string }).t)) i++
      } else out += p.text
      continue
    }
    if (!CORE_NODES.has(p.kind)) out += MODULE_TERM
    else if (p.kind === NODE_KIND.quantity) {
      const [number] = p.parts
      out += `(${written([number], bracketed)} * unit("u"))`
    } else if (p.kind === NODE_KIND.delta) {
      out += `delta__${written(p.parts.slice(1).filter((q) => !(isToken(q) && LAYOUT.has(q.t))), bracketed)}`
    } else {
      const call = p.kind === NODE_KIND.call || p.kind === NODE_KIND.openCall
      const inside = written(p.parts, bracketed, call || (inCall && p.kind !== NODE_KIND.list))
      out += bracketed && BRACKETED.has(p.kind) ? `(${inside})` : inside
    }
  }
  return out
}

/** An expression with its brackets left out, at every depth (a bracket's content is looked into too). */
const unbracketed = (expr: Expr): Expr => transform(expr, (n) => (isParen(n) ? unbracketed(n.content) : n))

/** Marks a text mathjs can't read (where it says so moves with the brackets added, so only that it can't is compared). */
const UNREADABLE = '!'

/** How mathjs reads a text, with its brackets left out; or that it can't. */
function mathjsReads(text: string): string {
  try {
    return exprText(unbracketed(parse(text)))
  } catch {
    return UNREADABLE
  }
}

/** The kinds of statement that work an expression out: a calculation, a constant, a function's block's return line. */
const WORKED_OUT: ReadonlySet<string> = new Set([NODE_KIND.calc, NODE_KIND.constantLine, NODE_KIND.functionReturn])

/** The parts of what a statement works out: after its `=`, if it assigns a name. */
function workedOut(text: string): Part[][] {
  const parts = [...lexExpression(text)]
  const assign = parts.findIndex((p) => isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === ASSIGN)
  return [assign >= 0 ? parts.slice(assign + 1) : parts]
}

describe('an expression read as mathjs reads it', () => {
  it('has the structure mathjs has, for every expression in every sheet', () => {
    const differences = sideBySide({
      units: (sheet) => statementUnits(sheet).filter(({ unit }) => WORKED_OUT.has(unit.kind)),
      // (The structure is mathjs's own if bracketing each operator applied changes nothing it reads.)
      old: (s) => workedOut(s.noted?.body ?? s.text).map((parts) => mathjsReads(written(parts, false))),
      new: (s) => workedOut(s.noted?.body ?? s.text).map((parts) => mathjsReads(written(readExpression(parts), true))),
    })
    expect(report(differences)).toBe('')
  })

  it('checks most of them: mathjs reads them as written for it, not just fails to on both sides', () => {
    const expressions = corpus().flatMap((sheet) => statementUnits(sheet).filter(({ unit }) => WORKED_OUT.has(unit.kind)))
      .flatMap(({ unit }) => workedOut(unit.noted?.body ?? unit.text))
    const readable = expressions.filter((parts) => mathjsReads(written(parts, false)) !== UNREADABLE)
    expect(readable.length / expressions.length).toBeGreaterThan(MOSTLY)
  })
})

/** How much of the corpus the check against mathjs must read, at least (the rest, a module's notation mathjs has no reading of, is checked by the shapes above). */
const MOSTLY = 0.9
