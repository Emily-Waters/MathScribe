# To do

Open items for MathScribe, tagged by priority (`[high]`, `[medium]`, `[low]`).
Completed items with their resolution notes live in `CHANGELOG.md`.

## 1. Maths (the gap to Mathcad)

- [ ] `[high]` **Investigate how to do calculus** (numerical and symbolic
      items below), before building either. Found (2026-11-22): mathjs's own
      `derivative` already slips through, half working:
      `derivative("x^2 * sin(x)", "x")` gives the right answer but shows it as
      plain text (`2 * x * sin(x) + …`), a sheet's function can't be
      differentiated (`derivative(f(x), x)`: "Undefined symbol x"), and
      nothing carries units, sig figs or uncertainty. To look into: a calculus
      module of its own, written with `@` (`@derivative`, `@integral`), and
      whether it should block mathjs's bare `derivative`; numerical methods
      (central differences, adaptive Simpson or Gauss–Kronrod) and how units
      go through them (d/dx divides by x's unit, ∫ multiplies by it); the
      uncertainty of a value worked out numerically; typesetting as d/dx and ∫
      in the Rendered tab, LaTeX and Word; whether mathjs's symbolic
      `derivative` and `simplify` are good enough for first-year sheets, or
      which computer algebra library would be (size, licence, running in the
      browser); and the language tree's entries and examples for each.
      Progress (2026-11-23): a sheet's formulas have a home now, `@formula {
      }` (every name a symbol, typeset, never worked out: see "Where a
      calculation ends and a formula begins" in `CHANGELOG.md`). Symbolic
      operations could act on a formula there rather than on a string.
- [ ] `[high]` **Numerical integrals and derivatives**: `integral(f(x), x, 0, 2)`
      and `derivative(f(x), x, 1.5)`, with units, sig figs and uncertainty
      carried through, typeset as ∫ and d/dx.
- [ ] `[medium]` **Symbolic calculus and algebra**: differentiate, integrate,
      expand and simplify an expression symbolically (`derivative(x^2 * sin(x), x)`
      → 2x sin x + x² cos x), by way of a computer algebra library. A formula
      in `@formula { }` is the natural thing to act on (its names are already
      symbols: `Calculator.formulaTex`, `formulaSides`).
- [ ] `[medium]` **Limits**: `@limit(f(x), x, 0)`, shaped like `@derivative`
      and `@integral` (expression, variable, where), not a prefix
      `@lim(x, 0) f(x)` (new grammar, and unclear where it ends). The variable
      is the call's own, as `@solve`'s unknown is: it hides an `x` defined
      above only inside the call; other names come from above, as in a
      function body; a sheet's function works (`@limit(f(x), x, 0)`); the
      point sets the units (`@limit(…, t, 0 s)`); `inf` for infinity. On a
      calculation line it's worked out numerically from both sides, an error
      where they disagree or don't settle (watch cancellation near 0/0, and
      how sig figs and uncertainty carry); in `@formula { }` the same text is
      only typeset, lim with x → 0 underneath (`\lim_{x \to 0}`; Word's
      `m:limLow`, already in `omml.ts`), which needs `@formula` to read `@`
      calls. The typeset-only form is the cheap part and could come first;
      a symbolic limit waits on the computer algebra choice above.
- [ ] `[medium]` **Systems solved numerically**: non-linear systems that
      substitution can't rearrange, from starting guesses (Newton's method), and
      a choice between a quadratic's solutions.
- [ ] `[medium]` **Ranges and sums**: `x = range(0, 10, 0.5)` as a series,
      `sum(f(n), n, 1, 10)` and products, so a series can be generated as well
      as typed or imported.
      Progress (2026-11-17): `@series(…)` (group 3) makes a series on one
      line; a range would be a third form of it. Decided with Emily for then:
      words with settings after `;`, `t = @series(0 s to 2.0 s; step 0.1 s)`
      (or `count 21`), and each value's sig figs from the decimal places of the
      inputs (exact when they're whole numbers without units).
      Progress (2026-11-22): ranges are done, as `[start:stop:step]` (Emily's
      choice over words): see "A series in square brackets" in `CHANGELOG.md`.
      Sums and products of a function over a range (`sum(f(n), n, 1, 10)`)
      are still to do.
- [ ] `[medium]` **Differential equations**: a numerical ODE solver (`odesolve`)
      whose result is a series to plot.
- [ ] `[medium]` **Optimisation and root finding over a range**: `minimise`,
      `maximise`, and every root of f(x) = 0 between two bounds.
- [ ] `[low]` **Matrices typeset**: matrices and vectors shown as matrices, with
      determinant, inverse, transpose and solving A·x = b shown as working.
      Note (2026-11-22): square brackets are a series' now, so mathjs's
      `[1, 2; 3, 4]` is an error (Emily: losing matrices is fine for now);
      matrices would come back written some other way, `@matrix(…)`.
- [ ] `[low]` **Complex numbers** shown in rectangular and polar form, for AC
      circuits.

- [ ] `[low]` **A result converted to or from °C or °F keeps its decimal
      place, not its count of sig figs** (2026-12-09). Converting keeps the
      count: `20.0 celsius + 5.0 K` shown with `:celsius` is 25.00 °C (298.2 K
      to 4 sig figs), not 25.0 °C; `324.3 K to celsius` is 51.15 °C. A scale
      with a zero of its own moves the decimal point, so the place should carry
      over, as sigFigs.ts's `operand` already does for a °C value in arithmetic.
- [ ] `[low]` **A logarithm that comes to 0 shows its decimal places**
      (2026-12-09). `log(1.00)` shows 0.000; by the rule for logarithms
      (decimal places as the argument's sig figs) it's 0.00. sigFigs.ts's
      `ofLogarithm` leaves a result of 0 to the rule for any function, since a
      zero has no sig figs to count: it needs a way to say "2 decimal places".

## 2. Engineering documents (the gap to Mathcad)

- [ ] `[high]` **Units shown as a reader expects** (2026-11-30, found
      expanding the behaviours sheet). What a marker notices first:
      - `2.0 N / 0.050 m` is `40. kg/s^2` (in a table's header too), where
        `V/A` becomes Ω; it should be N/m.
      - `(5.0 cm)^3` is `0.13 L`, while `2.0 cm * 3.0 cm * 4.0 cm` stays cm³.
      - `12.0 N * 0.250 m` is `3.00 J`, for a torque.
      - `cal` isn't a unit (calorimetry), and `2 * pi * 50 Hz to rad/s` can't
        convert.
      - `25.0 degC to K` is 298 K: an offset is added, so the decimal-place
        rule gives 298.2 K.
      - `3000 / 1 min` counts `1 min` as one sig fig (5e1 Hz); a 1 in front of
        a unit, there to give it its size, is exact.
      - A rate per second is shown as Hz: a decay constant from a fit of ln N
        against t, `k = -p.slope`, is (0.504 ± 0.004) Hz, where s⁻¹ is usual.

- [ ] `[medium]` **Conversion-factor working**: show a calculation as a chain of
      fractions (2.755 × 10⁻² L × 0.01000 mol EDTA / 1 L), the factor-label
      method chemistry courses ask for.
- [ ] `[medium]` **Title page and page breaks**: labelled fields (author, course,
      instructor, date) on a page of their own, and `#pagebreak`.
      Progress (noted in the sweep of 2026-11-22): `@layout.titlepage` makes a
      title page of its own (the title, then each line centred, then a new
      page) in the Rendered tab and both exports. Still to do: labelled fields,
      and a page break anywhere (`#pagebreak`).
