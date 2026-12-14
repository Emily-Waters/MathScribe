# Completed To-Dos & Resolution Log

Archived completed items and their resolution notes from `TODO.md` so the
active task list stays lean while preserving the full paper trail.

## Performance

Finished steps from `PERFORMANCE.md`, each with its timings before and after.

- [x] **1. One command for the timings** (2026-12-13, from `PERFORMANCE.md`):
      The four sheets timed warm and cold, with hidden lines counted and an
      edit at the top, the middle and the end of each, written as a table
      (`npm run perf`), with a CPU profile on request. From the scratch
      harness used for the numbers above.
      Resolved: `performance/` holds ten benchmark sheets, each stressing
      something different (a long chemistry report with its author's details
      taken out, long series, plain calculations, uncertainty, prose,
      functions and vectors, stoichiometry, and frozen copies of `visual/`'s
      three), and `npm run perf` (`performance/bench.check.ts`, its own vitest
      config and `tsconfig.performance.json`) times each cold, warm and after an
      edit near its top, middle and end, counts its problems (and checks an
      edit adds none), fingerprints its whole output, saves a run by name in
      `performance/out/` and compares it with another, and profiles on request.
      Hidden lines aren't counted (the engine has no way to say, short of
      instrumenting it). The `baseline` is in `PERFORMANCE.md`; making it found
      that `visual/titration.txt` and `visual/pendulum.txt` still used
      `@layout.titlepage` and `@layout.hidden`, read no more, so they were full
      of errors and the timings taken of them before were of something else
      (fixed there too), and two costs not seen before: a series' members
      listed again on every lookup (`series`, 2.6 s) and derivatives
      worked out again each run (`uncertainty`), now steps 2 and 7.
- [x] **2. A series' members kept** (2026-12-13, from `PERFORMANCE.md`): A
      series' members, in order, kept until a member of it is stored or
      forgotten (or a level it's in ends), instead of found and sorted for each
      member looked up; a slice's rows from them, kept the same way. Expected:
      `series` from ≈ 2.6 s to well under 0.5 s, titration ≈ 45 ms less.
      Resolved: every scope of a Calculator shares a count of each series'
      changes (`Scope.seriesChanges`: a member stored, again too, or forgotten,
      or the series hidden by a function's parameter), and
      `SeriesAggregates` keeps each scope's series' members and rows with the
      count they were found at, finding them again only once it's moved; a
      slice's members are kept with the rows they were taken from
      (`Views.slices`). The rows a module is given are read-only
      (`ModuleHost.seriesRows`, `Aggregate.members`). `npm run perf` against
      the baseline: every output the same; `series` 2611 → 941 ms (−64%),
      `titration` 454 → 382 ms (−16%), the rest within noise. Not under 0.5 s:
      what's left is each row worked out as a whole line (step 10).
- [x] **3. Work kept between runs, by what it read** (2026-12-13, from
      `PERFORMANCE.md`): A core hook on `ModuleHost`: a module hands it a piece
      of work (a reaction's members); the first time, the work runs and the
      hook records what it read (each name and the record it held, each
      setting) and what it stored; on a later run, if every read gives the
      same, what it stored is stored again without working it out. A module's
      own state it reads (chemistry's species names) is declared to the hook.
      Used first for reactions and substances, whose work carries no
      uncertainty. With the check mode (principle 3). Expected: the alum sheet
      ≈ 375 → 60 ms an edit, unless the edit is to a reaction (≈ 30 ms more).
      Resolved: `ModuleHost.keep(key, work)` (`engine/core/kept.ts`). While
      the work runs, the Calculator's scopes are watched (`Scope.startWatching`,
      a `Recording`): each name read, with its record as a key (`variableKey`:
      its value by the library's `valueKey`, sig figs, notation, look, label,
      definition…), each series' members read (`SeriesAggregates`), and each
      variable stored at the line's level. It's kept under the module's key,
      how the line is worked out (`modeKey`: options, line steps, settings,
      series' display names) and every module's `EngineModule.keptState()`
      (a no-op default; chemistry's is its species names); on a later run,
      while every read gives the same record, the same variables are stored
      again and the work's answer given back. Work is done as it was, and not
      kept, when it has an uncertainty or reads or stores a function, forgets
      a name, lists every name, or changes anything else that lasts (sources,
      views, the sheet's constants, series names, lines left unworked), and
      when it's inside other kept work, a function call or a trace. Up to
      5,000 kept, least recently used out first. `KEPT_CHECK=1` (the tests'
      setup, `npm run perf`) works each out again and throws where it differs
      from what was kept: none, over the suite and every benchmark sheet.
      Chemistry hands it a reaction's members (`reaction.ts`), a substance's
      amount and members (`substance.ts`) and a reaction's amounts, excesses
      and yields (`amounts.ts`), each keyed by what its lines are written
      from. Anything a future module works out the same way (hidden lines from
      what's in scope) is kept by handing it to `host.keep`, with nothing in
      the core to change (principle 8). `npm run perf` against step 2, every
      output the same: `alum` 383 → 49 ms (−87%), `stoichiometry` 540 → 55 ms
      (−90%), `showcase` 140 → 65 ms (−54%), `titration` 382 → 295 ms (−23%),
      the rest within noise (checked again over 9 runs). Cold is unchanged
      (the first run does the work).
- [x] **4. Resume after the first changed line** (2026-12-13, from
      `PERFORMANCE.md`): The engine keeps snapshots of its state (the
      Calculator's variables, scopes, views, series names, sources and
      settings; each module's own, through a snapshot hook with a no-op
      default) as it works down the sheet; after an edit, the lines are
      compared with the last run's, and work resumes from the snapshot above
      the first that changed, with the results above it kept. Answers the open
      questions on looking ahead and how often to snapshot first. Expected:
      typing near the end of any sheet costs only the lines below it.
      Resolved: a reading paused rather than a snapshot copied (PERFORMANCE.md,
      Decisions). `SheetSession` (`src/lib/sheet/document.ts`) evaluates the
      app's sheet: after each evaluation, while the page is idle
      (`useWhileIdle`, a slice at a time: `EVALUATION.idleMarginMs`,
      `idleSliceMs`), it reads the sheet again down to the item at the top the
      edit was in and pauses (`SheetReader.readUpTo`); the next evaluation
      continues that reading with the new text (`continueWith`, `end`) if
      nothing is open there, every item read is in it as it was, and what's
      read ahead of the lines is too (`NodeReader.readsAhead`, a no-op
      default: `@constants { }`, `@c:4`, species, the references list;
      sheet-wide blocks kept by the line they start on, not by item).
      Otherwise, as before, from the top. So all that's worked out above the
      edit, the core's, each module's and the reader's, is kept with nothing
      copied, and a future module or reader takes part with nothing to add
      (principle 8), unless it reads ahead. With `keptCheck` on, a continued
      reading is checked against the sheet read from the top;
      `session.test.ts` types into every sheet of the corpus (a line put in,
      changed, a line of the sheet changed, taken out; paused partway too) and
      compares each with the sheet read from the top; `npm run perf` does its
      edits through a session and checks the last against it. Against step 3,
      every output the same: an edit near the end 0.5 to 3.7 ms on every sheet
      (`alum` 42.3 → 2.3, `titration` 285 → 2.0, `series` 988 → 3.7);
      near the middle 24 to 75% less (`series` 959 → 244, `showcase` 62 →
      18); near the top, and warm, unchanged. What's done while idle after an
      edit near the end is about a whole reading (`idle`: `alum` 40 ms,
      `series` 990 ms), a slice at a time; step 5 takes it off the page.
- [x] **5. Worked out in a Web Worker** (2026-12-14, from `PERFORMANCE.md`):
      The engine and its modules run in a worker, so typing never waits,
      however long a sheet takes. Results cross to the page as plain data (a
      variable's LaTeX is worked out lazily today, through a getter), and the
      25 ms / 150 ms timing (`EVALUATION`) is rethought for work that no
      longer blocks. After steps 2 to 4, so what's shown still catches up
      quickly.
      Resolved: the app's sheet is worked out in `src/sheetWorker.ts`, whose
      work is `SheetWork` (`lib/sheet/worker.ts`, tested in node with what's
      waiting in a list: `worker.test.ts`). The page asks on every change
      (`useSheetWorker`); the worker works out the latest it's asked for,
      passing over those in between, answers with the blocks (plain data,
      ≈ 1 ms to clone) and then, unless another's waiting, the variables with
      their LaTeX worked out (1 to 34 ms on the benchmark's sheets, off the
      page); between requests it reads ahead for the next (step 4's
      `SheetSession.prepare`) in 8 ms slices, a request coming meanwhile
      answered first. An answer for another file than the one shown is never
      taken for it. `EVALUATION`, `useSettled` (waiting for a pause in typing)
      and step 4's `useWhileIdle` went: nothing on the page waits for the
      sheet. For the worker to load nothing of the page, a module's page is
      apart from its class (PERFORMANCE.md, Decisions): `BlockKind` and
      `FigureKind` lost their `view` and `EngineModule` its
      `editorExtensions`; a module's views and editor extensions are its
      `ModulePage`, the default export of its folder's `page.ts`
      (`components/modulePages.ts`), found by `modules/pages.ts` (loaded by
      `main.tsx` and the tests' setup, not the worker), with the module API's
      page side in `lib/pluginPage.ts` (`Tex`, `Title`, `BlockMessages`,
      output panels, popovers, `Extension`), out of `plugin.ts`; series' and
      references' pages; `boundaries.test.ts` checks the worker reaches no
      `.tsx`, styles, `components/` or `editor/`. Checked in headless Chrome
      over its debugging protocol, built and with the dev server: the sample,
      a table, a plot and a references list drawn, their ⚙ menus in the
      editor; typing 19 keys 120 ms apart at the end of `series` (≈ 1 s to
      work out) and `alum`, and at the top of `series`, every key reached the
      screen within 37 ms, with no task over 50 ms on the page but one of
      55 ms (drawing the whole output again, at the top of `series`: the
      browser's side, an open question). `npm run perf` times the engine
      alone, so is unchanged.
- [x] **6. Setting an amount without working every member out again**
      (2026-12-13, from `PERFORMANCE.md`): `r.X.m = …` (`amounts.ts`) works
      out every member of every species again. Either step 3's hook (its reads
      include the amount set) or members worked out on first use; decided once
      step 3 is measured.
      Resolved: by step 3's hook: a reaction's amounts are kept by its species,
      what's limiting, what's set (by what, and its held name) and which yields
      are, and read the amount set, so they're worked out again only when it,
      or what it follows from, changes (`stoichiometry` −90%, above).
- [x] **7. A formula's derivatives kept** (2026-12-14, from `PERFORMANCE.md`):
      The partial derivatives `delta X =` shows, kept by the formula and the
      name (a parsed formula is the same object for the same text: the adapter
      keeps it), so each is worked out once, not every run. Expected:
      `uncertainty` ≈ 50 ms less.
      Resolved: in the maths adapter, for all algebra, not only an
      uncertainty's: `derivative` and `simplify` (with the library's own
      rules) keep what they give, or what they threw, by what was asked, the
      expression's shape (`exprShape`, so the same formula however it was
      built) and the name, emptied when a function or unit is added (as
      compiled expressions are). So `@solve`'s and anything later that does
      algebra gets it too. It's an `Lru` (`src/lib/lru.ts`), the bounded,
      least recently used cache every lasting cache is to be (principle 7;
      step 8 moves the rest to it), whose `getOrMake` takes how two values are
      compared and, under `KEPT_CHECK=1` (`cacheCheck`, the same switch as
      kept work's), works each out again and checks it. `npm run perf`, every
      output the same: `uncertainty` 118 → 39 ms warm, 89 → 23 ms after an
      edit in the middle; `functions` (its solves) 88 → 73 ms.
- [x] **11. Work that calls the sheet's own functions kept** (2026-12-14,
      from `PERFORMANCE.md`): Step 3 keeps nothing that reads a function, so a
      `@graph` of `f(x)` is sampled again on every run: in `graphs`, its three
      such graphs are 10, 20 and 43 ms of its 83 warm. A function read kept
      by its definition (its text and the names it reads, as step 3 keeps a
      variable's record), so everything that calls one is kept alike.
      Expected: `graphs` warm ≈ 83 → 10 ms.
      Resolved: a function can have a key (`keyFunction`, kept.ts): text
      that's the same exactly when what it works out is. A one-line sheet
      function's is everything kept about it but where it was defined, with
      its formula as compiled (its `@name`s written out); what a call reads,
      the names its formula uses, is read through the scopes, so recorded as
      the work's other reads are. Work that reads a function with a key is
      kept by it; one without (a function's block, read again by the reader
      at each call; a module's) rules it out, as before; work that stores a
      function is never kept (the function is its run's own). Two things
      made exact for it: a name the work set is its own only in the scope it
      set it in and those inside it (a function's parameter `a`, set in its
      call, no longer hides the sheet's `a` read after: `Recording.read` is
      told the scope), and a name read where the work's scope isn't around
      it (a call reading where its function was defined) is kept only if the
      work's scope finds the same there (`Scope.unwatched`). Any module's work
      handed to `host.keep` gets it. `npm run perf`, every output the same:
      `graphs` 90 → 6 ms warm, 84 → 3 ms after an edit in the middle;
      `KEPT_CHECK=1` over the whole suite passes.
- [x] **9. Later, if needed: single lines reused below an edit** (2026-12-14,
      from `PERFORMANCE.md`): Step 3's hook for every line, so a change to one
      value works out only the lines that use it. Needs uncertainty sources
      named in a stable way (by the line that makes them), not numbered in
      order.
      Resolved: every line of the sheet is worked out through `keep`, keyed
      by its text and how it's shown, and kept by what it read as a module's
      work is. Sources of uncertainty are named by the work that made them
      (`newSource`: a hash of its key, `sourceName`, and a count within it; a
      series' mean by the series), so a line kept gives the sources it gave.
      What a line does that lasts besides storing is either recorded and
      done again (the names it forgot; the host's effects, `Calculator.apply`:
      a series' view, its views cleared, its name) or rules it out: a line is
      kept only if every step that worked it out says it can be
      (`LineStep.keepable`, false unless said: the core's, series', graph's
      and solve's say so; chemistry's, which change its registries as they
      read, don't yet). What else lasts is compared before a line is kept:
      the sheet's constants and names' templates (`keptState`, by version)
      and each module's `keptState` (chemistry's now its substances and
      reactions). Work inside work is recorded for both (a module's `keep`
      inside a line), so a line kept whole holds the reads of what it kept
      inside. Each record's key is made once (`variableKey`, a WeakMap), so
      recording costs little. `src/lib/sheet/kept.test.ts` edits every
      benchmark and visual sheet and the corpus in four places (a digit, a
      line put in, taken out, put back and changed) and checks each against
      `KEPT_CHECK`. `npm run perf` against step 7, every output the same
      (warm / after an edit in the middle, ms): series 980 → 31 / 242 → 17,
      titration 305 → 25 / 280 → 19, pendulum 78 → 15 / 45 → 10, uncertainty
      39 → 3 / 23 → 1.6, problems 48 → 3.5 / 24 → 1.8, functions 73 → 36 /
      27 → 4.6, showcase 65 → 30 / 18 → 4.5, prose 16 → 7 / 9.5 → 4.9, alum
      49 → 37 / 16 → 12, stoichiometry 54 → 48 / 38 → 37; cold ≈ 5 to 12%
      slower (recording every line), which the first load can bear.
      Then, from a profile of what a warm run still works out: chemistry's
      steps keep too (a reaction's amounts set are in its `keptState`, so a
      line that sets one is done, and one after it kept by them); a line
      reading through a lookup it made itself (`early = V[t < 1 s]`) reads
      the variable that is (it missed on every run before); a call's lookup,
      a parameter given a series, is read as the caller's variable, and its
      members aren't checked as a series of the sheet's; a function's block
      has a key (its lines as written, and where), so work calling it is
      kept; a read where the work's scope isn't around it (a call reading
      where its function was defined) is kept as read so many scopes up, and
      a function's read says how far up it was defined, so a line kept at the
      top isn't reused inside a `@scope` block whose names differ; and a line
      is kept apart for each display (a call's card is hidden with it).
      `kept.test.ts` edits short sheets of each at every line. `npm run perf`
      against the run before, every output the same (warm): functions 36 →
      8 ms, series 31 → 19, titration 25 → 18, showcase 30 → 24 (the machine
      ran ≈ 20% slower this time, cold).
      Then, a module's changes to what it holds redone: a module changes what
      its `keptState` says only through the host (`ModuleHost.change`), which
      gives the change to its `redo` now and again when work that made it is
      kept, so a line that defines a substance or reaction, or sets an amount,
      is kept too (chemistry's changes: `changes.ts`); a line changing what a
      module holds another way isn't, and `KEPT_CHECK` compares what every
      module holds after. Something a call makes for a member read straight
      off it (`@chem.substance({H2O}).M`) is named by the work it's made in, as
      a source of uncertainty is (`madeName`), not counted from the top, so a
      line after a kept one names it the same. `npm run perf`, every output
      the same (warm): stoichiometry 63 → 6 ms, alum 42 → 20, showcase 24 →
      12, titration 19 → 12.
- [x] **Input lag on a long chemistry sheet** (2026-12-13; after the
      tokens refactor, `TOKENS.md`, is done). A lab report of 12 reactions and
      8 substances (the alum synthesis) takes ≈ 385 ms to work out, so once
      typing pauses the editor freezes for ≈ 0.4 s (an evaluation over 25 ms
      waits for a 150 ms pause, then runs on the main thread: `EVALUATION`,
      src/config.ts). Measured: KaTeX for every equation ≈ 28 ms, reading and
      formatting ≈ 3 ms, the sheet index ≈ 2 ms; ≈ 80% is chemistry working
      out every member of every species up front, each as a hidden line
      through the whole engine (`reaction.ts` `define`, `substance.ts`
      `definitions`, `amounts.ts` defaults: 576 of the sheet's 695 hidden
      lines from its reactions, 22 for each appearance of alum), when the
      sheet uses a few (`r.KAlSO4212H2O`, `r.Al`). Showing no working for
      them barely helps (≈ 340 ms): it's working them out. The plan, with
      what's measured and cached, is `PERFORMANCE.md` (its steps 2 to 4 for
      this sheet). (Done already: the adapter reads each unit's text once,
      `unitPartsOf`, which had cost ≈ 20 ms a run.)
      Resolved: by `PERFORMANCE.md`'s steps 3 to 5 (above): the alum sheet's
      reactions are kept between runs (step 3: an edit ≈ 49 ms, from ≈ 385),
      an edit is worked out from above it (step 4: ≈ 2 ms near the end), and
      the sheet is worked out in a Web Worker (step 5), so the editor never
      freezes, wherever the edit is.

## Tokens and the tree

Finished steps from `TOKENS.md`, and items from `TODO.md` taken into it.

- [x] **1. Token properties and one traversal** (2026-12-10, from `TOKENS.md`):
      Declare each kind's category and brackets in the registry; `isLayout`,
      `bracketOf`, `ownerOf` and one `placedTokens` view. Replace the 13 layout
      sets, the 6 flatteners (`placedTokens` ×3, `placed`, `lineTokens`,
      `tokensIn`) and the bracket tests on tokens. Modules' kinds renamed with
      their prefix (`chem.species`), which the registry then requires (the
      schema's version goes up). Refactor only: outputs unchanged.
  Resolved (2026-12-10), in two parts. 1a: each kind of token is declared with
  its category (`TOKEN_CATEGORY`, `TokenKindSpec`; modules' too), and
  `tree/tokens.ts` reads tokens by it: `isLayout`, `isLayoutKind`,
  `saidParts`, `tokensOf` (each token with where it is, its parent node and
  its index there) and `tokensIn`, through `plugin.ts` for modules. Gone: 14
  layout sets (one more in chemistry's `adopt.ts`, and the expression tests'),
  the walkers in `topLevel.ts`, `statements.ts`, `calculator.ts` and
  chemistry's `reaction.ts`, and four copies of a statement's tokens placed in
  the sheet (`sheetTokens`, for the series' `memberLabels.ts`, `tableText.ts`
  and `tidy.ts`); `lineTokens` is built on `tokensOf`. 1b: each module has an
  id (`EngineModule.id`: `chem`, `formula`, `references`, `series`, `solve`,
  `vectors`), which owns what it declares; its kinds are named with it through
  `ownedKinds` (`chem.species`, `series.table`, `formula.block`), and the
  registry refuses a kind named for another owner, as installing refuses a
  module whose id is taken. `ownerOf` and `isCoreKind` read a kind's owner from
  its name, replacing four `CORE_TOKENS` sets (expressions.ts, series.ts,
  tidy.ts, the expression tests). `bracketOf` (with `opensBracketPart`,
  `closesBracketPart`) answers whether a token is a bracket, by its text among
  the delimiters until step 3: `topLevel.ts`, `tuples.ts`, `format.ts`'s
  matching of a bracket's kind and the editor's colouring use it. The schema is
  `mathscribe/3` (`public/schema/mathscribe-3.schema.json`), with no migration.
  Kept, on purpose: `lines.ts`'s `AFTER_SAID` (what follows a statement on its
  line: structure, not layout), `format.ts`'s spacing walker (it needs an
  ancestor, not just the parent: see "one walker" in `TOKENS.md`), and the
  lexer's `opensBracket`/`closesBracket` (only the brackets that carry a line
  on). The whole suite and the golden tests pass unchanged.

- [x] **2. One scanner for quotes, comments and brackets** (2026-12-10, from
      `TOKENS.md`): Replace `noteStart`, the lexer's `closingBracket`,
      `settingParts`, `listOpening` and `vectorEnd` with reading of tokens.
      Behaviour changes only for an escaped quote: fixes `x = "a\"b // c"  //
      note` (note cut inside the string) and `f("a\")", 2)` (the call ending at
      the escaped quote).
  Resolved: `src/lib/syntax/scan.ts` scans a text once (cached by its text,
  as the lexer's expressions are) for its strings, its note and which bracket
  closes which, and every one of those readers asks it: a line's note
  (`readNoted`), a call's `)` (`closingBracket`), settings' commas
  (`settingParts`), a series' `[` (`listOpening`: `scan(text).opening`) and a
  vector's `>` (`vectorEnd`, `vectorPending`, now skipping strings). A string
  is one pattern, `stringAt` (`STRING_ESCAPE` named in punctuation.ts), which
  the lexer's string rule reads by too. Each kind of bracket pairs with its
  own, as the call's and the series' readers did. Run side by side over the
  whole suite first (~390,000 readings): the golden tests unchanged; the
  differences were the two escaped quotes (now fixed, with tests in
  `scan.test.ts`) and a `"` that nothing closes, in the fuzzed and source-file
  expressions. Such a quote had been a string to the line's end for the
  note's, the settings' and the series' readers, but a stray character for the
  lexer; it's now a stray character for all of them, so `x = "a  // b` has a
  note (decided in `TOKENS.md`). The scanner works on text, not yet tokens:
  step 3 makes its strings, notes and brackets the scanner's tokens.

- [x] **3a. Calls and open calls made by the parser** (2026-12-10, from
      `TOKENS.md`, step 3: the lexer split into scanner and parser).
  Resolved: the lexer's rules no longer make calls. A name or an `@` name
  before a `(` is read as a token on its own, and the `(`, the arguments and
  the `)` as tokens; `withCalls` (lexer.ts) then makes each call a node from
  its tokens, pairing the round brackets among them: a `call`, or an
  `openCall` running to the end when nothing closes its `(`. While a call's
  arguments are read, the rules are still told whose they are, where they end
  and whether they're the name being assigned (an `OpenCall` kept as reading
  goes), which steps 3b to 3d remove. Run side by side over the whole suite
  first (72,695 expressions): the golden tests unchanged, and 8 differences,
  each a bracket inside a token or a string that the text's pairing counted
  and the tokens' doesn't: `@chem.substance({Ca(OH2})` is now a call closed
  by its own `)`, not an open call holding a stray `)` (tested in
  lexer.test.ts), and 7 lines of the source code read as expressions.

- [x] **3b. Units as nodes** (2026-12-10, from `TOKENS.md`, step 3; its
      original text: "Units as nodes; `unit` and `symbol` tokens become
      `word`; `unitRules`, `lexTail` and `carriedContext` go").
  Resolved, for units: a unit is a `unit` node of its atoms, not one `unit`
  token: its words (`word`, a new kind of token), its powers' numbers, its
  spaces and the marks between them (`J/(mol K)^2` → `J` `/` `(` `mol` `K`
  `)` `^` `2`), as the lexer reads it after a number, `to` or a name's `:`.
  The `unit` token kind is gone and the schema is `mathscribe/4`
  (`public/schema/mathscribe-4.schema.json`), with no migration. Each reader
  of a unit reads the node: the writer (a unit node's writer: as typed, or a
  conversion's `unit("…")`; `typedNumbers` leaves a unit's powers out),
  chemistry's writers, the expression reader's conversion, the formatter's
  space between a number and its unit, the editor's colouring (a unit's
  pieces coloured as one) and what's being typed (a unit kept whole), and the
  series' shared unit (`unitsIn`, `inUnit`; tidy's `wholeUnits` takes a
  unit's tokens together). Sheet tokens carry the node they're in
  (`parent`). The whole suite and the golden tests pass unchanged; a test
  shows a unit's atoms (lexer.test.ts). What's left of the step's text moved
  in `TOKENS.md`: names as `word` (3b-ii), and `unitRules`, `lexTail` and
  `carriedContext` going (3e), which needs a scanner reading without context
  (3d) first.

- [x] **3b-ii. Names as `word` tokens** (2026-12-10, from `TOKENS.md`, step 3):
      `symbol` goes, so a word is a name or a unit's by the node it's in.
      Every reader of names that walks into nodes (`expandDots`,
      `symbolsIn`, `calleesIn`, the calculator's `used`, go to definition,
      chemistry's `adopt`, the series' table text) skips a unit's words first
      (`inUnit`, `unitsIn`).
  Resolved: `TOKEN_KIND.symbol` is gone; a name is a `word`, as a unit's
  words are, and the node it's in says which. The readers of names that walk
  into nodes skip a unit's words: `lineTokens` says whether a token is a
  unit's (`symbolsIn`, `calleesIn`, `expandDots` take names only), the
  calculator's `used` and go to definition don't look into a unit, chemistry's
  `adopt` doesn't read one's words as values and its reaction sums don't take
  one's word for a reaction, and the series' table text doesn't take a unit's
  word for the name a plot is given (`p:m = @plot(…)`). The readers of a
  node's own parts needed only the new name. The schema is `mathscribe/5`
  (`public/schema/mathscribe-5.schema.json`), with no migration. The whole
  suite and the golden tests pass unchanged; a test shows a name and a
  unit's word told apart (lexer.test.ts).

- [x] **3c. `@` names as nodes** (2026-12-10, from `TOKENS.md`, step 3):
      `@` names as nodes, with their path and precision.
  Resolved: `TOKEN_KIND.builtin` is gone; an `@` name is a `builtin` node of
  its atoms: a `sigil` token (`@`, a new kind, punctuation), its names as
  `word` tokens with `.` delimiters between, and its precision, if it has one,
  as a `precision` node (`:` and a number or a word: `@c:4`, `@c:exact`).
  `builtinPath`, `builtinName` and `builtinPrecision` read one (through
  `plugin.ts` too), and `isBuiltinPart` says whether a part is one. A word in
  an `@` name isn't a name: `NOT_NAMES` (a unit, an `@` name, a precision) is
  what the readers of names skip (`isNameAt`, `lineTokens`, the calculator's
  `used`, go to definition, chemistry's `adopt` and reaction sums, the series'
  table text), and `typedNumbers` doesn't count a precision's number as a
  typed one. What reads an `@` name reads its node: what a call calls
  (`builtinCalls`, made members, `@solve`, `@chem.substance`,
  `@chem.reaction`, `@tuple` unpacking, `@table`/`@plot` lines), a sheet's
  constants (`sheetConstants`, by path and precision, not `CONSTANT_WRITTEN`
  on the text), `expandDots`, symbols and the internal-member check; the
  editor keeps one whole (its colouring, typing, parameter hints, go to
  definition). The schema is `mathscribe/6`
  (`public/schema/mathscribe-6.schema.json`), with no migration. The whole
  suite and the golden tests pass unchanged; a test shows an `@` name's atoms
  and what the helpers read from it (lexer.test.ts).

- [x] **3d. Modules' rules as scanner atoms and parser rules** (2026-12-10,
      from `TOKENS.md`, step 3): modules' rules (species, vectors' `<…>`,
      series settings) as scanner atoms and parser rules, owned by their
      modules.
  Resolved, in part (vectors' `<…>` moved to 3e): the lexer has parse rules
  (`ParseRule`, `declareParseRules`, a module's `grammar().parseRules`):
  each is given a span's parts and each call's in it, innermost first, after
  the rules have read them, and makes its nodes; the core's (calls,
  `withCalls`) are applied first, and the schema's listing has them
  (`introspect().parseRules`). Chemistry's species after a unit is a parse
  rule (`SPECIES_AFTER_UNIT`: a quantity takes the species after it), so
  `unitRules` and `declareUnitRules` are gone, and the species itself is an
  atom read without context. The series' settings after a `;` in
  `@table(…)`/`@plot(…)` are a parse rule on the call's node (one
  `series.settings` token of the text after its `;`), so the rules no longer
  know whose arguments they read (`LexState.callee` and `ReadSpan`'s callee
  are gone). `...` was already an atom. A unit after a value with what a
  quantity takes after it, which the uncertainty in brackets needs (`(2.0 pm
  0.1) mol {EDTA}`), is read by `quantityTailAt`, so the core doesn't need to
  know of species. Left for 3e, with units after a value as a parse rule's:
  vectors' `<…>` (whether `<` opens one depends on what's before it, `<<`
  and `>>` are atoms of their own, and its unit is read after it) and the
  series' unit after a list's `]`. The tree's shape is unchanged (the schema
  stays `mathscribe/6`); the whole suite and the golden tests pass
  unchanged; a test shows the parse rules, their order and `quantityTailAt`
  (lexer.test.ts).

- [x] **3e-i. Units by a parse rule** (2026-12-10, from `TOKENS.md`, step 3,
      3e: units after a value, after `to` and after a name's `:` become a
      parse rule's).
  Resolved: the lex rules read no unit, and see nothing of what was read
  before them (`LexState` is the text and the span's end: `prev` and `lhs`
  are gone). The core's first parse rule, `withUnits`, makes each unit a
  node, read from the parts' text by `unitAt` where one can start: after a
  value, with it, a quantity (a number; a module's value, declared in
  `grammar().valueKinds`: vectors' `<3.0, 4.0> N`, so the vector rule makes
  only the vector); after `to`; after a `:` on the name being assigned (a
  span's `ParseContext.lhs`, until its first `=`, kept into a call's
  brackets as before them). A unit is made of whole parts only. The series'
  unit after a list's `]` is a parse rule too (`withUnitsAfter`, which
  `plugin.ts` gives modules; `withUnit` and `unitPartsAt` leave it). Side by
  side first: units made both ways over the corpus and 60 cut-short copies
  of each sheet gave the same trees, and the whole suite passed with units
  parsed; then the lex rules' units went. The golden tests pass unchanged;
  tests show units made before calls and a list's unit (lexer.test.ts).
  Left for 3e-ii (`TOKENS.md`): a line scanned alone, with three decisions
  first.

- [x] **3e-ii. A line scanned alone** (2026-12-10, from `TOKENS.md`, step
      3): `lexTail` and `carriedContext` go, and a continued statement's
      lines are parsed together, from their atoms. Decided with Emily first:
      a `"`, a species' `{` and a vector's `<` are each written on one line;
      each line is read from what's before it only, the parser's state
      carried, not text; vectors' `<…>` are still read from the text.
  Resolved: a line carrying on a continued line is scanned alone
  (`readAtoms`: its tokens don't depend on the lines before it; a `)` that
  closes a call opened on a line before ends that call's arguments for the
  rules, as on one line), then parsed after what's carried (`readAfter`,
  `parsedAfter`), and the parts that fall on it kept. What's carried is
  parts, not text (`carriedParts`, `Frame.carried`): each open call's head,
  and what's said since the innermost one's last `,` or `;` (after an `=`
  where the name being assigned is over), so a unit on the next line
  (`m = 2.0` then `kg`), a table's settings over lines and a unit after a
  name's `:` in an unpacking carried on read as before. `LexRule.pending`
  and `stillClosable` are gone (with chemistry's and vectors' `pending`,
  `vectorPending`): a quote, species or vector a line leaves open is
  stray, and no later line closes it. The calls rule is given a span's parts
  only (`ParseRule.spanOnly`), so parsing carried parts that hold calls
  again doesn't make them twice. Side by side first: every corpus sheet, and
  60 cut-short copies of each, read to the same tree as at the last commit;
  the whole suite and the golden tests pass unchanged. stream.test.ts reads
  each case after what's carried as the lines joined read, and shows an
  opener left open stays stray.

- [x] **4a. Readers read the node's tokens** (2026-12-10, from `TOKENS.md`,
      step 4): The core's and modules' `LineSyntax.matches` read the scanned
      line; the readers read the node's tokens (`marks`, `title`,
      `blockName`, `comment`) instead of `splitNote`, `HEADING_MARKS`,
      `LATEX_OPENER`, `IMPORT` and `RETURN_LINE` on its text.
  Resolved, in part (the rest is 4a-ii, in `TOKENS.md`): a heading's level
  and text come from its node's `marks` and what follows them, or an opener's
  `title` after them (`headingIn`, for headings, `@scope(## Box) {`, `# K {`,
  `@text(## …) {` and a function's blocks); a paragraph's text is what follows
  its `marker`; one-line LaTeX is what follows its `blockOpen`; a block's title
  as written (for the message on `# K {`) is its opener's tokens but its `{`
  (`openerOf`, in reader.ts). An import line and a return line are read from
  the line's tokens (`importOf`, `returnedOf` in shapes.ts), by both their
  matchers (on `lexLine` of the body, the same tokens the line is read to) and
  their readers, so `IMPORT`, `NAMED`, `RETURN_LINE` and `syntax/functions.ts`
  are gone. Side by side first: every corpus sheet, and 6 cut-short copies of
  each, plus sheets of edge cases (headings with values, `@scope(#)`, `{`
  alone, `@latex {x}` unclosed, `return = 3`, named and unnamed imports) read
  to the same blocks as before, but one: `@import ("b.csv")`, with a space
  before its `(`, isn't a call in the tree (as no other `@` call is), so it's
  now a calculation saying how to write an import, not an import.

- [x] **7. The tree in, the tree out** (2026-12-13, from `TOKENS.md`; taking in what was left of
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
      Resolved: in its parts 7a, 7b and 7c, each in its own entries below;
      every part done. Left from 7b: a range's numbers, read by `RANGE_PART`,
      an open item of its own in `TOKENS.md` ("A range's numbers from the
      tree").

- [x] **4. Line kinds, prose markup and values from tokens** (2026-12-13, from `TOKENS.md`):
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
      Resolved: in its parts 4b, 4c, 4d and 4e, each in its own entries below;
      every part done.

- [x] **8. One reader per small language** (2026-12-13, from `TOKENS.md`):
      Names (base, subscript, Greek), numbers (digits, decimals, exponent, for sig figs), units, and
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
        formula if it reads as one (`isNameFormula` on `readFormula`).
      - 8g. Done (see `CHANGELOG.md`): where a unit or token is shown
        (`Shown`: the sheet's modules, and the line's settings that are
        theirs) is handed down to what typesets it, a `LabelUnit` and a
        kind's `typeset`, so `beginLine`, `useLineSettings`, `endLine` and
        chemistry's globals (`setSpeciesNames`, `showSpeciesOnLine`) are
        gone. Step 8 is done.
      Resolved: in its parts 8a to 8g, each below. Units are read into parts
      and typeset and worded from them (8a, 8b); a name, a number and a
      formula each have one reader (8c `readName`, 8d `readNumber`, 8e
      `readFormula`); a label unit is declared with what it labels, and a
      name's subscript is a formula if it reads as one (8f); where a unit or
      token is shown is handed down to what shows it, so the line hooks and
      chemistry's globals are gone (8g). Left as they are: `subscriptTex` and
      `nameSubscriptTex`, given a subscript's text read by the one name
      reader, which the module judges; and formatting a number, which is
      writing, not reading.

- [x] **8g. Where a unit is shown, handed to what shows it** (2026-12-13,
      from `TOKENS.md`, step 8, and decided with Emily: the line passed down,
      not kept in the core): "The line's settings and the sheet's species
      names are then handed to chemistry's typesetting where it's asked … so
      `beginLine`, `useLineSettings` and `endLine` go, with the globals they
      set (`setSpeciesNames`, `showSpeciesOnLine`)". Resolved: `Shown` (the
      sheet's modules, which keep its state, and the line's settings that
      are theirs) is given to a `LabelUnit`'s `tex` and `text` and a kind's
      `typeset`, and taken by everything that typesets or words a unit
      (`unitTex`, `unitPartsTex`, `unitWords`, `valueWords`, `withModuleTokens`,
      `typesetToken`, messages of casts and display units); the Calculator
      keeps its line's module settings and hands them on (`whereShown`, and
      `ModuleHost.shown` for modules), off a sheet `shownOutside`. A message
      thrown inside the maths library's `to`, where no line is known, is a
      `WordedError`, worded where it's caught (`messageOf`). Chemistry keeps
      a sheet's species names with its module (`keepSpeciesNames`) and finds
      them where something is shown; a plot works its axes' units out as
      they're labelled where its line is shown (`AxisUnit`). The three hooks
      and chemistry's globals are gone. Whole outputs compared before and
      after (the old code run over the same sheets, with sheets of named
      species shown by name and formula on lines, in messages of `to`, casts
      and display units, in tables, plots and functions' blocks): unchanged.
      Step 8 is done.

- [x] **8f. A label unit declared with what it labels** (2026-12-13, from
      `TOKENS.md`, step 8): "a label unit … asked of their node's kind, not
      as text (`isLabelUnit`, `labelUnitTex`, which the engine asks with
      text)". Resolved: a unit that labels a quantity is declared with its
      label (`UnitDeclaration.label`: a `LabelUnit`, which typesets itself,
      `tex(alone)`, and names itself in words, `text()`); the core keeps
      each by its unit's name, so the `isLabelUnit`, `labelUnitTex` and
      `labelUnitText` hooks, each asked of every module, are gone, and
      chemistry declares each species' unit with a `SpeciesLabel`. A name's
      subscript is a formula if it reads as one with nothing wrong
      (`isNameFormula` on `readFormula`), so `PLAIN_FORMULA` and
      `ELEMENT_COUNT` go. Side by side first for the subscripts (with a
      sheet of them, `n_He`, `c_Hex`, `x_Ab`, `k_2H`): no difference. Whole
      outputs compared before and after: unchanged.

- [x] **8e. A formula read by one reader** (2026-12-13, from `TOKENS.md`,
      step 8, and section 6): "Chemistry reads what's inside it … (elements,
      counts, charge, state) once." Resolved: chemistry/formula.ts reads
      what's in a species' braces once (`readFormula`, kept by its text): the
      species it is (`key`, its formula without spaces), its charge, whether
      it's an electron, its member name and its atoms (or what's wrong with
      it); `readTerm` takes a coefficient off first. A substance, a reaction's
      terms, a reaction's member names and a species' name (which mustn't be
      a formula) ask it, so `parseFormula`, `splitCoefficient`, `chargeOf`
      and `reactionMemberName` are gone, and each formula is read once
      however often it's asked. Side by side first: atoms, charge, electron,
      member name and coefficient of every formula over the suite and the
      whole outputs (with a sheet of formulas' edge cases and the alum lab
      sheet added): no difference. Whole outputs compared before and after:
      unchanged.

- [x] **8d. A number read by one reader** (2026-12-13, from `TOKENS.md`,
      step 8): "numbers (digits, decimals, exponent, for sig figs)" read by one
      function. Resolved: `syntax/numberParts.ts` reads a number into its
      sign, whole digits, fraction (if it has a point) and power of ten
      (`readNumber`, kept by its text), with what figures need of it
      (`hasPointOrPower`, `significandDigits`, `endsInUncountedZeros`).
      `countSigFigs`, `decimalPlaceOf`, `hasAmbiguousZeros` and
      `isMeasuredLiteral` work on its parts, as do a setting's `:sf` shape, a
      species' exact count, a product's power of ten and a range's decimals
      and figures, so `NOT_JUST_DIGITS`, `WHOLE_ENDING_IN_ZERO`,
      `AMBIGUOUS_ZEROS`, `LEADING_ZEROS`, `TRAILING_ZEROS` and `LEADING_SIGN`
      are gone. Side by side first: every answer of the old and new over the
      suite and the whole outputs (with a sheet of numbers' edge cases
      added): no difference, and no text that wasn't a number. Whole outputs
      compared before and after: unchanged. (Formatting a number, which
      tidies what JavaScript writes, is writing, not reading, and stays.)

- [x] **8c. A name read by one reader** (2026-12-13, from `TOKENS.md`, step
      8): "A name (`θ_max`: its letters, its subscript) … each is read by one
      function or one node, which everything that needs its pieces uses."
      Resolved: `syntax/nameParts.ts` reads a name into its base and
      subscripts (`readName`: trailing digits `a2`, a numbered label `v1x`,
      written subscripts `F_net_x`, a base's digits first `T2_i`), each
      subscript marked with how it was written (`NAME_SUBSCRIPT`), and a word
      into its pieces at typed Greek letters (`namePieces`: `Δtheta`).
      `symbolTex`'s plain names, `namePart` and the plot's `nameSvg` use them,
      so tex.ts's `GREEK_LETTER`, `TRAILING_DIGITS` and `NUMBERED_LABEL` and
      the plot's `LETTER_THEN_NUMBER` are gone; the adapter keeps a unit's
      parts by its text (`unitPartsOf`'s cache, moved from tex.ts). Side by
      side first: the old and new typesetting of every name over the suite
      and the whole outputs: no difference. Whole outputs compared before and
      after: unchanged. A plot's axis now reads `ab2` and `T2_i` as an
      equation does (`ab` with 2 lowered; `T` with `2,i`).

- [x] **8b. A unit as typed read into parts; species named in messages from
      parts** (2026-12-13, from `TOKENS.md`, step 8, and decided with Emily):
      "how `readUnit` joins a unit's pieces … `readableMessage` and
      `unitMismatchNote`, which write species' units"; and a plot's axis that
      showed a species' unit by its inside name (`mol·amountofa`). Resolved:
      `readUnit` gives each unit's name and power (a `/` turning over the
      power of the one unit or group after it), the adapter writing the
      library's text from them (`unitWritten`: `m/s^2` is now built as
      `unit("m s^-2")`), and `singleUnit` replacing `SINGLE_UNIT`'s regex; a
      unit or value in a message is written from its parts
      (core/unitWords.ts: `unitWords`, `valueWords`; the adapter's
      `formattedParts`), each label unit as its module names it (a new hook,
      `EngineModule.labelUnitText`), in the messages of a conversion, a
      percent, a cast parameter and a declared unit; the `readableMessage`
      hook and chemistry's `readableSpecies` (a regex for its inside names)
      are gone. The plot's plain-text unit asks the same hook: `[g NaCl]`.
      Checked by a run over the suite and the whole outputs (with a sheet of
      species' messages added) logging any inside name left in a message:
      none. Whole outputs compared before and after: unchanged.

- [x] **8a. Units typeset from their parts** (2026-12-13, from `TOKENS.md`,
      step 8): "Units are read from parts, never from the maths library's
      text … These are the 39 cases left in `src/lib/literals.test.ts`'s
      `KNOWN`". Resolved: the adapter reads a unit written as text, as typed
      or as it writes one, into its parts (`unitPartsOf`, with `UNIT_PREFIX`);
      `unitTex` typesets from them (`unitPartsTex`, each side by `unitSides`),
      `splitUnit` gives the sides, the plot's plain-text unit, chemistry's
      `withoutSpeciesUnits` and normalise's count of a unit's names ask the
      parts; the unit regexes and `asRead` are gone and `KNOWN` is empty.
      Reading a unit this way first changed how later values were shown (the
      library remembers the last unit of each kind it reads, a length in Å,
      and shows by it), so the adapter puts that back after it reads. Run
      side by side over the whole suite first: no mismatches. Whole outputs
      compared before and after: unchanged. A unit typed with negative powers,
      `J*g^-1*celsius^-1`, is now typeset as J/(g·°C).

- [x] **7c-v. A species' exact count by its part's kind** (2026-12-13, from
      `TOKENS.md`, step 7c): "a quantity of a species, `2 mol {H2O}`, says
      it's an exact count (… where `EngineModule.isExactCount` is asked of
      the library's `2 * unit("mol molH2O")` now …)". Resolved: the adapter
      keeps marks on built nodes of any kind (`exprMark<T>()`, each copied by
      `copyExpr` and kept by `transform`; `typedNumber` is now one), and
      `buildExpr.quantity` takes a built unit; chemistry's `builtQuantity`
      marks the unit it builds for a species (`SPECIES_UNIT`), and
      `isSpeciesCount` asks the mark, its regex on the unit's text gone. Run
      side by side over the whole suite first: no mismatches. Whole outputs
      compared before and after: unchanged. Step 7c done.

- [x] **7c-iv-iii. The parse…Name functions gone** (2026-12-13, from
      `TOKENS.md`, step 7c-iv): "their callers ask the record (`symbolTex` by
      what a name is, in one switch)". Resolved: `parseNumberedName`,
      `parseSliceName`, `parseUncertaintyName`, `parseConstantRefName`,
      `parseHeldName` and `whereOf` gone, their callers asking the record
      (`nameAs(name, NAME_KIND.…)`, `nameMade`); `parseSeriesStatName` and
      `parseMemberName` became `statisticOf` and `memberOf` (worked out from
      a member's record), `mayBeSlice` `isSliceName`; `symbolTex` switches on
      what a made name is, a described one first. Whole outputs compared
      before and after: unchanged.

- [x] **7c-iv-ii. A member's path as its parts** (2026-12-13, from
      `TOKENS.md`, step 7c-iv): "What's still done to an inside name's text:
      a member's path split at `__` …". Resolved: a member's record keeps
      its path (`[H2O, m]`) and `parseMemberName` gives it; `memberTex`, the
      modules' `memberTex` hook (series' fit, chemistry's yield) and
      `MadeByCall.memberTex` take it in place of a joined name; madeMembers'
      "isn't one of its members" message (`pathWithin`), a plot's clashing
      series (`flatName`) and its graph's names, a series' row by row name
      (`memberName`) and `unworkedKey` ask the record. Whole outputs
      compared before and after: unchanged.

- [x] **7c-iv-i. Inside names kept with what they are** (2026-12-13, from
      `TOKENS.md`, step 7c-iv, with 7c-iii merged into it): "Hidden names
      stop carrying meaning: what's asked of one … is asked of what declared
      it." Resolved: each name made in names.ts (a member, a series' row, a
      slice, a condition's rows, an uncertainty, a constant at a precision, a
      held value, a built-in function) is kept with what it is as it's made
      (`MADE`, by `NAME_KIND`), and `parseMemberName`, `parseNumberedName`,
      `parseSliceName`, `parseSeriesStatName` (a member named as a
      statistic), `parseUncertaintyName`, `parseConstantRefName`,
      `parseHeldName`, `whereOf`, `mayBeSlice` and `typedName` answer from
      it, their regexes gone: a name that only looks like one (`b__y__1`,
      never made) isn't one. A member's member is made member by member
      (`memberPath`; `a.x.count` was `a` with member `x__count`), a named
      import's rows are its member's rows, a plot's fit members its series'
      (`p.x.slope`), and a plot forgets what's within it (`isWithin`); the
      editor's suggestions and the sheet index ask a member's path
      (`pathWithin`) rather than split the name. Run side by side over the
      suite first (each parse's answer from its text and from the record):
      the differences were only the text's misreadings (`at__c__3` as a
      row, `made__1__Ca__M` as no member) and names the tests typed by hand;
      whole outputs compared before and after: unchanged. Also, from Emily:
      the editor's suggestion kinds and ranks named (`COMPLETION_TYPE`,
      `COMPLETION_RANK` in editor/syntax.ts), not written out as strings and
      numbers.

- [x] **7c-ii. Each built node knows its part** (2026-12-13, from
      `TOKENS.md`, step 7c): "sig figs read a number's typed form from its
      part, not by its value (`typedNumbers`, the `Map<number, string>` of
      literals, which mixes up `2.0` and `2.00` in one expression)."
      Resolved: the adapter's `buildExpr.number` keeps the form as typed on
      the node it makes (`typedNumber`); `transform` is the adapter's own
      walk, keeping each part it leaves (so what's known of it stays), and
      `copyExpr` copies it across. Sig figs, the working, `literalSigFigs`,
      `@solve`'s and a system's equations and chemistry's `isOneMole` and
      `isSpeciesCount` read it from the node; `typedNumbers`, `addLiteral`
      and every `literals` parameter (`ModuleHost.sigFigs`/`tex`,
      `PreparedLine`, `ParsedLine`, `isExactCount`) are gone. First measured
      with the map switched off: the suite and every output unchanged; then
      removed, whole outputs compared before and after: unchanged. Also:
      `pm` and `delta` where they'd reach the library give a message of
      their own (decided with Emily: an error, for now).

- [x] **7c-i. Expressions built from their parts** (2026-12-13, from
      `TOKENS.md`, step 7c): "The working, sig figs, uncertainty and LaTeX
      walk our nodes; the maths adapter builds the library's nodes directly,
      so each traces back to one of ours. With it, `1 to ${conversion}` in
      solve.ts (from 7b): a unit as the library reads it after `to`, written
      by the modules' writers." The first part: building.

  Resolved: an expression is built from its parts (core/builder.ts,
  `buildExpression`), not written as text for the library to read: each kind
  of part has a builder, as it has a writer (a number, a name, a string, a
  group, a list, an operator between terms, before or after one, a product
  side by side, a conditional, a range, a call, a quantity, a conversion's
  unit), and a module's kind builds its own (`KindAnswers.build`: a vector,
  a species after a value or in a unit). What's built is said by what it
  means, through the library's interface (`buildExpr`: the sheet's operators,
  a number as typed, a percentage, a name or the library's own constant), so
  only the adapter knows the library's nodes. Built expressions are kept by
  their text, as the library's reading was. A formula's sides are built with
  their units' words as names (`buildFormulaSides`); a `@solve`'s `to unit` is
  its conversion's node, built (`ModuleHost.conversionUnit`), where it was
  `1 to ${conversion}` read by the library (and `CONVERSION_TAIL` went).
  What the tree can't build (an error it read, an open range, MathScribe's
  `pm` and `delta` where they reach the library) the library still reads from
  the writers' text. Side by side first, over the whole suite, the visual
  sheets and edge sheets: every expression built the same as the library's
  reading of its text (5,686 of them; builder.test.ts keeps comparing them
  over every sheet), the rest left to it. Whole outputs compared before and
  after: unchanged.

- [x] **7b-iii. A series line's values, and a table's and a plot's columns,
      by their parts** (2026-12-12, from `TOKENS.md`, step 7b): "A series
      line's own values as parts (`series.ts`): its list, rule, range and
      what they share pass text between them and lex it again
      (`lexExpression(inner)`, `withShared(shape.value)`, `hasLabel`,
      `withRowValues` on a rule's text)." With 7b closed.

  Resolved: a series line is read from its value's parts: what's in its
  brackets (`bracketedParts`, the text `bracketed` gone), what its values
  share (`withShared` given parts, its list and shared uncertainty parts;
  `hasLabel` and `sharing` on parts), its values split by `piecesOf`, a
  spread by its `...` token (`isSpread`), a range's pieces, a rule row by
  row (`rowValuesWritten`) and its LaTeX's constants by `expandConstantParts`
  (`ruleText`). A function that works row by row keeps its rule's parts
  (`UserFunction.byRow`, `RowFunction.expression` parts), so a call to it
  given series, `g = G(L, T)`, writes them out without lexing them again.
  Taking a series apart, `[a, b] = x`, is read from the line's parts. A
  table's and a plot's columns are their call's parts (`seriesColumns`
  given parts; a named column, `v = x / t`, by `namedColumn` in place of the
  `TABLE_COLUMN` regex; a plot's datasets parts). What stays text, decided:
  each value a series makes is a line, `t__1 = 0.10 s`, read as any line
  is; a range's numbers are read by `RANGE_PART` till step 8; `1 to
  ${conversion}` in solve.ts moves to 7c. Whole outputs compared before and
  after over the corpus, the visual sheets and edge sheets (one new, of
  shared units, labels and uncertainties, ranges, spreads, rules, row
  functions, taking apart, tables' and plots' columns, and their errors):
  unchanged.

- [x] **7b-ii. Every step of a line's pipeline by its parts** (2026-12-12,
      from `TOKENS.md`, step 7b): "The series module's own values as parts:
      a series' values, its rule, a range, a `where`, a list's statistics
      (`series.ts`, `where.ts`, `listStats.ts`) pass text between their steps
      and lex it again (`lexExpression(inner)`, `withRowValues`, `hasLabel`,
      `sharing`), and so call the text entry points 7a left: `expandDots`
      (`where.ts`, `evaluateExpression`, a substance's value in chemistry) and
      `SheetConstants.expand` (a rule's TeX, an inlined function's kept
      expression)." And: "The lines the engine makes as text to be read
      (`returnLine`'s `name = …`, `inlineValue`'s, a series alone's, a
      function's call's `held = …`, each value of a series, `name[n] =
      value`): to decide whether these stay text, the one way a line comes
      in, read by the tree as any line is."

  Resolved: no step sets a line's text any more but one, a line the tree
  reads with an error in it, whose dots stay its text's rewrite so the
  library's message is for what it says (`expandLineDots`, in memberAccess.ts,
  the core's names step and a `where`'s, in place of `expandDots(out)`). Each
  other step rewrites the line's parts (`rewriteParts`) and gives them back
  (`LineInProgress.replace`), which now reads their structure again from
  their tokens (`readStatement(unreadExpression(…))`, no text lexed), so a
  step can write parts flat, `a + b * c`, and the next step sees them as the
  text's would be: a member read off a call (MadeMembers: the made name and
  its path as tokens), `max(t)` as its pick (`withPicks`: a `callNode`, parts
  to a series' rule and a condition too), `@interp` as its line (a
  `groupNode` of `operatorBetween`s, its target the call's own argument's
  parts), a `where` as its series' name, a list's statistics
  (`writeListStats` on the line's parts: its call by `callNode`, its rule's
  text a string node, a function's rule back to its list by
  `definedRuleAsList`, each row's value by `rowValuesWritten` on the value's
  parts; `symbolsIn` and `seriesUsedIn` take parts as well as text), and a
  value adopting a species (a species token after it, in a quantity's node as
  the lexer puts it). Decided: the lines the engine makes to be read stay
  text, the one way a line comes in; so do the values handed to the maths
  library to work out, till 7c. Left for 7b: a series line's own values
  (`series.ts`). Whole outputs compared before and after over the corpus,
  the visual sheets and edge sheets (one new, of lists' statistics, rules in
  functions, picks, conditions with members after them, interpolations,
  members off calls and adopted species, nested and in text): unchanged.

- [x] **7b-i. The top level read from parts; a call's members from its
      node; a series' shared unit where it's written** (2026-12-12, from
      `TOKENS.md`, step 7b): "The text helpers in `topLevel.ts` go
      (`splitArgs`, `splitEquation`, `topLevelAt`, `closingBracketAt`,
      `splitTopLevel`), each caller given parts instead: a plot's dataset,
      `(t, x)` (plot.ts `bracketedDataset`); `@solve`, once the constants it
      expands are expanded on nodes; the editor's grid (`tableText.ts`,
      `tableMenu.ts`). So do the workarounds that build text to lex it
      (`lexExpression(\`1 ${said}\`)` in series.ts, the plot's call in
      plot.ts, `1 to ${conversion}` in solve.ts)." With 7a closed.

  Resolved: `topLevel.ts` answers of parts only: `piecesOf` (split at a
  delimiter, each piece trimmed), `splitFirst` (at the first part a test
  picks), `equationSides`, and `trimmed` (moved from shapes.ts); the five
  helpers that took text and lexed it again are gone. Each caller splits the
  parts it has: `@solve`'s arguments (its call's, read once; `SolveCall.args`
  are parts) and their equation's sides; a solve system's equations; a
  value's `pm` (`pmSides`, in place of `splitPm`: a line's value parts in
  the work step, a series' shared uncertainty); `@interp`'s arguments
  (`argumentTexts`, now in plugin.ts); a plot's datasets (`SeriesCall`
  carries each column's parts; `bracketedDataset` reads `(t2, x2)` by
  them); a series' rule function, its values, its range and an unpacking.
  Where a caller has only text from outside (the editor's table grid and ⚙,
  `readSeriesTable`, `splitCallArgs`), it lexes it once and splits the parts.
  A built-in's `made` (what a call makes, with members) is given the call's
  node, not its arguments' text, so the plot reads its call from it rather
  than writing `@plot(…)` to lex again, chemistry its formula from the
  species token, and the editor's suggestions after `@chem.substance({H2O}).`
  pass the node they have. A series' shared unit and labels, `[1, 2] g {KHP}
  pm 0.1 g`, are read from the parts after its `]` (its unit made there by
  the series' rule) in place of writing `1 ${said}` to lex. `1 to
  ${conversion}` in solve.ts stays for 7c (it needs the modules' writers on
  parts). Whole outputs compared before and after over the corpus, the visual
  sheets and edge sheets (series shared units, labels and uncertainties,
  ranges, spreads, matrices, unpacking, tables and plots with datasets and
  settings, `@interp`, `@solve` and its errors, systems, `pm` at the top level
  and in brackets, rule functions): the same. Outputs unchanged; the top
  level's tests now of parts.

- [x] **7a-x. A line written out once, by its parts, where the engine is
      given its text** (2026-12-12, from `TOKENS.md`, step 7a): the engine's
      steps pass parts, not `line.text`; `expandDots` went with the text
      rewrites.

  Resolved: where the calculator is given a line's or a value's text to show
  or check (a value in text, `{{…}}`, with its steps or not; a function's
  block's line typeset as written; a line's names, to tell a stale one), it
  writes it out once by its parts (`Calculator.writtenLine`: the modules'
  `rewriteLine`, then `dotsExpanded`), in place of lexing it twice, the
  second time for `expandDots` on the text; a line the tree reads with an
  error keeps the text's rewrite, as the names step does. Side by side
  with the text over the whole suite: the same but for a member read off a
  call, `@plot(t, x; fit linear).x.avg`, whose call's own members the text
  rewrite made words (`.x__avg`), where a line's pipeline leaves them to
  its first step (MadeMembers, which reads them off the call); by its parts
  it's left so too. So in text, `{{@plot(t, x; fit linear).x.avg}}`, once
  an error (`x.avg isn't one of its members`), is now the value, as on a
  line (a test says so); whole outputs otherwise unchanged over the corpus,
  the visual sheets and edge sheets. `expandDots` stays for the text still
  given it (a value worked out by a module, `evaluateExpression`; a
  message's name; the series' `where`; a substance's value) and for a line
  read with an error.

- [x] **7a-ix. A solve system's equations by their parts** (2026-12-12,
      from `TOKENS.md`, step 7a): the engine's steps pass parts, not
      `line.text`; a solve system's arguments went with the text rewrites.

  Resolved: `@tuple(x, y) = @solve(eq_1, eq_2)` takes its equations as the
  call's arguments' parts (`argumentParts`, now in plugin.ts), each with its
  constants written out by its parts (`ModuleHost.expandConstantParts`), in
  place of expanding the arguments' text and splitting it at its commas
  (`splitArgs`); each equation is split at its `=` as text still (step 7b).
  Side by side with the text over the whole suite, the visual sheets and
  edge lines (constants, `@c`, an unknown constant, one equation, none, a
  trailing comma, a call's commas, `@chem.mm.Na`, a `;`): the same, then
  whole outputs before and after: the same. Outputs unchanged. `returnLine`,
  listed with the rewrites, rewrites nothing: it makes a line as text to be
  read, so it goes with step 7b's workarounds, with the other lines the
  engine makes.

- [x] **7a-viii. A row's values by parts** (2026-12-12, from `TOKENS.md`,
      step 7a): the engine's steps pass parts, not `line.text`;
      `withRowValues` went with the text rewrites.

  Resolved: a column's or rule's expression for a row has each series it
  uses written as that row's value by its parts (`rowValuesWritten` in the
  series' columns.ts), in place of a pattern over the text
  (`SERIES_IN_EXPRESSION`, `NUMBER_BEFORE`, gone): a word for a series, but
  not what's called, a member after its dot, a unit's (a unit node, so
  `2.0 m/s`'s s too), an `@` name's, or a name after a number. Its callers
  still give it text (`withRowValues` lexes it), as they're given text
  (step 7b). Side by side with the pattern over the whole suite, the visual
  sheets and edge lines (tables' columns, rules, `.avg`, `t[1]`, `to cm`,
  `2s` and `2 s` for a series s, calls, `@c`, a label, a where, a rule by
  row called with series, a plot): the same. Outputs unchanged; a test of its
  own (columns.test.ts).

- [x] **7a-vii. A function's body by its parts** (2026-12-12, from
      `TOKENS.md`, step 7a): the engine's steps pass parts, not `line.text`;
      a module's `functionBody` went with the text rewrites.

  Resolved: a one-line function's body is lexed once as it's defined
  (`SheetFunctions.define`) and passed on as parts: to a module's
  `functionBody` (which takes the body's parts, and gives its expression as
  parts: `FunctionBodyRewrite.expression`), then `parameterDeltas` (parts in,
  parts out), then the constants (`expandConstantParts`, SheetConstants'
  `expandParts`); it's text only where the maths library parses it, and as
  the expression kept for the function. Solve's `solvedBody` reads its
  `@solve(…)` from the parts given (its quick test of the text is gone), its
  rearranged formula lexed from the library's text; the series'
  `rowFunctionBody` takes the rule inside the brackets by its parts
  (`bracketedParts`). Whole outputs compared before and after over the
  corpus, the visual sheets and edge sheets of functions (`@solve` bodies
  and their errors, rules by row and their errors, `delta A`, constants, a
  unit on the result, `@show` in the body, uncertain values in it): the
  same. Outputs unchanged.

