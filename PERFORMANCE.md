# Performance

A living document for how MathScribe stays quick as a sheet grows: what's
measured, where the time goes, what's cached, the rules each change works to,
and the steps still open. Managed as `TODO.md` is: each open step is tagged
`[high]`, `[medium]` or `[low]`; a finished one moves to `CHANGELOG.md` (under
"Performance") with its original text, ticked, and a "Resolved:" note of how,
with its timings before and after. The principles and decisions here change
only when we agree they should.

## Goal

Working with a sheet stays quick, however long it gets: typing never waits for
the sheet, and what's shown catches up within a moment of a pause.

- **An edit costs what it changes.** Typing near the end of a long sheet works
  out only what's below the edit; a change to one value works out only the
  lines that use it.
- **Typing never freezes.** Whatever a sheet costs, the editor answers each
  key at once.
- **The first load matters less** (decided 2026-12-13): a sheet can take a
  moment to open, as long as working with it after that is quick.

Today a sheet is worked out whole on the main thread, after every edit. One
that took under 25 ms last time is worked out on every key; a slower one waits
for a 150 ms pause in typing (`EVALUATION`, `src/config.ts`), then freezes the
editor while it's worked out.

## Measuring

The benchmark is `npm run perf` (`performance/bench.check.ts`, which says how
to use it): every sheet in `performance/` worked out as the app works it out,
timed cold (every cache empty), warm (the same text again) and after an edit
near the top, the middle and the end (a line put there, its value changed each
run, as typing would), with its problems counted and its whole output (LaTeX,
Word, each line's result) kept and fingerprinted. A run is saved by name
(`PERF_SAVE`) in `performance/out/` (not checked in) and compared with another
(`PERF_COMPARE`, by default `baseline`): each time as a change, and each
output as the same or changed. `PERF_PROFILE=1` adds a CPU profile of each.

**The history.** Each finished step's times are kept in a MathScribe sheet,
`performance/history/progress.txt`, which plots them: each sheet's time,
worked out again and after typing near its end, at each step, against the 25 ms
the app works a sheet out on every key below; all ten together; and each sheet
now against the first step. `PERF_RECORD=<step>` with a run keeps its times
as that step's row (`PERF_FROM=<saved run>` records one saved before, without
timing again); `VISUAL_SHEET=performance/history/progress.txt npm run visual`
draws it. A step's row is recorded when it's done, as the last thing before
its commit.

The sheets, each stressing something different:

| Sheet | What it is | Warm | Edit (top / middle / end) |
|---|---|---|---|
| `alum` | a long chemistry lab report: 11 reactions, 8 substances | 368 | 354 / 345 / 349 |
| `functions` | the sheet's own functions, block functions, `@solve`, vectors, scopes | 83 | 79 / 80 / 77 |
| `series` | series of 240, 180 and 60 rows: statistics, slices, conditions, fits, tables, plots | 2611 | 2625 / 2724 / 2615 |
| `pendulum` | a physics lab report (a copy of `visual/`'s) | 76 | 74 / 72 / 71 |
| `problems` | 150 plain calculations with units and conversions | 47 | 44 / 44 / 47 |
| `prose` | a report that's mostly writing, with a few calculations | 16 | 16 / 16 / 16 |
| `showcase` | every kind of block (a copy of `visual/`'s) | 138 | 139 / 134 / 134 |
| `stoichiometry` | reactions with amounts set, excesses and yields | 542 | 538 / 531 / 537 |
| `titration` | a chemistry lab report with long series (a copy of `visual/`'s) | 454 | 420 / 409 / 431 |
| `uncertainty` | measured values worked through long chains, with their working | 122 | 123 / 117 / 115 |

(ms, the median of 5 runs, 2026-12-13, after `TOKENS.md` step 8: the
`baseline`. Runs on the same machine differ by about ±5%, and by more for the
first sheet; a profile adds ≈ 15%.)

Every sheet but `prose` is over 25 ms, so each freezes the editor once
typing pauses, and an edit costs as much as the whole sheet wherever it is. The
browser's side (React rendering the Rendered tab, KaTeX) isn't in these
numbers: KaTeX for every equation of the alum sheet was ≈ 28 ms when timed
alone.

The copies of `visual/`'s sheets are kept as they were, so a change to the
visual check doesn't move the benchmark. The sheets here have no errors (the
benchmark counts them, and checks an edit adds none): a sheet with errors
would time something else.

## Where the time goes

1. **Chemistry works out every member up front** (≈ 84% of the alum sheet).
   A reaction (`reaction.ts` `define`) stores each species' coefficient, then
   works out M, m and four members for each element of each species, each as a
   hidden line through the whole engine (`substance.ts` `definitions`): 50 to
   72 hidden lines and 25 to 40 ms a reaction, ≈ 315 ms for the alum sheet's,
   ≈ 45 ms more for its substances. The sheets use a
   few of them (`r.KAlSO4212H2O / r.Al`, `X.M`). Setting an amount
   (`r.H2.m = 4.0 g`, `amounts.ts`) works every member out again: 23 hidden
   lines each, ≈ 25 ms of showcase's.
2. **Each row of a series worked out as a line of its own** (most of what's
   left of `series`, ≈ 0.94 s for ≈ 900 rows, ≈ 1 ms a row). A rule,
   `lnV = [ln(V / 1 V)]`, is written out for each row and worked out as the
   sheet's lines are: read, built, its sig figs, uncertainty and working. Nothing
   stands out in the profile: it's the whole line's cost, once per row. (A
   series' members were found again for each member looked up, which made a
   long series cost the square of its length: step 2, done.)
3. **A derivative worked out again for each `delta X =`** (≈ 40% of
   `uncertainty`). The working of an uncertainty by partial derivatives
   (`propagation.ts`) asks the library for each derivative, which simplifies
   it as it goes (`simplify`, ≈ 50 ms a run there), the same formula giving the
   same derivative every run.
4. **Spread throughout:** mathjs reading unit text as it works (`Unit.parse`,
   `_bestPrefix`, ≈ 15% of the alum sheet); hidden lines written as text and
   read again.
5. **Drawing.** Each `Tex` keeps its own KaTeX (`src/components/blocks/shared.tsx`),
   so blocks that move (a line added above) are typeset again. Not yet
   measured in the browser.

## What's cached today

Reading is cached throughout, by text or by node, so an edit reads again only
the lines it changed. Nothing worked out is kept from one run to the next.

- **Kept between runs, by text** (each up to 20,000): a line read into the tree
  (`src/lib/tree/lines.ts`, by its context, what's carried, its ending and
  text; least recently used out first); an expression's tokens and what's read
  after them (`tree/lexer.ts`); brackets scanned (`syntax/scan.ts`); an
  expression built from tokens, with its units (`engine/core/builder.ts`); an
  expression parsed by the library (`maths/library/mathjs.ts`) (oldest out
  first, for these four).
- **Kept between runs, by object:** what's worked out from a node (a
  statement, a line's shape, split and kept lines, its text: `statements.ts`,
  `shapes.ts`, `lines.ts`, `codec.ts`); an expression compiled (`mathjs.ts`,
  emptied when a function or unit is added: as the engine loads, and the first
  time a sheet names a species); an imported column's values
  (`engine/core/data.ts`); the editor's lines, by document version
  (`editor/sheetLines.ts`, `editor/dataBlocks.ts`).
- **Kept for good:** a unit's parts, by its text (`unitPartsOf`, no limit); each
  species unit, by formula (`chemistry.ts`).
- **Kept for one run:** a sheet function's definitions and its calls' sig
  figs, a typed tuple's sig figs, the sheet index's names (on the Calculator,
  made new each run).
- **In the app:** the sheet worked out again when its source or options change
  (`App.tsx`, `useMemo`); KaTeX by component; a plot by its data.

## Principles

1. **Outputs don't change.** A performance step is behaviour-neutral: the
   golden tests and a whole-output comparison over the sheets above prove it.
2. **Measure first and after.** A step starts from a profile showing the cost
   it removes, and ends with the timings; a cache that doesn't pay for itself
   goes.
3. **What's kept is checked against what's worked out.** A step that reuses
   results comes with a check mode: over the whole suite, everything is also
   worked out fresh and compared with what was reused, field by field. A
   mismatch is a dependency the step missed.
4. **Kept by what it read, not by a key written by hand.** Where a result is
   kept between runs, what it depends on is recorded as it's worked out (the
   names it read, and the records they held), so nothing can be left out of a
   key. Where a key is unavoidable (text, a module's own state), it's declared
   once, beside what it keys.
5. **The core keeps; modules declare.** Caching, snapshots and read tracking
   are the core's, reached by hooks on `EngineModule` and `ModuleHost` with
   no-op defaults; the core never names what a module keeps.
6. **Immutable records.** A variable is one record, replaced whole when it's
   assigned again (`src/lib/sheet/values.ts`), so "the same as last time" is a
   comparison of references. New state is kept the same way.
7. **One rule for a cache's size.** Bounded, least recently used out first,
   its limit named beside it.
8. **General, and ready for what comes next** (2026-12-13). A step fixes the
   kind of cost, not the sheet it was found on: it's made in the core, for a
   kind of thing (a variable, a series, a line, a piece of work), so a feature
   or module added later gets it without asking. What's kept is kept by what
   it depends on, seen through the ways every feature already goes (stored
   through a scope, read through the host), never by knowing which feature
   made it; a module's own state it depends on is declared through a hook with
   a no-op default. Each step says what later work inherits, and what a new
   feature must do (if anything) to keep it.

## Decisions

- **The first load matters less than an edit** (2026-12-13). Steps are judged
  by the time an edit costs, once the caches are warm.
- **Checked on the next run, not pushed** (2026-12-13). Keeping results fresh
  could be done by publishing a change to whatever subscribed to it (pub/sub,
  as GraphQL's subscriptions do). A sheet is worked out top to bottom each run,
  with no long-lived graph to hold subscriptions, and lines come and go and
  move as it's edited; so instead each kept result records what it read, and
  on the next run is reused if every read gives the same record (as a
  spreadsheet's recalculation does, or Salsa in rust-analyzer).
- **Resume after the first change, before reusing single lines** (2026-12-13).
  Nothing a line reads is below it, so a diff of the sheet's lines finds the
  first that changed, and everything above it is as it was. Resuming from a
  snapshot there covers every kind of line, and keeps the uncertainty sources
  above it numbered as they were. Reusing single lines below an edit (by what
  they read) is left until it's needed: sources are numbered in the order
  they're met, so it needs them named in a stable way first.
- **Results kept between runs, before members worked out on first use**
  (2026-12-13). Keeping a reaction's members as they were worked out leaves
  their values the same by construction, and changes nothing about how names
  are listed or looked up; working them out on first use would.

## Open questions

- **Lines that look ahead.** Resuming from a snapshot needs nothing above an
  edit to depend on anything below it. Captions and references are numbered
  after the sheet is worked out; each module is still to be checked.
- **How often to snapshot.** Copying the Calculator's state after every line
  costs time and memory on a long sheet. Every N lines, or only at the line
  being edited (the editor knows where the cursor is), or state that's cheap
  to copy (persistent maps)?
- **The browser's side.** How long React and KaTeX take after an edit, measured
  in the browser (its Performance panel) on the benchmark's sheets.

## Steps

Each step is behaviour-neutral and measured: `npm run perf` before and after
(every output the same, the times compared with the `baseline`), the golden
tests and the whole suite, and we check in between steps.

Steps 1 (one command for the timings: `npm run perf`) and 2 (a series' members
kept) are done: see `CHANGELOG.md`, "Performance".

- [ ] `[high]` **3. Work kept between runs, by what it read.** A core hook on
      `ModuleHost`: a module hands it a piece of work (a reaction's members);
      the first time, the work runs and the hook records what it read (each
      name and the record it held, each setting) and what it stored; on a later
      run, if every read gives the same, what it stored is stored again
      without working it out. A module's own state it reads (chemistry's
      species names) is declared to the hook. Used first for reactions and
      substances, whose work carries no uncertainty. With the check mode
      (principle 3). Expected: the alum sheet ≈ 375 → 60 ms an edit, unless
      the edit is to a reaction (≈ 30 ms more).
- [ ] `[high]` **4. Resume after the first changed line.** The engine keeps
      snapshots of its state (the Calculator's variables, scopes, views, series
      names, sources and settings; each module's own, through a snapshot hook
      with a no-op default) as it works down the sheet; after an edit, the
      lines are compared with the last run's, and work resumes from the
      snapshot above the first that changed, with the results above it kept.
      Answers the open questions on looking ahead and how often to snapshot
      first. Expected: typing near the end of any sheet costs only the lines
      below it.
- [ ] `[medium]` **5. Worked out in a Web Worker.** The engine and its modules
      run in a worker, so typing never waits, however long a sheet takes.
      Results cross to the page as plain data (a variable's LaTeX is worked
      out lazily today, through a getter), and the 25 ms / 150 ms timing
      (`EVALUATION`) is rethought for work that no longer blocks. After steps
      2 to 4, so what's shown still catches up quickly.
- [ ] `[medium]` **6. Setting an amount without working every member out
      again.** `r.X.m = …` (`amounts.ts`) works out every member of every
      species again. Either step 3's hook (its reads include the amount set) or
      members worked out on first use; decided once step 3 is measured.
- [ ] `[medium]` **7. A formula's derivatives kept.** The partial derivatives
      `delta X =` shows, kept by the formula and the name (a parsed formula
      is the same object for the same text: the adapter keeps it), so each is
      worked out once, not every run. Expected: `uncertainty` ≈ 50 ms less.
- [ ] `[low]` **8. Smaller caches, if they measure up.** Units mathjs reads as
      it works (`Unit.parse`, `_bestPrefix`), kept in the adapter; KaTeX kept
      by its LaTeX across components, so blocks that move aren't typeset
      again. Each measured first. The four caches that take their oldest out
      first (lexer, scan, builder, parse) made least recently used, as
      principle 7 says.
- [ ] `[medium]` **10. A series' rule worked out for its rows together.**
      Each row of `[ln(V / 1 V)]` is a whole line now (≈ 1 ms a row): read,
      built, its sig figs, uncertainty and working. Worked out once for every
      row (the expression built once, each row's values put in), with the
      working of the rows that are shown. Measured first: how much of a row's
      millisecond is reading and building, and how much the maths.
- [ ] `[low]` **9. Later, if needed: single lines reused below an edit.** Step
      3's hook for every line, so a change to one value works out only the
      lines that use it. Needs uncertainty sources named in a stable way (by
      the line that makes them), not numbered in order.
