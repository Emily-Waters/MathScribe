/**
 * Series aggregates, as the Calculator works them out: a series' members
 * (t[1], t[2], …, or a selection's), and the sum, mean, spread and count a line
 * names (t.sum, t.avg, t.std, t.sem, t.count), defined from the members as they are
 * now, with their sig figs, uncertainty and working. (Reading an aggregate's
 * name is series.ts.)
 */
import {
  add, convert, divide, isLibraryFunction, isQuantity, sameDimension, unitText, withBaseMagnitude, type Expr, type Value,
} from '../../maths/library/index.ts'
import { EXACT, uncertaintySigFigs, lastPlace, sigFigsFromPlace } from '../../maths/sigfigs.ts'
import { AGGREGATE_KIND, type Aggregate, type Contributions, type SourceId } from '../../sheet/values.ts'
import { MEAN_SOURCE } from './kept.ts'
import { NAME_KIND, nameAs, isUncertaintyName, seriesMemberName, seriesStatName, typedName } from '../../sheet/names.ts'
import { SERIES_STAT_SUFFIX, STEP_KIND, SUBSCRIPT } from '../../syntax.ts'
import { stepOf, type Step } from './results.ts'
import { BUILTIN_CONSTANT_NAMES } from './literals.ts'
import { calleesIn, namesPassed, symbolsIn } from './memberAccess.ts'
import { parseAggregateName } from './series.ts'

import { normalise, magnitudeOf } from './normalise.ts'
import type { ValuesInWorking } from './workingTex.ts'
import type { InScope, Variables } from './scope.ts'

/** Sig figs σ is shown with in a standard error's working, so the division visibly gives the result. */
const WORKING_SIGMA_SIG_FIGS = 2
/** More members than this, and a series' working shows its first two, ⋯, and its last. */
const LISTED_MEMBERS = 6

/** What aggregates need of the Calculator they're worked out in. */
export interface AggregatesHost extends InScope, ValuesInWorking {
  /** The variables in scope here (each level's own, then its parent's). */
  variables(): Variables
  /** Whether a name is one of the sheet's own functions. */
  isSheetFunction(name: string): boolean
  /** The variables a selection's series picks, if `base` is one. */
  selection(base: string): readonly (string | undefined)[] | undefined
  /** Whether a selection's series is a call's own: a function's parameter given a series (Views.isFinalSeries). */
  givenToCall(base: string): boolean
  /** Combined (quadrature) uncertainty from contributions, in the same quantity as `like`. */
  totalUncertainty(contributions: Contributions, like: unknown): unknown
  /** The sig figs a value has when shown with its uncertainty, if it can be. */
  uncertainSigFigs(value: unknown, unc: unknown): number | undefined
  /** An expression as LaTeX. */
  tex(node: Expr): string
  /** A name as LaTeX, as the working shows it (in a call given a series, its parameter's as the series': WorkingTex.seriesNameTex). */
  nameTex(name: string): string
}

export class SeriesAggregates {
  private readonly host: AggregatesHost

  constructor(host: AggregatesHost) {
    this.host = host
  }

  /**
   * Each scope's series' members as last found from it, with how many times the
   * series had changed then (Scope.seriesChanges): found again only once it's
   * changed since. (Looking a member of a slice or a condition up asks for its
   * series' members, so finding them each time made a long series' slice cost
   * the square of its length.)
   */
  private readonly kept = new WeakMap<Variables, Map<string, { changes: number; members: readonly string[]; rows?: ReadonlyMap<number, string> }>>()

  /** What's kept of series `base`'s members, as seen from here: found again if the series has changed since. */
  private keptOf(base: string): { changes: number; members: readonly string[]; rows?: ReadonlyMap<number, string> } {
    const vars = this.host.variables()
    let here = this.kept.get(vars)
    if (!here) this.kept.set(vars, here = new Map())
    const changes = vars.seriesChanges(base)
    let kept = here.get(base)
    if (kept?.changes !== changes) here.set(base, kept = { changes, members: this.found(vars, base) })
    return kept
  }

  /** Series `base`'s members, t__1, t__2, … (`t[1]`, `t[2]`, …), visible from here, in index order. */
  members(base: string): readonly string[] {
    // A selection's series: its members are its numbers (each a lookup; see Views).
    const view = this.host.selection(base)
    if (!view) return this.noted(base, this.keptOf(base).members)
    const members = view.flatMap((name, i) => (name ? [seriesMemberName(base, i + 1)] : []))
    // (A parameter's, given a series: its call's alone, made from what the call was given, which work being kept has read.)
    return this.host.givenToCall(base) ? members : this.noted(base, members)
  }

  /**
   * A series' members, noted as read by work being kept between runs (if any is:
   * Scope.watched), so it's kept only while they're the same: a member added
   * changes what a statistic of them, a slice or a condition is.
   */
  private noted(base: string, members: readonly string[]): readonly string[] {
    this.host.variables().watched?.readSeries(base, members)
    return members
  }