- [x] **7a-vi. A species' name as its formula by parts** (2026-12-12, from
      `TOKENS.md`, step 7a): the engine's steps pass parts, not `line.text`;
      a module's `rewriteLine` went with the text rewrites.

  Resolved: `EngineModule.rewriteLine` takes a line's parts and gives parts
  (the same parts if it changes nothing); chemistry's rewrites each species
  token, a name in its braces as its formula (`SpeciesNames.expandParts`,
  `{dietzeite}` → `{7Ca(IO3)2*8CaCrO4}`, in a reaction's braces too), in
  place of a pattern over the text (`SpeciesNames.expand` and its pattern are
  gone). The calculator reads the line's parts for it and writes them back
  as text only if a module changed them. Side by side with the text rewrite
  over the whole suite, the visual sheets and edge lines (two names, a
  coefficient against a name, `{{…}}` values in prose, `to … {…}`, a name
  inside a longer word, spaces in the braces): the same, but where the
  text rewrite reached into a label or a string, `m:"mass of {dietzeite}"`,
  `t = "label {alum}"`, which it turned into the formula, drawn as one; the
  braces there are text, now left as typed, so a label shows a named
  species by its name, as prose and units do (a chemistry test says so).
  Outputs otherwise unchanged.

- [x] **7a-v. A bracketed value with its uncertainty as a quantity, and
      written out by parts** (2026-12-12, from `TOKENS.md`, step 7a): the
      engine's steps pass parts, not `line.text`; `(a pm b) unit` waited for
      the tree to read a bracketed value with a unit after it as a quantity.

  Resolved: the lexer's unit rule reads a unit after a bracketed value with
  its uncertainty (a number, signed or not, `pm`, a number or a percentage:
  `bracketedUncertainty`), not a call's brackets, as a quantity of its group,
  `(2.0 pm 0.1) kg`, so chemistry's species after the unit is part of it too,
  `(-2 pm 5%) mol {EDTA}`, as after a number. The expand step writes each out
  by a rewrite of the line's parts (`parenPmWritten` in uncertainty.ts:
  `2.0 kg pm 0.1 kg`, `-2 mol {EDTA} pm 5%`, and one with no unit, a group,
  `2.0 pm 0.1`), in place of `expandParenPm` on the text, so
  `quantityTailAt` and its stand-in number are gone. The old text rewrite
  can't run beside the new reading (it looked for the tree's groups), so
  the side by side was of whole outputs, LaTeX, Word and each line's result,
  before and after, over the corpus, the visual sheets and edge lines
  (signed, spaced, no space before the unit, `m/s^2`, two species, nested
  brackets, in a call, in a function's body, `to g`, settings, in a list and
  a vector): the same, but one line that was an error and still is,
  `(2.0 pm 0.1) m (3.0 pm 0.1) s`, whose `m (` was read as a call and is now
  a unit, as after a number, `5 m (3.0 pm 0.1) s`, so its second value is
  written out too and the error says so (`Undefined function pm`, where it
  said the units didn't match). Outputs otherwise unchanged; the published
  JSON Schema's description of a quantity says it can be a bracketed value's.

- [x] **7a-iv. `delta` references by parts** (2026-12-12, from `TOKENS.md`,
      step 7a): the engine's steps pass parts, not `line.text`.

  Resolved: `delta F` (a delta node of one name) is written as a word, the
  hidden name holding F's uncertainty, by a rewrite of the line's parts
  (`deltaRefsWritten` in propagation.ts; `expandDeltaRefs` takes and gives
  parts), in the expand step and in a function's body (`parameterDeltas`),
  in place of writing text. Run side by side with the line read again from
  its text first, over the whole suite, the visual sheets and edge lines
  (`Delta`, unknown names, `delta (F)`, in labels, with `to percent`): the
  same text. Outputs unchanged.

- [x] **7a-iii. A built-in call written out as parts; constants and `to percent` by parts**
      (2026-12-12, from `TOKENS.md`, step 7a): the engine's steps pass
      parts, not `line.text`; the text rewrites go (constants' expansion,
      built-in calls written out).

  Resolved: a function member writes its call out as parts
  (`FunctionMember.expand(args)`: each argument its parts, trimmed; it gives
  `{ parts }`), with builders for what a step writes (tree/rewrite.ts:
  `callNode`, `groupNode`, `joinedParts`, `operatorBetween`, through
  `plugin.ts`): `@tuple`, `@inv`, `@vector` and `@chem.total`. Calls to
  built-in functions are written out by a rewrite of the line's parts
  (`namespaceCallsExpanded`, in place of `expandNamespaceCalls` and its text
  read again), and so are constants (`SheetConstants.expandParts`: each `@`
  name a word, its hidden name; `expand(text)` stays for the text it's
  given elsewhere, a function's body, a rule). The pipeline's expand step
  then takes its line's parts through both, without a trailing `=`, and
  takes `… to percent` off by its parts too (`withoutToPercent`,
  `withoutTrailingAssign` give parts; `argumentParts`, `trimmed` in
  shapes.ts). Run side by side with the text first, over the whole suite,
  the visual sheets and edge lines (precisions, errors, open and empty
  calls, calls inside calls, constants in calls and in labels): the same
  text and errors. Outputs unchanged.

- [x] **7a-ii. A namespace's member assigned, and its settings by its parts**
      (2026-12-12, from `TOKENS.md`, step 7a): the engine's steps pass
      parts, not `line.text`.

  Resolved: the tree reads a namespace's member before a line's `=` as the
  name it assigns, with any settings (`measured.g:"$g_m$" = …`,
  `H2SO4.n = 2.00 mol`): an assigned node, its name a member node, as an
  expression reads one (shapes.ts, `nameLength`; `readTarget` gives its name
  as written). It was read as an expression with an `=` in it, so the editor
  coloured its settings as maths, and the engine saw it as an assignment
  only once its text was rewritten (decided with Emily: a change to how the
  tree reads such a line). Chemistry reads a member set from the assigned
  node (`memberLineOf`); the sheet's index keeps a member set as its
  namespace's, not a variable of its own. The pipeline's settings step then
  takes a name's settings off by its parts (`withoutSettings`, as `name =
  value`, through `line.replace`, LineInProgress), in place of writing the
  line's text again; run side by side with the text first, over the whole
  suite, the visual sheets and edge lines (spacing, members, settings of
  every kind): the same text. Outputs unchanged; a member set now stands
  alone where a line carries on a call (`standsAlone`).

- [x] **7a-i. A rewrite API, and a name's members by it** (2026-12-12,
      from `TOKENS.md`, step 7a): A rewrite API (replace a node, with new
      tokens); the engine's steps pass parts, not `line.text`.

  Resolved, the first part: `rewriteParts(parts, change)` (tree/rewrite.ts,
  through `plugin.ts` too) gives parts with each node or token `change`
  replaces replaced, a node made anew only where a part inside it changed;
  a step of a line's pipeline changes the line by it (`line.rewrite`,
  LineInProgress), its text then its parts'. The pipeline's `names` step
  rewrites a name and what's picked from it, `a.x_1[3]` (a member node, an
  index node), as a word, its inside name, and an `@` name's dots as its
  (`dotsExpanded`, memberAccess.ts); a value in a label's text, `{{t.avg}}`,
  whose maths isn't read, by its tokens, as before. A line the tree reads
  with an error in it (`a.f(2)`) keeps the text's rewrite, so its message is
  the same. `expandDots` stays for the text it's given elsewhere (a
  rewritten line, a value in text, a definition), its scan shared. Run side
  by side with the text's rewrite over the whole suite, the visual sheets,
  `behaviours.txt` and edge lines first: the same text for every line.
  Outputs unchanged.

- [x] **6d-iv. The rest of `EngineModule`'s hooks** (2026-12-12, from
      `TOKENS.md`, step 6d): `EngineModule`'s remaining hooks moved onto the
      part they're about; what stays says why.

  Resolved: a tuple's looks are a part (`TupleLooks`, a class; vectors'
  `VectorLooks`), with how a bracketed list is written as one (`bareHint`),
  in place of `EngineModule.tupleLooks` and `bareTupleHint`
  (`tupleLooksOf`); the variables a setting makes are its own
  (`LineSetting.derived`: vectors' `:xyz`), in place of
  `EngineModule.derivedVariables`; and a call written as what it comes to in
  the working is its `CallTex`'s (`named`: series' picked members and list
  sums, each part's calls in turn, as before), in place of
  `EngineModule.namedWorking` (`moduleNamedWorking`). What stays says why:
  the preamble and the editor's extensions are the module's, over the whole
  document or editor; a value's problem is the module's, whatever made it;
  messages are the maths library's text; and the hooks asked with text go in
  steps 7a (`rewriteLine`, `functionBody`), 7c (`isExactCount`) and 8
  (names' and units' LaTeX, species' units in messages, and chemistry's line
  state: what was 6d-iii, decided with Emily). Outputs unchanged.

- [x] **6d-ii. A value given by the part that makes it** (2026-12-12, from
      `TOKENS.md`, step 6d): `EngineModule`'s remaining hooks moved onto the
      part they're about (`constantValue`, …).

  Resolved: a namespace's constant says what its value is given once rounded
  (`NamespaceConstant.given`: `@chem.mm.Na`, its species), in place of the
  core's `species` field and `EngineModule.constantValue`; a name in text,
  `{{r}}`, is shown as the line form that made it says (`LineForm.inlineTex`:
  a reaction, a substance; `moduleInlineTex`), in place of
  `EngineModule.inlineNameTex`. (`firstAnswer` asks a module's parts too.)
  The hooks a name's subscript and member, and label units, are asked with
  (`subscriptTex`, `nameSubscriptTex`, `memberTex`, `isLabelUnit`,
  `labelUnitTex`) are asked with text, which no part is about yet: they move
  in step 8, which reads names and units as nodes. Outputs unchanged.

- [x] **6d-i. A call's LaTeX by its function** (2026-12-12, from
      `TOKENS.md`, step 6d): `EngineModule`'s remaining hooks moved onto the
      part they're about (`functionTex`, …).

  Resolved: how a module writes a call is a part, `CallTex` (the functions'
  names, its `tex`, and whether it's `unwritten`, only what's inside it
  written), listed in `parts()` and asked by the function's name
  (`moduleCallTex`, the sheet's modules in order; `isUnwrittenFunction`).
  Chemistry's species functions, vectors' ⟨…⟩ and products, and series'
  picked members and list sums are each one. `EngineModule.functionTex` and
  `unwrittenFunctions` go. Outputs unchanged.

- [x] **6c-v. A kind of line told by its leading tokens** (2026-12-12, from
      `TOKENS.md`, step 6c): A kind of line is told by its leading tokens,
      made by a first scan of only those (a heading's `#`s, a `>`, a block's
      `@` name and its `(…)`, a trailing `{`) and kept in its node, so the
      kind and its tokens come from one reading: the matchers' patterns on
      the text go (`HEADING_MARKS` twice, `TITLED_HEAD` in `readTitled` and
      `openerBody`), and a module declares the tokens its kind starts with.
      (What a leading token can't tell, a function's head, a layout's
      members, stays its kind's own check.)

  Resolved: a line in the sheet is read for its lead once, lazily
  (`readLead` in `tree/lines.ts`): its heading's `#`s, its `@` name's words
  and what follows them, whether it ends in a block's `{`, and a block
  opener's words and title, with the tokens it read them as, which the
  opener's tokens then reuse. A kind of line says which `@` block it opens
  as data, `opener: { words, argument? }` (`@constants`, `@formula`,
  `@chem.species`, `@references(…)`, `@table(…)`), told by `isOpenerOf`; the
  rest ask the lead in `matches` (a heading, a headed block, `@latex`, a
  text block, a layout, steps, a function's block, any block). So go: the
  opener regexes (`CONSTANTS_OPENER`, `FORMULA_OPENER`, `SPECIES_OPENER`,
  `REFERENCES_OPENER`, `TYPED_TABLE_OPENER`) with `blockOpener`, `readTitled`,
  `splitHeaded`, and the core's second readings of a line's `#`s and opener.
  Run side by side with the old matchers over the whole suite and a corpus of
  edge lines (each in the sheet, a block, a function, a text block and a
  title page) first: the same kind for every line. Left as their own checks:
  a text block's marks (`$$`, `-`, `1.`, `>`, `---`, `#`), each one pattern
  from `syntax/text.ts`, and chemistry's species and reaction lines, told by
  what they say rather than how they start; `LATEX_OPENER` stays for the
  editor's prose lines. Outputs unchanged.

- [x] **6c-iv. Members and a line's steps as parts** (2026-12-12, from
      `TOKENS.md`, step 6c): `Member`s, `LineForm`s and `LineStep`s listed
      in `parts()` too.

  Resolved: a module's members of the `@` tree, its line forms and its other
  steps of a line's pipeline are parts (the classes they were already), listed
  in `parts()`; `EngineModule.builtinMembers()`, `lineForms` and `lineSteps`
  go. A sheet's module lists its own, made fresh (chemistry's forms keep the
  sheet's reactions and substances), and the pipeline takes each module's
  forms, then its other steps, as before (`moduleLineSteps`); the installed
  module's members are put in @. Listing a sheet's parts takes about 0.1 ms.
  Outputs unchanged.

- [x] **6c-iii. Units, functions, settings and topics as parts** (2026-12-12,
      from `TOKENS.md`, step 6c): the other kinds of part as classes:
      `Setting`, `Unit`, `MathsFunction`, `Topic`.

  Resolved: a module's units are `Unit` parts and its functions
  `MathsFunction` parts (`replaces` for one taking the place of the library's,
  vectors' cross; `mathsFunctions` makes them from a table by name), added to
  the maths library when it's installed, units first, as before. A setting
  after a name is a `LineSetting` (its name, what it does, and its `problem`
  where it's written: vectors' two, `:components` not on a function's result,
  neither on an unpacked name); named so beside the language's call
  `Setting`s. A topic of the language tree is a `Topic` (`topicParts`).
  `EngineModule.units()`, `functions()`, `lineSettings`, `settingProblem` and
  `languageTopics()` go, and with them vectors' `VECTOR_SETTINGS`; every
  module, and the plugin test's, lists them in `parts()`. Outputs, the
  Reference tab's tree and the docs unchanged.

- [x] **6c-ii. Kinds of block and figure as parts** (2026-12-12, from
      `TOKENS.md`, step 6c): the other kinds of part as classes:
      `BlockKind`, `FigureKind`.

  Resolved: a module's kind of block is a `BlockKind` (its `type`, construct,
  view and caption) and its kind of figure a `FigureKind` (its `type`, view,
  LaTeX, preamble and picture), listed in its `parts()` with its kinds of
  token and node; `moduleBlockKind` and `moduleFigureKind` find them by type
  among the installed modules' parts. `EngineModule.blockKinds()` and
  `figureKinds()`, with `ModuleBlockKind` and `ModuleFigureKind`, go: the
  series' table and plot, the references' list and the plugin test's orbit
  are parts. Outputs unchanged (the golden tests; the showcase compiles to
  LaTeX and Word).

- [x] **6c-i. Kinds of line and contexts as parts** (2026-12-12, from
      `TOKENS.md`, step 6c): the other kinds of part as classes: `LineKind`
      (`syntaxes`, `contexts`).

  Resolved: a kind of line is a module's `NodeKind` that says how it's told
  among a context's lines and read (`line`, a `LineTold`: its contexts,
  content, match, what it opens), or the context whose lines are each one when
  nothing else is told (`fills`, a `ContextFilled`), rather than a class of its
  own: it answers what a node does. `declareTreeParts` declares them with the
  kind, its lines offered in the order the parts list them. `ModuleGrammar`
  and `EngineModule.grammar()` go: chemistry's species lines, block and
  reactions, the formula, references and typed table blocks, and the plugin
  test's orbit line are declared on their kinds. The kinds of line each
  context offers, in order, and the contexts are the same as before; the
  listing's only change is chemistry's `speciesLine` offered after its
  block's opener (their patterns can't both match a line). The JSON Schema
  is unchanged.

