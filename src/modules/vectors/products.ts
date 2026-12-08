/**
 * The cross product, with a vector in a plane taken as one in space: ⟨x, y⟩ is
 * ⟨x, y, 0⟩, so a torque worked out from two vectors in the plane, `cross(r, F)`,
 * is ⟨0, 0, τ⟩ (the library's own cross takes only vectors of three).
 */
import { type LibraryFunction, type Value, isTuple, multiply, subtract, tupleOf, valuesOf } from '../../lib/plugin.ts'
import { PLANE_AXES, SPACE_AXES } from './syntax.ts'

/** A vector's components in space: one in a plane with a z of 0, in its own unit (0 m for ⟨0.40, 0⟩ m), or undefined if it's neither. */
function inSpace(v: Value): Value[] | undefined {
  if (!isTuple(v)) return undefined
  const values = valuesOf(v)
  if (values.length === SPACE_AXES) return values
  return values.length === PLANE_AXES ? [...values, multiply(0, values[0])] : undefined
}

/**
 * cross(a, b) for vectors of two or three components, either way; anything else
 * (vectors of four, a matrix) is left to the library's own, `library`, which says what's wrong.
 */
export const crossProduct = (library: LibraryFunction) => (a: Value, b: Value): Value => {
  const u = inSpace(a)
  const v = inSpace(b)
  if (!u || !v) return (library as (a: Value, b: Value) => Value)(a, b)
  const [ux, uy, uz] = u
  const [vx, vy, vz] = v
  return tupleOf([
    subtract(multiply(uy, vz), multiply(uz, vy)),
    subtract(multiply(uz, vx), multiply(ux, vz)),
    subtract(multiply(ux, vy), multiply(uy, vx)),
  ])
}
