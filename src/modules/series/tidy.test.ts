/** A series tidied when the sheet is formatted: what its values share written once, after its brackets (tidy.ts). */
import { describe, expect, it } from 'vitest'
import { formatSheet } from '../../lib/tree/index.ts'
import { lines } from '../../test/helpers.ts'

/** Each line's LaTeX, or its error: what a sheet says. */
const says = (source: string) => lines(source).map((l) => l.error ?? l.tex)

/** A series' line, formatted, checked to say what it said, and to be left as it is formatted again. */
const tidied = (source: string) => {
  const formatted = formatSheet(source)
  expect(formatSheet(formatted)).toBe(formatted)
  const members = (text: string) => `${text}\n${text.split(' ')[0].split(':')[0]}[1]\n${text.split(' ')[0].split(':')[0]}[2]`
  expect(says(members(formatted))).toEqual(says(members(source)))
  return formatted
}

describe('a series, formatted', () => {
  it('has the unit and uncertainty every value has written once, after its brackets', () => {
    expect(tidied('t = [1.52 s pm 0.01 s, 1.48 s pm 0.01 s]')).toBe('t = [1.52, 1.48] s pm 0.01 s')
    expect(tidied('t:3:ms = [1 s pm 0.1 s, 2 s pm 0.1 s]  // times')).toBe('t:3:ms = [1, 2] s pm 0.1 s  // times')
    expect(tidied('t = [1.0 s pm 0.1, 2.0 s pm 0.1]')).toBe('t = [1.0, 2.0] s pm 0.1')
    expect(tidied('t = [1.0 s pm 2%, 2.0 s pm 2%]')).toBe('t = [1.0, 2.0] s pm 2%')
    expect(tidied('pH = [2.88 pm 0.02, 3.44 pm 0.02]')).toBe('pH = [2.88, 3.44] pm 0.02')
    expect(tidied('x = [-1 s, 2 s]')).toBe('x = [-1, 2] s')
  })

  it('writes an uncertainty given by name once too', () => {
    const named = (series: string) => tidied(`δx = 0.00100 m\n${series}`).split('\n').slice(1).join('\n')
    expect(named('x = [0.01300 m pm δx, 0.03300 m pm δx]')).toBe('x = [0.01300, 0.03300] m pm δx')
    expect(named('x = [\n    0.01300 m pm δx,\n    0.03300 m pm δx\n]')).toBe('x = [\n    0.01300,\n    0.03300\n] m pm δx')
  })

  it('leaves a value that differs with its own', () => {
    expect(tidied('t = [1.52 s pm 0.01 s, 1.48 s pm 0.01 s, 950 ms pm 0.01 s]')).toBe('t = [1.52, 1.48, 950 ms] s pm 0.01 s')
    expect(tidied('t = [1.0 s pm 0.1, 2.0 s pm 0.1 s, 3.0 s pm 0.2 s]')).toBe('t = [1.0, 2.0, 3.0 pm 0.2 s] s pm 0.1 s')
  })

  it('moves only what every value has, and what most have the same', () => {
    expect(tidied('t = [1.0 s, 2.0]')).toBe('t = [1.0 s, 2.0]')
    expect(tidied('t = [1.0 s, 2.0 ms]')).toBe('t = [1.0 s, 2.0 ms]')
    expect(tidied('t = [1.0 s pm 0.1 s, 2.0 s]')).toBe('t = [1.0 pm 0.1 s, 2.0] s')
  })

  it('moves a species, with its uncertainty only where that says the same', () => {
    expect(tidied('m = [0.5105 g {NaCl}, 0.5231 g {NaCl}]')).toBe('m = [0.5105, 0.5231] g {NaCl}')
    expect(tidied('m = [0.5105 g {NaCl} pm 0.1 g {NaCl}, 0.5231 g {NaCl} pm 0.1 g {NaCl}]')).toBe('m = [0.5105, 0.5231] g {NaCl} pm 0.1 g')
    expect(tidied('m = [0.5 g {NaCl} pm 0.1 g {NaCl}, 0.6 g {NaCl} pm 0.1 g {NaCl}, 0.4 g {KCl} pm 0.1 g {KCl}]'))
      .toBe('m = [0.5 pm 0.1 g {NaCl}, 0.6 pm 0.1 g {NaCl}, 0.4 g {KCl} pm 0.1 g {KCl}] g {NaCl}')
  })

  it("writes a range's unit once", () => {
    expect(tidied('t = [0 s:300 s:30 s]')).toBe('t = [0:300:30] s')
    expect(tidied('t = [0 s:500 ms:100 ms]')).toBe('t = [0 s:500 ms:100 ms]')
  })

  it('keeps a series written over several lines, and its notes, in place', () => {
    expect(formatSheet('V = [\n    1.00 mL,\n    2.00 mL,  // two\n    3.00 mL\n]')).toBe('V = [\n    1.00,\n    2.00,  // two\n    3.00\n] mL')
  })

  it("leaves what isn't a series' values written as numbers", () => {
    for (const source of ['a = 1 s\nb = 2 s\nx = [a, b]', 'x = [1 s, 2 s].sum', '[a, b] = [1 s, 2 s]', 't = [1 s, 2 s] pm 0.1 s', 'n = [1 mol]\nm = [n * 2]']) {
      expect(formatSheet(source)).toBe(source)
    }
  })
})
