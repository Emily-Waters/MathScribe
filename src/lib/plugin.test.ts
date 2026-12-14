/**
 * A module written as someone running MathScribe locally would write one: a
 * class extending EngineModule, using only the module API (plugin.ts), and
 * installed. Nothing else in MathScribe is changed for it.
 */
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  BLOCK_KIND, CONTENT, ConstantMember, Construct, EngineModule, LINE_CONTEXT, LINE_STAGE, LineStep, NodeReader, SIGIL, latexKit,
  TOKEN_KIND, isToken, declareUnit, multiply, ownedKinds, quantity, type Part, type Value,
  type CustomBlock, type LineInProgress, type LineResult, BlockKind, type ModulePart, NodeKind,
  type NodeReader as Reader, type ReadsLines, type SheetReader, type TreeItem, LineSetting, MathsFunction, Unit,
} from './plugin.ts'
import { ModulePage, registerModulePages } from './pluginPage.ts'
import { Calculator, moduleSettingWords, sheetModules } from './engine/index.ts'
import { evaluateSheet } from './sheet/document.ts'
import { toLatexDocument } from './output/latex.ts'
import { RenderedBlock } from '../components/blocks/index.tsx'
import { OPTIONS } from '../test/helpers.ts'

/** The module's id: its kinds are `mars.…`. */
const MARS = 'mars'

/** Its kind of line, `@mars.orbit Phobos`, and its kind of block. */
const ORBIT = { node: ownedKinds(MARS, { orbit: 'orbit' }).orbit, block: 'mars.orbit', opener: `${SIGIL}mars.orbit ` } as const

/** What an orbit block holds: the moon it's of. */
interface Orbit {
  moon: string
}

/** An orbit, written to LaTeX (and to Word as nothing, for brevity). */
class OrbitConstruct extends Construct<CustomBlock> {
  readonly kind = BLOCK_KIND.custom

  latex(b: CustomBlock): string {
    return `\\paragraph{Orbit} ${latexKit.escapeTex((b.data as Orbit).moon)}`
  }

  docx() {
    return []
  }
}

/** An orbit line read into its block. */
class OrbitReader extends NodeReader {
  readonly kinds = [ORBIT.node]

  read({ line }: TreeItem, sheet: SheetReader): void {
    const block: CustomBlock<Orbit> = {
      kind: BLOCK_KIND.custom, type: ORBIT.block, line: line.number, endLine: line.number, data: { moon: line.parts.body.slice(ORBIT.opener.length) },
    }
    sheet.add(block)
  }
}

/** Its kind of block, a part of it too: written by its construct (and drawn by its page's view, below). */
const ORBIT_KIND = new BlockKind({ type: ORBIT.block, construct: new OrbitConstruct() })

/** What it shows on the page (as its folder's page.ts would): its block, drawn. */
const MARS_PAGE = new ModulePage({
  blockViews: { [ORBIT.block]: ({ block }) => createElement('p', { className: 'orbit' }, `Orbit of ${(block.data as Orbit).moon}`) },
})
registerModulePages([MARS_PAGE])

/** Its kind of node, a part of its own: a kind of line, told by how it starts (its rules, if it had any, with it). */
const PARTS: readonly ModulePart[] = [
  new NodeKind({
    kind: ORBIT.node, describes: 'An orbit: @mars.orbit Phobos',
    line: { contexts: [LINE_CONTEXT.sheet], content: CONTENT.noted, matches: (_, split) => split().body.startsWith(ORBIT.opener) },
  }),
  ORBIT_KIND,
]

/** A Martian day, as a word in a line: written out before the line is worked out. */
const SOL = { word: 'sol', value: '88775.244 s' } as const

/** A step of a line's pipeline: `sol`, wherever it's a name, as the length of a Martian day. */
class SolStep extends LineStep {
  readonly stage = LINE_STAGE.expand

