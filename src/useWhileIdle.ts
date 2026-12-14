import { useEffect } from 'react'
import { EVALUATION } from './config.ts'

/**
 * Work done a little at a time while the page is idle, once each time `deps`
 * change (and stopped, unfinished, when they change again): `work` is given
 * what says when to stop (asked as it goes) and says whether it's done. Where
 * the browser can't say when it's idle (requestIdleCallback), a slice of
 * EVALUATION.idleSliceMs at a time, after anything waiting.
 */
export function useWhileIdle(work: (stop: () => boolean) => boolean, deps: readonly unknown[]): void {
  useEffect(() => {
    let cancel = () => {}
    if (typeof requestIdleCallback === 'function') {
      const step = (deadline: IdleDeadline) => {
        if (work(() => deadline.timeRemaining() < EVALUATION.idleMarginMs)) return
        const handle = requestIdleCallback(step)
        cancel = () => cancelIdleCallback(handle)
      }
      const handle = requestIdleCallback(step)
      cancel = () => cancelIdleCallback(handle)
    } else {
      const step = () => {
        const until = performance.now() + EVALUATION.idleSliceMs
        if (work(() => performance.now() >= until)) return
        const handle = setTimeout(step)
        cancel = () => clearTimeout(handle)
      }
      const handle = setTimeout(step)
      cancel = () => clearTimeout(handle)
    }
    return () => cancel()
    // (The caller's deps: what the work is for.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
