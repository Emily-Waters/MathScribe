/**
 * Significant figures of what a line works out, as the Calculator counts them:
 * from the numbers as typed, the variables it uses, and the functions it calls,
 * by the rules for × ÷, + − and powers. (Counting and formatting a single
 * number's sig figs is maths/sigfigs.ts.)
 */
import { EXACT, countSigFigs, decimalPlaceOf, hasAmbiguousZeros, isMeasuredLiteral, lastPlace, sigFigsFromPlace } from '../../maths/sigfigs.ts'
import {
  ARITHMETIC, COMPARISONS, FN, OP, baseMagnitude, kelvinOf, magnitude, onOffsetScale, isCall, isComparisonChain, isConditional, isConstant, isOp, isOperator, isParen, isQuantity, isSymbol,
  type Expr,
} from '../../maths/library/index.ts'
import { isLitCall, isUnitCall, unitCallText } from './tex.ts'
import { isPureNumber, unwrap } from './nodes.ts'
import { typedAs } from './numbers.ts'

/** What sig figs need of the Calculator they're counted for. */
export interface SigFigsHost {
  /** A part of a line worked out on its own (throws if it can't be). */
  valueOf(node: Expr): unknown
  /** A variable's sig figs, if it's one. */
  variableSigFigs(name: string): number | undefined
  /** The sig figs a function of the sheet's declares its result has (`f(x):3 = …`), if it's one that does. */
  declaredSigFigs(functionName: string): number | undefined
  /** A call's sig figs, as worked out when its working was traced, if it was. */
  tracedSigFigs(call: Expr): number | undefined
  /** Whether a module says a number with a unit is an exact count (`2 mol {X}`, from a balanced equation). */
  isExactCount(number: Expr, unit: Expr, literals: Map<number, string>): boolean
  /** Whether a name is one of the sheet's own functions (which may be called log or exp, and then follow no rule of the library's). */
  isSheetFunction(name: string): boolean
}

/** The library's logarithms: their results keep as many decimal places as their argument has sig figs. */
const LOGARITHMS: ReadonlySet<string> = new Set([FN.log, FN.log10, FN.log2])

export class SigFigs {
  private readonly host: SigFigsHost
  /** Set while counting when a sum or difference is smaller than its terms' precision: it has none, so one is shown. */
  lost = false

  constructor(host: SigFigsHost) {
    this.host = host
  }

  /** Numeric size of a subexpression in SI base units, for the addition rule (a temperature in kelvin: see operand). */
  private magnitude(node: Expr): number {
    try {
      const v = this.host.valueOf(node)
      if (typeof v === 'number') return v
      if (onOffsetScale(v)) return kelvinOf(v)
      if (isQuantity(v)) return baseMagnitude(v) ?? NaN
    } catch {
      /* not evaluable on its own */
    }
    return NaN
  }

  /**
   * Significant figures of an expression's result.
   *   - measured numbers (with a unit, or written with a decimal point or exponent)
   *     count as typed; integers without a unit are exact, e.g. the 2 in 2 * a * d
   *   - × ÷, powers and functions: the fewest sig figs among the inputs
   *   - logarithms: as many decimal places as their argument has sig figs; exponentials
   *     (exp(x), 10^x): as many sig figs as their exponent has decimal places
   *   - + −: rounded to the least precise decimal place among the terms
   */
  of(node: Expr, literals: Map<number, string>, measured: boolean): number {
    if (isParen(node)) return this.of(node.content, literals, measured)
    if (isConstant(node)) {
      if (typeof node.value !== 'number') return EXACT
      const text = typedAs(node, node.value, literals) ?? String(node.value)
      return measured || isMeasuredLiteral(text) ? countSigFigs(text) : EXACT
    }
    if (isUnitCall(node)) return EXACT
    // Written with extra precision (2.00, 1.2e3): always a measured value.
    if (isLitCall(node)) return countSigFigs(unitCallText(node))
    if (isSymbol(node)) return this.host.variableSigFigs(node.name) ?? EXACT
    // `cond ? a : b`: the sig figs of whichever it comes to.
    if (isConditional(node)) {
      let chosen = node.trueExpr
      try {
        if (this.host.valueOf(node.condition) !== true) chosen = node.falseExpr
      } catch { /* reported when the line is worked out */ }
      return this.of(chosen, literals, measured)
    }
    // A call to a function that declares its result's sig figs (`f(x):3 = …`).
    if (isCall(node)) {
      const declared = this.host.declaredSigFigs(node.fn.name)
      if (declared !== undefined) return declared
      // Otherwise its expression's, as worked out when its working was traced.
      const traced = this.host.tracedSigFigs(node)
      if (traced !== undefined) return traced
      const name = node.fn.name
      if (!this.host.isSheetFunction(name) && node.args.length) {
        if (LOGARITHMS.has(name)) return this.ofLogarithm(node, node.args[0], literals)
        if (name === FN.exp) return this.ofExponential(node.args[0], literals)
      }
    }
    if (isOperator(node)) {
      // A number with a unit is measured; unless a module says it's an exact count
      // (a whole number of a species, `2 mol {X}`, from a balanced equation).
      if (node.fn === OP.multiply && isUnitCall(node.args[1])) {
        const [number, unit] = node.args
        return this.of(number, literals, !this.host.isExactCount(number, unit, literals))
      }
      if (node.fn === OP.unaryMinus || node.fn === OP.unaryPlus) return this.of(node.args[0], literals, measured)
      if (node.fn === OP.add || node.fn === OP.subtract) {
        const terms = node.args.map((a) => ({ sf: this.operand(a, literals), x: this.magnitude(a) }))
        const total = this.magnitude(node)
        if (Number.isNaN(total) || terms.some((t) => Number.isNaN(t.x))) return Math.min(...terms.map((t) => t.sf))
        return this.atLeastOne(sigFigsFromPlace(total, Math.max(...terms.map((t) => lastPlace(t.x, t.sf)))))
      }
      // An exponent written as plain numbers (^0.5, ^(3/2), ^(-0.5)) is part of the
      // formula, not a measurement, so only the base limits the sig figs.
      if (node.fn === OP.pow && isPureNumber(node.args[1])) return this.operand(node.args[0], literals)
      // An exact base to a measured power (10^x, e^x) is an exponential.
      if (node.fn === OP.pow && this.of(node.args[0], literals, false) === EXACT) return this.ofExponential(node.args[1], literals)
    }
    let sf = EXACT
    node.forEach((child, path) => {
      if (path === 'fn') return
      // A measured zero passed to a function (cos 0.00°, exp(0.00)) has decimal places,
      // not relative precision, and the result (1) is known far better than that
      // count suggests, so it doesn't limit the sig figs.
      if (isCall(node) && this.magnitude(child) === 0) return
      sf = Math.min(sf, isOperator(node) && ARITHMETIC.has(node.fn) ? this.operand(child, literals) : this.of(child, literals, false))
    })
    return sf
  }

