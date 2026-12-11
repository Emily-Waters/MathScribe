/**
 * The chemistry module's part of a sheet's tree: its kinds of node, its kinds of
 * line, and the context of an `@chem.species { }` block's lines.
 */
import {
  BODY_END, CONTENT, type LexRule, LINE_CONTEXT, type ModuleGrammar, NODE_KIND, type ParseRule, type Part, inClass, isToken, isTokenOf, node, ownedKinds,
  regex, src, type TextRule, token, TOKEN_CATEGORY, TOKEN_KIND, TOKEN_ROLE, type TokenKindSpec,
} from '../../lib/plugin.ts'
import { REACTION_LINE } from './chemistry.ts'
import { BRACE_CLOSE, BRACE_OPEN, CHEM_NAMESPACE, FORMULA_AT, SPECIES_BRACES, SPECIES_INSIDE, SPECIES_LINE, SPECIES_OPENER } from './syntax.ts'

/** The chemistry module's id (EngineModule.id), its `@` namespace's: its kinds are `chem.…`. */
export const CHEM_ID = CHEM_NAMESPACE

/** The chemistry module's kinds of node. */
export const CHEM_NODE = ownedKinds(CHEM_ID, {
  /** `@chem.species {`. */
  speciesOpener: 'speciesOpener',
  /** A species' name in one: `dietzeite = {7Ca(IO3)2*8CaCrO4}`. */
  speciesEntry: 'speciesEntry',
  /** An `@chem.species` block: its opener, its names, and its `}`. */
  species: 'species',
  /** One species named on a line of its own: `@chem.species dietzeite = {…}`. */
  speciesLine: 'speciesLine',
  /** A reaction on a line of its own, drawn: `{2 H2 + O2 -> 2 H2O}`. */
  reaction: 'reaction',
})

/** The chemistry module's kinds of token. */
export const CHEM_TOKEN = ownedKinds(CHEM_ID, {
  /** A formula in braces in an expression: the species a value is of (`5.00 g {H2O}`), or a compound (`@chem.substance({H2O})`). */
  species: 'species',
  /** A formula in braces in text: `{Na^+}` in prose, a heading or a title. */
  formula: 'formula',
})

/** A formula in single braces at a position (not a value's `{{`): `{Na^+}`. */
const SPECIES_AT = regex(src`${BRACE_OPEN}${SPECIES_INSIDE}${BRACE_CLOSE}`, 'y')

const SPECIES_RULE: LexRule = {
  describes: 'a formula in braces, {H2O}: the species a value is of, or a compound',
  read: (pos, { text }) => {
    SPECIES_AT.lastIndex = pos
    const m = SPECIES_AT.exec(text)
    return m ? { parts: [token(CHEM_TOKEN.species, m[0])], length: m[0].length } : undefined
  },
  // (A `{` with no brace after it: a later line's `}` can close it into one. One with a brace after it can't be any more.)
  pending: (text, pos) => text[pos] === SPECIES_OPEN && text[pos + 1] !== SPECIES_OPEN && !BRACE.test(text.slice(pos + 1)),
}

/**
 * A species after a quantity's unit is part of the quantity: `2.0 mol {EDTA}`,
 * mol of EDTA (a space between them, or not; one after another, each).
 */
const SPECIES_AFTER_UNIT: ParseRule = {
  describes: 'a formula in braces after a quantity’s unit, part of the quantity: 2.0 mol {EDTA}, mol of EDTA',
  parse: (parts) => {
    const out: Part[] = []
    for (let i = 0; i < parts.length; i++) {
      const last = out.at(-1)
      const space = isTokenOf(parts[i], TOKEN_KIND.space) ? 1 : 0
      const species = parts[i + space]
      if (last && !isToken(last) && last.kind === NODE_KIND.quantity && isTokenOf(species, CHEM_TOKEN.species)) {
        out[out.length - 1] = node(last.kind, [...last.parts, ...parts.slice(i, i + space + 1)])
        i += space
      } else out.push(parts[i])
    }
    return out
  },
}

/** What opens a species: `{`. */
const SPECIES_OPEN = SPECIES_BRACES.open
/** A brace, of which a species has none inside it. */
const BRACE = regex(src`[${inClass(SPECIES_BRACES.open, SPECIES_BRACES.close)}]`)

/** A formula in text, `{Na^+}`: drawn as one, in prose and headings. */
const FORMULA_RULE: TextRule = {
  describes: 'a formula in braces in text, {Na^+}',
  starts: SPECIES_OPEN,
  read: (pos, text) => {
    FORMULA_AT.lastIndex = pos
    const m = FORMULA_AT.exec(text)
    return m ? { parts: [token(CHEM_TOKEN.formula, m[0])], length: m[0].length } : undefined
  },
}

/** The context of an `@chem.species { }` block's lines. */
export const SPECIES_CONTEXT = 'speciesNames'

export const CHEM_GRAMMAR: ModuleGrammar = {
  nodeKinds: {
    [CHEM_NODE.speciesOpener]: 'An @chem.species block’s opener: @chem.species {',
    [CHEM_NODE.speciesEntry]: 'A species’ name in an @chem.species block: dietzeite = {7Ca(IO3)2*8CaCrO4}',
    [CHEM_NODE.species]: 'An @chem.species block: its opener, its names, and its }',
    [CHEM_NODE.speciesLine]: 'One species named on a line of its own: @chem.species dietzeite = {…}',
    [CHEM_NODE.reaction]: 'A reaction on a line of its own, drawn: {2 H2 + O2 -> 2 H2O}',
  } satisfies Record<(typeof CHEM_NODE)[keyof typeof CHEM_NODE], string>,
  tokenKinds: {
    [CHEM_TOKEN.species]: {
      describes: 'A formula in braces in an expression: the species a value is of (5.00 g {H2O}), or a compound (@chem.substance({H2O}))',
      category: TOKEN_CATEGORY.opaque,
    },
    [CHEM_TOKEN.formula]: {
      describes: 'A formula in braces in text, {Na^+} in prose or a heading; or a reaction on a line of its own',
      category: TOKEN_CATEGORY.opaque,
    },
  } satisfies Record<(typeof CHEM_TOKEN)[keyof typeof CHEM_TOKEN], TokenKindSpec>,
  contexts: [{ name: SPECIES_CONTEXT, lineKind: CHEM_NODE.speciesEntry, content: CONTENT.noted }],
  lexRules: [SPECIES_RULE],
  // (After a unit, a species is part of its quantity: `2.0 mol {EDTA}`, mol of EDTA.)
  parseRules: [SPECIES_AFTER_UNIT],
  textRules: [FORMULA_RULE],
  tokenRoles: { [CHEM_TOKEN.species]: TOKEN_ROLE.formula, [CHEM_TOKEN.formula]: TOKEN_ROLE.formula },
  syntaxes: [
    { kind: CHEM_NODE.speciesLine, contexts: [LINE_CONTEXT.sheet], content: CONTENT.noted, matches: (_, split) => SPECIES_LINE.test(split().body) },
    {
      kind: CHEM_NODE.speciesOpener, contexts: [LINE_CONTEXT.sheet], content: CONTENT.opener,
      matches: (_, split) => SPECIES_OPENER.test(split().body),
      opens: { node: CHEM_NODE.species, context: SPECIES_CONTEXT, ends: BODY_END.brace },
    },
    // (What a reaction's line says is a formula.)
    {
      kind: CHEM_NODE.reaction, contexts: [LINE_CONTEXT.sheet], content: CONTENT.noted, bodyToken: CHEM_TOKEN.formula,
      matches: (_, split) => REACTION_LINE.test(split().body),
    },
  ],
}
