/**
 * A function of x read off as a graph draws it: sampled across its interval,
 * broken into pieces where it's undefined, jumps, or runs off to an asymptote,
 * with where it crosses 0 and where two functions meet. Plain numbers only
 * (the graph module turns each function into one: graph.ts); nothing here knows
 * of the sheet.
 *
 * How it's found:
 *
 * - The function is worked out at SAMPLES points evenly across its interval.
 * - Where it has no value (NaN, ±∞: outside its domain, or at a point it
 *   isn't defined), the curve stops. A run of such samples is a gap in its
 *   domain, whose ends are found by bisection (√x stops at 0); a single one with
 *   values either side is a point: a hole if it comes to the same value from
 *   both sides, else a jump or an asymptote (classify).
 * - Between two samples with values, a step much bigger than its neighbours',
 *   or beside a turn, may hide a break: it's bisected, always into the half that
 *   changes more, until the two ends are as close as numbers go. If they still
 *   differ, the function breaks there.
 * - A break is an asymptote if the function grows without bound towards it
 *   (from either side), else a jump: its two sides' values, and its own there, if it has one.
 * - Whole and half numbers in its interval are tried too, for holes the samples
 *   step over: (x^2 - 1)/(x - 1) at 1.
 * - It crosses 0 between samples of opposite signs (found by bisection), and
 *   touches it where its size dips to nothing (x^2 at 0: found by narrowing in on
 *   the dip). Where two functions meet is where their difference crosses or touches 0.
 */

/** A function of x, as a number: NaN where it has none (not real, outside its domain). */
export type Fn = (x: number) => number

/** A point of a curve. */
export interface Point {
  x: number
  y: number
}

/** The x values a function is drawn over (both ends taken in). */
export interface Domain {
  from: number
  to: number
}

/** The kinds of break in a curve. */
export const BREAK = { asymptote: 'asymptote', jump: 'jump', hole: 'hole', edge: 'edge' } as const

/** Where a curve breaks, and how. */
export type Break =
  /** It runs off without bound towards x. */
  | { kind: typeof BREAK.asymptote; x: number }
  /** It jumps from `left` to `right` at x; `value` is its value there, if it has one. */
  | { kind: typeof BREAK.jump; x: number; left: number; right: number; value?: number }
  /** It comes to y from both sides, but isn't y at x: `value` is what it is there, if anything. */
  | { kind: typeof BREAK.hole; x: number; y: number; value?: number }
  /** Its domain ends at x (√x at 0): nothing to mark. */
  | { kind: typeof BREAK.edge; x: number; y: number }

/** A function as it's drawn: its pieces, where it breaks, and where it crosses or touches 0. */
export interface Curve {
  pieces: Point[][]
  breaks: Break[]
  roots: number[]
}

/** How many steps a function is sampled in, across its interval. */
export const SAMPLES = 1000

/** How many times an interval is halved, at most, to find a break, an edge or a root (past where numbers are as close as they go). */
const BISECTIONS = 1100

/** A step this many times bigger than both its neighbours' is looked at for a break. */
const STEEP = 2

/** What's left of a step once bisected, relative to the values, that's still a break (else it was steep but continuous). */
const GAP = 1e-6

/** How close to a break the function is tried, in sample steps, to see if it grows without bound: closer and closer. */
const APPROACHES = [1e-2, 1e-4, 1e-6, 1e-8] as const

/** How close either side of a point, in sample steps, its two sides' values are read. */
const BESIDE = 1e-7

/** How fine a break's or root's x is snapped to, in sample steps: 1 + 2e−16 is 1. */
const SNAP = 1e-9

/** How small, relative to the values about it, a function's dip must get to touch 0. */
const TOUCH = 1e-9

/** How many times a dip is narrowed in on (each to two thirds). */
const NARROWINGS = 100

/** How many breaks or roots are found, at most, in one function (sin(1/x) has no end of them). */
export const MOST = 50

/** Near an asymptote, the curve is followed in until it's this many times its usual size. */
const RUNS_OFF = 1e4

