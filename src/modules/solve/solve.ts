/**
 * `d = @solve(v_f^2 = 2*a*d, d)`: rearrange the equation for the unknown and
 * evaluate the result like any formula, showing the equation, the rearranged
 * formula, the values substituted in, and the answer. Equations that can't be
 * rearranged are solved numerically from a starting guess, if one is given.
 */
import {
  assign, call as callExpr, compile, constant, contains, type Contributions, countOccurrences, evaluate, evaluateCompiled, EXACT,
  type Expr, FN, type FormLine, IS_NAME, isQuantity, isRealValue, LINE_STAGE, LineForm, type LineResult, magnitudeOf,
  type ModuleHost, normalise, OP, operator, paren, POLYNOMIAL_KIND, type PreparedLine, quantity,
  sameDimension, sameValue, heldName, Solver, equationSides, piecesOf, unreadExpression, symbol, symbolTex, UNIT, withMagnitude,
  ASSIGN, KEYWORD, NODE_KIND, ROUND_BRACKETS, SEPARATOR, SIGIL, TOKEN_KIND, builtinName, isBuiltinPart, isToken, textOf, type Part, type SyntaxNode,
  exprText, lexExpression, type FunctionBodyRewrite, saidParts,
} from '../../lib/plugin.ts'
import { SOLVE_FUNCTION } from './syntax.ts'

/** Solving numerically (the secant method), for `@solve(…, x, guess)`. */
const SOLVER = {
  maxIterations: 100,
  /** The second starting point, relative to the guess (or absolute, if the guess is 0). */
  secondPoint: 1.01,
  secondPointFromZero: 1e-3,
  /** Converged when a step changes x by less than this, relative to x (or 1, if smaller). */
  tolerance: 1e-12,
  /** Step for the slope at the solution (for its uncertainty), relative to x (or absolute, at 0). */
  slopeStep: 1e-6,
  slopeStepAtZero: 1e-9,
} as const

/** Writes out the solution chosen (converted, if the line says `to unit`), as the line's result. */
type Finish = (expr: Expr, value: unknown, info?: string) => LineResult

export class SolveForm extends LineForm {
  /** (Once the line's constants are written out and its numbers read as typed: the equation's `=` needs reading as one.) */
  override readonly stage = LINE_STAGE.expression

  evaluate(line: FormLine, host: ModuleHost): LineResult | undefined {
    // (Its parts read only for a line that has a @solve in it at all.)
    if (!line.prepared || !line.text.includes(`${SIGIL}${SOLVE_FUNCTION}`)) return undefined
    const read = readSolve(line.parts)
    if (!read) return undefined
    if ('error' in read) return { tex: '', error: read.error }
    return solve(read, line, line.prepared, host)
  }
}

/** A `@solve(…)` line, read: the name it's assigned to (if any), its arguments (each its parts, as the lexer reads them, trimmed), and the unit after `to` (if any). */
interface SolveCall {
  readonly target?: string
  readonly args: readonly (readonly Part[])[]
  readonly conversion?: SyntaxNode
}

/** Parts as typed. */
const partsText = (parts: readonly Part[] | undefined) => (parts ?? []).map(textOf).join('')

/** What's said of a `@solve(…)` that isn't the whole right-hand side. */
const NOT_WHOLE = '@solve(…) has to be the whole right-hand side, optionally followed by "to unit".'

/** Whether a part is the delimiter `d`. */
const isDelimiterPart = (p: Part | undefined, d: string) => !!p && isToken(p) && p.t === TOKEN_KIND.delimiter && p.text === d


/** A call to `@solve`, as the lexer reads one: `@solve` itself, then its bracket. */
const isSolveCall = (p: Part | undefined): p is SyntaxNode => !!p && !isToken(p) && (p.kind === NODE_KIND.call || p.kind === NODE_KIND.openCall)
  && isBuiltinPart(p.parts[0]) && builtinName(p.parts[0]) === `${SIGIL}${SOLVE_FUNCTION}`