  run(line: LineInProgress): LineResult | undefined {
    // (The line's parts, as read: only a name `sol` is one, not `solar` or `"sol"`, at any depth, `2 * (sol + 1)` too.)
    const written = (parts: readonly Part[]): string => parts
      .map((p) => (!isToken(p) ? written(p.parts) : p.t === TOKEN_KIND.word && p.text === SOL.word ? `(${SOL.value})` : p.text))
      .join('')
    line.text = written(line.parts)
    return undefined
  }
}

/** A module of one's own: Mars's surface gravity as `@g_mars`, a setting, and an orbit line with a block of its own. */
class MarsModule extends EngineModule implements ReadsLines {
  readonly id = MARS

  /** Its parts: an orbit line and its block (above); a Martian year, a unit of its own kind of thing, and a mass's weight on Mars, a function of its own, added to the maths library when it's installed; and a setting. */
  override parts(): readonly ModulePart[] {
    return [
      ...PARTS,
      new Unit({ name: 'marsyear', definition: '687 day' }),
      new MathsFunction({ name: 'marsWeight', fn: (m: Value) => multiply(m, quantity(3.72076, 'm/s^2')) }),
      new LineSetting({ name: 'mars', describes: 'shown as on Mars (an example)' }),
      new ConstantMember('g_mars', { value: 3.72076, unit: 'm/s^2', tex: 'g_{\\mathrm{Mars}}', description: 'surface gravity on Mars' }),
      new SolStep(),
    ]
  }

  lineReaders(): Reader[] {
    return [new OrbitReader()]
  }

}

describe('a module of one’s own', () => {
  const modules = () => [...sheetModules(), new MarsModule()]

  it('adds what it says, through the hooks alone', () => {
    const line = new Calculator(OPTIONS, modules()).evaluate('w = 2.0 kg * @g_mars')
    expect(line.error).toBeUndefined()
    expect(line.tex).toContain('7.4')
  })

  it('can add a step to a line’s pipeline, which changes the line on its way', () => {
    const line = new Calculator(OPTIONS, modules()).evaluate('t = 2 * sol to h')
    expect(line.error).toBeUndefined()
    expect(line.tex).toContain('49.3')
    // (It reads the line's parts, its expression's structure read: a name inside brackets too.)
    expect(new Calculator(OPTIONS, modules()).evaluate('t = (sol + 0 s) * 2 to h').tex).toContain('49.3')
  })

  it('adds its units and functions to the maths library, and units of its own as a sheet needs them', () => {
    const calc = new Calculator(OPTIONS, modules())
    expect(calc.evaluate('y = 1.00 marsyear to day').tex).toContain('687')
    expect(calc.evaluate('w = marsWeight(2.00 kg)').tex).toContain('7.44')
    // A unit of its own, a new kind of quantity (as chemistry's species are), declared when it's first needed.
    declareUnit({ name: 'regolith' })
    expect(calc.evaluate('r = 2.0 regolith + 3.0 regolith').tex).toContain('5.0')
    expect(calc.evaluate('q = 2.0 regolith + 3.0 kg').error).toMatch(/units don't match/)
  })

  it('is known to the editor too, once installed', () => {
    expect(moduleSettingWords()).toContainEqual({ name: 'mars', description: 'shown as on Mars (an example)' })
  })

  it('can have a kind of block of its own, which it reads, writes to the exports and draws', () => {
    const sheet = evaluateSheet('x = 1\n@mars.orbit Phobos', OPTIONS, modules())
    const orbit = sheet.blocks[1]
    expect(orbit).toMatchObject({ kind: BLOCK_KIND.custom, type: ORBIT.block, data: { moon: 'Phobos' } })
    expect(toLatexDocument(sheet.blocks)).toContain('\\paragraph{Orbit} Phobos')
    expect(renderToStaticMarkup(createElement(RenderedBlock, { block: orbit }))).toBe('<p class="orbit">Orbit of Phobos</p>')
  })
})