/** How many halvings a curve is followed in towards an asymptote, at most. */
const FOLLOW = 60

const isNumber = Number.isFinite

/** x, snapped to the nearest multiple of SNAP sample steps (and without float noise), if it's that close. */
function snapped(x: number, step: number): number {
  const q = step * SNAP
  const s = Number((Math.round(x / q) * q).toPrecision(12))
  return Math.abs(s - x) <= q ? s : x
}

/** Whether f grows without bound approaching c from one side (`side` −1 from below, +1 from above). */
function grows(f: Fn, c: number, side: number, step: number): boolean {
  const sizes = APPROACHES.map((d) => Math.abs(f(c + side * d * step)))
  if (!sizes.every(isNumber)) return false
  for (let k = 1; k < sizes.length; k++) if (sizes[k] <= sizes[k - 1]) return false
  return sizes[sizes.length - 1] - sizes[0] > 1 + sizes[0]
}

/** Whether two values are the same, but for float noise. */
const same = (a: number, b: number) => Math.abs(a - b) <= GAP * (1 + Math.max(Math.abs(a), Math.abs(b)))

/**
 * What f does at c, a point it breaks at or has no value: an asymptote, a jump
 * (from `left` to `right`), or a hole; undefined if it's continuous there after all.
 */
function classify(f: Fn, c: number, step: number, sides?: { left: number; right: number }): Break | undefined {
  if (grows(f, c, -1, step) || grows(f, c, 1, step)) return { kind: BREAK.asymptote, x: snapped(c, step) }
  const x = snapped(c, step)
  const left = sides?.left ?? f(x - BESIDE * step)
  const right = sides?.right ?? f(x + BESIDE * step)
  if (!isNumber(left) || !isNumber(right)) return undefined
  const v = f(x)
  const value = isNumber(v) ? { value: v } : {}
  if (same(left, right)) return isNumber(v) && same(v, left) ? undefined : { kind: BREAK.hole, x, y: (left + right) / 2, ...value }
  return { kind: BREAK.jump, x, left, right, ...value }
}

/** Between a finite value at `inside` and none at `outside`, where its values end: the last x with one, and it. */
function domainEnd(f: Fn, inside: number, outside: number, step: number): Point {
  let fin = f(inside)
  for (let k = 0; k < BISECTIONS; k++) {
    const m = (inside + outside) / 2
    if (m === inside || m === outside) break
    const fm = f(m)
    if (isNumber(fm)) {
      inside = m
      fin = fm
    } else outside = m
  }
  // (√x's end found at 1e−26 is at 0.)
  const x = snapped(inside, step)
  const y = f(x)
  return isNumber(y) ? { x, y } : { x: inside, y: fin }
}

/**
 * Between two samples, l and r, with values: the step bisected into its half that
 * changes more until it can't be any narrower: a point it has no value at, or the
 * narrowest step, its two ends and their values.
 */
function narrowStep(f: Fn, l: number, fl: number, r: number, fr: number): { at: number } | { l: number; fl: number; r: number; fr: number } {
  for (let k = 0; k < BISECTIONS; k++) {
    const m = (l + r) / 2
    if (m <= l || m >= r) break
    const fm = f(m)
    if (!isNumber(fm)) return { at: m }
    if (Math.abs(fm - fl) >= Math.abs(fr - fm)) {
      r = m
      fr = fm
    } else {
      l = m
      fl = fm
    }
  }
  return { l, fl, r, fr }
}

/** Points following a curve in from `from` towards an asymptote at c, until it runs off (in order of x). */
function followIn(f: Fn, c: number, from: number, size: number): Point[] {
  const points: Point[] = []
  for (let k = 1; k <= FOLLOW; k++) {
    const x = c + (from - c) / 2 ** k
    if (x === c) break
    const y = f(x)
    if (!isNumber(y)) break
    points.push({ x, y })
    if (Math.abs(y) > size * RUNS_OFF) break
  }
  return from < c ? points : points.reverse()
}

/** A cut in a curve: where it breaks, and the points that end the piece before it and start the one after. */
interface Cut {
  x: number
  brk: Break
  before: Point[]
  after: Point[]
}

