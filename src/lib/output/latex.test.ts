/**
 * The LaTeX export's layout and its document options. (The golden tests record
 * a whole sheet's export; these check each piece on its own.)
 */
import { describe, expect, it } from 'vitest'
import { DEFAULT_LATEX_OPTIONS, toLatexDocument, type LatexOptions } from './latex.ts'
import { sheet } from '../../test/helpers.ts'

const exportOf = (source: string, options: Partial<LatexOptions> = {}) =>
  toLatexDocument(sheet(source).blocks, { ...DEFAULT_LATEX_OPTIONS, ...options })

/** The document body, between \begin{document} and \end{document}. */
const body = (tex: string) => tex.slice(tex.indexOf('\\begin{document}'), tex.indexOf('\\end{document}'))

describe('a plain dollar', () => {
  it('is \\$ in prose, a heading and a label, set as LaTeX\'s dollar, not as maths', () => {
    const tex = body(exportOf('## Prices in \\$\n> It costs \\$5 or \\$10.\nx = "\\$3 each"'))
    expect(tex).toContain('Prices in \\$')
    expect(tex).toContain('It costs \\$5 or \\$10.')
    expect(tex).toContain('\\text{\\$3 each}')
    expect(tex).not.toContain('textbackslash')
  })
})

describe('lists', () => {
  it('are itemize, or enumerate labelled with their marker where it isn’t the one LaTeX would use', () => {
    expect(body(exportOf('@layout.list {\n    > one\n}'))).toContain('\\begin{itemize}\n\\item')
    const numbered = body(exportOf('@layout.list(1) {\n    > one\n        > two\n}'))
    expect(numbered).toContain('\\begin{enumerate}\n\\item')
    expect(numbered).not.toContain('\\renewcommand')
    const lettered = body(exportOf('@layout.list(A) {\n    > one\n        > two\n}'))
    expect(lettered).toContain('\\begin{enumerate}\n\\renewcommand{\\labelenumi}{\\Alph{enumi}.}\n\\item')
    expect(lettered).toContain('\\begin{enumerate}\n\\renewcommand{\\labelenumii}{(\\roman{enumii})}\n\\item')
  })
})

describe('@layout.align', () => {
  const ALIGNED = '@layout.align {\n    m = 2.00 kg   // mass\n    F_net = m * 9.81 m/s^2\n    > Between.\n    a = 3\n}'

  it('lines up a row of equations at their first =, in one align*, each note after its line', () => {
    const tex = body(exportOf(ALIGNED))
    expect(tex).toContain('\\begin{align*}\n  m &= 2.00\\,\\mathrm{kg}\\qquad\\text{\\small\\itshape mass} \\\\\n  F_{\\mathrm{net}} &= m\\times ')
    // (Text between them starts another.)
    expect(tex.match(/\\begin\{align\*\}/g)).toHaveLength(2)
    expect(tex).not.toContain('gather*')
  })

  it('lines up each row of a .multiline line at its own =', () => {
    expect(body(exportOf('m = 2.00 kg\n@layout.align.multiline {\n    F = m * 9.81 m/s^2\n    G = 2 * F\n}'))).toContain([
      '\\begin{align*}',
      '  F &= m\\times 9.81\\,\\mathrm{m}/\\mathrm{s}^{2} \\\\',
      '  &= 2.00\\,\\mathrm{kg}\\times 9.81\\,\\mathrm{m}/\\mathrm{s}^{2} \\\\',
      '  &= 19.6\\,\\mathrm{N} \\\\',
      '  G &= 2 F \\\\',
    ].join('\n'))
  })
})

