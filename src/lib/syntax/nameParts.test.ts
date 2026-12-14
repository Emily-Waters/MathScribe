/** A name read into its parts, once (nameParts.ts). */
import { describe, expect, it } from 'vitest'
import { NAME_SUBSCRIPT, namePieces, readName } from './nameParts.ts'

const { digits, labels, written } = NAME_SUBSCRIPT

describe('a name, read', () => {
  it('has its base and its subscripts, each as it was written', () => {
    expect(readName('v')).toEqual({ base: 'v', subscripts: [] })
    expect(readName('v_0')).toEqual({ base: 'v', subscripts: [{ text: '0', kind: written }] })
    expect(readName('F_net_x')).toEqual({ base: 'F', subscripts: [{ text: 'net', kind: written }, { text: 'x', kind: written }] })
    expect(readName('a2')).toEqual({ base: 'a', subscripts: [{ text: '2', kind: digits }] })
    expect(readName('ω1')).toEqual({ base: 'ω', subscripts: [{ text: '1', kind: digits }] })
    expect(readName('v1x')).toEqual({ base: 'v', subscripts: [{ text: '1x', kind: labels }] })
  })

  it('keeps a base\'s digits first in its subscript, as the base alone reads', () => {
    expect(readName('T2_i')).toEqual({ base: 'T', subscripts: [{ text: '2', kind: digits }, { text: 'i', kind: written }] })
  })

  it('splits a word at each Greek letter, spelled out or typed', () => {
    expect(namePieces('theta')).toEqual([{ text: 'theta', greek: 'theta' }])
    expect(namePieces('ΔE')).toEqual([{ text: 'Δ', greek: 'Delta' }, { text: 'E', greek: undefined }])
    expect(namePieces('Δtheta')).toEqual([{ text: 'Δ', greek: 'Delta' }, { text: 'theta', greek: 'theta' }])
    expect(namePieces('net')).toEqual([{ text: 'net', greek: undefined }])
  })
})