/** The middle of some sizes (for a curve's usual size). */
function median(values: number[]): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

/** The x values a domain is sampled at: SAMPLES steps, both ends taken in. */
export function sampleXs(domain: Domain, samples = SAMPLES): number[] {
  const step = (domain.to - domain.from) / samples
  return Array.from({ length: samples + 1 }, (_, i) => (i === samples ? domain.to : domain.from + step * i))
}

/** A function across a domain: its pieces, breaks and roots. */
export function readCurve(f: Fn, domain: Domain, samples = SAMPLES): Curve {
  if (!(domain.to > domain.from)) return { pieces: [], breaks: [], roots: [] }
  const step = (domain.to - domain.from) / samples
  const xs = sampleXs(domain, samples)
  const ys = xs.map(f)
  const size = Math.max(1, median(ys.filter(isNumber).map(Math.abs)))
  const cuts: Cut[] = []
  const edges: Point[] = []
  // (A break found twice, from the steps either side of a sample beside it, is cut once.)
  const cut = (brk: Break, before: Point[], after: Point[]) => {
    if (cuts.length < MOST && !cuts.some((c) => Math.abs(c.x - brk.x) <= step)) cuts.push({ x: brk.x, brk, before, after })
  }
  // Each value's point, at sample i.
  const at = (i: number): Point => ({ x: xs[i], y: ys[i] })

  // The runs of samples with values, and what's between them: a point it isn't defined at, or a gap in its domain.
  const runs: [number, number][] = []
  for (let i = 0; i <= samples; i++) {
    if (!isNumber(ys[i])) continue
    let j = i
    while (j < samples && isNumber(ys[j + 1])) j++
    runs.push([i, j])
    i = j
  }
  /** The end of a run towards a gap (`side` −1: its start, +1: its end), as an edge or an asymptote. */
  const gapEnd = (i: number, side: number): { point: Point; brk: Break; follow: Point[] } => {
    const point = domainEnd(f, xs[i], xs[i + side], step)
    // (log x, found to end at 0, runs off to −∞ there.)
    if (grows(f, point.x, -side, step)) {
      const follow = followIn(f, point.x, xs[i], size)
      return { point, brk: { kind: BREAK.asymptote, x: snapped(point.x, step) }, follow }
    }
    edges.push(point)
    return { point, brk: { kind: BREAK.edge, x: point.x, y: point.y }, follow: [point] }
  }
  // Before the first run, and after the last, the domain ends.
  const starts = new Map<number, Point[]>()
  const ends = new Map<number, Point[]>()
  const extra: Break[] = []
  runs.forEach(([a, b], k) => {
    if (a > 0 && (k === 0 || a - runs[k - 1][1] > 2)) {
      const { brk, follow } = gapEnd(a, -1)
      starts.set(a, follow)
      if (brk.kind === BREAK.asymptote) extra.push(brk)
    }
    const next = runs[k + 1]
    if (next && next[0] - b === 2) {
      // One sample between two runs: a point it isn't defined at.
      const c = xs[b + 1]
      // (It's between the runs, so the points either side of it end the one and start the other.)
      const brk = classify(f, c, step) ?? { kind: BREAK.hole, x: c, y: NaN }
      if (brk.kind === BREAK.asymptote) {
        extra.push(brk)
        ends.set(b, followIn(f, brk.x, xs[b], size))
        starts.set(next[0], followIn(f, brk.x, xs[next[0]], size))
      } else if (brk.kind === BREAK.hole && Number.isNaN(brk.y)) {
        // (No value either side close by: a tiny gap in its domain.)
        const left = gapEnd(b, 1)
        const right = gapEnd(next[0], -1)
        ends.set(b, left.follow)
        starts.set(next[0], right.follow)
        for (const end of [left, right]) if (end.brk.kind === BREAK.asymptote) extra.push(end.brk)
      } else {
        const sides = brk.kind === BREAK.jump ? { left: brk.left, right: brk.right } : brk.kind === BREAK.hole ? { left: brk.y, right: brk.y } : undefined
        extra.push(brk)
        if (sides) {
          ends.set(b, [{ x: brk.x - BESIDE * step, y: sides.left }])
          starts.set(next[0], [{ x: brk.x + BESIDE * step, y: sides.right }])
        }
      }
    } else if (b < samples) {
      const { brk, follow } = gapEnd(b, 1)
      ends.set(b, follow)
      if (brk.kind === BREAK.asymptote) extra.push(brk)
    }
  })

  // Within each run: steps that may hide a break.
  const change = (i: number) => ys[i + 1] - ys[i]
  for (const [a, b] of runs) {
    for (let i = a; i < b && cuts.length < MOST; i++) {
      const d = Math.abs(change(i))
      const before = i > a ? change(i - 1) : 0
      const after = i + 1 < b ? change(i + 1) : 0
      const steep = d > STEEP * Math.max(Math.abs(before), Math.abs(after))
      // (Beside a turn: an asymptote whose two sides go the same way, 1/x², has its steps turn about it.)
      // (A flat step between two going opposite ways is at a turn too: 1/(x − 0.37)² sampled evenly about 0.37.)
      const [s0, s1, s2] = [Math.sign(before), Math.sign(change(i)), Math.sign(after)]
      const turns = s0 * s1 < 0 || s1 * s2 < 0 || (s1 === 0 && s0 * s2 < 0)
      if (!steep && !turns) continue
      if (!turns && d <= GAP * (1 + Math.abs(ys[i]) + Math.abs(ys[i + 1]))) continue
      const found = narrowStep(f, xs[i], ys[i], xs[i + 1], ys[i + 1])
      if ('at' in found) {
        const brk = classify(f, found.at, step)
        if (!brk) continue
        if (brk.kind === BREAK.asymptote) cut(brk, followIn(f, brk.x, xs[i], size), followIn(f, brk.x, xs[i + 1], size))
        else if (brk.kind === BREAK.jump) cut(brk, [{ x: brk.x - BESIDE * step, y: brk.left }], [{ x: brk.x + BESIDE * step, y: brk.right }])
        else if (brk.kind === BREAK.hole) cut(brk, [{ x: brk.x - BESIDE * step, y: brk.y }], [{ x: brk.x + BESIDE * step, y: brk.y }])
        continue
      }
      if (same(found.fl, found.fr)) continue
      const c = (found.l + found.r) / 2
      const brk = classify(f, c, step, { left: found.fl, right: found.fr })
      if (!brk) continue
      if (brk.kind === BREAK.asymptote) cut(brk, followIn(f, brk.x, xs[i], size), followIn(f, brk.x, xs[i + 1], size))
      else cut(brk, [{ x: found.l, y: found.fl }], [{ x: found.r, y: found.fr }])
    }
  }

  // Whole and half numbers inside a run that it has no value at, the samples stepping over them: holes and such.
  for (const [a, b] of runs) {
    const first = Math.ceil(xs[a] * 2)
    for (let k = first; k / 2 < xs[b] && cuts.length < MOST; k++) {
      const c = k / 2
      if (c <= xs[a] || isNumber(f(c)) || cuts.some((other) => Math.abs(other.x - c) <= step)) continue
      const brk = classify(f, c, step)
      if (!brk) continue
      if (brk.kind === BREAK.asymptote) {
        const i = a + Math.floor((c - xs[a]) / step)
        cut(brk, followIn(f, c, xs[i], size), followIn(f, c, xs[Math.min(i + 1, b)], size))
      } else {
        const sides = brk.kind === BREAK.jump ? { left: brk.left, right: brk.right } : brk.kind === BREAK.hole ? { left: brk.y, right: brk.y } : { left: NaN, right: NaN }
        cut(brk, [{ x: c - BESIDE * step, y: sides.left }], [{ x: c + BESIDE * step, y: sides.right }])
      }
    }
  }

  // The pieces: each run, cut at its breaks, with the points that end and start each piece.
  cuts.sort((p, q) => p.x - q.x)
  const pieces: Point[][] = []
  // (Each point after the last, in order of x: a sample beside a cut, past the points that end the piece, is left out.)
  const extend = (piece: Point[], points: readonly Point[]) => {
    for (const q of points) if (isNumber(q.y) && (!piece.length || q.x > piece[piece.length - 1].x)) piece.push(q)
  }
  for (const [a, b] of runs) {
    let piece: Point[] = []
    extend(piece, starts.get(a) ?? [])
    const inRun = cuts.filter((c) => c.x > xs[a] && c.x < xs[b])
    let next = 0
    const cutAt = (c: Cut) => {
      extend(piece, c.before.filter((q) => q.x < c.x))
      if (piece.length) pieces.push(piece)
      piece = []
      extend(piece, c.after.filter((q) => q.x > c.x))
    }
    for (let i = a; i <= b; i++) {
      const p = at(i)
      while (next < inRun.length && inRun[next].x <= p.x) cutAt(inRun[next++])
      extend(piece, [p])
    }
    while (next < inRun.length) cutAt(inRun[next++])
    extend(piece, ends.get(b) ?? [])
    if (piece.length) pieces.push(piece)
  }

  const breaks = [...cuts.map((c) => c.brk), ...extra, ...edges.map((e): Break => ({ kind: BREAK.edge, x: e.x, y: e.y }))]
  // Its roots: between samples, not across a break; and where its domain ends at 0 (√x).
  const blocked = [...cuts.map((c) => c.x), ...extra.map((b) => b.x)]
  const roots = zeros(f, xs, ys, blocked, step)
  for (const e of edges) if (e.y === 0 && !roots.some((r) => Math.abs(r - e.x) <= step * SNAP)) roots.push(e.x)
  roots.sort((p, q) => p - q)
  return { pieces, breaks, roots: roots.slice(0, MOST) }
}

