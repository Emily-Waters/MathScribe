import { describe, expect, it } from 'vitest'
import { readFormula, readTerm } from './formula.ts'

const atoms = (text: string) => {
  const a = readFormula(text).atoms
  return 'error' in a ? a : Object.fromEntries(a)
}

describe('readFormula', () => {
  it('reads a formula into its species, charge, atoms and member name', () => {
    const f = readFormula(' SO4^2-(aq) ')
    expect(f.written).toBe('SO4^2-(aq)')
    expect(f.key).toBe('SO4^2-(aq)')
    expect(f.charge).toBe(-2)
    expect(f.memberName).toBe('SO42')
    expect(atoms('SO4^2-(aq)')).toEqual({ S: 1, O: 4 })
    expect(readFormula('Na ^+').key).toBe('Na^+')
    expect(readFormula('Cl-').charge).toBe(-1)
  })

  it('counts groups and a hydrate’s parts', () => {
    expect(atoms('Ca(OH)2')).toEqual({ Ca: 1, O: 2, H: 2 })
    expect(atoms('K4[Fe(CN)6]')).toEqual({ K: 4, Fe: 1, C: 6, N: 6 })
    expect(atoms('CuSO4*5H2O')).toEqual({ Cu: 1, S: 1, O: 9, H: 10 })
  })

  it('knows an electron', () => {
    expect(readFormula('e^-').isElectron).toBe(true)
    expect(readFormula('e^-').charge).toBe(-1)
  })

  it('says what’s wrong with a formula', () => {
    expect(atoms('')).toHaveProperty('error')
    expect(atoms('Xx2')).toHaveProperty('error')
    expect(atoms('Ca(OH2')).toHaveProperty('error')
    expect(atoms('2H2O')).toHaveProperty('error')
  })
})

describe('readTerm', () => {
  it('takes a coefficient off a formula', () => {
    expect(readTerm('2 H2O').coefficient).toBe('2')
    expect(readTerm('2 H2O').formula.key).toBe('H2O')
    expect(readTerm('1/2 O2').coefficient).toBe('1/2')
  })

  it('leaves a hydrate’s first count alone, except in a reaction', () => {
    expect(readTerm('7Ca(IO3)2*8CaCrO4').coefficient).toBeUndefined()
    expect(readTerm('2KAl(SO4)2*12H2O', true).coefficient).toBe('2')
  })
})
