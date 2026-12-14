/**
 * A plain value taking the species the line needs it to have.
 *
 * Species are strict (species.ts's speciesProblem): in a calculation with
 * species, every mass, amount and molar mass needs one. A value left plain
 * where the line has species is given one here, as if `{X}` had been typed
 * after it, so the working shows the species it took:
 *
 *   - A plain value against one of a species, of the same kind, in a sum or a
 *     ratio, is of that species: `c + 0.050 M`, and `c / 1.000 M`, a plain
 *     number (so `log(c / 1.000 M)` is a pH).
 *   - Otherwise, a plain value takes the species that makes the line work:
 *     `n_b * rx.HCl / rx.NaOH` is `n_b {NaOH} * …`, `38.5 g / CO2.m` is
 *     `38.5 g {CO2} / …`; of the line's species, the choice whose result has
 *     the fewest. If two choices are as good, it's an error naming them.
 *
 * A value with a species of its own is never changed, so two that don't
 * match still say so; a line that works out as it is, is left as it is.
 *
 * A step at the `check` stage, after the core's: the line's names and
 * built-ins are written out by then, so its values can be read.
 */
import {
  ASSIGN, dimensionPower, isQuantity, isToken, LINE_STAGE, type LineInProgress, type LineResult, LineStep, type ModuleHost, NODE_KIND, NOT_NAMES,
  OPERATOR, type Part, SPACE, node, saidParts, token, sameDimension, textOf, TOKEN_KIND, type Value,
} from '../../lib/plugin.ts'
import { CHEM_TOKEN } from './grammar.ts'
import { SPECIES_DIMENSION, hasSpecies, speciesPowersOf, speciesProblem, withoutSpecies } from './species.ts'
import { SPECIES_KINDS } from './chemistry.ts'
import { SPECIES_BRACES } from './syntax.ts'

/** The most choices tried for a line's plain values (each value's species, or none, for each value). */
const MOST_CHOICES = 256

/** Operators across which a plain value is of the same species as the other side, if it's of the same kind: a sum, a difference, a ratio. */
const SAME_SPECIES_ACROSS: ReadonlySet<string> = new Set([OPERATOR.add, OPERATOR.subtract, OPERATOR.divide])

/** Whether a value has a mass or an amount in it (a species would say what of): g, mol, M, g/mol. */
const isOfSomething = (v: unknown) =>
  isQuantity(v) && SPECIES_KINDS.some((k) => dimensionPower(v, SPECIES_DIMENSION[k]) !== 0)

/** The formulas a value's species are of. */
const formulasOf = (v: unknown): string[] =>
  isQuantity(v) ? [...new Set(SPECIES_KINDS.flatMap((k) => [...speciesPowersOf(v)[k].keys()]))] : []

/** How many species a value has, counted by their powers: mol HCl is 1, mol HCl² / mol NaOH is 3. */
const speciesCount = (v: unknown) =>
  isQuantity(v) ? SPECIES_KINDS.reduce((n, k) => n + [...speciesPowersOf(v)[k].values()].reduce((a, p) => a + Math.abs(p), 0), 0) : 0

export class SpeciesAdoption extends LineStep {
  readonly stage = LINE_STAGE.check
  /** (It only reads, and rewrites the line: a line it works out can be kept between runs.) */
  override readonly keepable = true

