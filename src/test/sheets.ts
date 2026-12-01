/**
 * Sheets the tests read whole: the golden tests' (their output recorded), and
 * every sheet MathScribe ships, as one corpus for comparing two ways of reading
 * a sheet side by side (sideBySide.ts).
 */
import { SAMPLE } from '../lib/content/sample.ts'
import { LIBRARY } from '../lib/content/library.ts'
import { treeExamples } from '../lib/language/tree.ts'
import { languageTopics } from '../lib/engine/index.ts'
import SHOWCASE from '../../visual/showcase.txt?raw'
import BEHAVIOURS_TEXT from './behaviours.txt?raw'

/**
 * What MathScribe should do, part by part, each saying what to expect (behaviours.txt): a golden sheet, its
 * output recorded, so a change to any of it shows. Kept as plain text, to paste into the app and check by eye.
 */
export const BEHAVIOURS: string = BEHAVIOURS_TEXT

/** Hydrogen orbitals: functions, casts, sheet-wide constants, ≈, %, Å and @layout.multiline. */
export const ORBITALS = `@a_0:3 to angstrom

psi_prob(r, psi) = 4 * pi * r^2 * psi^2   // radial probability density
sigma(Z, r to angstrom) = Z*r/@a_0

@scope(Hydrogen 1s orbital) {
    Z = 1
    r = 0.400 angstrom
    s = sigma(Z, r)
    psi = pi^(-(0.5)) * (Z/@a_0)^(3/2) * e^(-s)
    P = psi_prob(r, psi)
    shell = P * 0.010 angstrom to percent
}

@scope(Hydrogen 2s orbital) {
    Z = 1
    r = 3.500 angstrom
    s = sigma(Z, r)
    psi_200 = (32pi)^(-0.5) * (Z/@a_0)^(3/2) * (2 - s) * e^(-s/2)
    P = psi_prob(r, psi_200)
}

@scope(Hydrogen 2p_z orbital) {
    Z = 1
    r = 3.000 angstrom
    s = sigma(Z, r)
    theta = 0.00 deg
    @layout.multiline {
        psi_210 = (32pi)^(-(1/2)) * (Z/@a_0)^(3/2) * s * e^(-(s/2)) * cos(theta)
    }
    P = psi_prob(r, psi_210)
}
`

/** A sheet of the corpus: what it is (where it's from, to find it again), and its text. */
export interface CorpusSheet {
  readonly name: string
  readonly source: string
}

/**
 * Every sheet MathScribe ships or tests whole: the sample, the golden sheets,
 * every example in the language tree (the Reference tab's), every Library
 * entry, and the visual check's showcase.
 */
export function corpus(): CorpusSheet[] {
  return [
    { name: 'the sample sheet', source: SAMPLE },
    { name: 'hydrogen orbitals (golden)', source: ORBITALS },
    { name: 'behaviours (golden)', source: BEHAVIOURS },
    { name: 'the visual showcase', source: SHOWCASE },
    ...treeExamples(languageTopics()).map(({ topic, entry, example }) => ({ name: `Reference: ${topic.title} ${entry}`, source: example.source })),
    ...LIBRARY.flatMap((t) => t.entries.map((e) => ({ name: `Library: ${t.title}: ${e.source.slice(0, 30)}`, source: e.source }))),
  ]
}
