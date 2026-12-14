/** A kind's answers, asked of the modules' parts: its extensions first, then its owner, given its base's (kindAnswer). */
import { describe, expect, it } from 'vitest'
import { EngineModule, kindAnswer, shownOn, typesetToken, type ModulePart } from './module.ts'
import { KindExtension, NodeKind, TokenKind, type Typeset } from './kinds.ts'
import { NODE_KIND } from '../../tree/nodes.ts'
import { TOKEN_CATEGORY } from '../../tree/registry.ts'
import { token } from '../../tree/lexer.ts'

/** A token typeset as it's typed, in capitals. */
class Shouted extends TokenKind {
  override typeset(typed: string): Typeset {
    return { text: typed.toUpperCase() }
  }
}

/** A token built on the shouted one, typeset as it is, in brackets. */
class Bracketed extends TokenKind {
  override typeset(_typed: string, base: () => Typeset | undefined): Typeset | undefined {
    const shouted = base()
    return shouted && { text: `[${shouted.text}]` }
  }
}

/** Another module's case of the shouted token: one typed `hush`, typeset quietly; any other, as its owner would. */
class Hushed extends KindExtension {
  override typeset(typed: string, base: () => Typeset | undefined): Typeset | undefined {
    return typed === 'hush' ? { text: typed } : base()
  }
}

/** A module whose answers are its own instance's: what it's told, it typesets. */
class Told extends TokenKind {
  told = ''

  override typeset(): Typeset {
    return { text: this.told }
  }
}

class Owner extends EngineModule {
  readonly id = 'owner'
  readonly told = new Told({ kind: 'owner.told', describes: 'told', category: TOKEN_CATEGORY.opaque })

  override parts(): readonly ModulePart[] {
    return [
      new Shouted({ kind: 'owner.shouted', describes: 'shouted', category: TOKEN_CATEGORY.opaque }),
      new Bracketed({ kind: 'owner.bracketed', describes: 'bracketed', category: TOKEN_CATEGORY.opaque, base: 'owner.shouted' }),
      new NodeKind({ kind: 'owner.quiet', describes: 'says nothing of its own' }),
      this.told,
    ]
  }
}

class Other extends EngineModule {
  readonly id = 'other'

  override parts(): readonly ModulePart[] {
    return [new Hushed({ kind: 'owner.shouted', describes: 'hushed' })]
  }
}

const modules = [new Owner(), new Other()]
const typeset = (kind: string, typed: string) => typesetToken(token(kind, typed), shownOn(modules))?.text

describe('a kind’s answers', () => {
  it('are its own part’s', () => {
    expect(typeset('owner.shouted', 'hi')).toBe('HI')
  })

  it('ask its extensions first, each passing what isn’t its case to the owner', () => {
    expect(typeset('owner.shouted', 'hush')).toBe('hush')
  })

  it('give a kind its base kind’s answer, the base’s extensions’ included', () => {
    expect(typeset('owner.bracketed', 'hi')).toBe('[HI]')
    expect(typeset('owner.bracketed', 'hush')).toBe('[hush]')
  })

  it('are none’s for a kind that says nothing of its own, or no module’s', () => {
    expect(kindAnswer<Typeset | undefined>('owner.quiet', (part, base) => part.typeset('x', base, shownOn(modules)), () => ({ text: 'none' }), modules)).toEqual({ text: 'none' })
    expect(typeset(NODE_KIND.quantity, '2 m')).toBeUndefined()
  })

  it('are asked of the modules given, each instance’s own parts (a sheet’s state)', () => {
    const [owner] = modules as [Owner, Other]
    owner.told.told = 'this sheet’s'
    expect(typeset('owner.told', '')).toBe('this sheet’s')
    expect(typesetToken(token('owner.told', ''), shownOn([new Owner()]))?.text).toBe('')
  })
})
