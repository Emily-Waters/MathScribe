/** A module's kinds of token and node as parts, each with the rules that make it, and its rules for a kind it doesn't own (kinds.ts). */
import { describe, expect, it } from 'vitest'
import { introspect } from './index.ts'
import { KindExtension, NodeKind, TokenKind, declareTreeParts } from './kinds.ts'
import { NODE_KIND, TOKEN_KIND } from './nodes.ts'
import { TOKEN_CATEGORY } from './registry.ts'
// (Installs the modules, whose parts are declared as they are.)
import '../engine/index.ts'

describe('a module’s kinds as parts', () => {
  it('lists each kind with the kind it builds on, and each of its rules with the kind it makes', () => {
    const listing = introspect()
    expect(listing.nodeKinds.find((k) => k.kind === 'vectors.vector')).toMatchObject({ owner: 'vectors', base: NODE_KIND.list })
    expect(listing.tokenKinds.find((k) => k.kind === 'series.settings')).toMatchObject({ owner: 'series', base: TOKEN_KIND.text })
    expect(listing.lexRules.find((r) => r.kind === 'chem.species')).toMatchObject({ owner: 'chem' })
    expect(listing.textRules.find((r) => r.kind === 'references.citation')).toMatchObject({ owner: 'references' })
    // (The core's rules make many kinds, and say none.)
    expect(listing.lexRules.filter((r) => r.owner === 'core').every((r) => r.kind === undefined)).toBe(true)
  })

  it('lists a module’s rules for a kind it doesn’t own as extending it', () => {
    const { extensions, parseRules } = introspect()
    expect(extensions).toContainEqual(expect.objectContaining({ owner: 'chem', kind: NODE_KIND.quantity }))
    expect(extensions).toContainEqual(expect.objectContaining({ owner: 'series', kind: TOKEN_KIND.delimiter }))
    expect(parseRules.find((r) => r.owner === 'series' && r.kind === NODE_KIND.unit)).toBeDefined()
  })

  it('lists a rule tidying a kind of statement with that kind (a series, in a calculation or a constant)', () => {
    const { formatRules } = introspect()
    expect(formatRules.filter((r) => r.owner === 'series').map((r) => r.kind)).toEqual([NODE_KIND.calc, NODE_KIND.constantLine])
  })

  it('refuses a part that isn’t its owner’s to declare as it is', () => {
    // (A kind of its own: its rules belong to the kind itself.)
    expect(() => declareTreeParts('vectors', [new KindExtension({ kind: 'vectors.vector', describes: 'more' })])).toThrow('its own kind')
    expect(() => declareTreeParts('test', [new KindExtension({ kind: 'nothing', describes: 'more' })])).toThrow('isn\'t declared')
    // (A base of the same sort, declared: a node kind builds on a node kind.)
    expect(() => declareTreeParts('test', [new NodeKind({ kind: 'test.thing', describes: 'A thing', base: TOKEN_KIND.text })])).toThrow('builds on')
    expect(() => declareTreeParts('test', [new TokenKind({ kind: 'other.mark', describes: 'A mark', category: TOKEN_CATEGORY.punctuation })])).toThrow('named test.…')
  })
})
