/**
 * LaTeX as SVG text: what a plot's picture writes for a display name's maths
 * (`$\Delta V$`) and a module's notation in it (chemistry's `\ce{NaOH}`), which
 * SVG can't typeset. KaTeX reads the LaTeX into MathML, as for Word (omml.ts);
 * its letters, numbers and words become text, its scripts lowered or raised
 * `<tspan>`s, and what text can't stack written on one line: a fraction a/b,
 * a root √(x).
 */
import { mathOf, textOf, elements, type XmlNode } from './omml.ts'
import { ACCENTS, BARS, COMBINING, FUNCTION_APPLICATION, NO_BREAK_SPACE, SVG_MATHS_MARK, WIDE_OPERATORS, xmlEscape } from './syntax.ts'
import { lit, regex } from '../syntax/patterns.ts'

const ALL_FUNCTION_APPLICATIONS = regex(lit(FUNCTION_APPLICATION), 'g')
const ALL_NO_BREAK_SPACES = regex(lit(NO_BREAK_SPACE), 'g')

/** A script as a `<tspan>`, smaller, and lowered (sub) or raised (super). */
const script = (shift: 'sub' | 'super', inner: string) => (inner ? `<tspan baseline-shift="${shift}" font-size="75%">${inner}</tspan>` : '')

/** Text in italics (a variable's letter). */
const italic = (inner: string) => `<tspan font-style="italic">${inner}</tspan>`

/** A part in brackets if it's more than one piece (a fraction's top `(a+b)/c`), else as it is. */
const grouped = (n: XmlNode | undefined) => {
  const inner = n ? svg(n) : ''
  return n && n.tag === 'mrow' && elements(n).length > 1 ? `${SVG_MATHS_MARK.open}${inner}${SVG_MATHS_MARK.close}` : inner
}

/** Children in turn, an operator between two parts set with spaces (a = b), one before a part (−3) not. */
function sequence(nodes: XmlNode[]): string {
  let out = ''
  let before: XmlNode | undefined
  for (const n of nodes) {
    if (n.tag === '#text') continue
    const t = n.tag === 'mo' ? textOf(n).replace(ALL_FUNCTION_APPLICATIONS, '') : ''
    const wide = WIDE_OPERATORS.has(t) && before !== undefined && before.tag !== 'mo'
    out += wide ? `${SVG_MATHS_MARK.space}${svg(n)}${SVG_MATHS_MARK.space}` : svg(n)
    before = n
  }
  return out
}

/** A MathML node as SVG text. */
function svg(n: XmlNode): string {
  const kids = elements(n)
  switch (n.tag) {
    case '#text':
      return ''
    case 'mi': {
      const t = textOf(n)
      // A single letter is a variable (italic); \mathrm and names like sin are upright.
      return n.attrs.mathvariant === 'normal' || [...t].length > 1 ? xmlEscape(t) : italic(xmlEscape(t))
    }
    case 'mn':
      return xmlEscape(textOf(n))
    case 'mtext':
      // (A plain space between words, as the rest of the picture's text has.)
      return xmlEscape(textOf(n).replace(ALL_NO_BREAK_SPACES, SVG_MATHS_MARK.space))
    case 'mo':
      return xmlEscape(textOf(n).replace(ALL_FUNCTION_APPLICATIONS, ''))
    case 'mspace':
      return parseFloat(n.attrs.width ?? '0') > 0 ? SVG_MATHS_MARK.space : ''
    case 'mfrac':
      return `${grouped(kids[0])}${SVG_MATHS_MARK.fraction}${grouped(kids[1])}`
    case 'msqrt':
      return `${SVG_MATHS_MARK.root}${SVG_MATHS_MARK.open}${sequence(n.children)}${SVG_MATHS_MARK.close}`
    case 'mroot':
      return `${script('super', svg(kids[1]))}${SVG_MATHS_MARK.root}${SVG_MATHS_MARK.open}${svg(kids[0])}${SVG_MATHS_MARK.close}`
    case 'msub':
      return `${svg(kids[0])}${script('sub', svg(kids[1]))}`
    case 'msup':
      return `${svg(kids[0])}${script('super', svg(kids[1]))}`
    case 'msubsup':
    case 'munderover':
      return `${svg(kids[0])}${script('sub', svg(kids[1]))}${script('super', svg(kids[2]))}`
    case 'munder':
      return `${svg(kids[0])}${script('sub', svg(kids[1]))}`
    case 'mover': {
      // An accent (\hat x, \bar t) is a combining character after the letter; a limit above, raised.
      const mark = kids[1] ? textOf(kids[1]).trim() : ''
      if (n.attrs.accent !== 'true') return `${svg(kids[0])}${script('super', svg(kids[1]))}`
      const combining = BARS.has(mark) ? COMBINING.overline : ACCENTS[mark]
      return `${svg(kids[0])}${combining ?? ''}`
    }
    case 'annotation':
    case 'mphantom':
      return ''
    default:
      // math, semantics, mrow, mstyle, mpadded, menclose, mtable, …: just their contents.
      return sequence(n.children)
  }
}

/** LaTeX as SVG text (the inside of a `<text>`), or undefined if KaTeX can't read it. */
export function texSvg(tex: string): string | undefined {
  const math = mathOf(tex)
  return math ? svg(math) : undefined
}