- [ ] `[medium]` **Checks**: a line that states a requirement
      (`check sigma < sigma_allow`), shown as OK or NOT OK, with a summary of
      every check in the sheet.
- [ ] `[low]` **Text formatting**: underline in prose (bold, italic and links
      are done: `**…**`, `*…*`, `[text](url)`, and an @layout.text block is
      Markdown, with unnumbered headings of its own); "1)"-style headings;
      figure and table references.
- [ ] `[low]` **Images**: a picture or diagram in the sheet, with a caption.
- [ ] `[low]` **PDF**: compile the LaTeX to a PDF in the app (pdfTeX in
      WebAssembly, or an "Open in Overleaf" button), and a print layout for the
      Rendered tab.
- [ ] `[low]` **Document options**: exact margins, line spacing, headers and
      footers with page numbers.
- [ ] `[low]` **Unit systems**: show results in US customary units (ft, lbf,
      psi) by choice, and define your own units (`unit kip = 1000 lbf`).
- [ ] `[low]` **Includes**: use another sheet's variables and functions
      (`include("beams.txt")`), for shared constants and methods.

## 3. Plots and data

- [ ] `[medium]` **Spreadsheet data**: paste from Excel or Google Sheets, and
      import `.xlsx`.
- [ ] `[medium]` **Text columns** in imported data (labels, categories), to
      group and filter by.
- [ ] `[medium]` **An argmax: the x where y is greatest** (2026-12-09). A
      titration's equivalence point is the midpoint volume where the slope is
      largest: `V_peak = V_mid[D == max(D)][1]` today, which works but reads
      as a trick. Something like `@argmax(V_mid, D)`, or `max(D)`'s member
      naming its row for another series.