/**
 * Where h is 0, from its samples: crossing it between samples of opposite
 * signs, or touching it where its size dips to nothing; not across a break
 * (`blocked`: their x values), nor where it's 0 for a stretch (floor(x) on [0, 1)).
 */
export function zeros(h: Fn, xs: readonly number[], ys: readonly number[], blocked: readonly number[], step: number): number[] {
  const found: number[] = []
  const crosses = (i: number) => blocked.some((b) => b >= xs[i] && b <= xs[i + 1])
  const add = (x: number) => {
    const s = snapped(x, step)
    if (!found.some((r) => Math.abs(r - s) <= step * SNAP)) found.push(s)
  }
  for (let i = 0; i < xs.length && found.length < MOST; i++) {
    const y = ys[i]
    if (!isNumber(y)) continue
    if (y === 0) {
      // (Alone: not one of a stretch of zeros.)
      if (ys[i - 1] !== 0 && ys[i + 1] !== 0) add(xs[i])
      continue
    }
    const next = ys[i + 1]
    if (i + 1 < xs.length && isNumber(next) && next !== 0 && Math.sign(next) !== Math.sign(y) && !crosses(i)) {
      add(bisectRoot(h, xs[i], y, xs[i + 1]))
      continue
    }
    // A dip in its size between neighbours on the same side of 0: narrowed in on, to see if it touches.
    const prev = ys[i - 1]
    if (i > 0 && i + 1 < xs.length && isNumber(prev) && isNumber(next) && Math.abs(y) < Math.abs(prev) && Math.abs(y) <= Math.abs(next)
      && Math.sign(prev) === Math.sign(y) && Math.sign(next) === Math.sign(y) && !crosses(i - 1) && !crosses(i)) {
      const touch = dipOf(h, xs[i - 1], xs[i + 1])
      if (Math.abs(h(touch)) <= TOUCH * Math.max(1, Math.abs(prev), Math.abs(next))) add(touch)
    }
  }
  return found.sort((p, q) => p - q)
}

