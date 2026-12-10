/** Formatting in the editor: the modules' rewrites and the spacing as one change, the same text formatSheet makes. */
import { describe, expect, it } from 'vitest'
import { EditorState, type Transaction, type TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { formatDocument } from './format.ts'
import { formatSheet } from '../lib/tree/index.ts'

/** The editor's text after formatting it, and how many changes that took. */
function formatted(text: string): { text: string; transactions: number } {
  let state = EditorState.create({ doc: text })
  let transactions = 0
  const view = {
    get state() { return state },
    dispatch(spec: TransactionSpec) {
      transactions++
      state = (state.update(spec) as Transaction).state
    },
  } as unknown as EditorView
  formatDocument(view)
  return { text: state.doc.toString(), transactions }
}

describe('formatting in the editor', () => {
  it('rewrites a series and spaces it in one change, as formatSheet does', () => {
    const source = 't=[1.52 s pm 0.01 s,1.48 s pm 0.01 s]\nx= 2'
    expect(formatted(source)).toEqual({ text: formatSheet(source), transactions: 1 })
    expect(formatSheet(source)).toBe('t = [1.52, 1.48] s pm 0.01 s\nx = 2')
  })

  it('changes nothing in a formatted sheet', () => {
    expect(formatted('t = [1.52, 1.48] s\n').transactions).toBe(0)
  })
})