- [ ] `[medium]` **Interpolation: reading a value off the data** (2026-12-09).
      The pH at half the equivalence volume (a titration's pKa) needs the
      curve's value between two readings; today it's typed out by hand with
      the readings' numbers, `pH[10] + (pH[11] - pH[10]) * (V_half - V_b[10]) /
      (V_b[11] - V_b[10])`. Something like `@interp(V_b, pH, V_half)`.
- [ ] `[medium]` **Marking a value on a plot** (2026-12-09): a vertical line at
      the equivalence volume, a horizontal one at pKa, or a labelled point.
      Today a two-point dataset does it (`V_line = [V_peak, V_peak]`, `pH_line =
      [2.00, 13.00]`), with points at both ends and a row in the legend.
- [ ] `[low]` **A row's subscript on a display name that ends in a power**
      (2026-12-09): `G:"$V_b \cdot 10^{-\mathrm{pH}}$" = [V_g * 10^(-pH)]` is
      shown `V_b · 10_i^{−pH}`, the row's i on the 10. A display name that's
      more than one symbol could take its subscript after brackets,
      `(V_b · 10^{−pH})_i`, or none.
- [ ] `[low]` **A series' legend label of its own**: the data's row in a
      legend is its name (`pH`), where `Measured` reads better beside `Model`;
      a display name would rename it everywhere.

## 4. Chemistry

- [ ] `[medium]` **Limiting reagent and yield**: which reactant runs out,
      theoretical and percent yield. With substances, something like
      `L = @chem.limiting(r, H2, O2)` (which runs out, and the most product),
      their amounts set as usual (`H2.m = 4.00 g`).
- [ ] `[medium]` **Balancing equations**: `balance({C3H8 + O2 -> CO2 + H2O})`,
      with the coefficients usable as mole ratios. `@chem.reaction` already
      checks a reaction balances; this would find its coefficients (1, 5, 3, 4).
- [ ] `[medium]` **Equilibrium and pH helpers**: ICE tables, pH/pOH, K from
      concentrations. (A log's sig figs: `-log10(1.0e-3)` shows 3.0, where
      the rule for logs, as many decimals as the value's sig figs, gives 3.00.)
- [ ] `[medium]` **A plain quantity beside one with a species** (2026-11-30).
      A titration's `c_b = 0.1000 M` times a volume, put into `HCl.n = n_b *
      rx.HCl / rx.NaOH`, or a yield's `38.5 g / CO2.m`, is an error until the
      plain one is given its species (`0.1000 M {NaOH}`, `38.5 g {CO2}`). The
      message is clear, but it's the step every student will trip on: look at
      a plain quantity taking the species of what it's combined with, or the
      error offering the quick fix. The other way round is as awkward
      (2026-12-09): a titration's model needs the concentrations as plain
      numbers, written `a = c_a / (1 mol {CH3COOH} / 1.000 L)`; and
      `log(c_b / 1.000 M)` (base 10) on a concentration with a species is mathjs's own
      `Unexpected type of argument in function log10 (… actual: Unit …)`.
- [ ] `[medium]` **A common abbreviation can't name a species** (2026-12-09).
      `@chem.species KHP = {KHC8H4O4}` is refused, as `{KHP}` is a formula
      already (K, H, P), and `@chem.substance({KHP})` silently has the molar
      mass of K + H + P. KHP is what every lab manual calls potassium hydrogen
      phthalate: a way to name one anyway, or a warning when a formula looks
      like an abbreviation, would help.
- [ ] `[medium]` **Giving a plain number a unit costs it its sig figs**
      (2026-12-09). `Ka = 10^(-pKa) * 1 M` is 0.00002 M, one sig fig, as `1 M`
      is a measurement; `* 1.000 M` keeps them. A unit for a plain result,
      `10^(-pKa) to M` or a setting `Ka:M`, would say it without a made-up
      number. With it, `Ka:sci` chose `(1.755 ± 0.017) × 10¹ µM`, a prefix and
      a power of ten together (`Ka:sci:M` gives `1.755 × 10⁻⁵ M`).

## 5. Editor and plots

- [ ] `[high]` **Quick fixes on warnings**, like VS Code's lightbulb: trailing
      zeros → `300.`, a unit read as a variable → insert `*`, an unknown
      constant → the suggested one.
- [ ] `[high]` **Max and min slope lines**: the steepest and shallowest lines
      through the error bars, and the gradient's uncertainty from them, as often
      taught in school and first-year labs; drawn dashed or dotted, with their
      slopes as variables (`p.slope_max`, `p.slope_min`).
- [ ] `[medium]` **A fit through the origin**, `fit proportional` (y = kx), for
      Hooke's law, Ohm's law and the like, where the intercept should be 0.
- [ ] `[medium]` **Other fits**: quadratic, exponential, power law (with their
      parameters as variables, as a linear fit's are).
- [ ] `[medium]` **`delta A` in a call inside another function's body** (`f(X) =
      agreement(X, k2)`) gets no uncertainty for `X` yet (the body is worked out
      once, given values only); pass the outer call's argument uncertainties on.
- [ ] `[low]` **Marker shapes per series** (circle, square, triangle, …), so a
      plot reads in black-and-white printing.
- [ ] `[low]` **The fit's equation in the legend**, as well as (or instead of)
      under the plot.
- [ ] `[low]` **A fit only across the data**, not the whole x axis (`fit across
      data`), for when extending it says more than the data does.
- [ ] `[low]` **Grid off, or a minor grid.**
- [ ] `[low]` **A plot's size** (width, aspect) in the exports.
- [ ] `[low]` **A residuals plot** under a fitted one: each point's distance from
      the line.
- [ ] `[low]` **Copying a plot as an image** (PNG or SVG) from the Rendered tab.
- [ ] `[low]` **Bar charts, histograms and two y axes**.
- [ ] `[low]` **Relative working for mixed formulas, step by step**: `(A + B)/C`
      as the sum's uncertainty first (δS = √(δA² + δB²)), then the quotient's
      relatively. Only if sheets need it; for now such formulas use
      derivatives.
- [ ] `[low]` **Snippets**: `def`, `@layout.list(1) { }` blocks, `@constants {
      }`. (Noted 2026-11-23: every `@` block, `@constants`, `@latex`,
      `@formula`, `@chem.species`, already completes as `@name {` … `}`, from
      its BlockMember; `@layout`'s don't.) (`def` functions were removed on 2026-11-16: a function is one line
      now, so the snippet would be `f(x) = …`.)

## 6. Sheets, output, and sharing

- [ ] `[high]` **Rethink the Create prompt: too long to paste, and the AI's
      sheets lean on LaTeX** (2026-11-22, Emily). Two problems found with
      Gemini: the prompt (about 52,000 characters, nearly all the primer) didn't
      paste in whole, and the sheet it wrote used inline `$…$` and `@latex` for
      what should have been calculation lines. A first attempt didn't work well
      enough and was scrapped, to think about the approach first. What it tried,
      for the record:
      - Rules marked as details in the language tree (`detail(…)`: how
        MathScribe shows or works something out, not what to write), said in
        the Reference but left out of the primer: 62 rules, 52,000 → 45,000
        characters.
      - The rules as a file to attach (`mathscribe-rules.md`, a Download
        button) with a short prompt of the request alone.
      - "The most important rule" at the primer's head and the prompt's end
        (every calculation a calculation line, never LaTeX), and rules on
        what `$…$` and `@latex` are for.
      - `@layout.sym` for formulas: a line in it whose names have no values yet shown
        rather than an error, so a formula sheet is `@layout.sym { … }` of
        calculation lines; the formula-sheet option and the example sheet
        using it.
      Progress (2026-11-23): formulas have a form of their own, `@formula {
      }` (not `@layout.sym`, which is only how lines are shown), and the
      formula-sheet option asks for it; `@latex`'s entry says it's for what
      MathScribe can't write. The prompt's length is still to rethink.
      To think about: a much smaller primer (the syntax a sheet needs, not
      everything the Reference says; examples over prose), whether the rules
      should be by task (a test needs different things than a lab write-up),
      a check of the answer on opening it (lines that are LaTeX but look like
      calculations), and trying the prompt on several AIs before settling.
- [ ] `[medium]` **Equations wider than the output pane**: they scroll sideways
      (with a scrollbar), which is easy to miss. Break a very long line onto
      rows, one `=` each, as `@layout.multiline` does, when it doesn't fit. (Found in
      a browser pass, 2026-11-16, along with notes that cut equations off beside
      them, fixed then: a note goes below an equation that doesn't fit beside
      it.)
      Progress (2026-11-16): the LaTeX export does this. An equation that might
      not fit (by about how much it draws) goes into `\msfit{one line}{rows}`,
      which LaTeX measures against the line, so the page, margins, font size and
      card it's in decide (latexKit.ts: `fitted`). The output pane could split an
      equation into rows the same way (`stepsOf`), measuring it in the page.
- [ ] `[medium]` **Installable and offline**: a progressive web app.
- [ ] `[low]` **An `@format` namespace** for how a value is *shown*, without
      changing the value or the maths. First: `@format.inv(x)`, a value shown
      flipped, as its reciprocal written out (a ratio a/b shown as b/a,
      1/(2.0 s) as 0.50 s⁻¹), rather than ^-1 appended. Others that may belong
      there:
      - `@format.frac`: as a fraction (0.75 → 3/4; π/4 kept symbolic);
      - `@format.eng`: engineering notation (exponents in multiples of 3),
        beside sci and dec;
      - `@format.prefix(k)`: in a chosen SI prefix (kN, mm);
      - `@format.sci`, `@format.dec`, `@format.percent`, `@format.exact`: the
        `:` settings on a name, as functions on an expression, where a `:`
        can't go (in `{{…}}` text, a table column);
      - `@format.polar`: a 2D vector as magnitude and angle (5.0 N ∠ 53.1°),
        from the vectors module;
      - `@format.abs`, `@format.sign`: a magnitude, or a forced sign (+2.0);
      - `@format.ratio(a, b)`: a ratio as a : b.

      To settle first: whether `@format` holds functions on values
      (`@format.inv(x)`), settings that chain like `@layout`'s
      (`@format.sci.frac`), or both; and whether the `:` settings on names
      become the same words (`x:sci` ≡ `@format.sci`), so how a value is shown
      has one vocabulary.
      **Decided (2026-11-15):** the chained approach. `@format`'s members chain
      like `@layout`'s, in any order (`@format.inv.sci`), so the open questions
      left are where a chain is written (on an expression, `@format.inv.sci(x)`;
      on a block, `@format.sci { … }`; or both) and whether the `:` settings on
      names become the same words.
      **Decided (2026-11-16):** `@format.inv(x)` is 1/x (it acts as ^-1), but
      written by inverting the fraction (m/V as V/m), not with ^-1 appended. A
      chain is written on a value, `@format.sci.frac(x)` (in `{{…}}` text and
      table columns too); blocks already have `@layout.sci { }`. The `:`
      settings on names are the same words (`x:eng` ≡ `@format.eng(x)`). First
      members: inv, sci, dec, eng, frac, percent, exact; the vectors module
      adds polar as its own; not prefix(k) (`to kN` does it) or abs (mathjs's
      maths).
      **Set aside (2026-11-16):** after weighing it up (formatting in `{{…}}`
      text and table columns, eng and frac, against a fourth place to set
      notation beside `:sci` and `@layout.sci`, and frac's clash with
      sig figs), `@format` waits until there's a clearer need: investigate how
      people would use it first (which notations they reach for, and where a
      `:` can't go). Flipping a fraction, which changes the value rather than
      how it's shown, became its own function instead: `@inv(x)`.

- [ ] `[medium]` **A long working line runs past the right margin** (2026-12-09,
      seen in `npm run visual`). The showcase's `v_fit = slope(t, x)` writes
      its sum out, `(0.10 s − 0.30 s)(0.051 m − 0.15 m) + … + (0.50 s − 0.30 s)(0.248 m − …`,
      and the step with the values in goes off the page in both LaTeX (page 3)
      and Word (page 4): it isn't broken across lines as other long steps are.
- [ ] `[low]` **A unit wraps apart in Word** (2026-12-09, seen in `npm run
      visual`): `Speed v_x,i = x_i / t_i`, a series too long for the line, has
      its unit split as `m` and `/s` across the break (page 4). A unit should
      wrap as one, with the values before it.

## 7. Language ergonomics (for people and AI)

Each item is a design decision to settle before changing syntax, the Reference,
tests, or the Create prompt:

- [ ] `[high]` **Errors in MathScribe's words, not mathjs's: as it works a
      line out.** A line mathjs can't read is said from its tree now ("Errors in
      MathScribe's words: a line that can't be read", CHANGELOG); what's left
      is what it says as it works one out: `8.314 J mol^-1 K^-1` gives mathjs's
      `Unexpected type of argument in function pow …`. Also: the editor could
      underline where (a `SyntaxProblem`'s `at`), with a quick fix where
      there's one.

- [ ] `[medium]` **How a value is shown, apart from its name.** `to` converts
      units in an expression (`v to km/h`, `to percent`), a function's
      parameters on entry (`m to kg`) and a constant's display (`@a_0:3 to
      angstrom`); and colons on a name chain sig figs, notation (`:sci`,
      `:dec`), units (`:deg`), vector display (`:ijk`), components (`:xyz`) and
      labels, with rules for which order and which combine. Look at keeping
      `name = expr` plain, with how it's shown said after the expression or as
      settings (e.g., `as deg`, `3 sig`).
- [ ] `[low]` **The `raw` step, made** (2026-11-29). `@steps.raw` is read
      and chosen, but no line makes a raw step yet: the value before
      rounding, `1/3 = 0.33333… ≈ 0.333`, only where it differs from the
      result. (Steps a line shows, CHANGELOG.)
- [ ] `[medium]` **Brackets that don't change meaning with what's around them.**
      `[…]` is a series or a range; `(…)` groups or calls (pairs need `@tuple`);
      `<…>` is a vector only where a value can start and there's a comma
      inside; `{…}` is a block or a chemical formula. Look at an explicit form
      for each kind of value where the brackets alone are ambiguous (e.g.,
      `@vec(3, 4)` beside `<3, 4>`), so nothing turns on spacing or what comes
      before.
- [ ] `[high]` **Clear errors for names that are taken.** `e`, `pi`, `tau`
      and `phi` are maths' constants; `A` is amperes (not ångströms); `m` is a
      variable or metres by where it is; `delta E` and `ΔE` aren't the same.
      Look at saying so plainly when a sheet shadows or trips over one, rather
      than quietly reading it one way.
      Found (2026-11-23): after `E = 1/2 * m * v^2` fails (v has no value),
      `v = sqrt(2 * E / m)` quietly gives 2.33 m^-0.5, `E` being mathjs's e
      and `m` metres; and `F = m * a` with neither defined complains only of
      `a`. Found again (2026-11-30): in a `@scope` where T and m aren't
      defined, `x = T * 2` is 2 tesla and `w = m * 2` is 2 metres, no error;
      a name used where it has no value, but a variable of that name exists
      in another scope, is worth saying so. (Now `[high]`: the last of
      "Results that are wrong without an error", CHANGELOG.)
      A line that works out from a name that failed to be defined (done
      2026-11-30: "A name whose line failed", CHANGELOG), or from a maths
      constant spelt as a variable would be, is worth an error.
- [ ] `[low]` **An import's uncertainty columns, named one way.** `csv.ts`
      reads `dx`, `δx`, `σx`, `delta_x`, `sigma_x`, `x_unc` and `x_err` as x's
      uncertainties. A CSV's headers often come from elsewhere (a logger, a
      spreadsheet), so decide whether to keep one name or treat the headers
      as outside data and read them all.
- [ ] `[low]` **One spelling for °C and °F** (2026-12-09): `celsius` and
      `degC` (and `fahrenheit` and `degF`) are both read, mathjs's aliases,
      against "one way to write each thing". Keep one of each (the Reference and
      the sheets in the content library use both) and stop reading the other.

## 8. Architecture and polish

- [ ] `[medium]` **Rough edges seen in the titration report** (2026-12-09,
      `visual/titration.txt`, `VISUAL_SHEET=titration npm run visual`):
      - A uncertainty or species for a whole series is typed on every member
        (`[2.88 pm 0.02, 3.44 pm 0.02, …]`, `[0.5105 g {KHC8H4O4}, …]`):
        `[…] pm 0.02` and `[…] {X}` are errors. With 32 pH readings it was
        left out.
      - A long series line runs past the LaTeX page's right margin (`X = (…,
        0.668 ± 0.010)  10 values`, its count cut off) rather than breaking.
      - A table of series with long headers overlaps in LaTeX (`Mass of KHP [g
        KHC₈H₄O₄]` over `Volume of NaOH [mL]`) and runs off the page in Word
        (`Concentration of NaOH [M Na…`). Worked around with shorter names.
      - `{{diff}}` in text, after `diff = … to percent`, shows the fraction,
        `(1 ± 9) × 10⁻⁴`, where its line shows `(0.01 ± 0.09) %`; `{{diff to
        percent}}` is needed. A variable made with `to` keeps that unit
        elsewhere.
      - A product with a worded display name has no sign between: `M_KHP
        Volume of NaOH_i` (`KHP.M * V_std`) reads as one phrase.
      - A condition kept as a series, `keep = [16.00 mL <= V_b <= 24.00 mL]`,
        is shown `(false, false, false, …, false, false)`: the rows it keeps are
        in the middle, so its line says nothing. Showing the count kept, or the
        rows, would.
      - A numeric `@solve` in a function's block, used as a plot's curve
        (`pH_model(V) = { p = @solve(V = V_b(p), p, 7) … }`), finds the root
        only near its guess: the curve is drawn in pieces, silently, the call
        on a line of its own is an error, and the block's first line (the
        solve) is drawn as an empty row.

- [ ] `[low]` **Rough edges seen in the behaviours sheet** (2026-11-30):
      `0.0` shows as `0` in a series or vector (`<1.0, 0.0, 0.0> m` shows
      `⟨1.0, 0, 0⟩ m`, as a step of its own); `F_net[2]` on a vector is
      `Undefined symbol F_net[2]` (say to use `:xyz`, or read it); a plot of
      several series labels its axes with units only (`[A]`, `[V]`); `delta
      log(a / 1 cm)` skips its substitution steps; `t[t > 2.30 s].avg` names
      its rows `t_{t>2.30 s,1}`; `F = m a` in `@formula`, after `m = 2.0
      kg`, is drawn `m × a` (the product's × chosen by m's value, which a
      formula shouldn't look at).
- [ ] `[medium]` **An angle in radians isn't a plain number** (2026-12-09,
      `visual/pendulum.txt`, `VISUAL_SHEET=pendulum npm run visual`). The
      large-amplitude series `1 + θ²/16 + 11θ⁴/3072` needs θ as a number:
      `x = [theta_0 to rad]` keeps rad as a unit, so `1 + x^2 / 16` fails with
      mathjs's own `Unexpected type of argument in function addScalar …
      actual: Unit`. Worked around with `[theta_0 / 1 rad]`. An angle in rad
      could count as a number where one is added to it, or the error could
      say to divide by 1 rad.
- [ ] `[medium]` **A unitless 0 in a vector of quantities** (2026-12-09,
      pendulum report): `W = <0, -m * @g>` is made, but `W + F_T` fails with
      mathjs's `addScalar` message and `cross(pos, W)` with "The units don't
      match". 0 is 0 in any unit, so it could take the others' (`<0 N, -m *
      @g>` works); at least the error should name the component.
- [ ] `[medium]` **Reciprocal seconds shown as hertz, newton metres as
      joules** (2026-12-09, pendulum report). A damping constant `gamma =
      -q.slope` (a fit of ln A against s) is `0.002112 Hz`, `omega_0 = 2 * pi
      / T` is `3.473 Hz`, and a series of decrements is in mHz while its mean
      is in s⁻¹; a torque, `cross(pos, W)`, is `(0, 0, −0.232) J`. The
      library's simplification picks a named unit of the same dimension;
      s⁻¹ and N m should stay as they're made unless the sheet asks for Hz or
      J (a display unit, `gamma:1/s`, is the only way today).
- [ ] `[medium]` **A vector's components each choose their own prefix**
      (2026-12-09, pendulum report): `F_net = (−0.269 N, −97.8 mN)`. They
      should share the first's unit, as a series' values now do
      (series/table.ts's `sharedUnitCells`); vectors and tuples are the core's.
- [ ] `[medium]` **A range's values shown with trailing points** (2026-12-09,
      pendulum report): `t_d = [0 s:300 s:30 s]` is shown `(0, 30., 60., …,
      300.) s`, in its table too, and `dt = t_d[2] - t_d[1]` as `30. s − 0 s
      = 30. s`. Each value takes 300's sig figs, so 30 gets a point to say its
      zero counts. A range's steps are exact: its values could be shown
      plainly, or to the from's and step's decimal places.
- [ ] `[low]` **Rough edges seen in the pendulum report** (2026-12-09,
      `visual/pendulum.txt`):
      - A mean of a name of several letters, `small.avg`, has its bar over the
        first letter in LaTeX (`\bar{small}`); Word draws it over all of it.
      - A condition on a series with a subscript and a display name,
        `small = T_a[theta_0 <= 15 deg]`, is shown `T_{a_{Release angle ≤
        15°}}`: a subscript inside a subscript, and not by T_a's display name,
        Period.
      - A function's parameter named like a series takes the series' display
        name: `T_model(L) = 2 * pi * sqrt(L / g)`, after `L:"Length" = […]`, is
        shown `T_0 = 2π √(Length/g)`. And a function's curve on a plot is in the
        legend by its name, `T_model`, not its display name, T₀.
      - A number before a function is typeset without a space: `0.0053024 *
        sin(phi)^2` is `0.0053024sin(φ)²`.
      - A unit of degrees in a Word table header has a wide gap: `Release
        angle [  °]`.
      - A plain sentence without `>` is read as maths, and the error doesn't
        say so: `The intercept should be zero: it is {{p.intercept}}, …` gives
        "… can't come straight after is". It could suggest `>` or `@text`.
      - `{{diff}}` after `diff = … to percent` shows the fraction again (seen
        in the titration report): `{{diff to percent}}` was needed twice.
      - The exact large-amplitude period needs the complete elliptic integral
        K(k) (or an iteration such as the arithmetic–geometric mean, which a
        function can't loop for); only the series can be written.
      - A fit through the origin (the existing `fit proportional` item) is what
        T² against L wants: the intercept is fitted, then checked against 0.

- [ ] `[high]` **The syntax tree and semantic layer** (2026-11-28, Emily;
      design: [MathScribe syntax tree and semantic layer: design](https://claude.ai/artifact/FxC4jsLp46kbxZdk9j5mE8)).
      The whole sheet as one lossless tree (text → tree → text exact, half-typed
      text included), statements as its unit, expressions as nodes read by our
      own grammar; beside it a semantic layer for scopes, bindings, symbols and
      contexts, so nothing parses hidden names (`t__2`, `delta__x`) or rewrites
      text for mathjs. Functions lexical and live, as in JavaScript. mathjs stays
      the evaluator, fed by a printer in the adapter. No backward compatibility
      while a prototype. Steps, each behaviour-neutral, checked in with Emily
      between them (groundwork: a performance baseline before step 1, the
      editor's tree readers listed for it, a side-by-side harness before step 2):
      1. ~~Statements own their lines (replacing `continued`); blocks as head,
         body and closer of entries.~~ Done 2026-11-28 (1a-1c).
      2. ~~Expressions as nodes; error and missing nodes for half-typed text.~~
         Done 2026-11-28: `tree/expressions.ts`, each statement's expression
         read into the tree, checked side by side with mathjs over the corpus.
      3. ~~The engine evaluates our nodes through the printer.~~ Done
         2026-11-28, as far as it can go before step 6: `preprocess` writes the
         expression's nodes (`readExpression`), not the lexer's flat parts. The
         engine still gets a line's text (its text rewrites come first), so it
         reads the statement's nodes themselves once step 6 removes those.
      4. ~~Contexts on the tree, replacing the readers' `inherited…` threading.~~
         Done 2026-11-29: a `LineContext` handed down as the tree is read
         (reading/reader.ts), each block's opener adding what it declares; a
         function's block, read at a call, is drawn in the call's context.
      5. Scopes, bindings and symbols; function blocks switch to the defining
         scope (a language change). Done 2026-11-29: function blocks look names
         up where they're written (lexical and live); `engine/core/symbols.ts`
         works a name's symbol out from its node (`bindingOf`, `symbolOf`),
         checked side by side with the engine's for every name in the corpus.
         The engine still draws names from mathjs's (hidden) names: step 7.
      6. Text rewrites and hidden-name parsing removed. Done 2026-11-29, as far
         as it goes before step 7: a line's steps and forms get its nodes
         (`LineInProgress.parts`, `FormLine.parts`); every module's step reads
         them (series where, extremes, brackets, list statistics; @solve;
         chemistry's reaction and substance lines); the expand stage's regexes
         are gone (`delta F`, `to percent`, `(a pm b)`, a prompt's `=`), each run
         side by side first. Still text, each read through the lexer's tokens:
         `expandDots`, constants' expansion, built-in calls written out, a
         module's `rewriteLine`, `withRowValues`, `returnLine`, a solve
         system's arguments. The `parse…Name` functions (9 of them, in 1 to 9
         files each) turn mathjs's hidden names back into what was written: they
         go once mathjs's nodes trace back to ours, in step 7.
      7. Later: the working, sig figs, uncertainty and LaTeX walk our nodes;
         the adapter builds the library's nodes directly (so each traces back to
         one of ours, and the hidden names stop carrying meaning).
      Formatting rules on expression nodes can land any time after step 2.
- [ ] `[medium]` **The text-splitting helpers on nodes** (2026-12-07). Five
      helpers in `tree/topLevel.ts` take text and lex it again (`splitArgs`,
      `splitEquation`, `topLevelAt`, `closingBracketAt`, `splitTopLevel`), from
      16 call sites that mostly have only text. Step 1 done 2026-12-07:
      `soleCall` gives each argument from the call's node (`argList`,
      `argumentTexts`), and `@name(…)` and the series' row-by-row calls use it
      (side by side first: 2,354 calls over the suite, none different). Step 2
      done 2026-12-07: `@table` and `@plot` read their call from the line's
      parts (series `readCall`: name, columns, settings), not `TABLE_CALL` and
      `PLOT_CALL` on its text, both gone (side by side first: 370 calls, none
      different). Step 3 done 2026-12-07: built-in calls (`@tuple(…)`,
      `@chem.total(…)`) are found as the tree's call nodes, not by
      `BUILTIN_CALL` and `closingBracketAt` on the text (builtinCalls.ts), and
      a `FunctionMember`'s `expand` gets its arguments split,
      `expand(args: readonly string[])` (side by side first: 1,123 lines and 15
      stray calls, none different). Next: a plot's dataset,
      `(t, x)`, split from its parts (plot.ts `bracketedDataset`'s `splitArgs`);
      `@solve` once the constants it expands are expanded on nodes; the
      editor's grid (`tableText.ts`, `tableMenu.ts`) from the tree; then the
      text helpers go.
- [ ] `[low]` **The maths adapter's loose ends** (left from "Core, modules and
      the maths library", in CHANGELOG.md): the adapter throwing typed errors
      as it evaluates, rather than `mathsError` reading message text; and the
      ~70 comments in the core that name mathjs. (The tree's lexer mirroring
      mathjs's reading of characters goes with "The syntax tree and semantic
      layer", whose grammar reads expressions itself.)
- [ ] `[medium]` **One harmonious structure** (2026-11-17, from the
      codebase-wide audit). Remaining items:
      - Step 5 sub-items: hovers (`BUILTIN_BEFORE`, `UNIT_PLACE`, a namespace
        before a dot, `IN_BRACES`), which could read the token under the pointer
        from the whole line; and braced names, `{dietz` (`BRACED_SO_FAR`),
        which are chemistry's syntax, in prose too, so belong to a hook of the
        module's for its own suggestions.
      - Step 6: constants as `words()`, patterns with `src`/`named`, file by
        file as each is touched.
- [ ] `[medium]` **MathScribe as a language** (looked over 2026-11-20):
      Remaining items: (3) call signatures with one options syntax, from which
      the ⚙, parameter hints, argument errors and the Reference come; new
      syntax (literal tables) built as declared syntax from the start. ((4),
      names and scopes in one pass, with places, is step 5 of "The syntax tree
      and semantic layer".)
- [ ] `[medium]` **Evaluate in a web worker**, if very long sheets still lag once
      typing pauses.
- [ ] `[low]` **MathScribe in someone else's app** (2026-11-17):
      1. Registration as the public way in: `<MathScribe
         modules={[...defaultModules, MyPlugin]} />` and `registerModules`,
         with MathScribe's own modules exported as `defaultModules` (the folder
         discovery stays for this app's own build).
      2. A library build (Vite library mode, TypeScript types) with two entries:
         `mathscribe` (the component, registration, the modules) and
         `mathscribe/plugin` (the module API).
      3. An embeddable `<MathScribe />`: `App.tsx` is a whole page (top bar,
         tabs, files, a global stylesheet, storage keys); it needs props (the
         starting text, `onChange`, options) and its styles scoped to it.
      4. A plugin package: explicit (import it, pass it in `modules`), or
         self-registering (importing it registers it); later, perhaps, a Vite
         plugin that registers every dependency tagged `mathscribe-plugin`.
      Known limit, to document rather than lift: modules install once per page
      (grammar, `@` members, lex rules and the line cache are page-wide), so
      several `<MathScribe />` share them and a module can't be uninstalled.
- [ ] `[medium]` **Units read from the library's parts, not its text**
      (2026-11-28, Emily; the guard's group C). Code outside the maths adapter
      still parses mathjs's unit strings (`kg*m/s^2`, `(J)/(mol K)`, `mol*molEDTA`)
      with patterns of its own, though the library's interface already gives a
      quantity's units as parts (`unitParts`: name, prefix, power), so a change
      of library would break them (CLAUDE.md: one maths adapter). The 39 cases
      left in `src/lib/literals.test.ts`'s `KNOWN` are all these:
      `unitTex` and `splitUnit` (core/tex.ts: normalising and typesetting a
      unit, its numerator and denominator, label units and powers); the plot's
      unit as plain text (series/plotGraph.ts); a unit's names split out for
      species (chemistry/species.ts); how `readUnit` joins a unit's pieces
      (core/literals.ts); and counting a unit's names (core/normalise.ts).
      Instead: where there's a quantity, read its `unitParts`; where there's
      only text (a unit as typed, `to km/h`), have the library read it into
      parts (an interface function, e.g. `unitPartsOf(text)`), and typeset
      from parts. Add to the interface what's missing (a part's place above
      or below the line, a label unit). Behaviour-neutral, golden tests and
      the visual check proving it; each file comes off `KNOWN` as it's done.

- [ ] `[medium]` **A line's settings handed to chemistry's typesetting, not
      set as page-wide state** (2026-12-09, from the codebase review).
      `EngineModule.beginLine`, `useLineSettings` and `endLine` exist only so
      chemistry can set and clear globals (`setSpeciesNames`,
      `showSpeciesOnLine`: chemistry/module.ts) that its species' LaTeX reads.
      Hand the sheet's species names and the line's display setting
      (`m:formula`, `m:name`) to the typesetting where it's asked for, and the
      three hooks and the globals go. Behaviour-neutral, golden tests proving it.

- [ ] `[medium]` **`workParsed` in stages** (2026-12-09, from the codebase
      review). `Calculator.workParsed` (calculator.ts) is one 330-line method
      that runs a line's whole pipeline in order: its left-hand side and
      expression as LaTeX, the working of the sheet's functions it calls, the
      special steps (`delta F`, a series' statistics, a name's definition),
      the substitution, sig figs, the value and its unit, its uncertainty and
      notation, and the equation's parts. Each stage as a method of its own,
      handed one context for the line, so each can be read and changed alone.
      Behaviour-neutral, one stage per step, the golden tests proving each.
      (calculator.ts is now ~102 KB: CLAUDE.md's "~63 KB" wants updating.)

## 9. Mobile view (Level 2: touch & small screens)

- [ ] `[high]` **A row of symbol keys above the keyboard**: `*`, `^`, `_`, `@`,
      `{`, `}`, `(`, `)`, `#`, `=`, `/`, and Tab (which a phone's keyboard
      hasn't, for accepting a suggestion and for indenting), shown while the
      editor has focus on a touch screen.
- [ ] `[medium]` **Tap for what hovering shows**: a name's value, a unit's
      meaning, an `@` member's description and a ⚙ row's help, by a long press
      (or a tap, in the output), as a touch screen has no hover.
- [ ] `[medium]` **Suggestions and hints above the keyboard**: the suggestion
      list, parameter hints and the rename panel kept in the part of the screen
      the keyboard doesn't cover (the visual viewport), and the cursor's line
      scrolled into view as the keyboard opens.
- [ ] `[medium]` **Equations narrower on a phone**: a long line of working
      scrolls sideways in the output; laid out one `=` a row when it's wider
      than the pane, as the LaTeX export already does (`fitted`), it wouldn't
      need to.
- [ ] `[medium]` **Plots on a phone**: tick labels and the legend sized for a
      small drawing (the drawing scales down whole, so its text gets small), and
      a tap on a plot to see it full screen.
- [ ] `[medium]` **The Create, Export and Template dialogs on a phone**: full
      screen, with their buttons in reach at the bottom. Note (2026-11-22, the
      to-dos' sweep): Template is no longer a dialog but a list in the top
      bar's New menu (FileMenus.tsx), so this is the Create and Export dialogs,
      and the New and Save menus' bars on a narrow screen.
- [ ] `[low]` **Menu entries for what only shortcuts do**: rename (F2), go to
      definition (Ctrl+Click, F12), format (Ctrl+Shift+F), comment (Ctrl+/),
      find; in a long-press menu on a name, or the Input pane's Options.
- [ ] `[low]` **Bigger tap targets in the editor**: the fold arrows in the
      gutter, a table's or plot's ⚙, an import's ▼ ▲ × and Choose a CSV file…
      button, at least 40px for a finger.
- [ ] `[low]` **A notch and rounded corners**: the top bar and the Input/Output
      switch clear of a phone's notch and home bar (`env(safe-area-inset-*)`,
      with `viewport-fit=cover`).
- [ ] `[low]` **Landscape and tablets**: a phone turned sideways is often wider
      than 800px, so it gets the side-by-side panes; check they're usable
      there, and that the divider drags by touch on a tablet (it's pointer
      events, so it should).
- [ ] `[low]` **Swipe between Input and Output**, as well as the switch.
- [ ] `[low]` **Open a sheet from the phone's share sheet** (a web share
      target, once the app is installable) and **Share through it** (the Web
      Share API, in place of copying the link, where the phone offers it).