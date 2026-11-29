import { describe, expect, it, vi } from 'vitest'
import { APP_THEMES } from './appTheme.ts'
import { DEFAULT_CALC_OPTIONS, STORAGE_KEYS, loadCalcOptions, saveCalcOptions } from './config.ts'
// The page as written (Vite's ?raw import gives a file's text).
import html from '../index.html?raw'

describe('index.html’s early theme script', () => {
  // It runs before the app loads, so it can't import these; it repeats them.
  it('reads the theme from the same storage key as the app', () => {
    expect(html).toContain(`localStorage.getItem('${STORAGE_KEYS.appTheme}')`)
  })

  it('knows every app theme', () => {
    const list = /\[((?:'[a-z]+',?\s*)+)\]\.indexOf\(id\)/.exec(html)?.[1]
    const names = list?.match(/[a-z]+/g)
    expect(names?.sort()).toEqual(APP_THEMES.map((t) => t.id).sort())
  })
})

describe('storage keys', () => {
  it('are all different', () => {
    const keys = Object.values(STORAGE_KEYS)
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('the output options', () => {
  it('are remembered in the browser, and at their defaults where there are none (or storage is blocked)', () => {
    expect(loadCalcOptions()).toEqual(DEFAULT_CALC_OPTIONS)
    const kept = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) })
    try {
      saveCalcOptions({ ...DEFAULT_CALC_OPTIONS, steps: ['name', 'val'] })
      expect(loadCalcOptions()).toEqual({ ...DEFAULT_CALC_OPTIONS, steps: ['name', 'val'] })
      // (A stored word that isn't a step is dropped.)
      kept.set(STORAGE_KEYS.calcOptions, JSON.stringify({ steps: ['name', 'shout'] }))
      expect(loadCalcOptions().steps).toEqual(['name'])
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
