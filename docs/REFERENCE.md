# MathScribe reference

Everything a sheet can say, by topic: how each thing is written, what it does, the rules for
writing it, and examples, each a whole sheet you can paste in. The Reference tab in the app
shows the same, with each example worked out beside it.

<!-- Made from the language tree (src/lib/language/), as the Reference tab and the AI primer are:
don't edit it by hand. `npm run docs` writes it again after the tree changes. -->

**Topics:** [Basics](#basics) · [Units](#units) · [Significant figures](#significant-figures) · [Uncertainty](#uncertainty) · [Repeated measurements](#repeated-measurements) · [Table settings](#table-settings) · [Typed table settings](#typed-table-settings) · [Plot settings](#plot-settings) · [Graphs](#graphs) · [Graph settings](#graph-settings) · [Functions](#functions) · [Formulas](#formulas) · [Vectors](#vectors) · [Tuples and coordinates](#tuples-and-coordinates) · [Constants](#constants) · [Chemistry](#chemistry) · [How lines are shown](#how-lines-are-shown) · [Layout](#layout) · [References](#references) · [Solving](#solving) · [What a reference says](#what-a-reference-says) · [Built-in constants](#built-in-constants)

## Basics

Assign a value. Text after // on a calculation is a note, shown beside the result.

- A note goes after what the line says, on a calculation or a block's opener: m = 2.00 kg   // mass.

```
m = 2.00 kg   // mass of the block
```

A line starting with // is a comment, never shown. A blank line is spacing; two leave a gap in the output.

- Don't use \# for a comment: a line starting with \# is a heading, and \# anywhere else isn't read.
- A // line is never shown or worked out, wherever it is: in a block, a function, or a @text block (where it doesn't split a paragraph).

```
// the block's mass
m = 2.00 kg
```

Use earlier variables; the working is shown with values substituted.

- Always write \* for multiplication: 1/2 \* m \* v^2, 2 \* pi \* r. Never 2m or 1/2 m v^2.
- Don't write LaTeX in calculation lines (\\frac, \\cdot): write plain maths.
- A variable can be redefined; later lines use the newest value.

```
m = 2.00 kg
F = m * 9.81 m/s^2
```

Names are letters, digits and underscores, and \_ makes a subscript: v\_0 is v₀, v\_1x (or v1x) is v₁ₓ, F\_net\_x is F\_net,x; a subscript that's a word (net, max) is upright. Greek letters by name (theta, mu\_k, Delta) or as characters (ΔE, ω).

- Name things as the question writes them.
- Write Δt, not dt. No dots in names.
- Don't use phi, tau, e or pi as names of your own.
- A Greek letter typed into a name stays part of it: ΔE is a variable of its own, while Delta E (with a space) is E's uncertainty; both show ΔE.
- Type one as \\ and its name, then Tab or a space: \\Delta gives Δ, and the space ends the name, as in LaTeX (\\Delta E types ΔE). Not in headings, prose, @latex, notes or \$…\$, where \\Delta is LaTeX.

```
v_0 = 2.0 m/s
Δt = 1.5 s
mu_k = 0.150
a = v_0 / Δt
```

Powers are ^. The functions of maths: sqrt, sin, cos, tan, asin, acos, atan, atan2, exp, ln (natural), log (base 10, or log(x, b) for base b), abs, min, max, round; and pi and e.

| Written | Does |
| --- | --- |
| `sqrt(x)` | Square root |
| `cbrt(x)` | Cube root |
| `nthRoot(x, n)` | The nth root |
| `abs(x)` | Absolute value |
| `exp(x)` | e to the power x |
| `ln(x)` | Natural logarithm |
| `log(x, b?)` | Base-10 logarithm, or base b with log(x, b) |
| `sin(θ)` | Sine; angles in rad, or with deg |
| `cos(θ)` | Cosine; angles in rad, or with deg |
| `tan(θ)` | Tangent; angles in rad, or with deg |
| `asin(x)` | Inverse sine, in rad (add to deg) |
| `acos(x)` | Inverse cosine, in rad (add to deg) |
| `atan(x)` | Inverse tangent, in rad (add to deg) |
| `atan2(y, x)` | Angle of the point (x, y), in rad |
| `sinh(x)` | Hyperbolic sine |
| `cosh(x)` | Hyperbolic cosine |
| `tanh(x)` | Hyperbolic tangent |
| `round(x, n)` | Round to n decimal places |
| `floor(x)` | Round down |
| `ceil(x)` | Round up |
| `min(a, b, …)` | Smallest value |
| `max(a, b, …)` | Largest value |
| `factorial(n)` | n! |
| `norm(r)` | Length of a vector or tuple: norm(\<3, 4\>) = 5 |
| `dot(a, b)` | Dot product of two vectors |
| `cross(a, b)` | Cross product of two 3D vectors |
| `pi` | π ≈ 3.14159 |
| `e` | Euler’s number ≈ 2.71828 |
| `tau` | τ = 2π |
| `phi` | The golden ratio ≈ 1.61803 |

- Everything mathjs has works, except matrices: square brackets make a series, \[1.0 s, 2.0 s\].
- pi, e and the like stay symbols in substitution steps, and so does a variable made only of numbers and them: after theta = pi/4, sin(theta) shows sin(π/4).
- sin, cos and tan of exact angles are exact: sin(pi) is 0, sin(30 deg) is 0.5.
- A value is real and finite: sqrt(-4), ln(-1) and 1/0 are errors, not 2i or ∞.
- A plain number is radians: sin(30) is 30 rad, and gets a warning (more than a whole turn is likely degrees). Write degrees with deg: sin(30.0 deg).
- A name of your own with a number or subscript is a name of its own: with e1 and e\_1 defined, e is still Euler's number.
- phi and tau are built in too (the golden ratio, 2π): define them before using them as names of your own.
- atan2(y, x) takes coordinates with units, as long as they match: atan2(1.0 m, 2.0 m).

```
r = 2.00 m
A = pi * r^2
h = sqrt(2 * 9.81 m/s^2 * 1.20 m)
```

@ starts everything built in rather than written in the sheet: constants (@c), blocks (@constants \{ \}, @center \{ \}), MathScribe's own functions (@tuple, @table, @plot, @solve, …) and namespaces, whose members are written with a dot (@chem.substance). mathjs's maths isn't (sin, sqrt, norm).

- The names of MathScribe's functions are free for your own: tuple(a, b) = … defines a function of yours.
- Your own constants are @name too, so they can't take a builtin's name: chem, constants, a layout's word (center, sci, …), or one of MathScribe's functions.

```
E = @h * @c / 532 nm to eV
```

What a call makes that has members, as a name given it does (p = @plot(…), then p.slope), can have them read straight off the call, anywhere in a formula: @plot(t, x; fit linear).slope, @chem.substance(\{H2O\}).M. The working shows the member as a named one's would be.

- It's made as a line of its own would make it, but not shown: a plot read this way isn't drawn.
- A member it doesn't have is an error that lists the ones it has. After the call and its dot, the editor suggests them.

```
t = [0.10, 0.20, 0.30, 0.40] s
x = [0.051, 0.098, 0.152, 0.199] m
v = @plot(t, x; fit linear).slope
M_water = @chem.substance({H2O}).M
```

Products are written as in a textbook: 1/2 \* m \* v^2 shows ½mv², 2 \* pi \* r shows 2πr. Where a number comes next, or a unit ends a factor, a × keeps them apart (2.00 kg × 9.81 m/s²); brackets go only where they're needed: a value to a power, (2.0 s)², a negative after another factor, a sum, m(v + u). The Output options can show · in every product.

```
m = 2.00 kg
v = 3.0 m/s
K = 1/2 * m * v^2
```

Brackets with others inside them change, as in textbooks: ( ) innermost, then \[ \], then ( ) again, so ((a + b) \* c)^2 shows \[(a + b)c\]². A function's brackets stay round, and so do a tuple's. What you type stays as you wrote it.

```
a = 1.0 m
b = 2.0 m
c = 3.0
d = ((a + b) * c)^2
```

Headings. \# and \#\# are numbered, like LaTeX sections. In headings and block titles, a\_b is a subscript (write \\\_ for a plain underscore) and \$…\$ is maths.

- A line starting with \# is always a heading: write // for a comment.
- x\_\{max\} takes a subscript of more than one letter.

```
# Section
## The 2p_z orbital
### Energy $E_n$
```

A line starting with \> is a paragraph of text.

- Don't start a line with \$: \$…\$ is inline maths, for prose.
- Write \\\$ for a dollar sign that's just a dollar sign, in any text: It costs \\\$5.

```
> Prose, with inline maths like $E = mc^2$.
```

```
> The kit costs \$12, or \$4 a part.
```

\*\*…\*\* makes text bold and \*…\* italic (\*\*\*…\*\*\* both), and \[text\](https://…) is a link, in prose, @text blocks, headings, block titles and notes.

- A \* starts emphasis before a letter (not a space) and ends it after one, so 2 \* 3 stays as typed. Write \\\* for an asterisk that's just an asterisk.
- Emphasis can hold maths and values: \*\*the speed was \{\{v\}\}\*\* is bold, its value too.
- Underscores don't make emphasis: a\_b is a subscript.
- A link goes to a web or mail address (https://…, mailto:…); anything else in \[ \]( ) is left as typed.

```
> The slope is **twice** the *expected* value, so friction matters.
```

\{\{name\}\} in prose or a heading puts in a variable's value as worked out above it, with its unit and sig figs. Settings and to work in it: \{\{V:3 to L\}\}.

- Don't type a worked-out number into prose: write \{\{name\}\}, so it stays right.
- Any expression works: \{\{2 \* m\}\}, \{\{delta F\}\}, \{\{t\[1\]\}\}, \{\{t.avg\}\}; and settings (\{\{x:3\}\}, \{\{x:sci\}\}) and to.
- A value is worked out where the text is, so it must be defined above it: one that isn't is marked as an error, and left as typed.
- Inside \$…\$ it goes into the maths, as its LaTeX: \$v\_f = \{\{v\}\}\$. In the exports, each value is inline maths.
- A builtin is written bare in text, as on a line of its own: @show.only.name.sym \{ v \} works it out as a line of the sheet there would be, showing those steps (after the @show blocks around the text): v = d/t. Write \\@ for an @ that isn't a call.
- @name(v) is how a name is drawn, with its display name: v, T² for squared.T:"\$T^2\$", t̄ for t.avg, a function's head. Several, @name(L, t), are listed with commas; on a line of its own it shows them too. Each must be defined above it. As any expression, it can go in \{\{ \}\} too: \{\{@name(v)\}\} is the same.
- A constant alone, @g, stays a word; its value is \{\{@g\}\}, and @name(@g) its symbol.

```
T = [1.21, 1.17] s
> The mean period was {{T.avg}}.
```

```
v = 2.0 m/s
> So $v_f = {{v}}$, as expected.
```

```
d = 2.00 m
t = 0.50 s
v = d / t
> The speed, @show.only.name.sym.val { v }, is steady.
```

```
squared.T:"$T^2$" = [1.28, 1.46] s^2
L = [30.8, 35.9] cm
> @name(squared.T) is plotted against @name(L).
```

@latex \{ … \} is raw LaTeX, displayed but not calculated: for what MathScribe can't write. A formula goes in @formula \{ … \}.

```
@latex { \int_0^\infty e^{-x}\,dx = 1 }
```

Over several lines, it goes up to a \} on its own line.

```
@latex {
    \begin{aligned}
      F &= ma \\
        &= 19.6\,\mathrm{N}
    \end{aligned}
}
```

A name can be shown as words, with a setting in quotes on the name being assigned: n\_Na:"Moles of \{Na^+\}" = …. It's shown so wherever the variable is: on its own line, in later substitutions and in the exports.

- It can hold formulas and values; a value in it is the one when the variable was defined. It combines with the other settings: n:3:"Moles":sci = ….
- Subscripts work as in names: m\_ball, x\_\{max\}, F\_net\_x; one starting with a capital letter is a formula, m\_\{H2O\}. \$…\$ is maths.
- A name made from it is made from its words: its uncertainty, delta T2, is shown as δ before them.

```
V_s = 25.00 mL
n_X = 0.00120 mol
n_Ca:"Moles of {Ca^2+} in {{V_s}}" = n_X / 6
```

```
T2:"$T^2$" = 4.0 s^2 pm 0.2 s^2
delta T2
```

A line that leaves a ( or \[ open carries on over the lines after it, up to the one that closes it, so a long series, @table or @plot (or any call) can list one thing a line.

- The lines inside are indented further than the first; the closing bracket can be under the first line. A blank line, or one not indented further, ends it.
- A trailing comma before the closing bracket is fine (the formatter takes it out). A note can go on any of its lines.
- The formatter (Ctrl+Shift+F, or saving) lays it out so.

```
t = [
    1.52,
    1.48,
    1.55
] s
```

@scope(Title) \{ … \} is a block whose variables are its own: what's assigned inside is local to it.

- Indent the lines inside 4 spaces.
- To work a block out without showing it, put it in @hidden \{ \}.
- Don't end a line with : to start a block: write @scope(Title) \{.
- Inside a block you can read everything defined above it, in the blocks around it too.
- What's assigned inside is gone at its \}; a name that's outside too is shadowed, and the outer value is as it was.
- The title in its brackets is optional: @scope \{ \} has none.
- A title can be a heading: @scope(\# Kinematics) \{ titles it as a numbered section, @scope(\#\# Energy) \{ as a subsection; without \#, it's a plain bold title. A note goes after the \{.
- A block is only opened so: Title \{ or a bare \{ isn't one.
- A short block can be on one line, its body between its \{ and \}: @scope(Box) \{ m = 2.00 kg \}; so can any @ block (@center \{ x = a + b \}, @text(Aim) \{ To find g. \}, @constants \{ k = 4.0 N/m \}), and a note goes after its \}.

```
g = 9.81 m/s^2
@scope(Steeper ramp) {
    theta = 45.0 deg
    a = g * sin(theta)
}
```

```
m = 2.00 kg
@scope(Lighter) { m = 1.00 kg }  // m is 1.00 kg only inside
F = m * 9.81 m/s^2
```

```
@scope(# Kinematics) {
    v = 2.0 m/s
    t = 3.0 s
    d = v * t
}
```

## Units

A unit goes right after the number. Compound units have no spaces.

- A unit goes right after a number: 9.81 m/s^2, 2.00 kg, 5.0 um (micro is u). Never after a name (m kg).
- Compound units have no spaces: kg\*m^2, J/mol/K.
- Litres are L and mL.
- A value in celsius or fahrenheit is a temperature: worked out with, it's taken in kelvin (2 \* 20.0 celsius is 586.3 K), and one less another is a change in temperature, in K (75.0 celsius - 20.0 celsius is 55.0 K). Write a change in temperature in K: 10.0 K, not 10.0 celsius; a warning says when a line looks like that mistake.
- A unit right after a number is always a unit, even where a variable has its name: after m = 2.0 kg, 3.5 m is metres. To multiply by such a variable, write \*; a warning says when a line looks like that mistake.
- Micro is u (5.0 um, 2.0 uF), or typed as µ or μ (5.0 µm); μ alone is still a name.
- A value you type keeps its unit wherever it's shown later: L = 1.00e-10 m stays in m.
- Worked-out results are shown in tidy units (N/kg is m/s², kg m/s² is N) with a sensible prefix, none beyond pico and tera; a single unit with a fractional power (Å^-1.5) is kept as it is.

```
g = 9.81 m/s^2
```

```
dT = 75.0 celsius - 20.0 celsius
```

to converts to another unit.

| Written | Does |
| --- | --- |
| `to` | Convert to a unit: v to km/h, or to percent |

- A variable defined with to (a = @a\_0 to angstrom) keeps that unit.

```
v = 25.0 m/s
v to km/h
```

Ångström is angstrom (A is the ampere).

```
r = 0.400 angstrom
```

name:unit shows (and keeps) the result in that unit, a value typed in another unit too (d:km = 2500. m shows d = 2.500 km); a to on the line shows that line in its own unit, and the name keeps the one it declares (d:km = 2500. m to mm). A plain angle from atan or asin counts as radians. Combine it with sig figs in either order: phi:3:deg.

- A unit that doesn't fit is an error (3.0 m can't be shown in deg); a plain number takes only an angle unit this way. Uncertainties are converted too.

```
phi:3:deg = atan(1.00 / 2.00)
```

Angles in deg or rad; trig functions accept either.

- Trig takes radians unless given deg; asin, acos and atan give radians, so add to deg.

```
theta = 30.0 deg
```

to percent shows a unitless result ×100 (stored as the fraction). Values with units are refused.

| Written | Does |
| --- | --- |
| `percent` | a unitless result ×100, with % |

- The variable keeps the fraction, so later lines work with it.

```
P = 0.950 angstrom^-1
dr = 0.010 angstrom
shell = P * dr to percent
```

## Significant figures

Numbers with a decimal point or a unit are measured; whole numbers alone (the 2) are exact.

- Write 1/2, not 0.5, for an exact factor: 0.5 is a measurement with 1 sig fig, and rounds the answer to 1.
- × ÷, powers and functions: the fewest sig figs of the inputs. + −: the least precise decimal place (12.52 m + 3.1 m = 15.6 m).
- Logarithms (ln, log) keep as many decimal places as their input has sig figs: ln(4.0) = 1.39. Exponentials (exp, or 10 or e to a measured power) the reverse: exp(1.4) = 4.
- Values are kept at full precision and rounded only to be shown, so rounding doesn't build up; a substitution step shows each variable to its own sig figs.
- Trailing zeros that count show with a decimal point (20., 90.°); where one can't show the precision, scientific notation does: 1.50 × 10³. Zeros that don't count show as typed: 30° stays 30°.
- Sig figs in the Output options can be a number instead of Auto, to show every result to that many.

```
d = 2 * 1.50 m
```

```
pH = -log(2.5e-4)
```

Trailing zeros without a decimal point aren’t significant. Write 300. m if they are.

- Prefer values like 12.0 m and 30.0 deg; write 300. m or 3.00e2 m when the zeros count.

```
L = 300 m
```

A rounded result of exact inputs follows ≈. Measured results use =; Options can switch them to ≈ too.

- A value with a ± always uses =.
- A result of exact inputs isn't limited (1/3 ≈ 0.333333): write name:3 = … to choose.

```
q = pi / 4
F = 2.00 kg * 9.81 m/s^2
```

name:n = … sets the sig figs of a result.

- Settings go on the name being assigned, left of = only: d:km = …, N:sci = …, L:dec = ….
- Later lines count it as that many; its value is kept at full precision. It keeps them with a fixed Sig figs setting too.
- It's that assignment's: a later m = … without :n counts as written again.
- With a pm uncertainty, the uncertainty sets its precision, and :n is ignored, with a warning.
- It works in blocks, function bodies, @constants and with @solve (d:3 = @solve(…, d)).
- A function's result takes its sig figs from its expression, so a measured number in it carries through.

```
third:3 = 1/3
```

:exact shows full precision.

| Written | Does |
| --- | --- |
| `exact` | full precision; never limits a result |

```
third:exact = 1/3
```

:sci always shows scientific notation, :dec always plain digits. A variable keeps its notation wherever its value appears; combine with sig figs and units, like E:3:sci:eV.

| Written | Does |
| --- | --- |
| `sci` | always scientific notation |
| `dec` | always decimal notation, no powers of ten |

- Without them, numbers are plain digits, and scientific for very large or small values, or where digits can't show the precision.
- :sci always uses a power of ten (but not × 10⁰); :dec never does, even where its zeros then can't show the precision.
- It works with uncertainties ((1.50 ± 0.02) × 10³ m), tuples and their unpacked names, and a function's result (f(x):sci = …).

```
N:sci = 1500. * 12.0
lambda:dec = 5.32e-7 m
x = lambda / 2
```

Exponents written as plain numbers (^0.5, ^(3/2)) don’t limit sig figs.

```
side = (4.00 m^2)^0.5
```

A measured zero counts by decimal places, and doesn’t limit a function’s result.

```
theta = 0.00 deg
c = cos(theta)
```

## Uncertainty

pm gives a value an uncertainty; it is shown as ±.

| Written | Does |
| --- | --- |
| `pm` | An uncertainty: 2.0 kg pm 0.1 kg |

- Write pm only where a value is defined, never inside a function's brackets: it propagates by itself.
- (2.0 pm 0.1) kg brackets it; 3.50 m pm 0.05 takes the value's unit. A value without pm has none.
- Write pm, never ± or +-: either is an error, as +- would otherwise subtract.

```
d = 3.50 m pm 0.02 m
```

A percentage uncertainty.

```
m = 2.00 kg pm 2%
```

Results combine uncertainties in quadrature. delta v = shows how; delta v / v is the relative uncertainty.

| Written | Does |
| --- | --- |
| `delta` | The uncertainty of a variable: delta F |

- delta F (shown δF) is F's uncertainty; on its own line it shows the working of its propagation.
- It works through any formula, functions and blocks too.
- Correlations are kept: each pm is a source of its own, so in F = m \* a then G = F / m, m's uncertainty cancels, and m - m has none.
- delta and Delta mean an uncertainty only before a defined variable; otherwise they're δ and Δ, names like any other (delta = 5 deg). Write delta \* x to multiply.
- A worked-out uncertainty is given to 1 sig fig (2 if it starts with 1), and its value to the same place: (20 ± 1) N. A declared one keeps the precision typed; with a fixed Sig figs setting, 2 sig figs.
- The working's derivatives are left out when the formula has a unit written in it or a function of yours, or when its inputs share a source; the result still counts it.

```
d = 3.50 m pm 0.02 m
t = 1.21 s pm 0.03 s
v = d / t
delta v =
delta v / v
```

## Repeated measurements

A series is measurements under one name, t = \[1.21 s, 1.17 s, 1.24 s\] (or a column of @import or @table). t on its own is the series; t\[2\] is one of its values, and its statistics are members of it: t.avg is the mean ± standard error, t.count the count, t.sum the sum.

| Written | Does |
| --- | --- |
| `t` | The series: its values, listed |
| `t[1]` | One of its values, by its number |
| `t[2:4]` | A slice: from, to and step, any left out |
| `t.avg` | Mean, ± the standard error |
| `t.count` | Number of values |
| `t.sum` | Sum of the series |
| `t.std` | Sample standard deviation |
| `t.sem` | Standard error of the mean |

- A name is only a series if something made it one: v\_0, t\_1 and t1 are names of their own, and never make or join a series.
- On a line of its own, t lists its values, and t.avg, t.std, t.sem, t.count and t.sum each show their working: Σ notation, the members and their values. They're worked out from the series as it is then. A series in square brackets on a line of its own, \[t / n\], shows its values without keeping them.
- In a formula a series isn't one value: use one of its values, t\[2\], or a statistic, t.avg; or work out a new series from it, \[2 \* t\].
- The sum carries the members' pm uncertainties; the mean's is σ/√n, from their spread. delta t.avg shows its working. Every use of a mean shares one source, so t.avg twice in a formula is correlated.
- Members must have compatible units; results are in the first member's unit.

```
t = [1.21, 1.17, 1.24] s
t
t.avg
t.count
t.sum
t[2]
```

A function can work row by row: its formula in square brackets, G(L, T):"\$g\$" = \[4 \* pi^2 \* L / T^2\], shown as its rule, g\_i = 4π² L\_i / T\_i². A line that calls it with series makes a series, as the rule with them in would: exp.g = G(L, T).

- Called with values only, it's one value: G(30.8 cm, 1.13 s). A value given with a series is the same in every row: G(L, 1.13 s).
- Its call is the whole of the line, as a rule is: inside a formula (2 \* G(L, T)) a series isn't one value.
- A function without brackets works out one value; \[G(L, T)\] works it out for each row.

```
L = [30.8, 35.9, 41.0] cm pm 0.5 cm
T = [1.13, 1.21, 1.31] s pm 0.01 s
G(L, T):"$g$" = [4 * pi^2 * L / T^2]
exp.g = G(L, T)
exp.g.avg
```

A series can be words, each in quotes: letters = \["a", "b", "c"\]. They're shown as they are, without the quotes: letters\[2\] is b.

- Maths in \$…\$ is drawn: "\$x^2\$" is x squared, "\$\\theta\_0\$" is θ₀. Backslashes are kept as typed, for LaTeX.
- A quote in the words is written \\": "say \\"hi\\"" is say “hi”, in typographic quotes.

```
letters = ["a", "b", "c"]
letters[2]
angles = ["$\theta_0$", "$\theta_1$", "$2\phi$"]
angles[3]
quoted = "say \"hi\""
```

A series can have a display name, as any name can: t:"Time" = \[…\] is shown as Time on its line, heads its column in @table and labels it on @plot (its axis, its row of the legend, and its fit's equation).

- Its values, slices and row in a rule are shown by it: t\[2\] as Time₂, t\[1:2\] as Time₁:₂, and t in \[2 \* t\] as Time with i below. Other settings on the name, t:"Time":3, are its values', as on t\[2\]:3.
- Its statistics are made from it: t.avg is Time with a bar over it, t.std σ with Time below; and an uncertainty from any of these, delta t\[2\] as δ Time₂.
- A series made again without one loses it. A plot's own label, xlabel "…", wins over it.

```
t:"Time" = [0.10, 0.20, 0.30] s
h:"Height" = [0.95, 0.80, 0.56] m
@table(t, h)
@plot(t, h; fit linear)
t.avg
```

max(t) and min(t), given a series on its own, are its largest and smallest values: the member each is, so the working says which, max(t) = t\[3\] = 1.24 s.

- The member keeps its own sig figs and uncertainty. If two values are equal, the first is picked.
- It works with a slice or a condition too, max(t\[2:4\]), naming the member of t it picks; and in a formula, max(t) - min(t).
- Given values, max(a, b) and min(a, b) are the largest and smallest of them, as always.

```
t = [1.21, 1.17, 1.24 pm 0.02 s] s
longest = max(t)
shortest = min(t)
spread = max(t) - min(t)
```

@interp(x, y, x\_0) reads a value off the data: y where x is x\_0, on the straight line between the two readings either side of it, written out with their members, y\[k\] + (y\[k+1\] - y\[k\]) (x\_0 - x\[k\]) / (x\[k+1\] - x\[k\]).

- x and y are series with the same rows; x may count up or down. x\_0 must be between two of x's values.
- Units, sig figs and uncertainties carry through as for the formula it is, and the working shows which readings it used.
- It works in a formula, 2 \* @interp(V, pH, V\_h), with a slice or a condition, but not in a function's body.

```
V = [10.0, 12.0, 14.0] mL
pH = [4.60, 4.73, 4.88]
pH_half = @interp(V, pH, 12.15 mL)
```

Values listed in a formula can be added up or averaged where they are, without naming a series: x\_sum = \[1, 2, 3, 4, 5\].sum is written Σ\[1, 2, 3, 4, 5\] = 1 + 2 + 3 + 4 + 5 = 15; .avg is that sum over how many, Σ\[…\] / 5.

- It's the sum written out, so its units, sig figs (the addition rule) and uncertainty are a sum's: a named value's pm carries through, and the mean has no standard error from their spread (name a series for that, t.avg).
- The values can be anything a formula can: names, members of a series, t\[1\], or another list's sum.
- One value that uses series is a rule worked out row by row, as \[F / g\] is, then added up: \[(t - t.avg)^2\].sum is Σᵢ (tᵢ − t̄)², over the rows the series all have. Its working writes the rows out with their values; past four, the first two, ⋯, and the last.
- Only .sum and .avg follow a list; for the others, t.std, t.sem and t.count, name a series first.

```
x_sum = [1, 2, 3, 4, 5].sum
L_avg = [1.52 m, 1.48 m, 1.55 m].avg
a = 3.0 m pm 0.1 m
P = 2 * [a, 2.0 m].sum
t = [1.0, 2.0, 3.0, 4.0] s
d = [2.1, 3.9, 6.2, 7.8] m
slope = [(t - t.avg)(d - d.avg)].sum / [(t - t.avg)^2].sum
```

@import() opens a file chooser for a CSV file. Its rows go into the sheet under the line, folded away, and each column becomes a series named for it: t, its values t\[1\], t\[2\], …. A unit in a header, t (s), goes with that column.

- The first row names the columns; a unit in brackets, t (s) or t \[s\], goes with every value in it. Values keep their sig figs as typed; commas, tabs or semicolons separate them, and empty cells are skipped.
- A column dx (or δx, σx, delta\_x, sigma\_x, x\_unc, x\_err) holds x's uncertainties, each row's as if typed with pm, in its own unit or x's; dx (%) is a percentage. It makes no variables of its own.
- Name an import (run1 = @import(…)) to keep two files apart: run1.x, run1.x.avg, run1.x\[3\].
- The data is kept in the sheet, and left out of the exports.

```
@import("ramp.csv")
    t (s), d (m)
    1.21, 3.50
    1.17, 3.48
    1.24, 3.52
t.avg
v = d[2] / t[2]
```

@table(…) shows series side by side, a row per number. name = … works out a column row by row, and makes it a series of its own (v\[1\], v\[2\], …), so v.avg works afterwards.

- A unit every value shares goes in the header; a value with an uncertainty shows as 3.0 ± 0.1; a row a series doesn't have shows —.
- An expression without a name (@table(x / t)) is just shown.
- A table of more than 60 rows shows its first 50 and last 5, with ⋮ between (all rows shows every one).
- Row labels are text, as a sheet's text is (\$…\$, \{KCl\}); a series of numbers labels with its values; a row it doesn't have is blank.
- In the exports it's a table, its title a numbered caption above it: in LaTeX a table float (tabularx), in Word a Word table, its header on each page.

```
t = [1.21, 1.17, 1.24] s
d = [3.50, 3.48, 3.52] m
@table(t, d, v = d / t)
v.avg
```

@table \{ … \} is a table typed cell by cell, for observations rather than numbers worked out: a row a line, its cells between \|s, its first row the header. Each cell is text: \$…\$ for maths, \{\{name\}\} for a value from the sheet.

- Its settings go in its brackets: @table(title "Observations", lines header) \{ … \} (Typed table settings).
- A short row has empty cells at its end; a cell with nothing between its \|s is empty. An empty cell is shaded, as a lab table shades what wasn't measured.
- In the first row, an empty cell after a filled one joins it: one header over several columns, Mass (g) over three trials. The second row is then the header under it; a column with nothing there has one header down both rows.
- A \| inside \$…\$ or \{\{…\}\} is theirs, not the end of a cell: \$\|x\|\$.
- Its ⚙ in the editor edits it as a grid in the Output pane: type into the cells, and add and take away rows and columns. A table of series' ⚙ opens the grid too, for its columns, its cells worked out.

```
m_1 = 12.3 g
@table(title "Observations") {
    Trial | Mass $m$ | Colour
    1     | {{m_1}}  | pale blue
    2     | 12.8 g   | deep blue
}
```

```
@table(title "Mass of each salt", lines header) {
    Salt  | Mass (g) |      |
          | 1        | 2    | 3
    {KCl} | 2.51     | 2.49 | 2.50
    {KBr} | 3.02     |      | 3.01
}
```

Square brackets make a series: its values listed, F = \[2.00, 3.00\] N, or a rule worked out row by row from other series, m = \[F / g\], with any other name used as it is. Series of different lengths use the rows they all have, with a warning.

- Each value is worked out as if typed on a line of its own, so units, sig figs, pm and settings on the name (m:3 = \[F / g\]) work.
- In a rule, a series' name is that row's value, and any other name is used as it is (its uncertainty from one source).
- It keeps the rows of the series it's from, so @table(d, t, v) lines up; if they have different rows, a warning says so: slice them to choose, \[d\[1:3\] / t\[1:3\]\].
- Square brackets are only for series (and their members): there are no matrices.
- Making a series again replaces it. Its line shows the values (the first three and last two of a long one); in @show.only.name.sym the rule, in @show.only.name.val the values.

```
F = [2.00, 3.00, 10.0] N
g_0 = 9.81 m/s^2 pm 0.02 m/s^2
m = [F / g_0]
m.avg
```

A range makes a series from where it starts to where it ends (both kept), by a step: t = \[0:2.0:0.5\] s. Without a step, it counts by 1: n = \[1:5\].

- Its values have as many decimal places as its start, end and step: \[0:2.0:0.1\] s is 0.0 s, 0.1 s, …, 2.0 s.
- The end and step can be in other units than the start (they're converted to it): \[0 s:500 ms:100 ms\].
- A negative step counts down: \[10:0:-2\]. The start and end must be given.

```
t = [0:2.0:0.5] s
n = [1:5]
k = [10:0:-2]
```

What a series' values share can follow its brackets, once for all of them: a unit, t = \[1.52, 1.48, 1.55\] s, an uncertainty, \[1.52, 1.48\] s pm 0.01 s or pm 2%, and a species, m = \[0.5105, 0.5112\] g \{NaCl\}.

- A value that has its own keeps it: in \[1.52, 1.48 pm 0.02, 950 ms\] s pm 0.01 s, the second's uncertainty is 0.02 s and the third is in ms. Only a number written alone takes the shared unit.
- A range's start, end and step take the shared unit too: \[0:300:30\] s.
- Settings on the name go on every value as usual: t:3:ms = \[1, 2, 3\] s pm 0.1 s is each value in s, with its uncertainty, shown in ms.
- A rule's values are worked out, so nothing follows its brackets: \[F / g\], not \[F / g\] N.
- The formatter (Ctrl+Shift+F, or saving) writes what every value has once, after the brackets, the one most of them have: \[1.52 s, 1.48 s, 950 ms\] becomes \[1.52, 1.48, 950 ms\] s. A value that differs keeps its own.

```
t = [1.52, 1.48, 1.55] s pm 0.01 s
L = [0:300:100] mm pm 2%
m = [0.5105, 0.5112 pm 0.0003] g {NaCl} pm 0.0001 g
t.avg
```

A slice takes some of a series' values, by their numbers: m\[2:4\] is m\[2\], m\[3\] and m\[4\]. Its parts are from, to (both kept) and step, and any can be left out: m\[3:\] to the end, m\[:2\] from the start, m\[::2\] every other one.

- A slice is a series of its own, numbered from 1: after z = m\[2:4\], z\[1\] is m\[2\].
- It looks its values up rather than copying them, so z\[1\] - m\[2\] is exactly 0, and it changes as m does.
- A bound below 0 counts from the end, -1 the last value: m\[:-2\] is all but the last, m\[-2:\] the last two; so neighbouring differences are \[m\[2:\] - m\[:-2\]\], however many values m has.
- It works wherever a series does: m\[2:4\].avg, @table(m\[2:4\]), @plot(t\[2:\], x\[2:\]), \[d\[2:3\] / t\[2:3\]\].

```
m = [1.0, 2.0, 3.0, 4.0, 5.0] kg
z = m[2:4]
z[1]
m[::2]
m[3:].avg
d = [m[2:] - m[:-2]]
```

A condition in a series' brackets keeps the rows where it holds: x\[t \> 0.2 s\] is x's values in the rows where t is over 0.2 s, renumbered from 1. Rows are matched by their numbers, so the condition can be on another series than the one it picks from.

- Comparisons (\<, \<=, \>, \>=, ==, !=) chain and combine: x\[0.2 s \<= t \<= 0.4 s\], x\[t \> 0.2 s and x \< 0.3 m\].
- A series of true and false is a condition too: keep = \[t \> 0.2 s\], then x\[keep\] and t\[keep\] stay paired.
- It works wherever a series does: x\[t \> 0.2 s\].avg, @plot(t\[t \> 0.1 s\], x\[t \> 0.1 s\]), \[first, ...rest\] = x\[t \> 0.2 s\].
- Something in the brackets that uses no series is worked out once: a whole number is a member, x\[n + 1\].
- A condition no row meets is an error: the series would have no values.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50] s
x = [0.05, 0.10, 0.16, 0.20, 0.26] m
b = x[0.2 s <= t <= 0.4 s]
x[t > 0.3 s].avg
keep = [t > 0.25 s]
@plot(t[keep], x[keep]; fit linear)
```

...x spreads a series' values in place, among values of its own: y = \[...x, 11 s\] is x's values, then 11 s.

- A slice spreads too: \[...x\[2:\], 0 s\]. Several can go in one series, anywhere in it.
- Each spread value is the series' value itself (its sig figs, its uncertainty from the same source), as a slice's is.

```
x = [1:5:1] s
y = [...x, 11 s]
y.count
```

\[a, b, ...rest\] = x takes a series apart: a is x\[1\], b is x\[2\], and rest the series of the rest, x\[3:\], renumbered from 1.

- Only the last name can gather the rest, with ...; it can be the only one: \[...all\] = x.
- Without a rest, x must have just as many values as there are names.
- What's taken apart is a series (or a slice of one): name a list first, c = \[5 kg, 6 kg\], then \[a, b\] = c.

```
x = [1:10:1] s
[first, ...rest] = x
rest.count
```

@plot(x axis, y series…) draws one series against another, with error bars for uncertainties. fit linear adds a best-fit line and its equation, and makes its slope and intercept members of the series: x.slope, x.intercept. Its settings, after a semicolon, are listed under Plot settings; the ⚙ after it sets them too.

- A named plot keeps its fit: p = @plot(x, y; fit linear), then p.slope, p.intercept and p.r2.
- Each axis is labelled with its name and unit; every y series must be in units that convert to the first one's.
- When every point has a y uncertainty the fit is weighted (each by 1/δy²), and the reduced χ²\_ν is shown: about 1 when the points scatter as their bars say. Otherwise its uncertainties come from the scatter.
- In a weighted fit x uncertainties count too, by the effective variance, 1/(δy² + (slope · δx)²); the line under the graph says which were used.
- What's on the axes is what's plotted: a point outside an axis's range isn't drawn, fitted, or in a named plot's series.
- With several series, each fit has its own: p.x.slope, p.y.slope. An unnamed plot makes x.slope and x.intercept.
- In LaTeX a plot is a pgfplots graph; in Word, a picture.

```
t = [0.10, 0.20, 0.30, 0.40] s
x = [0.051, 0.098, 0.152, 0.199] m pm 0.004 m
@plot(t, x; fit linear)
v = x.slope
```

Datasets with x values of their own go on one plot each in brackets, (x, y): @plot((t1, x1), (t2, x2)) draws two runs timed at different moments. Each is its own series, in the legend, with its own fit.

- What follows a dataset in brackets, up to the next, is plotted against its x too: @plot((t1, x1, y1), (t2, x2)).
- @plot(t, x, y) is still one dataset, x and y against t; it can be followed by others: @plot(t, x, (t2, x2)).
- Every x must be in units that convert to the first one's, and every y to the first y's.
- The x axis is named for its x if every dataset has the same one; otherwise by its unit (or xlabel "…").
- A named plot keeps each dataset's rows: p.t1, p.x1, p.t2, p.x2; and each fit by its series: p.x1.slope.
- A bracket that's only an expression, (x1 + x2) / 2, is a column worked out row by row as before.

```
t1 = [0.10, 0.20, 0.30] s
x1 = [1.0, 2.1, 2.9] m pm 0.1 m
t2 = [0.15, 0.25, 0.35, 0.45] s
x2 = [1.4, 2.4, 3.6, 4.4] m pm 0.1 m
p = @plot((t1, x1), (t2, x2); fit linear, legend top left)
p.x1.slope
p.x2.slope
```

A function of the sheet's, by its name alone, is drawn as a curve across the plot, beside the data: a model to compare the measurements with, @plot(L, T, T\_model). With no data plotted, @plot(t, f) draws f from t's least value to its greatest.

- The function takes one value, the x axis's, in its unit: T\_model(L) = … for an x axis of lengths.
- Its values share the y axis with the data, so their units must convert to the data's.
- It's drawn across the x axis the data make (or the settings' x from … to …), and can be coloured like a series' line: colour T\_model line red. It has no points, error bars or fit.
- f(t), with brackets, is a column worked out row by row instead, as in @table: a point for each of t's values.

```
L = [0.20, 0.40, 0.60, 0.80] m
T = [0.90, 1.27, 1.55, 1.79] s pm 0.02 s
T_model(L) = 2 * pi * sqrt(L / @g)
@plot(L, T, T_model)
```

A named plot keeps what it made under its name: its fit, p.slope, p.intercept, p.r2, and the series it drew, p.t, p.x (the rows on its axes, numbered from 1). A named import keeps its columns the same way, run1.t, so two files stay apart.

- A plot's series don't copy: p.x\[1\] is the value it drew first itself, with its sig figs and uncertainty. p.x is shown x\_p.
- Names with a dot work alike wherever they're made: a named import (run1.x\[3\]), a named plot (p.x, p.slope). Typing a name and a dot suggests what it holds.

```
t = [0.10, 0.20, 0.30, 0.40] s
x = [0.020, 0.098, 0.152, 0.199] m
p = @plot(t[t >= 0.2 s], x[t >= 0.2 s]; fit linear)
v = p.slope
p.x.count
```

## Table settings

@table(…)'s settings go after a semicolon in its brackets, separated by commas: @table(…; lines header, numbers off). Leave out any as it is by itself. Its ⚙ in the editor sets them too.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; lines header, numbers off)
```

`rows 5-20`: Only these rows: rows 5-20, rows 5- (from 5 on), rows -20 (up to 20), rows 7.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; rows 5-20)
```

`lines header`: How its lines are drawn. header: a line under the header, and after the row headers; grid: a line around every cell (as it is by itself); none: no lines.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; lines header)
```

`numbers off`: Row numbers down the side; numbers off leaves them out.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; numbers off)
```

`labels salts`: A series' values down the side, in the row numbers' place.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; labels salts)
```

`uncertainty off`: Each value with ± its uncertainty; uncertainty off shows the values alone.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; uncertainty off)
```

`all rows`: Every row, even in a long table (one is normally shortened).

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; all rows)
```

`title "…"`: Its caption, quoted so it can hold commas: title "Reactivity of the halogens".

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
salts = ["KCl", "KBr", "KI", "NaCl", "NaBr", "NaI"]
@table(t, x; title "…")
```

## Typed table settings

@typed table(…)'s settings go after a semicolon in its brackets, separated by commas: @typed table(…; title "…"). Leave out any as it is by itself. Its ⚙ in the editor sets them too.

```
@table(title "…") {
    Salt | Colour
    KCl  | white
    CuSO$_4$ | blue
}
```

`lines header`: How its lines are drawn. header: a line under the header, and after the row headers; grid: a line around every cell (as it is by itself); none: no lines.

```
@table(lines header) {
    Salt | Colour
    KCl  | white
    CuSO$_4$ | blue
}
```

`title "…"`: Its caption, quoted so it can hold commas: title "Reactivity of the halogens".

```
@table(title "…") {
    Salt | Colour
    KCl  | white
    CuSO$_4$ | blue
}
```

## Plot settings

@plot(…)'s settings go after a semicolon in its brackets, separated by commas: @plot(…; style both, style x lines). Leave out any as it is by itself. Its ⚙ in the editor sets them too.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, style both, style x lines)
```

`rows 5-20`: Only these rows: rows 5-20, rows 5- (from 5 on), rows -20 (up to 20), rows 7.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, rows 5-20)
```

`style both`: How its rows are drawn. points: each row a point (as it is by itself); lines: a line joining the rows, without their points; both: the points, joined by a line.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, style both)
```

`style x lines`: How one series' rows are drawn, the rest as the plot's style says: style V\_t lines.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, style x lines)
```

`fit linear`: A line fitted to the points. none: no fit (as it is by itself); linear: a best-fit line, its equation under the plot, its slope and intercept variables.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear)
```

`x from 0 to 10`, `log x`: The x axis's range (either end may be left out, to fit the data) and, with log x, a logarithmic scale.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, x from 0 to 10, log x)
```

`y from 0 to 10`, `log y`: The y axis's range and, with log y, a logarithmic scale.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, y from 0 to 10, log y)
```

`xlabel "Extension"`: The x axis’s name, in place of its series’ (its unit is still added: Extension \[m\]).

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, xlabel "Extension")
```

`ylabel "Force"`: The y axis’s name, in place of its series’ (its unit is still added: Force \[N\]).

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, ylabel "Force")
```

