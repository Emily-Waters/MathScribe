/**
 * Reading what more than one reader needs, besides the syntax in syntax/: a
 * sheet-wide constant declaration, and imported data's rows.
 */
import { KEYWORD, SETTING_MARK, SIGIL } from '../syntax.ts'
import { NODE_KIND, TOKEN_KIND, builtinName, builtinPrecision, isToken, textOf, type Part, type SyntaxNode } from '../tree/index.ts'
import { constantKey } from '../sheet/names.ts'
import { parseCsv, type CsvData } from '../data/csv.ts'

// ---------------------------------------------------------------------------
// Sheet-wide constant declarations
// ---------------------------------------------------------------------------

/**
 * A line that sets a constant's precision and/or display unit sheet-wide: `@c:4`,
 * `@a_0:3 to angstrom`, `@chem.mm.Na:3`. Its name as typed (chem.mm.Na), and inside (chem__mm__Na).
 */
export interface ConstantDeclaration { name: string; key: string; precision?: string; unit?: string }

const isSpace = (p: Part | undefined) => !!p && isToken(p) && p.t === TOKEN_KIND.space

/**
 * A statement that only sets a constant sheet-wide, read from its node: an `@`
 * name with its precision node (`@c:4`), perhaps converted (`@a_0:3 to
 * angstrom`, `@a_0 to angstrom`); null if it isn't one (`@c` alone isn't).
 */
export function constantDeclarationOf(statement: SyntaxNode): ConstantDeclaration | null {
  const said = statement.parts.filter((p) => !isSpace(p))
  const top = said.length === 1 ? said[0] : undefined
  if (!top || isToken(top)) return null
  if (top.kind === NODE_KIND.builtin) return declared(top)
  if (top.kind !== NODE_KIND.binary) return null
  const [builtin, to, unit] = top.parts.filter((p) => !isSpace(p))
  if (!builtin || isToken(builtin) || builtin.kind !== NODE_KIND.builtin) return null
  if (!to || !isToken(to) || to.t !== TOKEN_KIND.keyword || to.text !== KEYWORD.to || !unit) return null
  return declared(builtin, top.parts.slice(top.parts.indexOf(to) + 1).map(textOf).join('').trim())
}

/** A constant's declaration, from its `@` name's node and the unit it's converted to: null if it says neither precision nor unit. */
function declared(builtin: SyntaxNode, unit?: string): ConstantDeclaration | null {
  const precision = builtinPrecision(builtin).slice(SETTING_MARK.length) || undefined
  if (precision === undefined && unit === undefined) return null
  const name = builtinName(builtin).slice(SIGIL.length)
  return { name, key: constantKey(name), precision, unit }
}

// ---------------------------------------------------------------------------
// Imported data
// ---------------------------------------------------------------------------

/**
 * Imported data as read, kept between evaluations of the sheet (one per edit)
 * while its rows don't change, so it isn't read again, and its values (made
 * once per column read; see the engine) are reused. Only the latest few are kept.
 */
const readData = new Map<string, CsvData>()
const KEPT_IMPORTS = 8

/** Imported data's rows, read (or as read last time, if they haven't changed). */
export function readCsv(rows: string[]): CsvData {
  const key = rows.join('\n')
  let data = readData.get(key)
  if (!data) {
    data = parseCsv(rows)
    readData.set(key, data)
    if (readData.size > KEPT_IMPORTS) readData.delete(readData.keys().next().value!)
  }
  return data
}