/** A conversion of the call, `@solve(…) to km/h`: its node; undefined if it isn't one. */
function convertedFrom(node: Part, call: SyntaxNode): SyntaxNode | undefined {
  if (isToken(node) || node.kind !== NODE_KIND.binary) return undefined
  const [left, operator, unit, ...rest] = saidParts(node.parts)
  const isTo = !!operator && isToken(operator) && operator.t === TOKEN_KIND.keyword && operator.text === KEYWORD.to
  return left === call && isTo && unit !== undefined && (isToken(unit) || unit.kind !== NODE_KIND.missing) && rest.every((p) => isToken(p) && p.t !== TOKEN_KIND.delimiter)
    ? node : undefined
}

/**
 * A `@solve(…)` line, read from its parts: `x = @solve(…)` or a bare `@solve(…)`,
 * the call the whole of what it works out, or followed by `to unit`; its
 * arguments, between the call's commas, as typed. Undefined if it isn't one;
 * what's wrong, if it starts as one and isn't.
 */
function readSolve(parts: readonly Part[]): SolveCall | { error: string } | undefined {
  const top = saidParts(parts)
  const named = !isToken(top[0]) && top[0]?.kind === NODE_KIND.assigned && isDelimiterPart(top[1], ASSIGN)
  const value = named ? top.slice(2) : top
  // (What it works out starts with the call: the call itself, or the left of what follows it.)
  let first: Part | undefined = value[0]
  while (first && !isToken(first) && first.kind === NODE_KIND.binary) first = first.parts[0]
  if (!isSolveCall(first)) return undefined
  if (first.kind === NODE_KIND.openCall || !isDelimiterPart(first.parts.at(-1), ROUND_BRACKETS.close)) return { error: '@solve( is missing its closing bracket.' }
  // (After it, nothing, or `to unit`: the call the left of a conversion, and nothing else.)
  const [whole, ...more] = value
  const conversion = whole === first ? undefined : convertedFrom(whole, first)
  if (more.length || (whole !== first && !conversion)) return { error: NOT_WHOLE }
  // (Its arguments, between the call's own commas, as the lexer reads them: an equation's `=` is its own.)
  const args = piecesOf(unreadExpression(first.parts.slice(2, -1)), SEPARATOR)
  return { target: named ? textOf(top[0]).trim() : undefined, args, conversion }
}

/**
 * A function's body that's a `@solve(…)`, `f(F, m) = @solve(F = m a, a)`: the
 * equation rearranged for the unknown once, as it's defined, so the function is
 * the formula that comes to (F / m), shown after the equation (F = m a ⇒ …).
 * Of more than one solution, the first (the principal one) is used: there are no
 * values yet to choose by. Undefined if the body isn't a `@solve`. `body`: its
 * parts, as the lexer reads them.
 */
export function solvedBody(body: readonly Part[], params: readonly string[], host: ModuleHost): FunctionBodyRewrite | { error: string } | undefined {
  const read = readSolve(body)
  if (!read || 'error' in read) return read
  if (read.conversion) return { error: `A function's ${SIGIL}${SOLVE_FUNCTION} can't convert with to: give the function its unit, f(x):km = ….` }
  if (read.args.length !== 2) {
    return { error: `A function's ${SIGIL}${SOLVE_FUNCTION} is rearranged as it's defined, so it takes no guess: ${SIGIL}${SOLVE_FUNCTION}(equation, unknown).` }
  }
  const [equation, unknown] = read.args
  const x = partsText(unknown)
  if (!IS_NAME.test(x)) return { error: `The second part of solve is the unknown to solve for, like d (got "${x}").` }
  if (params.includes(x)) return { error: `${x} is a parameter, so it's given: solve for something else.` }
  const sides = equationSides(equation)?.map(partsText)
  if (!sides) return { error: 'The first part of solve is an equation with one =, like v^2 = 2*a*d.' }
  let lhs: Expr
  let rhs: Expr
  try {
    lhs = host.parse(sides[0])
    rhs = host.parse(sides[1])
  } catch (e) {
    return { error: (e as Error).message }
  }
  const occurrences = countOccurrences(lhs, x) + countOccurrences(rhs, x)
  if (!occurrences) return { error: `${x} doesn't appear in the equation.` }
  const solver = new Solver()
  const candidates = (occurrences === 1 ? (contains(lhs, x) ? solver.isolate(lhs, rhs, x) : solver.isolate(rhs, lhs, x)) : null)
    ?? solver.polynomial(operator(OP.subtract, [lhs, paren(rhs)]), x)?.solutions
  if (!candidates?.length) {
    return { error: `Can't rearrange this for ${x}, so it can't be a function (a guess solves it numerically only on a line of its own).` }
  }
  const typed = new Map<number, string>()
  return { expression: lexExpression(exprText(candidates[0])), given: `${host.tex(lhs, typed)} = ${host.tex(rhs, typed)}` }
}

