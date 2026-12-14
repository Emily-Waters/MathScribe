import { useEffect, useRef, useState } from 'react'
import type { CalcOptions } from './lib/engine/index.ts'
import type { Sheet } from './lib/sheet/document.ts'
import { ANSWER, type SheetRequest, type SheetWorkAnswer } from './lib/sheet/worker.ts'

/** A sheet as worked out (in the worker), and the text it's of. */
export interface WorkedSheet {
  readonly sheet: Sheet
  readonly source: string
}

/** Before the first answer: nothing worked out. */
const NOTHING_YET: WorkedSheet = { sheet: { blocks: [], variables: [] }, source: '' }

/**
 * The sheet `source` worked out in a Web Worker (src/sheetWorker.ts,
 * lib/sheet/worker.ts), so typing never waits for it: asked on every change,
 * and the latest answer for `key` (the file) kept, its variables added when
 * they come. What's shown lags the text by however long the sheet takes, and
 * catches up once typing pauses; a sheet switched to is never shown as another
 * one was.
 */
export function useSheetWorker(source: string, options: CalcOptions, key: string): WorkedSheet {
  const [worked, setWorked] = useState<WorkedSheet & { id: number; key: string }>({ ...NOTHING_YET, id: -1, key })
  const worker = useRef<Worker | undefined>(undefined)
  const nextId = useRef(0)
  const currentKey = useRef(key)

  useEffect(() => {
    const w = new Worker(new URL('./sheetWorker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = (event: MessageEvent<SheetWorkAnswer>) => {
      const a = event.data
      if (a.kind === ANSWER.sheet) {
        // (A later answer only, and for the file shown.)
        if (a.key !== currentKey.current) return
        setWorked((was) => (a.id > was.id || was.key !== a.key
          ? { sheet: { blocks: a.blocks, variables: [] }, source: a.source, id: a.id, key: a.key }
          : was))
        return
      }
      setWorked((was) => (a.id === was.id ? { ...was, sheet: { blocks: was.sheet.blocks, variables: a.variables } } : was))
    }
    return () => {
      w.terminate()
      worker.current = undefined
    }
  }, [])

  useEffect(() => {
    currentKey.current = key
    const request: SheetRequest = { id: nextId.current++, key, source, options }
    worker.current?.postMessage(request)
  }, [source, options, key])

  return worked.key === key ? worked : NOTHING_YET
}
