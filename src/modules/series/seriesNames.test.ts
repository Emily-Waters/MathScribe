/** A series' display name, `t:"Time" = [...]`: shown for the series, in its table's header and on its plot. */
import { describe, expect, it } from 'vitest'
import { last, lines, shown } from '../../test/helpers.ts'
import { PRINT_PALETTE, plotSvg } from './plotGraph.ts'
import { plotToLatex } from './plotLatex.ts'

const DATA = 't:"Time" = [0.10 s, 0.20 s]\nx:"Height h_0" = [1.0 m, 2.0 m]\n'

describe("a series' display name", () => {
  it('is shown in place of its name, on its line and where it is shown on its own', () => {
    const [t, x] = lines(DATA)
    expect(t.tex).toContain('\\text{Time} = ')
    expect(x.tex).toContain('\\text{Height }\\text{h}_{\\text{0}} = ')
    expect(last(`${DATA}t`).tex).toMatch(/^\\text\{Time\} = \\left\(0\.10/)
  })

  it('ends with the @scope it was given in, as the series does', () => {
    const src = '@scope(A) {\n    T:"Period" = [1.0 s, 2.0 s]\n}\n@scope(B) {\n    T = 3.0 s\n    y = T * 2\n}'
    expect(last(src).tex).toMatch(/^y = T\\times 2 = /)
    // Outside a block, it's the sheet's, inside one too.
    expect(last('T:"Period" = [1.0 s, 2.0 s]\n@scope(A) {\n    T\n}').tex).toMatch(/^\\text\{Period\} = /)
  })

  it("names its values and slices; its other settings are its values'", () => {
    expect(last(`${DATA}t[1]`).tex).toMatch(/^\\text\{Time\}_\{1\} = /)
    expect(last(`${DATA}t[1:2]`).tex).toMatch(/^\\text\{Time\}_\{1:2\} = /)
    expect(last(`${DATA}w = t[1] + t[2]`).tex).toMatch(/^w = \\text\{Time\}_\{1\}\+ \\text\{Time\}_\{2\} = /)
    expect(shown('m:"Mass":3 = [1 kg, 2 kg]\nm[2]')).toBe('\\textMass_2 = 2.00 kg')
  })

  it('names the rows of a series worked out by a rule, and the series it uses', () => {
    expect(last(`${DATA}v:"Speed" = [x / t]`).tex)
      .toMatch(/^\\text\{Speed\}_\{i\} = \\frac\{\\text\{Height \}\\text\{h\}_\{\\text\{0\},i\}\}\{\\text\{Time\}_\{i\}\} = /)
  })

  it('is not lent to a name that starts with the series’ name, or to that name’s rows', () => {
    const source = 'L:"Length" = [1.0 m, 2.0 m]\nL_s:"String" = [1.0 m, 2.0 m]\n'
    expect(last(`${source}z = [L_s * 2]`).tex).toMatch(/^z_\{i\} = \\text\{String\}_\{i\}\\times 2/)
    expect(last(`${source}T = 2.0 s\nL_sec = @solve(T = 2 * pi * sqrt(L_sec / @g), L_sec)`).tex).not.toContain('Length')
  })

  it('is set apart with × in a product, as a variable’s display name is', () => {
    expect(last('M = 2.0 g/mL\nV:"Volume of NaOH" = [1.0 mL, 2.0 mL]\nm = [M * V]').tex).toMatch(/^m_\{i\} = M\\times \\text\{Volume of NaOH\}_\{i\}/)
  })

  it('names the uncertainty of one of its values', () => {
    expect(last('d:"$x$" = [1.0 m pm 0.1 m, 2.0 m pm 0.1 m]\ndelta d[2]').tex).toMatch(/^\\delta x_\{2\} = /)
  })

  it('can be made by a template', () => {
    expect(shown('massName(x) = "Mass of {{x}}"\nm:massName(ball) = [1 kg, 2 kg]')).toContain('Mass of ball = ')
  })

  it('is gone when the series is made again without one', () => {
    expect(last(`${DATA}t = [1 s, 2 s]\nt`).tex).toMatch(/^t = /)
  })

  it("heads the series' column in a table", () => {
    const table = last(`${DATA}@table(t, x)`).tex
    expect(table).toContain('\\text{Time}\\,\\left[\\mathrm{s}\\right]')
    expect(table).toContain('\\text{Height }\\text{h}_{\\text{0}}\\,\\left[\\mathrm{m}\\right]')
  })

  it("labels a plot's axes and legend, in the drawing and in LaTeX", () => {
    const plot = last(`${DATA}@plot(t, x)`).plot!
    const svg = plotSvg(plot, PRINT_PALETTE)
    expect(svg).toContain('>Time [s]<')
    expect(svg).toContain('Height h<tspan baseline-shift="sub" font-size="75%">0</tspan> [m]')
    const tex = plotToLatex(plot)
    expect(tex).toContain('xlabel={$\\text{Time}\\,\\left[\\mathrm{s}\\right]$}')
    const several = plotToLatex(last(`${DATA}y:"Depth" = [3.0 m, 4.0 m]\n@plot(t, x, y)`).plot!)
    expect(several).toContain('\\addlegendentry{$\\text{Depth}$}')
  })

  it("names the series in a plot's fit equation", () => {
    expect(last(`${DATA}@plot(t, x; fit linear)`).tex)
      .toMatch(/^\\text\{Height \}\\text\{h\}_\{\\text\{0\}\} = \\left\(.*\\right\) \\text\{Time\} \+ /)
  })

  it('makes its statistics, and their uncertainties, from it', () => {
    expect(last(`${DATA}t.avg`).tex).toMatch(/^\\overline\{\\text\{Time\}\} = \\frac\{1\}\{2\}\\sum_\{i=1\}\^\{2\} \\text\{Time\}_\{i\}/)
    expect(last(`${DATA}delta t.avg`).tex).toMatch(/^\\delta \\overline\{\\text\{Time\}\} = /)
    expect(last(`${DATA}t.std`).tex).toMatch(/^\\sigma_\{\\text\{Time\}\} = /)
  })

  it("gives way to a plot's own axis label", () => {
    const plot = last(`${DATA}@plot(t, x; xlabel "Elapsed")`).plot!
    expect(plotSvg(plot, PRINT_PALETTE)).toContain('>Elapsed [s]<')
  })
})