function solve(read: SolveCall, line: FormLine, prepared: PreparedLine, host: ModuleHost): LineResult {
  const { literals, declaredSf, displayUnit, notation } = prepared
  const fail = (error: string, tex = '') => ({ tex, error })
  const { target, args, conversion } = read
  if (args.length < 2 || args.length > 3) return fail('Write @solve(equation, unknown), or @solve(equation, unknown, guess).')
  const [equation, unknown, guessParts] = args
  const x = partsText(unknown)
  const guessText = partsText(guessParts)
  if (!IS_NAME.test(x)) return fail(`The second part of solve is the unknown to solve for, like d (got "${x}").`)
  const sides = equationSides(equation)?.map(partsText)
  if (!sides) return fail('The first part of solve is an equation with one =, like v^2 = 2*a*d.')

  let lhs: Expr
  let rhs: Expr
  let guess: unknown
  try {
    lhs = host.parse(sides[0])
    rhs = host.parse(sides[1])
    if (guessText) guess = host.evaluateNode(host.parse(guessText))
  } catch (e) {
    return fail((e as Error).message)
  }

  const equationTex = `${host.tex(lhs, literals)} = ${host.tex(rhs, literals)}`
  const occurrences = countOccurrences(lhs, x) + countOccurrences(rhs, x)
  if (!occurrences) return fail(`${x} doesn't appear in the equation.`, equationTex)

  // Rearrange: isolate x if it appears once, else try linear / quadratic.
  const solver = new Solver()
  let candidates: Expr[] | null = null
  let quadratic = false
  if (occurrences === 1) {
    candidates = contains(lhs, x) ? solver.isolate(lhs, rhs, x) : solver.isolate(rhs, lhs, x)
  }
  if (!candidates) {
    const f = operator(OP.subtract, [lhs, paren(rhs)])
    const poly = solver.polynomial(f, x)
    if (poly) {
      candidates = poly.solutions
      quadratic = poly.kind === POLYNOMIAL_KIND.quadratic
    }
  }

  /** The solution, converted with `to unit` if one was given. */
  const convert = (expr: Expr, value: unknown): Expr => {
    let shown = expr
    if (conversion) {
      // (Read as a unit, whatever the sheet's variables are called.)
      const unitNode = host.conversionUnit(conversion)
      // Angles from asin/acos/atan come out as plain numbers in radians.
      const targetUnit = evaluate(unitNode)
      if (typeof value === 'number' && isQuantity(targetUnit) && sameDimension(targetUnit, quantity(UNIT.radian))) {
        shown = operator(OP.multiply, [paren(shown), callExpr(FN.unit, [constant(UNIT.radian)])])
      }
      shown = operator(OP.to, [shown, unitNode])
    }
    return shown
  }
  const finish: Finish = (expr, value, info) => {
    const shown = convert(expr, value)
    const node = target ? assign(symbol(target), shown) : shown
    return host.evaluateParsed(node, {
      percent: false, literals, warnings: [], shown: line.shown, explicit: line.explicit,
      lhs: target ? undefined : symbolTex(x), given: equationTex, info, declaredSf, displayUnit, notation,
    })
  }

  if (!candidates) {
    if (guess === undefined) {
      return fail(`Can't rearrange this for ${x}. Give a starting guess to solve it numerically: `
        + `@solve(…, ${x}, guess).`, equationTex)
    }
    return solveNumerically(host, lhs, rhs, x, guess, literals, equationTex, finish)
  }

  // Work out each solution, keep the real ones, and choose one.
  const real: { node: Expr; value: unknown }[] = []
  for (const node of candidates) {
    try {
      const value = host.evaluateNode(node)
      if (isRealValue(value) && !real.some((r) => sameValue(r.value, value))) real.push({ node, value })
    } catch {
      /* this branch doesn't apply (e.g. asin of a value above 1) */
    }
  }
  if (!real.length) return fail(`This equation has no real solution for ${x}.`, equationTex)
  let chosen = real[0]
  if (guess !== undefined) {
    // The solution nearest the guess.
    const g = magnitudeOf(guess)
    chosen = real.reduce((best, r) =>
      Math.abs(magnitudeOf(r.value) - g) < Math.abs(magnitudeOf(best.value) - g) ? r : best)
  } else if (quadratic) {
    // Prefer the positive root when there's exactly one.
    const positive = real.filter((r) => magnitudeOf(r.value) > 0)
    if (positive.length === 1) chosen = positive[0]
  }
  const others = real.filter((r) => r !== chosen)
  const sf = host.sigFigs(chosen.node, literals)
  const otherTex = (o: { node: Expr; value: unknown }) => {
    const v = conversion ? host.evaluateNode(convert(o.node, o.value)) : normalise(o.value, false)
    return `$${symbolTex(x)} = ${host.valueTex(v, sf)}$`
  }
  const info = others.length
    ? `Also a solution: ${others.map(otherTex).join(', ')}`
      + `${guess === undefined ? `. Give a guess to choose it: @solve(…, ${x}, guess)` : ''}.`
    : undefined
  return finish(chosen.node, chosen.value, info)
}

