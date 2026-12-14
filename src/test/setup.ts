// The tests' setup: the modules registered first, as the app's entry (main.tsx) does.
import '../modules/index.ts'
import { keptCheck } from '../lib/engine/index.ts'

// KEPT_CHECK=1: work kept between runs is done again each time and checked against what was kept (kept.ts).
if (import.meta.env.KEPT_CHECK === '1') keptCheck.on = true
