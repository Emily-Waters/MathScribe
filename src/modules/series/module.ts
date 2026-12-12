/**
 * Series as an engine module: series made on one line (`t = [1.52 s, 1.48 s]`,
 * `m = [F / g]`, `t = [0 s:2 s:0.1 s]`, `z = m[2:4]`), shown in a table (`@table(t, x)`), plotted
 * with best-fit lines (`@plot(t, x; fit linear)`), picked by condition
 * (`x[t > 0.2 s]`, where.ts), and shown on a line of their own
 * (`t`). Series themselves (t[1], t[2], …, t.avg) and imported data are the core's; this builds on them through the
 * ModuleHost.
 */
import {
  EngineModule, LINE_STAGE, type Extension, type LineForm, type LineStep, LineFormMember, type Member, type ModuleBlockKind, type ModuleFigureKind, type ModuleGrammar, type ModulePart,
  type NodeReader, type ReadsLines,
} from '../../lib/plugin.ts'
import { TypedTableReader } from './typedTable.ts'
import { PLOT_FIGURE } from './plotFigure.ts'
import { fitMemberTex, fitMessage } from './fitNames.ts'
import { StrayBracketsStep } from './brackets.ts'
import { SERIES_GRAMMAR, SERIES_PARTS, SERIES_ID } from './grammar.ts'
import { SHADING_PREAMBLE, TABLE_PREAMBLE, TableConstruct, usesShading, usesTables } from './tableBlock.ts'
import { SERIES_BLOCK, SERIES_FIGURE, TABLE_CAPTION, type TableData } from './tableData.ts'
import { TableView } from './tableView.tsx'
import { SERIES_CALL } from './syntax.ts'
import { PlotForm, PlotFunction } from './plot.ts'
import { SeriesForm, SeriesShownForm, UnpackedSeriesForm, rowFunctionBody } from './series.ts'
import { TableForm } from './table.ts'
import { WhereStep } from './where.ts'
import { ExtremeStep, PICKED_FUNCTIONS, namedPicks, pickedTex } from './extremes.ts'
import { InterpFunction, InterpStep } from './interp.ts'
import { LIST_STAT_FUNCTIONS, ListStatStep, listStatTex, namedListStats } from './listStats.ts'
import { tableMenu } from './tableMenu.ts'
import { memberLabelsExtension } from './memberLabels.ts'
import { SERIES_TOPICS } from './language.ts'
import type { CallExpr, Expr, FunctionBodyRewrite, ModuleHost, PlacedTopic } from '../../lib/plugin.ts'

/** The series module's kinds of block (one object, as blockKinds asks). */
const SERIES_BLOCK_KINDS: Readonly<Record<string, ModuleBlockKind>> = {
  [SERIES_BLOCK.table]: {
    construct: new TableConstruct(),
    view: TableView,
    // (A table with a title has a numbered caption: `Table 2: Runs`.)
    caption: (block) => ((block.data as TableData).title === undefined ? undefined : TABLE_CAPTION),
  },
}

/** The series module's kinds of figure (one object, as figureKinds asks). */
const SERIES_FIGURE_KINDS: Readonly<Record<string, ModuleFigureKind>> = { [SERIES_FIGURE.plot]: PLOT_FIGURE }

export class SeriesModule extends EngineModule implements ReadsLines {
  readonly id = SERIES_ID

  /** Its lines of a sheet: a typed table, `@table { … }` (typedTable.ts; see ReadsLines). */
  lineReaders(): NodeReader[] {
    return [new TypedTableReader()]
  }

  /** Its topics of the language tree: what's said about its features, with examples the tests check (language.ts). */
  override languageTopics(): readonly PlacedTopic[] {
    return SERIES_TOPICS
  }