/** Where h crosses 0 between l (h(l) = hl) and r, by bisection. */
function bisectRoot(h: Fn, l: number, hl: number, r: number): number {
  for (let k = 0; k < BISECTIONS; k++) {
    const m = (l + r) / 2
    if (m === l || m === r) break
    const hm = h(m)
    if (hm === 0) return m
    if (Math.sign(hm) === Math.sign(hl)) {
      l = m
      hl = hm
    } else r = m
  }
  return (l + r) / 2
}

/** Where |h| is least between l and r (narrowing in by thirds). */
function dipOf(h: Fn, l: number, r: number): number {
  for (let k = 0; k < NARROWINGS; k++) {
    const a = l + (r - l) / 3
    const b = r - (r - l) / 3
    if (Math.abs(h(a)) <= Math.abs(h(b))) r = b
    else l = a
  }
  return (l + r) / 2
}

/**
 * Where two functions meet, across the domain both are drawn over: where
 * their difference crosses or touches 0, not across either's breaks.
 */
export function meetings(f: Fn, g: Fn, fBreaks: readonly Break[], gBreaks: readonly Break[], domain: Domain, samples = SAMPLES): number[] {
  if (!(domain.to > domain.from)) return []
  const step = (domain.to - domain.from) / samples
  const xs = sampleXs(domain, samples)
  const h: Fn = (x) => f(x) - g(x)
  const ys = xs.map(h)
  const blocked = [...fBreaks, ...gBreaks].filter((b) => b.kind !== BREAK.edge).map((b) => b.x)
  return zeros(h, xs, ys, blocked, step)
}