- [x] **6b-iii. Colouring and formatting by kind** (2026-12-12, from
      `TOKENS.md`, step 6b): answers by kind, each given `base`: then sig
      figs, colouring and formatting (`formatRules`). A module's exception to
      a kind it doesn't own is declared. The core's switches on a module's
      kind go, and so does what a module repeats of its base's.

  Resolved: a rule tidying a statement when a sheet is formatted belongs to
  the kind of statement it tidies (the tree's kinds take `formatRules`, as
  they take their other rules), and is asked only of that kind's statements:
  the series' rule, its shared unit, species and uncertainty written once, is
  its extension of the core's `calc` and `constantLine` (it tidied a series
  constant in `@constants` too). `ModuleGrammar.formatRules` goes; the
  listing gives each format rule's kind. Side by side over the suite, the
  showcase sheets and edge cases (a series in each kind of block and line)
  first: the same changes. Colouring was already by kind: a module's kind of
  token is coloured by its declared role (a species as a formula), and the
  editor has no switch on a module's kind; the series' settings repeat their
  base's role as their own because the core's `text` has none of its own
  (prose and headings are coloured by their line). Sig figs move to 7c, as
  they're counted on the maths library's nodes. With 6b-i and 6b-ii, step 6b
  is done.

- [x] **6b-ii. Typesetting as a kind's answer** (2026-12-12, from
      `TOKENS.md`, step 6b): answers by kind, each given `base`: then
      typesetting.

  Resolved: a module's token in a sheet's text (prose, a heading, a title, a
  table's cell) is typeset by its kind, `typeset(typed, base)`, where
  `EngineModule.fillTextToken` asked every module with the kind and each
  module switched on it. Chemistry's formula, `{Na^+}`, and the references'
  citation, `@cite[1]` (references/kinds.ts), answer it; a citation is the
  sheet's own, made by its module's `parts()` with the sheet's references. A
  kind's answers are asked of a sheet's modules' parts, each instance's own
  (`kindAnswer`, `typesetToken`): its extensions first, then its owner, given
  its base kind's answer; writing (6b-i) asks the same way. A module's other
  typesetting hooks (`subscriptTex`, `labelUnitTex`, `memberTex`,
  `functionTex`) are about a name, a unit or a member, not a kind of the
  tree's, so they move with 6d. The suite's golden outputs are unchanged.

- [x] **6b-i. Writing as a kind's answer** (2026-12-12, from `TOKENS.md`,
      step 6b): answers by kind, each given `base`: writing first
      (`writers()` and `moduleWriters` become a kind's method).

  Resolved: the engine's `TokenKind`, `NodeKind` and `KindExtension`
  (engine/core/kinds.ts) are the tree's, with the answers the engine asks of
  a kind: for now `write(at, base)`, how a part of the kind is written as the
  maths library reads it, given `base`, how it'd be written otherwise. A part
  is written by its kind's extensions first, each given the next, then by its
  kind's owner: the core's writer for a core kind, or a module's kind, whose
  `base` is its base kind's writing (or the part as typed). Chemistry's
  species token and its extension of the core's quantity (chemistry/kinds.ts,
  with its other kinds) and vectors' vector answer `write`; `writers()`,
  `moduleWriters` and `PartWriter` (now the core's own) go. The suite's
  golden outputs are unchanged.

- [x] **6a. A module's kinds as parts** (2026-12-12, from `TOKENS.md`, step
      6): `TokenKind` and `NodeKind` classes and `EngineModule.parts()`: a
      kind's name, description, category and base, with the lexer rule that
      reads it. `tokenKinds`, `nodeKinds` and `tokenRoles` go, and every
      `lexRules`/`parseRules`/`textRules` entry belongs to the kind it makes.

  Resolved: a module lists its kinds in `EngineModule.parts()`, each a
  `TokenKind` or `NodeKind` (tree/kinds.ts) holding its name, what it is, its
  category (a token's), its base, its role (a token's: a species is a
  formula), whether it's a value (a node's: a vector), and the rules that make
  it (`lexRules`, `parseRules`, `textRules`). A rule that makes or changes a
  kind the module doesn't own is a `KindExtension` of that kind: chemistry's
  species after a quantity's unit (the core's `quantity`), the series' `...`
  (the core's `delimiter`) and a list's shared unit (the core's `unit`).
  `declareTreeParts` installs them in order, refusing an extension of a kind
  that's the module's own or isn't declared, and a base that isn't a declared
  kind of the same sort. `ModuleGrammar` keeps contexts, kinds of line and
  formatting rules (6b, 6c); `nodeKinds`, `tokenKinds`, `tokenRoles`,
  `valueKinds` and its rule lists go. The schema's listing now shows each
  kind's base, the kind each module's rule makes, and the extensions. The
  bases declared: vectors' `vector` builds on the core's `list`, the series'
  `settings` on its `text`. The listing's kinds, descriptions and rules, in
  their order, are the same as before; the JSON Schema is unchanged.

- [x] **5e. A block opener's words as nodes** (2026-12-12, from
      `TOKENS.md`, step 5): a block opener's words as nodes: its `blockName`
      a node of its `@`, its words, their brackets and dots, so
      `LAYOUT_SYNTAX` and `STEPS_SYNTAX` read the words, not the opener's
      text by regex (and the editor's hover reads the word, not a path
      counted in the text).

  Resolved: a block's `@` name is a `blockName` node (where it was a token):
  its `@`, each word, the dots between them, and each one's brackets, with
  what's in them a text token (`@columns( 3 ).list`, `@table(title "Mass
  (g)")`; lines.ts, `blockNameNode`). `blockWords` reads its words, and
  `openerWords` an opener's: its words, and anything between them and its
  `{` (`openerWordsIn` for a line's body, when its kind is told).
  `LAYOUT_SYNTAX.read` and `STEPS_SYNTAX.read` take these, from the opener's
  node in the readers and as each line's kind is told, and their opener
  patterns are gone (`@show`'s one-line body in a function, `readInline`,
  is still read from its text). A typed table's and a list of references'
  settings are what's in their name's brackets (`blockArgument`, in place of
  each module's `openerSettingsText`). The editor colours the name as one,
  as before, and its hover resolves the words up to the one under the
  pointer (`blockNamePath` and `pathOf` go). Side by side first, over the
  whole suite: the same openers read both ways. Three malformed openers, in
  no sheet, now read as the layouts they start with, each with the message
  a layout gives: `@list(1)x {` and `@list.(1) {` (a title, which a layout
  takes none of) and `@list("(") {` (not a list's marker); before, each was
  a block of no kind. The schema is 17.

  With it, step 5 is done: **5. Settings and targets as nodes.**
  `Target.settings` becomes setting nodes (sig figs, a unit, notation, a
  label, a template, a module's); `declarationOf` reads them, not strings
  by regex. So do a sheet-wide declaration's (`@c:4`,
  `parseConstantDeclaration`, read over every line's text with `splitNote`
  before the sheet is read), and a layout's and steps' openers' members
  (`LAYOUT_SYNTAX`, `STEPS_SYNTAX` on the opener's text: its `blockName` is
  one token, `@list(1).sci`). (5a to 5e, here.)

- [x] **5d. A sheet-wide declaration from the tree** (2026-12-12, from
      `TOKENS.md`, step 5): a sheet-wide declaration (`@c:4`) read from the
      tree: the builtin's precision node on a line of its own, not every
      line's text split by `splitNote` and matched before the sheet is read.

  Resolved: `constantDeclarationOf` (reading/lineSyntax.ts) reads a
  statement's node: an `@` name with its precision node (`@c:4`), or one
  converted with `to` (`@a_0:3 to angstrom`, `@a_0 to angstrom`), and nothing
  else. The declarations reader goes over every statement in the tree, at any
  depth, and keeps each constant's first declaration by its line
  (`SheetReader.declarations`), which the line's note is then taken from
  (`declarationInfo`); an `@constants { }` block asks its lines' nodes too.
  `parseConstantDeclaration` and `CONSTANT_DECLARATION` are gone. Side by side
  first, over the whole suite: the same declarations, on the same lines. Two
  edge cases, in no sheet of the suite, now read as what they are: a line of
  prose that looks like one (`@c:5` in `@text(Notes) { }`) no longer declares
  `@c` for the sheet, and `@c to km/s + 1`, a calculation, no longer declares
  the unit "km/s + 1" (a test says the first).

- [x] **5c. An unpacking's names as targets** (2026-12-12, from
      `TOKENS.md`, step 5): an unpacking's names as targets of their own in
      the tree (`@tuple(r:3, theta:deg)`: each an assigned node with its
      settings), so `parseTupleName` reads nodes, not each name's text lexed
      again (`assignedOf`).

  Resolved: in an unpacking's call, each name with its settings (and nothing
  else) is an assigned node with its setting nodes, the spaces around it
  kept outside it (`unpackedCall`, shapes.ts); what isn't a name (`2x`) stays
  its tokens. `Target.unpacked` gives each name as typed and, if it's one,
  read (`UnpackedName`), in place of `entries` (now a function's parameters
  alone); `parseTupleName`, the engine's names a line assigns, the sheet's
  index and `@solve`'s systems take these, and `assignedOf` is gone. Side by
  side first: every unpacking in the sources, docs and showcase, with edge
  cases (spaces, `2x`, an empty name, `:3.5`, a label, a template), and the
  whole suite read each name the same both ways. The schema is 16 (the tree's
  shape); outputs unchanged.

- [x] **5b. Settings read by their shape** (2026-12-12, from `TOKENS.md`,
      step 5): `declarationOf` reads a setting node by its shape (a number, a
      word, a unit node, a string, a call), not its text by regex
      (`TEMPLATE_USE`, `IS_DIGITS`, a label's quotes): `Target` carries
      its setting nodes, and so do what's kept of them (a function's
      `returnSettings`, `nameSeries`'s). Side by side over the corpus and
      the suite first: the same declaration from both, for every target.

  Resolved: `readTarget` reads each setting node into a `TargetSetting`
  (shapes.ts) by its shape (`SETTING_SHAPE`): a lone string is a label (its
  words, between its quotes), a lone call of a name with no brackets in its
  arguments a template (its name and arguments), a lone number of digits
  only sig figs, and anything else is read by its text (`exact`, `sci`, a
  module's word, a unit). `declarationOf` takes these, and so do a
  function's head and its `returnSettings`, `ModuleHost.nameSeries`, and
  series' check for its own sig figs; `isDisplayNameSetting` asks the shape.
  `TEMPLATE_USE` is gone, and series' `WHOLE`. Side by side first: the old
  reading of the text and the new one of the shapes gave the same
  declaration for every target in the sources, docs and showcase (105
  settings and 23 unpacked names, edge cases included: `:3.5`, `:1e3`,
  `:f(g(x))`, `:@c(x)`, `:""`) and through the whole suite. Outputs
  unchanged.

- [x] **5a. A target's settings as setting nodes** (2026-12-12, from
      `TOKENS.md`, step 5): `Target.settings` becomes setting nodes (sig
      figs, a unit, notation, a label, a template, a module's).

  Resolved: the tree holds each of an assigned name's or a function head's
  settings as a `setting` node, its `:` and what's after it up to the next
  (`v:3:km/h` → `v`, `:3`, `:km/h`; `:"Moles"`, `:massName(H2O)`, `:ijk`),
  where they were the target's own tokens (`targetNode`, shapes.ts).
  `readTarget` takes each setting's text from its node, the same strings as
  before, so everything that reads them is unchanged, and outputs are too;
  the schema is 15 (the node kind). Reading the nodes by their shape is
  5b's.

- [x] **4d. The editor's hovers and suggestions from the tree** (2026-12-12,
      from `TOKENS.md`, step 4): the editor's hovers and suggestions from the
      token under the pointer, read from the whole line's tree, not by
      patterns on the text before it (`BUILTIN_BEFORE`, `UNIT_PLACE`, a
      namespace before a dot, `IN_BRACES`). A braced name being typed,
      `{dietz` (`BRACED_SO_FAR`), is chemistry's syntax, in prose too, so its
      suggestions are its kind's to give (step 6). After 4e, so it suggests
      bare builtins in text and the words a chain can take next.

  Resolved: hovering reads the whole line in its place (a block on one
  line's pieces too) and takes the token under the pointer (`hoverAt`,
  exported for tests): a word of an `@` name, the path up to it resolved
  in the builtins' tree (`@chem.mm.Na`; a constant of your own); a block
  opener's name, the word under the pointer (`@align.only.val {`: only); a
  unit's word; a namespace's member, a word after a name and a dot; a
  name; a keyword; a name in a formula, a species'. `BUILTIN_BEFORE`,
  `UNIT_PLACE`, the namespace pattern and `IN_BRACES` go. Prose's text, a
  note, a number say nothing, but prose's values and bare calls do
  (`{{E_0}}`, `@name(E_0)`), where hovering said nothing in prose before.
  Suggestions already came from the line's tokens (typing.ts); now `@na`
  in text (prose, a heading, a title, a label) suggests the builtins called
  there (functions and namespaces, `@name`, `@show.` and its words; not a
  constant alone, a block or a layout's word), and after `@sci.`, `@show.`
  the words a chain takes next (4e-ii, 4e-iii). `{dietz` stays for step 6.

- [x] **4e-iv. A block on one line** (2026-12-12, from `TOKENS.md`, step
      4e): a block's body on its opener's line, `@center { x = a + b }` (any
      block: a statement and its `}` after its `{`). Builtins' names are
      reserved: a constant can't take one (`@center`, `@show`), and says so.

  Resolved: a line that's a block's `@` opener (its name, then its `{`,
  nothing between), whose `{` the line's last `}` closes, a note after it,
  is read as the lines it would be: its opener, its body, and its `}` with
  what's after it (`stepLine`'s `Step.pieces`, stream.ts). So the tree has
  the same block as on three lines, and reading, the outputs and the
  editor's colours are the same as for one; a block in its body can be on
  the line too (`@center { @show.only.name { F } }`). The reader counts a
  sheet's lines by their endings, so the block and its line are on the
  same line, and a note after its `}` is the block's. Not one: raw LaTeX's
  (`@latex { … }`, as before), a line with more than the name before its
  `{` (`@chem.species edta = {EDTA^4-}`), or one whose last `}` doesn't
  close its `{`. The language tree says it (an example, `@scope(Lighter) {
  m = 1.00 kg }`), and the showcase has one. Reserved names: a layout's
  words are since 4e-ii, `@show` as `@steps` was.

- [x] **4e-iii. `@show`, and step words on a layout's chain** (2026-12-12,
      from `TOKENS.md`, step 4e): `@steps` as `@show`, and step words on a
      layout's chain (one chain of a block's words: a layout, display words,
      step words, read as one opener; with step 5, its words as nodes).

  Resolved: `@steps` is `@show` (`@show.only.name.val { F }`, in text too),
  and `@steps` is no longer read. A layout's chain takes step words after
  its first word, in any order with its own: `@align.only.name.val {` lines
  the equations up and shows those steps, read as a `@show` chain of the
  step words in the order written (`StepsSyntax.wordsOf`), the same as a
  `@show` block inside the layout would show. Its messages name the whole
  chain (`@center.only shows nothing: …`); on a title page a step word
  does nothing, and is warned of as a display word is. The opener is one
  `blockName` token as before, read whole by `LayoutSyntax`; step 5 makes
  its words nodes. Hovers resolve a step word on a layout's chain, and
  after `@align.` the suggestions are the layout words and step words not
  chosen yet (`Member.chainable`). The language tree, docs, showcase (an
  `@align.only.name.sym.val` block), AI primer and tests are written the
  new way; outputs are otherwise unchanged.

- [x] **4e-ii. Layouts bare** (2026-12-12, from `TOKENS.md`, step 4e):
      layouts bare, `@layout` gone, `columns` for `column`; one chain of a
      block's words (a layout, display words, step words), read as one
      opener node (and with step 5, its words as nodes).

  Resolved: a layout block opens with its words written bare and chained,
  the first one of them: `@center {`, `@list(1).multiline {`,
  `@columns(3).list {`, `@sci.align {`, `@hidden {`. `@layout.…` is no
  longer read (no namespace `layout`), and `@column` is `@columns`. Each
  word is a builtin at the top of @ (`LayoutWordMember`, which chains), so
  its name is reserved for a constant, and hovers and suggestions find it:
  after `@sci.` the words not chosen yet. A word after the first that isn't
  one is named (`@center.bold: bold isn't a layout's word`); messages write
  the words as `@list`, `@sci`. The opener was one `blockName` token
  already, so the tree is unchanged (the schema's descriptions say it). The
  language tree, docs, showcase, templates, AI primer and tests are written
  the new way; outputs are unchanged (the golden snapshots of the reference
  examples are the same, under their new names). Step words on the chain
  are 4e-iii's.

- [x] **4e-i. A builtin call in text** (2026-12-12, from `TOKENS.md`, step
      4e): a builtin call in text read by the tree as a call node (an `@`
      starting a word, a builtin's name, its brackets), drawn by its owner
      through the hook a citation uses (`fillTextToken`, as a node);
      `{{@…}}` stops being read; the editor colours it in prose.

  Resolved: the tree reads a call in prose, a heading, a title, a note, a
  label in quotes and `$…$` as an `inlineCall` node (`callAt`: an `@` not
  after a name's character, a dotted name, then `(`, `[` or ` {`, to its
  closing bracket), its expression's tokens inside. It's drawn as a
  `{{ }}` value is, by the same path (`isValueNode`: worked out where the
  text is, an error marked and left as typed), so `@name(L)`,
  `@steps.only.name.val { F }` and `@name(@g)` (its symbol, g) are drawn
  bare. As Emily decided, `{{ }}` still holds any expression, so
  `{{@name(L)}}` draws the same. A module's own token is read first, so
  `@cite[1]` is still a citation; a constant alone, `@g`, stays a word, its
  value `{{@g}}`; `a@b.org` and an unclosed `@name(L` stay as typed, and
  `\@` writes an `@` that isn't a call. A string on a calculation line
  isn't read for calls (it's a value, not text). The editor colours a call
  in prose as its expression, as it does a `{{ }}` value's. The language
  tree's text-values topic and `@name` say it; the sample sheet's prose
  `@solve(equation, unknown)` (now a call) is reworded. The schema is 14
  (the node kind).

- [x] **4c-iv-d. One way for a module to fill its tokens in text**
      (2026-12-12, from `TOKENS.md`, step 4c-iv): `EngineModule.markupText`
      (a module's notation in a display name or a text value, chemistry's
      alone) goes for `fillTextToken`, which a sheet's text asks: one way for
      a module to fill its tokens in text, wherever the text is from. A
      citation in a label or a text value is then cited too (decided:
      builtins are drawn wherever text is, 4e).

  Resolved: `markupText` goes, the hook and its export; text not from a
  sheet's line (a display name, a text value, a table's label) is filled by
  `withModuleTokens`, each token as its module draws it (`fillTextToken`),
  with the sheet's own modules where the calculator has them. Chemistry's
  `withFormulas` and the tree's `fillTextTokens` go (`fillTokens` does both).
  The one change in what's drawn, as decided: `@cite[1]` in a display name or
  a text value is cited, `Depth from (Smith and Doe, 2020)`, where it stayed
  as typed; the references topic says a citation works wherever text does.
  Every other output of the corpus and the visual sheets is unchanged.

- [x] **4c-iv-c. Notes carried as segments** (2026-12-12, from `TOKENS.md`,
      step 4c-iv): Notes carried as segments too (a calculation's, a
      block's, a card's entries', a trace line's, a module's block's), so the
      outputs draw every sheet's text from segments (`titleSegments` on a
      string stays only for text not from a sheet's line, 4b-iv-c: a card's
      title, a reference's entry, a table's cells).

  Resolved: a block's note (`Noted.note`: a calculation's, a `{ }` block's,
  a layout's, a card's and its entries', an import's, a module's block's) is
  `Segments`, made as the sheet is read from its line's note (`Line.note`,
  `noteOf`; none if it has none), which modules' readers take too
  (chemistry's, formula's, series' tables). The outputs draw it as they draw
  titles (`Segments`, `segmentsToLatex`, `segmentRuns`; `SegmentsView` for a
  module's view, through `plugin.ts` with the `Segments` type); a heading's
  ` — ` goes before it as text of its own (`withTextBefore`). A trace line's
  note stays the engine's words (a solved system's `solving for …`, not a
  sheet's line), made into segments where it's drawn. LaTeX unchanged; two
  changes in Word, both of a note with markup in it: the note column is
  sized by what's drawn (`$x$` counts one character, not three), and a note
  in a Word `@layout.align` row is its words (`a_1`), where it showed its
  markup (`$a_1$`).

- [x] **4c-iv-b. Segments made from the text's nodes** (2026-12-12, from
      `TOKENS.md`, step 4c-iv): The segments made from the statement's
      nodes, not from the filled string (a value node its value's maths; a
      module's token, a citation or a formula, as the module draws it,
      through a hook in place of `fillText` and `markupText` on a sheet's
      text), so `withValues` goes for text and titles. Run side by side over
      the corpus first.

  Resolved: `titleSegments` takes what's filled in (`TextFills`): a value node
  is a maths segment of its value's LaTeX (in inline maths, a group in it,
  `mathsTex` filling it), and a module's token is what the module draws in its
  place, read as text in the token's emphasis. A module answers for its tokens
  with `EngineModule.fillTextToken(kind, typed)` (references, a citation;
  chemistry, a formula, `formulaText`), in place of `fillText` on the whole
  text, which goes. `SheetReader.drawnWithValues` makes a block's text and
  title so, never filling a string; `withValues` stays for a table's cells
  (strings still), filling tokens then values by the same answers
  (`fillTokens`). What's wrong is the first token, else the first value, as
  before. Side by side (each block's segments and error made both ways, over
  the corpus, the visual sheets, sheets of edge cases and the whole suite):
  the same, 385 texts in 232 sheets; outputs unchanged, byte for byte.
  `markupText` stays for text not from a sheet's line (4c-iv-c).

- [x] **4c-iv-a. Blocks carry their text and titles as segments**
      (2026-12-12, from `TOKENS.md`, step 4c-iv): Blocks carry segments to
      the outputs, so `Title`, LaTeX and Word draw them and read no text
      (`titleSegments` on a string stays only for text not from a sheet's
      line, 4b-iv-c).

  Resolved, for a block's text and title: a heading's and a paragraph's text,
  and a `{ }` block's and a layout's title, are `Segments` (`sheet/segments.ts`,
  moved from `output/textSegments.ts`), made as the sheet is read
  (`SheetReader.drawnWithValues`, `titleWithValues`; a function block's title
  its signature as maths, `mathsSegments`); a block with no title has none
  (`titleOrNone`), not `''`. The app draws them with `Segments`, LaTeX with
  `segmentsToLatex`, Word with `segmentRuns`; `Title`, `titleToLatex` and
  `titleRuns` stay for text not from a sheet's line (a note, a card's title, a
  module's words). Tests read a block's text written back (`written`,
  `writtenBlocks` in `test/helpers.ts`). Outputs unchanged: the LaTeX and Word
  of every corpus sheet and the visual sheets are the same, byte for byte. The
  segments are still made from the filled string (4c-iv-b makes them from the
  nodes), and notes are still strings (4c-iv-c).

- [x] **4c-iii. The editor's value being typed, from the tree**
      (2026-12-12, from `TOKENS.md`, step 4c; the schema's version goes up to
      13): The editor's own value patterns (`VALUE_BEING_TYPED` in
      `language.ts`, the last `{{` before the cursor in `intellisense.ts`) go:
      the value node under the cursor, from the line's tree.

  Resolved: a value not closed, `{{c_` to the end of the text, is an
  `openValue` node (its `{{` and its expression so far), as a call not closed
  is an `openCall`; a label in quotes not closed, `"Moles in {{V`, an
  `openString`. Suggestions find the open value at the end of the line so far,
  read in its place (`typing.ts` `openValueAtEnd`), in prose, a heading,
  inline maths or a label, and read what's typed from its expression's
  tokens; `inValue`, `VALUE_BEING_TYPED` and `typingInValue` go. An open value
  isn't filled in (it's shown as typed); an open label says so as a calculation's
  error, `A " is never closed`, in place of the maths library's. One change in
  what's drawn: a stray `{{` never closed takes the rest of its text with it,
  shown as typed (maths or emphasis after it isn't drawn).

- [x] **4c-ii. Values in inline maths and in labels in quotes**
      (2026-12-12, from `TOKENS.md`, step 4c; the schema's version goes up to
      12): `{{` switches any mode that holds text to the expression mode,
      inline maths and labels in quotes included: inline maths a node of its
      LaTeX and values, a label in quotes a node of its text and values, so a
      value in either is filled in (today "Inside $…$, {{…}} is left alone",
      the language tree says: that changes). A display-name template's
      `{{parameter}}`s (`fillWords`, the last of `VALUE_IN_TEXT`'s replacing)
      are its value nodes too.

  Resolved: inline maths is a `maths` node (its `$`s, `tex` tokens of its
  LaTeX, and value nodes), in place of the `maths` token; a label in quotes a
  `string` node (its `"`s, `string` tokens of its words, and value nodes), in
  place of the `string` token: `lexer.ts` `withValueNodes` reads both, and
  `valueAt` a value (moved from `lines.ts`). `fillValues` fills a value in
  maths too, telling its `fill` so: the reader and display names put it in as
  a LaTeX group, `{…}`, there (`filledValueTex`), and as `$…$` in words; a
  template's parameters are filled by it as well, so `VALUE_IN_TEXT` is only
  the tree's. Maths's LaTeX over a line break is split as text is, its node
  the one thing. The editor colours a maths node's `$`s as LaTeX and a
  label's quotes as its words, as before; an import's file is its string
  node's words. The language tree says a value in maths goes in as its LaTeX,
  with an example; the showcase has one (`$v_f^2 = {{v_f^2}}$`), its page
  looked at in LaTeX and Word. Blocks the same over the corpus but for the
  new lines; golden outputs unchanged.

- [x] **4c-i. Filling values in text from the tree's value nodes**
      (2026-12-12, from `TOKENS.md`, step 4c): filling values in walks value
      nodes, and `VALUE_IN_TEXT`'s replacing in `sheetReader.ts` and
      `displayNames.ts` goes.

  Resolved: `tree/text.ts` `fillValues` fills each value node the tree reads in
  some text from its expression as typed; `sheetReader.withValues` and a
  display name's `tex` use it in place of `outsideMaths` and `VALUE_IN_TEXT`
  (no longer the engine's: `outsideMaths` is only a module's, through
  `plugin.ts`). A display-name template's parameters (`fillWords`) still
  replace `VALUE_IN_TEXT` on the words, maths and all, until 4c-ii makes a
  value in maths a node. Side by side over the corpus's lines and paragraphs
  and hand-written edges (1,294 strings): the same, but for a value written
  in a bare address, `https://x.y/{{a}}`, which is the address's (as
  4b-iv-b decided for its underscore); blocks identical.

- [x] **4b-iv-d. Block titles and table cells read as text whole**
      (2026-12-12, from `TOKENS.md`, step 4; the schema's version goes up to
      11): Block titles' text, `@scope(**a** b) {`, and a table's cells
      (`CONTENT.cells`) read as text whole, as a line's text is. (The last
      part of 4b, prose markup as tokens and nodes.)

  Resolved: a block's title is a `title` node (the `title` token goes) of its
  text's tokens, as `textTokens` reads a line's text (`lines.ts`
  `titleTokens`); the codec reads the text each title or cell holds with its
  emphasis paired (`text.ts` `readHeldText`; `unreadText` takes it out again
  for a statement from JSON), each on its own, so a mark doesn't pair across
  a cell's `|`. The heading reader finds a title's node; the editor colours
  it as one piece, as it coloured the token. Side by side over the corpus and
  the edges sheet (with titles and cells holding emphasis, maths, values and
  links added): blocks identical.

