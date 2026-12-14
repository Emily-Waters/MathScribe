# Tokens and the tree

A living document for how MathScribe reads what's written: the plan, the rules
it works to, and the steps still open. Managed as `TODO.md` is: each open step
is tagged `[high]`, `[medium]` or `[low]`; a finished one moves to
`CHANGELOG.md` (under "Tokens and the tree") with its original text, ticked,
and a "Resolved:" note of how. The principles and examples here change only
when we agree they should.

## Goal

Everything a sheet says is read once, into tokens and then a tree, and every
rule after that (the engine's, a module's, the editor's, the exports') works on
the tree, never on the text again.

Today the tree is lossless and most of the engine reads it, but not all the way:

- **Some tokens aren't atomic.** A `unit` token holds `J/(mol K)^2`, a `builtin`
  token holds `@chem.mm.Na:4`, a species token holds a whole formula. What's
  inside them is read again, by regexes, wherever it's needed.
- **Tokens have no properties.** A token is `{ t, text }`, so each piece of code
  works out for itself which kinds are layout, which are brackets, where a
  token starts. The set of layout kinds is written out 13 times, in 3 versions.
- **The lexer also parses, and depends on context.** `m` is a `unit` after a
  number and a `symbol` elsewhere; calls and quantities are made while lexing.
  So a line can't be lexed alone, which is why `lexTail` and `carriedContext`
  rebuild text to start reading again from.
- **Some reading happens before tokens.** A line's kind is matched by regexes
  on its text, and its note is cut off by a scan of its own, before the lexer
  sees it. The readers then read the line's text again.
- **The engine passes text between its steps.** It lexes, finds a token,
  splices the string, and lexes again.

The purpose is consistency and extensibility: when a token is atomic, declared
once with its properties and its owner, a rule (spacing, colouring, typesetting,
sig figs, an error) applies to every token of that kind the same way, and a
module adds syntax by declaring kinds, not by teaching the core about them.

## Principles

These are what each step works towards, and what new syntax is built to.