  /**
   * The rows of a series where a condition holds, `x[t > 0.2 s]`, read as the series they make (where.ts);
   * the largest or smallest of a series' values, `max(t)`, as the member it is (extremes.ts); and a list's
   * square brackets in a line's maths, said plainly (brackets.ts).
   */
  override readonly lineSteps: readonly LineStep[] = [new ListStatStep(LINE_STAGE.members), new ListStatStep(LINE_STAGE.settings), new WhereStep(), new ExtremeStep(), new InterpStep(), new StrayBracketsStep()]

  /** The functions `max(t)` and `min(t)` stand for once they've picked their member (extremes.ts), and a list's `.sum` and `.avg` (listStats.ts). */
  override functions() {
    return { adding: { ...PICKED_FUNCTIONS, ...LIST_STAT_FUNCTIONS } }
  }

  /** `max(t)` written as it was typed, though it stands for the member it picked; a list's sum as `\sum[1, 2, 3]`. */
  override functionTex(node: CallExpr, tex: (n: Expr) => string, host: ModuleHost): string | undefined {
    return pickedTex(node) ?? listStatTex(node, tex, host)
  }

  /** In the working, `max(t)` is the member it picked, t_3, before its value goes in; a list's sum is its values added, 1 + 2 + 3. */
  override namedWorking(node: Expr, host: ModuleHost): Expr | undefined {
    const picked = namedPicks(node, host) ?? node
    return namedListStats(picked) ?? (picked === node ? undefined : picked)
  }

  override readonly lineForms: readonly LineForm[] = [new TableForm(), new PlotForm(), new SeriesForm(), new UnpackedSeriesForm(), new SeriesShownForm()]

  /** `G(L, T) = [4 * pi^2 * L / T^2]`: a function that works row by row, a line calling it with series making a series. */
  override functionBody(written: string, params: readonly string[], host: ModuleHost): FunctionBodyRewrite | { error: string } | undefined {
    return rowFunctionBody(written, params, host)
  }

  /** Its kinds of token and node: a call's settings after its `;`, as one token, and a typed table's; and its rules for `...` and a list's shared unit. */
  override parts(): readonly ModulePart[] {
    return SERIES_PARTS
  }

  /** Its part of a sheet's tree: a typed table, and its formatting rules. */
  override grammar(): ModuleGrammar {
    return SERIES_GRAMMAR
  }

  /** A ⚙ after a table or plot in the editor, whose panel edits its settings. */
  override editorExtensions(): readonly Extension[] {
    // (A table's and plot's ⚙, and a series' members' names before its values.)
    return [tableMenu, memberLabelsExtension]
  }

  /** A table, `@table(…)`, as a block of its own (tableBlock.ts). */
  override blockKinds(): Readonly<Record<string, ModuleBlockKind>> {
    return SERIES_BLOCK_KINDS
  }

  /** A plot, `@plot(…)`, as a figure above its line's equations (plotFigure.ts). */
  override figureKinds(): Readonly<Record<string, ModuleFigureKind>> {
    return SERIES_FIGURE_KINDS
  }

  /** A named plot's missing p.slope explained: a plot has one only with a fit (fitNames.ts). */
  override explainMessage(message: string): string | undefined {
    return fitMessage(message)
  }

  /** A named plot's R² and χ² as written by hand, p.r2 → R²_p (fitNames.ts). */
  override memberTex(member: string, ns: string): string | undefined {
    return fitMemberTex(member, ns)
  }

  /** What a document with a table in it needs: tabularx, float and caption; and, for shaded cells, colortbl. */
  override latexPreamble(tex: string): string[] {
    return [...(usesTables(tex) ? TABLE_PREAMBLE : []), ...(usesShading(tex) ? SHADING_PREAMBLE : [])]
  }

  override builtinMembers(): Member[] {
    return [
      new LineFormMember(SERIES_CALL.table, 't, x, v = x / t',
        'Series side by side, one row per number; name = … works out a column row by row', '@table(t, x, v = x / t)'),
      new PlotFunction(),
      new InterpFunction(),
    ]
  }
}
