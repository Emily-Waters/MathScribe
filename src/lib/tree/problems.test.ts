/** What's wrong with a statement, read from its tree (problems.ts). */
import { describe, expect, it } from 'vitest'
import { NODE_KIND } from './nodes.ts'
import { readStatement } from './expressions.ts'
import { lexLine } from './shapes.ts'
import { SYNTAX_PROBLEM, firstSyntaxProblem } from './problems.ts'

const problemIn = (line: string) => firstSyntaxProblem(readStatement(lexLine(line)))

describe('a statement’s problems, from its tree', () => {
  it('finds nothing wrong with a statement that reads whole', () => {
    for (const line of ['y = x + 1', 'v = (2.0 m + 3.0 m) / 2', 't[1:3]', 'f(a, b) to km/h', 'x > 0 ? x : 0']) expect(problemIn(line)).toBeUndefined()
  })

  it('finds a missing term, with what it comes after and where', () => {
    expect(problemIn('y = x +')).toEqual({ kind: SYNTAX_PROBLEM.missing, text: '', after: '+', within: NODE_KIND.binary, at: 7 })
    expect(problemIn('y = 2 * * x')).toMatchObject({ kind: SYNTAX_PROBLEM.missing, after: '*', at: 8 })
    expect(problemIn('y = x ? 1')).toMatchObject({ kind: SYNTAX_PROBLEM.missing, within: NODE_KIND.conditional })
  })

  it('finds parts that fit nowhere, and a bracket never closed (before what’s in it)', () => {
    expect(problemIn('y = 3 x)')).toMatchObject({ kind: SYNTAX_PROBLEM.unexpected, text: ')', after: 'x', at: 7 })
    expect(problemIn('v = (2.0 m +')).toMatchObject({ kind: SYNTAX_PROBLEM.unclosed, text: '(', at: 4 })
    expect(problemIn('y = sqrt(2,')).toMatchObject({ kind: SYNTAX_PROBLEM.unclosed, text: 'sqrt(' })
    expect(problemIn('y = t[1')).toMatchObject({ kind: SYNTAX_PROBLEM.unclosed, text: '[' })
  })
})