describe('equations', () => {
  it('are flush left by default, centered on request', () => {
    expect(exportOf('x = 1')).toMatch(/^\\documentclass\[11pt,a4paper,fleqn\]\{article\}$/m)
    expect(exportOf('x = 1')).toContain('\\setlength{\\mathindent}{1em}')
    const centered = exportOf('x = 1', { align: 'center' })
    expect(centered).not.toContain('fleqn')
    expect(centered).not.toContain('\\mathindent}{1em}') // \mathindent only exists with fleqn
  })

  it('in a row share one gather*, with notes as tags; a comment or a hidden block doesn’t split them', () => {
    const tex = body(exportOf('m = 2.00 kg   // mass\n// h = 3\nF = m * 9.81 m/s^2'))
    expect(tex.match(/\\begin\{gather\*\}/g)).toHaveLength(1)
    const hidden = body(exportOf('m = 2.00 kg   // mass\n@layout.hidden {\n    h = 3\n}\nF = m * 9.81 m/s^2'))
    expect(hidden.match(/\\begin\{gather\*\}/g)).toHaveLength(1)
    // Nor does a block that only sets how its lines are shown: they're in the row.
    const shownAs = body(exportOf('F = 2 N\n@steps.only.name.sym {\n    G = 2 * F\n}\n@steps.only.name.val.unc {\n    H = 3 * F\n}\nK = 4 * F'))
    expect(shownAs.match(/\\begin\{gather\*\}/g)).toHaveLength(1)
    expect(shownAs).toContain('H = 6')
    // (A note is small and italic, beside its line or, if they don't fit, under it, with room after.)
    expect(tex).toContain('\\msnoted{m = 2.00\\,\\mathrm{kg}}{\\small\\itshape mass} \\msnotesep\n  F = ')
    expect(exportOf('x = 1')).toContain('\\ifdim\\dimexpr\\wd\\msnoteeqbox+\\wd\\msnotebox+1em\\relax>\\dimexpr\\linewidth-\\mathindent\\relax')
    expect(exportOf('x = 1', { align: 'center' })).toContain('\\ifdim\\dimexpr\\wd\\msnoteeqbox+2\\wd\\msnotebox+2\\dimexpr1em\\relax\\relax>\\dimexpr\\linewidth\\relax')
  })

  it('show a name’s subscript in a note', () => {
    const tex = body(exportOf('v_f = 2 m/s   // speed v_f\nd = 1 m'))
    expect(tex).toContain('speed v\\textsubscript{f}')
  })

  it('show @solve’s equation before what follows from it, on its line', () => {
    expect(body(exportOf('v_f = 2 m/s\nd_stop = @solve(v_f^2 = 2 * 1 m/s^2 * d_stop, d_stop)')))
      .toMatch(/^ {2}\{\{v_\{f\}\}\^\{2\} = 2\\times [^\n]*\} \\Rightarrow d_\{\\mathrm\{stop\}\} = \\frac/m)
  })

  it('are split by a heading, text or a gap', () => {
    const tex = body(exportOf('a = 1\n> words\nb = 2\n\n\nc = 3'))
    expect(tex.match(/\\begin\{gather\*\}/g)).toHaveLength(3)
    expect(tex).toContain('\\vspace{\\baselineskip}')
  })

  it('show working (the equations being solved together) indented and smaller, above the line', () => {
    const tex = body(exportOf('@tuple(x, y) = @solve(x + y = 3, x - y = 1)'))
    expect(tex).toMatch(/\\begin\{msworking\}\n\\begin\{gather\*\}\n[^]*?\n\\end\{gather\*\}\n\\end\{msworking\}\n\\begin\{gather\*\}\n {2}\\left\(x, y\\right\) = /)
    expect(exportOf('x = 1')).toContain('\\newenvironment{msworking}{\\par\\small\\addtolength{\\mathindent}{1.5em}}{\\par}')
  })

  it('that might not fit the line are set one = per row when they don’t (LaTeX measures them)', () => {
    const long = 'x = 2.00 m pm 0.05 m\ny = 1.00 m pm 0.05 m\nz = sqrt(x^2 + y^2) * sqrt(x^2 + y^2) / (x + y)\ndelta z ='
    const tex = body(exportOf(long))
    // One line, or rows, one = each, lined up: both given, LaTeX picks.
    expect(tex).toMatch(/\\msfit\{\\delta z = .*\}\{\\begin\{aligned\}\[b\]\\delta z &=.* \\\\ &= .*\\end\{aligned\}\}/)
    // A short one is as it is.
    expect(body(exportOf('a = 2.00 kg * 9.81 m/s^2'))).not.toContain('\\msfit')
    // The macro measures against the line, less the indent of flush-left equations.
    expect(exportOf('x = 1')).toContain('\\ifdim\\wd\\msfitbox>\\dimexpr\\linewidth-\\mathindent\\relax')
    expect(exportOf('x = 1', { align: 'center' })).toContain('\\ifdim\\wd\\msfitbox>\\dimexpr\\linewidth\\relax')
  })
})

