/** `t = […]`: a series on one line, its values listed or worked out row by row from other series. */
import { describe, expect, it } from 'vitest'
import { lines, readable, value } from '../test/helpers.ts'

/** The last line of a sheet that makes a series: `name = […]`, or `name = m[2:4]`. */
const made = (source: string) => lines(source).filter((l) => /^\S* ?= ?\S*\[|^\[/.test(l.source)).at(-1)!
/** It as text: its values' commas and gap, and its count, tidied too. */
const shown = (source: string) => readable(made(source).tex)
  .replace(/,\\ /g, ', ').replace(/\\ldots/g, '…').replace(/\\quad \\text/, '  ')

const FORCES = 'F = [2.00 N, 3.00 N, 10.0 N]\n'

describe('a series in square brackets', () => {
  it('keeps a comma in words in quotes in its value, shown without the quotes', () => {
    expect(lines('s = ["KBr, solid", "KCl"]\nw = s[1]').at(-1)!.tex).toBe('w = s_{1} = \\text{KBr, solid}')
    expect(lines('letters = ["a", "b", "c"]\nw = letters[2]').at(-1)!.tex).toBe('w = \\mathrm{letters}_{2} = \\text{b}')
    // (A formula in braces in it is drawn as one, as in a sheet's text.)
    expect(lines('s = ["{KCl}"]\nw = s[1]').at(-1)!.tex).toContain('\\ce{KCl}')
  })

  it('draws LaTeX in words as maths, its backslashes as typed', () => {
    expect(lines('name = "$x^2$"').at(-1)!.tex).toBe('\\mathrm{name} = {x^2}')
    const angles = String.raw`a = ["$\theta_0$", "$\frac{\nu}{2}$", "at $\beta$ \\ \t"]`
    expect(lines(`${angles}\nw = a[1]`).at(-1)!.tex).toBe('w = a_{1} = {\\theta_0}')
    expect(lines(`${angles}\nw = a[2]`).at(-1)!.tex).toBe('w = a_{2} = {\\frac{\\nu}{2}}')
    // (Only \" and \\ are escapes: \t is a backslash and a t, not a tab.)
    expect(lines(`${angles}\nw = a[3]`).at(-1)!.tex).toBe('w = a_{3} = \\text{at }{\\beta}\\text{ \\textbackslash{} \\textbackslash{}t}')
  })

  it('shows a quote escaped in words, \\", as a typographic one', () => {
    expect(lines(String.raw`q = "say \"hi\""`).at(-1)!.tex).toBe('q = \\text{say “hi”}')
  })

  it('makes a series of the values listed, as typed', () => {
    const source = 't = [1.52 s, 1.48 s, 1.55 s]\n'
    expect(value(`${source}w = t[2]`)).toBe('1.48 s')
    expect(value(`${source}t.count`)).toBe('3')
    expect(value(`${source}w = t.avg`)).toMatch(/^\(1\.52 ± 0\.02\) s$/)
    expect(shown(source)).toMatch(/^t = \(1\.52, 1\.48, 1\.55\) s\s+3 values$/)
  })

  it('keeps each value’s own uncertainty and settings on the name', () => {
    expect(value('x = [2.0 m pm 0.1 m, 3.0 m]\nw = x[1]')).toBe('(2.0 ± 0.1) m')
    expect(value('L:cm = [1.500 m, 2.000 m]\nw = L[2]')).toBe('200.0 cm')
  })

  it('works a series out row by row from another and a single value', () => {
    const source = `${FORCES}g_0 = 9.81 m/s^2\nm = [F / g_0]\n`
    expect(value(`${source}w = m[1]`)).toBe('0.204 kg')
    expect(value(`${source}w = m[3]`)).toBe('1.02 kg')
    expect(value(`${source}m.count`)).toBe('3')
    expect(made(source).tex).toMatch(/^m_\{i\} = \\frac\{F_\{i\}\}\{g_\{0\}\} = /)
    expect(shown(source)).toMatch(/ = \(0\.204, 0\.306, 1\.02\) kg\s+3 values$/)
    // A constant in the rule is shown as itself.
    expect(made(`${FORCES}m = [F / @g]`).tex).toMatch(/^m_\{i\} = \\frac\{F_\{i\}\}\{g\} = /)
  })

  it('carries a single value’s uncertainty into every row, as one source', () => {
    const source = `${FORCES}g_0 = 9.8 m/s^2 pm 0.2 m/s^2\nm = [F / g_0]\n`
    expect(value(`${source}w = m[2]`)).toBe('(0.306 ± 0.006) kg')
    // The same source in every row: m[1] - m[1] has none, and nor does a difference of two rows scaled alike.
    expect(value(`${source}w = m[2] - m[2]`)).toBe('0 kg')
  })

  it('works one out from two series, row by row', () => {
    const source = 'd = [3.50 m, 3.48 m, 3.52 m]\nt = [1.21 s, 1.17 s, 1.24 s]\nv = [d / t]\n'
    expect(value(`${source}w = v[2]`)).toBe('2.97 m/s')
    expect(made(source).warning).toBeUndefined()
  })

  it('uses the rows every series has, with a warning when they differ', () => {
    const source = 'd = [3.50 m, 3.48 m, 3.52 m, 3.47 m]\nt = [1.21 s, 1.17 s, 1.24 s]\nv = [d / t]\n'
    expect(value(`${source}v.count`)).toBe('3')
    expect(made(source).warning).toBe('d has 4 values and t has 3 values: v uses the 3 rows both have. Slice them to choose: d[1:3].')
  })

  it('works out a rule from slices, renumbered from 1', () => {
    const source = 'd = [3.50 m, 3.48 m, 3.52 m, 3.47 m]\nt = [1.21 s, 1.17 s, 1.24 s, 1.19 s]\nv = [d[2:3] / t[2:3]]\n'
    expect(value(`${source}v.count`)).toBe('2')
    expect(value(`${source}w = v[2]`)).toBe('2.84 m/s')
    expect(made(source).warning).toBeUndefined()
    expect(lines(`${source}w = v[3]`).at(-1)!.error).toBeDefined()
  })

  it('writes a slice in a rule by the series’ member in row i, so two slices read apart', () => {
    const pH = 'pH = [2.88, 3.44, 3.71, 3.91]\n'
    expect(shown(`${pH}d = [pH[2:] - pH[:3]]`)).toMatch(/^d_i = pH_i\+1- pH_i = \(0\.56, 0\.27, 0\.20\)/)
    expect(shown(`${pH}e = [pH[::2]]`)).toMatch(/^e_i = pH_2i-1 = /)
    expect(shown(`${pH}f = [pH[2::2] * 2]`)).toMatch(/^f_i = pH_2i\\times 2 = /)
  })

  it('slices a series: from, to (both kept) and step, any left out, renumbered from 1, looked up not copied', () => {
    const source = 'm = [1.0 kg, 2.0 kg, 3.0 kg, 4.0 kg, 5.0 kg]\n'
    const listed = (slice: string) => shown(`${source}z = ${slice}`).replace(/^z = .* = \(/, '(')
    expect(listed('m[2:4]')).toMatch(/^\(2\.0, 3\.0, 4\.0\) kg\s+3 values$/)
    expect(listed('m[::2]')).toMatch(/^\(1\.0, 3\.0, 5\.0\) kg/)
    expect(listed('m[4:]')).toMatch(/^\(4\.0, 5\.0\) kg/)
    expect(listed('m[:2]')).toMatch(/^\(1\.0, 2\.0\) kg/)
    expect(listed('m[1:5:2]')).toMatch(/^\(1\.0, 3\.0, 5\.0\) kg/)
    expect(value(`${source}z = m[2:4]\nw = z[1]`)).toBe('2.0 kg')
    expect(value(`${source}w = m[2:4].avg`)).toBe('(3.0 ± 0.6) kg')
    expect(value(`${source}w = m[::2].count`)).toBe('3')
    // The same values: a slice's member minus its series' is exactly 0.
    expect(value('m = [1.0 kg pm 0.1 kg, 2.0 kg pm 0.1 kg]\nz = m[2:]\nw = z[1] - m[2]')).toBe('0 kg')
  })

  it('shows a series’ values in one unit, the first’s, not each with its own prefix', () => {
    expect(shown('x = [1500 m, 20 m, 0.5 m]')).toMatch(/^x = \(1500, 20, 0\.5\) m/)
    expect(shown('h = [2.5, 3.0, 12.5]\nc = [10^(-h) * 1.000 M]')).toMatch(/= \(3, 1, 3e-10\) mM/)
    expect(shown('x = [1.0 m pm 0.1 m, 2000 m pm 100 m]')).toMatch(/^x = \(1\.0 ± 0\.1, 2000 ± 100\) m/)
    // (Of different kinds, each its own.)
    expect(shown('x = [1500 m, 2 s]')).toMatch(/^x = \(1500 m, 2 s\)/)
  })

  it('says how many rows of a condition kept as a series hold', () => {
    expect(readable(lines('V = [1 mL, 2 mL, 3 mL, 4 mL]\nk = [2 mL <= V <= 3 mL]').at(-1)!.tex)).toMatch(/4 values\\text, 2 true$/)
  })

  it('reads a value off the data between two readings, with @interp', () => {
    const src = 'V = [10.0 mL, 12.0 mL, 14.0 mL]\npH = [4.60, 4.73, 4.88]\n'
    expect(readable(lines(`${src}p = @interp(V, pH, 12.15 mL)`).at(-1)!.tex)).toMatch(/^p = pH_2\+\\frac\(pH_3- pH_2\) \(12\.15 mL- V_2\)V_3- V_2 = .* = 4\.74$/)
    expect(value(`${src}p = 2 * @interp(V, pH, 11 mL)`)).toBe('9.33')
    // (Counting down too.)
    expect(value('x = [3.0 m, 2.0 m, 1.0 m]\ny = [30. s, 20. s, 10. s]\np = @interp(x, y, 1.5 m)')).toBe('15 s')
    expect(lines(`${src}p = @interp(V, pH, 20 mL)`).at(-1)!.error).toBe('20 mL is outside V\'s values: @interp only reads between two of them.')
    expect(lines(`${src}p = @interp(V, pH)`).at(-1)!.error).toMatch(/^@interp takes/)
  })

  it('counts a slice’s bound below 0 from the end, −1 the last member', () => {
    const source = 'm = [1.0 kg, 2.0 kg, 3.0 kg, 4.0 kg, 5.0 kg]\n'
    const listed = (slice: string) => shown(`${source}z = ${slice}`).replace(/^z = .* = \(/, '(')
    expect(listed('m[:-2]')).toMatch(/^\(1\.0, 2\.0, 3\.0, 4\.0\) kg\s+4 values$/)
    expect(listed('m[-2:]')).toMatch(/^\(4\.0, 5\.0\) kg\s+2 values$/)
    expect(listed('m[-4:-2:2]')).toMatch(/^\(2\.0, 4\.0\) kg/)
    expect(shown(`${source}z = m[:-2]`)).toMatch(/^z = m_\{:-2\}|^z = m_:-2/)
    // Neighbouring differences, whatever the count.
    const pH = 'pH = [2.88, 3.44, 3.71, 3.91]\n'
    expect(shown(`${pH}d = [pH[2:] - pH[:-2]]`)).toMatch(/^d_i = pH_i\+1- pH_i = \(0\.56, 0\.27, 0\.20\)/)
    expect(shown(`${pH}e = [pH[-2:] * 2]`)).toMatch(/^e_i = pH_i\+2\\times 2 = \(7\.42, 7\.82\)/)
  })

  it('makes a range: from and to (both kept), and step (1 if it\'s left out), in the from\'s unit, to its decimal places', () => {
    expect(shown('t = [0 s:2.0 s:0.5 s]')).toMatch(/^t = \(0, 0\.5, 1\.0, 1\.5, 2\.0\) s\s+5 values$/)
    expect(shown('n = [1:5]')).toMatch(/^n = \(1, 2, 3, 4, 5\)\s+5 values$/)
    expect(shown('k = [10:0:-5]')).toMatch(/^k = \(10, 5, 0\)/)
    expect(shown('r = [0 s:500 ms:100 ms]')).toMatch(/^r = \(0, 0\.1, 0\.2, 0\.3, 0\.4, 0\.5\) s/)
    expect(value('t = [0 s:2.0 s:0.1 s]\nw = t.count')).toBe('21')
    expect(value('t = [0.10 s:0.30 s:0.10 s]\nw = t[3]')).toBe('0.30 s')
  })

  it('replaces a series made again', () => {
    const source = 't = [1.0 s, 2.0 s, 3.0 s]\nt = [5.0 s, 6.0 s]\n'
    expect(value(`${source}t.count`)).toBe('2')
    expect(value(`${source}w = t[1]`)).toBe('5.0 s')
  })

  it('shows just the rule in @steps.only.name.sym, and just the values in @steps.only.name.val.unc', () => {
    const inSteps = (chain: string) => `${FORCES}@steps.${chain} {\n    m = [F / 2]\n}`
    expect(shown(inSteps('only.name.sym'))).not.toMatch(/kg/)
    expect(shown(inSteps('only.name.val.unc'))).toMatch(/^m = \(1\.00, 1\.50, 5\.00\) N\s+3 values$/)
  })

  it('is made from itself by copying its values, not looking itself up for ever', () => {
    const t = 't = [1.0 s, 2.0 s, 3.0 s]\n'
    expect(value(`${t}t = t\nw = t.avg`)).toBe('(2.0 ± 0.6) s')
    expect(value(`${t}t = t[2:3]\nw = t.avg`)).toBe('(2.5 ± 0.5) s')
    expect(value(`${t}z = t[2:3]\nz = z\nw = z[1]`)).toBe('2.0 s')
    // (A display name ending in a subscript takes a row's after it: T^2_{1,1}, not T^2_1_{1}.)
    expect(lines(`T:"$T^2_1$" = [1.0 s, 2.0 s]\nT:"$T^2_1$" = T\nT.avg`).at(-1)!.tex).toContain('T^2_{1,1} + T^2_{1,2}')
  })

  it('shows a series on a line of its own, without =, keeping it under no name', () => {
    const data = 'n = 15\nt = [16.97701 s, 18.11826 s]\nP(t, n) = t / n\n'
    expect(lines(`${data}[P(t, n)]`).at(-1)!.tex).toBe('P\\left(t_{i}, n\\right) = \\left(1.131801,\\ 1.207884\\right)\\,\\mathrm{s}\\quad \\text{2 values}')
    expect(lines(`${data}[t / n]`).at(-1)!.tex).toMatch(/^\\frac\{t_\{i\}\}\{n\} = /)
    expect(lines(`${data}[t / n]`).at(-1)!.error).toBeUndefined()
    // (Nothing is kept: the series has no name, and no row of it is anyone's.)
    expect(lines(`${data}[t / n]\nt.count`).at(-1)!.tex).toMatch(/= 2$/)
  })

  it('writes a rule’s sum out with its values: past four rows, the first two, ⋯, and the last', () => {
    const tex = (n: number) => lines(`t = [${Array.from({ length: n }, (_, i) => `${i + 1}.0 s`).join(', ')}]\nk = [(t - t.avg)^2].sum`).at(-1)!.tex
    expect(tex(4)).toContain('{\\left(t_{3}- \\bar{t}\\right)}^{2}')
    expect(tex(7)).toContain('{\\left(t_{2}- \\bar{t}\\right)}^{2}+ \\cdots+{\\left(t_{7}- \\bar{t}\\right)}^{2} = {\\left(1.0\\,\\mathrm{s}- 4.0\\,\\mathrm{s}\\right)}^{2}')
    expect(tex(7)).not.toContain('t_{3}')
  })

  it('shows a series in its rule by its display name, a namespaced one too', () => {
    const tex = lines('T = [1.13 s, 1.21 s]\nsquared.T:"$T^2$" = [T^2]\nL = [30.8 cm, 35.9 cm]\ng = [L / squared.T]').at(-1)!.tex
    expect(tex).toMatch(/^g_\{i\} = \\frac\{L_\{i\}\}\{T\^2_\{i\}\} = /)
  })

  describe('a function that works row by row, its rule in square brackets', () => {
    const data = 'L = [30.8 cm pm 0.5 cm, 35.9 cm pm 0.5 cm]\nT = [1.13 s pm 0.01 s, 1.21 s pm 0.01 s]\n'
    const G = 'G(L, T):"$g$" = [4 * pi^2 * L / T^2]\n'

    it('is shown as its rule, in a row', () => {
      expect(lines(G).at(-1)!.tex).toBe('g_{i} = \\frac{4 {\\pi}^{2} L_{i}}{{T_{i}}^{2}}')
      expect(lines('G(L, T) = [L / T^2]').at(-1)!.tex).toBe('G\\left(L, T\\right) = \\frac{L_{i}}{{T_{i}}^{2}}')
    })

    it('makes a series on a line that calls it with series, as its rule with them in would', () => {
      expect(lines(`${data}${G}exp.g = G(L, T)`).at(-1)!.tex).toBe('g_{\\mathrm{exp},i} = \\frac{4 {\\pi}^{2} L_{i}}{{T_{i}}^{2}} = '
        + '\\left(9.5 \\pm 0.2,\\ 9.7 \\pm 0.2\\right)\\,\\mathrm{m}/\\mathrm{s}^{2}\\quad \\text{2 values}')
      expect(value(`${data}${G}exp.g = G(L, T)\nw = exp.g.count`)).toBe('2')
      // (A value given with a series is the same in every row.)
      expect(value(`${data}${G}exp.g = G(L, 1.13 s)\nw = exp.g[1]`)).toBe('(9.52 ± 0.15) m/s^2')
    })

    it('is one value, called with values', () => {
      expect(value(`${G}h = G(30.8 cm, 1.13 s)`)).toBe('9.52 m/s^2')
    })

    it('is one formula', () => {
      expect(lines('G(L, T) = [L, T]').at(-1)!.error).toBe('A function\'s rule is one formula, worked out for each row: G(L, T) = [4 * pi^2 * L / T^2].')
    })
  })

  it('shows what @steps says on every series line: listed, a rule, a slice, on its own, taken apart', () => {
    const body = ['t = [1.21 s, 1.17 s, 1.24 s]', 'v = [2 * t]', 'z = t[2:3]', 't', '[a, ...rest] = t']
    const texOf = (chain: string) => lines(`@steps.${chain} {\n${body.map((b) => `    ${b}`).join('\n')}\n}`)
      .filter((l) => body.includes(l.source.trim())).map((l) => l.tex)
    expect(texOf('only.name')).toEqual(['t', 'v', 'z', 't', 'a,\\qquad \\mathrm{rest}'])
    const values = texOf('only.val')
    expect(values[0]).toBe('\\left(1.21,\\ 1.17,\\ 1.24\\right)\\,\\mathrm{s}\\quad \\text{3 values}')
    expect(values.every((tex) => !tex.includes(' = '))).toBe(true)
    // (In names: a rule's, and the series a slice is of; one listed is its values.)
    expect(texOf('only.name.sym').slice(1, 4)).toEqual(['v_{i} = 2 t_{i}', 'z = t_{2:3}', 't'])
  })

  it('shortens a long series, and is listed for suggestions by its first and last values', () => {
    const source = 'n = [1, 2, 3, 4, 5, 6, 7, 8]\n'
    expect(shown(source)).toMatch(/^n = \(1, 2, 3, …, 7, 8\)\s+8 values$/)
  })

  it('spreads another series’ values in place, slices too, each the value itself', () => {
    const source = 'x = [1 s:10 s:1 s]\n'
    expect(value(`${source}y = [...x, 11 s]\nw = y.count`)).toBe('11')
    expect(value(`${source}y = [...x, 11 s]\nw = y[10]`)).toBe('10. s')
    expect(value(`${source}y = [...x[9:], ...x[:1], 0 s]\nw = y.sum`)).toBe('20. s')
    expect(value('x = [1.0 m pm 0.1 m]\ny = [...x, 2.0 m]\nw = y[1] - x[1]')).toBe('0 m')
    expect(made('q = 2\nw = [...q]').error).toMatch(/q isn't a series, so it can't be spread/)
  })

  it('is taken apart into names, the rest gathered as a series of its own', () => {
    const source = 'x = [1 s:10 s:1 s]\n[first, second, ...rest] = x\n'
    expect(value(`${source}w = first`)).toBe('1 s')
    expect(value(`${source}w = second`)).toBe('2 s')
    expect(value(`${source}w = rest[1]`)).toBe('3 s')
    expect(value(`${source}w = rest.count`)).toBe('8')
    expect(value('c = [5 kg, 6 kg]\n[a, b] = c\nw = a + b')).toBe('11 kg')
    expect(value('c = [5 kg, 6 kg]\n[...all] = c\nw = all.count')).toBe('2')
    expect(value('x = [1.0 m pm 0.1 m, 2.0 m]\n[a, ...r] = x\nw = a - x[1]')).toBe('0 m')
    const unpacked = (s: string) => lines(s).at(-1)!
    expect(unpacked('c = [5 kg, 6 kg]\n[p, q, r] = c').error).toBe('c has 2 values, but this takes 3.')
    expect(unpacked('c = [5 kg, 6 kg]\n[u, ...v, s] = c').error).toMatch(/Only the last name can gather the rest/)
    expect(unpacked('[a, b] = [1, 2]').error).toMatch(/What's taken apart is a series/)
  })

  it('keeps the rows where a condition holds, matched by number, renumbered from 1', () => {
    const source = 't = [0.10 s, 0.20 s, 0.30 s, 0.40 s, 0.50 s]\nx = [0.05 m, 0.10 m, 0.16 m, 0.20 m, 0.26 m]\n'
    const listed = (line: string) => shown(`${source}z = ${line}`).replace(/^z = .* = \(/, '(')
    expect(listed('x[t >= 0.2 s and t <= 0.4 s]')).toMatch(/^\(0\.10, 0\.16, 0\.20\) m\s+3 values$/)
    expect(listed('x[0.2 s <= t <= 0.4 s]')).toMatch(/^\(0\.10, 0\.16, 0\.20\) m/)
    expect(listed('x[x > 0.15 m]')).toMatch(/^\(0\.16, 0\.20, 0\.26\) m/)
    expect(value(`${source}z = x[t > 0.3 s]\nw = z[1]`)).toBe('0.20 m')
    expect(value(`${source}w = x[t > 0.3 s].count`)).toBe('2')
    expect(value(`${source}keep = [t > 0.25 s]\nw = x[keep].count`)).toBe('3')
    expect(value(`${source}n = 2\nw = x[n + 1]`)).toBe('0.16 m')
    expect(value(`${source}[first, ...others] = x[t > 0.2 s]\nw = first`)).toBe('0.16 m')
    expect(lines(`${source}@plot(t[t > 0.1 s], x[t > 0.1 s])`).at(-1)!.plot?.series[0].points).toHaveLength(4)
    // The same values: a picked value minus its series' is exactly 0.
    expect(value('t = [1 s, 2 s]\nx = [1.0 m pm 0.1 m, 2.0 m pm 0.1 m]\nw = x[t > 1 s][1] - x[2]')).toBe('0 m')
  })

  it('puts a member’s number in the condition’s subscript, however deep the names in it', () => {
    // (Not a second subscript after it, which LaTeX won't compile.)
    const V = 'V_mid = [1.0 mL, 2.0 mL]\nD = [0.56, 13.4]\nD_max = max(D)\n'
    expect(lines(`${V}w = V_mid[D == D_max][1]`).at(-1)!.tex).toMatch(/^w = \{V_\{\\mathrm\{mid\}\}\}_\{D= D_\{\\mathrm\{max\}\},1\} = 2\.0/)
  })

  it('takes a series’ statistic in a condition, as in a rule', () => {
    const source = 't = [1.0 s, 2.0 s, 3.0 s, 4.0 s]\nx = [5 m, 6 m, 7 m, 8 m]\n'
    expect(value(`${source}q = x[t > t.avg]\nw = q.count`)).toBe('2')
    expect(value(`${source}w = x[t > t.avg][1]`)).toBe('7 m')
  })

  it('explains a condition it can’t use', () => {
    const source = 't = [0.10 s, 0.20 s]\nx = [0.05 m, 0.10 m]\n'
    const error = (line: string) => lines(`${source}${line}`).at(-1)!.error
    expect(error('q = x[t > 9 s]')).toBe('No row of x has t > 9 s, so x[t > 9 s] has no values.')
    expect(error('q = x[t + 1 s]')).toMatch(/not true or false/)
    expect(error('q = x[foo > 1]')).toMatch(/^In x\[foo > 1\]: Undefined symbol foo/)
  })

  it('counts a range of whole numbers with a unit to its ones: 10. s (2 sig figs), not 1 × 10¹ s', () => {
    expect(shown('x = [1 s:10 s:1 s]')).toMatch(/, 9, 10\.\) s\s+10 values$/)
    expect(shown('n = [10:30:10]')).toMatch(/^n = \(10, 20, 30\)/)
  })

  it('explains what it can’t do', () => {
    // (On a line of its own, it's shown, not kept.)
    expect(made('[1, 2]')).toMatchObject({ tex: '\\left(1,\\ 2\\right)\\quad \\text{2 values}' })
    expect(made('t = []').error).toMatch(/Give the series its values/)
    expect(made(`${FORCES}m = [F / 2, 3 kg]`).error).toMatch(/not both/)
    expect(made('t = [1, 2; 3, 4]').error).toMatch(/A ; between rows \(a matrix\) isn't one/)
    expect(made('M = [[1, 2], [3, 4]]').error).toMatch(/A list in it/)
    expect(made('t = [::1]').error).toMatch(/A range needs where it starts and ends/)
    expect(made('t = [0 s:2 s:0 s]').error).toMatch(/step can't be 0/)
    expect(made('t = [0 s:2 s:-1 s]').error).toMatch(/goes away from its end/)
    expect(made('t = [0 s:2 kg]').error).toMatch(/units that convert/)
    expect(lines('w = 2 * [1, 2]').at(-1)!.error).toMatch(/Square brackets make a series, the whole of a line/)
    expect(made('t = [1 s, 2 kg + 3 s]').error).toMatch(/^Value 2: /)
  })
})

describe('the largest and smallest of a series, max(t) and min(t)', () => {
  const T = 't = [1.52 s, 1.48 s pm 0.01 s, 1.55 s]\n'
  const shownLast = (source: string) => readable(lines(source).at(-1)!.tex)

  it('is the member it picks, which the working names', () => {
    expect(shownLast(`${T}w = max(t)`)).toBe('w = \\max(t) = t_3 = 1.55 s')
    expect(shownLast(`${T}min(t)`)).toBe('\\min(t) = t_2 = (1.48 ± 0.01) s')
  })

  it('keeps the member’s sig figs and uncertainty, in a formula too', () => {
    expect(shownLast(`${T}r = max(t) - min(t)`)).toBe('r = \\max(t)- \\min(t) = t_3- t_2 = 1.55 s- 1.48 s = (70 ± 10) ms')
    expect(value(`${T}w = min(t) * 2`)).toBe('(2.960 ± 0.020) s')
  })

  it('names the series’ own member, from a slice or a condition', () => {
    expect(shownLast(`${T}w = max(t[1:2])`)).toMatch(/ = t_1 = 1\.52 s$/)
    expect(shownLast(`${T}w = min(t[t > 1.5 s])`)).toMatch(/ = t_1 = 1\.52 s$/)
  })

  it('is the whole series’ in a condition or a rule, not each row’s', () => {
    const V = 'V = [1.0 mL, 2.0 mL, 3.0 mL]\nD = [0.56, 13.4, 5.5]\n'
    expect(value(`${V}[p] = V[D == max(D)]\nw = p`)).toBe('2.0 mL')
    expect(value(`${V}w = V[D < max(D)][2]`)).toBe('3.0 mL')
    expect(value(`${V}r = [D / max(D)]\nw = r[1]`)).toBe('0.042')
  })

  it('leaves max and min of values, and the sheet’s own max, as they are', () => {
    expect(shownLast(`${T}w = max(t[1], t[2])`)).toBe('w = \\max(t_1, t_2) = \\max(1.52 s, 1.48 s) = 1.52 s')
    expect(value(`${T}max(x) = 2 * x\nw = max(t[1])`)).toBe('3.04 s')
  })

  it('says why it can’t pick one', () => {
    expect(lines('x = [1.0 m, 2.0 kg]\nw = max(x)').at(-1)!.error).toBe('x\'s values don\'t all have the same units, so max(x) can\'t compare them.')
    expect(lines('s = ["a", "b"]\nw = min(s)').at(-1)!.error).toMatch(/so they have to be numbers or quantities/)
  })
})

describe('a list added up or averaged where it is, [1, 2, 3].sum and .avg', () => {
  /** A line's working, as LaTeX. */
  const working = (source: string) => lines(source).at(-1)!.tex

  it('adds the values up, written with the sum sign over them, then the sum itself', () => {
    expect(value('x_sum = [1, 2, 3, 4, 5].sum')).toBe('15')
    expect(working('x_sum = [1, 2, 3, 4, 5].sum'))
      .toBe('x_{\\mathrm{sum}} = \\sum\\left[1,\\ 2,\\ 3,\\ 4,\\ 5\\right] = 1+ 2+ 3+ 4+ 5 = 15')
  })

  it('averages them, the sum over how many', () => {
    expect(value('x_avg = [1, 2, 3, 4, 5].avg')).toBe('3')
    expect(working('x_avg = [1, 2, 3, 4, 5].avg'))
      .toBe('x_{\\mathrm{avg}} = \\frac{\\sum\\left[1,\\ 2,\\ 3,\\ 4,\\ 5\\right]}{5} = \\frac{1+ 2+ 3+ 4+ 5}{5} = 3')
  })

  it('works as a sum written out would: units, sig figs by the addition rule, and a named value’s uncertainty', () => {
    expect(value('w = [1.0 m, 2.05 m].sum')).toBe('3.1 m')
    expect(value('a = 3.0 m pm 0.1 m\nw = [a, 2.0 m].avg')).toBe('(2.50 ± 0.05) m')
    expect(lines('w = [1 m, 2 s].sum').at(-1)!.error).toMatch(/units don't match/)
  })

  it('goes in a formula, bracketed as a sum is, with names and members among its values', () => {
    expect(readable(working('w = 2 * [1.0 m, 2.0 m].sum'))).toBe('w = 2 \\sum[1.0 m,\\ 2.0 m] = 2 (1.0 m+ 2.0 m) = 6.0 m')
    const source = 't = [1.52 s, 1.48 s, 1.55 s]\n'
    expect(readable(working(`${source}w = [t[1], t[3]].sum`)))
      .toBe('w = \\sum[t_1,\\ t_3] = t_1+ t_3 = 1.52 s+ 1.55 s = 3.07 s')
    expect(value('w = [[1, 2].sum, 3].sum')).toBe('6')
  })

  it('adds up a rule over series row by row, written Σ over i', () => {
    const data = 't = [1.0 s, 2.0 s, 3.0 s, 4.0 s]\nd = [2.1 m, 3.9 m, 6.2 m, 7.8 m]\n'
    const slope = `${data}m = [(t - t.avg)(d - d.avg)].sum / [(t - t.avg)^2].sum`
    expect(value(slope)).toBe('1.9 m/s')
    expect(working(slope)).toMatch(/^m = \\frac\{\\sum_\{i=1\}\^\{4\} \\left\(t_\{i\}- \\bar\{t\}\\right\) \\left\(d_\{i\}- \\bar\{d\}\\right\)\}\{\\sum_\{i=1\}\^\{4\} /)
    // A rule that's a sum is bracketed under Σ; a mean is over how many rows.
    expect(working(`${data}w = [t + 1 s].avg`)).toMatch(/^w = \\frac\{\\sum_\{i=1\}\^\{4\} \\left\(t_\{i\}\+ 1\\,\\mathrm\{s\}\\right\)\}\{4\}/)
    expect(value(`${data}w = [t + 1 s].avg`)).toBe('3.5 s')
    // Over the rows the series share; a slice's are its own.
    expect(value(`${data}w = [t[2:3] * 2].sum`)).toBe('10.0 s')
  })

  it('isn’t a series: only .sum and .avg follow a list', () => {
    expect(lines('w = [1, 2].std').at(-1)!.error).toMatch(/^Square brackets make a series/)
  })
})

describe('a series given to a function: its parameter is that series', () => {
  const data = 't = [1.0 s, 2.0 s, 3.0 s, 4.0 s]\nd = [2.1 m, 3.9 m, 6.2 m, 7.8 m]\n'
  const slope = 'LeastSquares(x, y) = [(x - x.avg)(y - y.avg)].sum / [(x - x.avg)^2].sum\n'

  it('works the body out with the series, shown by their own names', () => {
    expect(value(`${data}${slope}m = LeastSquares(t, d)`)).toBe('1.9 m/s')
    expect(lines(`${data}${slope}m = LeastSquares(t, d)`).at(-1)!.tex)
      .toMatch(/^m = \\mathrm\{LeastSquares\}\\left\(t, d\\right\) = \\frac\{\\sum_\{i=1\}\^\{4\} \\left\(t_\{i\}- \\bar\{t\}\\right\) \\left\(d_\{i\}- \\bar\{d\}\\right\)\}/)
    expect(value(`${data}f(x) = x.avg\nw = f(t)`)).toBe('(2.5 ± 0.6) s')
    expect(value(`${data}f(x) = x[2] + x.count * 1.0 m\nw = f(d)`)).toBe('7.9 m')
  })

  it('is defined as a rule over however many rows its series will have: Σᵢ, over n', () => {
    expect(lines(`${slope}`).at(-1)!.tex).toBe('\\mathrm{LeastSquares}\\left(x, y\\right) = '
      + '\\frac{\\sum_{i} \\left(x_{i}- \\bar{x}\\right) \\left(y_{i}- \\bar{y}\\right)}{\\sum_{i} {\\left(x_{i}- \\bar{x}\\right)}^{2}}')
    expect(lines('mean(x) = [x].avg').at(-1)!.tex).toBe('\\mathrm{mean}\\left(x\\right) = \\frac{\\sum_{i} x_{i}}{n}')
    expect(value(`${data}mean(x) = [x].avg\nw = mean(t)`)).toBe('2.50 s')
  })

  it('goes in a formula, its value substituted', () => {
    expect(lines(`${data}${slope}m = 2 * LeastSquares(t, d)`).at(-1)!.tex)
      .toBe('m = 2 \\mathrm{LeastSquares}\\left(t, d\\right) = 2\\times 1.9\\,\\mathrm{m}/\\mathrm{s} = 3.9\\,\\mathrm{m}/\\mathrm{s}')
  })

  it('takes a slice, passes the series on to another function, and hides a series of the parameter’s name', () => {
    expect(value(`${data}f(x) = x.avg\nw = f(t[2:3])`)).toBe('(2.5 ± 0.5) s')
    expect(value(`${data}f(x) = x.avg\ng(z) = f(z) * 2\nw = g(t)`)).toBe('(5.0 ± 1.3) s')
    expect(value(`${data}x = [5, 6]\nf(x) = x.avg\nw = f(t)`)).toBe('(2.5 ± 0.6) s')
    expect(value(`${data}x = 3 kg\nf(x) = [x].sum\nw = f(t)`)).toBe('10.0 s')
  })

  it('takes a series of its parameter’s own name, or of another parameter’s', () => {
    const named = 'x = [1.0 s, 2.0 s, 3.0 s, 4.0 s]\nF = [2.1 m, 3.9 m, 6.2 m, 7.8 m]\n'
    expect(value(`${named}${slope}k1 = LeastSquares(x, F)`)).toBe('1.9 m/s')
    // Swapped: x is given F, and y is given x.
    expect(value(`${named}${slope}k2 = LeastSquares(F, x)`)).toBe('0.51 s/m')
    expect(value(`${named}f(x) = x.avg\ng(x) = f(x) * 2\nw = g(x)`)).toBe('(5.0 ± 1.3) s')
  })

  it('takes a series made in a { } block, though the function is defined outside it', () => {
    const source = `${slope}{\n    x = [1.0 s, 2.0 s, 3.0 s, 4.0 s]\n    F = [2.1 m, 3.9 m, 6.2 m, 7.8 m]\n    k1 = LeastSquares(x, F)\n}`
    const k1 = lines(source).find((l) => l.source.trim().startsWith('k1'))!
    expect(k1.error).toBeUndefined()
    expect(k1.tex).toMatch(/ = 1\.9\\,\\mathrm\{m\}\/\\mathrm\{s\}$/)
  })
})
