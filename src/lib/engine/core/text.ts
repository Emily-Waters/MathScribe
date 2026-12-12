/** Words in display names and text, as LaTeX. */
import { MATHS_MARK, QUOTE, SUBSCRIPT_BASE, TEXT_QUOTES, unescapeMathsMarks, unescapeUnderscores } from '../../syntax.ts'
import { TEX_GROUP, TEX_LIST, escapeTexChars } from '../../latex/syntax.ts'
import { splitInlineMath, wordPieces } from '../../tree/index.ts'
import { moduleSubscriptTex } from './module.ts'

// (Where inline maths is in text is the tree's, as it reads text: tree/text.ts.)
export { splitInlineMath } from '../../tree/index.ts'

/**
 * A value filled into text, as LaTeX: inline maths of its own, `$…$`, in
 * words; a group, `{…}`, in inline maths it's written in (`$v = {{v}}$`).
 */
export const filledValueTex = (tex: string, inMaths: boolean) =>
  (inMaths ? `${TEX_GROUP.open}${tex}${TEX_GROUP.close}` : `${MATHS_MARK}${tex}${MATHS_MARK}`)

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
  /** The subscripts of the word being written, joined with commas when there are several. */
  let subs: string[] = []
  const endSubs = () => {
    if (subs.length) out += `_{${subs.map(subscriptTex).join(TEX_LIST)}}`
    subs = []
  }
  const pieces = wordPieces(text)
  pieces.forEach((piece, i) => {
    if (piece.sub) {
      subs.push(piece.value)
      return
    }
    endSubs()
    // (Before a subscript, the letters or digits it goes on are in a \text of their own.)
    const base = pieces[i + 1]?.sub ? SUBSCRIPT_BASE.exec(piece.value)?.[0] ?? '' : ''
    out += plainTextTex(piece.value.slice(0, piece.value.length - base.length)) + plainTextTex(base)
  })
  endSubs()
  return out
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
