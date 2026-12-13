/**
 * A vector's looks: ⟨3.0, 4.0⟩ N, or with unit vectors, (3.0 î + 4.0 ĵ) N with
 * `F:ijk`; and its name with an arrow, F⃗. Which tuples are vectors, and how
 * they're drawn (a TupleLooks part), and how a bracketed list is written as one.
 */
import { attachUnit, TEX_SIGN, type LookSetting, type TupleLook, TupleLooks } from '../../lib/plugin.ts'
import { hasVector } from './grammar.ts'
import {
  LETTER_TEX, NAME_TEX, UNIT_VECTOR_SETTING, UNIT_VECTOR_TEX, VECTOR_ARROW, VECTOR_BRACKETS, VECTOR_FUNCTION, VECTOR_LOOK, VECTOR_LOOKS,
  type VectorLook,
} from './syntax.ts'

/** Whether a look is a vector's. */
const isVectorLook = (look: TupleLook | undefined): look is VectorLook => (VECTOR_LOOKS as readonly (string | undefined)[]).includes(look)

export class VectorLooks extends TupleLooks {
  readonly typedFunctions: readonly string[] = [VECTOR_FUNCTION]

  override ofFunction(name: string): TupleLook | undefined {
    return name === VECTOR_FUNCTION ? VECTOR_LOOK.angle : undefined
  }

  override ofWritten(text: string): TupleLook | undefined {
    return hasVector(text) ? VECTOR_LOOK.angle : undefined
  }

  /** With unit vectors if any vector it's made from is (`F:ijk`), else ⟨…⟩ if it's made from a vector at all. */
  override choose(looks: readonly (TupleLook | undefined)[]): TupleLook | undefined {
    if (looks.includes(VECTOR_LOOK.unitVectors)) return VECTOR_LOOK.unitVectors
    return looks.includes(VECTOR_LOOK.angle) ? VECTOR_LOOK.angle : undefined
  }

  /** `F:ijk`: with unit vectors. */
  override ofSettings(settings: readonly string[]): LookSetting | undefined {
    return settings.includes(UNIT_VECTOR_SETTING)
      ? { look: VECTOR_LOOK.unitVectors, notATuple: `:${UNIT_VECTOR_SETTING} is ignored because the result isn't a vector.` }
      : undefined
  }

  /** ⟨3.0, 4.0⟩ N, or with unit vectors, (3.0 î + 4.0 ĵ) N (a vector of 2 or 3 values; others in ⟨…⟩). */
  override tex(values: readonly string[], sharedUnit: string, look: TupleLook): string | undefined {
    if (!isVectorLook(look)) return undefined
    if (look === VECTOR_LOOK.unitVectors && values.length >= 2 && values.length <= UNIT_VECTOR_TEX.length) {
      // 3.0 î − 4.0 ĵ: each value's sign joins the terms.
      const sum = values.map((tex, i) => {
        const negative = tex.startsWith(TEX_SIGN.minus)
        const term = `${negative ? tex.slice(1) : tex}\\,${UNIT_VECTOR_TEX[i]}`
        if (i === 0) return negative ? `-${term}` : term
        return `${negative ? TEX_SIGN.minus : TEX_SIGN.plus} ${term}`
      }).join(' ')
      // (Plain brackets: \left( would grow to fit the hats.)
      return sharedUnit ? attachUnit(`(${sum})`, sharedUnit) : sum
    }
    return attachUnit(`${VECTOR_BRACKETS.open}${values.join(', ')}${VECTOR_BRACKETS.close}`, sharedUnit)
  }

  /** A vector's name with an arrow over it, F⃗, its subscript outside (F⃗_net). */
  override nameTex(nameTex: string, look: TupleLook): string | undefined {
    if (!isVectorLook(look)) return undefined
    const { base, subscript = '' } = NAME_TEX.exec(nameTex)!.groups!
    const arrow = LETTER_TEX.test(base) ? VECTOR_ARROW.letter : VECTOR_ARROW.wide
    return `${arrow}{${base}}${subscript}`
  }

  /** `(a, b)`: for a vector, write <a, b>. */
  override bareHint(bare: string): string {
    return `for a vector, write <${bare.slice(1, -1)}>`
  }
}
