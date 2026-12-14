/**
 * A cache of bounded size, the least recently used out first (PERFORMANCE.md,
 * principle 7): every cache that lasts between runs is one, its limit named
 * beside it. Reading an entry makes it the most recently used.
 */

/**
 * Whether what's kept is checked, not used: worked out again each time and
 * compared with what's kept, an error if it differs (PERFORMANCE.md, principle
 * 3). On for a run of the tests (KEPT_CHECK=1) that proves keeping changes
 * nothing; every cache that can be checked (`getOrMake` with `same`), and work
 * kept between runs (kept.ts), follow it.
 */
export const cacheCheck = { on: false }

/** What a failed check says, and how much of the key it shows. */
const CACHE_CHECK_FAILED = 'A cache kept something other than what is worked out now'
const CHECK_KEY_SHOWN = 200

/** A cache of bounded size, its least recently used entry out first. */
export class Lru<K, V> {
  readonly limit: number
  private readonly entries = new Map<K, V>()
  constructor(limit: number) {
    this.limit = limit
  }

  /** The entry for `key`, if any (now the most recently used). */
  get(key: K): V | undefined {
    const value = this.entries.get(key)
    if (value !== undefined) {
      // (A Map keeps the order its keys were added: moved to the end.)
      this.entries.delete(key)
      this.entries.set(key, value)
    }
    return value
  }

  /** Keep `value` under `key`, the least recently used going if it's full. */
  set(key: K, value: V): V {
    this.entries.delete(key)
    if (this.entries.size >= this.limit) this.entries.delete(this.entries.keys().next().value!)
    this.entries.set(key, value)
    return value
  }

  /**
   * The entry for `key`, worked out with `make` and kept if there's none.
   * `same`: whether two of its values are the same, for checking (cacheCheck):
   * then it's worked out each time and compared with what's kept.
   */
  getOrMake(key: K, make: () => V, same?: (kept: V, made: V) => boolean): V {
    const value = this.get(key)
    if (value === undefined) return this.set(key, make())
    if (cacheCheck.on && same && !same(value, make())) throw new Error(`${CACHE_CHECK_FAILED}: ${String(key).slice(0, CHECK_KEY_SHOWN)}`)
    return value
  }

  delete(key: K): void {
    this.entries.delete(key)
  }

  clear(): void {
    this.entries.clear()
  }

  get size(): number {
    return this.entries.size
  }
}
