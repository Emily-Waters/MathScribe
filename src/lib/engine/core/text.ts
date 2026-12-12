/** Words in display names and text, as LaTeX. */
import { QUOTE, SUBSCRIPT_BASE, TEXT_QUOTES, TEXT_SUBSCRIPT, outsideMaths, splitInlineMath, subscriptOf, unescapeMathsMarks, unescapeUnderscores } from '../../syntax.ts'
import { TEX_LIST, escapeTexChars } from '../../latex/syntax.ts'
import { moduleSubscriptTex } from './module.ts'

// (Where inline maths is in text is syntax's, the one definition: syntax/text.ts.)
export { outsideMaths }

/** Words as upright LaTeX text, `\_` as a plain underscore, `\$` a plain dollar. */
export const plainTextTex = (text: string) => (text ? `\\text{${escapeTexChars(unescapeMathsMarks(unescapeUnderscores(text)))}}` : '')

/** A subscript in words as LaTeX: in a module's notation if it's one (`H2O`, chemistry), else as upright text. */
export const subscriptTex = (subscript: string) => moduleSubscriptTex(subscript) ?? plainTextTex(subscript)

/**
 * Words in a display name as LaTeX, with subscripts as in names and headings:
 * `Mass of m_ball` → \text{Mass of }\text{m}_{\text{ball}}, `F_net_x` → F with
 * net,x below (the subscript is attached to the letters right before it), and
 * `m_{H2O}` → m with H₂O below, drawn as chemistry.
 */
export function wordsTex(text: string): string {
  let out = ''
  let last = 0
  /** The subscripts of the word being written, joined with commas when there are several. */
  let subs: string[] = []
  const endSubs = () => {
    if (subs.length) out += `_{${subs.map(subscriptTex).join(TEX_LIST)}}`
    subs = []
  }
  for (const m of text.matchAll(TEXT_SUBSCRIPT)) {
    const between = text.slice(last, m.index)
    if (between || !subs.length) {
      endSubs()
      const base = SUBSCRIPT_BASE.exec(between)?.[0] ?? ''
      out += plainTextTex(between.slice(0, between.length - base.length)) + plainTextTex(base)
    }
    subs.push(subscriptOf(m.groups!.subscript))
    last = m.index + m[0].length
  }
  endSubs()
  return out + plainTextTex(text.slice(last))
}

/**
 * A text value's quotes (`\"` in it, `"say \"hi\""`) as typographic ones, opening and closing in turn:
 * say “hi” (LaTeX draws a typed `"` as a closing quote).
 */
function typographicQuotes(text: string): string {
  let open = true
  return text.replaceAll(QUOTE, () => {
    open = !open
    return open ? TEXT_QUOTES.close : TEXT_QUOTES.open
  })
}

/**
 * A text value, `"KBr, solid"`, as LaTeX: its words as they are, upright,
 * without the quotes it's written in, with its `$…$` maths drawn (`"$x^2$"` is
 * x²; `\$` a plain dollar) and a module's notation in it as maths, as a sheet's text has it
 * (`"{KCl}"` is KCl drawn as a formula); `markup` puts the notation in as
 * inline maths.
 */
export function stringTex(value: string, markup: (text: string) => string): string {
  return splitInlineMath(markup(typographicQuotes(value)))
    .map((p) => (p.math ? `{${p.value}}` : `\\text{${escapeTexChars(unescapeMathsMarks(p.value))}}`))
    .join('')
}