describe('text', () => {
  it('sets characters pdflatex can’t set as text as maths: Greek letters, √, ≈', () => {
    const tex = body(exportOf('> The mean ± σ/√n, about ≈ 2 μm.'))
    expect(tex).toContain('± $\\sigma$/$\\surd$n, about $\\approx$ 2 $\\mu$m.')
  })

  it('shows a name’s subscript, as a title does, unless the _ is escaped', () => {
    expect(body(exportOf('> t_avg is the mean; my\\_file is a name.'))).toContain('t\\textsubscript{avg} is the mean; my\\_file is a name.')
  })
})

describe('spacing', () => {
  it('is compact by default', () => {
    const tex = exportOf('x = 1')
    expect(tex).toContain('\\usepackage{parskip}')
    expect(tex).toContain('\\appto{\\small}{\\compactdisplays}')
  })

  it('is LaTeX’s usual with compact off', () => {
    const tex = exportOf('x = 1', { compact: false })
    expect(tex).not.toContain('parskip')
    expect(tex).not.toContain('compactdisplays')
  })
})

describe('blocks', () => {
  const src = '@scope(What if) {\n  x = 2\n}\n@constants {\n    rho = 998 kg/m^3\n}\n@scope(## Energy) {  // at the top\n  E = 1.0 J\n}\n@text(# Discussion) {\n  It held.\n}'

  it('have their title as a heading line, a plain one bold, and their lines plain under it', () => {
    const tex = exportOf(src)
    expect(tex).not.toContain('mdframed')
    expect(tex).not.toContain('\\begin{quote}')
    // (A bold title kept on the page with what's under it.)
    expect(tex).toMatch(/\\noindent\\textbf\{What if\}\\par\\nobreak\n\n\\begin\{gather\*\}\n {2}x = 2/)
    expect(tex).toContain('\\noindent\\textbf{Constants}\\par\\nobreak\n\n')
    // (Written as a heading, a heading of that level, numbered as one; a note after its title.)
    expect(tex).toContain('\\subsection{Energy --- at the top}\n\n')
    expect(tex).toContain('\\section{Discussion}\n\nIt held.')
    expect(exportOf(src, { numberSections: false })).toContain('\\subsection*{Energy --- at the top}')
  })
})

describe('page and title', () => {
  it('sets the font size, paper and margins', () => {
    const tex = exportOf('x = 1', { fontSize: '12pt', paper: 'letterpaper', margins: 'narrow' })
    expect(tex).toContain('\\documentclass[12pt,letterpaper,fleqn]{article}')
    expect(tex).toContain('\\usepackage[margin=1.5cm]{geometry}')
  })

  it('numbers sections unless asked not to', () => {
    expect(exportOf('# Forces')).toContain('\\section{Forces}')
    expect(exportOf('# Forces', { numberSections: false })).toContain('\\section*{Forces}')
  })

  it('adds a title block only when there’s a title', () => {
    expect(exportOf('x = 1')).not.toContain('\\maketitle')
    const tex = exportOf('x = 1', { title: 'Lab 3: 100% done', author: 'E. Waters', date: false })
    expect(tex).toContain('\\title{Lab 3: 100\\% done}') // escaped
    expect(tex).toContain('\\author{E. Waters}')
    expect(tex).toContain('\\date{}')
    expect(tex).toContain('\\begin{document}\n\\maketitle')
  })
})

describe('plots', () => {
  const data = 't = [0.10 s, 0.20 s, 0.30 s]\nx = [0.05 m pm 0.01 m, 0.10 m pm 0.01 m, 0.16 m pm 0.01 m]\n'

  it('are pgfplots graphs, with pgfplots loaded only when there is one', () => {
    expect(exportOf('x = 1')).not.toContain('pgfplots')
    const tex = exportOf(`${data}@plot(t, x; fit linear, log y)`)
    expect(tex).toContain('\\usepackage{pgfplots}')
    const graph = body(tex)
    expect(graph).toContain('\\begin{axis}[')
    expect(graph).toContain('ymode=log')
    expect(graph).toContain('xlabel={$t\\,\\left[\\mathrm{s}\\right]$}')
    expect(graph).toContain('(0.1, 0.05) +- (0, 0.01)')
    expect(graph).toMatch(/\\addplot\[color=blue, dashed/) // the fit
    expect(graph).toContain('R^{2}')
  })
})