/**
 * Solve lhs = rhs numerically from a guess (secant method on SI magnitudes).
 * The answer's uncertainty comes from implicit differentiation: for each
 * uncertainty source, δx = −δF / (∂F/∂x), where F = lhs − rhs.
 */
function solveNumerically(
  host: ModuleHost,
  lhs: Expr,
  rhs: Expr,
  x: string,
  guess: unknown,
  literals: Map<number, string>,
  equationTex: string,
  finish: Finish,
): LineResult {
  const F = operator(OP.subtract, [lhs, paren(rhs)])
  const code = compile(F)
  const residual = (s: number) => {
    const scope = host.scratchValues()
    scope.set(x, withMagnitude(guess, s))
    return magnitudeOf(evaluateCompiled(code, scope))
  }

  let s0 = magnitudeOf(guess)
  let s1 = s0 === 0 ? SOLVER.secondPointFromZero : s0 * SOLVER.secondPoint
  let found = false
  try {
    let f0 = residual(s0)
    let f1 = residual(s1)
    for (let i = 0; i < SOLVER.maxIterations && Number.isFinite(f1); i++) {
      if (f1 === 0) {
        found = true
        break
      }
      if (f1 === f0) break
      const s2 = s1 - (f1 * (s1 - s0)) / (f1 - f0)
      s0 = s1
      f0 = f1
      s1 = s2
      f1 = residual(s1)
      if (Math.abs(s1 - s0) <= SOLVER.tolerance * Math.max(1, Math.abs(s1))) {
        found = Number.isFinite(f1)
        break
      }
    }
  } catch (e) {
    return { tex: equationTex, error: (e as Error).message }
  }
  if (!found || !Number.isFinite(s1)) {
    return { tex: equationTex, error: `Couldn't find a solution for ${x} near that guess; try a different one.` }
  }
  const value = withMagnitude(guess, s1)

  // Uncertainty and sig figs, with x held at the solution.
  // (In a scope of its own, so x isn't left set in the sheet.)
  const { contributions, sf } = host.inScratchScope(() => {
    const contributions: Contributions = new Map()
    host.store(x, { value, sf: EXACT })
    const h = Math.abs(s1) * SOLVER.slopeStep || SOLVER.slopeStepAtZero
    const slope = (residual(s1 + h) - residual(s1 - h)) / (2 * h)
    if (slope !== 0 && Number.isFinite(slope)) {
      for (const [source, c] of host.propagate(F)) {
        contributions.set(source, withMagnitude(value, -magnitudeOf(c) / slope))
      }
    }
    return { contributions, sf: host.sigFigs(F, literals) }
  })

  // Hold the answer in a hidden variable, shown as x itself.
  const hidden = heldName(x)
  host.store(hidden, { value, sf, contributions })
  return finish(symbol(hidden), value)
}
