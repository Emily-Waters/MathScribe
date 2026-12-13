/** The expression lexer: what an expression says, as tokens and nodes (and nothing lost). */
import { describe, expect, it } from 'vitest'
import { builtinName, builtinPath, builtinPrecision, isToken, NODE_KIND, TOKEN_KIND, type Part, type SyntaxNode } from './nodes.ts'
import { encode, statementNodeOf, textOf } from './codec.ts'
import { statementOf } from './statements.ts'
import { declaredLexRules, declaredParseRules, lexExpression, LEXER_CORE } from './lexer.ts'
import { inUnit, tokensOf } from './tokens.ts'
import { symbolsIn } from '../engine/core/memberAccess.ts'
import { VECTOR_NODE } from '../../modules/vectors/grammar.ts'
import { VECTORS_ID } from '../../modules/vectors/grammar.ts'
import { SERIES_ID, SERIES_TOKEN } from '../../modules/series/grammar.ts'
import { CHEM_ID, CHEM_TOKEN } from '../../modules/chemistry/grammar.ts'
// (Installs the modules, whose rules the lexer reads by.)
import '../engine/index.ts'

/** Parts as a short line to compare: `kind:text` for a token, `kind(…)` for a node, `unit:text` for a unit and `builtin:text` for an `@` name (their atoms: below); spaces left out. */
const WHOLE: ReadonlySet<string> = new Set([NODE_KIND.unit, NODE_KIND.builtin])

const shape = (parts: readonly Part[]): string =>
  parts
    .filter((p) => !(isToken(p) && p.t === TOKEN_KIND.space))
    // (A unit, and an `@` name, shown whole: their atoms have tests of their own.)
    .map((p) => (isToken(p) ? `${p.t}:${p.text}` : WHOLE.has(p.kind) ? `${p.kind}:${textOf(p)}` : `${p.kind}(${shape(p.parts)})`))
    .join(' ')

const lexed = (text: string) => shape(lexExpression(text))

