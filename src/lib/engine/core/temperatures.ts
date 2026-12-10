/**
 * Temperatures on a scale with a zero of its own (°C, °F): arithmetic works
 * them out in kelvin, as temperatures (the maths library's onOffsetScale), so
 * 2 × 20 °C is 586 K and 75 °C − 20 °C is 55 K. A change in temperature is
 * written in K, or as a difference of two temperatures.
 */
import { OP, findAll, isOp, isQuantity, onOffsetScale, unitParts, type Expr } from '../../maths/library/index.ts'
import { unwrap } from './nodes.ts'
import { isNumberWithUnit } from './products.ts'

/** The factors a product multiplies or divides by: `m * c * 10.0 celsius` is m, c and 10.0 °C (a number with its unit is one). */
function factorsOf(node: Expr): Expr[] {
  const bare = unwrap(node)
  if (isNumberWithUnit(bare) || !isOp(bare, OP.multiply, OP.divide)) return [bare]
  return bare.args.flatMap(factorsOf)
}

/** Whether a value is a quantity per degree of a scale with a zero of its own: a heat capacity in J/(g·°C). */
const perDegree = (value: unknown) => isQuantity(value) && unitParts(value).some((part) => part.offset && part.power < 0)

/**
 * A warning for a temperature (°C, °F) multiplied by a quantity per such
 * degree, `m * c * 10.0 celsius` with c in J/(g·°C): there a change in
 * temperature is the likely meaning, but a value in °C is a temperature, so
 * it's worked out in kelvin (283.15 K). Undefined if a line has none.
 */
export function readingAsChange(expr: Expr, valueOf: (node: Expr) => unknown): string | undefined {
  for (const product of findAll(expr, (n) => isOp(n, OP.multiply, OP.divide) && !isNumberWithUnit(n))) {
    const values = factorsOf(product).map((factor) => {
      try {
        return valueOf(factor)
      } catch {
        return undefined
      }
    })
    if (values.some(onOffsetScale) && values.some(perDegree)) {
      return 'A value in °C or °F is a temperature, so it\'s worked out in kelvin (10.0 °C as 283.15 K). '
        + 'For a change in temperature, write it in K (10.0 K) or as a difference of two temperatures (T_2 - T_1).'
    }
  }
  return undefined
}
