/**
 * The data model of `<al-table>`'s data-driven mode: the shape of each entry in `columns`, of
 * each row in `data`, and of the three event payloads.
 *
 * These types reach TypeScript and React consumers through `components/table` (table.ts
 * re-exports them). The custom-elements manifest does not carry interfaces, so the same facts
 * are written out in the `columns` and `data` JSDoc in table.ts, which is what the manifest, the
 * component schemas and llms-components.txt publish. Keep the two in step.
 */

/**
 * How a data-driven cell renders its value. Set per column with `ALTableColumn.cellType`.
 *
 * - **text** (default) the value as written; a DOM `Node` renders as-is
 * - **numeric** the value as written, end-aligned with tabular figures (`isNumeric` implied)
 * - **link** an `al-link` to the URL in the row's `hrefKey` property
 * - **badge** an `al-badge` coloured by the row's `statusKey` property
 * - **delta** an `al-delta` (signed change) whose direction is the row's `trendKey` property
 * - **meter** an `al-meter` (a level in a range); the range comes from the column
 * - **sparkline** an `al-sparkline` drawn from an array of numbers
 */
export type ALTableCellType = 'text' | 'numeric' | 'link' | 'badge' | 'delta' | 'meter' | 'sparkline';

/** What a `badge` cell's `statusKey` property may hold: `al-badge`'s own `variant` values. */
export type ALTableBadgeStatus = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

/** What a `meter` cell's `statusKey` property may hold: `al-meter`'s `status` override. */
export type ALTableMeterStatus = 'info' | 'success' | 'warning' | 'danger';

/** What a `delta` or `sparkline` cell's `trendKey` property may hold. Never inferred from the value. */
export type ALTableTrend = 'up' | 'down' | 'none';

/**
 * One column of the data-driven mode of `<al-table>`. Only `key` and `label` are required.
 *
 * Every `…Key` field names a PROPERTY OF EACH ROW, so the rows can stay the flat records an API
 * returns (`{ "sku": "EL-1042", "product": "USB-C dock", "onHand": 8, "capacity": 40 }`) and the
 * column says how to read them.
 */
export interface ALTableColumn {
  /** The row property this column shows (`row[key]`). */
  key: string;

  /** The header text. */
  label: string;

  /**
   * Renders the header as a sort button and sets `aria-sort` on it. `al-table` tracks and shows
   * the sort state (`sortKey` / `sortDirection`) but does not reorder `data`: re-sort the rows
   * yourself on `onTableSort`.
   */
  isSortable?: boolean;

  /**
   * A CSS width for the column, such as `'8rem'` or `'20%'`. Give one to `meter` and
   * `sparkline` columns, which otherwise take the width of their header text.
   */
  width?: string;

  /**
   * Alignment of the header and the cells. Defaults to `'end'` for a numeric column (see
   * `isNumeric`) and `'start'` otherwise. `'left'` and `'right'` are not values: use `'start'`
   * and `'end'`, which follow the writing direction.
   */
  align?: 'start' | 'center' | 'end';

  /**
   * A column of numbers: header and cells end-aligned, digits in tabular figures so they line up
   * down the column. Defaults to `true` for `numeric` and `delta` cells, `false` otherwise.
   *
   * The table never formats numbers. Pass the text people should read (`"1,184"`, `"$512.00"`);
   * a raw number is written as-is (`1184`).
   */
  isNumeric?: boolean;
  /**
   * A column of prose, such as descriptions: its cells wrap onto several lines instead of staying
   * on one. Every other column keeps its cells on one line, so a wide table scrolls sideways
   * rather than breaking figures and codes. Pair it with `width` to set how wide the prose runs.
   */
  isWrapping?: boolean;

  /** How each cell renders its value. Defaults to `'text'`. See `ALTableCellType`. */
  cellType?: ALTableCellType;

  /**
   * `link` cells: the row property holding the URL. The cell value is the link text. A row with
   * no URL shows plain text.
   */
  hrefKey?: string;

  /**
   * `badge` cells: the row property holding the badge status (`ALTableBadgeStatus`); a row with
   * none shows a neutral badge. `meter` cells: the row property holding a status that overrides
   * the colour the thresholds give (`ALTableMeterStatus`).
   */
  statusKey?: string;

  /**
   * `delta` and `sparkline` cells: the row property holding `'up'`, `'down'` or `'none'`. The
   * direction is never inferred from the value; a row with none is `'none'` (neutral ink, or the
   * muted line).
   */
  trendKey?: string;

  /**
   * `delta` and `sparkline` cells: a metric where lower is better (cost, latency, low-stock
   * count), so down is drawn as good and up as bad. Only the colour changes.
   */
  isPolarityInverted?: boolean;

  /** `meter` cells: the low end of the range for every row. Defaults to 0. */
  min?: number;
  /** `meter` cells: the high end of the range for every row. Set it (or `maxKey`): the HTML default is 1. */
  max?: number;
  /** `meter` cells: the point below which a value is low, for every row. */
  low?: number;
  /** `meter` cells: the point above which a value is high, for every row. */
  high?: number;
  /** `meter` cells: the best value, for every row. Which region it falls in decides which region is good. */
  optimum?: number;

  /** `meter` cells: the row property holding that row's `min`. Wins over `min`. */
  minKey?: string;
  /** `meter` cells: the row property holding that row's `max` (a capacity, a limit). Wins over `max`. */
  maxKey?: string;
  /** `meter` cells: the row property holding that row's `low` (a reorder point). Wins over `low`. */
  lowKey?: string;
  /** `meter` cells: the row property holding that row's `high`. Wins over `high`. */
  highKey?: string;
  /** `meter` cells: the row property holding that row's `optimum`. Wins over `optimum`. */
  optimumKey?: string;

  /**
   * `meter` cells: the row property holding the value as people say it ("8 of 40"), announced as
   * the meter's `aria-valuetext`. Without it assistive technology reads the bare number.
   */
  valueTextKey?: string;
}

/**
 * One row of the data-driven mode: a flat record. Columns read it by `ALTableColumn.key` and the
 * `…Key` companions; the table's `rowKey` property names the field that identifies it and
 * `rowLabelKey` the field whose text names it.
 *
 * A cell value is a string or number (written as-is), an array of numbers (`sparkline` cells), or
 * a DOM `Node`, which renders as-is in any cell type: the JavaScript escape hatch for content no
 * cell type covers (row action buttons, say).
 */
export type ALTableRow = Record<string, unknown>;

/** `aria-sort` vocabulary, reused directly as the component's `sortDirection` property. */
export type ALTableSortDirection = 'ascending' | 'descending' | 'none';

/** `detail` of `onTableSort`. */
export interface ALTableSortDetail {
  /** The column now sorted, or `undefined` once sorting is cleared (`direction` is then `'none'`). */
  key: string | undefined;
  /** The new direction. */
  direction: ALTableSortDirection;
}

/** `detail` of `onTableRowSelect`. */
export interface ALTableRowSelectDetail {
  /** The `rowKey` value of the row whose checkbox was toggled. */
  rowKey: string;
  /** Whether that row is now selected. */
  isSelected: boolean;
  /** Every selected row key after the change. */
  selectedRowKeys: string[];
}

/** `detail` of `onTableSelectAll`. */
export interface ALTableSelectAllDetail {
  /** `true` when every row is now selected, `false` when the selection was cleared. */
  isSelected: boolean;
  /** Every selected row key after the change. */
  selectedRowKeys: string[];
}
