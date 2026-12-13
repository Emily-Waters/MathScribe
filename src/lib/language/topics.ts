/**
 * The core's topics of the language tree (tree.ts): each feature, what's said
 * about it, the rules for writing it, and whole sheets showing it, which the
 * Reference tab shows live and the tests check. A module's topics are its own
 * (Topic parts), placed among these.
 */
import {
  EXACT_SETTING, KEYWORD, NOTATION, PERCENT, UNCERTAINTY_WORDS,
} from '../syntax.ts'
import { TERM_KIND, type LanguageTopic } from './tree.ts'

/** The core's topics, in order. */
export const CORE_TOPICS: readonly LanguageTopic[] = [
  {
    id: 'basics',
    title: 'Basics',
    entries: [
      {
        explain: 'Assign a value. Text after // on a calculation is a note, shown beside the result.',
        rules: [
          'A note goes after what the line says, on a calculation or a block\'s opener: m = 2.00 kg   // mass.',
        ],
        examples: [{ source: 'm = 2.00 kg   // mass of the block' }],
      },
      {
        explain: 'A line starting with // is a comment, never shown. A blank line is spacing; two leave a gap in the '
          + 'output.',
        rules: [
          'Don\'t use # for a comment: a line starting with # is a heading, and # anywhere else isn\'t read.',
          'A // line is never shown or worked out, wherever it is: in a block, a function, or a @text '
            + 'block (where it doesn\'t split a paragraph).',
        ],
        examples: [{
          source: [
            '// the block\'s mass',
            'm = 2.00 kg',
          ].join('\n'),
        }],
      },
      {
        explain: 'Use earlier variables; the working is shown with values substituted.',
        rules: [
          'Always write * for multiplication: 1/2 * m * v^2, 2 * pi * r. Never 2m or 1/2 m v^2.',
          'Don\'t write LaTeX in calculation lines (\\frac, \\cdot): write plain maths.',
          'A variable can be redefined; later lines use the newest value.',
        ],
        examples: [{
          source: [
            'm = 2.00 kg',
            'F = m * 9.81 m/s^2',
          ].join('\n'),
        }],
      },
      {
        explain: 'Names are letters, digits and underscores, and _ makes a subscript: v_0 is v₀, v_1x (or v1x) is '
          + 'v₁ₓ, F_net_x is F_net,x; a subscript that\'s a word (net, max) is upright. Greek letters by name '
          + '(theta, mu_k, Delta) or as characters (ΔE, ω).',
        rules: [
          'Name things as the question writes them.',
          'Write Δt, not dt. No dots in names.',
          'Don\'t use phi, tau, e or pi as names of your own.',
          'A Greek letter typed into a name stays part of it: ΔE is a variable of its own, while Delta E (with '
            + 'a space) is E\'s uncertainty; both show ΔE.',
          'Type one as \\ and its name, then Tab or a space: \\Delta gives Δ, and the space ends the name, as in '
            + 'LaTeX (\\Delta E types ΔE). Not in headings, prose, @latex, notes or $…$, where \\Delta is LaTeX.',
        ],
        examples: [{
          source: [
            'v_0 = 2.0 m/s',
            'Δt = 1.5 s',
            'mu_k = 0.150',
            'a = v_0 / Δt',
          ].join('\n'),
        }],
      },
      {
        explain: 'Powers are ^. The functions of maths: sqrt, sin, cos, tan, asin, acos, atan, atan2, exp, ln '
          + '(natural), log (base 10, or log(x, b) for base b), abs, min, max, round; and pi and e.',
        terms: [
          { kind: TERM_KIND.function, name: 'sqrt', summary: 'Square root', signature: 'sqrt(x)' },
          { kind: TERM_KIND.function, name: 'cbrt', summary: 'Cube root', signature: 'cbrt(x)' },
          { kind: TERM_KIND.function, name: 'nthRoot', summary: 'The nth root', signature: 'nthRoot(x, n)' },
          { kind: TERM_KIND.function, name: 'abs', summary: 'Absolute value', signature: 'abs(x)' },
          { kind: TERM_KIND.function, name: 'exp', summary: 'e to the power x', signature: 'exp(x)' },
          { kind: TERM_KIND.function, name: 'ln', summary: 'Natural logarithm', signature: 'ln(x)' },
          { kind: TERM_KIND.function, name: 'log', summary: 'Base-10 logarithm, or base b with log(x, b)', signature: 'log(x, b?)' },
          { kind: TERM_KIND.function, name: 'sin', summary: 'Sine; angles in rad, or with deg', signature: 'sin(θ)' },
          { kind: TERM_KIND.function, name: 'cos', summary: 'Cosine; angles in rad, or with deg', signature: 'cos(θ)' },
          { kind: TERM_KIND.function, name: 'tan', summary: 'Tangent; angles in rad, or with deg', signature: 'tan(θ)' },
          { kind: TERM_KIND.function, name: 'asin', summary: 'Inverse sine, in rad (add to deg)', signature: 'asin(x)' },
          { kind: TERM_KIND.function, name: 'acos', summary: 'Inverse cosine, in rad (add to deg)', signature: 'acos(x)' },
          { kind: TERM_KIND.function, name: 'atan', summary: 'Inverse tangent, in rad (add to deg)', signature: 'atan(x)' },
          { kind: TERM_KIND.function, name: 'atan2', summary: 'Angle of the point (x, y), in rad', signature: 'atan2(y, x)' },
          { kind: TERM_KIND.function, name: 'sinh', summary: 'Hyperbolic sine', signature: 'sinh(x)' },
          { kind: TERM_KIND.function, name: 'cosh', summary: 'Hyperbolic cosine', signature: 'cosh(x)' },
          { kind: TERM_KIND.function, name: 'tanh', summary: 'Hyperbolic tangent', signature: 'tanh(x)' },
          { kind: TERM_KIND.function, name: 'round', summary: 'Round to n decimal places', signature: 'round(x, n)' },
          { kind: TERM_KIND.function, name: 'floor', summary: 'Round down', signature: 'floor(x)' },
          { kind: TERM_KIND.function, name: 'ceil', summary: 'Round up', signature: 'ceil(x)' },
          { kind: TERM_KIND.function, name: 'min', summary: 'Smallest value', signature: 'min(a, b, …)' },
          { kind: TERM_KIND.function, name: 'max', summary: 'Largest value', signature: 'max(a, b, …)' },
          { kind: TERM_KIND.function, name: 'factorial', summary: 'n!', signature: 'factorial(n)' },
          { kind: TERM_KIND.function, name: 'norm', summary: 'Length of a vector or tuple: norm(<3, 4>) = 5', signature: 'norm(r)' },
          { kind: TERM_KIND.function, name: 'dot', summary: 'Dot product of two vectors', signature: 'dot(a, b)' },
          { kind: TERM_KIND.function, name: 'cross', summary: 'Cross product of two 3D vectors', signature: 'cross(a, b)' },
          { kind: TERM_KIND.constant, name: 'pi', summary: 'π ≈ 3.14159' },
          { kind: TERM_KIND.constant, name: 'e', summary: 'Euler’s number ≈ 2.71828' },
          { kind: TERM_KIND.constant, name: 'tau', summary: 'τ = 2π' },
          { kind: TERM_KIND.constant, name: 'phi', summary: 'The golden ratio ≈ 1.61803' },
        ],
        rules: [
          'Everything mathjs has works, except matrices: square brackets make a series, [1.0 s, 2.0 s].',
          'pi, e and the like stay symbols in substitution steps, and so does a variable made only of numbers '
            + 'and them: after theta = pi/4, sin(theta) shows sin(π/4).',
          'sin, cos and tan of exact angles are exact: sin(pi) is 0, sin(30 deg) is 0.5.',
          'A value is real and finite: sqrt(-4), ln(-1) and 1/0 are errors, not 2i or ∞.',
          'A plain number is radians: sin(30) is 30 rad, and gets a warning (more than a whole turn is likely '
            + 'degrees). Write degrees with deg: sin(30.0 deg).',
          'A name of your own with a number or subscript is a name of its own: with e1 and e_1 defined, e is '
            + 'still Euler\'s number.',
          'phi and tau are built in too (the golden ratio, 2π): define them before using them as names of your '
            + 'own.',
          'atan2(y, x) takes coordinates with units, as long as they match: atan2(1.0 m, 2.0 m).',
        ],
        examples: [{
          source: [
            'r = 2.00 m',
            'A = pi * r^2',
            'h = sqrt(2 * 9.81 m/s^2 * 1.20 m)',
          ].join('\n'),
        }],
      },
      {
        explain: '@ starts everything built in rather than written in the sheet: constants (@c), blocks '
          + '(@constants { }, @center { }), MathScribe\'s own functions (@tuple, @table, @plot, @solve, …) and '
          + 'namespaces, whose members are written with a dot (@chem.substance). mathjs\'s maths isn\'t (sin, '
          + 'sqrt, norm).',
        rules: [
          'The names of MathScribe\'s functions are free for your own: tuple(a, b) = … defines a function of '
            + 'yours.',
          'Your own constants are @name too, so they can\'t take a builtin\'s name: chem, constants, a '
            + 'layout\'s word (center, sci, …), or one of MathScribe\'s functions.',
        ],
        examples: [{ source: 'E = @h * @c / 532 nm to eV' }],
      },
      {
        explain: 'What a call makes that has members, as a name given it does (p = @plot(…), then p.slope), can '
          + 'have them read straight off the call, anywhere in a formula: @plot(t, x; fit linear).slope, '
          + '@chem.substance({H2O}).M. The working shows the member as a named one\'s would be.',
        rules: [
          'It\'s made as a line of its own would make it, but not shown: a plot read this way isn\'t drawn.',
          'A member it doesn\'t have is an error that lists the ones it has. After the call and its dot, the '
            + 'editor suggests them.',
        ],
        examples: [{
          source: [
            't = [0.10, 0.20, 0.30, 0.40] s',
            'x = [0.051, 0.098, 0.152, 0.199] m',
            'v = @plot(t, x; fit linear).slope',
            'M_water = @chem.substance({H2O}).M',
          ].join('\n'),
        }],
      },
      {
        explain: 'Products are written as in a textbook: 1/2 * m * v^2 shows ½mv², 2 * pi * r shows 2πr. Where a '
          + 'number comes next, or a unit ends a factor, a × keeps them apart (2.00 kg × 9.81 m/s²); brackets go '
          + 'only where they\'re needed: a value to a power, (2.0 s)², a negative after another factor, a sum, '
          + 'm(v + u). The Output options can show · in every product.',
        examples: [{
          source: [
            'm = 2.00 kg',
            'v = 3.0 m/s',
            'K = 1/2 * m * v^2',
          ].join('\n'),
        }],
      },
      {
        explain: 'Brackets with others inside them change, as in textbooks: ( ) innermost, then [ ], then ( ) again, '
          + 'so ((a + b) * c)^2 shows [(a + b)c]². A function\'s brackets stay round, and so do a tuple\'s. What '
          + 'you type stays as you wrote it.',
        examples: [{
          source: [
            'a = 1.0 m',
            'b = 2.0 m',
            'c = 3.0',
            'd = ((a + b) * c)^2',
          ].join('\n'),
        }],
      },
      {
        explain: 'Headings. # and ## are numbered, like LaTeX sections. In headings and block titles, a_b is a '
          + 'subscript (write \\_ for a plain underscore) and $…$ is maths.',
        rules: [
          'A line starting with # is always a heading: write // for a comment.',
          'x_{max} takes a subscript of more than one letter.',
        ],
        examples: [{
          source: [
            '# Section',
            '## The 2p_z orbital',
            '### Energy $E_n$',
          ].join('\n'),
        }],
      },
      {
        explain: 'A line starting with > is a paragraph of text.',
        rules: [
          'Don\'t start a line with $: $…$ is inline maths, for prose.',
          'Write \\$ for a dollar sign that\'s just a dollar sign, in any text: It costs \\$5.',
        ],
        examples: [{ source: '> Prose, with inline maths like $E = mc^2$.' }, { source: '> The kit costs \\$12, or \\$4 a part.' }],
      },
      {
        explain: '**…** makes text bold and *…* italic (***…*** both), and [text](https://…) is a link, in prose, '
          + '@text blocks, headings, block titles and notes.',
        rules: [
          'A * starts emphasis before a letter (not a space) and ends it after one, so 2 * 3 stays as typed. '
            + 'Write \\* for an asterisk that\'s just an asterisk.',
          'Emphasis can hold maths and values: **the speed was {{v}}** is bold, its value too.',
          'Underscores don\'t make emphasis: a_b is a subscript.',
          'A link goes to a web or mail address (https://…, mailto:…); anything else in [ ]( ) is left as typed.',
        ],
        examples: [{ source: '> The slope is **twice** the *expected* value, so friction matters.' }],
      },
      {
        explain: '{{name}} in prose or a heading puts in a variable\'s value as worked out above it, with its unit and '
          + 'sig figs. Settings and to work in it: {{V:3 to L}}.',
        rules: [
          'Don\'t type a worked-out number into prose: write {{name}}, so it stays right.',
          'Any expression works: {{2 * m}}, {{delta F}}, {{t[1]}}, {{t.avg}}; and settings ({{x:3}}, {{x:sci}}) and to.',
          'A value is worked out where the text is, so it must be defined above it: one that isn\'t is marked '
            + 'as an error, and left as typed.',
          'Inside $…$ it goes into the maths, as its LaTeX: $v_f = {{v}}$. In the exports, each value is inline maths.',
          'A builtin is written bare in text, as on a line of its own: @show.only.name.sym { v } works it out as a '
            + 'line of the sheet there would be, showing those steps (after the @show blocks around the text): v = d/t. '
            + 'Write \\@ for an @ that isn\'t a call.',
          '@name(v) is how a name is drawn, with its display name: v, T² for squared.T:"$T^2$", t̄ for t.avg, a '
            + 'function\'s head. Several, @name(L, t), are listed with commas; on a line of its own it shows them too. '
            + 'Each must be defined above it. As any expression, it can go in {{ }} too: {{@name(v)}} is the same.',
          'A constant alone, @g, stays a word; its value is {{@g}}, and @name(@g) its symbol.',
        ],
        examples: [{
          source: [
            'T = [1.21, 1.17] s',
            '> The mean period was {{T.avg}}.',
          ].join('\n'),
        }, {
          source: [
            'v = 2.0 m/s',
            '> So $v_f = {{v}}$, as expected.',
          ].join('\n'),
        }, {
          source: [
            'd = 2.00 m',
            't = 0.50 s',
            'v = d / t',
            '> The speed, @show.only.name.sym.val { v }, is steady.',
          ].join('\n'),
        }, {
          source: [
            'squared.T:"$T^2$" = [1.28, 1.46] s^2',
            'L = [30.8, 35.9] cm',
            '> @name(squared.T) is plotted against @name(L).',
          ].join('\n'),
        }],
      },
      {
        explain: '@latex { … } is raw LaTeX, displayed but not calculated: for what MathScribe can\'t write. A '
          + 'formula goes in @formula { … }.',
        examples: [{ source: '@latex { \\int_0^\\infty e^{-x}\\,dx = 1 }' }],
      },
      {
        explain: 'Over several lines, it goes up to a } on its own line.',
        examples: [{
          source: [
            '@latex {',
            '    \\begin{aligned}',
            '      F &= ma \\\\',
            '        &= 19.6\\,\\mathrm{N}',
            '    \\end{aligned}',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: 'A name can be shown as words, with a setting in quotes on the name being assigned: n_Na:"Moles of '
          + '{Na^+}" = …. It\'s shown so wherever the variable is: on its own line, in later substitutions and in '
          + 'the exports.',
        rules: [
          'It can hold formulas and values; a value in it is the one when the variable was defined. It '
            + 'combines with the other settings: n:3:"Moles":sci = ….',
          'Subscripts work as in names: m_ball, x_{max}, F_net_x; one starting with a capital letter is a '
            + 'formula, m_{H2O}. $…$ is maths.',
          'A name made from it is made from its words: its uncertainty, delta T2, is shown as δ before them.',
        ],
        examples: [{
          source: [
            'V_s = 25.00 mL',
            'n_X = 0.00120 mol',
            'n_Ca:"Moles of {Ca^2+} in {{V_s}}" = n_X / 6',
          ].join('\n'),
        }, {
          source: [
            'T2:"$T^2$" = 4.0 s^2 pm 0.2 s^2',
            'delta T2',
          ].join('\n'),
        }],
      },
      {
        explain: 'A line that leaves a ( or [ open carries on over the lines after it, up to the one that closes it, '
          + 'so a long series, @table or @plot (or any call) can list one thing a line.',
        rules: [
          'The lines inside are indented further than the first; the closing bracket can be under the first '
            + 'line. A blank line, or one not indented further, ends it.',
          'A trailing comma before the closing bracket is fine (the formatter takes it out). A note can '
            + 'go on any of its lines.',
          'The formatter (Ctrl+Shift+F, or saving) lays it out so.',
        ],
        examples: [{
          source: [
            't = [',
            '    1.52,',
            '    1.48,',
            '    1.55',
            '] s',
          ].join('\n'),
        }],
      },
      {
        explain: '@scope(Title) { … } is a block whose variables are its own: what\'s assigned inside is local to it.',
        rules: [
          'Indent the lines inside 4 spaces.',
          'To work a block out without showing it, put it in @hidden { }.',
          'Don\'t end a line with : to start a block: write @scope(Title) {.',
          'Inside a block you can read everything defined above it, in the blocks around it too.',
          'What\'s assigned inside is gone at its }; a name that\'s outside too is shadowed, and the outer value '
            + 'is as it was.',
          'The title in its brackets is optional: @scope { } has none.',
          'A title can be a heading: @scope(# Kinematics) { titles it as a numbered section, @scope(## Energy) { '
            + 'as a subsection; without #, it\'s a plain bold title. A note goes after the {.',
          'A block is only opened so: Title { or a bare { isn\'t one.',
          'A short block can be on one line, its body between its { and }: @scope(Box) { m = 2.00 kg }; so can '
            + 'any @ block (@center { x = a + b }, @text(Aim) { To find g. }, @constants { k = 4.0 N/m }), and a '
            + 'note goes after its }.',
        ],
        examples: [{
          source: [
            'g = 9.81 m/s^2',
            '@scope(Steeper ramp) {',
            '    theta = 45.0 deg',
            '    a = g * sin(theta)',
            '}',
          ].join('\n'),
        }, {
          source: [
            'm = 2.00 kg',
            '@scope(Lighter) { m = 1.00 kg }  // m is 1.00 kg only inside',
            'F = m * 9.81 m/s^2',
          ].join('\n'),
        }, {
          source: [
            '@scope(# Kinematics) {',
            '    v = 2.0 m/s',
            '    t = 3.0 s',
            '    d = v * t',
            '}',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'units',
    title: 'Units',
    entries: [
      {
        explain: 'A unit goes right after the number. Compound units have no spaces.',
        rules: [
          'A unit goes right after a number: 9.81 m/s^2, 2.00 kg, 5.0 um (micro is u). Never after a name (m '
            + 'kg).',
          'Compound units have no spaces: kg*m^2, J/mol/K.',
          'Litres are L and mL.',
          'A value in celsius or fahrenheit is a temperature: worked out with, it\'s taken in kelvin (2 * 20.0 '
            + 'celsius is 586.3 K), and one less another is a change in temperature, in K (75.0 celsius - 20.0 '
            + 'celsius is 55.0 K). Write a change in temperature in K: 10.0 K, not 10.0 celsius; a warning says '
            + 'when a line looks like that mistake.',
          'A unit right after a number is always a unit, even where a variable has its name: after m = 2.0 kg, '
            + '3.5 m is metres. To multiply by such a variable, write *; a warning says when a line looks like '
            + 'that mistake.',
          'Micro is u (5.0 um, 2.0 uF), or typed as µ or μ (5.0 µm); μ alone is still a name.',
          'A value you type keeps its unit wherever it\'s shown later: L = 1.00e-10 m stays in m.',
          'Worked-out results are shown in tidy units (N/kg is m/s², kg m/s² is N) with a sensible prefix, '
            + 'none beyond pico and tera; a single unit with a fractional power (Å^-1.5) is kept as it is.',
        ],
        examples: [{ source: 'g = 9.81 m/s^2' }, { source: 'dT = 75.0 celsius - 20.0 celsius' }],
      },
      {
        explain: 'to converts to another unit.',
        terms: [
          { kind: TERM_KIND.keyword, name: KEYWORD.to, summary: 'Convert to a unit: v to km/h, or to percent' },
        ],
        rules: [
          'A variable defined with to (a = @a_0 to angstrom) keeps that unit.',
        ],
        examples: [{
          source: [
            'v = 25.0 m/s',
            'v to km/h',
          ].join('\n'),
        }],
      },
      {
        explain: 'Ångström is angstrom (A is the ampere).',
        examples: [{ source: 'r = 0.400 angstrom' }],
      },
      {
        explain: 'name:unit shows (and keeps) the result in that unit, a value typed in another unit too '
          + '(d:km = 2500. m shows d = 2.500 km); a to on the line shows that line in its own unit, and the name '
          + 'keeps the one it declares (d:km = 2500. m to mm). A plain angle from atan or asin counts as '
          + 'radians. Combine it with sig figs in either order: phi:3:deg.',
        rules: [
          'A unit that doesn\'t fit is an error (3.0 m can\'t be shown in deg); a plain number takes only an '
            + 'angle unit this way. Uncertainties are converted too.',
        ],
        examples: [{ source: 'phi:3:deg = atan(1.00 / 2.00)' }],
      },
      {
        explain: 'Angles in deg or rad; trig functions accept either.',
        rules: [
          'Trig takes radians unless given deg; asin, acos and atan give radians, so add to deg.',
        ],
        examples: [{ source: 'theta = 30.0 deg' }],
      },
      {
        explain: 'to percent shows a unitless result ×100 (stored as the fraction). Values with units are refused.',
        terms: [
          { kind: TERM_KIND.setting, name: PERCENT, summary: 'a unitless result ×100, with %' },
        ],
        rules: [
          'The variable keeps the fraction, so later lines work with it.',
        ],
        examples: [{
          source: [
            'P = 0.950 angstrom^-1',
            'dr = 0.010 angstrom',
            'shell = P * dr to percent',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'sigfigs',
    title: 'Significant figures',
    entries: [
      {
        explain: 'Numbers with a decimal point or a unit are measured; whole numbers alone (the 2) are exact.',
        rules: [
          'Write 1/2, not 0.5, for an exact factor: 0.5 is a measurement with 1 sig fig, and rounds the answer '
            + 'to 1.',
          '× ÷, powers and functions: the fewest sig figs of the inputs. + −: the least precise decimal place '
            + '(12.52 m + 3.1 m = 15.6 m).',
          'Logarithms (ln, log) keep as many decimal places as their input has sig figs: ln(4.0) = 1.39. '
            + 'Exponentials (exp, or 10 or e to a measured power) the reverse: exp(1.4) = 4.',
          'Values are kept at full precision and rounded only to be shown, so rounding doesn\'t build up; a '
            + 'substitution step shows each variable to its own sig figs.',
          'Trailing zeros that count show with a decimal point (20., 90.°); where one can\'t show the '
            + 'precision, scientific notation does: 1.50 × 10³. Zeros that don\'t count show as typed: 30° stays 30°.',
          'Sig figs in the Output options can be a number instead of Auto, to show every result to that many.',
        ],
        examples: [{ source: 'd = 2 * 1.50 m' }, { source: 'pH = -log(2.5e-4)' }],
      },
      {
        explain: 'Trailing zeros without a decimal point aren’t significant. Write 300. m if they are.',
        rules: [
          'Prefer values like 12.0 m and 30.0 deg; write 300. m or 3.00e2 m when the zeros count.',
        ],
        examples: [{ source: 'L = 300 m', warns: true }],
      },
      {
        explain: 'A rounded result of exact inputs follows ≈. Measured results use =; Options can switch them to ≈ '
          + 'too.',
        rules: [
          'A value with a ± always uses =.',
          'A result of exact inputs isn\'t limited (1/3 ≈ 0.333333): write name:3 = … to choose.',
        ],
        examples: [{
          source: [
            'q = pi / 4',
            'F = 2.00 kg * 9.81 m/s^2',
          ].join('\n'),
        }],
      },
      {
        explain: 'name:n = … sets the sig figs of a result.',
        rules: [
          'Settings go on the name being assigned, left of = only: d:km = …, N:sci = …, L:dec = ….',
          'Later lines count it as that many; its value is kept at full precision. It keeps them with a fixed '
            + 'Sig figs setting too.',
          'It\'s that assignment\'s: a later m = … without :n counts as written again.',
          'With a pm uncertainty, the uncertainty sets its precision, and :n is ignored, with a warning.',
          'It works in blocks, function bodies, @constants and with @solve (d:3 = @solve(…, d)).',
          'A function\'s result takes its sig figs from its expression, so a measured number in it carries '
            + 'through.',
        ],
        examples: [{ source: 'third:3 = 1/3' }],
      },
      {
        explain: ':exact shows full precision.',
        terms: [
          { kind: TERM_KIND.setting, name: EXACT_SETTING, summary: 'full precision; never limits a result' },
        ],
        examples: [{ source: 'third:exact = 1/3' }],
      },
      {
        explain: ':sci always shows scientific notation, :dec always plain digits. A variable keeps its notation '
          + 'wherever its value appears; combine with sig figs and units, like E:3:sci:eV.',
        terms: [
          { kind: TERM_KIND.setting, name: NOTATION.sci, summary: 'always scientific notation' },
          { kind: TERM_KIND.setting, name: NOTATION.dec, summary: 'always decimal notation, no powers of ten' },
        ],
        rules: [
          'Without them, numbers are plain digits, and scientific for very large or small values, or where '
            + 'digits can\'t show the precision.',
          ':sci always uses a power of ten (but not × 10⁰); :dec never does, even where its zeros then can\'t '
            + 'show the precision.',
          'It works with uncertainties ((1.50 ± 0.02) × 10³ m), tuples and their unpacked names, and a '
            + 'function\'s result (f(x):sci = …).',
        ],
        examples: [{
          source: [
            'N:sci = 1500. * 12.0',
            'lambda:dec = 5.32e-7 m',
            'x = lambda / 2',
          ].join('\n'),
        }],
      },
      {
        explain: 'Exponents written as plain numbers (^0.5, ^(3/2)) don’t limit sig figs.',
        examples: [{ source: 'side = (4.00 m^2)^0.5' }],
      },
      {
        explain: 'A measured zero counts by decimal places, and doesn’t limit a function’s result.',
        examples: [{
          source: [
            'theta = 0.00 deg',
            'c = cos(theta)',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'uncertainty',
    title: 'Uncertainty',
    entries: [
      {
        explain: 'pm gives a value an uncertainty; it is shown as ±.',
        terms: [
          { kind: TERM_KIND.keyword, name: KEYWORD.pm, summary: 'An uncertainty: 2.0 kg pm 0.1 kg' },
        ],
        rules: [
          'Write pm only where a value is defined, never inside a function\'s brackets: it propagates by itself.',
          '(2.0 pm 0.1) kg brackets it; 3.50 m pm 0.05 takes the value\'s unit. A value without pm has none.',
          'Write pm, never ± or +-: either is an error, as +- would otherwise subtract.',
        ],
        examples: [{ source: 'd = 3.50 m pm 0.02 m' }],
      },
      {
        explain: 'A percentage uncertainty.',
        examples: [{ source: 'm = 2.00 kg pm 2%' }],
      },
      {
        explain: 'Results combine uncertainties in quadrature. delta v = shows how; delta v / v is the relative '
          + 'uncertainty.',
        terms: [
          { kind: TERM_KIND.keyword, name: UNCERTAINTY_WORDS[0], summary: 'The uncertainty of a variable: delta F' },
        ],
        rules: [
          'delta F (shown δF) is F\'s uncertainty; on its own line it shows the working of its propagation.',
          'It works through any formula, functions and blocks too.',
          'Correlations are kept: each pm is a source of its own, so in F = m * a then G = F / m, m\'s '
            + 'uncertainty cancels, and m - m has none.',
          'delta and Delta mean an uncertainty only before a defined variable; otherwise they\'re δ and Δ, '
            + 'names like any other (delta = 5 deg). Write delta * x to multiply.',
          'A worked-out uncertainty is given to 1 sig fig (2 if it starts with 1), and its value to the same '
            + 'place: (20 ± 1) N. A declared one keeps the precision typed; with a fixed Sig figs setting, 2 sig '
            + 'figs.',
          'The working\'s derivatives are left out when the formula has a unit written in it or a function of '
            + 'yours, or when its inputs share a source; the result still counts it.',
        ],
        examples: [{
          source: [
            'd = 3.50 m pm 0.02 m',
            't = 1.21 s pm 0.03 s',
            'v = d / t',
            'delta v =',
            'delta v / v',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'functions',
    title: 'Functions',
    entries: [
      {
        explain: 'A one-line function, written as in maths.',
        rules: [
          'A function is one line, f(x) = …, or a block of lines (below); it can use variables defined above it. '
            + 'There are no loops.',
          'A function reads variables from where it\'s defined, as they are when it\'s called: g = 1.62 m/s^2 after '
            + 'h(t) = g * t^2 / 2 is the g h(2 s) uses. One defined in a @scope block is only seen in that block.',
          'Units, sig figs and uncertainties carry through a call. A variable the body reads from outside '
            + 'gives its value but not its uncertainty: pass it as a parameter if that matters.',
          'Your function wins over a built-in of the same name: sum(a, b) = ….',
          'Its name on its own, f, shows its definition, f(x) = 2x² + 1, without working anything out; so does {{f}} '
            + 'in text. A function\'s block shows its head, f(x, y); so does @show.only.name (f(x), or its display name).',
        ],
        examples: [{
          source: [
            'f(x) = 2 * x^2 + 1',
            'y = f(3.0)',
            'f',
          ].join('\n'),
        }],
      },
      {
        explain: 'A function over several lines is a block with a name and parameters: its head, = and {, then any '
          + 'lines a block holds, and last, if it gives something back, return with what that is.',
        terms: [
          { kind: TERM_KIND.keyword, name: KEYWORD.return, summary: 'What a function\'s block gives back, on its last line: return z' },
        ],
        rules: [
          'A call reads its lines as a @scope block written where the function is: they see the variables there, as they '
            + 'are at the call (not names in the block the call is in), and their names are the call\'s own, gone after '
            + 'it, so z = f(1, 2) is a z of its own. Its working is shown as the lines around the call are.',
          'A variable passed in is that variable, shown by its own name: given K, delta A works out and reads as delta K '
            + 'does. A value passed in, f(3), keeps the parameter\'s name: y = x^2 = 3^2. A series passed in whole is '
            + 'that series inside, as in a one-line function: x.avg, [(x - x.avg)^2].sum.',
          'Where it\'s written, its lines are shown as written, return z as f(x, y) = z. Each call shows its lines worked '
            + 'out with the arguments, as a block titled by the call, before the calling line; a call on a line of its '
            + 'own, f(1, 2), is only that block, whose last line is its result.',
          'Without return it gives nothing back: call it on a line of its own, show(3), to show its lines.',
          'It can call itself, with a condition to stop: return n <= 1 ? 1 : n * fact(n - 1). Those calls are worked '
            + 'out, not shown.',
          'Settings for what it gives back go on its head, f(x):3 = {, as on a one-line function; its return line '
            + 'shows the result as they say.',
        ],
        examples: [
          {
            source: [
              'f(x, y) = {',
              '    a = x^2',
              '    z = a + y',
              '    return z',
              '}',
              'z = f(1.0, 2.0)',
            ].join('\n'),
          },
          {
            source: [
              'fact(n) = {',
              '    return n <= 1 ? 1 : n * fact(n - 1)',
              '}',
              'r = fact(5)',
            ].join('\n'),
          },
        ],
      },
      {
        explain: 'A series can be given to a function: its parameter is then that series, so the body can use its values, '
          + 'x[1], its statistics, x.avg, and work it out row by row, [(x - x.avg)^2].sum.',
        rules: [
          'Give the series by its name, f(t), or a slice of it, f(t[2:4]); the working shows the series\' own names, t̄ for x.avg.',
          'The call is worked out from its body each time, with the series as it is then; its sig figs and uncertainty '
            + 'come from the series\' values.',
        ],
        examples: [{
          source: [
            't = [1.0, 2.0, 3.0, 4.0] s',
            'd = [2.1, 3.9, 6.2, 7.8] m',
            'slope(x, y) = [(x - x.avg)(y - y.avg)].sum / [(x - x.avg)^2].sum',
            'v = slope(t, d)',
          ].join('\n'),
        }],
      },
      {
        explain: 'condition ? a : b gives a if the condition holds and b otherwise; conditions nest, for more than two '
          + 'cases.',
        rules: [
          'Conditions compare values: <, >, <=, >=, ==, and, or.',
          'It\'s typeset with a brace, as piecewise functions are, and the result has the sig figs of the value '
            + 'it came to.',
          '!= and not work too. A comparison on a line of its own shows true or false: ok = sigma < '
            + 'sigma_allow.',
        ],
        examples: [{
          source: [
            'ramp(x) = x > 0 ? x : 0',
            'y = ramp(3.0)',
            'friction(v, f_k) = v > 0 m/s ? -f_k : (v < 0 m/s ? f_k : 0 N)',
            'F_f = friction(-1.5 m/s, 6.0 N)',
          ].join('\n'),
        }],
      },
      {
        explain: 'The working shows the variables you passed in (r₁), not the parameter names.',
        rules: [
          'When the right-hand side is just the call, the line reads K = KE(m, v) = ½mv² = …: the call, then the '
            + 'function\'s expression; a call in a bigger expression is shown as usual.',
          'In @show.only.name.sym { } the calling line shows the call and the function\'s expression, without '
            + 'values; in @show.only.name.val { }, just the result.',
        ],
        examples: [{
          source: [
            'area(r) = pi * r^2',
            'r_1 = 2.0 cm',
            'A = area(r_1)',
          ].join('\n'),
        }],
      },
      {
        explain: 'name to unit converts that argument on the way in, so the working shows it in that unit. An argument '
          + 'in the wrong kind of unit, or with no unit, is an error.',
        rules: [
          'The definition shows the casts: E(n, m [kg], L [m]).',
          'A cast unit can\'t have spaces or brackets in it: write J/mol/K, not J/(mol*K).',
        ],
        examples: [{
          source: [
            'E(n, m to kg, L to m) = n^2 * @h^2 / (8*m*L^2)',
            'm_e = 9.11e-31 kg',
            'E_1 = E(1, m_e, 0.100 nm)',
          ].join('\n'),
        }],
      },
      {
        explain: 'Settings after the parameters, f(x):3:deg, apply to every call’s result: its sig figs and unit, as '
          + 'on a variable.',
        rules: [
          'The definition says its unit after the equation (… in °); a tuple result takes it on each value.',
          'Settings on the calling line still win: w:2 = ang(y, x).',
          'A display name is how the function\'s head is shown, all of it: T(t, n):"$T$" = t/n is shown as T = t/n, '
            + 'so a formula can be used again and still read as one. A line that\'s just a call shows the formula '
            + 'in the call\'s place, in the names it was given (P = T(t_total, N) is P = t_total/N = …), a '
            + 'parameter given a value as its own name (t/n). Inside a longer expression the call is T(t_total, N).',
          'For a symbol, put it in $…$ ("$T$", italic as a variable); words in quotes are upright ("Period").',
        ],
        examples: [{
          source: [
            'ang(y, x):3:deg = atan(y / x)',
            'phi = ang(1.0, 2.0)',
          ].join('\n'),
        }, {
          source: [
            'T(t, n):"$T$" = t / n',
            't_total = 12.4 s',
            'N = 10',
            'P = T(t_total, N)',
            'Q = T(8.1 s, 5)',
          ].join('\n'),
        }],
      },
      {
        explain: 'A function can return a tuple of values, such as coordinates.',
        examples: [{
          source: [
            'polar(x, y) = @tuple(sqrt(x^2 + y^2), atan2(y, x))',
            'P = polar(1.00 m, 1.00 m)',
          ].join('\n'),
        }],
      },
      {
        explain: '@inv(x) is 1/x, written as the fraction turned over rather than with ⁻¹: @inv(m / V) is V/m, and a '
          + 'value whose unit is a fraction is turned over whole, so a conversion factor reads flipped, as in '
          + 'factor-label working.',
        rules: [
          'Units, species, sig figs and uncertainty follow as for any division. Zero, or a tuple, has nothing '
            + 'to turn over.',
        ],
        examples: [{
          source: [
            'T = 2.0 s',
            'f = @inv(T)',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'tuples',
    title: 'Tuples and coordinates',
    entries: [
      {
        explain: '@tuple(…) makes a tuple, shown as (x, y, z). A shared unit is written once; tuples scale, add, '
          + 'convert with to, and norm, dot and cross work on them.',
        rules: [
          'Don\'t write (a, b) for a pair: write @tuple(a, b). <3.0, 4.0> N is a vector.',
          'A unit every value shares is written once, after the bracket; values with different units keep '
            + 'their own: (1.41 m, 45.0°).',
          'A display unit (r:cm = …) applies to every value.',
          'A bracketed list, (1, 2), is an error that points to @tuple(1, 2): brackets only group, or call a '
            + 'function.',
          'For now, uncertainties don\'t carry into a tuple\'s values.',
        ],
        examples: [{
          source: [
            'r = @tuple(1.00 m, 2.00 m, 3.00 m)',
            's = 2 * r',
            'd = norm(r)',
          ].join('\n'),
        }],
      },
      {
        explain: '@tuple(a, b) = … unpacks a tuple: each value becomes a variable of its own. Each name can take sig '
          + 'figs and a unit, like b:cm or theta:3:deg.',
        rules: [
          'The right-hand side can be any tuple, a function\'s result too: @tuple(r, theta) = polar(x, y). It '
            + 'works in function bodies.',
          'Each name keeps its settings afterwards.',
        ],
        examples: [{
          source: [
            'p = @tuple(1.414 m, 0.7854)',
            '@tuple(r:3, theta:deg) = p',
            'x = r * cos(theta)',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'constants',
    title: 'Constants',
    entries: [
      {
        explain: 'Built-in constants start with @ and default to 3 sig figs (list below).',
        rules: [
          'The rounded value counts as a measured value with that many sig figs, as when a problem says use g '
            + '= 9.81 m/s².',
          'Constants carry units, so conversions work: @R gives litres with to L.',
          'A mistyped name suggests the nearest: @kb, Did you mean @k_B?',
          '@e is the elementary charge and @g standard gravity: they don\'t clash with Euler\'s e, grams, or a g '
            + 'of your own.',
          'The values are CODATA 2018 (exact means exact by definition in the SI). The elements\' molar masses '
            + 'are in @chem.',
        ],
        examples: [{ source: 'E = @h * @c / 532 nm to eV' }],
      },
      {
        explain: '@name:n uses n sig figs here; @name:exact uses full precision.',
        examples: [{ source: 'F = @G:5 * 5.972e24 kg * 70.0 kg / (6.371e6 m)^2' }],
      },
      {
        explain: 'A line with only @name:n sets that constant’s precision for the whole sheet.',
        rules: [
          'It applies to the whole sheet, lines above it and constants defined from it too, and its line shows '
            + 'the value it sets. A use with its own :n still wins; a second declaration is ignored, with a '
            + 'warning. It can go in an @constants { } block.',
        ],
        examples: [{
          source: [
            '@c:4',
            't = 1.000 m / @c',
          ].join('\n'),
        }],
      },
      {
        explain: 'Add to unit to show the constant in that unit everywhere.',
        examples: [{
          source: [
            '@a_0:3 to angstrom',
            'r = 2 * @a_0',
          ].join('\n'),
        }],
      },
      {
        explain: 'Define your own constants, usable anywhere in the sheet as @name.',
        rules: [
          'They\'re usable anywhere as @name, above the block too.',
          'They default to the precision they\'re written with; :n and :exact work as for built-ins.',
          'They can use units, other constants and pm uncertainties, but not the sheet\'s variables: they\'re '
            + 'worked out first.',
          'One with a built-in\'s name takes its place.',
        ],
        examples: [{
          source: [
            '@constants {',
            '    rho_w = 998 kg/m^3   // water at 20 °C',
            '}',
            'P = @rho_w * @g * 0.250 m to kPa',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'display',
    title: 'How lines are shown',
    entries: [
      {
        explain: 'A line\'s working is made of steps: its name, the expression in names (sym), the values put in '
          + '(sub), the working in between (sim), the value before rounding (raw) and the result (val), each value '
          + 'with its uncertainty (unc). A @show block chooses which the lines up to its } show: step words add '
          + 'steps, and those after .not leave them out.',
        rules: [
          'Without a @show block around them, lines show the sheet\'s steps, chosen under Steps shown in the Output '
            + 'options: at first, every one but raw.',
          'Without unc, a value is shown as its uncertainty rounds it, without its ±: 9.0 J, not (9.0 ± 0.3) J. A '
            + 'delta F line ignores it, since its value is the uncertainty.',
          'A chain starts from the steps of the block it\'s in, or from where its first word says: .full, every '
            + 'step (@show.full.not.sub); .only, none but those after it (@show.only.name.val); .sheet, the '
            + 'sheet\'s (@show.sheet.raw).',
          'Blocks inside each other build from the outside in: the nearest .full, .only or .sheet sets the steps, '
            + 'and the chains inside it change them.',
          'Steps appear in their order, whatever order they\'re written in. A line with an error shows every step.',
          'On a line that\'s just a name, sym is how it\'s worked out: a variable\'s definition (T = x + y), delta '
            + 'F\'s formula (δF = √(…)), t.avg\'s (t̄ = (1/n)Σ tᵢ); and sub, its values put in, if they\'re still the '
            + 'ones it was worked out from (not after x = 5, a value it used, changed).',
          'Every line has them, whatever it makes: a value typed as it is (m = 2.0 kg) is its val, so '
            + '@show.only.name shows m; a series\' values and their count are its val, and its rule (v_i = 2 t_i) or '
            + 'the series it\'s a slice of its sym; @tuple(x, y) = @solve(…) shows its equations as its sym.',
          'A one-line function\'s body can be in a @show block of its own, f(x) = @show.only.name.val { 2 * x }: '
            + 'its working shows those steps whatever a call\'s block says. Otherwise a function\'s working shows the '
            + 'steps of the @show blocks around where it\'s written, then around the call, then any in its body.',
          'A layout\'s chain takes the same words after its own: @align.only.name.val { } lines the equations up '
            + 'and shows those steps, as a @show block inside an @align block would.',
          'Which steps show is only ever set by a @show block or a layout\'s chain: a single line takes its own by '
            + 'sitting in one.',
          'An error, each explained: .not twice; .not or .only with nothing after it; a step both shown and left '
            + 'out; .not after .only; more than one of .full, .only and .sheet, or one not first; a word that isn\'t '
            + 'a step; every step left out (for that, @hidden).',
        ],
        examples: [{
          source: [
            'm = 2.00 kg',
            '@show.not.sub {',
            '    F = m * 9.81 m/s^2',
            '}',
            '@show.only.name.val {',
            '    p = m * 3.00 m/s',
            '}',
          ].join('\n'),
        }, {
          source: [
            'v = 3.00 m/s pm 0.05 m/s',
            '@show.full.not.sim {',
            '    p = 2.00 kg * v',
            '    @show.sheet.not.unc {',
            '        E = 1/2 * 2.00 kg * v^2',
            '    }',
            '}',
            '@show.only.name.raw.val {',
            '    r = 1/3 * v',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: 'A variable defined in a @show block that doesn\'t show its value stays a symbol in later lines\' '
          + 'substitution steps (F = k·x = k · 0.150 m), though its value is used in every calculation; in a '
          + 'function\'s working too.',
        rules: [
          'Defining it again where its value shows brings its value back into substitutions.',
        ],
        examples: [{
          source: [
            '@show.not.val {',
            '    k = 4.0 N/m * 2',
            '}',
            'x = 0.150 m',
            'F = k * x',
          ].join('\n'),
        }],
      },
      {
        explain: '@sci shows results in scientific notation, @dec in plain digits: for lines with no name '
          + 'to put :sci on.',
        rules: [
          'They only change how the lines are shown: a variable doesn\'t keep the notation (write x:sci = … for '
            + 'that).',
          'A name\'s own :sci or :dec beats a variable\'s own notation, which beats the block\'s.',
        ],
        examples: [{
          source: [
            'p = 0.0707',
            '@sci {',
            '    p^2',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@hidden works out the lines inside without showing them; what they define is usable after it.',
        rules: [
          'Hidden lines and blocks are left out of the exports too. A hidden line with an error is shown anyway.',
        ],
        examples: [{
          source: [
            '@hidden {',
            '    m = 2.00 kg',
            '    g_0 = 9.81 m/s^2',
            '}',
            'F = m * g_0',
          ].join('\n'),
        }],
      },
      {
        explain: '@multiline puts each = of every line inside on its own row, each line\'s rows lined up at their =.',
        rules: [
          'Each line is lined up on its own, not with the lines around it: to line them all up, use @align.multiline.',
          'A line with only one = left to show stays on one line.',
          'A function (f(x) = …) defined inside is shown multiline on every line that calls it, wherever that is.',
        ],
        examples: [{
          source: [
            'm = 2.00 kg',
            '@multiline {',
            '    F = m * 9.81 m/s^2',
            '    area(r) = pi * r^2',
            '}',
            'r_1 = 2.0 cm',
            'A = area(r_1)',
          ].join('\n'),
        }],
      },
      {
        explain: 'Settings apply to the blocks inside too, and a @show block inside another builds on it. A layout\'s '
          + 'words combine (@sci.multiline), with a layout (@list(1).multiline), and with step words '
          + '(@align.only.name.val).',
        rules: [
          'Some words can\'t both apply, and are warned of: of two layouts the first is used; of sci and '
            + 'dec the last; on prose only hidden does anything.',
          'A layout or @show block doesn\'t scope its variables: for that, put a @scope block inside it, which '
            + 'takes its settings.',
        ],
        examples: [{
          source: [
            '@multiline.only.name.val {',
            '    F = 2.00 kg * 9.81 m/s^2',
            '    @show.sym {',
            '        p = 2.00 kg * 3.00 m/s',
            '    }',
            '}',
          ].join('\n'),
        }, {
          source: [
            '@show.only.name.val {',
            '    @scope(Energy) {',
            '        E = 1/2 * 2.00 kg * (3.00 m/s)^2',
            '    }',
            '}',
          ].join('\n'),
        }],
      },
    ],
  },
  {
    id: 'layout',
    title: 'Layout',
    entries: [
      {
        explain: '@list makes the lines up to its } bullets; indent further for a sub-list.',
        rules: [
          'Indent further for a sub-list; anywhere else, indenting the lines inside is for reading only.',
          'A layout block only arranges lines: what\'s assigned inside stays available after it (a @scope block '
            + 'scopes it).',
          'A layout block has no title: to title one, put it in a @scope(Title) { } block (or, for prose, a '
            + '@text(Title) { } one).',
          'In the LaTeX export, lists are itemize and enumerate (each calculation inline beside its marker), '
            + 'and centred blocks center.',
        ],
        examples: [{
          source: [
            '@list {',
            '    > The box is one-dimensional',
            '    > The walls are infinitely high',
            '        > so ψ = 0 at the walls',
            '}',
          ].join('\n'),
        }, {
          source: [
            '@scope(Assumptions) {',
            '    @list {',
            '        > The track is level',
            '        > Air resistance is negligible',
            '    }',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@list(1) numbers the list instead: its brackets hold how the first item is marked. (1) '
          + 'numbers it 1, 2, 3; (a) and (A) letter it a, b, c or A, B, C; (i) and (I) use roman numerals.',
        rules: [
          'A numbered list\'s sub-lists are numbered too: under 1 they\'re a; under a or A, i; under i or I, 1.',
          'Without brackets the list is bulleted, and so are its sub-lists.',
          'Variables assigned inside stay available afterwards (unlike a @scope block\'s).',
        ],
        examples: [{
          source: [
            '@list(1) {',
            '    m = 2.00 kg',
            '    F = m * 9.81 m/s^2',
            '        > the weight, pulling down',
            '}',
          ].join('\n'),
        }, {
          source: [
            '@list(a) {',
            '    > Find the mass',
            '    > Find the weight',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@center centers the lines.',
        examples: [{
          source: [
            '@center {',
            '    E = 2.00 kg * (3.00e8 m/s)^2',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@align lines up the equations inside at their first =, one under another, as a derivation '
          + 'is written. As @align.multiline, each = of every line is on its own row, all of them lined up.',
        rules: [
          'Anything else between the equations (text, a line with working inside a function, an error) is shown as it '
            + 'is, and the equations after it line up again among themselves.',
        ],
        examples: [{
          source: [
            'm = 2.00 kg',
            '@align {',
            '    F_net = m * 9.81 m/s^2',
            '    a = F_net / m',
            '    v = a * 3.0 s',
            '}',
          ].join('\n'),
        }, {
          source: [
            'm = 2.00 kg',
            '@align.multiline {',
            '    F = m * 9.81 m/s^2',
            '    W = F * 1.50 m',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@titlepage makes a title page of prose: the first line is the title, bold and larger; each '
          + 'line after it is centered on its own. The exports start a new page after it.',
        rules: [
          'Its lines are prose (no >, nothing worked out; {{values}} and $…$ work), each a line of its own; a '
            + 'blank line leaves a gap.',
          'In the exports it\'s a page of its own; in the Rendered tab a dashed line marks where the page ends.',
        ],
        examples: [{
          source: [
            '@titlepage {',
            '    Lab 3: Motion on a ramp',
            '    Emily Waters',
            '    PHYS 101, Section B',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: 'Besides its layout, a layout block can set how every line inside is shown: @multiline, @sci, @dec '
          + 'and @hidden (see How lines are shown), and which steps they show, by @show\'s words after its own: '
          + '@align.sym.val.',
        rules: [
          'A layout of a single line can be written on one line: @center { E = m * c^2 }.',
        ],
        examples: [{
          source: [
            'm = 2.00 kg',
            '@multiline {',
            '    F = m * 9.81 m/s^2',
            '}',
            '@sci {',
            '    N = 6.02e23 * 2.00',
            '}',
            '@dec {',
            '    lambda = 5.32e-7 m',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@text(Title) { … } makes a block of prose, written as Markdown: lines join into paragraphs (a blank '
          + 'line starts a new one), $…$ is maths, {{name}} a value, and nothing is calculated.',
        rules: [
          'Nothing in it is worked out: a line that looks like a calculation is just text.',
          'Its title is as a @scope block\'s: optional, a heading at its level with #s (@text(## Discussion) {), '
            + 'a plain bold title without.',
          'Its variables aren\'t its own, as it has none. To hide it or set it in columns, put it in @hidden '
            + '{ } or @columns { }.',
          '# Heading, ## and ### are headings of the block\'s own: not numbered, and smaller than a # line outside one.',
          '- item is a bulleted list and 1. item a numbered one (from the first item\'s number); indent an item '
            + 'further to make a list inside the one above it.',
          '> starts a quote, --- on a line of its own is a rule across the page, and $$…$$ (on one line or several, '
            + 'on lines of their own) is maths displayed on its own line.',
          '@center { } inside it centers the lines up to its }, Markdown too, between the paragraphs around it.',
        ],
        examples: [{
          source: [
            '@text(Discussion) {',
            '    The measured acceleration is lower than g sin θ, because',
            '    the ramp isn’t frictionless: $\\mu_k \\approx 0.05$ would explain it.',
            '',
            '    A blank line starts a new paragraph.',
            '}',
          ].join('\n'),
        }, {
          source: [
            'k = 24.5 N/m',
            '@text {',
            '    # Method',
            '    1. Hang each mass and measure the extension.',
            '    2. Fit a line to *force against extension*:',
            '        - its slope is the spring constant, {{k}}',
            '',
            '    $$F = k x$$',
            '',
            '    > Hooke\'s law holds while the spring isn\'t stretched too far.',
            '',
            '    ---',
            '    Data from [the lab manual](https://example.com/lab3).',
            '}',
          ].join('\n'),
        }, {
          source: [
            '@text {',
            '    The sample was',
            '',
            '    @center {',
            '        **potassium alum**',
            '    }',
            '',
            '    recrystallised from water.',
            '}',
          ].join('\n'),
        }],
      },
      {
        explain: '@columns sets the lines inside side by side in columns: a blank line starts the next '
          + 'column, and each block inside is a column of its own. A row has up to 4; @columns(n) sets n a '
          + 'row (2 to 4). With no breaks, the lines are shared out evenly. It combines with a layout, which then '
          + 'applies within each column: @columns(3).list(1).',
        rules: [
          'Each block inside (a @scope block, another layout block, @constants) is a column of its own, '
            + 'whatever blank lines are in it.',
          'A numbered list\'s count carries on from column to column. In a @text block inside it, where a blank '
            + 'line starts a paragraph, two start a column.',
          'In the exports each column is a minipage (LaTeX) or a borderless table\'s cell (Word), and a long '
            + 'equation goes one = per row sooner.',
        ],
        examples: [{
          source: [
            '@columns {',
            '    m = 2.00 kg',
            '    g_0 = 9.81 m/s^2',
            '',
            '    theta = 30.0 deg',
            '    d = 3.50 m',
            '}',
          ].join('\n'),
        }, {
          source: [
            'm = 2.00 kg',
            'g_0 = 9.81 m/s^2',
            'theta = 30.0 deg',
            '@columns {',
            '    @scope(Forces) {',
            '        F_g = m * g_0',
            '    }',
            '    @scope(Motion) {',
            '        a = g_0 * sin(theta)',
            '    }',
            '}',
          ].join('\n'),
        }, {
          source: [
            '@columns {',
            '    @text(Method) {',
            '        Release the cart from rest at the top of the ramp.',
            '',
            '',
            '        Time it over the last metre with the light gate.',
            '    }',
            '}',
          ].join('\n'),
        }],
      },
    ],
  },
]