  /**
   * The sig figs of a value arithmetic works with. A temperature on a scale
   * with a zero of its own (75.0 °C) is worked out in kelvin (the maths
   * library's onOffsetScale), keeping its decimal place: 348.2 K, 4 sig figs,
   * and 0 °C is 273 K, 3.
   */
  private operand(node: Expr, literals: Map<number, string>): number {
    const sf = this.of(node, literals, false)
    if (sf === EXACT) return sf
    let value: unknown
    try {
      value = this.host.valueOf(node)
    } catch {
      return sf
    }
    if (!onOffsetScale(value)) return sf
    const own = magnitude(value)
    const place = own !== 0 ? lastPlace(own, sf) : this.zeroPlace(node, literals, sf)
    return this.atLeastOne(sigFigsFromPlace(kelvinOf(value), place))
  }

  /**
   * A zero's decimal place: from its text where it's typed (0 °C, 0.0 °C);
   * else as its sig figs count a zero's ("0.00" has 2), though a variable's
   * 0.0, like 0, has 1, so is taken to the units place.
   */
  private zeroPlace(node: Expr, literals: Map<number, string>, sf: number): number {
    const bare = unwrap(node)
    if (isOperator(bare) && bare.fn === OP.multiply && isUnitCall(bare.args[1])) {
      const number = bare.args[0]
      if (isLitCall(number)) return decimalPlaceOf(unitCallText(number))
      if (isConstant(number) && typeof number.value === 'number') return decimalPlaceOf(typedAs(number, number.value, literals) ?? String(number.value))
    }
    return sf === 1 ? 0 : -sf
  }

  /**
   * A logarithm's sig figs: as many decimal places as its argument has sig
   * figs (ln 4.0 = 1.39), since its whole-number part only says where the
   * argument's point is. As any function's if its value can't be had alone, or is 0.
   */
  private ofLogarithm(node: Expr, argument: Expr, literals: Map<number, string>): number {
    const sf = this.of(argument, literals, false)
    const value = this.magnitude(node)
    if (sf === EXACT || Number.isNaN(value) || value === 0) return sf
    return this.atLeastOne(sigFigsFromPlace(value, -sf))
  }

  /**
   * An exponential's sig figs (exp(x), 10^x): as many as its exponent has
   * decimal places (exp(1.4) = 4), the reverse of a logarithm. Exact for an
   * exponent of 0 (a measured zero's result, 1, is known far better than it);
   * as any function's if the exponent's value can't be had alone.
   */
  private ofExponential(exponent: Expr, literals: Map<number, string>): number {
    const sf = this.of(exponent, literals, false)
    const x = this.magnitude(exponent)
    if (Number.isNaN(x)) return sf
    if (sf === EXACT || x === 0) return EXACT
    return this.atLeastOne(-lastPlace(x, sf))
  }

  /** Sig figs counted by a rule that can leave none (a result smaller than its precision): one is shown, and that's noted. */
  private atLeastOne(sf: number): number {
    if (sf < 1) this.lost = true
    return Math.max(1, sf)
  }

  /** Whole numbers like `300 m` whose trailing zeros won't count. */
  ambiguousLiterals(node: Expr, literals: Map<number, string>): string[] {
    const found = new Set<string>()
    const visit = (n: Expr, measured: boolean) => {
      n = unwrap(n)
      if (isConstant(n)) {
        const text = typedAs(n, n.value, literals) ?? String(n.value)
        if (measured && hasAmbiguousZeros(text)) found.add(text)
      } else if (isOp(n, OP.multiply) && isUnitCall(n.args[1])) {
        visit(n.args[0], true)
      } else if (isOp(n, OP.unaryMinus)) {
        visit(n.args[0], measured)
      } else if (isConditional(n)) {
        // A condition's numbers are limits to compare with (x > 10 N), not measurements.
        visit(n.trueExpr, false)
        visit(n.falseExpr, false)
      } else if (isComparisonChain(n) || (isOperator(n) && COMPARISONS.has(n.fn))) {
        // (Nor on a comparison of its own: ok = x < 300 m.)
      } else {
        n.forEach((c) => visit(c, false))
      }
    }
    visit(node, false)
    return [...found]
  }
}
