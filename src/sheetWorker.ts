// The Web Worker the app's sheet is worked out in (lib/sheet/worker.ts): the modules first, as the app's entry does.
import './modules/index.ts'
import { SheetWork, type SheetRequest, type SheetWorkAnswer } from './lib/sheet/worker.ts'

/** The worker's own scope, as much of it as is used. */
const scope = globalThis as unknown as {
  postMessage(message: SheetWorkAnswer): void
  onmessage: ((event: MessageEvent<SheetRequest>) => void) | null
}

const work = new SheetWork({
  answer: (a) => scope.postMessage(a),
  // (A timeout lets a message waiting in, between one part and the next.)
  later: (run) => setTimeout(run),
})

scope.onmessage = (event) => work.ask(event.data)