`uncertainty off`: Error bars for the points' uncertainties; uncertainty off hides them.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, uncertainty off)
```

`equation off`: A fit's equation and R² under the plot; equation off leaves them out (its slope and intercept are still variables).

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, equation off)
```

`legend top right`: Where its legend goes, listing each series and fit; without it, top left when there are several series. top left: in the top left corner; top right: in the top right corner; bottom left: in the bottom left corner; bottom right: in the bottom right corner; outside: beside the plot; off: none.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, legend top right)
```

`colour fit red`: A colour for every series' points (with their error bars), line or fit; colour F\_2 points green for one series'. One of black, grey, blue, red, green, orange, purple, teal, brown.

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; colour fit red)
```

`title "…"`: A title over the plot, quoted so it can hold commas: title "Run 1".

```
t = [0.10, 0.20, 0.30, 0.40, 0.50, 0.60] s
x = [0.051, 0.098, 0.152, 0.199, 0.248, 0.301] m pm 0.004 m
@plot(t, x; fit linear, title "…")
```

## Graphs

@graph(…) draws functions of x, as on graph paper, and marks where each crosses the axes, where it breaks, and where two meet, with their coordinates.

- Each function is an expression in x: x^2, sin(x), a \* x^2 (a is the sheet's). x is the graph's own, whatever the sheet calls x.
- Name a function to style it or to call it in the legend: g = sin(x), or f(x) = x^2. A function of the sheet's is drawn by its name with x, f(x), and named f.
- Several functions share the graph, each its own colour, with a legend.
- Marked: where each crosses the x and y axes, where two meet, and where one breaks: an asymptote as a grey dashed line, a jump's ends and a hole as dots, open where the curve doesn't reach. Each point has its coordinates beside it, and they're listed under the graph.
- A graph is square, its axes at one scale, a unit as long on each, and both −10 to 10 unless its settings say: x from -5 to 5 sets the x axis, and the y axis is as tall as that makes it, the origin in the middle; where no curve passes through that, it's moved to show them. Setting both ends of the y axis, y from 0 to 100, scales it to them.
- Values with units aren't drawn: a graph is of plain numbers.
- In LaTeX a graph is a pgfplots graph; in Word, a picture.

```
a = 0.5
f(x) = a * x^2 - 2
@graph(f(x), g = 1 / x, h = sin(x); colour h red, line h dashed)
```

A condition on x after a function is its interval: @graph(x^2, -2 \< x \<= 2). With \< its end is left out, an open dot; with \<= it's taken in, a closed one.

- Either end can be left out: x \>= 0, x \< 3. The ends are worked out, so they can be names: 0 \<= x \<= L.
- If every function has both ends, the x axis spans them.

```
@graph(f = sqrt(x), 0 <= x <= 4, g = 4 - x, 1 < x < 4)
```

Where a function breaks is found by looking closely where its values jump: an asymptote, where it grows without bound; a jump, its two sides' values, closed at its value there; a hole, where it comes to one value from both sides but has none.

```
@graph(f = floor(x), g = (x^2 - 1) / (x - 1), h = tan(x); x from -3 to 3, y from -4 to 4, intercepts off)
```

The line a function comes to as x runs off either way is an asymptote too: horizontal, (2x^2 + 1) / (x^2 - 1) comes to y = 2; or oblique, x + 1/x comes to y = x. Not at an end its interval closes, nor the line a function is.

```
@graph(f = (2x^2 + 1) / (x^2 - 1), g = x + 1 / x)
```

## Graph settings

@graph(…)'s settings go after a semicolon in its brackets, separated by commas: @graph(…; colour f red, line f dashed). Leave out any as it is by itself. Its ⚙ in the editor sets them too.

```
@graph(f = x^2 - 4, g = x + 2; colour f red, line f dashed)
```

`x from -5 to 5`: The x axis's range: −10 to 10 by itself, or the functions' intervals if every one has both ends.

```
@graph(f = x^2 - 4, g = x + 2; x from -5 to 5)
```

`colour f red`: A function's colour, by its name (each has its own by itself). One of black, grey, blue, red, green, orange, purple, teal, brown.

```
@graph(f = x^2 - 4, g = x + 2; colour f red)
```

`line f dashed`: How a function's line is drawn, by its name: solid by itself, dashed or dotted. One of solid, dashed, dotted.

```
@graph(f = x^2 - 4, g = x + 2; line f dashed)
```

`y from -5 to 5`: The y axis's range: by itself, as tall as the x axis is wide (at one scale), the origin in the middle (−10 to 10 by itself), or moved to show the curves if none passes through that; with both ends set, as they say.

```
@graph(f = x^2 - 4, g = x + 2; y from -5 to 5)
```

`intercepts off`: Where each curve crosses the axes is marked; intercepts off leaves them out.

```
@graph(f = x^2 - 4, g = x + 2; intercepts off)
```

`intersections off`: Where two curves meet is marked; intersections off leaves them out.

```
@graph(f = x^2 - 4, g = x + 2; intersections off)
```

`discontinuities off`: Where a curve breaks is marked: an asymptote dashed in grey (vertical, horizontal or oblique), a jump's ends and a hole as dots, open where the curve doesn't reach; discontinuities off leaves them out.

```
@graph(f = x^2 - 4, g = x + 2; discontinuities off)
```

`dots off`: A dot at each point marked; dots off leaves the dots out (their coordinates stay).

```
@graph(f = x^2 - 4, g = x + 2; dots off)
```

`coordinates off`: Each point marked has its coordinates beside it; coordinates off leaves them out (the dots stay).

```
@graph(f = x^2 - 4, g = x + 2; coordinates off)
```

`list off`: The points marked are listed under the graph; list off leaves the list out.

```
@graph(f = x^2 - 4, g = x + 2; list off)
```

`legend top right`: Where its legend goes, listing each function; without it, top left when there are several. top left: in the top left corner; top right: in the top right corner; bottom left: in the bottom left corner; bottom right: in the bottom right corner; outside: beside the graph; off: none.

```
@graph(f = x^2 - 4, g = x + 2; legend top right)
```

`xlabel "Time"`: The x axis's name, in place of x.

```
@graph(f = x^2 - 4, g = x + 2; xlabel "Time")
```

`ylabel "Height"`: The y axis's name, in place of y.

```
@graph(f = x^2 - 4, g = x + 2; ylabel "Height")
```

`title "…"`: A title over the graph, quoted so it can hold commas: title "Run 1".

```
@graph(f = x^2 - 4, g = x + 2; title "…")
```

## Functions

A one-line function, written as in maths.

- A function is one line, f(x) = …, or a block of lines (below); it can use variables defined above it. There are no loops.
- A function reads variables from where it's defined, as they are when it's called: g = 1.62 m/s^2 after h(t) = g \* t^2 / 2 is the g h(2 s) uses. One defined in a @scope block is only seen in that block.
- Units, sig figs and uncertainties carry through a call. A variable the body reads from outside gives its value but not its uncertainty: pass it as a parameter if that matters.
- Your function wins over a built-in of the same name: sum(a, b) = ….
- Its name on its own, f, shows its definition, f(x) = 2x² + 1, without working anything out; so does \{\{f\}\} in text. A function's block shows its head, f(x, y); so does @show.only.name (f(x), or its display name).

```
f(x) = 2 * x^2 + 1
y = f(3.0)
f
```

A function over several lines is a block with a name and parameters: its head, = and \{, then any lines a block holds, and last, if it gives something back, return with what that is.

| Written | Does |
| --- | --- |
| `return` | What a function's block gives back, on its last line: return z |

- A call reads its lines as a @scope block written where the function is: they see the variables there, as they are at the call (not names in the block the call is in), and their names are the call's own, gone after it, so z = f(1, 2) is a z of its own. Its working is shown as the lines around the call are.
- A variable passed in is that variable, shown by its own name: given K, delta A works out and reads as delta K does. A value passed in, f(3), keeps the parameter's name: y = x^2 = 3^2. A series passed in whole is that series inside, as in a one-line function: x.avg, \[(x - x.avg)^2\].sum.
- Where it's written, its lines are shown as written, return z as f(x, y) = z. Each call shows its lines worked out with the arguments, as a block titled by the call, before the calling line; a call on a line of its own, f(1, 2), is only that block, whose last line is its result.
- Without return it gives nothing back: call it on a line of its own, show(3), to show its lines.
- It can call itself, with a condition to stop: return n \<= 1 ? 1 : n \* fact(n - 1). Those calls are worked out, not shown.
- Settings for what it gives back go on its head, f(x):3 = \{, as on a one-line function; its return line shows the result as they say.

```
f(x, y) = {
    a = x^2
    z = a + y
    return z
}
z = f(1.0, 2.0)
```

```
fact(n) = {
    return n <= 1 ? 1 : n * fact(n - 1)
}
r = fact(5)
```

A series can be given to a function: its parameter is then that series, so the body can use its values, x\[1\], its statistics, x.avg, and work it out row by row, \[(x - x.avg)^2\].sum.

- Give the series by its name, f(t), or a slice of it, f(t\[2:4\]); the working shows the series' own names, t̄ for x.avg.
- The call is worked out from its body each time, with the series as it is then; its sig figs and uncertainty come from the series' values.

```
t = [1.0, 2.0, 3.0, 4.0] s
d = [2.1, 3.9, 6.2, 7.8] m
slope(x, y) = [(x - x.avg)(y - y.avg)].sum / [(x - x.avg)^2].sum
v = slope(t, d)
```

condition ? a : b gives a if the condition holds and b otherwise; conditions nest, for more than two cases.

- Conditions compare values: \<, \>, \<=, \>=, ==, and, or.
- It's typeset with a brace, as piecewise functions are, and the result has the sig figs of the value it came to.
- != and not work too. A comparison on a line of its own shows true or false: ok = sigma \< sigma\_allow.

```
ramp(x) = x > 0 ? x : 0
y = ramp(3.0)
friction(v, f_k) = v > 0 m/s ? -f_k : (v < 0 m/s ? f_k : 0 N)
F_f = friction(-1.5 m/s, 6.0 N)
```

The working shows the variables you passed in (r₁), not the parameter names.

- When the right-hand side is just the call, the line reads K = KE(m, v) = ½mv² = …: the call, then the function's expression; a call in a bigger expression is shown as usual.
- In @show.only.name.sym \{ \} the calling line shows the call and the function's expression, without values; in @show.only.name.val \{ \}, just the result.

```
area(r) = pi * r^2
r_1 = 2.0 cm
A = area(r_1)
```

name to unit converts that argument on the way in, so the working shows it in that unit. An argument in the wrong kind of unit, or with no unit, is an error.

- The definition shows the casts: E(n, m \[kg\], L \[m\]).
- A cast unit can't have spaces or brackets in it: write J/mol/K, not J/(mol\*K).

```
E(n, m to kg, L to m) = n^2 * @h^2 / (8*m*L^2)
m_e = 9.11e-31 kg
E_1 = E(1, m_e, 0.100 nm)
```

Settings after the parameters, f(x):3:deg, apply to every call’s result: its sig figs and unit, as on a variable.

- The definition says its unit after the equation (… in °); a tuple result takes it on each value.
- Settings on the calling line still win: w:2 = ang(y, x).
- A display name is how the function's head is shown, all of it: T(t, n):"\$T\$" = t/n is shown as T = t/n, so a formula can be used again and still read as one. A line that's just a call shows the formula in the call's place, in the names it was given (P = T(t\_total, N) is P = t\_total/N = …), a parameter given a value as its own name (t/n). Inside a longer expression the call is T(t\_total, N).
- For a symbol, put it in \$…\$ ("\$T\$", italic as a variable); words in quotes are upright ("Period").

```
ang(y, x):3:deg = atan(y / x)
phi = ang(1.0, 2.0)
```

```
T(t, n):"$T$" = t / n
t_total = 12.4 s
N = 10
P = T(t_total, N)
Q = T(8.1 s, 5)
```

A function can return a tuple of values, such as coordinates.

```
polar(x, y) = @tuple(sqrt(x^2 + y^2), atan2(y, x))
P = polar(1.00 m, 1.00 m)
```

@inv(x) is 1/x, written as the fraction turned over rather than with ⁻¹: @inv(m / V) is V/m, and a value whose unit is a fraction is turned over whole, so a conversion factor reads flipped, as in factor-label working.

- Units, species, sig figs and uncertainty follow as for any division. Zero, or a tuple, has nothing to turn over.

```
T = 2.0 s
f = @inv(T)
```

## Formulas

@formula \{ … \} is a block of formulas: each line is typeset, not worked out, and every name in it is a symbol.

- A name in a formula is never a value, a unit or a constant: in E\_k = 1/2 m v^2, m is a mass, not metres.
- A formula states a relation; it doesn't define anything. Work a value out on a calculation line, or with @solve.
- Each = in a line sets its sides apart: p V = n R T, or a = v / t = 2 d / t^2.
- Write formulas here, not in @latex: @latex is for what MathScribe can't write.

```
@formula {
    F = m * a
    E_k = 1/2 m v^2
    p V = n R T
}
```

## Vectors

\<…\> is a vector, shown ⟨…⟩. A unit after the \> applies to every component. Vectors scale and add, and norm, dot and cross work on them.

- A name holding a vector is shown with an arrow over it, F⃗, wherever it's used: over the letter, not its subscript (F⃗\_net). Its components and its norm are numbers, so they have none.
- @vector(3.0, 4.0) is the same vector as \<3.0, 4.0\>, written as a call.
- A vector is a tuple, so everything that works on tuples works on it: scaling, adding, to, norm, dot, cross and unpacking.
- cross takes a vector of two components as one in the plane, its z 0: the cross of two is ⟨0, 0, z⟩.
- What's worked out from a vector is a vector, and so is a function's result when its body writes one (f(x) = \<x, 2\*x\>); a plain tuple stays a tuple.
- Each typed component keeps its own sig figs; what's worked out has the fewest of its components'.
- A 0 among components with units takes theirs, as 0 is 0 in any unit: \<0, -2.0 N\> adds to other forces.
- \< starts a vector only where a value can start, and with a comma inside, so a \< b is still a comparison.

```
F = <3.0, 4.0> N
F_2 = 2 * F + <1.0, -1.0> N
mag = norm(F)
```

```
v = @vector(3.0 m/s, 4.0 m/s)
speed = norm(v)
```

```
r = <0.40 m, 0 m>
F = <0 N, 30. N>
tau = cross(r, F)
```

name:ijk shows a vector with unit vectors, î ĵ k̂. Vectors worked out from it are shown that way too.

- It works on a function's result: f(x):ijk = ….

```
v:ijk = <2.0, -1.5, 4.0> m/s
w = 2 * v
```

name:xyz also makes each component a variable of its own, a\_x, a\_y (and a\_z), shown under the vector.

- It combines with the other settings (F\_net:3:ijk:xyz) and works in function bodies. In @show.only.name.sym, the components are made but not shown.

```
a:xyz = <0.50, -9.81> m/s^2
t = 2.0 s
d_y = 1/2 * a_y * t^2
```

## Tuples and coordinates

@tuple(…) makes a tuple, shown as (x, y, z). A shared unit is written once; tuples scale, add, convert with to, and norm, dot and cross work on them.

- Don't write (a, b) for a pair: write @tuple(a, b). \<3.0, 4.0\> N is a vector.
- A unit every value shares is written once, after the bracket; values with different units keep their own: (1.41 m, 45.0°).
- A display unit (r:cm = …) applies to every value.
- A bracketed list, (1, 2), is an error that points to @tuple(1, 2): brackets only group, or call a function.
- For now, uncertainties don't carry into a tuple's values.

```
r = @tuple(1.00 m, 2.00 m, 3.00 m)
s = 2 * r
d = norm(r)
```

@tuple(a, b) = … unpacks a tuple: each value becomes a variable of its own. Each name can take sig figs and a unit, like b:cm or theta:3:deg.

- The right-hand side can be any tuple, a function's result too: @tuple(r, theta) = polar(x, y). It works in function bodies.
- Each name keeps its settings afterwards.

```
p = @tuple(1.414 m, 0.7854)
@tuple(r:3, theta:deg) = p
x = r * cos(theta)
```

## Constants

Built-in constants start with @ and default to 3 sig figs (list below).

- The rounded value counts as a measured value with that many sig figs, as when a problem says use g = 9.81 m/s².
- Constants carry units, so conversions work: @R gives litres with to L.
- A mistyped name suggests the nearest: @kb, Did you mean @k\_B?
- @e is the elementary charge and @g standard gravity: they don't clash with Euler's e, grams, or a g of your own.
- The values are CODATA 2018 (exact means exact by definition in the SI). The elements' molar masses are in @chem.

```
E = @h * @c / 532 nm to eV
```

@name:n uses n sig figs here; @name:exact uses full precision.

```
F = @G:5 * 5.972e24 kg * 70.0 kg / (6.371e6 m)^2
```

A line with only @name:n sets that constant’s precision for the whole sheet.

- It applies to the whole sheet, lines above it and constants defined from it too, and its line shows the value it sets. A use with its own :n still wins; a second declaration is ignored, with a warning. It can go in an @constants \{ \} block.

```
@c:4
t = 1.000 m / @c
```

Add to unit to show the constant in that unit everywhere.

```
@a_0:3 to angstrom
r = 2 * @a_0
```

Define your own constants, usable anywhere in the sheet as @name.

- They're usable anywhere as @name, above the block too.
- They default to the precision they're written with; :n and :exact work as for built-ins.
- They can use units, other constants and pm uncertainties, but not the sheet's variables: they're worked out first.
- One with a built-in's name takes its place.

```
@constants {
    rho_w = 998 kg/m^3   // water at 20 °C
}
P = @rho_w * @g * 0.250 m to kPa
```

## Chemistry

A formula goes in single braces, anywhere text is: prose, headings, block titles, display names. On a line of its own it's a reaction, drawn but not worked out.

- Inside the braces: counts as digits, a charge after ^ (Ca^2+, OH^-; Na+ works too), a state in brackets, a coefficient before, arrows (-\>, \<=\>), a hydrate's dot as \*.
- \{\{…\}\} is still a value. Formulas are drawn with mhchem, which the LaTeX export loads when the sheet has one.

```
> The {Na^+} concentration.
{OH^-(aq) + H3O^+(aq) -> 2 H2O(l)}
```

M is mol/L, with mM and µM; a worked-out concentration is shown in M. MPa is still megapascals, and M is still free as a name.

```
c = 0.100 M
V = 25.0 mL
n = c * V
```

@chem.substance is a substance: its molar mass (.M), and an amount of it (.n, 1 mol until set) and its mass (.m); each element’s amount, mass, molar mass and mass fraction in it (.H.n, .H.m, .H.M, .H.w). A member on its own line shows how it’s worked out.

- A substance's molar mass comes from its formula (brackets and a hydrate's \* work); set any amount or mass and the rest follow.
- Its members: X.M its molar mass, X.n its amount (1 mol until set), X.m its mass, and each element's X.E.n, X.E.m, X.E.M and X.E.w (its mass fraction).
- A member on a line of its own shows how it's worked out, back to what was set; in a calculation it's a value like any other.
- Atomic weights are IUPAC's abridged standard atomic weights (2021), their digits as sig figs; an element with no stable isotope has its longest-lived isotope's mass number.
- Groups in brackets work (Ca(OH)2, K4\[Fe(CN)6\]). A charge or state doesn't change the molar mass, but is part of the species. Symbols are case-sensitive: \{Co\} is cobalt, \{CO\} carbon monoxide.
- In a formula of parts joined by \*, a number against a part is how many of it: \{7Ca(IO3)2\*8CaCrO4\} is 7 Ca(IO3)2 and 8 CaCrO4.
- A substance is one formula, with no count in front: for 2 mol of water, set H2O.n = 2. A mass worked out from grams stays in grams.
- In text, \{\{X\}\} is its formula.
- A member can be read straight off the call, without naming the substance: @chem.substance(\{H2O\}).M, shown as M with H₂O below; @chem.reaction(\{2 H2 + O2 -\> 2 H2O\}).H2O is a coefficient, shown as ν with H₂O below.

```
H2SO4 = @chem.substance({H2SO4})
H2SO4.n = 2.00 mol
H2SO4.m
H2SO4.H.m
H2SO4.H.w
```

Set any amount or mass, the substance’s or an element’s, and the rest follow from it, from that line on. A formula can have groups in brackets and a hydrate’s water after \*; a charge or state is left out of the molar mass.

- A value with no unit is read as mol or g; one already of a species (from a mole ratio) is used as it is. Molar masses and mass fractions follow from the formula, so they can't be set.

```
CuSO4 = @chem.substance({CuSO4*5H2O})
CuSO4.m = 5.00 g
CuSO4.n
CuSO4.O.m
```

\{formula\} after a value is its species: on g a mass of it, on mol an amount, on g/mol a molar mass. Once there are species, every mass, amount and molar mass has one: a value left plain takes the one its line needs, shown in the working.

- A formula goes in single braces: \{Na^+\}, \{Ca^2+\}, \{H3O^+(aq)\}, \{2 H2O(l)\} (counts as digits, a charge after ^, a state in brackets).
- Species are strict: once a calculation has species, every mass, amount and molar mass in it has its species. Go from one species to another only with a mole ratio, (1 mol \{X\}) / (1 mol \{EDTA\}).
- A value left plain takes its species from the line: added to, or over, a value of one species, of the same kind, it’s of that one (c + 0.050 M; c / 1.000 M is a plain number, so -log(c / 1.000 M) is a pH); otherwise, the species that makes the line work out (n\_b \* rx.HCl / rx.NaOH: n\_b is NaOH). The working shows the species it took. If two would do, say which: n\_b \{NaOH\}.
- A value given its species keeps it: two that don’t match are an error, whatever else is plain.
- M is molarity (mol/L). A whole number of a species (1 mol \{X\}) is exact.
- What \{H2O\} makes a value follows from its unit: a mass, an amount (mol, M), a mass concentration (g/L), a molar mass (g/mol); with no mass or amount, it's an error.
- It can follow a unit, a bracket or a name (n\_1 \{H2O\}). A value of one species can't be given another.
- Species cancel as units do, and to keeps the species: n to mmol is in mmol NaOH. 1 mol on its own, as in a molar mass (18.02 g / 1 mol), is exact too.

```
NaOH = @chem.substance({NaOH})
m = 5.00 g {NaOH}
n = m / NaOH.M
n_2 = 2.50 g / NaOH.M
c = 0.100 M {HCl}
pH = -log(c / 1.000 M)
```

@chem.species names a species: \{dietzeite\} is its formula wherever braces take one, shown by its name (declare it :formula, or put :formula on a line, to show the formula).

- Names apply to the whole sheet, above the block too; a block names several: @chem.species \{ … \}.
- A name can't be something braces already read: a formula (CO), an electron (e) or a state (aq, s, l, g). What it names needn't be a formula: \{EDTA\} is a species too.
- In a reaction it's drawn by its formula, and its member is the name: r.dietzeite.

```
@chem.species dietzeite = {7Ca(IO3)2*8CaCrO4}
D = @chem.substance({dietzeite})
m = 5.00 g {dietzeite}
n = m / D.M
```

```
@chem.species dietzeite = {7Ca(IO3)2*8CaCrO4}
m:formula = 5.00 g {dietzeite}
n:name = 0.0100 mol {dietzeite}
```

@chem.reaction checks a reaction balances; each coefficient is a member, an exact amount, so r.H2O / r.H2 is a mole ratio.

- It's checked atom by atom and by charge: \{H2 + O2 -\> H2O\} says O has 2 on the left and 1 on the right. Electrons are e^-; the arrow can be -\>, \<=\>, \<-\> or =.
- A species whose formula isn't a name is a member by its letters and digits: Ca(OH)2 is r.CaOH2, Na^+ is r.Na.
- A number in front of a species is its coefficient, with a space or without: 2KAl(SO4)2\*12H2O is 2 of alum. A named species keeps its own counts: dietzeite is still 7Ca(IO3)2\*8CaCrO4.
- Each species has a substance's members too, from its coefficient: r.H2O.M is its molar mass, r.H2O.m the mass of its coefficient's amount, r.H2O.n the coefficient again, and each element's (r.H2O.H.n). Read straight off the call too: @chem.reaction(\{2 H2 + O2 -\> 2 H2O\}).H2O.M.
- Without a name, @chem.reaction(\{OH^- + H3O^+ -\> 2 H2O\}) on a line of its own is shown, checked to balance, with no members.
- In text, \{\{r\}\} is its equation.
- A name's subscript that's a formula (n\_H2O, c\_NaCl) is drawn as chemistry; a single letter, or labels that aren't elements (v\_AB), stay as they are.

```
r = @chem.reaction({2 H2 + O2 -> 2 H2O})
H2 = @chem.substance({H2})
H2O = @chem.substance({H2O})
H2.m = 4.00 g
H2O.n = H2.n * r.H2O / r.H2
H2O.m
```

```
@chem.reaction({OH^- + H3O^+ -> 2 H2O})
```

```
r = @chem.reaction({2 H2O -> H3O^+ + OH^-})
r.H2O.M
r.H2O.m
```

A named reaction's species' amounts can be set, r.OH.m = 1.0 g, and the rest follow: what reacts, what's made, the limiting reactant, what's left over (.excess) and each product's percent yield (.py).

- A species' amount or mass (.n, .m) and a product's yield (.py) can be set, each once: set again, it's an error.
- Reactants set: the one that makes the least is limiting. Each species' .n and .m are then what reacts or is made, and a reactant's .excess is the mass of it left over (0 g for one not set).
- Products set, and no reactant: the reactants are what they need, at their yields.
- A product's .py is what's made over what could be: 100 % until set. Set its yield and its amount follows, or its amount and its yield does. On a line of its own, r.H2O.py is shown as a percentage.
- What can't be is an error: a product more than the reactants set can make (beyond its last figure), a yield over 100 %, or a product's amount and yield that disagree.

```
r = @chem.reaction({OH^- + H3O^+ -> 2 H2O})
r.OH.m = 1.0 g
r.H3O.m = 2.0 g
r.H3O.excess
r.H2O.m = 1.5 g
r.H2O.py
```

```
r = @chem.reaction({CaCO3 -> CaO + CO2})
r.CaO.m = 5.00 g
r.CaO.py = 85 %
r.CaCO3.m
```

@chem.reaction of reactions adds them up, as in Hess's law: what's on both sides cancels, and what's left is the overall reaction, with its coefficients as members.

- A number in front takes a reaction more than once (2 r1, 1/2 r1); a minus takes it backwards (- r2).
- Electrons cancel too, so two half-reactions add up to the cell's.

```
r1 = @chem.reaction({C + O2 -> CO2})
r2 = @chem.reaction({2 H2 + O2 -> 2 H2O})
r3 = @chem.reaction({CH4 + 2 O2 -> CO2 + 2 H2O})
overall = @chem.reaction(r1 + r2 - r3)
```

@inv(x) is 1/x, written turned over: a molar mass as 1 mol over its grams, a conversion factor flipped. @inv(m / V) is V/m.

```
H2O = @chem.substance({H2O})
n = 36.0 g {H2O} * @inv(H2O.M)
```

Amounts of different species can’t be added with +; @chem.total adds them as plain amounts.

```
n_Na = 0.100 mol {Na^+}
n_Cl = 0.200 mol {Cl^-}
n = @chem.total(n_Na, n_Cl)
```

A display-name template: words in quotes with \{\{x\}\} where each argument goes, used as a setting on a name. A subscript starting with a capital is drawn as a formula.

- A display name goes on the name being assigned: n\_Na:"Moles of \{Na^+\}" = …; it can hold values: "Moles in \{\{V\}\}".
- Arguments are text, as written, separated by commas. A \{\{name\}\} that isn't a parameter is a value.
- Braces around a parameter make it a formula: conc(ion) = "\[\{\{\{ion\}\}\}\]".

```
massName(x) = "m_{{x}}"
m_w:massName(H2O) = 18.02 g
m_s:massName(NaCl) = 5.85 g
```

## How lines are shown

A line's working is made of steps: its name, the expression in names (sym), the values put in (sub), the working in between (sim), the value before rounding (raw) and the result (val), each value with its uncertainty (unc). A @show block chooses which the lines up to its \} show: step words add steps, and those after .not leave them out.

- Without a @show block around them, lines show the sheet's steps, chosen under Steps shown in the Output options: at first, every one but raw.
- Without unc, a value is shown as its uncertainty rounds it, without its ±: 9.0 J, not (9.0 ± 0.3) J. A delta F line ignores it, since its value is the uncertainty.
- A chain starts from the steps of the block it's in, or from where its first word says: .full, every step (@show.full.not.sub); .only, none but those after it (@show.only.name.val); .sheet, the sheet's (@show.sheet.raw).
- Blocks inside each other build from the outside in: the nearest .full, .only or .sheet sets the steps, and the chains inside it change them.
- Steps appear in their order, whatever order they're written in. A line with an error shows every step.
- On a line that's just a name, sym is how it's worked out: a variable's definition (T = x + y), delta F's formula (δF = √(…)), t.avg's (t̄ = (1/n)Σ tᵢ); and sub, its values put in, if they're still the ones it was worked out from (not after x = 5, a value it used, changed).
- Every line has them, whatever it makes: a value typed as it is (m = 2.0 kg) is its val, so @show.only.name shows m; a series' values and their count are its val, and its rule (v\_i = 2 t\_i) or the series it's a slice of its sym; @tuple(x, y) = @solve(…) shows its equations as its sym.
- A one-line function's body can be in a @show block of its own, f(x) = @show.only.name.val \{ 2 \* x \}: its working shows those steps whatever a call's block says. Otherwise a function's working shows the steps of the @show blocks around where it's written, then around the call, then any in its body.
- A layout's chain takes the same words after its own: @align.only.name.val \{ \} lines the equations up and shows those steps, as a @show block inside an @align block would.
- Which steps show is only ever set by a @show block or a layout's chain: a single line takes its own by sitting in one.
- An error, each explained: .not twice; .not or .only with nothing after it; a step both shown and left out; .not after .only; more than one of .full, .only and .sheet, or one not first; a word that isn't a step; every step left out (for that, @hidden).

```
m = 2.00 kg
@show.not.sub {
    F = m * 9.81 m/s^2
}
@show.only.name.val {
    p = m * 3.00 m/s
}
```

```
v = 3.00 m/s pm 0.05 m/s
@show.full.not.sim {
    p = 2.00 kg * v
    @show.sheet.not.unc {
        E = 1/2 * 2.00 kg * v^2
    }
}
@show.only.name.raw.val {
    r = 1/3 * v
}
```

A variable defined in a @show block that doesn't show its value stays a symbol in later lines' substitution steps (F = k·x = k · 0.150 m), though its value is used in every calculation; in a function's working too.

- Defining it again where its value shows brings its value back into substitutions.

```
@show.not.val {
    k = 4.0 N/m * 2
}
x = 0.150 m
F = k * x
```

@sci shows results in scientific notation, @dec in plain digits: for lines with no name to put :sci on.

- They only change how the lines are shown: a variable doesn't keep the notation (write x:sci = … for that).
- A name's own :sci or :dec beats a variable's own notation, which beats the block's.

```
p = 0.0707
@sci {
    p^2
}
```

@hidden works out the lines inside without showing them; what they define is usable after it.

- Hidden lines and blocks are left out of the exports too. A hidden line with an error is shown anyway.

```
@hidden {
    m = 2.00 kg
    g_0 = 9.81 m/s^2
}
F = m * g_0
```

@multiline puts each = of every line inside on its own row, each line's rows lined up at their =.

- Each line is lined up on its own, not with the lines around it: to line them all up, use @align.multiline.
- A line with only one = left to show stays on one line.
- A function (f(x) = …) defined inside is shown multiline on every line that calls it, wherever that is.

```
m = 2.00 kg
@multiline {
    F = m * 9.81 m/s^2
    area(r) = pi * r^2
}
r_1 = 2.0 cm
A = area(r_1)
```

Settings apply to the blocks inside too, and a @show block inside another builds on it. A layout's words combine (@sci.multiline), with a layout (@list(1).multiline), and with step words (@align.only.name.val).

- Some words can't both apply, and are warned of: of two layouts the first is used; of sci and dec the last; on prose only hidden does anything.
- A layout or @show block doesn't scope its variables: for that, put a @scope block inside it, which takes its settings.

```
@multiline.only.name.val {
    F = 2.00 kg * 9.81 m/s^2
    @show.sym {
        p = 2.00 kg * 3.00 m/s
    }
}
```

```
@show.only.name.val {
    @scope(Energy) {
        E = 1/2 * 2.00 kg * (3.00 m/s)^2
    }
}
```

## Layout

@list makes the lines up to its \} bullets; indent further for a sub-list.

- Indent further for a sub-list; anywhere else, indenting the lines inside is for reading only.
- A layout block only arranges lines: what's assigned inside stays available after it (a @scope block scopes it).
- A layout block has no title: to title one, put it in a @scope(Title) \{ \} block (or, for prose, a @text(Title) \{ \} one).
- In the LaTeX export, lists are itemize and enumerate (each calculation inline beside its marker), and centred blocks center.

```
@list {
    > The box is one-dimensional
    > The walls are infinitely high
        > so ψ = 0 at the walls
}
```

```
@scope(Assumptions) {
    @list {
        > The track is level
        > Air resistance is negligible
    }
}
```

@list(1) numbers the list instead: its brackets hold how the first item is marked. (1) numbers it 1, 2, 3; (a) and (A) letter it a, b, c or A, B, C; (i) and (I) use roman numerals.

- A numbered list's sub-lists are numbered too: under 1 they're a; under a or A, i; under i or I, 1.
- Without brackets the list is bulleted, and so are its sub-lists.
- Variables assigned inside stay available afterwards (unlike a @scope block's).

```
@list(1) {
    m = 2.00 kg
    F = m * 9.81 m/s^2
        > the weight, pulling down
}
```

```
@list(a) {
    > Find the mass
    > Find the weight
}
```

@center centers the lines.

```
@center {
    E = 2.00 kg * (3.00e8 m/s)^2
}
```

@align lines up the equations inside at their first =, one under another, as a derivation is written. As @align.multiline, each = of every line is on its own row, all of them lined up.

- Anything else between the equations (text, a line with working inside a function, an error) is shown as it is, and the equations after it line up again among themselves.

```
m = 2.00 kg
@align {
    F_net = m * 9.81 m/s^2
    a = F_net / m
    v = a * 3.0 s
}
```

```
m = 2.00 kg
@align.multiline {
    F = m * 9.81 m/s^2
    W = F * 1.50 m
}
```

@titlepage makes a title page of prose: the first line is the title, bold and larger; each line after it is centered on its own. The exports start a new page after it.

- Its lines are prose (no \>, nothing worked out; \{\{values\}\} and \$…\$ work), each a line of its own; a blank line leaves a gap.
- In the exports it's a page of its own; in the Rendered tab a dashed line marks where the page ends.

```
@titlepage {
    Lab 3: Motion on a ramp
    Emily Waters
    PHYS 101, Section B
}
```

Besides its layout, a layout block can set how every line inside is shown: @multiline, @sci, @dec and @hidden (see How lines are shown), and which steps they show, by @show's words after its own: @align.sym.val.

- A layout of a single line can be written on one line: @center \{ E = m \* c^2 \}.

```
m = 2.00 kg
@multiline {
    F = m * 9.81 m/s^2
}
@sci {
    N = 6.02e23 * 2.00
}
@dec {
    lambda = 5.32e-7 m
}
```

@text(Title) \{ … \} makes a block of prose, written as Markdown: lines join into paragraphs (a blank line starts a new one), \$…\$ is maths, \{\{name\}\} a value, and nothing is calculated.

- Nothing in it is worked out: a line that looks like a calculation is just text.
- Its title is as a @scope block's: optional, a heading at its level with \#s (@text(\#\# Discussion) \{), a plain bold title without.
- Its variables aren't its own, as it has none. To hide it or set it in columns, put it in @hidden \{ \} or @columns \{ \}.
- \# Heading, \#\# and \#\#\# are headings of the block's own: not numbered, and smaller than a \# line outside one.
- - item is a bulleted list and 1. item a numbered one (from the first item's number); indent an item further to make a list inside the one above it.
- \> starts a quote, --- on a line of its own is a rule across the page, and \$\$…\$\$ (on one line or several, on lines of their own) is maths displayed on its own line.
- @center \{ \} inside it centers the lines up to its \}, Markdown too, between the paragraphs around it.

```
@text(Discussion) {
    The measured acceleration is lower than g sin θ, because
    the ramp isn’t frictionless: $\mu_k \approx 0.05$ would explain it.

    A blank line starts a new paragraph.
}
```

```
k = 24.5 N/m
@text {
    # Method
    1. Hang each mass and measure the extension.
    2. Fit a line to *force against extension*:
        - its slope is the spring constant, {{k}}

    $$F = k x$$

    > Hooke's law holds while the spring isn't stretched too far.

    ---
    Data from [the lab manual](https://example.com/lab3).
}
```

```
@text {
    The sample was

    @center {
        **potassium alum**
    }

    recrystallised from water.
}
```

@columns sets the lines inside side by side in columns: a blank line starts the next column, and each block inside is a column of its own. A row has up to 4; @columns(n) sets n a row (2 to 4). With no breaks, the lines are shared out evenly. It combines with a layout, which then applies within each column: @columns(3).list(1).

- Each block inside (a @scope block, another layout block, @constants) is a column of its own, whatever blank lines are in it.
- A numbered list's count carries on from column to column. In a @text block inside it, where a blank line starts a paragraph, two start a column.
- In the exports each column is a minipage (LaTeX) or a borderless table's cell (Word), and a long equation goes one = per row sooner.

```
@columns {
    m = 2.00 kg
    g_0 = 9.81 m/s^2

    theta = 30.0 deg
    d = 3.50 m
}
```

```
m = 2.00 kg
g_0 = 9.81 m/s^2
theta = 30.0 deg
@columns {
    @scope(Forces) {
        F_g = m * g_0
    }
    @scope(Motion) {
        a = g_0 * sin(theta)
    }
}
```

```
@columns {
    @text(Method) {
        Release the cart from rest at the top of the ramp.


        Time it over the last metre with the light gate.
    }
}
```

## References

@references \{ … \} is the sheet's list of references, a reference a line; @cite\[1\] in text cites the first, as the list's style does: (Smith and Doe, 2020) in Harvard's, (Smith and Doe) in MLA's.

- The list goes on a page of its own at the end of the document, wherever it's written; a citation works above it too.
- A sheet has one @references block.
- A citation works wherever text does: in prose, a heading, a title, a note, a display name or a text value (not inside \$…\$ maths).
- @cite\[n\] cites the nth reference as written in the block (the list itself is in the style's order, by author); @cite\[1, 3\] cites two at once.
- A page or pages cited go after p: @cite\[1 p 23\], @cite\[1 p 23-25\], @cite\[1 p 23, 2\]. Harvard writes (Smith, 2020, p. 23), MLA (Smith 23).
- Two works whose citations would read alike are told apart: Harvard puts a letter after the year, (Smith, 2020a) and (Smith, 2020b), in title order, in the list too; MLA adds the title, (Smith, \*Physics\*).
- Each reference says what's known of it, separated by commas: an author "Family, Given" for each, in order, year, title, and what its type needs. The same line suits either style.
- Its ⚙ in the editor opens a panel to choose the style and fill in each reference.
- A citation goes in text: a paragraph, a heading, a typed table's cell.

```
> Hooke's law holds for small extensions @cite[1], as later measured @cite[2 p 50-52].
@references {
    author "Smith, John", author "Doe, Jane", year 2020, title "Fundamentals of Physics", publisher "Wiley", place "London", edition 2
    type article, author "Lee, Ann", year 2019, title "On springs", publication "Journal of Physics", volume 12, issue 3, pages 45-67
}
```

`@references(style mla) {`: How references are cited and listed: Harvard (unless it says) or MLA. harvard: author and year, (Smith, 2020); a list of References; mla: the author alone, (Smith); a list of Works Cited.

```
> As shown @cite[1].
@references(style mla) {
    author "Smith, John", year 2020, title "Physics"
}
```

## Solving

@solve(equation, unknown) rearranges for the unknown and evaluates it.

- The line shows the equation, then what follows from it: F = m a ⇒ a = F/m = … (the equation goes with the name, so @show.not.name leaves both out).
- Give a guess for a hard one: @solve(x = cos(x), x, 0.5).
- The result is an ordinary formula: units, sig figs, uncertainty, @show.only.name.sym and @show.only.name.val work.
- @solve(…) is the whole right-hand side, with to after it if wanted: theta = @solve(…, theta) to deg. On a line of its own, without =, it shows the answer without keeping it.
- The unknown is solved for even if it has a value; assigning the result replaces it.
- It rearranges when the unknown appears once, collects terms when it's linear, uses the quadratic formula when quadratic, and otherwise works numerically from a guess (which sets the units too: @solve(…, T, 300 K)).
- With more than one solution (x², √, sin, cos, \|x\|, a quadratic), the principal or positive one is used and the others are noted; a guess chooses the one nearest it.
- to percent isn't supported on a solve line yet.
- A function can be an equation solved: f(F, m):"\$a\$" = @solve(F = m a, a) is rearranged once, as it's defined, and shown as F = m a ⇒ a = F/m; each call works out F/m. It has to rearrange (no guess), and of two solutions the first is used.

```
v = 5.00 m/s
a = 2.00 m/s^2
d = @solve(v^2 = 2*a*d, d)
```

Several unknowns: name them in @tuple(…) on the left, and give as many equations. They are solved by substitution, and the working shows each unknown in turn.

- Give as many equations as unknowns: linear ones, or ones easily rearranged.
- They're solved by substitution, as by hand; the working shows each unknown's formula, values and result.
- Each unknown is an ordinary variable afterwards; settings go on the names: @tuple(T:3, a:2) = ….
- Each step must be one a single equation's solve can do; of a quadratic's two solutions the first is used. Equations that contradict or repeat each other give an error.

```
m_1 = 3.00 kg
m_2 = 5.00 kg
@tuple(T, a) = @solve(T - m_1 * @g = m_1 * a, m_2 * @g - T = m_2 * a)
```

## What a reference says

`type article`: What's cited: a book (unless it says), a journal article or a web page. book: a book: its publisher, and where it was published; article: an article in a journal: its volume, issue and pages; website: a page on the web: its address, and when it was looked at.

```
> As shown @cite[1].
@references {
    type article
}
```

`author "Smith, John"`: An author, family name first: one for each, in the order they're credited; or an organisation.

```
> As shown @cite[1].
@references {
    author "Smith, John"
}
```

`year 2020`: The year it was published.

```
> As shown @cite[1].
@references {
    year 2020
}
```

`title "Fundamentals of Physics"`: Its title.

```
> As shown @cite[1].
@references {
    title "Fundamentals of Physics"
}
```

`publication "Journal of Physics"`: The journal an article is in, or the website a page is on.

```
> As shown @cite[1].
@references {
    publication "Journal of Physics"
}
```

`publisher "Wiley"`: Who published it.

```
> As shown @cite[1].
@references {
    publisher "Wiley"
}
```

`place "London"`: Where a book was published.

```
> As shown @cite[1].
@references {
    place "London"
}
```

`edition 2`: A book's edition, after the first: 2.

```
> As shown @cite[1].
@references {
    edition 2
}
```

`volume 12`: A journal's volume.

```
> As shown @cite[1].
@references {
    volume 12
}
```

`issue 3`: A journal's issue.

```
> As shown @cite[1].
@references {
    issue 3
}
```

`pages 45-67`: The pages an article is on: 45-67.

```
> As shown @cite[1].
@references {
    pages 45-67
}
```

`doi 10.1000/xyz123`: An article's DOI, without https://doi.org/.

```
> As shown @cite[1].
@references {
    doi 10.1000/xyz123
}
```

`url "https://example.com/page"`: Where it is on the web.

```
> As shown @cite[1].
@references {
    url "https://example.com/page"
}
```

`accessed "4 March 2026"`: When a page on the web was looked at.

```
> As shown @cite[1].
@references {
    accessed "4 March 2026"
}
```

## Built-in constants

Write `@name` (3 sig figs), `@name:n`, or `@name:exact`.

| Constant | What it is |
| --- | --- |
| `@c` | speed of light in vacuum (exact) |
| `@h` | Planck constant (exact) |
| `@hbar` | reduced Planck constant |
| `@e` | elementary charge (exact) |
| `@k_B` | Boltzmann constant (exact) |
| `@N_A` | Avogadro constant (exact) |
| `@R` | molar gas constant |
| `@F` | Faraday constant |
| `@G` | gravitational constant |
| `@g` | standard gravity (exact) |
| `@k_e` | Coulomb constant |
| `@epsilon_0` | vacuum permittivity |
| `@mu_0` | vacuum permeability |
| `@m_e` | electron mass |
| `@m_p` | proton mass |
| `@m_n` | neutron mass |
| `@u` | atomic mass unit |
| `@a_0` | Bohr radius |
| `@sigma` | Stefan–Boltzmann constant |
| `@atm` | standard atmosphere (exact) |
| `@V_m` | molar volume of an ideal gas at 0 °C, 1 atm |