- [x] **4b-iv-c. Text not from a sheet's line read by the same reader**
      (2026-12-12, from `TOKENS.md`, step 4): Text not from a sheet's line
      read by the same reader: a note, an info line's maths
      (`splitInlineMath` in the app's lines), a plot's words
      (`plotGraph.ts`), display names and `wordsTex` (engine/core), a
      module's filled-in citation; and chemistry's `withFormulas` reads
      formula tokens, not its own pattern.

  Resolved: `tree/text.ts` reads such text with the tree's own `textTokens`,
  through four helpers: `splitInlineMath` and `outsideMaths` (inline maths
  where the tree reads it: a `\$` is a dollar, and a dollar in a value,
  `{{"$x$"}}`, is the value's), `wordPieces` (words and their subscripts,
  `F_net_x` → F, net, x) and `fillTextTokens` (a module's token in text
  filled in). The engine (`wordsTex`, `stringTex`, display names), the app's
  info line, the series' plot labels (`wordsSvg`), chemistry's `withFormulas`
  (its `formula` tokens) and the references' citations (their `citation`
  tokens) use them, through `plugin.ts` for a module; `syntax/text.ts`'s
  `TEXT_SUBSCRIPT`, `outsideMaths` and `splitInlineMath`, chemistry's
  `FORMULA_IN_TEXT` and the references' `CITATIONS` go. (A note was already
  drawn by `titleSegments`, since 4b-iv-a.) Chemistry's `REACTION_LINE` moved
  to its `syntax.ts`, so `chemistry.ts` can take `CHEM_TOKEN` from
  `grammar.ts` without a cycle. Side by side over every line of the corpus
  (1,047 strings) and hand-written edges: formulas and citations filled the
  same; words the same but for what 4b-iv-b decided for headings (a value,
  `{{t_0}}`, and an address keep their underscore: they're not words), now
  in display names and plot labels too; inline maths the same but for a
  dollar inside a value. Golden outputs unchanged.

- [x] **4b-iv-b. Subscripts in words and addresses as the tree's tokens**
      (2026-12-12, from `TOKENS.md`, step 4; the schema's version goes up to
      10): Blocks carry segments, read once as the sheet is read, to the
      outputs, so `Title`, LaTeX and Word draw them and read no text; a
      subscript in words and a bare address read by the tree's reader too
      (tokens of their own, staying in runs), so `titleSegments`' own patterns
      (`TEXT_SUBSCRIPT`, `TEXT_ADDRESS`) go.
  Resolved: text's tokens (`markupAt`, lines.ts) now hold a `subscript` token
  for `_z`, `_{max}` after a letter or digit (`SUBSCRIPT_IN_WORDS`,
  `isSubscriptBase`), and an `address` token for one in words (`TEXT_ADDRESS`,
  now ending before the emphasis marks it's in, so `**https://…**` is a bold
  address); a link's text can hold both. `titleSegments` makes its segments
  from the tree's parts alone: a subscript token is a subscript (or a module's
  maths), an address text, as typed. Side by side first, with the reading it
  replaces: every string field of every block of the corpus, the edge-case
  sheet and hand-written cases (subscripts beside emphasis, maths, escapes and
  addresses, a bold address, an address in a link) read to the same segments
  but one: a value that can't be worked out, `{{t_none}}`, "stays as typed",
  as the language says, so `t_none` in it is no longer drawn with a
  subscript (the behaviours golden's LaTeX updated: `\{\{t\_none\}\}`).
  Blocks carrying segments moved to 4c, where they're made from the
  statement's nodes, values included, rather than read again from a string;
  `TEXT_SUBSCRIPT` stays for the text 4b-iv-c reads (`wordsTex`, a plot's words).

- [x] **4b-iv-a. The outputs' text read by the tree's reader** (2026-12-12,
      from `TOKENS.md`, step 4, the first part of 4b-iv, "One reader: text
      read once, by the tree, into segments"): `textSegments.ts`'s own
      reading goes. Its side-by-side test and the `emphasised` it runs beside
      go, and so does its one known difference: emphasis no longer pairs
      across a link's brackets (`*a [b* c](…)`), as in CommonMark.
  Resolved: `titleSegments` reads its text's maths, emphasis and links from
  the tree (`readTextParts`, tree/text.ts: a line's text tokens, its emphasis
  paired into bold and italic nodes), not by its own patterns (`EMPHASIS_RUN`,
  gone; `splitInlineMath` and `TEXT_LINK` no longer read there). Subscripts
  and bare addresses are still read from each piece's words (4b-iv-b). Side
  by side first, with the reading it replaces: every string field of every
  block of the corpus and of a sheet of edge cases (3,258 strings, values
  filled in, formulas as maths) read to the same segments, but the one
  decided: a mark in a link's text pairs only with one in it, `*a [b* c](…)`
  showing both `*` (a test in document.test.ts). The rest of 4b-iv is split
  into parts in `TOKENS.md`. Outputs unchanged (the golden tests).

- [x] **4b-iii. Text read whole, its emphasis as nodes** (2026-12-12, from
      `TOKENS.md`, step 4; the schema's version goes up to 9): Emphasis
      paired by the parser over a unit (a line, a paragraph), as nodes, by
      the nesting rules `textSegments.ts` has now; a mark nothing pairs stays
      text. A unit's lines keep their own tokens (the editor reads a line at a
      time), so an atom written over a line break, `$a +` ⏎ `b$`, a link's
      text over two lines, is read here too, over the unit, as the outputs
      read it from the joined text.
  Resolved: a statement that says text (`readsText`: a kind whose content is
  text or a heading's) is read by `tree/text.ts`, as an expression's statement
  is read into nodes: its lines' text joined as a paragraph's reader joins
  them (a quote's `>  two` keeping ` two`, comments left out), read into
  tokens whole, its emphasis paired, then each line break put back in place of
  its joining space. A token a break falls in is cut there: text is text on
  each line, and markup (maths, a value's token) is an `overLines` node of
  its pieces and the break. Marks pair by `textSegments.ts`'s rules, ported
  (`runMarks`), into `bold` and `italic` nodes around their marks and what's
  between (`***both***` bold around italic); a mark nothing pairs is a `text`
  token. Each line keeps its own tokens, a run of marks an `emphasis` token
  (the editor's), and a statement from JSON has its text's nodes taken out
  again to find its lines (`unreadText`). Side by side with the outputs'
  reading (`output/emphasis.sideBySide.test.ts`, kept until 4b-iv): every
  text statement of the corpus, and edge cases (nesting, `***`, unclosed and
  spaced marks, escapes, maths and values beside marks, emphasis, maths and a
  link over line breaks, a comment inside bold, an item and a quote over
  lines), read to the same pieces in the same emphasis and link, but one,
  decided: a mark in a link's text pairs only with one in it (as in
  CommonMark, a link's brackets come first), so `*a [b* c](…)` pairs neither
  `*`; the outputs still read it the old way until 4b-iv. Outputs unchanged
  (the golden tests).

- [x] **4b-ii. A text block's kinds of line and units** (2026-12-12, from
      `TOKENS.md`, step 4; the schema's version goes up to 8): A `@text`
      block's lines: their leading marks as tokens (`#`s, `-`, `1.`, `>`,
      `---`, `$$`), each a kind of line of its own, and a paragraph's lines
      one unit, read whole, its line breaks tokens inside it.
      `reading/markdown.ts` reads the kinds and units, not patterns on the text.
  Resolved: in a text block (its own context, `prose`; a title page's lines
  are a context of their own, `titlePage`, each a line of prose, as they were
  read), a line is a `textHeading`, `quote`, `bulletItem`, `numberedItem`,
  `rule`, `displayMaths` or `displayMathsEnd` (`…$$`), told by the patterns
  `syntax/text.ts` had, its mark a `marker` token (a heading's `#`s `marks`).
  A kind of line declares its marks (`LineSyntax.mark`, `endMark`), read
  around its content (`markedTokens`, lines.ts): the sheet's `> paragraph` is
  one too, so `CONTENT.paragraph` is gone. A context can group its lines into
  units (`ContextInfo.grouping`): a text block's are a paragraph's lines up to
  a blank line or a line of another kind, a quote's `>` lines and the prose
  after them, a list's item and the prose after it, and displayed maths from
  its `$$` to the line ending with `$$`, blank lines too; a comment is among
  them. The codec gathers a unit's lines into one entry, a statement over its
  lines as a continued line's is (a one-line unit is a line's entry, shared
  as before); the editor still reads a line at a time, each line's tokens its
  own. `MarkdownReader` reads each item by its kind, a unit's lines from its
  statement, with no state but the lists open. In the editor, a text block's
  heading is coloured as a heading and its marks as marks. Side by side
  first: every corpus sheet and a sheet of edge cases (`>  two spaces`, `>`
  alone, comments in paragraphs and maths, blank lines and `- c$$` in
  displayed maths, `$$$$`, unclosed maths, nested and renumbered lists,
  `#######`, `- - -`, a title page with `#` and `>`, two blank lines in
  columns, a layout inside a text block) read to the same blocks. An atom
  over a line break, `$a +` ⏎ `b$`, is still read from the joined text by the
  outputs; reading it over the unit is 4b-iii's (TOKENS.md). The showcase has
  displayed maths over two lines.

- [x] **4b-i. Text's atoms** (2026-12-11, from `TOKENS.md`, step 4; the
      schema's version goes up to 7): Text's atoms: a run of emphasis marks (`*`, `**`) a token;
      an escape, `\*`, `\_`, `\$`, a token (`\$` new: a plain dollar, so
      `\$5` isn't maths, for inline maths wherever it's read); a link,
      `[text](https://…)`, a node of its brackets, its text's tokens and
      its address. Readers unchanged; the schema's version goes up.
  Resolved: text's tokens (`textTokens`, `markupAt` in lines.ts) now hold an
  `escape` token for `\*`, `\_` and `\$` (`ESCAPED_MARKS`), an `emphasis`
  token for each run of `*`s, and a `link` node: its `[` and `]`, its text's
  tokens, then `(`, an `address` token and `)`. A link's text is words only
  (text, emphasis, escapes): maths, a value or a formula in it makes no link,
  as the outputs read one. New: `\$` is a plain dollar. `INLINE_MATHS` neither
  starts nor ends at one (`$x\$y$` is maths with LaTeX's dollar in it), and
  each place words are drawn shows it as `$` (`unescapeMathsMarks`: prose,
  headings and titles in the app, LaTeX and Word, labels, display names, plot
  words). It's in the language tree with an example, and the showcase sheet
  has one: both exports show "$5". The readers are unchanged. In the editor,
  a link's brackets are coloured as brackets. Side by side first: every
  corpus sheet, cut short too, and edge cases (emphasis, escapes, links with
  maths or a value in their text, links in headings, titles and cells, maths
  with `\` in it) read to the same blocks and the same LaTeX document as at
  the last commit, but for the two cases that write `\$`.

- [x] **4a-ii. What still read a line's text after 4a** (2026-12-10, from
      `TOKENS.md`, step 4): What still reads a line's text: the matchers that decide how a line is scanned (a
      heading's `#`s, a paragraph's `>`, `@latex {`, an opener's `{`,
      `readTitled`, `LAYOUT_SYNTAX`, `STEPS_SYNTAX`, `CONSTANTS_OPENER`,
      modules'), since a line's kind decides its scanning mode, so they
      can't read tokens that mode makes; a line's note (`Line.parts`,
      `splitNote`) where the entry's `note` token holds it; the readers'
      `readTitled` (the opener's `blockName` and `title`); and declarations'
      `splitNote` over every line's text before reading. Decide whether a
      first scan, before the kind, reads the marks a kind is told by.
  Resolved: a line's body and note come from its tokens (`notedOf` in
  lines.ts: what's said between its layout, and its `note` token), not a
  copy of the scanner's split kept beside each node; so a tree through JSON
  has them too, a continued line's trailing comma is left out as a part
  (`notedOf(line, comma)`), not by splitting its text again, and
  `Statement.noted` is always there. The readers read a titled opener,
  `@scope(## Box) {` or `@text {`, from its tokens (`titledIn`: its
  `blockName`, and its title between its brackets), not `readTitled` on the
  text. The matchers keep reading the line's text, scanned once: decided
  with Emily in "A line's kind is told from its text, scanned once", with
  a test that the kind and the tokens agree (`tree/lineKinds.test.ts`; a
  matcher changed to take a line its kind's reading doesn't make fails it),
  and a first scan of leading tokens planned in step 6c. Declarations' and
  layouts' members go with step 5 (they're settings). Side by side first:
  every corpus sheet, 6 cut-short copies of each, and sheets of edge cases
  (titled openers with and without titles or spaces, `@scope(x) y {`,
  notes on headings and paragraphs, continued lines with notes, a comment
  and a trailing comma) read to the same blocks as at the last commit.

- [x] **3. The lexer split into scanner and parser** (2026-12-10, from
      `TOKENS.md`; the schema's version goes up, with no migration), in
      parts: 3a, calls and open calls made by the parser; 3b, units as
      nodes; 3b-ii, names as `word` tokens; 3c, `@` names as nodes; 3d,
      modules' parse rules; 3e-i, units by a parse rule; 3e-ii, a line
      scanned alone.
  Resolved: in those parts, each above.

- [x] **The syntax tree and semantic layer** (2026-11-28, Emily;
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
      Resolved (2026-12-10): steps 1 to 6 done as above; what was left (the
      text rewrites still done on a line, the `parse…Name` functions, the
      working, sig figs, uncertainty and LaTeX walking our nodes) moved to
      `TOKENS.md`, step 7 (7a, 7c).
- [x] **The text-splitting helpers on nodes** (2026-12-07). Five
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
      Resolved (2026-12-10): steps 1 to 3 done as above; the rest (a plot's
      dataset, `@solve`, the editor's grid, then the helpers) moved to
      `TOKENS.md`, step 7b.
- [x] **One harmonious structure** (2026-11-17, from the
      codebase-wide audit). Remaining items:
      - Step 5 sub-items: hovers (`BUILTIN_BEFORE`, `UNIT_PLACE`, a namespace
        before a dot, `IN_BRACES`), which could read the token under the pointer
        from the whole line; and braced names, `{dietz` (`BRACED_SO_FAR`),
        which are chemistry's syntax, in prose too, so belong to a hook of the
        module's for its own suggestions.
      - Step 6: constants as `words()`, patterns with `src`/`named`, file by
        file as each is touched.
      Resolved (2026-12-10): the hovers and braced names moved to `TOKENS.md`,
      step 4d (a braced name's suggestions its kind's, step 6). Constants as
      `words()` and patterns with `src`/`named` are a convention in CLAUDE.md,
      checked by `src/lib/literals.test.ts`, whose `KNOWN` lists what's left.
- [x] **Units read from the library's parts, not its text**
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
      Resolved (2026-12-10): moved to `TOKENS.md`, step 8 (units read from
      parts, never from the library's text).
- [x] **A line's settings handed to chemistry's typesetting, not
      set as page-wide state** (2026-12-09, from the codebase review).
      `EngineModule.beginLine`, `useLineSettings` and `endLine` exist only so
      chemistry can set and clear globals (`setSpeciesNames`,
      `showSpeciesOnLine`: chemistry/module.ts) that its species' LaTeX reads.
      Hand the sheet's species names and the line's display setting
      (`m:formula`, `m:name`) to the typesetting where it's asked for, and the
      three hooks and the globals go. Behaviour-neutral, golden tests proving it.
      Resolved (2026-12-10): moved to `TOKENS.md`, step 6d (what a part needs
      from its line or sheet is handed to it where it's asked).

## Plots and data

- [x] **A `@graph` of functions, as a graphing calculator draws them** (2026-12-14, asked for directly):
      "a function can be input, such as y = x^2, or even just x^2 and it plots
      the function in a graph … It can take multiple functions and the
      functions lines can be styled (such as dotted lines, colours etc.).
      intervals can be specified, and discontinuities and intercepts are
      marked"; then a sheet's own `f(x)`, axes at one scale, asymptotes grey
      and horizontal and oblique ones too, and the graph square, −10 to 10.
  Resolved (2026-12-14): the graph module (`src/modules/graph/`, requiring
  series). `@graph(x^2, g = sin(x), f(x), sqrt(x), 0 <= x <= 4; x from -5 to 5,
  colour g red, line g dotted)`: each function in x (the graph's own; every
  other name the sheet's), named by `name =` or a sheet function's name, an
  inequality after one its interval (`<` an open end, `<=` a closed one), its
  settings after `;` (`graph-settings` in the language tree; dots and
  coordinates toggled apart). analysis.ts samples each curve and finds where it
  breaks (vertical asymptotes, jumps, holes, by bisection and following the
  approach), its zeros and touches, where two meet, and horizontal or oblique
  asymptotes from far, irrational points checked between. It's drawn as series'
  plot figure, which gained what it needs: curve pieces, a dash and colour per
  curve, marks (dots, open or closed, and labels placed so none overlaps:
  `labelPlaces`, shared by the SVG and LaTeX), asymptotes in grey dashes, axes
  through the origin, and axes at one scale (`equalAxes`): a square area
  (`EQUAL_AREA`, `plotFrame` sizing the drawing, Word's picture and the app's
  view around it, LaTeX's `scale only axis`), x and y both −10 to 10 with the
  origin in the middle unless no curve passes through it. Under the graph, its
  points listed by function and kind. Kept between runs unless it reads a
  sheet function. A ⚙ beside it, as a plot has, opens a panel of its settings:
  series keeps the calls with a menu (`settingsMenus.ts`, `@plot` its own) and
  graph adds `@graph` through its public face (`addSettingsMenu`); a function's
  colour and line stay typed, as one series' are. In `visual/showcase.txt`;
  timed in `performance/graphs.txt`.

- [x] **A series' shared uncertainty or species was typed on every member** (2026-12-09, from "Rough edges seen in the titration report"):
      A uncertainty or species for a whole series is typed on every member
      (`[2.88 pm 0.02, 3.44 pm 0.02, …]`, `[0.5105 g {KHC8H4O4}, …]`):
      `[…] pm 0.02` and `[…] {X}` are errors. With 32 pH readings it was
      left out.
  Resolved (2026-12-10): what a series' values share follows its brackets,
  once: a unit, labels (a species) and an uncertainty, `t:3:ms = [1, 2, 3] s
  pm 0.1 s`, `[…] pm 2%`, `[0.5105, 0.5231] g {KHC8H4O4}`, a range's
  `[0:300:30] s`. A value's own unit, species or uncertainty comes first, and
  only a number alone takes the shared unit; a value spread from another series
  keeps its own; a rule (`[2 * x] s`) is an error. series.ts's `withShared`
  reads it from the tree's tokens (a label is any module's token after a unit,
  so the series module names no species) and `sharing` writes it onto each
  value, worked out as typed. visual/titration.txt uses it, the pH readings now
  `pm 0.02`. sharedSuffix.test.ts.

- [x] **A product with a worded display name has no sign** (2026-12-09, from "Rough edges seen in the titration report"):
      A product with a worded display name has no sign between: `M_KHP
      Volume of NaOH_i` (`KHP.M * V_std`) reads as one phrase.
  Resolved (2026-12-09): a series' row in a rule, which isn't a variable,
  is set apart with × when its series has a display name, as a variable with
  one already was (workingTex.ts's product handler): `M × Volume of NaOH_i`.
  seriesNames.test.ts.

- [x] **A condition kept as a series says nothing** (2026-12-09, from "Rough edges seen in the titration report"):
      A condition kept as a series, `keep = [16.00 mL <= V_b <= 24.00 mL]`,
      is shown `(false, false, false, …, false, false)`: the rows it keeps are
      in the middle, so its line says nothing. Showing the count kept, or the
      rows, would.
  Resolved (2026-12-09): a series of true and false says how many hold after
  its count, `5 values, 3 true` (series.ts's `valuesWithCount`).
  seriesCall.test.ts.

- [x] **`:sci` chose a prefix and a power of ten together** (2026-12-09,
      from "Giving a plain number a unit costs it its sig figs"): `Ka:sci`
      was `(1.755 ± 0.017) × 10¹ µM`.
  Resolved (2026-12-09): in scientific notation a quantity keeps its unit's
  own prefix (valueTex.ts's `split`), as the power of ten says its size:
  `1.754e-5 M`. engine.test.ts.

- [x] **Interpolation: reading a value off the data** (2026-12-09).
      The pH at half the equivalence volume (a titration's pKa) needs the
      curve's value between two readings; today it's typed out by hand with
      the readings' numbers, `pH[10] + (pH[11] - pH[10]) * (V_half - V_b[10]) /
      (V_b[11] - V_b[10])`. Something like `@interp(V_b, pH, V_half)`.
  Resolved (2026-12-09): `@interp(x, y, x_0)`, the series module's
  interp.ts: a step at the settings stage writes each call out as the
  straight line between the two readings either side of x_0, in their own
  members, `pH[10] + (pH[11] - pH[10]) (V_half - V_b[10]) / (V_b[11] -
  V_b[10])`, so the working shows which it used and units, sig figs and
  uncertainties carry through; x may count up or down, and an x_0 outside
  its values is an error. In the language tree, with an example;
  seriesCall.test.ts. The titration report uses it (the same 4.741 ± 0.004).

- [x] **A unitless 0 in a vector of quantities** (2026-12-09,
      pendulum report): `W = <0, -m * @g>` is made, but `W + F_T` fails with
      mathjs's `addScalar` message and `cross(pos, W)` with "The units don't
      match". 0 is 0 in any unit, so it could take the others' (`<0 N, -m *
      @g>` works); at least the error should name the component.
  Resolved (2026-12-09): a tuple's or a vector's 0 among quantities of one
  kind takes their unit (math.ts's `tupleOfValues`, which @tuple and the
  vectors module both make tuples with), so `<0, -m * @g>` adds and crosses.
  In the vectors' language tree; engine.test.ts.

- [x] **A vector's components each choose their own prefix**
      (2026-12-09, pendulum report): `F_net = (−0.269 N, −97.8 mN)`. They
      should share the first's unit, as a series' values now do
      (series/table.ts's `sharedUnitCells`); vectors and tuples are the core's.
  Resolved (2026-12-09): valueTex.ts's `valuesTex` shows a tuple's
  quantities of one kind in the first's unit as it's shown (`inFirstUnit`):
  `⟨−0.269, −0.0978⟩ N`. engine.test.ts.

- [x] **A series' display name lent to other names that start with its name**
      (2026-12-09, found writing `visual/pendulum.txt`). After `L:"Length" =
      […]`, the rows of `L_s:"String length"` in a rule were shown
      `Length_{s,i}`, `L[7]` was right, but `L_sec` in a `@solve` was shown
      `Length_sec`.
  Resolved (2026-12-09): the Calculator's `shownName` reads a name as a
  series' row only at its last `_`, and only if what follows is one letter
  (a row's index): L_s_i is L_s's row, and L_sec a name of its own.
  seriesNames.test.ts.

- [x] **A formula in a plot's axis label, drawn as one** (2026-11-28,
      found in the visual check). A display name with a species in it, `n:"Count
      of {CuSO4}"`, labels its axis `Count of {CuSO4}`, braces and all, in the
      plot as it's drawn (series/plotGraph.ts's `axisLabel`, the Rendered tab and
      the Word export's picture); the LaTeX export's pgfplots label shows
      Count of CuSO₄. The drawing's label text should go through the modules'
      notation, as the LaTeX does (a module's way of writing a formula as text:
      a hook on `EngineModule` if there's none yet), so a formula reads CuSO₄
      there too. In `visual/showcase.txt` already (its log plot), so the visual
      check shows the fix. Found again (2026-12-09, `visual/titration.txt`):
      a display name in `$…$`, `D:"$\Delta\mathrm{pH}/\Delta V$"`, labels the
      Word picture's axis with the raw LaTeX, `$\Delta\mathrm{pH}/\Delta V$`
      (the LaTeX export draws it). Worked around there with `ylabel "…"`.
  Resolved (2026-12-09): a display name on the plot's picture (its axis
  labels and legend, in the Rendered tab and Word's picture) is drawn from
  its LaTeX, the same as the LaTeX export's: the new output/svgText.ts's
  `texSvg` reads it with KaTeX into MathML (as Word's equations are, omml.ts's
  `mathOf`) and writes SVG text, with scripts as lowered or raised `<tspan>`s,
  a variable's letter in italics, and a fraction a/b. Offered to modules in
  plugin.ts, and used by plotGraph.ts's `nameSvg`, falling back to the words
  if KaTeX can't read it. So `{CuSO4}` reads CuSO₄ and `$\Delta\mathrm{pH}/\Delta V$`
  reads ΔpH/ΔV; plotGraph.test.ts. The titration report's `ylabel` workaround
  is gone.

- [x] **A plot's axis label in Word shows chemistry's braces** (2026-12-09,
      seen in `npm run visual`): the showcase's `Count of {CuSO4}` axis is drawn
      with the braces as typed in Word's picture of the plot (page 7), where
      LaTeX's shows CuSO₄. The picture's labels need the modules' markup
      (markupText), as the LaTeX plot's have.
  Resolved (2026-12-09): with the item above (`texSvg`), which draws a
  display name from its LaTeX, chemistry's formula included.

- [x] **A statistic in a condition, `x[t > t.avg]`** (2026-12-09):
      `In x[t > t.avg]: Undefined symbol t.avg`, where `[t - t.avg]` in a rule
      works (`a = t.avg` first, then `x[t > a]`, does too). A condition is worked
      out with `evaluateExpression` (where.ts), which skips the line's steps
      that make a statistic; a rule's rows go through `evaluateLine`.
  Resolved (2026-12-09): the core's `evaluateExpression` (what a module
  works an expression out with) makes the statistics it names, as a line does
  (`aggregates.defineNamedIn`, after `expandDots`), so a condition's
  `t.avg` is t's mean. seriesCall.test.ts.

- [x] **Neighbouring differences and slices to the end**
      (2026-12-09). A slice's bounds must be typed numbers: `pH[2:N]` with `N =
      V_b.count` is an error, so a first derivative hard-codes the count,
      `[pH[2:] - pH[:31]]`. A negative bound from the end (`pH[:-1]`) or a
      `@diff(pH)` would make it general.
  Resolved (2026-12-09): a slice's bound below 0 counts from the end, −1 the
  last member (bounds are kept, as the rest of a slice's): `pH[:-2]` is all
  but the last, so neighbouring differences are `[pH[2:] - pH[:-2]]`
  whatever the count. memberAccess.ts's `readIndex` reads the minus; the
  slice's inside name writes it `m` (`pH__slice_tm2`), and names.ts's
  `sliceBounds` turns it into a member's number against the series' last
  (for `sliceOf`, and `inRowI`'s row form, `pH[-2:]` as pH_{i+2}). In the
  language tree (series' slices) with an example; seriesCall.test.ts. A
  member counted from the end, `t[-1]`, isn't read (a member's name holds a
  number); the titration report uses `[:-2]`.

- [x] **A style for each series of a plot** (2026-12-09). A model
      worked out as a series is drawn with points like the data (`style` is
      the plot's): a titration's 99-point model curve is a thick dotted band.
      `style V_t lines`, as `colour V_t line grey` already works. A function
      curve is always a line, but a model that's only explicit the other way
      round (volume from pH) can't be one.
  Resolved (2026-12-09): `style V_t lines`, a series' own style, the rest
  in the plot's (plotSettings.ts's `SeriesStyleSetting`, the list `styles`,
  typed like one series' colour; `seriesStyle` and plotGraph.ts's `styleOf`
  used by the drawing, its legend and the LaTeX's pgfplots). In the language
  tree from its declaration; plotGraph.test.ts. The titration report draws
  its model and its equivalence line as lines.

- [x] **An axis tick at 0 is printed `-5.55112e-16`** (2026-12-09),
      in both exports and the Rendered tab: the x axis of a plot from −0.7 to
      0.7 (a Henderson–Hasselbalch plot). Ticks should snap to the step's
      multiples. The same axis is labelled `[×10⁻¹]`, its ticks −8 … 8, where
      −0.8 … 0.8 would read better for a plain number.
  Resolved (2026-12-09): plotGraph.ts's ticks are each a whole number of
  steps (`k * step`, rounded to 12 digits), not the step added again and
  again, so 0 is exactly 0; with every tick plain, the axis needs no power of
  ten, so its labels are −0.8 … 0.8. plotGraph.test.ts.

- [x] **A series' values each choose their own prefix** (2026-12-09, from
      "Rough edges seen in the titration report"):
      `ΔpH/ΔV = (0.56 mL⁻¹, 0.27 mL⁻¹, …, 40. L⁻¹, 28 L⁻¹)`, and `[10^(-h) *
      1 M]` is `(3 mM, 1 mM, 0.0003 M, …, 1 pM, 3 × 10⁻¹³ M)`. They should
      share the first's unit.
  Resolved (2026-12-09): a series' values (its line) and a table's column
  are each shown in the first value's unit when they're all quantities of one
  kind (table.ts's `sharedUnitCells`, converting each with the library's
  `convert`): `(0.56, 0.27, …, 0.040, 0.028) mL⁻¹`, `(1500, 20, 0.5) m`.
  Values of different kinds keep their own. seriesCall.test.ts.

- [x] **A fit whose slope has no unit fails** (2026-12-09, found
      writing `visual/titration.txt`). `G = [V * 10^(-pH)]` against `V`, both
      in mL, then `gran = @plot(V, G; fit linear)`: `gran.slope` (and anything
      using it) is `Unexpected type of argument in function addScalar`, mathjs's
      own message, and the equation under the plot shows the slope as text,
      `\text{-1.7901e-5}`, without its uncertainty. Worked around by making G
      a plain number (`V / 1.000 mL * 10^(-pH)`).
  Resolved (2026-12-09): the slope of units that cancel (mL against mL, m
  against mm) is the plain number, the ratio in SI (×1000 for m against mm),
  in plot.ts's `fitTex`, where `normalise` had left it a quantity with no
  unit. `gran.slope` is (−1.79 ± 0.02) × 10⁻⁵, and `-gran.intercept /
  gran.slope` a volume; fitNames.test.ts. The report's G is in mL again.

- [x] **`max(D)` in a condition is taken row by row** (2026-12-09).
      `V_mid[D == max(D)][1]` is the first row, silently (every row's `D_i`
      equals `max(D_i)`), where `D_max = max(D)` then `V_mid[D == D_max]` is
      right. A statistic of a whole series inside a condition (`max`, `min`,
      `.avg`) should be the series', worked out once. Related: an **argmax**,
      the x where y is greatest (`[V_peak] = V_mid[D == D_max]` today).
  Resolved (2026-12-09): a series' `max(t)` and `min(t)` in a condition, or
  in a rule (`[D / max(D)]`, which divided each row by itself), is the member
  it picks before the rows are worked out: extremes.ts's rewrite is
  `withPicks`, used by `ExtremeStep`, by where.ts on the condition's parts
  (the condition as typed still names and shows it) and by `SeriesForm` on a
  rule. seriesCall.test.ts. `.avg` in a condition is a separate failure (an
  error, not a wrong answer), and the argmax a separate item, both in TODO.md.

- [x] **Two slices of one series read the same in the working**
      (2026-12-09). `dpH = [pH[2:] - pH[:31]]`, the difference between
      neighbouring readings, is shown `dpH_i = pH_i − pH_i`, and `[(V[2:] +
      V[:31]) / 2]` as `(V_i + V_i)/2`: the offsets are lost, so the working
      looks wrong. It should read `pH_{i+1} − pH_i`.
  Resolved (2026-12-09): series.ts's `inRowI` writes a slice in a rule by
  its series' member in row i, (from − step) + step·i: `pH[2:]` is
  `pH_{i+1}`, `t[::2]` is `t_{2i−1}`, each a described name. The rule and the
  list sum's rule (listStats.ts, which had its own copy) both use it.
  seriesCall.test.ts.

- [x] **LaTeX "Double subscript" stops the export** (2026-12-09). A
      member of a series picked by a condition, `V_mid[D == D_max][1]`, is
      written `{V_{mid}}_{D=D_{max}}_{1}`, and a reaction named with a
      subscript, `r_std = @chem.reaction(…)`, gives `r_std.NaOH` as
      `r_{std}_{\ce{NaOH}}`: either one, and pdflatex stops. Word is fine.
      Worked around with `[V_peak] = …` and reactions named `rs`, `rt`.
  Resolved (2026-12-09): a name's subscript is found by its braces, at any
  depth (latex/syntax.ts's `endingSubscript`, in place of the
  `ENDS_IN_SUBSCRIPT` pattern, which saw one level), so the member's number
  joins the condition's subscript, `{V_mid}_{D=D_max,1}`; and a reaction's
  coefficient is `withSubscriptTex` of its name, `r_{std,\ce{NaOH}}`. The
  behaviours sheet had it too (`r_2.CO2`), its golden snapshot recording the
  LaTeX that wouldn't compile. The report's reactions are `r_std` and `r_t`
  again.

- [x] **A function's name with no brackets, `{{diff to percent}}`, threw and
  emptied the sheet** (2026-12-09, found re-running the titration report after
  `log10` stopped being read: `diff` was undefined, and mathjs's own `diff`
  was used as its value). In text with `to percent` it threw out of the
  sheet; on a line it was mathjs's message (`Unexpected type of argument in
  function multiplyScalar`); `{{diff}}` showed no error at all.
  Resolved (2026-12-09): the maths adapter (mathjs.ts's `compile`) notes the
  names used as values that are only the library's functions, and working
  one out without a value of that name in the sheet's scope is the library's
  own "Undefined symbol" (`UNDEFINED_SYMBOL`, maths/library/syntax.ts), read
  as any name with no value is. textValues.test.ts.

- [x] **The visual check always said the sheet had no errors** (2026-12-09).
  `collectDiagnostics` gives a Map, and render.check.ts counted
  `Object.keys` of it. Resolved (2026-12-09): it lists each error and warning
  by line; the showcase has one (`30 deg` in `range(v_f, 30 deg)`). It
  exports another sheet beside showcase.txt with `VISUAL_SHEET=<name>`, into
  visual/out/<name>/ (visual/titration.txt, a sample lab report).

- [x] **Lab and data tables**: quantities as rows and trials as columns,
  row labels, a spanning header with the unit, shaded empty cells, and
  numbered captions ("Table 1: …").
  Resolved (2026-11-22 to 2026-11-28): `@table` has row labels and numbered
  captions ("Table 2: Runs", its `title`). A typed table, `@table(title "…")
  { a | b }`, is written cell by cell, a row a line, each cell text ($…$,
  {{…}}); it's declared syntax (the series module's grammar, its rows the
  core's `CONTENT.cells`, cells as `cell` nodes), read by `TypedTableReader`
  into the same table block, every cell text. Its empty cells are shaded in
  every output (colortbl's `\cellcolor`, Word's `w:shd`). In its first row an
  empty cell after a filled one joins it, a header over several columns, and
  the second row is the header under it (`\multicolumn` and `\cline`; Word's
  `gridSpan` and `vMerge`). A table's ⚙ opens a grid editor in the Output
  pane (tableEditor.tsx, through a module's `OutputPanel`): a typed table's
  cells, rows and columns, or a table of series' columns, and either's
  settings, written back to the sheet's text as they change. (On the way,
  EditorPane's `changesTo` put in text from outside the editor wrongly when
  it only added or only took away lines.)

- [x] **A series only by name, its members t[1], its statistics t.avg**
  (2026-11-22, Emily: "make a distinction between something like V1 and
  V_1"; the gotcha: `V_0 = 9.00 V` made V a series of one, so `9.00 V` in
  `V = @series(…)` read V as it). Numbered names made series, `t_1`
  and `t1` were one name, and a series' statistics were suffixes, t_avg.
  Resolved (2026-11-22), no backwards compatibility (still a prototype):
  a name is itself, `_` and digits and all (t1, t_1, V_0 are three names,
  none a series); a series is made by name (@series, @import, a table's
  column, @select, a named plot's p.x), and has its members as `t[3]`
  (mathjs's own indexing, from 1; inside name t__3, `seriesMemberName`;
  a.x[3] → a__x__3, read with the dots in `expandDots`) and its
  statistics as members, `t.avg`, `t.count`, `t.std`, `t.sem`, `t.sum`
  (t__avg, `seriesStatName`, read as any member is). `t` on a line of its
  own lists its values (`SeriesShownForm`); in a line's maths it's an
  error saying what to write instead (`seriesAsValue`, at the check
  stage, so a stray @table or a missing function's error comes first;
  left to mathjs, `2 * t` would have been tonnes). An unnamed plot's fit
  is x.slope, a named plot's with several series p.x.slope. The two
  spellings' lookup (`otherSpelling`) is gone. Names a line's maths uses
  are read from the tree's tokens (`symbolsIn`), so a unit after a
  number, `5.52 V`, is never a series. The editor offers a series as
  itself and as t[n], and its statistics after `t.`. The language tree,
  sample sheet, template and tests moved to the new names; the golden
  snapshots changed only where an example's text did.

- [x] **A series in square brackets, with slices and ranges** (2026-11-22,
  Emily): `m = [F / g]` in place of `m = @series(F / g)`, `z = m[2:4]` for
  some of a series, and `[start:stop:step]` to make one, any part left
  out where it can be (`m[::2]`).
  Resolved (2026-11-22): `@series` is gone; a value wholly in square
  brackets is a series (SeriesForm, series.ts): values listed, a rule
  using other series, or a range, `[0 s:2.0 s:0.1 s]` (from and to kept,
  step 1 if left out, each in the from's unit or converted to it, the
  values to as many decimal places as the three; a negative step counts
  down; from and to must be given). A slice, `m[2:4]`, `m[3:]`, `m[:2]`,
  `m[::2]`, `m[1:5:2]`, takes members by their numbers, both ends kept
  (mathjs's convention, and `rows 2-4`'s), then every step-th; it's read
  as a series of its own (`sliceName`, m__slice_f2_t4) and worked out
  when asked for from its series as it is (Views, given the series' rows),
  so it works wherever a series does: `m[2:4].avg`, `@table(m[2:4])`,
  `@plot(t[2:], x[2:])`, a rule's `[d[2:3] / t[2:3]]`. `z = m[2:4]` (or
  `z = m`) makes z a lookup of those values, renumbered from 1, as a
  selection is: nothing copied, so z[1] − m[2] is exactly 0. `@series`'s
  `; rows …` gave way to slicing. Matrices go: `[1, 2; 3, 4]` and a list
  in a list are errors, and so are square brackets elsewhere in a line's
  maths (`2 * [1, 2]`). The editor's member names (x₁:) follow a series
  over several lines in its brackets, as they did @series'.

- [x] **Spread and rest** (2026-11-22, Emily): `y = [...x, 11 s]` and
  `[elem, ...rest] = x`.
  Resolved (2026-11-22): `...` is one token (the series module's lex
  rule, SPREAD). In a series' brackets, `...x` (or `...x[2:]`) puts x's
  values in its place, each the value itself, copied with its
  uncertainty's sources (so y[1] − x[1] is exactly 0), unless the name's
  settings ask for it to be worked out again. `[a, b, ...rest] = x`
  (UnpackedSeriesForm) gives each name its value the same way, and rest
  the series of what's left, a lookup renumbered from 1; the rest comes
  last, can be the only name, and without one the counts must match.
  Also: a range's whole numbers with a unit ending in 0 keep every digit
  (10. s, 2 sig figs, not 1 × 10¹ s); without a unit they're exact.

- [x] **A condition in a series' brackets**, `x[t > 0.2 s]` (2026-11-22,
  Emily), so a series can be picked by value, as @select does, without it.
  Resolved (2026-11-22): `WhereStep` (series/where.ts), a step at the
  `names` stage after the core's: each `x[…]` whose brackets aren't a
  number or a slice is worked out row by row, as a rule is, and the rows
  where it's true kept, matched by number (so `x[t > 0.2 s]` picks x by
  t), renumbered from 1 as a lookup (x__where3, `whereName`; one number
  per series and condition, so the same one is the same series). It works
  wherever a series does (`.avg`, tables, plots, rules, taking apart). A
  series of true and false is a condition too (`keep = [t > 0.2 s]`,
  `x[keep]`); something using no series is worked out once, a whole number
  being a member (`x[n + 1]`). A condition no row meets is an error. Such
  a name says how it's written and typeset (`describeName`, names.ts:
  x with its condition below), for messages and the output.

- [x] **Take @select out**, now that a condition in brackets does what it
  does: rewrite its Reference examples and tests with `x[…]`, then remove
  select.ts and its member. (Its named namespace, a.t and a.x together,
  goes with it: `keep = […]` then `t[keep]`, `x[keep]` is the way.)
  Resolved (2026-11-22): select.ts, `SELECT_CALL` and its @ member are
  gone; its Reference entry is now one on what a named plot and a named
  import keep under their names, its example a plot of `t[t >= 0.2 s]`
  and `x[t >= 0.2 s]` (the same fit). Its tests became tests of a series
  picked by a condition (a lookup, block-local, listed for hover). A named
  plot of a slice or a condition's rows names them for their series
  (p.x, not p.where3). Views stay, for named plots, slices and conditions.

- [x] **Plot functions**, not just data: `@plot(t, x, f(t))`, or a curve over a range.
  Resolved (2026-11-22): a function of the sheet's, by its name, is a
  curve, `@plot(L, T, T_model)` with `T_model(L) = 2 * pi * sqrt(L / @g)`:
  worked out at 200 points across the x axis the data make (evenly on a
  log axis; `plotScales`, now in the module API, so the curve spans the
  axis as drawn), in x's unit, and converted to y's (an error says so if
  its units don't). It's a `PlotSeries` with `curve`: a smooth line in the
  drawing and in LaTeX (coordinates, `no markers`), in the legend as a
  line, coloured as a series' line is; it widens the y axis but not the
  x, and has no points, bars or fit. With no data, `@plot(t, f)` draws f
  from t's least value to its greatest. (`f(t)`, with brackets, already
  worked: a column worked out row by row, as in `@table`; tables and
  `@series(f(t))` take a function that way too.) In the language tree,
  with an example. Not yet: a curve over a range of its own with no x
  series (`@plot(f; x from 0 to 2)`), which waits on ranges (see Ranges
  and sums).

- [x] **Datasets with x values of their own on one plot** (2026-11-22, Emily:
  "the ability to plot multiple datasets on a single plot"). Several
  series against one x already worked (`@plot(t, x, y)`); two runs timed
  at different moments didn't.
  Resolved (2026-11-22), with Emily's choice of how it's written: each
  dataset in brackets, `@plot((t1, x1), (t2, x2); fit linear)`; what
  follows a bracketed dataset goes with it (`(t2, x2), y2` is y2 against
  t2 too), and `@plot(t, x, (t2, x2))` mixes the two (`plotDatasets`,
  series/plot.ts; a bracket that's only an expression, `(x1 + x2) / 2`,
  is still a column). Every dataset's columns are worked out together;
  each series is drawn against its own x, the axes in the first x's and
  first y's units; the x axis is named for its x if they all share one,
  else by its unit. A named plot keeps each dataset's rows (p.t1, p.x2),
  and fits are named by their series, the whole name when two share a
  short one (p.run1_x_slope). Curves span every dataset. In the language
  tree, with an example.

- [x] **Non-linear fits**: quadratic, exponential and power-law fits, alongside the
  linear one, and a fit over part of the data.
  Resolved (2026-11-22, the to-dos' sweep): a duplicate, closed in favour
  of the plot ideas of 2026-11-21 in section 5, which have each part:
  **Other fits** (quadratic, exponential, power law), **A fit through the
  origin**, and **A fit only across the data**. (Plotting only part of the
  data, fitted, is already written with a condition or a slice:
  `@plot(t[t > 0.2 s], x[t > 0.2 s]; fit linear)`.)

- [x] **More plots**: bar charts and histograms, two y axes, residuals under a fit.
  Resolved (2026-11-22, the to-dos' sweep): a duplicate, closed in favour
  of the plot ideas of 2026-11-21 in section 5: **A residuals plot** was
  there already, and **Bar charts, histograms and two y axes** is there
  now.

- [x] **A fit's uncertainty with x uncertainties** (2026-11-17, Emily, from a
  Hooke's law lab exported to Word): T² against m = F/g, fitted with
  `@plot(m, Tsquared; fit linear)`, gave a slope of 5.8353 ± 0.0015 s²/kg and
  χ²_ν = 2800, so k from it (6.7654 ± 0.0017 N/m) "did not agree" with the
  static k (6.65 ± 0.04 N/m). The fit weighted points by δy alone, and here
  the periods (δT² ≈ 0.01%) are far more precise than the masses (δm ≈ 1%).
  Resolved (2026-11-17): a weighted fit counts each point's x uncertainty
  through the line's slope, σ² = δy² + (slope · δx)² (effective variance),
  refitted until the slope settles (`linearFit`, plot.ts). Decided with
  Emily over also widening by √χ²_ν, which would change plots whose points
  scatter more than their bars. On the lab's data: χ²_ν 0.53, slope
  5.87 ± 0.08 s²/kg, k = 6.72 ± 0.09 N/m, which agrees. Plots without x
  uncertainties are unchanged (every golden test as it was); the line under
  the graph says "(weighted by δT² and δm)" when both counted.

- [x] **`@series`** (2026-11-17, Emily): define a series on one line,
  `t = @series(1 s, 2 s, 3 s)`, and make one from others: `m = @series(F / g)`
  (each F divided by the one g, with or without an uncertainty), or
  `v = @series(d / t)` from two series. For series of different lengths,
  perhaps use the shortest, with a warning, and a way to choose the range,
  for a slice.
  Resolved (2026-11-17): `SeriesForm` (`modules/series/series.ts`), a line
  form of the series module. Listed values become `t_1`, `t_2`, …; a rule
  (one argument that uses a series) is worked out row by row as `@table`'s
  columns are, sharing `columns.ts` (`seriesUsedIn`, `sharedRows`,
  `withRowValues`). Each value is worked out as a line assigning it, so units,
  sig figs, uncertainty (one source for `g` across every row) and settings
  on the name (`m:3`) are the core's. Decided: rows keep their numbers
  (`v_5` from `d_5`, so `@table(d, t, v)` lines up; not renumbered as
  `@select` does); different lengths use the rows every series has, with
  a warning saying how many each has, and `; rows 5-20` (the words `@table`
  and `@select` use) chooses a slice; a series made again replaces the
  one before. The line shows `m_i = F_i/g = (…) kg  3 values`, a long one
  shortened (first three, last two); `#sym` the rule, `#val` the values.
  In the Reference tab, the AI prompt and the editor's `@` suggestions.
  Not yet: a range (see Ranges and sums), and a ⚙ menu for its rows.

- [x] **Spacing in the formatter**: `x= 5kg` → `x = 5 kg`, `x1,x2,x3` →
  `x1, x2, x3`.

  ```
  **Resolved (2026-11-20):** from each line's tokens (`spacingChanges`,
  tree/format.ts): one space either side of `=`; one after each `,` or `;`
  and none before, unless what's after it ends the line, closes a bracket
  or is a note; one between a number and its unit. Only the spaces between
  tokens change, so strings, a module's settings, notes, comments, `==` and
  prose's `{{…}}` values are left as they are. Where a line break, an
  indentation or a trailing comma's removal already changes a gap, that
  change wins; and two spacing changes in one gap (`,=`: the comma's space
  after, the `=`'s before) become one, which a random check found had
  once lost the `=`. Checked over 40,000 random texts: nothing lost but
  spaces and trailing commas, and formatting twice changes nothing more.
  
  ```

- [x] **Show uncertainty**: a checkbox in a table's and a plot's ⚙: a table's
  ± values, a plot's error bars.

  ```
  **Resolved (2026-11-20):** a setting both share, `uncertainty off` (on by
  default), and a "Show uncertainty" box in each ⚙. A table's cell shows
  its value alone, to the digits its uncertainty gives it (`cellParts`'s
  `uncertainty`). A plot draws no error bars, nor makes room for them on
  its axes, in the SVG (the Rendered tab, Word's picture) or in LaTeX; its
  fit still weighs each point by its uncertainty, so its slope and
  intercept are the same.
  
  ```

- [x] **Tables as tables**: `@table(…)` written as a real table, as Emily
  writes them by hand: a `table` float with a caption, full width
  (`tabularx`, `|l|*{n}{>{\centering\arraybackslash}X|}`), a rule after
  every row, bold headers and a bold first column; in LaTeX, Word and the
  Rendered tab alike.

  ```
  **Decided (2026-11-19):** a `title "…"` setting (as `@plot` has) is its
  caption; the n column is the bold first column; the `lines` settings
  stay. Row headers other than n come from a series of labels:
  `salts = @series("KCl", "KBr", "KI")` then `@table(t, x; labels salts)`,
  its values the bold first column in n's place (a later step, after the
  block's style). A literal table of observations (text, a header over
  several columns) is a separate feature, after this.
  **Progress (2026-11-19), step 1a, the block:** a line form can now show
  its line as a block of its module's own kind (`CalcResult.block`, the
  core's hook; the calc reader adds it with the line's note, messages,
  `#hide` and source), and `@table` is the series module's first
  (`series.table`: tableBlock.ts its data and construct, tableView.tsx its
  view). Behaviour-neutral: the `array` is written as before; checked side
  by side with the code before it over 15 sheets of tables (every
  setting, shortened, with errors, notes, `#hide`, in a list, beside an
  equation): LaTeX and Word byte for byte the same. Next, step 1b: the
  style, and `title`.
  **Progress (2026-11-19), step 1b, LaTeX and `title`:** a `title "…"`
  setting (and a Title box in the table's ⚙), read and written as a
  plot's is (the quoted setting and its splitting now shared, in
  tableSettings.ts). In LaTeX a table is a `table` float (`[H]`), its title
  the `\caption`, `tabularx` at `\linewidth`: the n column `l` and bold,
  the others centred `X` columns, the header bold (`\boldsymbol` maths);
  `lines grid` rules every cell and row, `lines header` (the default) a
  rule under the header and after n, `lines none` none. In a list or a
  column it's a `center` with `\captionof`. The preamble gets tabularx,
  float and caption when there's a table. The data and its `array` moved
  to a leaf, tableData.ts, so the module's public face can share them.
  Compiled with pdflatex (TeX Live 2025): no errors or overfull boxes, at
  the top, in a list and in a column. Next: Word, then the Rendered tab,
  then `labels`.
  **Decided (2026-11-19):** a table's lines default to `grid`, as Emily's
  are (`lines header` is written out now, as `lines grid` was).
  **Progress (2026-11-19), step 1c, Word:** a Word table (`tableDocx`,
  tableBlock.ts): its title a caption in Word's Caption style, numbered by
  a SEQ field (Word lists it in a table of tables) and counted as it's
  written (`docxKit.caption`, `Ctx.captions`); full width, the n column
  narrow, bold and to the left, the others centred and sharing the rest;
  the header row bold and repeated on each page; rules as `lines` says
  (all of them; under the header and after n; none); its note under it.
  Two things in the core's Word output this needed, both general: maths
  alone in a cell is lined up by its own setting, not the paragraph's
  (`docxKit.alignedMath`), and maths can be set all bold, a variable bold
  italic (`texToMath`'s `bold`; `\boldsymbol` over a whole header came out
  as plain upright text). Opened in Word (exported to PDF through Word
  itself) and checked by eye: grid, header and no lines, captions 1-3, a
  note, a table in a list. Next: the Rendered tab, then `labels`.
  **Progress (2026-11-19), step 1d, the Rendered tab:** an HTML table
  (tableView.tsx, its own stylesheet tableView.css in the module's folder,
  in the app's colours): its title a caption over it (unnumbered: the
  numbers are the exports'), the value columns sharing the width equally
  and n as narrow as its numbers, n and the header bold, each cell KaTeX,
  the lines as `lines` says, its note under it, the line's messages. A
  shortened table's ⋮ row has ⋮ in every column, the n column's too (in
  Word it had been the text `\vdots`). Checked by eye in a screenshot
  (headless Edge) of the tables drawn with the app's stylesheet. Next:
  `labels`.
  **Decided (2026-11-19):** the row numbers' header is blank, not n (as a
  table written by hand has).
  **Resolved (2026-11-19), step 2, `labels`:** `@table(t, x; labels
  salts)` puts a series' values down the side in place of the row numbers
  (TableData's `rowHeaders`, the first column, text drawn bold as a title
  is: `$…$` maths, and a module's notation through `markupText`, now in the
  module API, so `{KCl}` is a formula; a value that isn't text, its
  maths; a row the series doesn't have, blank; a name that isn't a series,
  an error). A "Row labels" box in the ⚙. In Word the row headers' column
  is as wide as its longest label (up to 40% of the table). Bold maths in
  bold text in all three: `\textbf{\boldmath …}` in LaTeX, `titleRuns`'s
  maths bold in bold text in Word (bold headings' maths too, now), `Title`'s
  `bold` and a CSS rule for KaTeX's formulas in the Rendered tab. Found on
  the way: `splitArgs` split at a comma inside a label in quotes, so
  `@series("KBr, solid", "KCl")` was an error; it now skips quoted
  strings. Compiled with pdflatex and checked by eye in LaTeX and the
  Rendered tab.
  
  ```

- [x] **Multiline calls**: a call's arguments over several lines, for
  `@series`, `@table`, `@plot` and `@select` first:

  ````
  ```
  val = @series(
      1234,
      5678
  )
  ```
  
  **Decided (2026-11-19):** read once, by the tree, not by each call. A line
  that's an expression and leaves a round or square bracket open is carried
  on over the lines after it, up to the one closing it (curly braces open
  blocks, so they don't). Its arguments are indented one level deeper than
  the line it starts on, its closing bracket at that line's indentation; a
  trailing comma is allowed, and the formatter takes it off. (A first go,
  by Copilot on 2026-11-17, joined the lines in the sheet reader and each
  call's own patterns; it's in `git stash`, set aside.)
  **Progress (2026-11-19), step 1, the tree:** a line whose tokens leave
  brackets open (`openBrackets`, lexer.ts) opens a `continued` node
  (`CONTINUED`, grammar.ts), as a line can open a block; the lines after it
  are `continuation` lines, read as expressions but not for what they
  assign, up to the one closing the last bracket (`BODY_END.brackets`). A
  bracket never closed (`x = sin(`, half typed) ends where the indentation
  does, or at a blank line, so it can't take in the rest of the sheet. The
  editor reads lines the same way, so Enter after `@series(` indents, and
  the call folds.
  **Progress (2026-11-19), step 2, the sheet reader:** a `continued` node
  is one line where its first line is (`continuedLine`, sheetReader.ts):
  its lines' text joined by a space, their bodies, #commands and notes
  joined (`joinSplit`, syntax/commands.ts), read by its first line's kind's
  reader, and ending at its last line, so the lines after it keep their
  numbers. Nothing else changed: the calls get the text they'd get on one
  line, so `@series`, `@table`, `@plot`, `@select` and any other call work
  over several lines (`multilineCalls.test.ts` checks each gives what its
  one-line form gives).
  **Resolved (2026-11-19):** a trailing comma before the closing bracket is
  left out as the lines are joined (`trailingSeparatorAt`, tree/lines.ts,
  finds it from the tokens), so it's allowed in any call, `max(…)` too, not
  just the series calls, which took one already. The formatter lays the
  lines out (see Format the sheet, section 5), and the README documents it.
  **Fixed (2026-11-19), found by Emily in the editor:** a multiline call was
  coloured differently from the same call on one line, and a multiline
  table or plot had no ⚙. Each line was read on its own, so `@table(` with
  its `)` on a later line wasn't a call (its callee coloured as a constant),
  and the lines after it didn't know they were its arguments (its settings
  after `;` coloured as maths). Now a call whose `)` isn't on its line is an
  `openCall` node (lexer.ts), and a continuation line is read as the rest
  of the line so far (`lexTail`: the frame carries what's been said), so
  its tokens are the ones it has on one line (tree.test.ts checks they are,
  kind for kind). The ⚙ (series/tableMenu.ts) finds tables and plots from
  the sheet's tree's tokens rather than a pattern on each line
  (`settingsCalls`, with `encode` and `ASSIGN` added to the module API),
  so it sits after the `)` of one over several lines, and its settings are
  written between the brackets, keeping the `)` on its own line.
  
  ````

## Chemistry

- [x] **A product's yield shown as said** (2026-12-13, from Emily): `r.H2O.py`
      was typeset py with H₂O and r below, and set (`r.CaO.py = 85 %`) shown
      as 0.85. Resolved (2026-12-13): typeset % yield (the module's
      `memberTex`), kept as the fraction and shown as a percentage, set or
      worked out; `85 % to percent` (any value written with `%`) now reads,
      where its `to percent` was missed (the space before `to` is the `%`'s).

- [x] `[medium]` **Limiting reagent and yield**: which reactant runs out,
      theoretical and percent yield. With substances, something like
      `L = @chem.limiting(r, H2, O2)` (which runs out, and the most product),
      their amounts set as usual (`H2.m = 4.00 g`).
  Resolved (2026-12-11, with Emily): set on the reaction's species, not a
  function of its own (amounts.ts). A species' amount or mass (`r.OH.m = 1.0
  g`, `.n`) and a product's percent yield (`r.H2O.py = 80 %`) can be set, each
  once. Reactants set: the one making the least is limiting, each species'
  `.n` and `.m` are what reacts or is made, and a reactant's new `.excess` is
  the mass of it left over (0 g if it isn't set). Products set and no
  reactant: the reactants are what they need, at their yields. Each product
  has its own `.py` (100 % until set; its amount over what could be made), so
  two weighed products never disagree: tried first, requiring them to agree
  within their figures failed on real data (CaCO3 heated: CaO at 98.5 %, CO2 at
  98.0 %). What can't be is an error on the line setting it, which then sets
  nothing: a product more than the reactants set can make, beyond its last
  figure ("at most 2.12 g"), a yield over 100 %, a product's amount and yield
  that disagree, a value set twice, 0 or less, an electron's. A yield on a
  line of its own is shown as a percentage. All of it is worked out by the
  engine (sig figs, working); a value as set is held, typeset m_{OH,r,0}, for
  the excess. In the language tree with two examples, and on the showcase
  sheet (both exports checked). `VariableFields` is now in plugin.ts, for a
  module putting a variable back as it was.

- [x] **A reaction's species have no substance members** (2026-12-11, Emily):
      `r.H2O` gave only its coefficient (2 mol H2O); `r.H2O.M` and the rest, as
      a substance has, weren't there, named or read straight off the call.
  Resolved: each species with atoms gets a substance's members, from its
  coefficient (`definitions` in substance.ts, shared): `r.H2O.n` is the
  coefficient again, `.M` its molar mass, `.m` the mass of that amount (36.030
  g for 2 H2O), and each element's (`r.H2O.H.n`, `.m`, `.M`, `.w`). They're read
  off a name, straight off the call (`@chem.reaction({…}).H2O.M`, by the core's
  made members) and in text (`{{r.H2O.M}}`), and suggested. An electron has
  only its coefficient. `r.H2O` stays the coefficient, for mole ratios. In the
  language tree with an example; the golden snapshots change only in the
  reaction's message, which now names these members. (Setting one, for a
  limiting reactant, is to come.)

- [x] **A reaction without a name is an error** (2026-12-11, Emily): `r =
      @chem.reaction({OH- + H3O+ -> 2H2O})` worked, but written alone, to show
      it without using its members later, it was an error.
  Resolved: on a line of its own, `@chem.reaction({…})` (or of reactions
  added up) is shown as its equation, checked to balance, with no name and so
  no members (`reactionOf` takes the call alone; `ReactionForm` shows it
  without its name). In an expression it's still explained, its message now
  giving this form first. In the language tree with an example. (Plots and
  tables were already fine without a name.)

- [x] `[medium]` **A plain quantity beside one with a species** (2026-11-30).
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
  Resolved (2026-12-10, options A and C as chosen with Emily): a plain mass,
  amount or molar mass takes the species its line needs (chemistry's
  adopt.ts, a step at the `check` stage), written into the line as if
  `{X}` had been typed after it, so the working shows it (`0.002500 mol NaOH
  × 1 mol HCl / 1 mol NaOH`). In a sum, a difference or a ratio with a value
  of one species of the same kind, it's of that one, so `c / 1.000 M` is a
  plain number and `-log(c / 1.000 M)` a pH; otherwise, of the line's
  species, the choice whose result has the fewest; two as good are an error
  naming them (`m has no species, and it could be of HCl or NaOH here`). A
  value with a species is never changed, and a line that works out as it is
  stays as it is. A value with a unit given to log or exp says to divide it
  by its unit (the library's type error read as `needsNumber`). A species
  given to a number with its unit is shown without brackets.
  chemistry.test.ts, engine.test.ts; the language tree's species rules.

- [x] **A species as a value with members**: define one, `H2SO4 = @chem.substance({H2SO4})`
  (the name decided: `@chem.substance`), then read data about it, `H2SO4.M`
  (molar mass), and chain into its elements, `H2SO4.H.n` (mol of H per mol
  of the substance: 2). Setting an amount, `H2SO4.n = 2 mol`, fills in what
  follows from it: `H2SO4.m` (its mass), `H2SO4.H.n`, `H2SO4.H.m` (each
  element's amount and mass in that much of it). Decided: any of its values
  can be set (n, m, an element's n or m, …) and the rest follow. Open:
  whether two can be set at once (only if they agree?). Decided: the
  working shows how a member was worked out, by default
  (`H2SO4.H.m = 2 × H2SO4.n × M_H = …`), back to what was set. Open: how it
  shows in the working (which member came from which); and how it sits with
  `{X}` species units and reactions' members (`r.H2O`), which this could
  grow from.
  Resolved (2026-11-16): `X = @chem.substance({formula})` (substance.ts, a
  line form) defines its members as variables under its name: `X.M` (the sum
  of its elements' molar masses, shown worked out on its line), `X.n` (1 mol,
  exact, until set: decided), `X.m`, and each element's `X.E.n`, `.m`, `.M`
  and `.w` (mass fraction, added). Setting an amount or mass, the
  substance's or an element's, works out its amount, then every member,
  through lines the module writes for the engine, so sig figs, uncertainty
  and species units are the core's. A later set replaces the amount from
  that line on, as a variable assigned again does (decided: the sheet is
  read top to bottom). A member on its own line shows how it's worked out
  (`m = n M = …`); in a calculation it's a value. A value already of a
  species (from a reaction's mole ratio) is used as it is, so reactions
  work with substances. `@chem.mm` was removed from what a sheet types
  (decided): the elements' molar masses stay as the module's own (a
  namespace marked internal: not offered, and explained if typed), which a
  substance's is worked out from. Generic additions: members of members
  (`a.b.c`, read and typed back), drawn as c with b, a below; a module's
  notation for a name's subscript in a member's path (chemistry: H₂SO₄,
  and an element alone, H); internal `@` members.

## Editor & plots

- [x] **Members suggested a level at a time, as typed, each said what it is**
      (2026-12-13, from Emily): after `r.` the suggestions listed every
      member down the chain by its inside name (`H3O__H__n`), and a value's
      hover said only "its value from there".
      Resolved (2026-12-13): after a name and a dot, only what's reached
      straight from it, as typed (`r.` → OH, H3O, H2O; `r.H3O.` → n, M, m,
      excess, H, O), values first and then what holds more, each
      alphabetical; a call's members carry a word or two beside them
      (`MadeMember.detail`: m mass, M molar mass, py % yield; a plot's
      slope, R²), and their sentence, or a line's note
      (`v_f = 1 m/s // final velocity`), in the hover with where it's
      defined; a member's member is hovered too (`r.H2O.py`). A value kept
      as a percentage (`x:percent = 0.8`, a product's yield) is shown as one
      in its hover (`VariableFields.percent`).

- [x] `[high]` **A fit of a unitless series against one with units fails**
      (2026-11-30): `@plot(x_t, y_t; fit linear)`, with `x_t` in s and `y_t`
      plain numbers, gives `This couldn't be worked out: Unexpected "^" in
      "(s)^-1"`, so its slope is undefined. That's every linearised plot: ln N
      against t (decay), ln V against t (RC discharge), ln k against 1/T
      (Arrhenius). Its y axis label is also empty (`ylabel={$$}`).
      Resolved (2026-11-30): the slope's unit was written as text, `(s)^-1`,
      which the library can't read. For a unitless y it's now worked out by
      dividing by 1 of x's unit (series/plot.ts), so x in m/s gives s/m. The
      empty label: an axis with neither name nor unit (several unitless series
      sharing it, as data and a model curve do) is now `ylabel={}` in LaTeX,
      where `$$` was display maths. The behaviours sheet fits ln N against t.
      (The rate is shown in Hz: under "Units shown as a reader expects".)

- [x] **Format the sheet**, with Ctrl+Shift+F and on Save and Save as: each
  line's indentation from the blocks it's in, a multiline call's lines laid
  out as in Multiline calls (section 3), its trailing comma taken off.

  ```
  **Decided (2026-11-19):** worked out from the tree's reading of each line
  (stepLine), so it changes only whitespace at the start of a line and a
  trailing comma it finds as a token; comments, prose, raw LaTeX and
  imported data are left as they are. Formatting twice changes nothing more.
  Not on auto-save, which saves while typing and would move the text under
  the cursor (to check with Emily). (A first go, by Copilot on
  2026-11-17, worked on the text and could drop everything after a bracket
  left open; set aside in `git stash`.)
  **Resolved (2026-11-19):** `formatChanges` / `formatSheet`
  (tree/format.ts) read each line in its place with stepLine and give the
  changes as edits: whitespace at a line's start, and a continuation line's
  trailing comma. Indentation is normalised to one level (4 spaces) a body,
  except where it means something: an `@layout` block's lines keep how much
  further in than its first each is (a list's sub-lists), a continued
  line's keep what's lined up in it, imported data's rows move with their
  import; prose and raw LaTeX are kept as written. A closing line goes under
  its opener only if it starts with its bracket (`2)` closing a call stays
  a level in). A comma isn't taken off a call's first line (`f({,` would
  open a block), nor when it's alone on its line (a blank line ends the
  call). `format.test.ts` checks the layouts, and that formatting every
  sample, Reference and Library sheet, and random text, keeps its tree and
  what it works out to, and is the same formatted twice (100,000 random
  texts checked once by hand). In the editor (editor/format.ts) the edits
  are one undoable change, so the cursor stays put; Save and Save as format
  the sheet before writing it (useSheets.ts), and text changed outside the
  editor now changes only the lines that differ (EditorPane.tsx), so the
  cursor stays put there too.
  **Fixed (2026-11-19), found by Emily:** a value in `@series(…)` indented a
  level too far stayed there on Ctrl+S and Ctrl+Shift+F, because a
  continued line's lines kept how much further in than its first each was
  (meant to keep anything lined up by hand). Indentation in a call means
  nothing but its brackets, so now each of its lines is a level in for each
  bracket open where it starts (one it starts by closing a level out), and
  only an `@layout` block's lines keep their own (a list's sub-lists).
  **Changed (2026-11-19), asked for by Emily:** a call any of whose items
  is on another line has every item on a line of its own (as Prettier and
  Black do): a line break after a bracket that closes on a later line,
  before its closing bracket, and after each `,` or `;` directly in it (a
  matrix's `[ ]` with rows, only at its `;`s). Breaks only take the place of
  spaces, only where a bracket is open, never so a line starts with `//`
  or a separator, and only in a call whose brackets all match and whose
  quotes close (one half typed is just indented). A bracket that opens and
  closes on one line is left as it is. `continuedChanges` (tree/format.ts).
  **Fixed (2026-11-19), found by Emily:** a value at the wrong indentation
  (not indented further than `Fs = @series(`) ended the call, so the
  formatter couldn't bring it back. Now a line not indented further still
  carries a call on if what it's said so far ends expecting more (an open
  bracket, `,` or `;`) and the line couldn't be a line of its own: not a
  kind of line there (`}`, a heading, a block's opener) and not assigning a
  name (`standsAlone`, tree/lines.ts). So `x = sin(` half typed still ends
  at `y = 2`. The formatter then indents it with the rest. Random checks
  (100,000 texts each, two alphabets, once by hand) found no change of
  meaning; one oddity left: a #command in the middle of a call's line
  (`@table(  #val ,()`) can take a second format to settle.
  
  ```

- [x] **A plot's LaTeX: its fit line across the whole plot, and tidy axis
  labels**, found by Emily: in the export, the best-fit line stopped at the
  first and last points, and pgfplots wrote `1·10⁻²`, `2·10⁻²`, … under the
  x ticks, overlapping. Resolved (2026-11-21): the drawing and the LaTeX now
  share one set of axes (`plotScales`, output/plot.ts): the export gives
  pgfplots their range, ticks and labels (`scaled ticks=false`), and draws
  each fit across the x axis's range. An axis whose ticks would need a power
  of ten has one for them all, said once in its label (`d [10⁻³ m]`, ticks
  0.2 … 1.6), in the Rendered tab, the image and the LaTeX alike
  (`axisTicks`); a log axis keeps a power under each tick that needs one.

- [x] **A plot's fit equations centred under it, and a toggle for them**, asked
  for by Emily: in a centred block they sat at the left, under a centred
  plot. Resolved (2026-11-21): they're centred under the plot wherever it
  is, as the plot always is: in the Rendered tab (`calc__row--centred`), in
  LaTeX (`centredEquation`: a `center` environment, which `fleqn` doesn't
  move) and in Word. `equation off` (the ⚙ menu's *Show fit equation*)
  leaves them out; the fit's slope and intercept are still variables.

- [x] **A series' members' names before its values in the editor**, asked for
  by Emily: in a series written over several lines, `x₁:`, `x₂:`, … faint
  before each value, as a line's result is after it. Resolved
  (2026-11-21): the series module's editor extension (memberLabels.ts), from
  the sheet's statements as the ⚙ menus find their calls: a `name = @series(` closed on a later line, each value directly in it (between its
  top-level commas, so `max(3, 4) m` is one) named in order. They follow the
  editor's *Show results in the editor* option, which modules can now read
  (`inlineHintsShown`, in the module API).
  **Fixed (2026-11-21), found by Emily:** the names took room of their own,
  pushing each value right of where it's indented. Now each is in a box of
  no width at its value's start, set to its left over the indentation, so
  the values stay where they are.

- [x] **Log axes from 0, and a fit's slope in the series' units**, found by
  Emily: turning on log x (or y) with `x from 0` set drew an empty plot
  (log 0); and a fit of N against m gave its slope in kg/s². Resolved
  (2026-11-21): a log axis leaves an end set at 0 or below to its values
  (scaleFor), and over a decade or two has its ends and ticks at 1, 2 and 5
  of each (0.013 … 0.103 m: 0.01 to 0.2, not to 1). A slope's unit is y's
  over x's as the series give them (N/m), unless they cancel (m against mm:
  a number), in the equation and in `p.slope`.

- [x] **Plot legends**, asked for by Emily: a setting for whether there's one
  and where (`legend top left`, …, `legend outside`, `legend off`), with an
  entry for each series and its fit, in the Rendered tab and the exports.
  Resolved (2026-11-21): `legend …` (`LEGEND_POSITION`, plotSettings.ts;
  the ⚙ menu's *Legend*); without it, as before, one for several series,
  now top left in the drawing too (it was a row above the plot), as in
  LaTeX. Each series has an entry with its marks as drawn, and each fit
  one, *Best fit* (`Best fit, x` with several series). In the drawing it's
  a box in its corner, or beside the plot (`outside`, which narrows the
  plot to make room); in LaTeX, pgfplots' `legend pos`.

- [x] **Plot colours**, asked for by Emily: points (and their error bars),
  lines and fit lines each in a colour chosen from one named list that
  LaTeX (xcolor) and the drawing share, in the settings and the ⚙ menu.
  Resolved (2026-11-21): `colour points|line|fit <colour>` for every
  series, `colour F_2 points green` for one (`color` too; `PLOT_COLOUR`,
  `partColour`). Each colour has one shade (`NAMED_COLOURS`, output/plot.ts),
  written into LaTeX as RGB, so all three outputs agree; in the Rendered tab
  black and grey are the theme's text colours, so they show on a dark theme.
  The ⚙ menu sets every series' (Point, Line and Fit colour); one series'
  own is typed.

- [x] **Axis labels of one's own**: `xlabel "Extension"`, `ylabel "Force"`, with
  the unit still added (`Extension [m]`).
  Resolved (2026-11-21): two plot settings (`TextSetting`, a new kind in
  lib/language/settings.ts: quoted words in a field), so the ⚙ menu, the
  reference and the AI primer have them by themselves; the drawing and
  LaTeX label each axis by them (`labelledAxes`), its unit still added.
  (The golden test now names a setting's example by its syntax: they all
  start with the same sample's line, so adding one shifted the others'
  numbered names. Checked: every snapshot the commit had is still there,
  with the same value.)

- [x] **Uncertainty working written relatively**, asked for by Emily (her
  physics teacher's form: Y = AB/C, δY = Y √((δA/A)² + (δB/B)² + (δC/C)²)).
  Resolved (2026-11-21): an Output option, *Uncertainty working*
  (`CalcOptions.uncertaintyWorking`, `UNCERTAINTY_WORKING`): Partial
  derivatives, as before, or Relative. It's the same first-order
  propagation, so results don't change, only `delta F`'s working: a
  product, quotient or power of the inputs (times anything certain) as
  δY = Y √((n δA/A)² + …), each input times its power (B² → 2 δB/B, √ → ½);
  a sum or difference of them, each once, as δY = √(δA² + δB²); with the
  values put in when substitution is shown. The shapes are read from the
  formula's tree (engine/core/uncertaintyForms.ts); any other formula,
  `(A + B)/C`, `2A + B`, `sin θ`, is worked by derivatives, as the option's
  help says.

- [x] **F2 and Ctrl+Click for a series', table's and plot's names**, found by
  Emily: neither worked on them, and a series' hover was its whole line,
  scrolling. Resolved (2026-11-21): a line that defines names (a series'
  members, a plot's or selection's) now also lists the name it assigns
  (sheetIndex.ts): a series' `t` as a variable, a plot's `p` as a new kind,
  `SYMBOL_KIND.namespace`, gone to and renamed but not suggested on its own.
  Renaming a series renames its members and statistics with it (`t_1`,
  `t3`, `t_avg`); go-to-definition finds the name on its line as a token,
  not as text (`t` in `@series` once matched). A series' hover is how many
  values it has and its first and last; a namespace's, its members.
  (`definitionAt` and `renameChanges` are worked out from the editor's
  state alone, so they're tested: gotoDefinition.test.ts.)

- [x] **The Rendered tab follows the cursor inside a multiline statement**, found
  by Emily: on a multiline `@series(…)`'s values the output didn't scroll
  to it, only on its first line. Resolved (2026-11-21): the cursor's line is
  reported as the line its statement starts on (`statementStart`,
  editor/sheetLines.ts: back over lines carrying a statement on), the line
  its output is linked to.

- [x] **A block's closing `}` coloured as its opening `{`**, found by Emily: it
  was uncoloured and didn't match its opener.
  Resolved (2026-11-21): a closing line's `}` is a token of its own,
  `blockClose` (tree/lines.ts, closerLine; it was the line's plain body),
  coloured as a brace like `blockOpen`, so the two are coloured alike and
  bracket matching pairs them. (The tree's JSON Schema has it too.)

- [x] **Sections in the editor**: a slight highlight on `#` (section) and `##`
  (subsection) lines, a section's brighter; and sections and subsections
  collapsible up to the next heading of their kind, or of a higher one.

  ```
  **Resolved (2026-11-19):** read from the tree, as the editor's other
  folds are (sheetLines.ts, `headingLevel` from a heading's marks token):
  a heading folds to the last non-blank line before the next heading of
  its level or above in the same body (a block titled as a section,
  `# Kinematics {`, counts, and folds as the block it is), or its body's
  end, or the sheet's. The highlight (editor/headings.ts) is a line
  decoration in each theme's own tint (`--section-line`,
  `--subsection-line` in App.css); a `#` in prose or a note isn't one.
  
  ```

- [x] **Hover shows a variable's value at that line**, not at the end of its scope.
  Resolved (2026-11-20): each line says what it assigned, as it stood after
  the line (`CalcResult.assigned`, worked out when a hover asks), and each
  definition's symbol keeps that (sheetIndex.ts), so a hover shows the
  value from the definition visible there: `F = 19.6 N`, not its working,
  and a tuple's unpacked names (which had shown their scope's last value)
  too. The hover says "its value from there".

- [x] **Inline results**: a faint value at the end of each line in the editor
  (`F = m * a   ⟶ 19.6 N`).
  Resolved (2026-11-20): each calculation that works one out carries its
  result alone (`CalcResult.result`, from the equation's parts; ≈ when
  rounded), collected by line (`collectResults`) and shown faint, typeset,
  at the line's end (editor/inlineResults.ts); a value typed as it is shows
  none. "Show results in the editor" in the editor's Options turns them off,
  remembered in the browser.

- [x] **Parameter hints**: typing `E_k(1, ` shows `E_k(n, m [kg], L [m])` with the
  current parameter highlighted.
  Resolved (2026-11-20): the innermost call still open before the cursor,
  read from the statement's tokens (an open call; on a continuation line,
  what the lines above said, as the tree keeps it), and the commas directly
  in it, say which parameter (editor/paramHints.ts). What a function takes
  comes from the sheet's own functions, MathScribe's `@` functions
  (builtins.ts) and mathjs's (vocabulary.ts); a module's settings after `;`
  are shown as one, bold once the `;` is typed. Item 3 of "MathScribe as a
  language" (call signatures) will give these more to say.
  **Fixed (2026-11-20), found by Emily:** the hint showed whenever the
  cursor was in an open call, so it sat over a long `@series(…)`'s values
  as they were edited, bolding a parameter (`F / g`, an example's) that
  wasn't the one typed. Now typing a call's `(`, `,` or `;` opens it,
  typing in the call keeps it, and moving away or Escape closes it; past a
  function's last parameter nothing is bold, unless it takes any number
  (`max(a, b, …)`).

- [x] **F2's rename takes Greek letters**, found by Emily: `\delta` couldn't be
  typed in the rename box. Resolved (2026-11-20): in the box, as in the
  editor, Space or Tab after a letter's name types the letter
  (`typeGreekInBox`, greek.ts), and on Enter any name still written out
  becomes its letter (`withGreekLetters`) before it's checked against the
  sheet's own pattern for a name (`NAME`, not a copy of it).

- [x] **A condition's `?` and `:` spaced by the formatter**, found by Emily:
  `A ? "AGREE":"NO"` kept its `:` unspaced. Resolved (2026-11-20): one space
  either side of `?`, and of a `:` while a `?` waits for it (spacingChanges);
  a `:` with no `?` before it (a setting's, `x:3`) is left.

- [x] **`delta A` of a function's parameter**, found by Emily:
  `agreement(A, B) = abs(A - B) <= delta A + delta B ? …` failed on a call
  with "Undefined symbol delta", as a call is given only its arguments'
  values. Resolved (2026-11-20): a body's `delta A` of a parameter is a
  hidden name (`parameterDeltas`, propagation.ts) and a call to such a
  function is given, after its arguments, each one's uncertainty, worked out
  from the argument as written (`withArgumentUncertainties`,
  sheetFunctions.ts; held in `argument__N`). What's built from one carries no
  uncertainty of its own, as `ΔF / F` doesn't; a word (`"AGREE"`) never
  does, which also fixed any word-valued function of an uncertain value
  failing with "Cannot convert … to a number". The working shows `δA` given
  `k1` as `δk1`.

- [x] **A keyboard shortcuts list**, somewhere in the app.
  Resolved (2026-11-20): in the editor's Options (ShortcutOptions), from one
  list of the keys as they're bound (editor/shortcuts.ts, `EDITOR_KEY`,
  which the keymaps use too), shown as ⌘ on a Mac and Ctrl elsewhere.

- [x] **Quick fixes on warnings** (above), **literal tables** (Lab and data
  tables, section 2), **images** (section 2) and **PDF in the app**
  (section 2): recommended 2026-11-20, after the quality-of-life round
  (templates, inline results, hover, shortcuts, parameter hints, output
  options, caption numbers), in roughly that order of value; literal
  tables first, as the last everyday thing a lab report needs LaTeX by hand
  for.
  Resolved (2026-11-21): a note of what to do next, not a task of its own:
  each is an item in its section. (2026-11-21's look at the to-dos put
  plot polish, sharing by link and max/min slope lines first.)

- [x] **Rename (F2)** a variable or function everywhere it's used, respecting scope.
  Resolved (2026-11-17): F2 opens a small in-editor panel beside the name
  and replaces uses that resolve to the same symbol, in scope. Ctrl+Click
  and F12 also jump to variables, functions and constants.

- [x] **Go to definition for variables and constants** (`@rho_w` → its
  `@constants` entry).
  Resolved (2026-11-17): Ctrl+Click and F12 navigate the name under the
  cursor to the nearest variable or function definition, or a constant
  declaration.

## Sharing and the app

- [x] **Share by link**: the sheet compressed into the URL
  (`…/MathScribe/#sheet=…`), with no server and nothing uploaded.
  Resolved (2026-11-21): a Share button copies a link with the sheet's name
  and text in its `#` part, deflated by the browser's own
  CompressionStream and written in base64url (`#sheet1=…&name=…`:
  lib/data/share.ts). Opening one (on load, or pasted into the address bar)
  opens the sheet in a new tab, and takes the `#` part off the address. A
  link longer than 32,000 characters isn't offered (messaging apps and
  email cut them): the button says to send the file. Checked in the
  running app with headless Chrome.

- [x] **Templates**: "New from template" (a lab write-up, a problem set, a design
  calculation).
  Resolved (2026-11-20), the first two: a Template menu beside New
  (TemplateMenu.tsx), from `TEMPLATES` (content/templates.ts): a lab report
  (title page, purpose, method, data, calculations, results, discussion,
  conclusion) and a problem set, each with a little of every section filled
  in as an example; a test checks each works out without errors or
  warnings. A design calculation is left for when there's one to model it on.

- [x] **Remember the output options** (sig figs, substitution, ≈) in the browser,
  or keep them in the sheet so it looks the same wherever it's opened.
  Resolved (2026-11-20), in the browser: `loadCalcOptions` /
  `saveCalcOptions` (config.ts), as the Document options are. (Kept in the
  sheet is still an idea, for a sheet shared with someone else.)

- [x] **Captions numbered in the Rendered tab**, as the exports number them.
  Resolved (2026-11-20): a module's kind of block says which caption its
  blocks have (ModuleBlockKind's `caption`; a titled table, `Table`), and
  the Rendered tab numbers them in the sheet's order, hidden and wrong ones
  left out as the exports leave them (blocks/captions.ts); a view reads its
  number with `useCaptionNumber` (in the module API).

- [x] **Narrow screens**: a stacked layout, or an Input / Output switch.
  Resolved (2026-11-21), level 1 of making MathScribe mobile friendly: below
  800px wide (`NARROW_SCREEN`, config.ts, and App.css's media query),
  Input and Output show one at a time, with a switch under the sheet tabs
  (`useNarrow`; SplitPane's `only`, which keeps the other pane rendered but
  hidden, so the editor keeps its text, cursor and history). Tapping a line
  of the output goes to it in the input; switching to the output scrolls it
  to the cursor's line. The editor wraps long lines (a compartment, as the
  hints'), a line's note goes under its equation, the top bar's file
  buttons are in a File menu (which shows Share's "Link copied"), and the
  sheet's name shrinks with an ellipsis. Already fine: tables, the sheet
  tabs and wide equations scroll sideways, dialogs and panels fit the
  screen, the Reference stacks its examples. Checked at phone width
  (390px) with headless Chrome: input, output, File menu, Reference.

- [x] **Icons for the top bar's buttons and the Output tabs**, which were
  getting busy with words.
  Resolved (2026-11-22): `Icon` (components/icons.tsx), one table of small
  line drawings in the text's colour, no icon library. The file buttons,
  Template, Theme, both panes' options (sliders) and the Library and
  Reference tabs are icons, and then (on second thoughts) Rendered too, an eye.
  Each keeps its words as its tooltip and, hidden (`IconLabel`), for screen
  readers; the narrow screen's File menu (☰) shows them beside the icons.
  Share's icon turns to a tick for a moment, and "Link copied" shows
  beside the buttons (it used to replace the button's word). `Dropdown`
  takes an `icon`.

- [x] **The Reference tab, tidied**: with so many topics, its row of section
  links had become a wall of buttons.
  Resolved (2026-11-22): a topic menu (each topic of the language tree,
  All topics, and Built-in constants; the choice remembered in the
  browser) and a search box beside it, which narrows what's shown to the
  entries with every word typed, in their topic's title, how they're
  written, what they do, their terms, rules or examples (`entryMatches`,
  tree.ts, tested in tree.test.ts). A search that finds nothing in the
  topic shown, or more in others, offers to show them all. The Library's
  search matches the same way (lib/search.ts). Each example is now worked
  out the first time it's shown, so a topic opens without the whole
  tree being worked out. Then the Library the same way: its topic menu
  lists its topics under their subjects (Physics, Chemistry). The bar is
  one component for both (TopicSearch.tsx: `TopicBar`, `OtherMatches`;
  the choice kept by `useShownTopic`), and the old section links are gone.

## Sheets and output

- [x] **A heading of maths alone runs into the next line in Word** (2026-12-10, seen in the showcase):
      A function call's title, `range(v_f, 30°)`, sits on the line below it
      in Word.
  Resolved (2026-12-10): maths alone in a paragraph is an equation of its own
  to Word, set apart as displayed maths, taller than the heading's line.
  docxKit.ts's `titleRuns` puts a space of no width beside maths that's
  alone (output syntax.ts's `ZERO_WIDTH_SPACE`), so it stays inline, as
  `$…$` is in LaTeX; a table's cell, where maths alone is wanted, is
  alignedTitle's, unchanged. docx.test.ts.

- [x] **Headings in Word need more room** (2026-12-10, from Emily):
      Headers might need a little more space above and below them by
      default, at least in the Word document.
  Resolved (2026-12-10): docxKit.ts's `SPACING.heading` gives each level its
  own space below as well as above, nearer LaTeX's: sections 22 pt above and
  10 pt below (were 18 and 4), subsections 17 and 7 (14 and 4), the rest 12
  and 4 (10 and 4); a block's own title 10 pt above and 4 below (6 and 2). The
  document title's space below is its own (`SPACING.documentTitle`), unchanged.
  docx.test.ts.

- [x] **`@layout.list` and `@layout.numbered` as one, with a choice of
  marker** (2026-11-22, Emily: consolidate them, and choose bullets,
  numbers or letters).
  Resolved (2026-11-22): `@layout.numbered` and `#numbered` are gone.
  `@layout.list` is bulleted; its brackets say how a numbered one's first
  item is marked, as `@layout.column(n)` takes its count: `list(1)`,
  `(a)`, `(A)`, `(i)`, `(I)` (LIST_MARKER, layout.ts). `#list(1)`,
  `#list(a)` do the same for a single line (the command's brackets are
  read with it, commands.ts; only a layout takes them, so `#val(2)` stays
  in the note). A marker that isn't one of those, or brackets on another
  layout, is an error that says which. A numbered list's sub-lists are
  numbered 1, a, i in turn (SUB_LIST_MARKER), as LaTeX's enumerate does,
  so `@layout.list(1)` exports exactly as `@layout.numbered` did. The
  Rendered tab uses HTML's own list types (`<ol type="a">`); LaTeX's
  enumerate sets `\labelenumi` (and the deeper levels') only where the
  marker isn't LaTeX's own for that level; Word has a numbering style per
  marker. Checked in the visual check (the showcase sheet has lists in
  each).

- [x] **The Input and Output panes' buttons, tidied** (2026-11-22, Emily: the
  editor's options are the theme's, its shortcuts the Reference's, and
  the Library and Reference tabs belong somewhere else).
  Resolved (2026-11-22): the Input pane has no menu now. Its settings are
  the top bar's theme menu's, renamed Theme and editor: the app's theme
  (a menu like a select's, each theme with its swatch: ThemeChoice), then
  the editor's colours, accept suggestions and results in the
  editor. The keyboard shortcuts are a topic of the Reference, beside the
  built-in constants, searchable. The Library and Reference are top-bar
  buttons (lit while on) that show them in the Output pane's place
  (OUTPUT_VIEW, config.ts), with a × to go back to the sheet; the Output
  pane keeps only its options menu.

- [x] **The top bar's buttons in menus** (2026-11-22, Emily: too many
  buttons; a button like New opening a small bar of its own below it).
  Resolved (2026-11-22): three buttons, New, Open and Save (FileMenus.tsx).
  New opens a bar of New, Template and Create; Template lists the
  templates under the bar (the old Template menu); Save opens a bar of
  Save, Save as, Export and Share. A menu's button is lit while it's open
  (every Dropdown's: an accent tint), and a bar's button that shows more
  (Template) while it shows it. On a narrow screen the bars' icons have
  their words under them (no hover there), so the File menu (☰) is gone.
  Panels now keep on screen as they grow (placeFixedPanel watches their
  size).

- [x] **The ⚙ moved a multiline call's settings up a line** (2026-11-22,
  Emily): changing a table's or plot's settings in its ⚙ wrote them after
  the last column, `x; lines grid`, where the formatter puts them on a
  line of their own.
  Resolved (2026-11-22): `withSettingsText` (tableSettings.ts) writes them
  as the formatter lays a call over several lines out, `x;` then the
  settings on their own line, a level in from the `)`; taking them all
  out takes the `;` and their line too. A test checks the formatter
  leaves whatever it writes as it is, in a block too.

- [x] **Clicks went through the options menus** (2026-11-22, Emily): a click
  outside an open menu closed it and also did what it would have done
  (moved the editor's cursor, chose a tab, pressed a button).
  Resolved (2026-11-22): `closeOnPressOutside` (editor/popover.ts, in the
  module API) closes a panel on a press outside it and swallows that press
  and its click, in the capturing phase, before the editor or a button
  sees them; the Output, editor and template/theme menus (Dropdown) and a
  table's and plot's ⚙ panel use it. A second click does what it says.

- [x] **The options menus: controls lined up, settings grouped** (2026-11-22,
  Emily).
  Resolved (2026-11-22): every options row (Output, editor, Export's
  document options, a table's and plot's ⚙) is one grid, its name on the
  left and its control in a column of one width on the right
  (`--options-control`), every box and menu the same height, a checkbox
  at the column's end; a row of several controls (rows from–to, an axis)
  fills the column. Each menu is in groups under headings: Output's
  Results (sig figs, ≈) and Working (uncertainty working, substitution,
  ·); the editor's Appearance, Typing and Keyboard shortcuts;
  Export's Page, Layout and Title; a table's Table and Rows; a plot's
  Data, Axes, Labels and Colours. In each group, boxes and menus come
  first and checkboxes last (a row with both, an axis's range and log,
  after the plain boxes). The ⚙ panels' groups are declared with
  their settings (SettingsSpec's `groups`, by label; a test checks each
  setting is in one), so the menu's order needn't be the order settings
  are written in a call.

- [x] **Inline tips as tooltips** (2026-11-22, Emily: as the ⚙ menus' already
  are, so the menus aren't busy).
  Resolved (2026-11-22): the help under each setting in the Output options,
  the editor's options (colours, suggestions, results in the editor), the
  Export dialog's document options and the app theme's choices is now its
  row's tooltip. The Create dialog's note is the Copy prompt button's
  tooltip, the Library's intro the Insert button's, and the template menu's
  intro line is gone. Left as they are: descriptions that are what a choice
  is (Create's kinds, Export's formats, the templates), the keyboard
  shortcuts' list, and the Reference's and Library's own text.

- [x] **A visual check of the exports** (2026-11-22, Emily: a sheet compiled to
  Word and LaTeX and looked at, not run every time, but on asking or after
  a change to the exports).
  Resolved (2026-11-22): `npm run visual` (visual/render.check.ts, its own
  vitest config, so `npm test` leaves it out) exports visual/showcase.txt,
  a sheet with every kind of block, as the app does: LaTeX compiled with
  pdflatex, Word with each plot drawn by headless Chrome as the app's
  canvas draws it and turned to a PDF by Word itself (PowerShell, COM);
  every page to a PNG (pdftoppm) in visual/out, with report.txt. CLAUDE.md
  says when to run it. First look found the four items below.

- [x] **LaTeX: a long equation's substitution row runs off the page.** In the
  showcase, `E = 1/2 * m * v_f^2 + m * g * d * sin(theta) - …` is set one
  `=` per row, but its second row (the values substituted) is wider than
  the line on its own, and runs past the right margin. Word breaks it
  within the row; LaTeX should too (a break at a + or −, as `multline`
  or `\allowbreak` in aligned rows would).
  Resolved (2026-11-22): a row with several terms that might not fit
  (`brokenRow`, latexKit.ts) goes to `\msfitrow{before}{row}{rows}`, which
  LaTeX measures with what's before it and, if too wide, sets as its terms
  packed onto rows of their own (`aligned[t]`), split before each top-level
  + or − (`termsOf`: not in brackets, braces, or a number's own sign).

- [x] **Word: chemical formulas have gaps before their subscripts**: H₂SO₄ is
  drawn "H ₂SO ₄", in a substance's line, its molar mass's unit and a
  reaction (the OMML of a subscript with no base, or a space before it).
  Resolved (2026-11-22): mhchem gives a script an empty (phantom) base;
  omml.ts's `scriptOnLast` makes the letters just before it (Na of Na⁺) its
  base instead, so Word draws H₂SO₄ and Na⁺ with no gap.

- [x] **LaTeX: a series of text shows its quotes as two closing quotes**,
  `("KCl", "KBr")` as ”KCl”: `"` typed in maths. Show labels without
  quotes, as a table does, or with proper ones.
  Resolved (2026-11-22): a text value is shown in typographic quotes,
  “KCl” (`stringTex`, text.ts), wherever a value is (every export, the
  Rendered tab).

- [x] **A series of labels in braces shows the braces' text**: `salts = ["{KCl}", …]` lists "{KCl}" rather than KCl in formula style (the table
  of it does it right), in both exports and the Rendered tab.
  Resolved (2026-11-22), with the quotes: a text value's words go through
  the modules' notation as a sheet's text does, so `"{KCl}"` is “KCl”
  with KCl drawn as a formula.

- [x] **No placeholder title on untitled blocks**: an untitled `{ }` block
  shouldn't show "Block" as its title; with no title, there's no title line.

  ```
  **Resolved (2026-11-15):** in the Rendered tab, a block with neither a
  title nor a note has no header at all (`GroupView`), and clicking the card
  goes to its `{` line instead. The LaTeX and Word exports already left an
  untitled block's title out.
  
  ```

- [x] **Blocks titled as sections**: a block's title written with `#` or `##`
  (`# Kinematics {` … `}`) makes it a numbered section or subsection, taking
  part in the numbering as headings do.

  ```
  **Resolved (2026-11-15):** a new reader, `SectionBlockReader`, offered a
  line before the heading reader, reads `# Title {` (any heading level) as a
  heading, numbered by the same counters as any, followed by an untitled
  block holding the lines up to its `}`; so every export and the Rendered tab
  draw it with what they already have. Commands and a note go after the `{`
  (`## Energy {  #val`). The editor folds and indents it as a block. Heading
  levels are named now (`HEADING_LEVEL`).
  
  **Revised (2026-11-15):** a heading above an untitled block wasn't what was
  wanted: the title should stay on the block. Now the block keeps its title,
  with `section` (its level and number, from the same counters as headings)
  on the `GroupBlock`: the Rendered tab sets it in the block's title bar,
  numbered and sized as a section or subsection; the LaTeX export steps the
  section counter (`\refstepcounter`) and titles the card `\thesection\quad
  Title`, so later headings number on from it; Word puts the number before
  the card's title. The editor colours its `#`s as a heading's and the rest as
  a block's title.
  
  ```

- [x] **One Export button instead of the LaTeX tab**: a single Export button opens
  a dialog to choose the format (Word `.docx`, LaTeX `.tex`, more later), with
  each format's options in it (what the LaTeX tab's Document menu holds now).
  Resolved (2026-11-16): **Export** in the top bar, beside Save as, opens a
  dialog (`ExportDialog.tsx`): the format (Word or LaTeX, remembered), the
  document options inline (`DocumentOptions.tsx`, from the old Document
  menu), and Download; for LaTeX, Copy and Show the LaTeX too. The LaTeX tab
  is gone. A format is one entry in `EXPORT_FORMAT`, so another (PDF) is one
  more. The Create dialog's styles became shared dialog styles (`dialog__…`).
  Checked in Chrome: both downloads, Esc, and the format remembered.

- [x] **How expressions are typeset: brackets, multiplication signs and
  fractions.** A lot of the output looks ugly, the chemistry especially:
  brackets where none are needed (or missing where they are), a mix of
  implicit products, `·` and `×`, and fractions that stack badly (units and
  species inside nested fractions, molar masses as g H₂O / mol H₂O over a
  slash). Look at the rules as a whole: when a factor is bracketed, which
  product sign goes between which kinds of factor (numbers with units,
  names, display names, species), when a division is a stacked fraction or
  a slash (inline, in an exponent, a unit's own), and how a value with a
  species reads in each. Collect the worst examples from the chemistry
  sheets and the golden tests first, and decide on the rules before changing
  them. Nested conditions (`c1 ? a : (c2 ? b : c)`) are typeset as a brace
  inside a brace; they'd read better as one brace of three cases.
  Decided (2026-11-16, from a page of each choice drawn now and as its
  alternatives): (1) `×` before a factor that starts with a number, nothing
  before a name, brackets only where needed, in place of bracketed
  quantities side by side and `·` between numbers; (2) units keep the slash,
  `m/s²`; (3) a unit with a species above and below the line is stacked,
  g Na over mol Na; (4) nested brackets go `( [ ( [`, never braces; (5) a
  formula after a name's underscore (`n_H2O`) is drawn as chemistry; (6) a
  condition inside a condition is one brace with every case; (7) a
  function's result unit is said after its equation, "in °", not as an
  arrow after its name.
  Resolved: (1) `productSeparator` (core/products.ts) puts `×` before a
  factor that starts as a number (a number, a quantity, a negative, a value
  in brackets, and Euler's e after a number) and after a quantity, nothing
  between names; values are bracketed only where they'd read wrongly
  (raised to a power, in scientific notation, a negative after another
  factor); `delta`'s working follows the same rule. (3) `unitTex` stacks a
  unit with a species above and below the line. (4) `nestBrackets` goes
  round and square in turn. (5) A module hook, `nameSubscriptTex`, draws a
  name's subscript in its notation: chemistry's, for two or more characters
  of element symbols and counts (`F_N`, `v_AB` stay as they were). (6) The
  Calculator writes a condition's cases itself, following its last case down
  through nested conditions. (7) `resultUnitTex` after the equation. The
  option *Show · in every product* is unchanged.
  Refined (2026-11-16, from a stoichiometry line that read as one run,
  `m 1/M n_Cr/n M_Cr`): a fraction in a product has × on both sides, so a
  chain of conversion factors reads factor by factor (m × 1/M × n_Cr/n ×
  M_Cr); `@inv(…)` counts as the fraction it's drawn as. A fraction of
  numbers is a coefficient, as before (½mv²), and a fraction raised to a
  power starts with its bracket (π^{−½}(Z/a₀)^{3/2}).

## Sheet schema, structure, and language tree

- [x] **Members read straight off a call** (2026-12-10, asked by Emily):
      When defining a substance using @chem.substance({...}) or a reaction,
      values should be able to be called from that inline:
      `M_water = @chem.substance({H2O}).M`. A rule for every module whose
      calls make something with members, as `[…].sum` reads a series inline,
      and picked up by the editor's suggestions.
  Resolved (2026-12-10): a hook on FunctionMember, `made(args)`, says a
  call makes something with members (how it's typeset, and its members for
  suggestions). A core step at the `raw` stage (madeMembers.ts) makes it as
  a line of its own would, under a name the sheet can't write (`made__1`,
  madeName), and reads the member there; each such name is described, so
  messages show it as typed and the working typesets it as a named one's
  (`tex.ts`'s member rule is now `memberTex`, given the namespace's LaTeX).
  Answered by @chem.substance (M with H₂O below), @chem.reaction (ν with
  H₂O below) and @plot (its fit as the plotted series', its series as
  themselves; not drawn). The editor suggests the members after the call's
  dot (typing.ts's `afterCall`). chemistry.test.ts, fitNames.test.ts,
  intellisense.test.ts; a language-tree topic under "@", with an example.

- [x] `[medium]` **A call's arguments split inside brackets** (2026-12-07,
      found by step 2 of "The text-splitting helpers on nodes"). `readCall`
      (tree/expressions.ts) splits a call's arguments at every `,` and `;` the
      lexer read, whatever their depth, and the lexer makes no node of a group
      or a list: so `f((a, b), c)`, `max([1, 2], 3)` and `@plot((t1, x1), (t2,
      x2))` are read with a group or list broken across arguments, its `)` an
      error node. The text is unchanged and mathjs gets it right, so only what
      reads the expression's nodes sees it. Split at depth 0 (`levelled`), run
      side by side over the suite first, as a step of its own.
      Resolved (2026-12-07): `readCall` splits at the call's own separators
      only, at depth 0 (`levelled`). Side by side over the suite first: 532 of
      about 36,700 calls read differently (many of them the literals test's
      TypeScript), each a group or list with a comma inside an argument, now
      read whole; outputs unchanged. Pinned in `expressions.test.ts`.

- [x] `[high]` **Errors in MathScribe's words: a line that can't be read**
      (part of "Errors in MathScribe's words, not mathjs's"). `y = x +` gives
      `Unexpected end of expression (char 12)`, `v = (2.0 m` gives `Parenthesis
      ) expected (char 32)`. The syntax tree can say what's wrong and where.
      Resolved (2026-12-07): where mathjs can't read a line (the adapter's
      `MATHS_ERROR.syntax`), the engine says what's wrong from the line's tree
      (`engine/core/syntaxErrors.ts`), from the first problem in it
      (`tree/problems.ts`, `firstSyntaxProblem`): a missing term ("A value is
      missing after +."; a conditional's other case; a unit after `to`),
      parts that fit nowhere ("There's a ) with no ( before it to close.",
      "2 3 + can't come straight after 1: …"), or a bracket never closed
      ("sqrt( is never closed: …"). A line mathjs reads is never looked at.
      On the way, the tree reads an operator where a term should be (`2 * * x`)
      as a missing term, as mathjs does, not as a term. Examples in the
      behaviours sheet's errors.

- [x] `[high]` **The tree reads `x to N m` differently from mathjs**
      (2026-11-30): the tree reads `torque to N m` as `(torque to N) m`,
      mathjs as `torque to (N m)` (`src/lib/tree/expressions.test.ts`, when the
      line is in a sheet). A unit after `to` runs to the end of the line. Put
      `torque to N m` back in the behaviours sheet (Unit conversions) once it
      reads the same.
      Resolved (2026-12-04): after `to`, the lexer reads units joined by
      spaces as one unit too (`unitAt`'s `spaced`, `literals.ts`'s `nextUnit`
      and `SPACED_UNIT`), `N m`, `kg m^2`, `J mol^-1 K^-1`, ending at a word of
      the language's own (`to m in cm`, `to m pm 1`); after a number a space
      still ends a unit (`1/2 m v^2`). The writer writes it `unit("N*m")`. So
      `m` there is metres even where m is a variable (before, `torque to N m`
      with `m = 2.0 kg` was `Units do not match`). Back in the behaviours sheet,
      with `m` a variable. A unit in brackets after `to`, `to J/(mol K)`, still
      reads only `J` (mathjs reads it right): left for now.

- [x] `[high]` **A unit in brackets, after a number or `to`** (2026-12-04;
      after a number too, 2026-12-08): `x to J/(mol K)` and `2.09
      J/(g*celsius)` read only `J` as the unit, the rest as maths (an error
      node after `to`; a group of symbols after a number, shown as variables),
      though mathjs reads both right. Read the brackets into the unit, as `N m`
      is after `to` ("The tree reads `x to N m` differently from mathjs",
      CHANGELOG).
      Resolved (2026-12-08): a group in brackets after a unit's joiner (`/`,
      `*`, `·`) is part of the unit when all that's inside it is a unit, read
      as after `to` (spaces join): `J/(g*celsius)`, `J/(mol K)^2`, groups
      inside groups. `literals.ts`'s `unitGroupAt` finds the group; the lexer
      (`unitAt`, `isWholeUnit`) and the writer (`readUnit`, `J/(mol*K)` for
      mathjs) each read what's inside. A group with anything else in it, or
      left open, is maths as before (`m/(2 s)`, `m/(t_1 - t_0)`). No error or
      warning (Emily). So `4.18 J/(g*celsius)` is highlighted as a unit and
      shown J/(g·°C). In the behaviours sheet (Unit conversions); tests in
      `lexer.test.ts` and `tex.test.ts`.

- [x] `[high]` **`7e1 ms` for 0.07 s** (part of "Units shown as a reader
      expects", 2026-11-30): `2.35 s - 2.28 s` shows `7e1 ms`, not 0.07 s: a
      prefix and scientific notation where plain digits read best.
      Resolved (2026-11-30): where the library's prefix leaves more digits
      before the point than the value has sig figs (70 ms at one), the
      unit's own prefix is used instead, if it doesn't do the same
      (ValueTex.split): 0.07 s. Where the library's reads well, 71.2 ms,
      12.000 km, it's kept. The behaviours sheet shows it.

- [x] `[high]` **Results that are wrong without an error** (2026-11-30, found
      expanding the behaviours sheet). A lab report is only as good as the
      trust in its numbers, so each of these should be an error or a warning:
      - A display name reaches outside its `@scope`: `T:"Period"` in one scope
        turns `p V = n R T` in another scope's `@formula` into `n R Period`
        (and `@formula` shouldn't use a sheet's display names at all).
      - The taken names (below) are part of this.
      Resolved (2026-11-30): its other parts each have an entry below (`+-`,
      a name whose line failed, a bare 0 in `@solve`, `sin(30)`, imaginary and
      infinite values, a `{{value}}` in the export). The display name: a
      series' display names are put back as each block closes
      (`seriesNamesOutside`, in pushScope and popScope), so one given in a
      `@scope` ends with it, as its series does (a plain value's already did);
      and `@formula` draws every name as typed (`namesAsSymbols`, while
      formulaTex draws). The behaviours sheet's formulas have `p V = n R T`
      again. The taken names are their own item, now `[high]`, with what was
      found here (T read as tesla, m as metres, in a scope without them).

- [x] `[high]` **A `{{value}}` that can't be worked out, in the export**
      (part of "Results that are wrong without an error", 2026-11-30):
      `{{T_mean}}` in `@text`, with `T_mean` undefined, goes into the export
      as the text `{{T_mean}}`, with no error on the line.
      Resolved (2026-11-30): the line did have its error (the text block's,
      shown in the Rendered tab); only the LaTeX export left it out. A text
      block's or heading's error is now a `% Error:` comment above its text,
      as a calculation's is, the text kept (`withErrorNoted`,
      output/constructs/lines.ts). The behaviours sheet shows it.

- [x] `[high]` **Imaginary and infinite values** (part of "Results that are
      wrong without an error", 2026-11-30): `sqrt(-4)` is `2i` and `1/0` is
      `Infinity`, quietly.
      Resolved (2026-11-30): a sheet's line whose value has an imaginary part
      ("This has no real value: …") or is infinite or undefined ("… a
      division by zero, or the like") is an error (`notRealProblem` in the
      calculator; the adapter's new `isComplexValue`). A row of a table's
      column or a series worked out inside a line isn't checked
      (`linesInLine`), so one row of `1 / a` at a 0 doesn't spoil the table.
      The Basics topic says so; the behaviours sheet shows both.

- [x] `[high]` **`sin(30)` without a hint** (part of "Results that are wrong
      without an error", 2026-11-30): `sin(30)` is −0.988 with no hint that
      degrees were likely meant (a warning for a trig function of a bare
      number far from radians' range).
      Resolved (2026-11-30): sin, cos or tan given a plain number, or a name
      holding one, of more than a whole turn (2π) warns: "sin works in
      radians, so 35.0 is taken as 35.0 rad. For degrees, write it with deg:
      35.0 deg." (`likelyDegrees` in the calculator, the number as typed). A
      formula, `sin(2 * pi * f * t)`, is radians on purpose and isn't
      checked. The Basics topic says so; the behaviours sheet shows it.

- [x] `[high]` **A bare 0 in `@solve`** (part of "Results that are wrong
      without an error", 2026-11-30): `@solve(0 = v_0^2 - 2 * g_0 * h, h)` says
      "no real solution": the bare `0` has no unit (`0 m^2/s^2` solves, 7.34
      m). Read a bare 0 as having any unit, or say the units don't match.
      Resolved (2026-11-30): the rearranged formula was (v_0² − 0)/(2g_0),
      whose unitless 0 clashed with m²/s², and a branch that can't be worked
      out was taken for one with no real value. The Solver's `add` and `sub`
      (lib/maths/solve.ts) now leave out a bare 0, as a hand rearrangement
      would: h = v_0²/(2g_0) = 7.34 m. The behaviours sheet shows it. (On the
      way: the golden sheets' tests get 30 s, the behaviours sheet having
      grown past the usual 5 s under a full run.)

- [x] `[high]` **A name whose line failed** (part of "Results that are wrong
      without an error", 2026-11-30): a substance's amount that fails to be
      set (`HCl.n = n_b * rx.HCl / rx.NaOH`, `n_b` without a species) leaves
      it at its default 1 mol, and the lines after go on with it: `c_a = HCl.n
      / V_a` shows 40.00 M HCl.
      Resolved (2026-11-30): the calculator keeps the names a failed line
      assigns (`unworked`, with the scope it was in), and a later line using
      one is an error naming it ("HCl.n wasn't worked out: its line has an
      error …"), which marks that line's own names in turn. A namespace's
      member marks the whole namespace (`HCl.m` follows from `HCl.n`); working
      the name out again clears it; a failure inside a `@scope` isn't seen
      outside it. It covers a plain name too: after `E = 1/2 * m * v^2` fails,
      `sqrt(2 * E / m)` no longer quietly uses mathjs's e.

- [x] `[high]` **`2.0 +- 0.1` is quietly `2.0 + (-0.1)`.** (Raised 2026-11-30:
      `2.00 kg +- 0.05 kg` shows 1.95 kg, a wrong result.) With `pm` the only
      way to write an uncertainty, `+-` is now read as mathjs reads it. It
      goes with "Clear errors for names that are taken" above.
      Resolved (2026-11-30): a line with a `+` touching a `-` (two delimiter
      tokens, no space), or a `±` (an unknown token, `PLUS_MINUS_SIGN` in
      syntax/lexical.ts), is an error before it's worked out
      (`misspeltUncertainty`, in the calculator's `expand`): "An uncertainty is
      written with pm …". `3 + -2`, with its space, is maths as written. The
      Uncertainty topic says so, and the behaviours sheet's errors show both.

- [x] `[medium]` **`@scope` and `@text` blocks, and no cards** (2026-11-29,
      Emily; after the steps a line shows). `@scope { }` is the only scoping
      block, titled by an optional argument: `@scope(## Title) { }` a heading
      of that level, `@scope(Title) { }` a plain bold title. `@text(…) { }`
      (same title form, no scope) replaces `@layout.text`; `Title { }`,
      `# Title { }` and a bare `{ }` stop being read. `@layout` keeps
      titlepage, list, center, column, hidden, multiline, sci, dec. No cards:
      in the Rendered tab, nested blocks are slightly indented with a line
      down their depth (like an editor's indent guides); in the exports a
      title is a heading at its level and the lines are plain (the "Blocks as
      cards" option and mdframed go). Covers `@constants`, species' names and
      a call's working as well as scopes. Decided (2026-11-29): `@layout`
      blocks take no title (wrap one in `@scope(Title)`); `@text` is hidden or
      set in columns by a layout around it (`@layout.column { @text { } }`,
      two blank lines starting the next column, a text block of its own).
      Resolved (2026-11-30), in three steps: (1) the language: `TITLED_HEAD`
      and `readTitled` (syntax/blocks.ts) read both openers, the tree tokens
      their titles; an old opener still holds its lines, with an error saying
      how to write it; every sheet, example and test converted. (2) The
      Rendered tab: `BlockTitle` and an indent guide (`.block__body`,
      `--guide` per theme) in place of cards. (3) The exports: `titled` in
      latexKit and docxKit writes a block's title as the heading line of its
      level (`headingLine`, `headingParagraph`, shared with `#` lines) and its
      lines plain; the `cards` option and mdframed removed. Also: a formula in
      text is braced, `${\ce{CuSO4}}$`, so a series' member's `_i` after a
      display name ending in one compiles in LaTeX.

- [x] `[medium]` **Steps a line shows, chosen one by one** (2026-11-28,
      Emily; design doc's "Steps a line shows"). The engine tags each step of
      a line's working: `name`, `sym` (symbolic), `sub` (substituted), `sim`
      (intermediate working), `raw` (unrounded, only when it differs), `val`
      (the result); and `unc`, every step's values with their ± inline (not
      on a `delta F` line, whose value is the uncertainty). Chosen by a
      built-in of its own, `@steps` (apart from `@layout`): a chain starts
      from `full` (every step), `.only` (none but those listed) or `sheet`
      (the sheet's `steps` setting, default `name sym sub sim val unc`,
      today's default output, replacing `showSubstitution`), or else from its
      context; step words add, words after `.not` remove
      (`@steps.full.not.sub`, `@steps.raw`). Built from the outside in: the
      sheet setting, then each `@steps` above, outermost first, an explicit
      start resetting. A function's card adds layers: above the definition
      (its default), above the call, then in its body (inline,
      `f(x) = @steps.only.name { x }`, or a block), which no call overrides;
      the calling line takes its steps from where it sits. Replaces `@layout`'s
      `.sym`, `.val` and `.full` and the `bareSymbol`/`calledFormula` flags.
      Errors listed in the design doc. A declaration's settings
      (`x:sci:"Distance":km`) stay about the variable, never the steps. Tag
      steps first, outputs unchanged, then the words.
      Resolved (2026-11-29), in three steps: (1) each step tagged with its
      kind (`Step`, `STEP_KIND`, syntax/steps.ts); (2) a line drawn from the
      set of steps it shows (`layoutEquation(shown, …)`); (3) `@steps` blocks
      read by the tree (`StepsSyntax`, `StepsReader`), their chains carried in
      `LineContext.steps` and resolved by `stepsOf`; a function's layers in
      `traceCall`, a one-line function's inline `@steps` body; `{{@steps…{…}}}`
      in text, worked out as the sheet's line; a line that's just a name shows
      its definition as its sym step; the Output options' "Steps shown"
      (`CalcOptions.steps`) replacing "Show substitution", the workers always
      making their sub steps for the line's set to choose; `unc` left out
      shows each value as its uncertainty rounds it, without ± (ValueTex's
      `showingUncertainty`). `raw` is chosen but not yet made: see TODO.

- [x] `[high]` **Core, modules and the maths library, in three steps**
      (2026-11-23, Emily). Decided: series are core (a kind of value, as
      tuples are; their notation and `@table`/`@plot` the series module's);
      the maths library goes behind one adapter with MathScribe's own types
      ("layers 1 and 2": not our own syntax tree yet); the module API exposes
      only that interface, never mathjs's types. In this order, so code moves
      once; each step behaviour-neutral, the golden tests proving it, checked
      in with Emily between steps:
      1. **The core stops naming modules' concepts** (CLAUDE.md: "The core
         asks; modules answer"), one at a time:
         - ~~plots~~ (done 2026-11-23): a plot is a module's *figure* now, a
           drawing above its line's equations (`CalcResult.figure`,
           `EngineModule.figureKinds`, `ModuleFigureKind`: view, LaTeX,
           preamble, picture). The line stays a calculation, so its fits'
           equations, a named plot's `defines` and the editor's hovers are
           unchanged. output/plot.ts, latexKit's `plotToLatex` and the plot
           view moved into the series module (plotGraph.ts, plotLatex.ts,
           plotView.tsx, plotFigure.ts); plotImage.ts became the generic
           figures.ts; Word's pictures are named Figure n (media/figureN.png).
           Golden tests and the visual check's pages unchanged.
         - ~~fits~~ (done 2026-11-23): `FIT`, the missing-fit message and
           R²/χ²'s typesetting are the series module's (syntax.ts,
           fitNames.ts), through two new hooks, `EngineModule.explainMessage`
           and `memberTex`. (fitNames.ts still matches mathjs's "Undefined
           symbol" text: step 2's typed errors replace that.)
         - ~~solved names~~ (done 2026-11-23): no hook needed. The core's
           hidden name is generic now, a value a module holds for itself and
           shows as the name it stands for (`heldName`, held__x; `solved` no
           longer a reserved namespace, `held` is). @solve uses it.
         - ~~the "square brackets make a series" error~~ (done 2026-11-23): a
           series module step at the `check` stage (brackets.ts). It now runs
           after the core's two checks at that stage, so a line that's wrong
           both ways (`w = t * [1, 2]`) gets the series-as-value message.
           (`seriesHint`, statistics and lookups stay core: series are.)
         - ~~caption kinds~~ (done 2026-11-23): `CAPTION_KIND.table` was the
           core's; `CaptionKind` is a string now, `Table` the series module's
           (`TABLE_CAPTION`).
         Left, for step 2: `src/lib/maths/solve.ts` (the `Solver`, polynomials,
         isolating an unknown) is maths the solve module uses, built on mathjs's
         `simplify`/`derivative`; it moves with the adapter.
      2. Decided 2026-11-23 (Emily, all four): the folder is
         `src/lib/maths/library/`, `index.ts` the interface and `mathjs.ts` the
         adapter; an expression keeps mathjs's node shape as MathScribe's
         contract (our type names, built and checked only through the
         interface); quantities only through functions (`magnitude(q, 'm')`,
         not `q.toNumber('m')`); sub-steps (1) the folder, instance, names,
         types and guards, with the boundary rule and a shrinking list of
         files still using mathjs, ~~done 2026-11-23~~; (2) typed errors,
         ~~done 2026-11-23~~ (`mathsError(problem)`: a `MathsError` by kind,
         undefinedName, undefinedFunction, unitsDiffer, cannotConvert or other;
         the adapter alone knows mathjs's wording, and library.test.ts runs
         mathjs so a reworded message fails there. It reads a thrown error or a
         message, since most errors are text by the time they're explained;
         once evaluating goes through the interface, in (4), the adapter can
         throw them typed);
         (3) values, ~~done 2026-11-23~~ (quantities, tuples, arithmetic,
         formatting, and adding units and functions to the library, all as
         the interface's functions: no `Unit`, `Matrix` or `math.*` value call
         left outside the adapter in src/lib; math.ts's additions use
         `defineFunctions`/`defineUnit`/`libraryFunction`. Nine files off the
         list: aggregates, declarations, math, normalise, numbers,
         sheetConstants, sigFigs, tex, sheet/values);
         (4) expressions and the writer's `source.*`, ~~done 2026-11-23~~
         (`parse`, `compile`/`evaluateCompiled`/`evaluate`/`evaluateText`,
         `findAll`, `transform`, `copyExpr`, `exprText`, `exprTex` with a
         `TexOptions` handler, builders `symbol`/`call`/`operator`/`constant`/
         `paren`/`assign`, `Scope`/`ScopeMap`, and `source.quantity`/`unit`/
         `literal` for the writer; `derivative` and `simplify` too, which
         propagation needed. No core file imports mathjs now; only
         maths/solve.ts and the modules are on the list. Still to do there:
         the adapter throwing typed errors itself as it evaluates, rather
         than `mathsError` reading messages; about 70 comments in the core
         that name mathjs; and the tree's lexer, which mirrors mathjs's own
         reading of characters (its delimiters, `isAlpha`), so is the
         library's knowledge outside the adapter); (5) algebra, ~~done
         2026-11-23~~ (the Solver builds and simplifies through the
         interface, `mapParts` added; it takes no instance now);
         (6) the module API and the modules, ~~done 2026-11-23~~ (plugin.ts
         exports the interface, `export *`, and no longer `math`; the hooks
         take `Expr`/`CallExpr`; chemistry, series, solve and vectors moved
         over. Emily asked that the core give modules a way to declare and
         add their own units when needed: `EngineModule.units()` (added when
         the module's installed, before its functions), `functions()` (its
         functions by name, `adding` and `replacing`), and `declareUnit` for a
         unit made as a sheet needs it, with no definition for a unit of its
         own kind (chemistry's species, each declared the first time it's
         named). plugin.test.ts's example module shows all three. Only the
         adapter imports mathjs; the boundary test's list of exceptions is
         gone. The engine's own molarity is added in math.ts as it loads,
         with `defineUnit`: through `declareUnit` it would run before
         module.ts had loaded).
         **Maths library behind one interface**: a folder (e.g.
         `src/lib/maths/mathjs/`) the only one importing `mathjs`, enforced in
         `boundaries.test.ts`. It offers named operations (parse, evaluate,
         units, node guards and builders, TeX, derivative, simplify) under
         MathScribe's own type names (`Expr`, `Value`, `Quantity`, …), and turns
         mathjs's errors into typed ones (`UndefinedSymbol { name }`) so nothing
         matches message text (results.ts, series' plot.ts and where.ts do
         now). Found 2026-11-23: 30 files import mathjs (18 core, 10 in
         modules), about 200 `math.*` calls; `plugin.ts` exports `math` and the
         EngineModule hooks take `MathNode`/`FunctionNode`. The plugin API
         changes to the interface's types, and the chemistry, series, solve and
         vectors modules with it. Also mathjs-shaped, to move behind it: the
         source text the writer produces (`unit("…")`, `lit("…")`) and hidden
         names (`chem__mm__Na`, because mathjs names have no dots).
      3. **Split `src/lib/engine/core/calculator.ts`** (~79 KB, ~1,500 lines,
         one class) along the seams left, each a typed collaborator with a
         narrow interface (as `Aggregates` and `SheetConstants` are), not loose
         functions: formatting and TeX (formatNumber, the uncertainty and
         value TeX, toTex, formulaTex), first; constants (declareConstant*,
         defineConstant); scopes and variable summaries. The line pipeline and
         evaluateParsed stay, as the core of it. Why: a concern can then be
         read whole (an edit needs only the part read, but understanding one
         now means piecing it together).
         ~~Done 2026-11-24~~, as far as is worth it: values shown (sig figs,
         notation, uncertainty, tuples, as LaTeX) are `ValueTex`'s
         (valueTex.ts); expressions as the working shows them, a call's
         parameters as its arguments, and values substituted are
         `WorkingTex`'s (workingTex.ts); each takes a small host of what it
         needs of the Calculator. calculator.ts is 63 KB now (from 79). Left
         where they are, on purpose: the constants (already `SheetConstants`'s;
         what stays is three one-line pass-throughs and `defineConstant`,
         which works the line out through the Calculator itself) and the
         variable summaries (`summary`, `assignedBy`, `describe`, ~50 lines
         tied to scopes and views): moving either would add a host for little.
      **Still open** of this item: the adapter throwing typed errors as it
      evaluates (not `mathsError` reading message text); the ~70 comments in
      the core that name mathjs; and the tree's lexer, which mirrors mathjs's
      own reading of characters (its delimiters, `isAlpha`).
  Resolved (2026-11-23 to 2026-11-24): all three steps done, as each says
  above. The core no longer names modules' concepts; the maths library sits
  behind one adapter (`src/lib/maths/library/`, only `mathjs.ts` importing
  mathjs, enforced by `boundaries.test.ts`), the module API exposing only its
  interface; calculator.ts split into `ValueTex` and `WorkingTex`. Left open,
  moved to TODO.md (2026-11-28): the adapter throwing typed errors and the
  comments naming mathjs ("The maths adapter's loose ends"); the lexer
  mirroring mathjs's reading of characters ("The syntax tree and semantic
  layer").

- [x] `[medium]` **Where a calculation ends and a formula begins.** An
  expression with a name that has no value (an `x` in a derivation) has no
  clear home but `@latex`, so AI's sheets fall back to `@latex` for
  anything symbolic. Look at an explicit symbolic form, or a clear rule
  for free and bound names (it goes with the calculus items in section 1 and
  the Create prompt's item in section 6).
  Resolved (2026-11-23, Emily: "go with your recommendation"): an explicit
  form, not a rule. A probe showed a rule can't work: single letters are
  units and constants (`F = m * a` only complained of `a`, `m` being metres;
  `v = sqrt(2 * E / m)` after an unread `E` silently gave 2.33 m^-0.5, `E`
  being mathjs's e). So a new module, `src/modules/formula/`: `@formula { }`
  is a card of formulas, each line typeset and never worked out, every name a
  symbol (never a value, unit or constant; `1/2 m v^2`'s m is a mass), each
  `=` setting sides apart (`p V = n R T`). It defines nothing: values are
  worked out on calculation lines or with `@solve`. The core gained one
  generic piece, `Calculator.formulaTex`, with `formulaSides` in writer.ts
  (a quantity's unit written as a symbol, `WriteNotes.symbolic`). The
  language tree has a Formulas topic; `@latex`'s entry says it's for what
  MathScribe can't write; the Create prompt's formula-sheet option asks for
  `@formula`. The showcase sheet has one (checked in both exports). Golden
  tests unchanged but for the new example. Left for the calculus work:
  operations on a formula (`@derivative`, simplifying, `@solve` on one).

- [x] `[low]` **`t.mean` beside `t.avg`.** `SERIES_SUFFIXES`
  (`src/lib/syntax/settings.ts`) reads both as a series' mean; the
  Reference shows only `.avg`. Keep one (one way to write each thing).
  Resolved (2026-11-23, Emily: "yes"): `.avg` is the only spelling;
  `mean` is gone from `SERIES_SUFFIXES`, so `t.mean` is no longer a
  statistic. The language tree test no longer sets `.mean` aside. Golden
  tests unchanged (no sheet used `.mean`).

- [x] `[low]` **One canonical spelling for each thing.** `pm` and `±` both
  write an uncertainty (also `+-` is sometimes written, which isn't read);
  an import's uncertainty columns can be named several ways. Pick one form
  to use in every example, the Reference and the Create prompt, so the
  sheets people and AI write stay alike (the others still read).
  Resolved (2026-11-23, Emily: "use only pm for declaring uncertainty";
  stick to single canonical ways of writing things as a principle): `pm`
  is the only way to write an uncertainty; `±` is how one is shown. The
  lexer's `±`/`+-` rule is gone (`±` is now an unknown token), and
  `PAREN_PM` and `splitPm` read only `pm`. The Reference's Uncertainty
  entry no longer offers the others. The others stop being read rather
  than still reading, per the principle now in CLAUDE.md ("One way to
  write each thing"). Golden tests unchanged. The remaining duplicate
  spellings found (`.mean` beside `.avg`, the import's uncertainty column
  names, `+-` now quietly read as `+ -`) are their own to-dos in section 7.

- [x] `[medium]` **One way to write a comment, and `#` only for headings.** `#`
  is now a heading on a line of its own, a note after a calculation
  (`  # weight`) and a display command (`#sym`, `#val`, `#hide`,
  `#list(a)`), while `//` is a comment. Look at `//` as the only comment
  (and a calculation's note), `#` only for headings, and the display
  commands in one consistent form of their own (e.g., `@`, like `@layout`'s
  members).
  Resolved (2026-11-23, Emily: get rid of the inline commands; no backward
  compatibility for now, a directive in CLAUDE.md): `#` is only a heading,
  at the start of a line; `//` starts a comment line and, after what a line
  says, its note (syntax/notes.ts, which replaces commands.ts; a `//` in a
  quoted string is the string's). The inline commands are gone: how lines
  are shown is set only by an `@layout` block around them (`.sym`, `.val`,
  `.full`, `.hidden`, `.multiline`, `.sci`, `.dec`), which reaches the
  `{ }` blocks inside it; a one-line layout is a block of one line. The
  `command` token kind, the editor's `#` completions, hovers and colour,
  `commandTerm` and `TERM_KIND.command` went with them; a block's
  `.sci`/`.dec` now ranks below a variable's own notation (there's no
  line-level one). A `#` after a calculation is an error saying a note
  goes after `//` (mathjs would have dropped the rest of the line as its
  own comment). `@constants` and `@chem.species` cards are hidden by an
  `@layout.hidden` around them. The language tree's "Display commands"
  topic is now "How lines are shown"; the sample, templates, AI prompt,
  showcase and tests moved to the new form; the golden snapshots changed
  only in the Reference's examples and the hydrogen sheet's line numbers.
  A block's setting is its `display` (`DISPLAY`, `Display`: full, sym,
  val, hidden), no longer its `command` (`LINE_COMMAND`). An `@layout`
  block that only sets how its lines are shown (`onlyShows`: no layout,
  columns, title or note) has its lines flow with those around it
  (`flowing`): one `gather*` in LaTeX with the lines before and after, and
  each line its own item in a list, as when the commands were on the lines.

- [x] **GitHub's build failing, on and off, since multiline calls** (2026-11-23,
  Emily): the test that round-trips every file in the repository timed out
  at 30 s on GitHub's runners, so nothing was published (six failures since
  951669a, Nov 19; the passing runs in between were just under). Found: a
  line carrying on a continued line (one with a bracket still open) was read
  after everything the lines before it had said, lexed again whole for each
  line, so reading one took time growing with the square of its length:
  `src/lib/language/topics.ts`, whose TypeScript holds a bracket open over
  1,000 lines, took 18–27 s alone, and a sheet with an 800-value series typed
  one value a line took 3.2 s (the editor reads lines the same way).
  Resolved (2026-11-23, decided with Emily): a continued line carries a short
  context instead (`carriedContext`, lexer.ts): each call still open, by its
  head (`@plot(`), then what's said since the innermost span's last `,` or
  `;`, after `= ` if its `=` has been read, so the next line is read as it
  was. An opener a later line could close into one part (a label's `"`, a
  `{species}`, a vector's `<`) is kept, with the part before it; which ones
  can is each rule's to say, a new hook, `LexRule.pending` (the core's quote,
  chemistry's species, vectors' `<`), so the core knows no module's syntax.
  `said` is kept as it was for the editor's parameter hints, which count
  commas back to the call. Checked side by side with the old reading over
  every continuation line in the repository and the whole suite (5,386
  lines, 1,121 tests): no difference; the cases where they first differed (a
  quote, a brace and a `<` closed on a later line) are tests now. topics.ts
  reads in 0.36 s, the series of 800 in 55 ms (3,200 in 206 ms).

- [x] **Foundations**: the tree's shapes (`Token`, `SyntaxNode`, `SheetTree`),
  a registry of kinds that modules declare into, encode and decode, and a test
  that every sheet (and any text) round-trips exactly, through JSON too.

  ```
  **Resolved (2026-11-15):** `src/lib/tree/`. `encode` splits the text into
  lines (each keeps its own ending: `\n`, `\r\n`, `\r`, or none) and reads
  each into a frozen node (indent, content, trailing spaces, ending as
  tokens); for now a line is `blank`, `comment`, or `line` (content not read
  into parts yet). `decode` joins the tokens back. Lines are cached by
  context and text (least recently used dropped past 20,000), so an unchanged
  line is the same node in the next tree, and a node's text is kept by the
  node (a WeakMap). Kinds are declared in `registry.ts` with what each is and
  whose (a clash between owners is an error); `check.ts` checks a tree from
  elsewhere (its shape, its kinds declared); `migrations.ts` has the schema's
  version (`mathscribe/1`) and the place for migrations. The test
  round-trips the sample, every Reference and Library example, every file in
  the repository and 500 random texts, each through JSON too. A 4,070-line
  sheet (4,000 rows of imported data): 3.6 ms to encode cold, 1.4 ms after an
  edit, 0.4 ms to decode; its JSON is about 5 times the text (it compresses
  well, and imported data will become one node).
  
  ```

- [x] **Line parsers**: reading splits in two, text → tree, then tree → blocks.
  Each line reader's matching becomes a parser that gives a node of its kind
  (assignment, heading, block opener and closer, …), with contexts for what a
  line is inside (prose, raw LaTeX, imported data, a function's body); the
  modules' readers give their own kinds (chemistry's species block and
  reaction line). Blocks become nodes that hold their lines. Imported data is
  one node, not a token per cell.

  ```
  **Progress (2026-11-15), the first half: text → tree.** A grammar
  (`tree/grammar.ts`) of contexts and kinds of line, declared as data by the
  core (`tree/core.ts`, in the reading layer's order) and by modules
  (`EngineModule.grammar()`: chemistry's species block, species line and
  reaction line). A line is read by its context's syntaxes into its kind,
  with its content as tokens (body, #commands and note; a heading's `#`s and
  title; prose and raw LaTeX whole); a line that opens a body becomes a node
  holding it, its body's lines (nested blocks as nodes) and its closing line.
  Bodies end at their `}`, a `}` on its own (raw LaTeX), or where the
  indentation does (a function's body, imported data, whose rows are one
  node). Still to do: the reading layer reads blocks from the tree rather than
  from the text.
  
  **Resolved (2026-11-15), the second half: tree → blocks.** The
  `SheetReader` encodes the sheet, turns its tree into items (each node with
  its line numbers: a block's opener, body and `}`), and reads each with the
  reader of its kind (`NodeReader.kinds`; two readers for one kind is an
  error). Block readers take their lines from their node instead of looking
  ahead through the text (`BracedReader` and moving the sheet's place along
  are gone); a `{ }` or `@layout` block reads its body, then its `}`
  (`SheetReader.closeAt`); the sheet-wide readers (`@constants`, species'
  names) find their blocks by walking the tree. Chemistry's readers read its
  own kinds. Output unchanged (every golden test), and as fast: a 3,800-row
  import sheet evaluates in about 50 ms, before and after.
  
  ```

- [x] **The editor reads the same tree**: highlighting, folding and indentation
  from the tokens, so the editor's own line rules (`language.ts`) go.

  ```
  **Resolved (2026-11-15):** reading one line at a time is the tree's own
  now (`tree/stream.ts`, `stepLine`: a line and the bodies open above it →
  what it is, its role, and the bodies after it), and `encode` builds the
  tree from those steps. The editor's highlighting carries the same small
  state from line to line, reads each line with `stepLine`, and colours its
  tree tokens (indentation, a heading's `#`s, #commands, note) by kind, with
  what a line says coloured by its kind (a calculation's numbers, units and
  names; a block's title; prose; raw LaTeX; imported data's rows). Folding,
  indentation, imported data's rows and where suggestions stay quiet come
  from `editor/sheetLines.ts`, the document's lines read in their places
  (once per version of the document). The editor's own line rules
  (`lineKind`, `opensText`, the brace counting) are gone; an `if` / `else`
  in a function's body still folds by indentation, as the tree doesn't hold
  a function's branches yet. (Since 2026-11-16 there are no branches: `def`
  was removed.)
  
  ```

- [x] **Introspection and validation**: a JSON Schema made from the registry,
  for checking a tree from a request; the schema listed for the editor and docs.

  ```
  **Resolved (2026-11-15):** `tree/schema.ts`. `introspect()` lists, as plain
  data, every kind of node and token (what each is, whose), every context,
  and every kind of line (where it can be, what it opens, in the order a line
  is offered them); what a kind of line opens is declared data now, not a
  function, so it can be listed. `jsonSchema()` is a JSON Schema (draft
  2020-12) of a tree, one definition per kind with its description and
  owner, exactly the fields a tree has. It's published with the app at
  `/schema/mathscribe-1.schema.json` (`public/schema/`), kept up to date by a
  test (a file snapshot: `npx vitest run -u` writes it). The tree's own check
  (`check.ts`) agrees with it: it now also rejects fields a tree doesn't have,
  and a schema newer than this MathScribe reads; a test checks both accept
  every example's tree and reject the same broken ones.
  
  ```

- [x] **Expressions as tokens**: names, numbers, units, `{species}`, `<…>`, so
  the modules' text-rewriting hooks (`expandSyntax`, `readAfterUnit`) become
  kinds of token they declare.
  Resolved (2026-11-22, the to-dos' sweep): done by 5b, as the progress
  notes below say: the hooks are gone and modules declare their kinds of
  token, writers and unit rules. What 5c left was either removed (`def`,
  `if` / `else` / `return` bodies, 2026-11-16) or is tracked elsewhere: the
  editor's remaining patterns under **One harmonious structure** (step 5's
  "Still read with patterns"), and the middle's text reading under
  **MathScribe as a language**.
  Progress (5a, the tree reads them): `lexer.ts` reads an expression into
  tokens and nodes by rules, each declared with what it reads and whose. The
  core's follow mathjs's own grammar (its delimiters and named delimiters,
  its number and name characters, from `math.parse`), so the tokens are the
  ones mathjs reads; numbers, units (after a number, after `to`, after `:` on
  the left of the `=`), names, `@` functions and constants (with their
  precision), keywords, strings, and anything else as `unknown` (nothing is
  lost). Nodes only where something holds parts: a quantity (a value and its
  unit), a call, and a value in text (`{{…}}` in prose and headings, not in
  `$…$` maths); operators stay flat. Modules declare rules of their own
  (`ModuleGrammar.lexRules`), tried before the core's: a vector `<…>`
  (vectors), a `{species}` (chemistry), and a series call's settings after
  `;` as one token (series). The editor colours lines from these tokens, so
  its own expression tokenizer is gone. Calculation, constant, function and
  `def` lines are read this way; the lexer's rules are listed in
  `introspect()`. Next: 5b, the engine reading the tokens, so the modules'
  text-rewriting hooks go.
  Progress (5b, the engine reads them): the engine writes an expression for
  mathjs from its tokens (`core/writer.ts`), not by searching its text. Each
  kind of part has a writer: the core's write a quantity as its value times
  its unit, a unit after `to` as a unit, a number as typed (`lit("2.0")`);
  a module's (`EngineModule.writers`) write its own kinds and are tried
  first: vectors write `<…>`, chemistry a species, and a quantity of one.
  What follows a unit as part of it is a lexer rule a module declares
  (`ModuleGrammar.unitRules`: `2.0 mol {EDTA}` reads as one quantity). The
  text-rewriting hooks are gone (`expandSyntax`, `readAfterUnit`,
  `rewriteExpression`), with the text rewriters behind them. Checked by
  running the old and new side by side over every test and edge case: they
  agreed everywhere but one, a label in quotes, `"2 kg"`, which the old
  wrongly rewrote. The sample sheet works out in the same time.
  Left in text (for 5c): a species' name, `{dietzeite}`, read as its formula
  before the line is read (it's the sheet's, so it can't be the lexer's);
  collecting a line's numbers as typed for the working (`NUMBER_LITERAL`);
  `(2.0 pm 0.1) kg` (which now copies the unit as the lexer reads it); and
  the Calculator's own line patterns (assignments, unpacking, functions).
  Progress (5c, first part): a line's numbers as typed come from its number
  tokens (`typedNumbers`, writer.ts), not a search of its text, which also
  picked up digits in units (`m/s^2`), formulas (`{Ca^2+}`) and labels, and
  could take `2` as typed `2` where the line says `2.00`.
  Progress (5c, line shapes): what a line assigns to, before its `=`, is a
  node in the tree (`tree/shapes.ts`): `assigned` (a name with its
  settings, `v:3:km/h`), `functionHead` (`f(x, y):3`) or `unpack`
  (`@tuple(r:3, theta)`). The engine reads a line's shape from the same
  function on its text (`lineShape`), so the reader and the Calculator
  didn't need to change how lines are passed. The Calculator, a function's
  body lines, `@constants`, the solve module's systems, the editor's symbols
  and go-to-definition, and the editor's colouring of a one-line function's
  name read it, in place of ten patterns (`ASSIGNMENT`, `FUNCTION_HEAD`,
  `UNPACK`, `DECLARED`, …, now gone). Checked side by side with the old
  patterns over every test and edge case: they differed only on malformed
  lines (`x::: = 3`, `x:"open = 3`), which the shape now leaves alone as the
  patterns did. Expressions read are kept by their text (the lexer's cache),
  so reading a line more than once costs nothing more.
  Left: `if` / `else` / `return` lines in a function's body, and `def` lines,
  are still read by patterns (and the editor folds branches by indentation);
  intellisense reads half-typed settings by pattern (a line being typed
  has no `=` yet).
  Progress (5c, `def` removed, 2026-11-16): rather than read `def` and its
  branches into the tree, `def` functions were taken out entirely (decided
  with Emily): a function is one line, `f(x) = …`, with `cond ? a : b` (nested
  for more cases) for branches. Gone with it: the `def` line and its body in
  the tree (`defLine`, `functionLine`, `function`, the `functionBody`
  context, bodies that end by indentation or a blank line), its reader and
  block (the function card in the preview and both exports), body
  statements, branches and procedures without a `return` in the engine,
  the `def` / `return` / `if` / `else` keywords and their patterns, and the
  editor's folding and indenting of bodies and branches. The examples (the
  sample sheet, the reference, the AI prompt) write their functions on one
  line. What's lost: a function's named steps shown in its working, settings
  on a value inside it, and procedures without a value. The only body whose
  extent comes from indentation now is imported data's rows.

- [x] **Syntax tidy** (2026-11-16): `syntax.ts` and `document.ts` are grouped by
  mechanism (patterns, words, helpers) rather than by concept, and several
  kinds of text are read again by regex wherever they're used. Steps, each
  checked in:
  1. [x] Dead exports out of `syntax.ts` (`LEADING_NAME`, `UNPACK_SO_FAR`,
  `CONSTANT_TOKEN`, `NAMESPACE_CALL_TOKEN`, the `Namespace` type); ones
  used only inside it no longer exported (`SETTING`, `opening`, `NOTATION`).
  2. [x] A pattern builder (named groups) and a word-list helper; `syntax.ts`
  split into `syntax/` by concept, `@layout` as one `LayoutSyntax` class;
  `document.ts` down to evaluation (block queries by the block types,
  columns in `constructs/layout.ts`, editor services in `sheetIndex.ts`).
  Syntax half done: `syntax/patterns.ts` (`src`, `named`, `optional`,
  `oneOf`, `regex`; `words()` with `.words`, `.has`, `.alternation`, which
  can't clash with a word as `.list` would have with `LAYOUT_STYLE.list`),
  and lexical, greek, settings, text, blocks, constants, commands
  (`splitNote` moved here), layout (`LAYOUT_SYNTAX.read/openerOf/name/ token`). `syntax.ts` re-exports them all. Every pattern's groups are
  named and read as `.groups`; the plural lists (`DISPLAY_MODES`,
  `NOTATIONS`, …) are each list's `.words`. `reading/lineSyntax.ts` keeps
  only the constant declaration and the imported-data cache.
  Resolved, `document.ts` half: it's now only the evaluation entry
  points. `isOmitted` and `listItems` are in `blocks.ts`, by the block
  types; `splitInlineMath` in `syntax/text.ts`; `titleSegments` in
  `textSegments.ts` (not syntax/, since it asks the engine's modules how
  to draw a subscript); the column grid in `constructs/columns.ts`
  (shared by the app and both exports); symbols, definitions,
  diagnostics and line numbering in `sheetIndex.ts`. The two kits
  (`latexKit.ts`, `docxKit.ts`) no longer import the sheet reader.
  3. [x] The tree tokenizes once what's now re-read: #commands and notes
  (`tree/lines.ts` and `splitNote`), block openers (`tree/core.ts`,
  `reading/lineSyntax.ts`, the editor), text markup (`$…$`, `{formula}`,
  subscripts: `document.ts`, `engine/core/text.ts`, the editor,
  `sheetReader.withValues`), imported rows (the editor, `csv.ts`), and
  `@constant` references and dot access in expressions (`calculator.ts`,
  `names.ts`).
  - [x] #commands and notes: one reader, `readNoted` (syntax/commands.ts),
  finds the commands and note in one pass and says where each piece
  is. The tree's tokens are its pieces; the tree keeps what it read
  with the line's node (`notedOf`), and the reader's `Line.parts`,
  constants' entries and species' entries take it from there rather
  than splitting the line again. `splitNote` is readNoted without the
  pieces, for text that isn't a whole line (a heading's title, the
  declarations pre-pass). One change: a command after the note's `#`
  (`# the force #sym`) was always applied, but its token was part of
  the note; it's a command token now, and the editor colours it as one.
  - [x] Block openers: the tree reads an opener (`CONTENT.opener`: `Title {`,
  `@layout…`, `@constants {`, `@chem.species {`, a section's `# Title {`)
  into its `@` name, title and `{` (new token kinds `blockName`, `title`,
  `blockOpen`; `syntax/blocks.ts` BLOCK_NAME), and `@latex {`
  (`CONTENT.rawOpener`) into its name, `{` and LaTeX. The editor
  colours them from those tokens: its own patterns for them
  (`LAYOUT_SYNTAX.token`, `CONSTANTS_TOKEN`, `LATEX_TOKEN`,
  `SPECIES_TOKEN`, the title and brace regexes) are gone, and a
  one-line `@latex { … }` now shows its `{` as a brace. The published
  schema has the three new token kinds. (What an opener *means* is
  still read from its text, by `LAYOUT_SYNTAX.read` and the like, in
  the grammar and its reader: not cached, as the reader changes what it
  returns, the column breaks.)
  - [x] Text markup: the tree reads text (prose, a paragraph after its
  new `marker` token `>`, headings) into plain text, inline maths (new
  token `maths`), values (as before), and modules' markup through
  `ModuleGrammar.textRules` (lines.ts `declareTextRules`; listed by
  `introspect`): chemistry's formulas, `{Na^+}`, are `CHEM_TOKEN.formula`
  tokens. The editor colours prose, and a reaction's line, from the
  tokens; its own patterns (`proseToken`, `FORMULA_TOKEN`, `PROSE_RUN`)
  are gone, and `x_{max}` in prose is no longer coloured as a formula.
  One definition each: inline maths is `INLINE_MATHS` (with something
  in it: `$$` is text, as the outputs already drew it), used by the
  tree, `splitInlineMath`, `outsideMaths` (moved to syntax/text.ts) and
  the engine's display names; a formula in text is chemistry's
  `FORMULA_IN_TEXT` (moved to its syntax.ts), used by its text rule and
  `withFormulas`. Left as it is: the reader's `withValues` fills values
  into text by `VALUE_IN_TEXT` (the same definition the tree's value
  nodes are read by), since block titles, which aren't read into
  tokens yet, go through it too, and paragraphs of prose are several
  lines joined.
  - [x] Imported rows: kept as one `rows` token in the tree, as they were
  (thousands of values as tokens of their own would bloat the tree and
  every edit's read), but read for the editor's colours by csv.ts, the
  one reader of a row: `rowPieces` says where each value, header name
  and unit is, split at the row's separator as `parseCsv` splits it,
  with the same header pattern (now with named groups). The editor's
  own word and number patterns for rows are gone; a header's units are
  coloured as units.
  - [x] `@constant` references and dot access: read from the line's
  tokens, as the lexer reads them. The lexer reads mathjs's `.` as the
  delimiter it is (it was `unknown`); `expandDots` moved to
  `engine/core/memberAccess.ts` and joins `name.member` tokens
  (`DOT_ACCESS` gone); `expandConstants` takes each built-in token
  that isn't a call's (`CONSTANT_WRITTEN` reads its name and precision;
  `CONSTANT_REF` gone). Checked side by side with the regex versions
  over the whole suite before switching: 97 lines with members and
  105 with constants, no difference.
  Then: a codebase-wide audit of which patterns are working, toward one
  harmonious structure.
  Resolved (2026-11-22, the to-dos' sweep): every step is done (ticked
  above); the audit it ends with became **One harmonious structure**.

- [x] **One harmonious structure** (completed steps 1–4, 5 editor suggestions,
  and plugins C1–C2; remaining sub-items tracked in `TODO.md`):
  1. [x] Folders: `src/lib/` by purpose: `sheet/` (blocks, document,
  sheetIndex, values, names), `output/` (latex, docx, their kits, omml,
  katex, plot, plotImage, textSegments, alignment, `constructs/`),
  `content/` (library, reference, sample, aiPrompt), `data/` (csv,
  files, storage), `maths/` (sigfigs, solve, brackets, mathjsNames),
  beside `syntax/`, `tree/`, `reading/`, `engine/`. Tests moved with
  their subjects; the cross-cutting ones (golden, engine, robustness, …)
  stay at the top. Imports rewritten by path, so nothing else changed.
  2. [x] Module extension points (block kinds with construct and view,
  editor token styles, vocabulary, symbols, LaTeX packages), so
  chemistry, series and vectors stop leaking; the boundary test over
  all of src/. `plotSettings.ts`, `tableSettings.ts` into the series module.
  - [x] Block kinds: rather than a way for a module to add a kind, the
  two kinds that were alike became one. `@constants { }` and
  chemistry's `@chem.species { }` were both a card of equations under a
  title, with a construct and a view each, nearly line for line the
  same; they're one core kind now, `card` (`CardBlock`: a title, entries
  of source and LaTeX, `single` for one on its own line, and `defines`,
  the names its entries make usable anywhere, which the editor's
  symbols read). One `CardConstruct`, one `CardView`. Chemistry's reader
  makes its cards (title, each entry's LaTeX, the species' names);
  core has no species block, construct or view any more, and
  `sheetIndex.ts` no longer needs chemistry to list symbols. Seen
  differently: an entry that can't be read shows what was written (as
  a constant's does), not `\mathrm{…} =` with nothing after it.
  - [x] The rest of the leaks, each through a hook rather than an import:
  the LaTeX packages a module's notation needs (`EngineModule.latexPreamble`:
  chemistry's mhchem); a line form whose name is a namespace says so
  (`LineForm.assignsNamespace`: plot, select, reaction, substance), so
  `sheetIndex.ts` needs no series patterns; what a module's token
  kinds are (`ModuleGrammar.tokenRoles`, the registry's `TOKEN_ROLE`:
  formula, text), which the editor colours by, and a line's body can be
  a token of a module's kind (`LineSyntax.bodyToken`: a reaction's is a
  formula), so `language.ts` imports no module; a module's `lineSettings`
  carry what each does, which the editor's suggestions list; names
  written in braces are a core kind, `braced`, whose hover and
  suggestion text the module that defines them gives
  (`DefinedName.about`, `detail`), so the editor has no species in it.
  `plotSettings.ts` and `tableSettings.ts` moved into the series module,
  which has a public face (`modules/series/index.ts`) for the ⚙ menus
  and the plot drawing. The boundary test now covers the whole app:
  outside the engine, only `engine/index.ts` and a module's `index.ts`
  may be imported (one exception, documented: the tree's lexer reads
  mathjs's units from `core/literals.ts`).
  3. [x] One view per block kind, in `components/blocks/`, beside the constructs.
  Resolved: `PreviewPane.tsx` (440 lines) is now just the Output pane
  (90). The views are in `components/blocks/`, file for file as the
  constructs are in `lib/output/constructs/`: `lines.tsx` (heading,
  text, LaTeX, gap, calculation), `blocks.tsx` (card, import, `{ }`
  block), `layout.tsx`, and `index.tsx` with `BLOCK_VIEWS` and
  `RenderedBlock`; `shared.tsx` has what they draw with (`Tex`,
  `Title`, messages), and `context.ts` what the pane gives them (the
  line link, line numbers, removing an import), kept apart so editing
  a view reloads in place. `hasError` moved to `blocks.ts`, by the block
  types; `ImportSummary` folded into `ImportView`.
  Plugins (2026-11-17, Emily): someone running MathScribe locally should be
  able to write a module of their own; adding one is extending a class and
  registering it, nothing else edited. CLAUDE.md states it as the way to
  work. Decided: (1a) a module is a folder in `src/modules/`, found and
  installed; (2a) one class to extend, with app-level parts (views, editor
  features) declared through its hooks too.
  - [x] C1, modules as folders: chemistry, series, solve and vectors moved
  from `src/lib/engine/modules/` to `src/modules/`, each with an `index.ts`
  exporting its class as its default; `src/modules/index.ts` finds every
  folder there (`import.meta.glob`) and installs it, with a list to leave
  one out; `sheetModules()` makes them. A module imports MathScribe only
  through the module API, `src/lib/plugin.ts` (what modules used, gathered
  and documented), its own folder, and a required module's `public.ts`
  (series' face renamed from `index.ts` to `public.ts`, since `index.ts` is
  now a module's entry). The boundary test was rewritten from src/: the
  core needs no module (now counting only imports that load a file,
  which caught `results.ts` loading the plot code by `import { type … }`);
  a module imports only the module API, its folder and what it requires;
  the rest of the app uses the engine's entry and modules' `public.ts`.
  `src/lib/plugin.test.ts` is a module written only against the API
  (`@g_mars`, a setting), installed beside the others. The published
  schema lists the modules' kinds in folder order now.
  - [x] C2, a module's own block kinds (construct and view), and editor
  features (suggestions, hovers, a menu: series' ⚙ menu moves into it).
  Resolved: a core block kind, `custom` (`CustomBlock`: a `type`, the
  module's `data`, and what any block has: note, error, hidden, the
  names it defines), which a module's readers make; the module gives
  each type's construct and view (`EngineModule.blockKinds`), and the
  core's `CustomConstruct` and `CustomView` hand the block to them. A
  module adds to the editor with `EngineModule.editorExtensions`
  (CodeMirror extensions): series' ⚙ menu moved into the series module
  (`modules/series/tableMenu.ts`) and is added that way. The module API
  gives what writing them takes: `Construct`, `latexKit`, `docxKit`,
  `Tex`, `Title`, `BlockMessages`, `useLineLink`, `Extension`.
  Registering changed too: the engine's entry no longer loads the
  modules (a module loads the module API, which reaches the engine's
  entry, so the entry loading every module back made a circle that
  broke loading); `src/modules/index.ts` registers them
  (`registerModules`), and `main.tsx` and the tests' setup
  (`src/test/setup.ts`) load it first. A sheet can be read with given
  modules (`evaluateSheet(source, options, modules)`), which
  `plugin.test.ts` uses to read, export and draw a block of its own
  module's kind (`@mars.orbit Phobos`). Suggestions and hovers for a
  module's own syntax are still the editor's: what a module needs there
  is a hook to add when one does (braced names already come from the
  module, `DefinedName.about`/`detail`).
  Found on the way: `App.css` and `TODO.md` had been round-tripped
  through PowerShell's `Get-Content`/`Set-Content`, which read UTF-8 as
  ANSI and turned `…`, `•`, `→`, `⚙`, `×` into `â€¦`-style mojibake
  (the file name's `•` in the top bar showed it); repaired.
  4. [x] The Calculator's concerns into collaborators, and a line read as a
  pipeline of token stages (modules add stages); EngineModule's hooks
  grouped into interfaces a module opts into.
  - [x] A, the line pipeline: a line goes through stages in order
  (`LINE_STAGE`: raw, names, members, shape, settings, expand,
  expression, check, work), each a list of steps (`LineStep`): the
  core's first (`CoreStep`s, which were `evaluateLine`'s one long body:
  names, shape, settings, expand, check, work), then the modules', in
  the order given; the first step to give a result ends the line. A
  `LineForm` is a step that works a whole line out (`run` offers it
  the line); a module adds other steps with `lineSteps`. The pipeline
  is made per Calculator from its own modules (not page-wide: see
  Packaging). What the core's steps read of a line passes between them
  on the line (`CoreLine`: its shape, settings, display name, percent,
  numbers as typed). Each step reads the line's tokens when it needs
  them (the lexer caches them), rather than the line carrying them:
  the steps that write a line out still write text, as before.
  `plugin.test.ts` adds a step (`sol`, a Martian day, written out at
  `expand` from the line's tokens). Moved, not changed: the golden
  tests and all others pass as they were.
  - [x] B, the Calculator's concerns into collaborators, each a class with
  the narrow interface it needs of the Calculator (its `…Host`):
  - [x] `SheetConstants` (`sheetConstants.ts`): the sheet's own
  constants, the precision and unit it gives any, and writing `@name`s
  out (`expand`, which `ModuleHost.expandConstants` is now).
  - [x] `DisplayNames` (`displayNames.ts`): a display name as LaTeX,
  with values in it, and display-name templates.
  - [x] `SigFigs` (`sigFigs.ts`): a result's sig figs from the numbers
  as typed, the variables and the functions it uses, and the whole
  numbers whose trailing zeros won't count; `lost` is what
  `precisionLost` was. What it needs of the Calculator (a part's
  value, a variable's and a function's sig figs, a module's exact
  counts) is its host, so it holds no state of the line's.
  - [x] `Propagation` (`propagation.ts`, beside the syntax in
  `uncertainty.ts`): combining contributions in quadrature,
  propagating them through an expression, `delta F` as a hidden
  variable, `pm` as LaTeX, and `delta F`'s working.
  - [x] Series aggregates, functions: these are woven through
  `evaluateParsed` more deeply (aggregates keep sources, functions
  trace their working), so each needs its share of the line's state
  first.
  Resolved: `SeriesAggregates` (`aggregates.ts`): a series' members
  and rows, the aggregates a line names, defined from them with
  their sig figs and uncertainty (it keeps each mean's uncertainty
  source), and their working. `SheetFunctions` (`sheetFunctions.ts`):
  defining the sheet's functions, what's kept about each (in place of
  the Calculator's `userFunctions`), and the calls to them in an
  expression. A call's working (`traceCall`) stays in the Calculator:
  it runs the line evaluator again inside the function's scope, with
  the line's state (scope, parameter aliases, #multiline, depth), so
  it's the evaluator's own, not a collaborator's. Moved, not changed:
  all tests pass as they were. The Calculator is down from 1891
  lines to about 1480.
  - [x] C (formerly D), EngineModule's hooks grouped, so a module's author finds
  what to override by what it's for.
  Resolved: the hooks are in documented sections, in two kinds, as
  the class's own comment says: shared (called on one module of each
  class: what it adds when installed; the sheet's language; units;
  how its notation is written; blocks and the editor) and per sheet
  (called on the sheet's own module, which keeps its state: a line's
  pipeline; values; tuples). `settingProblem` moved to the shared
  ones, where it's called. Grouped as sections of the one class
  rather than separate interfaces a module implements: a module
  still only extends `EngineModule` and overrides what it needs, as
  CLAUDE.md has it, and every hook keeps its no-op default. Moved,
  not changed: all tests pass as they were.
  (Pulled in on the way, 2026-11-17: `@series(…)` and the fit that
  counts x uncertainties, from Emily's other machine; written as a
  series line form through the module API, as the approach has it, so
  nothing needed adapting. All tests passed as pulled.)
  5. [x] The editor's suggestions from the tokens of the half-typed line.
  Resolved: `src/editor/typing.ts` reads what's being typed (a command,
  a note, an `@` name, a setting, a unit, a namespace's member, a name:
  `TYPING`) from the tokens of the line so far, read in its place
  (`readAs`), or of the value being typed in text (`{{c_`), by a list of
  readers asked in turn; `complete` switches on its kind, in place of
  the patterns it had (`BUILTIN_SO_FAR`, `SETTING_ON_NAME`/`UNPACKED`/
  `RESULT`, `UNIT_SO_FAR`, `AFTER_TO`, `MEMBER_SO_FAR`, `WORD`). Run side
  by side with the patterns at every point of every line of the sample,
  the reference and the library (6900 points) before switching: they
  agreed but for two kinds, both fixes kept on purpose (and tested):
  in a compound unit (`9.81 m/s`, `mol/L`) units are offered, not
  names; and after a name ending in a digit (`T_1 k`, `m/s^2 K`) names
  are offered, not units (the pattern took any digit for a number).
  Checked in the app too: each kind's list as typed.

- [x] **MathScribe as a language** (step 1: Statements in the tree):
  1. [x] **Statements in the tree:** each thing a sheet says, as one line,
  over however many it's written, read once and kept with its node.
  (Each line keeps its own tokens, which the editor reads a line at a
  time: `lexTail` stays, its cost negligible at a call's sizes.)
  **Progress (2026-11-20), step 1a:** `Statement` (tree/statements.ts):
  its kind, lines, every token with its place (line, offset), its text
  as one line, its notes and commands as one line's; `statementOf(node)`,
  kept in a WeakMap. The sheet reader takes a line from its statement
  (its own joining, trailing commas and note merging gone). Checked side
  by side with the reader's old joining over every sample, Reference and
  Library sheet and 5,000 random texts: the same. Next, 1b: the
  formatter and the ⚙ (series' tableMenu) lay out tokens from it, not
  each their own.
  **Resolved (2026-11-20), step 1b:** the formatter takes a continued
  line's tokens from its statement (`statementOfLines`, for lines read
  one at a time), and the ⚙ finds tables and plots in the sheet's
  statements (`sheetStatements`, in the module API: each statement with
  where its lines start). Checked side by side over every sheet and
  3,000 random texts: the formatter's changes the same; the ⚙ the same
  but in 10 texts, where the old found a `@table(` closed by a `)` in a
  later statement, which it no longer does (a test says so).

- [x] **One source for the language** (Steps 1a, 1b, 2, 3 Parts 1–4, Step 4
  `docs/REFERENCE.md`, Step 5 Batches 1–6):
  - [x] **Step 1a: settings, declared.** Plot and table settings, each declared
  once, read, written back and listed in their error from the declarations.
  Resolved (2026-11-21): `src/lib/language/settings.ts`, in the module API:
  a kind of setting is a class extending `Setting` (switch, flag, choice,
  name, rows, title), with its examples and, for a choice, what each value
  means; a call's settings are a `SettingsSpec` (`TABLE_SETTINGS`,
  `PLOT_SETTINGS`), and a module adds kinds of its own (a plot's axes, its
  colours). Checked side by side with the hand-written parsers over the
  whole suite and 40,000 random settings texts: read and written back
  alike in every one, the same ones refused; then the hand-written ones
  were taken out. Only the error's wording changed: it now lists every
  setting by its example. A test checks each declared example is a
  setting, written back as itself.
  (The framework is the module API's first export: a module's settings are
  declared as it loads, which the outputs reach through its public face, so
  it must be loaded before them.)
  - [x] **Step 1b: the ⚙ menus from the declarations.** Each kind of setting
  gives its own control (a checkbox, a choice, number boxes) in terms of a
  small interface the menu provides, and its help from its summary; the
  panels become a loop over the declarations.
  Resolved (2026-11-21): a setting's declaration says what it's called in
  the menu, what it does and any help under it (`SettingAbout`), and each
  choice's values their names there; each kind of setting gives its control
  (`rows`, in terms of `SettingsPanel`: a row, a checkbox, a choice, number
  and text boxes, help), and `SettingsSpec.controls` makes a call's panel
  from them, in the order declared. The ⚙ menu (tableMenu.ts) provides the
  DOM panel and nothing else of its own: its hand-made panels, names and
  colour box are gone. The panels are as before but for their order, which
  is now the settings' (a table's *Show uncertainty* before *Show every
  row*; a plot's *Show fit equation* after *Show uncertainty*), and a row
  label box's placeholder (`e.g. salts`). A test drives a declared call's
  controls through a panel of text.
  **Then (2026-11-21), asked for by Emily:** the help under a control made
  the panel busy; it's now each row's tooltip (its help, else its summary),
  so every row has one and the panel is just its controls.
  - [x] **Step 2: the reference and the AI primer, generated** for settings,
  beside the hand-written ones, then replacing them.
  Resolved (2026-11-21): a call's settings are described from their
  declarations (`SettingsSpec.describe`), each module giving its calls'
  (`EngineModule.settingsDescriptions`, collected by
  `moduleSettingsDescriptions`), and written out in
  lib/language/reference.ts: in Markdown for the AI primer (a section for
  each call: how settings are written in it, then each setting's examples,
  what it does and its values), and in the Reference tab, a Settings
  section with a table for each call. There were no hand-written lists of
  settings in either to replace (the primer had none; the Reference's plot
  example named "rows, style, fit, axes and title", out of date since the
  legend, and now points to the section). Tests: the primer lists every
  declared setting's examples, and the Markdown is as expected.
  - [x] **Step 3: the rest of the language, in one tree**, area by area:
  commands, calculations, uncertainty, series, chemistry, layout. Agreed
  with Emily (2026-11-21): the references, tooltips and AI primer all from
  one tree, which the tests walk, so an example that's no longer valid is
  caught; an entry's rules shown in both the Reference and the primer.
  Resolved (2026-11-21): in four parts, below.
  - [x] **Part 1: the tree, its tests, and the Reference's examples in it.**
  Resolved (2026-11-21): `lib/language/tree.ts`, the tree: topics, each
  a list of entries (what's said, rules, whole-sheet examples); the
  core's topics in `topics.ts`, each module's in its own `language.ts`
  (`EngineModule.languageTopics`, each placed after the core topic it
  follows), put together by `languageTopics()`. The Reference tab shows
  it (an entry's rules as a list under it), and `content/reference.ts` is
  gone, its 72 examples converted into the tree mechanically (the series,
  vectors, chemistry and solving ones into their modules). Every test
  that read them (golden, Word, format, schema, round trip) now walks the
  tree; the golden snapshots are unchanged. `tree.test.ts` checks every
  example has no errors (and no warnings unless it says it warns) and is
  written as the formatter writes it, which found two indented by 2
  spaces, not 4, and one that warns on purpose (`L = 300 m`, now marked).
  - [x] **Part 2: settings as entries**, through their specs.
  Resolved (2026-11-21): `settingsTopic` (lib/language/reference.ts, in
  the module API) makes a call's settings a topic of the tree from their
  declarations: how they're written in the call, then an entry for each
  setting (its syntax, what it does, its values), each with a whole sheet
  using it, which a module gives (the series module's table and plot
  samples: series/language.ts). So the tests run every table and plot
  setting in a real sheet (19 new golden snapshots), and the Reference
  tab's separate Settings section is gone: Table settings and Plot
  settings are topics, after Repeated measurements. An entry can now say
  how it's written (`syntax`), shown before what's said of it. A module's
  topic can follow another module's (the tree checks each follows one
  that's there).
  - [x] **Part 3: the AI primer from the tree**: its rules and snippets become
  entries' rules and examples, the old and new compared before switching.
  Under way (2026-11-21): the primer's rules are now entries' rules in
  the tree (shown in the Reference too, as agreed), and what it described
  that the Reference lacked is now entries of Basics with examples
  (comments, names, the functions of maths, values in text: 4 new golden
  snapshots). `primerFromTree()` (aiPrompt.ts) makes the primer from the
  tree (`primerMarkdown`, lib/language/reference.ts: each topic, each
  entry with its rules and first example, a setting in a line), with the
  constants' names and how a sheet of questions is laid out (the task's,
  so kept in aiPrompt.ts). It's beside the old PRIMER for Emily to compare
  before it replaces it; a test checks it says every topic, entry, rule
  and setting in the tree.
  Resolved (2026-11-21): compared, and switched by Emily: the prompt's
  rules are `primer()`, from the tree; the hand-written PRIMER and its
  SNIPPETS are gone (their examples are the tree's, which tree.test.ts
  runs). So is step 2's path for settings (`EngineModule.settingsDescriptions`,
  `settingsMarkdown`): the primer lists them from the tree, as the
  Reference does.
  - [x] **Part 4: editor hovers and completions from the tree** (`#`
  commands, keywords, settings words), in place of `vocabulary.ts`'s
  copies; and a test that every declared command, setting and `@`
  member has an entry.
  Resolved (2026-11-21): an entry can name the words it brings, its
  `terms` (a display command, a keyword, a setting after a name, one of
  mathjs's functions or constants, a series' name), each with what it
  does; the editor's suggestions and hovers (vocabulary.ts) are the
  tree's terms now, and its hand-written descriptions are gone. The
  Reference shows an entry's terms as a small table under it, and the
  primer lists them. New tests check nothing is left undescribed: every
  display command, keyword, setting word and series name is a term;
  every module's setting after a name, and everything built in under @
  a sheet can type, is written in an example. They found what no example
  showed: @layout.column (now an entry of Layout), the layouts' .sym,
  .full, .sci, .dec and .multiline, chemistry's :formula and :name, and
  @vector (each now in an example: 4 new golden snapshots). The commands
  are suggested in the tree's order now (#sym, #val, … #full), not the
  syntax's.
  - [x] **Step 4: `docs/REFERENCE.md`**, generated, with a test that fails when
  the checked-in file is out of date.
  Resolved (2026-11-21): `referenceMarkdown` (lib/language/reference.ts)
  writes the whole tree as Markdown (a list of topics; each entry's syntax,
  what it does, its terms as a table, its rules, every example; the
  built-in constants), its plain text escaped so `*`, `#`, `$…$` and `<…>`
  show as written; reference.test.ts checks docs/REFERENCE.md is it
  (`toMatchFileSnapshot`: `npm run docs` writes it again, and nothing
  else, unlike `vitest -u`). The README's Syntax section points to it.
  - [x] **Step 5: the README's Syntax section into the tree.** It's \~1,270 lines
  written by hand, with much the tree doesn't say yet (why and how, edge
  cases, more examples). Each fact moved into an entry (its explain, a rule,
  an example), section by section, then the section cut down to a short
  guide that points to docs/REFERENCE.md, so nothing is said in two places.
  - [x] **Batch 1: the overview, and Display commands.** Resolved
  (2026-11-21): the overview's table and notes (`@` is MathScribe's own,
  subscripts in headings, values in text, comments, spacing, = or ≈,
  products, brackets by nesting) and Display commands, moved into the
  tree: new Basics entries for `@`, products and brackets, and a Display
  entry for a variable defined with #sym; the rest as rules of the
  entries they're about. The README's part became a paragraph that
  points to the reference's Basics and Display commands (1,750 → 1,617 lines).
  - [x] **Batch 2: Layout blocks, Functions, Blocks and scope.** Resolved
  (2026-11-21): moved as rules of Layout's, Functions' and Basics' block
  entries (sub-lists, layouts don't scope, a title page's lines, how
  members combine and which wins, columns of blocks and in prose, what
  a call shows, casts' limits, a result's settings, conditions' brace and
  sig figs, scope and shadowing, a title as a heading), with examples of
  a column of blocks and a block titled as a section, and a Functions
  entry for @inv (turning a fraction over). The README's three sections
  are gone; its guide paragraph points to Functions and Layout (1,617 →
  1,371 lines).
  - [x] **Batches 3 to 6: the rest** (Greek letters, built-in functions,
  vectors, tuples, units; significant figures, uncertainty, constants;
  chemistry, solving; series, tables, plots, selections, imports).
  Resolved (2026-11-21), asked by Emily to do them all at once: each
  section's facts are rules of the entries they're about, with new
  entries where the tree had none: display names and calls over several
  lines (Basics), formulas in text and molarity (Chemistry), each with an
  example (4 new golden snapshots). What's about the editor rather than
  what's written (an import's rows, folded, moved and removed with it)
  went to the README's The editor. The README's Syntax section is now a
  paragraph and a list of the reference's topics (1,371 → 517 lines), so
  nothing is said in two places.

## Working on MathScribe

- [x] **Use fewer tokens while developing MathScribe** (2026-11-22, Emily).
  An AI working on MathScribe reads TODO.md (about 2,000 lines and 140 KB,
  118 of its 187 items done), CLAUDE.md and the files it works on, and
  the same instructions are given again in conversation. Look at what
  would cut that down without losing the paper trail. Possibly:
  - moving done to-dos, with their Resolved notes, to a CHANGELOG.md (or
    an archive like it), so TODO.md holds only what's open;
  - writing the directives Emily keeps repeating into CLAUDE.md, so they
    don't need saying each time (for example: the visual check after an
    export change, editing with the editor tools, touching changed files,
    committing only when asked);
  - keeping CLAUDE.md short, pointing to where things are rather than
    restating them.
  Resolved (2026-11-23): done to-dos, with their Resolved notes, moved to
  this file, so TODO.md holds only what's open (146 KB to about 23 KB);
  CLAUDE.md made short (about a third of the length), pointing to where
  things are, with the directives Emily kept repeating in it (the visual
  check, editing with the editor tools, touching changed files, committing
  only when asked, running targeted tests while iterating). Drafted as
  PROPOSED-*.md, checked against the files they replaced (every done item's
  text moved whole; rules, decisions and a known limit the draft had
  dropped put back) before switching.
- [x] **Triage the to-dos: high, medium and low priority** (2026-11-22, Emily).
  Give each open to-do a priority (high, medium or low) in a form that's
  quick to see and to search, so the next thing to work on is clear.
  The groups are only roughly in priority order now. Decide the form (a
  tag on each item, or a sub-list in each group) along with the item above,
  since both change how TODO.md is laid out.
  Resolved (2026-11-23): each open to-do has a tag, `[high]`, `[medium]`
  or `[low]`, after its box, quick to see and to search for. The tags were
  drafted with the PROPOSED-*.md files, for Emily to review.

## Done (earlier items)

- [x] **A line that read back with text repeated** (2026-11-17, found by the
  tree's round-trip test over the repository): `h({)}` came back as
  `h({)})}`. Inside a call's brackets, chemistry's `{species}` rule read up to
  its closing brace, past the call's `)`, and the rest of the line then read
  the `)}` again. Resolved: the lexer takes a rule's reading only if it stays
  within the span it was given (`withinSpan`, lexer.ts), the unit rules' too;
  otherwise the next rule is tried. No sheet's output changed.

- [x] **`@layout.column(n)`** (2026-11-16): lines side by side in columns. As
  asked: n columns, a blank line starting the next. Then, since the breaks
  already say how many there are, `n` became optional; and each block inside
  is a column of its own, so spacing inside it doesn't matter. Settled: `n` is
  how many a row has (2–4, rounded into that with a warning), wrapping to
  further rows; unsaid, a row has as many as there are, up to 4. With no
  breaks the lines are shared out evenly (2 columns unless `n` says). A
  layout applies within each column (`.column(3).numbered`, the count
  carrying on); in prose two blank lines start a column. Exports: LaTeX
  minipages (not `multicol`, which flows text rather than keeping the
  columns as written), with equations fitted to the column's share of the
  line; Word, a borderless table. The app's long equations in a narrow
  column scroll, as they do anywhere (the app doesn't wrap them yet: see the
  wide-equations item).

- [x] **Headings set apart in the Rendered tab** (2026-11-16): a section or
  subsection heading is a band like a block's header (shaded, the accent
  bar at its left), a subsection's lighter. Only in the app: the exports
  set headings as LaTeX does.

- [x] **Line notes set apart** (2026-11-16): a line's `# note` is a comment on it,
  so it's small and italic in every output: grey italic at 12.5 px in the
  app, `\small\itshape` in its LaTeX `\tag*`, and a point smaller (and grey
  italic) in Word. A block's note, in its title line, stays upright.
  Later the same day: a note (and a `>` text line) shows a name's subscript as a title does
  (`v_f` → v with f below; `$…$` is maths), and @solve's "solving for"
  names the unknown as it's drawn. In LaTeX, a note too wide to sit beside
  its line goes just under it, with room after, so it doesn't look like the
  next line's (`\msnoted`, measured like `\msfit`). And a word-like name in
  a product is set apart with a dot: mass · speed², Fn · m (½ mass after a
  number).

- [x] **`@inv(x)`** (2026-11-16, from the `@format` discussion): 1/x, written as
  the fraction turned over, `@inv(m / V)` as V/m, and a value whose unit is a
  fraction turned over whole, a molar mass as 1 mol H₂O / 18.015 g H₂O (a
  conversion factor flipped, as in factor-label working); anything else as
  1/x. A hidden mathjs function, so units, species, sig figs and uncertainty
  are a division's; zero and a tuple are explained.

- [x] **The `@` namespace**: `@layout` blocks (`@layout.text Title { … }`, and
  `list`, `numbered`, `center`, `titlepage`, and display settings such as `.hidden` and `.val.multiline` that combine); `@chem.mm.Na` molar masses,
  `@chem.mm({formula})` with the sum as working, `@chem.total(…)` to add
  amounts of different species, and `@latex { … }` for raw LaTeX (over
  several lines too).

- [x] **Display names**: subscripts (`m_ball`, and `m_{H2O}` drawn as chemistry),
  and templates, `massName(x) = "m_{{x}}"` used as `m_w:massName(H2O)`.

- [x] **Systems of equations**: `@tuple(x, y) = @solve(eq, eq)`, solved by substitution
  with the working shown.

- [x] **Conditions**: `condition ? a : b` in a line, and `if` / `else if` / `else`
  in a function's body, with the comparisons shown in the working.
  (2026-11-16: `def` functions, and with them `if` / `else if` / `else`, were
  removed; `cond ? a : b`, nested for more cases, is how a function branches.)

- [x] **Chemistry notation**: formulas in braces (`{Ca^2+}`), reactions, molarity
  (`M`), species as units that cancel in mole ratios, and display names.

- [x] **Values in text** (`{{name}}`) and `//` comments.

- [x] **Create with AI**: a prompt for any AI to write a sheet, and its answer opened.

- [x] **Tables**: `@table(…)`, with computed columns that become series, and settings.

- [x] **Plots**: `@plot(…)`, with error bars, a linear fit (weighted by the error bars
  when there are some), settings, and both exports.

- [x] **Importing from CSV**, with units from the headers and uncertainty columns.

- [x] **Selections and names with a dot**: `@select(…)`, named imports and named plots.

- [x] **Speed on long sheets**: a slow sheet is worked out once typing pauses, and
  the engine keeps each variable as one record, with a series index and
  selections as lookups (a 3800-row import: from \~105 ms to \~34 ms an evaluation).

- [x] **Vectors**: `<…>` notation, unit vectors with `:ijk`, and components as
  variables with `:xyz`.

- [x] **Equation library**: first-year physics and general chemistry, inserted at
  the cursor as one-line functions.

- [x] **Word export**: a `.docx` with editable equations, which also opens in
  Google Docs.

- [x] **Hosting**: published to GitHub Pages on every push.

- [x] **Custom colour theme**: per-category colour pickers in the editor options,
  starting from a preset, with separate light and dark colours.

- [x] **IntelliSense**: suggestions as you type and hover information.

- [x] **Automated tests** (Vitest): unit tests, golden tests of whole sheets,
  editor tests, and a robustness test of malformed input, run on every push
  before the site is published.