/** A straight line a curve comes to: y = slope · x + intercept (horizontal if its slope is 0). */
export interface Line {
  slope: number
  intercept: number
}

/**
 * How far out a curve's end is followed, in spans of its domain: further and further, to see what line it
 * comes to. Not whole numbers (by irrational factors), so a step function isn't caught on its steps: floor(x) is x
 * at every whole number, but comes to no line.
 */
const FAR = [1e5 * Math.SQRT2, 1e6 * Math.sqrt(3), 1e7 * Math.sqrt(5)] as const

/** Where else, between those, a curve must be on the line it comes to (in spans of its domain). */
const BETWEEN = [5e5 * Math.E, 5e6 * Math.PI] as const

/** Below these, a line's slope, and its intercept (in spans of the domain), are 0. */
const NOISE = { slope: 1e-9, intercept: 1e-6 } as const

/** How much a line's slope and intercept, found further and further out, may still change for the curve to be coming to it (relatively). */
const SETTLED = { slope: 1e-4, intercept: 1e-3 } as const

/**
 * The line a function comes to at one end (`side` −1: as x → −∞, +1: as x → ∞),
 * its horizontal or oblique asymptote, if it has one: the slope and intercept
 * between points further and further out (FAR spans of `span`) settle (1/x: y = 0,
 * x + 1/x: y = x); not if they keep changing (x², √x, log x, sin x).
 */
export function endLine(f: Fn, side: number, span: number): Line | undefined {
  const xs = FAR.map((k) => side * k * span)
  const ys = xs.map(f)
  if (!ys.every(isNumber)) return undefined
  const lines = [0, 1].map((k): Line => {
    const slope = (ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k])
    return { slope, intercept: ys[k + 1] - slope * xs[k + 1] }
  })
  const [near, far] = lines
  if (Math.abs(far.slope - near.slope) > SETTLED.slope * (1 + Math.abs(far.slope))) return undefined
  if (Math.abs(far.intercept - near.intercept) > SETTLED.intercept * (1 + Math.abs(far.intercept))) return undefined
  // (And the curve is on it between them too: floor(x)'s steps can line up on a line through three points.)
  for (const k of BETWEEN) {
    const x = side * k * span
    if (!(Math.abs(f(x) - (far.slope * x + far.intercept)) <= SETTLED.intercept * (1 + Math.abs(far.intercept)))) return undefined
  }
  // (What's left of 0 by how far out it was found, the curve still that far from it, is 0: 1/x's y = 5e−8 is y = 0.)
  return {
    slope: Math.abs(far.slope) < NOISE.slope ? 0 : far.slope,
    intercept: Math.abs(far.intercept) < NOISE.intercept * span ? 0 : far.intercept,
  }
}