  run(line: LineInProgress, host: ModuleHost): LineResult | undefined {
    const parts = line.parts
    const top = saidParts(parts)
    const assign = top.findIndex((p) => isToken(p) && p.text === ASSIGN)
    // (A function's definition, `f(x) = …`, or an unpacking, isn't worked out here.)
    const target = assign > 0 ? top[0] : undefined
    if (target && (isToken(target) || saidParts(target.parts).some((p) => !isToken(p) || p.t !== TOKEN_KIND.word))) return undefined
    const expression = assign >= 0 ? top.slice(assign + 1) : top
    if (!expression.length) return undefined

    const valueOf = (text: string): unknown => {
      try {
        return host.evaluateExpression(text)
      } catch {
        return undefined
      }
    }
    // The line's values: those left plain that a species would say what of, and the species of the rest.
    const plain: Part[] = []
    const formulas = new Set<string>()
    const read = (p: Part, callee: boolean) => {
      if (isToken(p)) {
        if (p.t === CHEM_TOKEN.species) formulas.add(p.text.slice(SPECIES_BRACES.open.length, -SPECIES_BRACES.close.length))
        if (p.t !== TOKEN_KIND.word || callee || !host.has(p.text)) return
        const v = host.value(p.text)
        if (hasSpecies(v)) formulasOf(v).forEach((f) => formulas.add(f))
        else if (isOfSomething(v)) plain.push(p)
        return
      }
      const labelled = p.parts.some((q) => isToken(q) && q.t === CHEM_TOKEN.species)
      if (p.kind === NODE_KIND.quantity && !labelled) {
        if (isOfSomething(valueOf(textOf(p)))) plain.push(p)
        return
      }
      // (A unit's words aren't names, `to m`, nor an `@` name's.)
      if (!NOT_NAMES.has(p.kind)) p.parts.forEach((q, i) => read(q, p.kind === NODE_KIND.call && i === 0))
    }
    expression.forEach((p) => read(p, false))
    if (!plain.length || !formulas.size) return undefined

    /** The text of parts with each value in `given` followed by its species. */
    const written = (within: readonly Part[], given: ReadonlyMap<Part, string>): string => within.map((p) => {
      const text = isToken(p) ? p.text : written(p.parts, given)
      const formula = given.get(p)
      return formula === undefined ? text : `${text} ${SPECIES_BRACES.open}${formula}${SPECIES_BRACES.close}`
    }).join('')
    /** What the line's expression comes to with these species given, if it works out, species and all. */
    const works = (given: ReadonlyMap<Part, string>): { value: unknown } | undefined => {
      const value = valueOf(written(expression, given))
      return value === undefined || speciesProblem(value) ? undefined : { value }
    }
    if (works(new Map())) return undefined

    // A sum, a difference or a ratio with a plain value of the same kind on one side: the other side's species.
    const given = new Map<Part, string>()
    const across = (p: Part) => {
      if (isToken(p)) return
      p.parts.forEach(across)
      if (p.kind !== NODE_KIND.binary) return
      const [left, op, right] = saidParts(p.parts)
      if (!left || !right || !isToken(op) || !SAME_SPECIES_ACROSS.has(op.text)) return
      for (const [mine, other] of [[left, right], [right, left]] as const) {
        if (!plain.includes(mine) || given.has(mine)) continue
        const otherValue = valueOf(written([other], given))
        const [only, ...more] = formulasOf(otherValue)
        const mineValue = valueOf(textOf(mine))
        if (only === undefined || more.length || !isQuantity(mineValue)) continue
        const bare = withoutSpecies(otherValue as Value)
        if (isQuantity(bare) && sameDimension(bare, mineValue)) given.set(mine, only)
      }
    }
    expression.forEach(across)
    if (given.size && works(given)) return this.adopt(line, given)

    // Otherwise, every choice for the values still plain (each species on the line, or none): the one whose result has fewest species.
    const left = plain.filter((p) => !given.has(p))
    const options = [undefined, ...formulas]
    if (options.length ** left.length > MOST_CHOICES) return undefined
    let best: { given: Map<Part, string>; count: number }[] = []
    for (let n = 0; n < options.length ** left.length; n++) {
      const choice = new Map(given)
      left.forEach((p, i) => {
        const formula = options[Math.floor(n / options.length ** i) % options.length]
        if (formula !== undefined) choice.set(p, formula)
      })
      const result = choice.size > given.size ? works(choice) : undefined
      if (!result) continue
      const count = speciesCount(result.value)
      if (!best.length || count < best[0].count) best = [{ given: choice, count }]
      else if (count === best[0].count) best.push({ given: choice, count })
    }
    if (best.length === 1) return this.adopt(line, best[0].given)
    if (best.length > 1) {
      // Which value could be of which species, said by the first one the choices differ on.
      const value = left.find((p) => new Set(best.map((b) => b.given.get(p))).size > 1) ?? left[0]
      const could = [...new Set(best.map((b) => b.given.get(value)).filter((f) => f !== undefined))]
      const name = textOf(value).trim()
      return {
        tex: '',
        error: `${name} has no species, and it could be of ${could.join(' or ')} here: say which, as in `
          + `${name} ${SPECIES_BRACES.open}${could[0]}${SPECIES_BRACES.close}.`,
      }
    }
    return undefined
  }

  /** The line, its plain values given the species chosen, as if typed after them (a quantity's in its node, `38.5 g {CO2}`, as the lexer reads it). */
  private adopt(line: LineInProgress, given: ReadonlyMap<Part, string>): undefined {
    line.rewrite((p) => {
      const formula = given.get(p)
      if (formula === undefined) return undefined
      const species = [token(TOKEN_KIND.space, SPACE), token(CHEM_TOKEN.species, `${SPECIES_BRACES.open}${formula}${SPECIES_BRACES.close}`)]
      return !isToken(p) && p.kind === NODE_KIND.quantity ? [node(p.kind, [...p.parts, ...species])] : [p, ...species]
    })
    return undefined
  }
}
