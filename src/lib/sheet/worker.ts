/**
 * A sheet worked out away from the page (in a Web Worker: src/sheetWorker.ts),
 * so typing never waits for it, however long the sheet takes: what's asked and
 * what's answered, and the work itself (SheetWork), which knows nothing of the
 * worker it's in, so it's tested as it is.
 *
 * The page asks on every change; the work does the latest it's been asked
 * (those asked for in between are passed over), and answers with the sheet's
 * blocks, then, unless another's been asked for by then, its variables (their
 * LaTeX worked out, a few ms for thousands: hover information). Between them,
 * it reads the sheet again down to above the edit, a slice at a time
 * (SheetSession.prepare), so the next is worked out from there; a request that
 * comes meanwhile is answered first.
 */
import type { CalcOptions } from '../engine/index.ts'
import type { Block } from './blocks.ts'
import type { VariableSummary } from './values.ts'
import { SheetSession } from './document.ts'

/** What the page asks: the sheet worked out, and which (`key`: the file it's of, so another's answer isn't taken for it). */
export interface SheetRequest {
  readonly id: number
  readonly key: string
  readonly source: string
  readonly options: CalcOptions
}

/** What the work answers, of each kind. */
export const ANSWER = { sheet: 'sheet', variables: 'variables' } as const

/** A request's sheet: its blocks, and how long they took (ms). */
export interface SheetAnswer {
  readonly kind: typeof ANSWER.sheet
  readonly id: number
  readonly key: string
  readonly source: string
  readonly blocks: Block[]
  readonly ms: number
}

/** A request's variables, after its sheet, their LaTeX worked out. */
export interface VariablesAnswer {
  readonly kind: typeof ANSWER.variables
  readonly id: number
  readonly variables: VariableSummary[]
}

export type SheetWorkAnswer = SheetAnswer | VariablesAnswer

/** How long a slice of the reading between requests runs before anything waiting is let in (ms). */
export const PREPARE_SLICE_MS = 8

/** Where the work runs: how it answers, and how it has the next part of itself run once anything waiting has been. */
export interface WorkPlace {
  answer(a: SheetWorkAnswer): void
  later(run: () => void): void
}

export class SheetWork {
  private readonly session = new SheetSession()
  private readonly place: WorkPlace
  /** The latest request not yet worked out. */
  private asked: SheetRequest | undefined
  /** The variables of the last sheet worked out, to answer with once nothing's waiting. */
  private variablesOf: { id: number; variables: () => VariableSummary[] } | undefined
  /** Whether the next part is to run already. */
  private running = false
  /** How long a slice of reading ahead runs (ms): at least one item. */
  private readonly sliceMs: number

  constructor(place: WorkPlace, sliceMs = PREPARE_SLICE_MS) {
    this.place = place
    this.sliceMs = sliceMs
  }

  /** A request: worked out next, in place of any still waiting. */
  ask(request: SheetRequest): void {
    this.asked = request
    this.runLater()
  }

  private runLater(): void {
    if (this.running) return
    this.running = true
    this.place.later(() => {
      this.running = false
      if (this.step()) this.runLater()
    })
  }

  /** The next part of the work: a request, else the last one's variables, else a slice of reading ahead. Whether there's more. */
  private step(): boolean {
    const asked = this.asked
    if (asked) {
      this.asked = undefined
      const started = performance.now()
      const sheet = this.session.evaluate(asked.source, asked.options)
      const ms = performance.now() - started
      this.place.answer({ kind: ANSWER.sheet, id: asked.id, key: asked.key, source: asked.source, blocks: sheet.blocks, ms })
      this.variablesOf = { id: asked.id, variables: () => sheet.variables }
      return true
    }
    const variablesOf = this.variablesOf
    if (variablesOf) {
      this.variablesOf = undefined
      // (Each one's LaTeX worked out here, where it's lazy, so what's sent is plain data.)
      const variables = variablesOf.variables().map((v) => ({ ...v, tex: v.tex }))
      this.place.answer({ kind: ANSWER.variables, id: variablesOf.id, variables })
      return true
    }
    const until = performance.now() + this.sliceMs
    return !this.session.prepare(() => performance.now() >= until)
  }
}
