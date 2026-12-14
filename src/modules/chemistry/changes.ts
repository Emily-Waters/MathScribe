/**
 * Chemistry's changes to what it holds of a sheet (its substances and
 * reactions, and what's set of their amounts), made through the host
 * (ModuleHost.change) so a line making one can be kept between runs: each is
 * made again by ChemistryModule.redo from the change alone. Plain data, never
 * changed after it's made.
 */
import type { Given, ReactionSpecies, Yield } from './amounts.ts'
import type { Reaction } from './chemistry.ts'
import type { Substance } from './substance.ts'

/** The kinds of change. */
export const CHEM_CHANGE = { substance: 'substance', reaction: 'reaction', amounts: 'amounts' } as const

/** A change to what chemistry holds. */
export type ChemChange =
  /** A substance defined, `H2SO4 = @chem.substance({H2SO4})`. */
  | { readonly kind: typeof CHEM_CHANGE.substance; readonly name: string; readonly substance: Substance }
  /** A named reaction made, `r = @chem.reaction({…})`: as written, the member it's known by, and its species. */
  | {
    readonly kind: typeof CHEM_CHANGE.reaction; readonly name: string; readonly reaction: Reaction; readonly written: string
    readonly member: string; readonly species: ReadonlyMap<string, ReactionSpecies>
  }
  /** What's set of a named reaction's amounts and yields, all of it, after a line sets one. */
  | { readonly kind: typeof CHEM_CHANGE.amounts; readonly name: string; readonly given: ReadonlyMap<string, Given>; readonly yields: ReadonlyMap<string, Yield> }
