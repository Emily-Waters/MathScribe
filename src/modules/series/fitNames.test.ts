import { describe, expect, it } from 'vitest'
import { last, readable, sheet, written } from '../../test/helpers.ts'
import { BLOCK_KIND } from '../../lib/sheet/blocks.ts'
import { memberName, symbolTex } from '../../lib/plugin.ts'
import { FIT } from './syntax.ts'

const data = 't = [0.10 s, 0.20 s, 0.30 s, 0.40 s]\nx = [0.051 m, 0.098 m, 0.152 m, 0.199 m]\n'

describe('a named plot\'s fit, as the series module says it', () => {
  it('typesets its R² and reduced χ² as written by hand, and other members as any', () => {
    expect(symbolTex(memberName('p', FIT.r2))).toBe('R^{2}_{p}')
    expect(symbolTex(memberName('p', FIT.chi2))).toBe('\\chi^{2}_{\\nu,p}')
    expect(symbolTex(memberName('p', FIT.slope))).toBe('\\mathrm{slope}_{p}')
  })

  it('explains a missing slope (no fit) and a missing χ² (no weighted fit)', () => {
    expect(last(`${data}p = @plot(t, x)\nv = p.slope`).error).toMatch(/only with a fit\. Add fit linear/)
    expect(last(`${data}p = @plot(t, x; fit linear)\nc = p.chi2`).error).toMatch(/χ² only for a weighted fit/)
  })

  it('can be read straight off the call, the plot made but not drawn: its fit typeset as what it plots', () => {
    expect(readable(last(`${data}v = @plot(t, x; fit linear).slope`).tex)).toBe(readable(last(`${data}@plot(t, x; fit linear)\nv = x.slope`).tex))
    expect(last(`${data}r = @plot(t, x; fit linear).r2`).tex).toContain('R^{2}_{x}')
    // (A series it draws is that series, with its statistics.)
    expect(readable(last(`${data}a = @plot(t, x; fit linear).x.avg`).tex)).toBe(readable(last(`${data}a = x.avg`).tex))
    // (In text too, as a value: {{…}}.)
    const text = sheet(`${data}> The mean is {{@plot(t, x; fit linear).x.avg}}.`).blocks.find((b) => b.kind === BLOCK_KIND.text)
    expect(text && 'text' in text ? written(text.text) : '').toBe('The mean is $\\left(0.13 \\pm 0.03\\right)\\,\\mathrm{m}$.')
    expect(last(`${data}v = @plot(t, x).slope`).error).toBe('@plot(t, x).slope isn\'t one of its members: it has .t, .x.')
  })

  it('has a plain number for a slope whose units cancel, and works with it', () => {
    // (A Gran plot: V·10^−pH, in mL, against V in mL.)
    const gran = 'V = [16.00 mL, 18.00 mL, 20.00 mL, 22.00 mL]\npH = [5.04, 5.21, 5.42, 5.76]\nG = [V * 10^(-pH)]\np = @plot(V, G; fit linear)\n'
    expect(last(`${gran}s = p.slope`).error).toBeUndefined()
    expect(readable(last(`${gran}s = p.slope`).tex)).toBe('s = slope_p = (-1.79 ± 0.02)e-5')
    expect(readable(last(`${gran}V_eq = -p.intercept / p.slope`).tex)).toMatch(/ = \(24\.2 ± 0\.4\) mL$/)
    // m against mm: the ratio, ×1000.
    const ruler = 'd = [1.0 mm, 2.0 mm, 3.0 mm]\nL = [1.0 m, 2.1 m, 3.0 m]\n'
    expect(readable(last(`${ruler}p = @plot(d, L; fit linear)\ns = p.slope`).tex)).toBe('s = slope_p = 1000 ± 60')
  })
})
