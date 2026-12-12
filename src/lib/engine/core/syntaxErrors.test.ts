/** A line the library couldn't read, said in MathScribe's words (syntaxErrors.ts). */
import { describe, expect, it } from 'vitest'
import { lines } from '../../../test/helpers.ts'

/** The error on a sheet's last line, after `x = 2.0`. */
const errorOf = (line: string) => lines(`x = 2.0\n${line}`).at(-1)!.error

describe('a line the library couldn’t read', () => {
  it('says what’s wrong from the line’s tree, not where in the text written for the library', () => {
    expect(errorOf('y = x +')).toBe('A value is missing after +.')
    expect(errorOf('y = 2 +* 3')).toBe('A value is missing after +.')
    expect(errorOf('v = (2.0 m')).toBe("A ( is never closed: add a ) where what's in it ends.")
    expect(errorOf('y = sqrt(')).toBe("sqrt( is never closed: add a ) after what's passed to it.")
    expect(errorOf('K:"Energy of {{E = 2')).toBe('A " is never closed: add a " where what\'s in it ends.')
    expect(errorOf('y = (1 + 2))')).toBe("There's a ) with no ( before it to close.")
    expect(errorOf('y = 1 2 3 +')).toBe("2 3 + can't come straight after 1: is something missing between them, such as an operator (*, +)?")
    expect(errorOf('y = x ? 1')).toBe('A condition needs a value for each case, after its ? and its : (x > 0 ? x : 0).')
    expect(errorOf('q = 2.0 m to')).toBe('A unit is missing after to: 2.0 m to cm.')
  })

  it('leaves a line that works, and an error that isn’t about how it’s written, as they were', () => {
    expect(errorOf('y = x + 1')).toBeUndefined()
    expect(errorOf('y = nothing + 1')).toMatch(/nothing/)
  })
})