1. **One scanner, atoms only.** Text is cut into the smallest pieces that mean
   something on their own: spaces, a line's end, a word, a number, a string,
   one piece of punctuation, a comment. The scanner needs to know only the mode it's in (an
   expression, prose, raw text), never what came before its unit, so any unit
   can be scanned alone and gives the same tokens wherever it is. A unit is a
   line, or a `@text` paragraph, read whole: its line breaks kept as tokens
   inside it, so the tree still gives back the text exactly. Parsing can go
   on over lines too (a calculation carried on by its brackets), but a
   label, a species or a vector is written on one line (Decisions: "A
   paragraph is read whole; a label stays on one line").
2. **Every kind of token is declared once, with its properties and its owner.**
   What a kind is (layout, a word, a literal, punctuation, text, opaque), whether
   it opens or closes a bracket and which, and who declared it. Code asks the
   kind (`isLayout`, `bracketOf`, `ownerOf`), never keeps a set of its own.
3. **Meaning comes from the parser, as nodes.** Whether `m` is a unit or a name,
   what a call's arguments are, which settings a name has: each is a node made
   from atoms, not a different kind of token. A token's kind says what it
   looks like; the node around it says what it means.
4. **The tree goes in and comes out.** A step that changes what a line says
   replaces nodes and gives back a tree. Text is made at the edges only: the
   printer for the maths library, the editor, the formatter's changes.
5. **Each owner reads its own tokens.** The core never opens a token a module
   owns, or works out what it means: it hands the token to its owner (see
   Ownership). What's inside an opaque token, a chemical formula, is read once,
   by its owner, into nodes of the owner's.
6. **One reader per small language.** A name (`θ_max`: its letters, its
   subscript), a number (`1.20e3`: its digits, decimals, exponent), a unit
   (`kg*m/s^2`): each is read by one function or one node, which everything
   that needs its pieces uses.
7. **A value is read by its context, wherever it is.** `{{…}}` is not a piece
   of markdown or prose: it's an expression inside text. Any mode that holds
   text (prose, a heading, a block's title, a table's cell, a label in quotes,
   a display name's template, inline maths) switches to the expression mode at
   `{{` and back at `}}`, so a value is the same `value` node, its expression's
   tokens inside it, wherever it's written. What holds it becomes a node of its
   pieces (`$`, LaTeX, a value, LaTeX, `$`; a string's `"`, text, a value,
   `"`), and filling values in is a walk over value nodes. Today a `{{` in inline
   maths belongs to the maths token, one in a label belongs to the string, and
   each is found again by `VALUE_IN_TEXT` on the text and replaced
   (`sheetReader.ts`, `displayNames.ts`, the editor's own patterns).

## Tokens

A token stays plain data, `{ t, text }`, so the tree still goes through JSON
and decodes to the text exactly. Everything else about a token comes from its
kind, declared in the registry (`src/lib/tree/registry.ts`) as below, and from
step 6 by a `TokenKind` class holding the same (Declaring a module's parts):

```ts
declareTokenKinds(owner, {
  [KIND]: {
    describes: 'A formula in braces: {Na^+}',
    category: TOKEN_CATEGORY.opaque,   // layout | word | literal | punctuation | text | opaque
    brackets?: { opens: '(', closes: ')' },  // for a bracket's kind
    base?: BASE_KIND,                  // the kind it builds on (see Ownership: Asking an owner)
  },
})
```

Where a token is (`at`, `end`) and how deep in brackets is worked out by one
view of the tree, `placedTokens`, rather than by each piece of code that needs it.

The core's atoms in an expression, as proposed:

| Kind | What it is | Example |
|---|---|---|
| `space` | Spaces and tabs between tokens | ` ` |
| `indent` | The spaces and tabs a line starts with | `    ` |
| `eol` | What ends a line | `\n` |
| `comment` | `//` to the end of the line, outside a string | `// mass` |
| `word` | Letters, digits and `_`, starting with a letter | `v_0`, `kg`, `sin` |
| `keyword` | A word of the language's own (a fixed set, so the scanner can tell) | `to`, `pm`, `return` |
| `number` | A number as typed | `2.00`, `1.2e-3` |
| `string` | A label in quotes, escapes and all | `"Mass of \"A\""` |
| `punctuation` | One operator, bracket or separator (longest first) | `+`, `==`, `(`, `,` |
| `sigil` | MathScribe's `@` | `@` |
| `unknown` | A character nothing reads | `±` |

`unit`, `symbol` and `builtin` stop being kinds of token: they're nodes made
from these (Example 2).

## Ownership

Every kind of token and node already has an owner in the registry (the core, or
the module that declared it), and two owners can't declare the same kind.
Ownership becomes the way a token or node finds the code for it:

- **The kind says who owns it, in its name.** A module's kinds are named with
  the module's name before a dot: `chem.species`, `chem.formula`,
  `series.settings`, `references.citation`, `vectors.vector`. The core's kinds
  are bare (`word`, `number`, `call`). So a saved tree, a test's snapshot or the
  editor's inspector shows each part's owner without the registry, and two
  modules can't choose the same name. The registry refuses a module's kind
  without its own prefix, and `ownerOf(kind)` reads the prefix. Nothing else is
  added to the token, so the tree stays plain.
- **The core hands a module's kinds to the module.** Where the core does
  something to every part (writes it for the maths library, typesets it, counts
  its sig figs, colours it, formats it), it asks the part's owner, as below. The
  core never has an `if` for a module's kind.
- **What's inside an opaque token is its owner's to read.** Chemistry reads
  `{Na^+}` into its own formula node, once, and its hooks work on that node.
- **A token whose owner isn't loaded** is kept as written and read as nothing,
  so a sheet still decodes exactly and shows an error where it's used.

Whether it makes sense for a kind: it does wherever a module gives a token
meaning (chemistry's species, vectors' `<…>`, the series' settings, references'
citations). It doesn't for the core's atoms, which belong to the core and mean
the same in every module.

### Asking an owner

To avoid writing the same thing twice, a kind can build on another, and its
owner decides, for each thing asked of it, whether to use what it builds on,
adjust it, or do its own.

- **A kind declares its base:** the kind it's a special case of, the core's or
  one of a module it requires (as its imports may be: the import boundaries
  hold). `vectors.vector` builds on the core's `list`; `series.settings` on the
  core's `text`. A kind without one, `chem.species`, builds on nothing: what
  its category says (opaque: kept whole, coloured as a literal) is all it gets
  without answering.
- **What's asked of a part goes to its owner**, as a method on the class its
  owner declared for the kind (write, typeset, sig figs, colour, format,
  hover), as constructs and members answer now (Declaring a module's parts).
  Each method is given `base`: what the kind's base would do.
- **The owner chooses:** it answers itself (vectors typeset `⟨a, b⟩` their own
  way); it calls `base` and adjusts what comes back (vectors write a vector for
  the maths library as a list is written, then mark it); or it doesn't answer,
  and its base's answer is used (vectors' colouring is a list's). Saying
  nothing is the default, so a module writes only what differs.
- **Down the line to the core.** `base` follows the bases in turn, each owner
  asked in the same way, ending at the core's handler for the first core kind,
  or nothing.
- **An exception to a kind a module doesn't own** (a quantity of a species,
  written differently by chemistry) is declared, not slipped in: the module
  says it extends that kind for its own case. It's asked before the kind's
  owner, with the owner's answer as its `base`, and the schema's listing shows
  it, so no rule changes without the kind saying so.

So a module's kind is like a subclass of the kind it builds on: it overrides
what's different and inherits the rest. The chain is fixed by what's declared
(bases and `requires`), never by the order modules load in.

## Declaring a module's parts

A module today declares what it adds in several shapes, which don't point to
each other:

- **Loose data in `grammar()`:** `nodeKinds` (a name and a description),
  `tokenKinds` (a spec), `tokenRoles` (a second table about the same kinds),
  and `lexRules`, `parseRules`, `textRules` and `formatRules`, none of which says
  which kind it makes or tidies.
- **Tables keyed by kind on other methods:** `writers()` (by kind; now a kind's `write`, 6b-i),
  `blockKinds()` and `figureKinds()` (objects of functions), `lineSettings`
  with `settingProblem` beside it.
- **About forty hooks on `EngineModule`,** many of them answers about one kind
  of part, asked of every module in turn (`subscriptTex`, `labelUnitTex`,
  `memberTex`, `functionTex`, `isLabelUnit`, `constantValue`), so what a
  species or a vector does is spread over the module's class, its grammar and
  its writers.
- **Classes for some kinds of part already:** `Construct`s, `Member`s,
  `LineForm`s and `LineStep`s, each listed in a typed table.

The last is the shape to use for all of them. **Every part a module adds is an
instance of a class for that kind of part**, which holds everything about it:
what it is (its kind's name, description, category, base), how it's read, and
how it answers what's asked of it. A module lists its parts; the core installs
each table in one place, checking owners and names there.

```ts
export default class Chemistry extends EngineModule {
  readonly id = CHEM_ID
  readonly requires = []
  parts() {
    return [
      new SpeciesToken(),          // TokenKind: 'chem.species', how it's read, how it's typeset
      new FormulaNode(),           // NodeKind: 'chem.formula', made from a species' text
      new ReactionLine(),          // LineKind: when a line is a reaction, and its reader
      new MolarMassMember(),       // Member: @chem.molarMass
      new SpeciesUnit(),           // Unit: mol {EDTA}
      new EquilibriumSetting(),    // Setting: on a line, with its problem
      …
    ]
  }
}
```

The kinds of part, each an abstract class in `src/lib/plugin.ts` whose methods
default to saying nothing (so a part writes only what differs):

| Class | What it declares | Replaces |
|---|---|---|
| `TokenKind` | A kind of token: name, category, base; how the lexer reads it; how it's written, typeset, coloured, formatted | `tokenKinds`, `tokenRoles`, its `lexRules`/`parseRules`/`textRules`, its `writers()` entry |
| `NodeKind` | A kind of node: name, base; the parser rule that makes it; the same answers as a token's | `nodeKinds`, its reader, its `formatRules` and writer |
| `LineKind` | A kind of line: when a line is one, its reader, its context | `syntaxes`, `contexts` |
| `Member` | An `@` member (as now) | `builtinMembers()` |
| `LineForm`, `LineStep` | What a line becomes, a step at a stage (as now) | (already classes) |
| `BlockKind`, `FigureKind` | A block or figure: its construct, view, caption, LaTeX | `blockKinds()`, `figureKinds()` |
| `Setting` | A setting on a line or name: its name, description, problem | `lineSettings`, `settingProblem` |
| `Unit`, `MathsFunction` | What a module adds to the maths library | `units()`, `functions()` |
| `Topic` | What a user writes, in the language tree (as now, placed) | `languageTopics()` |

How it fits together:

- **A part doesn't repeat its owner.** The installer gives each part its
  module's id; a kind's name is made with `ownedKinds` as now, and refused
  without its prefix.
- **A kind's answers take `base`** (Asking an owner): a method on `TokenKind`
  or `NodeKind` is given what its base kind would answer, so building on the
  core's `list` or `text` means calling it, not copying it. A module's
  exception to a kind it doesn't own is a part too, declared as extending that
  kind.
- **What's left on `EngineModule`** is what isn't about any one part: its `id`,
  `requires` and `parts()`. A hook that remains there says why it can't belong
  to a part. What a part needs from its line or sheet (a line's settings, the
  sheet's species) is handed to it where it's asked, never set as page-wide
  state between `beginLine` and `endLine` (step 8, once a unit's node can
  carry it).
- **Everything listed comes from the parts:** the schema's listing, the
  Reference tab and the plugin tests read the installed tables, so a part
  appears wherever it should by being declared, and nowhere else needs editing.


## Examples

### 1. A note cut off before the line is read

```
x = "a\"b // c" + 1  // note
```

Now: the note is split off by `noteStart` (`src/lib/syntax/notes.ts`), which
counts quotes but doesn't know `\"`. The body becomes `x = "a\"b`, and the
note `// c" + 1  // note`. The lexer alone reads the string correctly, but
it never gets the whole line.

Intended: the scanner reads the string, escapes and all, and then sees one
`comment` token, the last `//`. The note is that token; nothing scans for it.

Why: there are five places that count quotes or brackets in their own way
(`noteStart`, the lexer's `closingBracket`, `settingParts`, the series'
`listOpening`, vectors' `vectorEnd`, which ignores quotes). Each one can
disagree with the lexer. One scanner means one answer.

### 2. A unit decided by the lexer, from what's before it

```
F = 2 m * a        // m is metres
F = m * a          // m is a mass
F = x to m         // m is metres
```

Now: the lexer makes `m` a `unit` token in the first and third lines and a
`symbol` in the second, from what it read just before. A line carrying on
another can't be lexed alone, so `carriedContext` rebuilds a text prefix to lex
it after. Inside a `unit` token, `J/(mol K)` is read again by regexes in
`tex.ts` to typeset it.

Intended: `m` is always a `word` token. The parser makes
`quantity(number, unit(word))` where a unit follows a number, and
`unit(word / group(word space word))` for `J/(mol K)`. Typesetting walks the
unit node.

Why: a token's kind is about how it looks, and the same text then always gives
the same tokens. Lines can be scanned alone, so `lexTail` and `carriedContext`
go. A unit's pieces are read once, as nodes.

### 3. Layout kinds written out in each file

```ts
// expressions.ts, uncertainty.ts, symbols.ts, solve.ts, reaction.ts, … (13 files)
const LAYOUT = new Set([TOKEN_KIND.space, TOKEN_KIND.eol, TOKEN_KIND.indent, TOKEN_KIND.comment, TOKEN_KIND.note])
// statements.ts: no comment or note
const LAYOUT = new Set([TOKEN_KIND.indent, TOKEN_KIND.space, TOKEN_KIND.eol])
```

Intended: `isLayout(token)`, from the kind's declared category.

Why: a rule about layout (skipping it, keeping it with a node) is then the same
everywhere, and a module's kind of layout is counted without anyone listing it.

### 4. A built-in name taken apart as a string

```ts
// calculator.ts
BUILTINS.resolve(p.text.slice(SIGIL.length).split(SETTING_MARK)[0].split(MEMBER_DOT))
```

Now: `@chem.mm.Na:4` is one `builtin` token, and code that wants its path or
its precision cuts the string up.

Intended: `sigil word punctuation(.) word … ` read into a `builtin` node with a
`path` (its words) and a `precision` node (`:` and a number or word).

Why: the path and the precision are things code asks for; as nodes, they're
read once and asked for by name.

### 5. The engine splicing text between steps

```ts
// calculator.ts, work()
const lhs = lineHead.target?.kind === NODE_KIND.assigned ? lineHead.head : ''
const pm = splitPm(line.text.slice(lhs.length))   // lexes again, finds `pm`, slices the text
preprocess(pm ? lhs + pm[0] : line.text, …)       // lexes again
```

Intended: the expression's `uncertainty` node (already in the tree) gives its
value and its uncertainty as nodes, and each goes to the printer as it is.

Why: each round of text and lexing again is a chance to read something
differently from the first time, and costs a lex each time.

### 6. A module's token read by the core (ownership)

```
n = 5.00 g {Na^+} / M
```

Now: `{Na^+}` is a `species` token, chemistry's only by the registry. Chemistry reads its formula by
regex in several places (`chemistry.ts`), and a line that needs a formula's
parts rebuilds them from the text.

Intended: the scanner, in chemistry's rule, makes one opaque `chem.species`
token. Chemistry reads what's inside it into its own `chem.formula` node
(elements, counts, charge, state) once. When the core writes, typesets or
colours the line, it asks the token's owner, chemistry, through a hook.

Why: the core never needs to know what a species is, and anything chemistry
does with a formula works from one reading of it.

## Adding syntax, once this is in place

1. If text needs a new atom, write a `TokenKind` with its category and how it's
   read. Prefer the core's atoms: most syntax is a new arrangement of words,
   numbers and punctuation, not a new token.
2. Write a `NodeKind` whose parser rule makes it from atoms.
3. Give each new kind the base it builds on, if any, and answer only where it
   differs from its base (writing, typesetting, colouring, formatting), as
   methods on its class.
4. List the parts in the module's `parts()`.
5. Describe what a user writes in the language tree, with an example, as now.

## Decisions

- **A module's kinds are named with its prefix** (`chem.species`), as in
  Ownership (2026-12-10).
- **No migrations.** When the tree's kinds change, the schema's version goes up
  and the old form simply stops being read: no migration, no reading both
  (2026-12-10).

- **Migrations removed** (2026-12-10, done): `tree/migrations.ts` is gone; a
  tree in any schema but the current one is refused (`decode`, `treeProblems`).
- **Prose markup is tokenized; plain prose stays in runs** (2026-12-10).
  Emphasis marks (`*`, `**`), links (`[text](url)`), and the bullets and
  headings inside `@text` become tokens and nodes (step 4), read by the exports,
  the editor and modules from the tree rather than by `textSegments.ts` and
  `reading/markdown.ts` on the text. What's left between them stays one `text`
  token: splitting it into words waits for a rule that needs words (spelling,
  renaming a name mentioned in prose, typography such as a non-breaking space
  in `5 kg`), which can split a run then without touching anything else.
- **Values are read by their context** (2026-12-10): `{{…}}` is an expression
  inside text wherever text is (principle 7), never a special case of prose.
- **Builtins are written bare, wherever they go** (2026-12-12, step 4e; a
  language change): ease of use and one way to write each thing.
  - A builtin call in text (prose, a heading, a title, a note, a label in
    quotes, `$…$`) is drawn where it's written, as `@cite[1]` already is:
    `@name(L) is plotted`, `the force, @show.only.name.val { F }, is`. `{{ }}`
    still holds any expression, a call too: `{{@name(L)}}` draws what
    `@name(L)` does, as on a line of its own (Emily, 2026-12-12: the same
    thing behaves the same everywhere). A call is an `@` starting a word, then a builtin's name and what it
    takes (its brackets); any other `@` is text as typed (`a@b.org`, `@ 5 pm`).
  - Layouts are bare, as `@text` and `@scope` are: `@center`, `@align`,
    `@list(1)`, `@columns(3)`, `@titlepage`, and the display words
    `@multiline`, `@hidden`, `@sci`, `@dec`, chained in any order
    (`@align.multiline {`, `@columns(2).list {`). `@layout` goes, and `column`
    is `columns`.
  - `@steps` is `@show` (`@show.only.name.val { F }`, `@show.not.sub {`), and
    its words go on a layout's chain too: `@align.sym.val {` lines equations up
    and shows those steps, with no block of its own.
  - A block's body can be on its opener's line, a short statement:
    `@center { x = a + b }`.
  - Only calls draw in text: a constant's name alone, `@g`, stays a word. Its
    value is a value, `{{@g}}`, as a variable's is; `@name(@g)` draws its
    symbol, g (4e-i makes `@name` take a constant, if it doesn't).
- **A module's kind can build on another kind** (2026-12-10): its owner
  overrides what differs and inherits the rest (Ownership: Asking an owner).
- **A `"` that nothing closes is a stray character** (2026-12-10, step 2),
  for every reader, as the lexer already read it: not a string running to
  the line's end. So `x = "a  // b` has a note, `b`, and brackets after it
  still pair. A later line's `"` doesn't close it either (3e-ii).
- **A line's kind is told from its text, scanned once** (2026-12-10, step
  4a-ii): which kind a line is decides how it's scanned (a heading's text,
  raw LaTeX, an expression), so the matchers read the line before its tokens
  exist: its start (a heading's `#`s, a paragraph's `>`, `@latex {`) and its
  body and note as the scanner splits them (`split()`, syntax/scan.ts), with
  patterns named in syntax files. Scanning every line as an expression first,
  to tell its kind from those tokens, would read most lines twice, two ways.
  Matchers that need what a line says read its tokens (`lexLine`: an import,
  a return line), and everything after the kind reads the node's tokens.
  Decided with Emily, over two others: an expression scan of every line
  first (each read twice, the first reading wrong for all but calculations),
  and a first scan of a line's leading tokens only, kept in the tree (step
  6c). The two readings, the matchers' and the tokens', are kept agreeing by
  `tree/lineKinds.test.ts`: over the corpus, cut short too, each line has the
  tokens its kind is read by, every opener of a block ended by a brace ends
  with its `{`, and no other line has a heading's `#`s, a `>`, a block's name
  or its braces.
- **A line is read alone** (2026-12-10, step 3e-ii): a string, a species
  and a vector are each written on one line (one a line leaves open is a
  stray character, a later line doesn't close it); a continued line is read
  from what's before it only, the parser's state carried as a few parts
  (`carriedParts`), not text; whether `<` opens a vector is still read from
  the text around it (`vectorEnd`), so `<<` and `>>` stay atoms of their own.
- **A paragraph is read whole; a label stays on one line** (2026-12-11,
  step 4b, measured). Pairs whose opener is the closer's own character (`*`,
  `$`, `"`) can't tell from the character which end it is, and those that
  switch the scanner's mode (`$`, `"`, `{{`) make the next line's atoms depend
  on whether one was left open. Tried on two-line cases:
  - A `@text` paragraph read whole, its line breaks kept as tokens, reads
    emphasis, links, inline maths and values over its lines as today's
    reading (its lines joined) does, in every case (emphasis over lines, bold
    with italic inside, `2*x` then `*this*`, a stray `*`, `$a +` ⏎ `b$`, a
    link's text over lines, emphasis around maths). Read a line at a time,
    forward only, emphasis and links can't be told (whether a `*` opens
    depends on a later one), so a paragraph is read whole: a few lines, read
    again as one is edited.
  - A label being typed, its closing `"` not yet there (the editor doesn't
    close quotes), over the corpus's 71 lines with one: if a label carried on
    to the next `"` or a blank line, 65 would change lines below (151 in all),
    and in 24 a later label's `"` would close it, turning every label after it
    inside out until it's typed; carried on only inside an open bracket, 25
    (75 lines); closed on its line, none. Without a delimiter of its own for a
    label over lines (JavaScript's backtick: a second way to write one), a
    label being typed can't be told from one meant to go on, so a label stays
    on one line, as a species and a vector do (short, and `<` is also less
    than).
  - `$5 and $10` read as maths, on one line as over two: so `\$` is a plain
    dollar, as `\*` is a plain asterisk (4b-i).
- **A module declares its parts as classes** (2026-12-10): every kind of part
  (token, node, line, member, block, setting, unit, …) is a class, and a module
  lists instances of them in `parts()` (Declaring a module's parts). Tokens
  themselves stay plain `{ t, text }`: a `TokenKind` describes and answers for
  its tokens, never builds them. How a line is scanned (quotes, comments,
  brackets) stays the core's: a kind's `read` runs inside the lexer, on what
  the scanner gives it.

## Open questions

- **Existing parsers: to talk over, not yet to implement** (2026-12-10). A
  first look (from what's known of each, without a spike) found none that
  could replace ours outright: the fast, incremental, error-tolerant ones
  (Lezer, tree-sitter) compile their grammars ahead of time, so modules
  couldn't add rules as they're installed; the ones that take grammars at
  runtime lack error recovery (Ohm) or incremental reading and a lossless tree
  (Chevrotain); and each would still need converting to our plain, owned
  tree, while parsing is the smaller part of these steps. Worth discussing:
  - **Lezer for the editor:** CodeMirror takes a custom `Parser`, so our tree
    could be handed to it as a Lezer `Tree`, replacing `StreamLanguage` in
    `src/editor/language.ts` (which lexes the text again by its own rules);
    highlighting, folding and bracket matching would then come from the tree
    the engine reads. Natural after step 4.
  - **Ideas to borrow, not code:** Chevrotain's lexer modes (step 2),
    Ohm's grammar inheritance and its meaning kept apart from its grammar
    (step 6), Lezer's `parseMixed` for one language inside another (step 4c),
    rust-analyzer's red/green tree for a parent's context on demand (the
    walker, after step 3).
  - **A spike, if evidence is wanted:** Chevrotain and Lezer each reading
    expressions from the golden corpus, compared on exact text, half-typed
    lines and a module's extension.

## Steps

Each step is behaviour-neutral unless it says otherwise: the golden tests prove
outputs unchanged, a step that swaps one way of reading for another runs both
side by side over the whole suite first, and we check in between steps.

Steps 1 (token properties, one traversal, owners' prefixes), 2 (one
scanner for quotes, comments and brackets), 3 (the lexer split into
scanner and parser) and 6 (a module's parts as classes, answering by kind,
in its parts 6a to 6d-iv) are done: see `CHANGELOG.md`, "Tokens and the
tree". The module hooks still asked with text move in steps 7a, 7c and 8,
each as it says.

- [ ] `[low]` **Decide after step 3: one walker over nodes and tokens.** Seven
      walkers over the tree carry something down or count positions their own
      way: `format.ts`'s spacing (`inValue`), the editor's `piecesOf` (`call`,
      `head`), `problems.ts` (stops at the first problem), `uncertainty.ts` and
      series' `tableText.ts` (find nodes, don't look inside), `references/text.ts`
      and `gotoDefinition.ts` (offsets). One `walk(parts, { enter(node, at,
      context) → skip | context, token(token, at, context) })` could serve them
      all, with one way of counting positions; a short recursion is often
      clearer, though, and step 3 changes the nodes they walk. A context on
      `tokensOf` alone would serve two, too few to earn it.
- [ ] `[high]` **4. Line kinds, prose markup and values from tokens.**
      - (4b, prose markup as tokens and nodes, is done, in its parts 4b-i to
        4b-iv-d: see `CHANGELOG.md`; blocks carrying segments moved to 4c.)
      - 4c. Values by context (principle 7), in parts (4c-i, filling values
        in text from the tree's value nodes, 4c-ii, values in inline maths
        and in labels in quotes, 4c-iii, the editor's value being typed
        from the tree, 4c-iv-a, blocks carrying their text and titles as
        segments, 4c-iv-b, the segments made from the text's nodes, 4c-iv-c,
        notes carried as segments, and 4c-iv-d, one way for a module to fill
        its tokens in text, are done: see `CHANGELOG.md`).
      - (4e, builtins written bare, is done, in its parts 4e-i to 4e-iv: see
        `CHANGELOG.md`.)
      - (4d, the editor's hovers and suggestions from the tree, is done: see
        `CHANGELOG.md`. A braced name being typed, `{dietz` (`BRACED_SO_FAR`),
        is chemistry's syntax, in prose too, so its suggestions are its kind's
        to give: step 6.)
- [ ] `[high]` **7. The tree in, the tree out** (taking in what was left of
      "The syntax tree and semantic layer" and "The text-splitting helpers on
      nodes", from `TODO.md`), in parts:
      - 7a. Done (7a-i to 7a-x, see `CHANGELOG.md`): a rewrite API, and the
        engine's steps pass parts, not `line.text`. What it left, text the
        engine is still given, goes with 7b.
      - 7b. Done (7b-i to 7b-iii, see `CHANGELOG.md`): text read again is
        given parts instead. A line is lexed once; its steps, a series'
        values, its rule, a table's and a plot's columns pass parts. What
        stays text, decided: the lines the engine makes to be read, the one
        way a line comes in, and what's handed to the maths library to work
        out, till 7c; a line the tree reads with an error in it keeps its
        text's dots (`expandLineDots`); a range's numbers, `0:2.0:0.1 s`,
        are read by `RANGE_PART` till step 8.
      - 7c. The working, sig figs, uncertainty and LaTeX walk our nodes; the
        maths adapter builds the library's nodes directly, so each traces back
        to one of ours. The library may change: what's built is said by what
        it means (`buildExpr` in the adapter's interface, the sheet's own
        operators), the walk over our nodes is the core's, and only the
        adapter knows the library's nodes. In steps:
        - 7c-i. Done (see `CHANGELOG.md`): expressions are built from their
          parts (core/builder.ts), each kind's builder, a module's for its
          kinds (a vector, a species); `1 to ${conversion}` in solve.ts is
          gone (`ModuleHost.conversionUnit`). What the tree can't build is
          still read by the library from the writers' text: an error the tree
          read (`missing`, `error` nodes), an open range (`t[2:]`), an object
          (`{}`) and a member left (`A. Student`). MathScribe's own `pm` and
          `delta` where they'd reach the library (which misread them silently:
          `pm` as picometres, `<(1 pm 0.1), 2> m` was ⟨0.1 µm², 2 m⟩) now each
          give a message of their own, saying where they can be written
          (decided with Emily: an error, for now).
        - 7c-ii. Done (see `CHANGELOG.md`): a number the builder makes
          carries its typed form (the adapter's `typedNumber`, kept through
          `transform` and `copyExpr`); sig figs, the working, `@solve` and
          chemistry's exact counts read it from the node, and the value-keyed
          `Map<number, string>` (`typedNumbers`, the `literals` parameters)
          is gone. Left for the closing paragraph: a species' exact count
          asked of its part's kind, not of the library's unit.
        - 7c-iii. Merged into 7c-iv (decided with Emily): by the time the
          working sees `r.H2O.m` or `t[3]` they're inside names, many reach
          it with no part at all (substitutions, function bodies, lines the
          engine makes), and what a name is depends on what declared it
          (`t.avg` is a statistic because t is a series), so names are
          typeset by what made them, not by their parts.
        - 7c-iv. Hidden names stop carrying meaning: what's asked of one
          (scope, aggregates, the editor's suggestions, the sheet index) is
          asked of what declared it, and the nine `parse…Name` functions go.
          - 7c-iv-i. Done (see `CHANGELOG.md`): every inside name is kept
            with what it is as it's made (names.ts's `MADE`, `NAME_KIND`),
            and the `parse…Name` functions, `whereOf`, `mayBeSlice` and
            `typedName`'s built-ins answer from that, their regexes gone; a
            member's member made member by member (`memberPath`), a named
            import's rows a member's rows; the editor and the sheet index ask
            a member's path (`pathWithin`), a plot what's in it (`isWithin`).
          - 7c-iv-ii. Done (see `CHANGELOG.md`): a member is kept with its
            path, each member picked in turn (`[H2O, m]`, not `H2O__m`), and
            `memberTex` (core/tex.ts), the modules' `memberTex` hook and
            `MadeByCall.memberTex` are given it; madeMembers' message, a
            plot's clashing series (`run1.x` → `run1_x`, `flatName`) and its
            graph's names, a series' row by row name and `unworkedKey` ask the
            record. Left as they are: the `@` tree's keys (builtins.ts,
            builtinCalls.ts), its own vocabulary of paths joined; and a plain
            name's row subscript (`T_i`, calculator.ts, workingTex.ts), which
            only checks a `_` isn't half of `__`.
          - 7c-iv-iii. Done (see `CHANGELOG.md`): the `parse…Name`
            functions are gone; what a name is, is asked of its record
            (`nameMade`, `nameAs(name, NAME_KIND.row)`), with what's worked
            out from it named for what it is (`statisticOf`, `memberOf`,
            `pathWithin`, `isWithin`, `isSliceName`), and `symbolTex`
            typesets a made name in one switch on its kind.
        - 7c-v. Done (see `CHANGELOG.md`): a quantity of a species,
          `2 mol {H2O}`, says it's an exact count by its part's kind: the
          unit chemistry builds for it carries a mark (`SPECIES_UNIT`, one of
          the adapter's `exprMark`s, kept as `typedNumber` is), and
          `isExactCount` asks the mark, not the library's unit's text. 7c is
          done.
- [ ] `[low]` **8. One reader per small language.** Names (base, subscript,
      Greek), numbers (digits, decimals, exponent, for sig figs), units, and
      chemistry's formula node. A name's subscript and member, and a label
      unit, are then asked of their node's kind, not as text (from 6d:
      `subscriptTex`, `nameSubscriptTex`, `memberTex`, `isLabelUnit`,
      `labelUnitTex`, which the engine asks with text till then; with
      `readableMessage` and `unitMismatchNote`, which write species' units).
      The line's settings and the sheet's species names are then handed to
      chemistry's typesetting where it's asked, the unit's node carrying the
      sheet, so `beginLine`, `useLineSettings` and `endLine` go, with the
      globals they set (`setSpeciesNames`, `showSpeciesOnLine` in
      chemistry/chemistry.ts): what was 6d-iii. The unit regexes in `tex.ts` and chemistry's
      formula regexes go. Units are read from parts, never from the maths
      library's text (`kg*m/s^2`, `(J)/(mol K)`, `mol*molEDTA`), so a change of
      library touches only the adapter:
      - where there's a quantity, its `unitParts` (name, prefix, power);
      - where there's only text (a unit as typed, `to km/h`), its unit node,
        or the library reading it into parts (an interface function such as
        `unitPartsOf(text)`), with what's missing added to the interface (a
        part's place above or below the line, a label unit);
      - typeset from parts: `unitTex` and `splitUnit` (core/tex.ts), the
        plot's unit as plain text (series/plotGraph.ts), a unit's names split
        out for species (chemistry/species.ts), how `readUnit` joins a unit's
        pieces (core/literals.ts), and counting a unit's names
        (core/normalise.ts). These are the 39 cases left in
        `src/lib/literals.test.ts`'s `KNOWN`; each file comes off it as it's
        done, the golden tests and the visual check proving it.
      In steps:
      - 8a. Done (see `CHANGELOG.md`): units typeset from their parts. The
        adapter reads a unit's text into parts (`unitPartsOf`, leaving the
        library's remembered units as they were); `unitTex`, `splitUnit`
        (`unitSides`, `unitPartsTex`), the plot's plain-text unit, species'
        `withoutSpeciesUnits` and normalise's count of a unit's names work on
        them, so `KNOWN` is empty.
      - 8b. Done (see `CHANGELOG.md`): a unit as typed is read into its parts
        (`readUnit`: each unit's name and power, a group's power on each unit
        in it), which the adapter writes for itself (`unitWritten`); a unit or
        value in a message is written from its parts (core/unitWords.ts), a
        label unit as its module names it (`EngineModule.labelUnitText`), so
        the `readableMessage` hook and chemistry's regex for its inside names
        are gone; a plot's axis names a species by its formula.
      - 8c. Done (see `CHANGELOG.md`): a name is read by one reader
        (`syntax/nameParts.ts`: `readName` for its base and subscripts,
        `namePieces` for its typed Greek letters), which equations and plots
        typeset from.
      - 8d. Done (see `CHANGELOG.md`): a number is read by one reader
        (`syntax/numberParts.ts`: `readNumber` for its sign, whole digits,
        fraction and power of ten), which counting its figures, its last
        place and its decimals asks.
      - 8e. Done (see `CHANGELOG.md`): a formula is read by one reader
        (chemistry/formula.ts: `readFormula` for the species it is, its
        charge, atoms and member name; `readTerm` for a coefficient before
        it), which substances, reactions and species' names ask.
      - 8f. Done (see `CHANGELOG.md`): a label unit is declared with what it
        labels (`UnitDeclaration.label`, a `LabelUnit` that typesets and
        names itself: chemistry's `SpeciesLabel`), so the `isLabelUnit`,
        `labelUnitTex` and `labelUnitText` hooks go; a name's subscript is a
        formula if it reads as one (`isNameFormula` on `readFormula`). Left:
        the line's settings and the sheet's species names handed to
        chemistry's typesetting where it's asked, so `beginLine`,
        `useLineSettings`, `endLine` and their globals go.
- [ ] `[low]` **Later: the exports' LaTeX as a tree.** The exports build LaTeX
      as strings and inspect it by regex (`products.ts`'s edges, `brackets.ts`);
      the same principles, applied to output.
