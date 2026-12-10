/** The tree's own format, as it's saved: its schema's id, `mathscribe/3` (nodes.ts), and its kinds' names (registry.ts). */

/** Between a schema's name and its version: `mathscribe/3`. */
export const SCHEMA_VERSION_MARK = '/'

/** Between a module's id and the name of a kind it owns: `chem.species`. */
export const KIND_OWNER_MARK = '.'
