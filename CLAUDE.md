# MathScribe: working in this repository

Pipeline: sheet text → lossless tree (`src/lib/tree/`) → blocks (`src/lib/reading/`) → engine (`src/lib/engine/`) → Rendered tab (`src/components/blocks/`) and LaTeX/Word exports (`src/lib/output/constructs/`). `README.md` (Structure) maps every folder.

## What the work is for

Every change serves these, together with the principles below; when a choice is open, weigh it by them:

- **Ease of use:** the syntax is easy to write and remember, not overly complicated, and familiar from tools users already know; the output is what they expect, and they're free to write and typeset maths as they picture it.
- **Consistency:** one way to write each thing (Conventions), and the same thing behaves the same everywhere.
- **Performance:** a long sheet stays quick; nothing should bog it down.
- **Accuracy:** values are correct, and formatted as a user would expect.
- **Robustness:** a user can express what they need, mathematically or otherwise, with as little friction as writing it by hand.

## Architecture

- **Small generic core; features live in modules.** Never add a feature-specific `if` to the core: add a hook with a no-op default on `EngineModule` (`src/lib/engine/core/module.ts`), documented where it's declared, and override it in the module.
- **Modules (`src/modules/<name>/index.ts`):** subclass `EngineModule` (`parts()`: its kinds of token and node, each with the rules that make it, a kind of line with how it's told, a `BlockKind` for a `CustomBlock`, its `Unit`s, `MathsFunction`s, `LineSetting`s, `Topic`s, `@` `Member`s, and `LineStep`s/`LineForm`s at a `LINE_STAGE`; `ReadsLines`, `latexPreamble`, …) and export it as default. What it shows on the page (its blocks' and figures' views, what it adds to the editor) is a `ModulePage`, its folder's `page.ts`, using `src/lib/pluginPage.ts`: sheets are worked out in a Web Worker (`src/sheetWorker.ts`), which has no page and never loads it. `src/modules/index.ts` finds every folder, and `src/modules/pages.ts` every page (loaded first by `main.tsx` and the tests' setup; the worker loads only the first). Adding one edits nothing else. `src/lib/plugin.test.ts` is an example; `TOKENS.md` ("Declaring a module's parts", step 6) plans the leaks left to close (a gap, not a pattern).
- **Import boundaries** (`src/lib/engine/boundaries.test.ts`):
  - A module imports only `src/lib/plugin.ts` (the module API; for its page, `src/lib/pluginPage.ts`), its own folder, and a required module's `public.ts`. What a module needs that isn't there is added to `plugin.ts`, documented.
  - The app imports only `src/lib/engine/index.ts` and a module's `public.ts`.
  - The core never imports a module, and the worker reaches nothing of the page (a `.tsx`, styles, `components/`, `editor/`). A type-only import is `import type { … }` (`import { type X }` still loads the file).
- **The core asks; modules answer.** The core never names a module's concept in code (its members, hidden names, error messages, blocks): it asks through a hook, and the module answers. Comments may use a module's feature as an example.
- **Kinds of value are core; what's written with them is a module's.** Numbers, quantities, tuples and series (members `t[1]`, statistics `t.avg`) are the core's. A module adds notation and operations: vectors give a tuple a look; series' `[…]`, ranges, conditions, `@table` and `@plot` are the series module's.
- **One maths adapter** (`src/lib/maths/library/`: `index.ts` the interface, `mathjs.ts` the adapter): only the adapter imports `mathjs` (`boundaries.test.ts`). Everything else, modules included, uses the interface (MathScribe's own names: `Expr`, `Value`, `Quantity`; functions, never a library object's methods; `mathsError` kinds, never message text), so a change of maths library touches the adapter alone. A module adds to the library through its `Unit` and `MathsFunction` parts, and `declareUnit` for a unit a sheet makes as it goes (a species).
- **A class per kind, in typed tables:** block `Construct`s and views, `NodeReader`s, `@` `Member`s, `LineForm`s, modules. Lex/text rules and grammar kinds are plain data.
- **Syntax is read once, by the tree:** readers, engine, outputs and editor use its tokens, never their own regexes on the text.

## Conventions

- **No magic strings/numbers:** named constants (`BLOCK_KIND.card`, never `'card'`); word sets with `words({ … })` (`src/lib/syntax/patterns.ts`: `.words`, `.has`, `.alternation`, `WordOf`). Related shapes extend a shared base type.
- **Punctuation and patterns live in `syntax.ts` files:** a language's characters and words are named once, in a file called `syntax.ts` beside the code that uses it (a module's, LaTeX's in `src/lib/latex/syntax.ts`, another format's), or in `src/lib/syntax/` for the sheet's own (a file per concept, its punctuation in `punctuation.ts`), and taken from there. Anywhere else, no quoted punctuation (`'('`, `','`): name it. Syntax files included, patterns are built with the regex builder, never a `/…/` literal or `new RegExp`. `src/lib/literals.test.ts` checks both; its `KNOWN` lists what's left to move, a count per file that only goes down.
- **Patterns:** `src`, `named`, `optional`, `oneOf`, `regex`, with `lit` (text matched as it is: `lit(BLOCK_OPEN)`) and `inClass` (characters for `[…]`) (`src/lib/syntax/patterns.ts`), read by `.groups`.
- **MathScribe's own functions use `@`** (`@tuple`, `@table`, `@solve`, `@chem.substance`); mathjs's stay bare (`sin`, `sqrt`).
- **What a user writes is described once, in the language tree** (`src/lib/language/`: `topics.ts`, a module's `language.ts`, settings declarations), with an example; the Reference tab, AI primer, tooltips and `docs/REFERENCE.md` come from it, and the tests run every example. After changing it, run `npm run docs` (not `vitest -u`).
- **Comments** say what a thing is and why, in plain sentences, as the existing ones do; they point to the language tree (`{@link …}`) rather than restate what a user writes.
- **One way to write each thing:** each meaning has a single canonical spelling (`pm` for an uncertainty, never `±` or `+-`; `±` is only how it's shown). Don't add an alias or a second spelling; when two exist, keep one and drop the other.
- **No backward compatibility, for now:** when the language changes, the old form simply stops being read; no converting old sheets or share links, no reading both forms, no deprecation warnings.
- **Refactors are behaviour-neutral,** one step at a time, checked in with Emily between steps: the golden tests (`src/lib/golden.test.ts`) prove outputs unchanged, and a step swapping one way of reading for another runs both side by side over the whole suite first.
- **Read lean:** Grep, then Read with `offset`/`limit`; never read whole `calculator.ts` (~63 KB), `CHANGELOG.md`, `README.md`, `topics.ts`, `docs/REFERENCE.md` or the golden snapshot (generated: Grep it). Don't re-read a file just edited, and use a subagent only when asked.
- **`TODO.md` holds open to-dos only,** each tagged `[high]`, `[medium]` or `[low]`. A finished one moves to `CHANGELOG.md` with its original text, ticked, and a "Resolved:" note of how. Read only the part of either you need.
- **`TOKENS.md` is the living plan for tokens and the tree:** its principles, decisions and open steps, managed as `TODO.md` is (a finished step moves to `CHANGELOG.md`, under "Tokens and the tree"). New syntax follows its principles.
- **`PERFORMANCE.md` is the living plan for performance:** what's measured, where the time goes, what's cached, its principles, decisions and open steps, managed the same way (a finished step moves to `CHANGELOG.md`, under "Performance", with its timings before and after).
- **Git and edits:** commit and push only when asked; end commit messages with the co-author line. Edit with the editor tools (shell scripts mangle backslashes and backticks); after a batch of edits, touch the changed files so a running dev server reloads them.

## Checking work

- Type check: `npx tsc -p tsconfig.app.json --noEmit` (`tsc -p .` checks nothing).
- Lint: `npx oxlint` (CI runs it; where Windows Application Control blocks its binding, leave it to CI rather than retrying).
- Tests: the affected files while iterating (`npx vitest run <file>`), then the whole suite (`npx vitest run`), from `C:\…` (an uppercase drive letter: from `c:\` every test fails at "reading config").
- Performance: `npm run perf` (and `npx tsc -p tsconfig.performance.json --noEmit`) times every sheet in `performance/` and compares it with the saved `baseline`, outputs included (`performance/bench.check.ts` says how). Run it before and after a change meant to make things quicker, or one that could slow them.
- Visual check of the exports: `npm run visual` (and `npx tsc -p tsconfig.visual.json --noEmit`) exports `visual/showcase.txt` to LaTeX and Word, compiled to PDF and pages in `visual/out/` with `report.txt`. Run it and look at every page when Emily asks, and after a change that could alter the exports (constructs, latexKit, docx, plots, how names are typeset, a new kind of block); add what a new feature needs to the showcase sheet.
