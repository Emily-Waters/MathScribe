/**
 * The work a Web Worker does for the app (SheetWork), run here with what's
 * waiting kept in a list: it works out the latest sheet it's asked for, passing
 * over those asked for in between; answers with what reading the sheet from the
 * top gives, then its variables; and, between requests, reads ahead a slice at a
 * time, a request asked meanwhile answered first.
 */
import { describe, expect, it } from 'vitest'
import { ANSWER, SheetWork, type SheetAnswer, type SheetWorkAnswer, type VariablesAnswer } from './worker.ts'
import { evaluateSheet } from './document.ts'
import { OPTIONS } from '../../test/helpers.ts'
import { SAMPLE } from '../content/sample.ts'

/** The work, its answers, and what's waiting to run: run one part, or every part. (Reading ahead an item a slice.) */
function place() {
  const answers: SheetWorkAnswer[] = []
  const waiting: (() => void)[] = []
  const work = new SheetWork({ answer: (a) => answers.push(a), later: (run) => waiting.push(run) }, 0)
  const runOne = () => waiting.shift()?.()
  const runAll = () => {
    while (waiting.length) runOne()
  }
  return { work, answers, waiting, runOne, runAll }
}

const sheets = (answers: SheetWorkAnswer[]) => answers.filter((a): a is SheetAnswer => a.kind === ANSWER.sheet)
const typedAt = (n: number) => `${SAMPLE}\nx_worked = ${n} m`
const request = (id: number, source: string) => ({ id, key: 'sheet', source, options: OPTIONS })

describe('the work a worker does', () => {
  it('works out the latest sheet asked for, as reading from the top would, then its variables', () => {
    const { work, answers, runAll } = place()
    work.ask(request(0, typedAt(1)))
    work.ask(request(1, typedAt(2)))
    work.ask(request(2, typedAt(3)))
    runAll()
    expect(sheets(answers).map((a) => a.id)).toEqual([2])
    expect(JSON.stringify(sheets(answers)[0].blocks)).toBe(JSON.stringify(evaluateSheet(typedAt(3), OPTIONS).blocks))
    const variables = answers.find((a): a is VariablesAnswer => a.kind === ANSWER.variables)!
    expect(variables.id).toBe(2)
    const whole = evaluateSheet(typedAt(3), OPTIONS).variables
    expect(variables.variables.map((v) => `${v.name} ${v.tex}`)).toEqual(whole.map((v) => `${v.name} ${v.tex}`))
    // (Plain data, to cross to the page.)
    expect(() => structuredClone(variables.variables)).not.toThrow()
  })

  it('answers a request asked while it reads ahead first, and from where it got to', () => {
    const { work, answers, waiting, runOne, runAll } = place()
    work.ask(request(0, typedAt(1)))
    runAll()
    work.ask(request(1, typedAt(2)))
    // Its sheet, its variables, then a slice of reading ahead: asked again before that's done.
    runOne()
    runOne()
    runOne()
    expect(waiting.length).toBe(1)
    work.ask(request(2, typedAt(3)))
    runOne()
    expect(sheets(answers).at(-1)!.id).toBe(2)
    expect(JSON.stringify(sheets(answers).at(-1)!.blocks)).toBe(JSON.stringify(evaluateSheet(typedAt(3), OPTIONS).blocks))
    runAll()
    expect(waiting.length).toBe(0)
  })
})