  /** Series `base`'s members, found from `vars`' levels. */
  private found(vars: Variables, base: string): string[] {
    const found = new Map<string, number>()
    // Each level's members, from its series index (an inner level's hide an outer's of the same name).
    for (let s: Variables | undefined = vars; s; s = s.parent) {
      for (const name of s.membersHere(base) ?? []) {
        if (found.has(name) || isUncertaintyName(name) || vars.get(name)?.agg) continue
        if (typeof this.host.value(name) === 'function') continue
        found.set(name, nameAs(name, NAME_KIND.row)!.n)
      }
    }
    return [...found.entries()].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([n]) => n)
  }

  /** A series' values by number: t[1], t[2], … as 1 → "t__1", 2 → "t__2", …. */
  rows(base: string): ReadonlyMap<number, string> {
    const numbered = (members: readonly string[]) => new Map(members.map((m) => [nameAs(m, NAME_KIND.row)!.n, m]))
    if (this.host.selection(base)) return numbered(this.members(base))
    const kept = this.keptOf(base)
    this.noted(base, kept.members)
    return kept.rows ??= numbered(kept.members)
  }

  /**
   * Define any series statistics named on this line (t.sum, t.avg, t.std,
   * t.count) from the current members, so they are always up to date. A
   * variable defined explicitly with the same name takes precedence.
   */
  defineNamedIn(line: string, skip?: string): string | undefined {
    for (const name of new Set(symbolsIn(line))) {
      if (name === skip || (this.host.has(name) && !this.host.variables().get(name)?.agg)) continue
      // (Euler's number, pi, tau, … are constants, whatever the sheet has made.)
      if (BUILTIN_CONSTANT_NAMES.has(name)) continue
      const stat = parseAggregateName(name)
      if (!stat) continue
      const { base, kind } = stat
      const members = this.members(base)
      if (!members.length) continue
      try {
        this.define(name, { kind, base, members })
      } catch (e) {
        return `${name}: ${(e as Error).message}`
      }
    }
    return undefined
  }

  /**
   * A series' name in a line's maths, where a value is wanted, explained: the
   * series isn't a value (seriesInMaths). Not when the line calls a function
   * there's none of, whose error comes first. (Left to the library, `2 * t` would
   * read t as tonnes.)
   */
  seriesAsValue(line: string, skip?: string): string | undefined {
    const unknownCall = calleesIn(line).some((f) => !this.host.has(f) && !isLibraryFunction(f))
    if (unknownCall) return undefined
    // A series passed whole to one of the sheet's functions is its parameter's series: f(t).
    const passed = new Set(namesPassed(line).filter((p) => this.host.isSheetFunction(p.callee)).map((p) => p.name))
    for (const name of new Set(symbolsIn(line))) {
      if (name === skip || passed.has(name) || this.host.has(name)) continue
      const count = this.members(name).length
      if (count) return seriesInMaths(name, count)
    }
    return undefined
  }

  private define(name: string, agg: Aggregate): void {
    const values = agg.members.map((n) => this.host.value(n))
    if (values.some((v) => typeof v !== 'number' && !isQuantity(v))) {
      throw new Error('only numbers and quantities can be combined.')
    }
    const n = values.length
    const first = values[0]
    if (values.some((v) => isQuantity(v) !== isQuantity(first)
      || (isQuantity(v) && !sameDimension(v, first as never)))) {
      throw new Error(`${agg.members.join(', ')} don't all have the same units.`)
    }
    const total = values.reduce((acc, v) => add(acc as Value, v as Value))

    let value: unknown
    let contributions: Contributions = new Map()
    let sf = EXACT
    switch (agg.kind) {
      case AGGREGATE_KIND.count:
        value = n
        break
      case AGGREGATE_KIND.sum:
        value = total
        contributions = this.mergedContributions(agg.members)
        sf = this.seriesSigFigs(agg.members, total)
        break
      case AGGREGATE_KIND.mean:
        value = divide(total as Value, n)
        sf = this.seriesSigFigs(agg.members, total)
        // Standard error σ/√n, as one source shared by every use of this mean.
        if (n >= 2) contributions = new Map([[this.source(agg.base), standardError(values)]])
        else contributions = this.mergedContributions(agg.members)
        break
      case AGGREGATE_KIND.std:
      case AGGREGATE_KIND.sem:
        if (n < 2) throw new Error('a standard deviation needs at least two values.')
        value = agg.kind === AGGREGATE_KIND.std ? stdDev(values) : standardError(values)
        sf = uncertaintySigFigs(this.host.displayNumber(value) ?? 0)
        break
    }
    // Show sums, means and spreads in the members' own unit (s, not ms).
    value = isQuantity(value) && isQuantity(first)
      ? convert(value, unitText(first))
      : normalise(value, true)
    const unc = this.host.totalUncertainty(contributions, value)
    if (unc !== undefined) sf = this.host.uncertainSigFigs(value, unc) ?? sf

    this.host.store(name, { value, sf, contributions, agg })
  }

  /** Uncertainty of a sum: each member's contributions added source by source. */
  private mergedContributions(members: readonly string[]): Contributions {
    const out: Contributions = new Map()
    for (const m of members) {
      for (const [source, c] of this.host.variables().get(m)?.contributions ?? []) {
        out.set(source, out.has(source) ? add(out.get(source) as Value, c as Value) : c)
      }
    }
    return out
  }

  /** Sig figs of a series total by the addition rule (least precise decimal place). */
  private seriesSigFigs(members: readonly string[], total: unknown): number {
    const place = Math.max(...members.map((m) =>
      lastPlace(magnitudeOf(this.host.value(m)), this.host.variables().get(m)?.sf ?? EXACT)))
    const sf = sigFigsFromPlace(magnitudeOf(total), place)
    return Number.isFinite(sf) ? Math.max(1, sf) : EXACT
  }

  /** The uncertainty source a series' mean has, the same for every use of it, in every run (a SourceId of its own). */
  private source(base: string): SourceId {
    return `${MEAN_SOURCE}${base}`
  }

  /** Working for a line that is just an aggregate: Σ notation, members, values. */
  working(agg: Aggregate): Step[] {
    const n = agg.members.length
    // (Names as the working shows them: in a call given a series, its parameter's as the series', x̄ as t̄.)
    const nameTex = (name: string) => this.host.nameTex(name)
    if (n === 1 && agg.kind !== AGGREGATE_KIND.count) return [stepOf(STEP_KIND.sym, nameTex(agg.members[0]))]
    // A long series shows its first two members, ⋯, and its last (only those are typeset).
    const list = (f: (m: string) => string) => (n > LISTED_MEMBERS
      ? [f(agg.members[0]), f(agg.members[1]), '\\cdots', f(agg.members[n - 1])]
      : agg.members.map(f)).join(' + ')
    const names = list(nameTex)
    const values = list((m) => this.host.tex(this.host.variableNode(m)))
    const baseTex = nameTex(agg.base)
    const ith = baseTex.includes(SUBSCRIPT) ? `\\left(${baseTex}\\right)_{i}` : `${baseTex}_{i}`
    const sum = (body: string) => `\\sum_{i=1}^{${n}} ${body}`
    // (The formula, then the sum written out in names, then in values.)
    switch (agg.kind) {
      case AGGREGATE_KIND.sum:
        return [stepOf(STEP_KIND.sym, sum(ith)), stepOf(STEP_KIND.sim, names), stepOf(STEP_KIND.sub, values)]
      case AGGREGATE_KIND.mean:
        return [
          stepOf(STEP_KIND.sym, `\\frac{1}{${n}}${sum(ith)}`), stepOf(STEP_KIND.sim, `\\frac{${names}}{${n}}`),
          stepOf(STEP_KIND.sub, `\\frac{${values}}{${n}}`),
        ]
      case AGGREGATE_KIND.std:
        return [stepOf(STEP_KIND.sym, `\\sqrt{\\frac{1}{${n}-1}${sum(`\\left(${ith}-\\bar{${baseTex}}\\right)^{2}`)}}`)]
      case AGGREGATE_KIND.sem:
        return this.standardErrorWorking(agg)
      case AGGREGATE_KIND.count:
        return []
    }
  }

  /** σ/√n, then with σ and n substituted (for `a.sem` and `delta a.avg`). */
  standardErrorWorking(agg: Aggregate): Step[] {
    const n = agg.members.length
    if (n < 2) return []
    const sigma = this.host.nameTex(seriesStatName(agg.base, SERIES_STAT_SUFFIX.std))
    const values = agg.members.map((m) => this.host.value(m))
    // σ to 2 sig figs here, so the division visibly gives the result.
    const sTex = this.host.uncertaintyTex(stdDev(values), isQuantity(values[0]) ? values[0] : undefined, WORKING_SIGMA_SIG_FIGS)
    return [stepOf(STEP_KIND.sym, `\\frac{${sigma}}{\\sqrt{n}}`), stepOf(STEP_KIND.sub, `\\frac{${sTex}}{\\sqrt{${n}}}`)]
  }
}

/**
 * What's said of a series' name in a line's maths, where a value is wanted:
 * the series is its values, so one of them, or one of its statistics.
 */
export const seriesInMaths = (name: string, count: number) =>
  `${typedName(name)} is a series of ${count} value${count === 1 ? '' : 's'}: use one of them, `
  + `${typedName(seriesMemberName(name, 1))}, or a statistic of them, `
  + `${typedName(seriesStatName(name, SERIES_STAT_SUFFIX.avg))} or ${typedName(seriesStatName(name, SERIES_STAT_SUFFIX.sum))}; `
  + `or work out a series from it, [2 * ${typedName(name)}].`

/** Sample standard deviation (n − 1), in the units of the first value. */
function stdDev(values: unknown[]): unknown {
  const xs = values.map(magnitudeOf)
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length
  const s = Math.sqrt(xs.reduce((acc, x) => acc + (x - mean) ** 2, 0) / (xs.length - 1))
  return isQuantity(values[0]) ? withBaseMagnitude(values[0], s) : s
}

/** Standard error of the mean, σ/√n. */
function standardError(values: unknown[]): unknown {
  return divide(stdDev(values) as Value, Math.sqrt(values.length))
}