describe('the expression lexer', () => {
  it('reads names, numbers and mathjs’s delimiters', () => {
    expect(lexed('F = m * a')).toBe(
      `${TOKEN_KIND.word}:F ${TOKEN_KIND.delimiter}:= ${TOKEN_KIND.word}:m ${TOKEN_KIND.delimiter}:* ${TOKEN_KIND.word}:a`,
    )
    expect(lexed('x^2 >= 1.5e-3')).toBe(
      `${TOKEN_KIND.word}:x ${TOKEN_KIND.delimiter}:^ ${TOKEN_KIND.number}:2 ${TOKEN_KIND.delimiter}:>= ${TOKEN_KIND.number}:1.5e-3`,
    )
  })

  it('reads a number with a unit after it as a quantity', () => {
    expect(lexed('2.0 kg')).toBe(`${NODE_KIND.quantity}(${TOKEN_KIND.number}:2.0 ${NODE_KIND.unit}:kg)`)
    expect(lexed('9.81 m/s^2')).toBe(
      `${NODE_KIND.quantity}(${TOKEN_KIND.number}:9.81 ${NODE_KIND.unit}:m/s^2)`,
    )
  })

  it('reads a unit after `to`, and after `:` on the left of the `=`', () => {
    expect(lexed('v to km/h')).toBe(`${TOKEN_KIND.word}:v ${TOKEN_KIND.keyword}:to ${NODE_KIND.unit}:km/h`)
    expect(lexed('v:km/h = d / t')).toBe(
      `${TOKEN_KIND.word}:v ${TOKEN_KIND.delimiter}:: ${NODE_KIND.unit}:km/h ${TOKEN_KIND.delimiter}:= ${TOKEN_KIND.word}:d ${TOKEN_KIND.delimiter}:/ ${TOKEN_KIND.word}:t`,
    )
  })

  it('reads units joined by spaces after `to` as one, as mathjs does, ending at a keyword; not after a number', () => {
    expect(lexed('tau to N m')).toBe(`${TOKEN_KIND.word}:tau ${TOKEN_KIND.keyword}:to ${NODE_KIND.unit}:N m`)
    expect(lexed('c to J mol^-1 K^-1')).toBe(`${TOKEN_KIND.word}:c ${TOKEN_KIND.keyword}:to ${NODE_KIND.unit}:J mol^-1 K^-1`)
    expect(lexed('x to m in cm')).toBe(`${TOKEN_KIND.word}:x ${TOKEN_KIND.keyword}:to ${NODE_KIND.unit}:m ${TOKEN_KIND.keyword}:in ${TOKEN_KIND.word}:cm`)
    expect(lexed('5.0 m v')).toBe(`${NODE_KIND.quantity}(${TOKEN_KIND.number}:5.0 ${NODE_KIND.unit}:m) ${TOKEN_KIND.word}:v`)
  })

  it('reads a group of units in brackets after a joiner as part of the unit, after a number or `to`', () => {
    expect(lexed('4.18 J/(g*celsius)')).toBe(`${NODE_KIND.quantity}(${TOKEN_KIND.number}:4.18 ${NODE_KIND.unit}:J/(g*celsius))`)
    expect(lexed('8.31 J/(mol K)^2')).toBe(`${NODE_KIND.quantity}(${TOKEN_KIND.number}:8.31 ${NODE_KIND.unit}:J/(mol K)^2)`)
    expect(lexed('c to J/(mol*(K))')).toBe(`${TOKEN_KIND.word}:c ${TOKEN_KIND.keyword}:to ${NODE_KIND.unit}:J/(mol*(K))`)
  })

  it('leaves a group with anything but units in it, or one left open, as maths', () => {
    for (const line of ['5 m/(2 s)', '5 m/(t_1 - t_0)', '5 m/(s', '5 m/()']) {
      expect(lexed(line), line).toContain(`${NODE_KIND.quantity}(${TOKEN_KIND.number}:5 ${NODE_KIND.unit}:m) `)
    }
    expect(lexed('5 m/(s) + (x)')).toContain(`${NODE_KIND.unit}:m/(s)) `)
  })

  it('reads a call as a node: its name, its brackets and what is between them', () => {
    expect(lexed('sqrt(x + 1)')).toBe(
      `${NODE_KIND.call}(${TOKEN_KIND.word}:sqrt ${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.word}:x ${TOKEN_KIND.delimiter}:+ ${TOKEN_KIND.number}:1 ${TOKEN_KIND.delimiter}:))`,
    )
    // (Unclosed, its arguments run to the end: an open call.)
    expect(lexed('f(g(x), 2')).toBe(
      `${NODE_KIND.openCall}(${TOKEN_KIND.word}:f ${TOKEN_KIND.delimiter}:( ${NODE_KIND.call}(${TOKEN_KIND.word}:g ${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.word}:x ${TOKEN_KIND.delimiter}:)) ${TOKEN_KIND.delimiter}:, ${TOKEN_KIND.number}:2)`,
    )
  })

  it('reads a unit as a node of its atoms: words, powers and the marks between them', () => {
    const [quantity] = lexExpression('2.0 J/(mol K)^2')
    const unit = !isToken(quantity) ? quantity.parts.at(-1)! : quantity
    expect(!isToken(unit) && shape(unit.parts)).toBe([
      `${TOKEN_KIND.word}:J`, `${TOKEN_KIND.delimiter}:/`, `${TOKEN_KIND.delimiter}:(`, `${TOKEN_KIND.word}:mol`, `${TOKEN_KIND.word}:K`,
      `${TOKEN_KIND.delimiter}:)`, `${TOKEN_KIND.delimiter}:^`, `${TOKEN_KIND.number}:2`,
    ].join(' '))
  })

  it('reads a name and a unit’s word as the same kind of token, told apart by the node they’re in', () => {
    const words = tokensOf(lexExpression('F = 5 m * m')).filter(({ token }) => token.t === TOKEN_KIND.word)
    expect(words.map((w) => [w.token.text, inUnit(w)])).toEqual([['F', false], ['m', true], ['m', false]])
    // (So the names a line uses leave a unit's out.)
    expect(symbolsIn('F = 5 m * m')).toEqual(['F', 'm'])
  })

  it('closes a call at its own bracket, not at one inside a token', () => {
    // (The species' `(` is its own: the `)` after it is the call's.)
    expect(lexed('@chem.substance({Ca(OH2})')).toBe(
      `${NODE_KIND.call}(${NODE_KIND.builtin}:@chem.substance ${TOKEN_KIND.delimiter}:( ${CHEM_TOKEN.species}:{Ca(OH2} ${TOKEN_KIND.delimiter}:))`,
    )
  })

  it('reads an @ function as a call, and an @ constant with its precision', () => {
    expect(lexed('@a_0:4')).toBe(`${NODE_KIND.builtin}:@a_0:4`)
    // (Its atoms: the `@`, its names and dots, and its precision, a node of its own.)
    const [constant] = lexExpression('@chem.mm.Na:4') as SyntaxNode[]
    expect(constant.parts.map((p) => (isToken(p) ? `${p.t}:${p.text}` : `${p.kind}(${shape(p.parts)})`))).toEqual([
      `${TOKEN_KIND.sigil}:@`, `${TOKEN_KIND.word}:chem`, `${TOKEN_KIND.delimiter}:.`, `${TOKEN_KIND.word}:mm`, `${TOKEN_KIND.delimiter}:.`, `${TOKEN_KIND.word}:Na`,
      `${NODE_KIND.precision}(${TOKEN_KIND.delimiter}:: ${TOKEN_KIND.number}:4)`,
    ])
    expect([builtinPath(constant), builtinName(constant), builtinPrecision(constant)]).toEqual([['chem', 'mm', 'Na'], '@chem.mm.Na', ':4'])
    // (Its words aren't names: `@g` isn't the sheet's g.)
    expect(symbolsIn('x = @g * g')).toEqual(['x', 'g'])
    expect(lexed('@tuple(r:3, theta:deg) = p')).toBe(
      `${NODE_KIND.call}(${NODE_KIND.builtin}:@tuple ${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.word}:r ${TOKEN_KIND.delimiter}:: ${TOKEN_KIND.number}:3 ${TOKEN_KIND.delimiter}:, ${TOKEN_KIND.word}:theta ${TOKEN_KIND.delimiter}:: ${NODE_KIND.unit}:deg ${TOKEN_KIND.delimiter}:)) ${TOKEN_KIND.delimiter}:= ${TOKEN_KIND.word}:p`,
    )
  })

  it('reads keywords, strings and what it doesn’t know (± is shown, never written: pm)', () => {
    expect(lexed('a mod b')).toBe(`${TOKEN_KIND.word}:a ${TOKEN_KIND.keyword}:mod ${TOKEN_KIND.word}:b`)
    expect(lexed('x pm 1')).toBe(`${TOKEN_KIND.word}:x ${TOKEN_KIND.keyword}:pm ${TOKEN_KIND.number}:1`)
    // (Straight after a number too: a keyword isn't a unit there, though mathjs has `pm`, picometres. After `*` it is one.)
    expect(lexed('0.120 pm 0.005')).toBe(`${TOKEN_KIND.number}:0.120 ${TOKEN_KIND.keyword}:pm ${TOKEN_KIND.number}:0.005`)
    expect(lexed('2 m*pm')).toBe(`${NODE_KIND.quantity}(${TOKEN_KIND.number}:2 ${NODE_KIND.unit}:m*pm)`)
    expect(lexed('x ± 1')).toBe(`${TOKEN_KIND.word}:x ${TOKEN_KIND.unknown}:± ${TOKEN_KIND.number}:1`)
    // (A label in quotes is a node: its quotes, its words, and the values in them.)
    expect(lexed('"hi there"')).toBe(`${NODE_KIND.string}(${TOKEN_KIND.delimiter}:" ${TOKEN_KIND.string}:hi there ${TOKEN_KIND.delimiter}:")`)
    // (Not closed, as it's typed: to the end, its values too.)
    expect(lexed('"in {{V')).toBe(
      `${NODE_KIND.openString}(${TOKEN_KIND.delimiter}:" ${TOKEN_KIND.string}:in  ${NODE_KIND.openValue}(${TOKEN_KIND.delimiter}:{{ ${TOKEN_KIND.word}:V))`)
    expect(lexed('"in {{V}}"')).toBe(
      `${NODE_KIND.string}(${TOKEN_KIND.delimiter}:" ${TOKEN_KIND.string}:in  ${NODE_KIND.value}(${TOKEN_KIND.delimiter}:{{ ${TOKEN_KIND.word}:V ${TOKEN_KIND.delimiter}:}}) ${TOKEN_KIND.delimiter}:")`)
    expect(lexed('x $ y')).toBe(`${TOKEN_KIND.word}:x ${TOKEN_KIND.unknown}:$ ${TOKEN_KIND.word}:y`)
  })

  describe('with the modules’ rules', () => {
    it('reads a vector as a node, and with a unit, as a quantity (vectors)', () => {
      expect(lexed('<3.0, 4.0> N')).toBe(
        `${NODE_KIND.quantity}(${VECTOR_NODE.vector}(${TOKEN_KIND.delimiter}:< ${TOKEN_KIND.number}:3.0 ${TOKEN_KIND.delimiter}:, ${TOKEN_KIND.number}:4.0 ${TOKEN_KIND.delimiter}:>) ${NODE_KIND.unit}:N)`,
      )
      // (Where no value can start, < is a comparison.)
      expect(lexed('a < b')).toBe(`${TOKEN_KIND.word}:a ${TOKEN_KIND.delimiter}:< ${TOKEN_KIND.word}:b`)
    })

    it('reads a species in braces as one token (chemistry)', () => {
      expect(lexed('M({H2O})')).toContain(`${CHEM_TOKEN.species}:{H2O}`)
    })

    it('reads the settings after a ; in a series call as one token (series)', () => {
      expect(lexed('@plot(t, x; fit linear, x from 0 to 2)')).toBe(
        `${NODE_KIND.call}(${NODE_KIND.builtin}:@plot ${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.word}:t ${TOKEN_KIND.delimiter}:, ${TOKEN_KIND.word}:x ${TOKEN_KIND.delimiter}:; ${SERIES_TOKEN.settings}:fit linear, x from 0 to 2 ${TOKEN_KIND.delimiter}:))`,
      )
      // (Anywhere else, ; is mathjs's.)
      expect(lexed('a = 1; b = 2')).not.toContain(SERIES_TOKEN.settings)
    })

    it('lists each rule with its owner, the modules’ before the core’s', () => {
      const owners = declaredLexRules().map((r) => r.owner)
      expect(owners).toContain(LEXER_CORE)
      expect(owners).toContain(VECTORS_ID)
      expect(owners.indexOf(LEXER_CORE)).toBeGreaterThan(owners.lastIndexOf(VECTORS_ID))
    })

    it('makes nodes by parse rules, the core’s (calls) first, then the modules’', () => {
      const owners = declaredParseRules().map((r) => r.owner)
      // (The core's two: units, then calls.)
      expect(owners.slice(0, 2)).toEqual([LEXER_CORE, LEXER_CORE])
      expect(owners).toContain(CHEM_ID)
      expect(owners).toContain(SERIES_ID)
      // (A species after a unit is part of its quantity, in a call's arguments too; one after anything else isn't.)
      expect(lexed('f(2.0 mol {EDTA})')).toBe(
        `${NODE_KIND.call}(${TOKEN_KIND.word}:f ${TOKEN_KIND.delimiter}:( ${NODE_KIND.quantity}(${TOKEN_KIND.number}:2.0 ${NODE_KIND.unit}:mol ${CHEM_TOKEN.species}:{EDTA}) ${TOKEN_KIND.delimiter}:))`,
      )
      expect(lexed('2 {EDTA}')).toBe(`${TOKEN_KIND.number}:2 ${CHEM_TOKEN.species}:{EDTA}`)
      // (A unit is made by a parse rule, before calls: one is never what's called, `g(x)` after a number is a call. A list's ] takes a unit, the series'; a member's doesn't.)
      expect(lexed('5 g(x)')).toBe(
        `${TOKEN_KIND.number}:5 ${NODE_KIND.call}(${TOKEN_KIND.word}:g ${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.word}:x ${TOKEN_KIND.delimiter}:))`,
      )
      expect(lexed('[1, 2] s')).toBe(
        `${TOKEN_KIND.delimiter}:[ ${TOKEN_KIND.number}:1 ${TOKEN_KIND.delimiter}:, ${TOKEN_KIND.number}:2 ${TOKEN_KIND.delimiter}:] ${NODE_KIND.unit}:s`,
      )
      expect(lexed('t[1] s')).toBe(`${TOKEN_KIND.word}:t ${TOKEN_KIND.delimiter}:[ ${TOKEN_KIND.number}:1 ${TOKEN_KIND.delimiter}:] ${TOKEN_KIND.word}:s`)
      // (A table's settings are found in its call, wherever the call is.)
      expect(lexed('x = f(@table(t; rows 2))')).toContain(`${SERIES_TOKEN.settings}:rows 2`)
      // (A bracketed value with its uncertainty and a unit after it is a quantity of its group, the species after the unit too;
      // without a unit, a call's brackets, or something else in them, it isn't.)
      expect(lexed('(-2.0 pm 5%) mol {EDTA} + 1')).toBe(
        `${NODE_KIND.quantity}(${NODE_KIND.group}(${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.delimiter}:- ${TOKEN_KIND.number}:2.0 ${TOKEN_KIND.keyword}:pm ${TOKEN_KIND.number}:5 `
          + `${TOKEN_KIND.delimiter}:% ${TOKEN_KIND.delimiter}:)) ${NODE_KIND.unit}:mol ${CHEM_TOKEN.species}:{EDTA}) ${TOKEN_KIND.delimiter}:+ ${TOKEN_KIND.number}:1`,
      )
      for (const text of ['(2.0 pm 0.1) + 1', 'f(2.0 pm 0.1) kg', '(x pm 0.1) kg', '(2.0 pm 0.1 + 1) kg']) expect(lexed(text)).not.toContain(NODE_KIND.quantity)
    })
  })

  it('reads a value in text as a node holding its expression (in $…$ maths too)', () => {
    const line = (text: string) => shape(statementNodeOf(encode(text).body[0]).parts)
    expect(line('> V is {{V:4 to mL}}, $x_{{1}}$.')).toBe(
      // (The shape's parts are joined with a space, after the text's own.)
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.text}:V is  ${NODE_KIND.value}(${TOKEN_KIND.delimiter}:{{ ${TOKEN_KIND.word}:V ${TOKEN_KIND.delimiter}:: ${TOKEN_KIND.number}:4 ${TOKEN_KIND.keyword}:to ${NODE_KIND.unit}:mL ${TOKEN_KIND.delimiter}:}}) ${TOKEN_KIND.text}:,  ${NODE_KIND.maths}(${TOKEN_KIND.delimiter}:$ ${TOKEN_KIND.tex}:x_ ${NODE_KIND.value}(${TOKEN_KIND.delimiter}:{{ ${TOKEN_KIND.number}:1 ${TOKEN_KIND.delimiter}:}}) ${TOKEN_KIND.delimiter}:$) ${TOKEN_KIND.text}:.`,
    )
    // (A formula in text is a module's markup: chemistry's. `$$` is just text, and so is `x_{max}`'s brace.)
    expect(line('> Add {Na^+} to x_{max} for $$5')).toBe(
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.text}:Add  ${CHEM_TOKEN.formula}:{Na^+} ${TOKEN_KIND.text}: to x ${TOKEN_KIND.subscript}:_{max} ${TOKEN_KIND.text}: for $$5`,
    )
    expect(line('## Run {{n}}')).toBe(
      `${TOKEN_KIND.marks}:## ${TOKEN_KIND.text}:Run  ${NODE_KIND.value}(${TOKEN_KIND.delimiter}:{{ ${TOKEN_KIND.word}:n ${TOKEN_KIND.delimiter}:}})`,
    )
  })

  it('reads text\'s markup as tokens: a run of emphasis marks, an escaped mark, a link as a node', () => {
    // (A line's own tokens, as the editor reads them: its statement pairs the marks, text.ts.)
    const line = (text: string) => shape(statementOf(encode(text).body[0]).lines[0].parts)
    expect(line('> **Bold** and \\*not\\* \\_x')).toBe(
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.emphasis}:** ${TOKEN_KIND.text}:Bold ${TOKEN_KIND.emphasis}:** ${TOKEN_KIND.text}: and  `
        + `${TOKEN_KIND.escape}:\\* ${TOKEN_KIND.text}:not ${TOKEN_KIND.escape}:\\* ${TOKEN_KIND.text}:  ${TOKEN_KIND.escape}:\\_ ${TOKEN_KIND.text}:x`,
    )
    expect(line('> See [the *data*](https://example.com/run1).')).toBe(
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.text}:See  ${NODE_KIND.link}(${TOKEN_KIND.delimiter}:[ ${TOKEN_KIND.text}:the  ${TOKEN_KIND.emphasis}:* `
        + `${TOKEN_KIND.text}:data ${TOKEN_KIND.emphasis}:* ${TOKEN_KIND.delimiter}:] ${TOKEN_KIND.delimiter}:( ${TOKEN_KIND.address}:https://example.com/run1 `
        + `${TOKEN_KIND.delimiter}:)) ${TOKEN_KIND.text}:.`,
    )
    // (Only a web or mail address makes a link, and a link's text is words: maths or a value in it makes none, as the outputs read it.)
    // (An address in words is a token of its own, shown as typed; here it ends at the space, its `)` with it.)
    expect(line('> [a](b) [$x$](https://a.b)')).toBe(
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.text}:[a](b) [ ${NODE_KIND.maths}(${TOKEN_KIND.delimiter}:$ ${TOKEN_KIND.tex}:x ${TOKEN_KIND.delimiter}:$) ${TOKEN_KIND.text}:]( ${TOKEN_KIND.address}:https://a.b)`,
    )
    // (A subscript in words after a letter or digit; none in an address, nor after `\\_`; a bold address's marks are its bold's.)
    expect(line('> 2p_z, \\_x, see **https://x.y/a_b** now')).toBe(
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.text}:2p ${TOKEN_KIND.subscript}:_z ${TOKEN_KIND.text}:,  ${TOKEN_KIND.escape}:\\_ ${TOKEN_KIND.text}:x, see  `
        + `${TOKEN_KIND.emphasis}:** ${TOKEN_KIND.address}:https://x.y/a_b ${TOKEN_KIND.emphasis}:** ${TOKEN_KIND.text}: now`,
    )
    // (`\\$` is a plain dollar: no inline maths starts or ends at one.)
    expect(line('> It costs \\$5, $x\\$y$ is maths.')).toBe(
      `${TOKEN_KIND.marker}:> ${TOKEN_KIND.text}:It costs  ${TOKEN_KIND.escape}:\\$ ${TOKEN_KIND.text}:5,  ${NODE_KIND.maths}(${TOKEN_KIND.delimiter}:$ ${TOKEN_KIND.tex}:x\\$y ${TOKEN_KIND.delimiter}:$) ${TOKEN_KIND.text}: is maths.`,
    )
  })

  it('loses nothing: every expression reads back to its text', () => {
    for (const text of [
      'F = m * a', '  v:km/h = d / t  ', '@tuple(r:3, theta:deg) = p', '<3.0, 4.0> N + <1, 2> N', 'M({H2O}) to g/mol',
      '@table(t, x; fit linear)', 'x ± 1', '"a" $ ¿', 'f(g(h(1)), [1, 2; 3, 4])', 'sqrt(', '<1, 2', '9.81 m/s^2 to ft/s^2',
      // A rule reading past the end of a call's brackets (a `{species}` taking the call's `)`) read it twice.
      'h({)}', 'f({a) + 1}', '2.0 mol ({EDTA)}',
    ]) {
      expect(lexExpression(text).map(textOf).join('')).toBe(text)
    }
  })
})
