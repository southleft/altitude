import { nothing, PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { styleMap } from 'lit/directives/style-map.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { caretDown, caretUp, caretUpDown } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALBadge } from '../badge/badge';
import { invalidJson, jsonAttribute, readNumber, reportInvalidJson, warnOnce } from '../chart/chart-format';
import { ALCheckbox } from '../checkbox/checkbox';
import { ALDelta } from '../delta/delta';
import { ALIcon } from '../icon/icon';
import { ALLink } from '../link/link';
import { ALMeter } from '../meter/meter';
import { ALSparkline } from '../sparkline/sparkline';
import type { ALTableCellType, ALTableColumn, ALTableRow, ALTableSortDirection } from './table.model';
import styles from './table.scss';

export type {
  ALTableBadgeStatus,
  ALTableCellType,
  ALTableColumn,
  ALTableMeterStatus,
  ALTableRow,
  ALTableRowSelectDetail,
  ALTableSelectAllDetail,
  ALTableSortDetail,
  ALTableSortDirection,
  ALTableTrend
} from './table.model';

registerIcons({ 'caret-down': caretDown, 'caret-up': caretUp, 'caret-up-down': caretUpDown });

const CELL_TYPES: readonly ALTableCellType[] = ['text', 'numeric', 'link', 'badge', 'delta', 'meter', 'sparkline'];
const BADGE_STATUSES: readonly string[] = ['neutral', 'info', 'success', 'warning', 'danger'];
const METER_STATUSES: readonly string[] = ['info', 'success', 'warning', 'danger'];
const TRENDS: readonly string[] = ['up', 'down', 'none'];
const SORT_DIRECTIONS: readonly string[] = ['ascending', 'descending', 'none'];
const METER_NUMBERS = ['min', 'max', 'low', 'high', 'optimum'] as const;

/** Every field `ALTableColumn` declares (table.model.ts). */
const COLUMN_FIELDS = new Set([
  'key',
  'label',
  'isSortable',
  'width',
  'align',
  'isNumeric',
  'isWrapping',
  'cellType',
  'hrefKey',
  'statusKey',
  'trendKey',
  'isPolarityInverted',
  'valueTextKey',
  ...METER_NUMBERS,
  ...METER_NUMBERS.map((name) => `${name}Key`)
]);

/**
 * Spellings people and agents reach for, and the field each one means. A field the table does
 * not know is never dropped in silence: it is reported, with the right name when it is one of these.
 */
const COLUMN_FIELD_ALIASES: Record<string, string> = {
  numeric: 'isNumeric',
  isNumber: 'isNumeric',
  wrap: 'isWrapping',
  isWrapped: 'isWrapping',
  sortable: 'isSortable',
  sort: 'isSortable',
  type: 'cellType',
  cell: 'cellType',
  href: 'hrefKey',
  url: 'hrefKey',
  link: 'hrefKey',
  status: 'statusKey',
  variant: 'statusKey',
  trend: 'trendKey',
  invertPolarity: 'isPolarityInverted',
  title: 'label',
  header: 'label',
  name: 'label',
  field: 'key',
  dataKey: 'key',
  accessor: 'key',
  id: 'key'
};

/** The cell types each companion field applies to. */
const COMPANION_CELL_TYPES: Record<string, readonly ALTableCellType[]> = {
  hrefKey: ['link'],
  statusKey: ['badge', 'meter'],
  trendKey: ['delta', 'sparkline'],
  isPolarityInverted: ['delta', 'sparkline'],
  valueTextKey: ['meter'],
  ...Object.fromEntries(
    METER_NUMBERS.flatMap((name): Array<[string, readonly ALTableCellType[]]> => [
      [name, ['meter']],
      [`${name}Key`, ['meter']]
    ])
  )
};

/** A column after its defaults are applied and its fields checked. */
interface ResolvedColumn {
  column: ALTableColumn;
  cellType: ALTableCellType;
  align: 'start' | 'center' | 'end';
  isNumeric: boolean;
  isWrapping: boolean;
}

const isNode = (value: unknown): value is Node => typeof Node !== 'undefined' && value instanceof Node;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The text a cell value reads as: strings and numbers as written, a DOM node by its text. */
function textOf(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
  if (isNode(value)) return (value.textContent ?? '').replace(/\s+/g, ' ').trim();
  return '';
}

/** The URL schemes a link cell may point at, besides the page's own (which a relative URL resolves to). */
const LINK_PROTOCOLS: readonly string[] = ['http:', 'https:', 'mailto:', 'tel:'];
/** Schemes that run or embed content, never allowed, even as the page's own scheme. */
const UNSAFE_PROTOCOLS: readonly string[] = ['javascript:', 'data:', 'vbscript:'];

/**
 * The scheme a link cell's URL really has, as the browser's URL parser reads it, or null when it
 * does not parse. A regex on the raw text is not enough: the parser removes tabs and newlines
 * anywhere in a URL and control characters at its ends, so "java\tscript:" is a javascript: URL.
 */
function linkProtocol(href: string): string | null {
  const base = (globalThis as { document?: Document }).document?.baseURI || 'https://localhost/';
  try {
    return new URL(href, base).protocol;
  } catch {
    return null;
  }
}

/** The page's own scheme, which a relative link URL resolves to. */
function pageProtocol(): string | null {
  const base = (globalThis as { document?: Document }).document?.baseURI;
  return base ? linkProtocol(base) : null;
}

/** Apply a column's defaults and report every field the table cannot honour. */
function resolveColumn(host: Element, raw: unknown, index: number): ResolvedColumn | null {
  if (!isRecord(raw)) {
    warnOnce(host, `columns[${index}] is not an object, so it was skipped.`);
    return null;
  }
  const column = raw as unknown as ALTableColumn;
  const name = typeof column.key === 'string' && column.key ? `"${column.key}"` : `columns[${index}]`;

  if (typeof column.key !== 'string' || !column.key) {
    warnOnce(host, `Column ${name} has no key, so its cells are empty.`);
  }
  if (column.label === undefined || column.label === null || column.label === '') {
    warnOnce(host, `Column ${name} has no label, so its header is empty.`);
  }
  for (const field of Object.keys(raw)) {
    if (COLUMN_FIELDS.has(field)) continue;
    const meant = COLUMN_FIELD_ALIASES[field];
    warnOnce(host, `Column ${name} has an unknown field "${field}", which is ignored.${meant ? ` Did you mean "${meant}"?` : ''}`);
  }

  let cellType: ALTableCellType = 'text';
  if (column.cellType !== undefined) {
    if (CELL_TYPES.includes(column.cellType)) {
      cellType = column.cellType;
    } else {
      warnOnce(host, `Column ${name} has cellType "${String(column.cellType)}", which is not one of ${CELL_TYPES.join(', ')}; it renders as text.`);
    }
  }

  for (const [field, types] of Object.entries(COMPANION_CELL_TYPES)) {
    if (raw[field] !== undefined && !types.includes(cellType)) {
      const wanted = types.map((type) => `"${type}"`).join(' or ');
      warnOnce(host, `Column ${name} sets ${field}, which applies only to cellType ${wanted}, so it is ignored for "${cellType}".`);
    }
  }

  if (cellType === 'meter' && column.max === undefined && column.maxKey === undefined) {
    warnOnce(host, `Meter column ${name} has neither max nor maxKey, so every bar is measured against 1, the HTML meter default.`);
  }

  const isNumeric = typeof column.isNumeric === 'boolean' ? column.isNumeric : cellType === 'numeric' || cellType === 'delta';
  let align: ResolvedColumn['align'] = isNumeric ? 'end' : 'start';
  if (column.align !== undefined) {
    const asked = String(column.align);
    if (asked === 'start' || asked === 'center' || asked === 'end') {
      align = asked;
    } else if (asked === 'left' || asked === 'right') {
      align = asked === 'left' ? 'start' : 'end';
      warnOnce(host, `Column ${name} has align "${asked}"; write "${align}", which follows the writing direction.`);
    } else {
      warnOnce(host, `Column ${name} has align "${asked}", which is not start, center or end, so it is ignored.`);
    }
  }

  return { column, cellType, align, isNumeric, isWrapping: column.isWrapping === true };
}

/**
 * A data table. Columns and rows come from `columns` and `data`, as JSON attributes or JS arrays,
 * and render into a semantic `<table>` in the design system's styles, with sortable columns, row
 * selection, numeric columns in tabular figures, and rich cells: links, status badges, signed
 * changes (`al-delta`), levels (`al-meter`) and trend lines (`al-sparkline`). Use it for records
 * people scan, compare and sort: an inventory, positions, orders, a roster.
 *
 * Use the data-driven mode: every cell type renders from the JSON alone, so the same markup works
 * in static HTML, server-rendered pages and every framework. The slotted mode, your own `<table>`
 * in the default slot, renders only while `columns` or `data` is missing. It is an unstyled escape
 * hatch: the component's cell styles cannot reach rows in the light DOM, so the page owns them.
 *
 * Behaviour:
 * - **Sorting.** An `isSortable` column's header is a button. Activating it cycles ascending,
 *   descending and unsorted, updates `sortKey` and `sortDirection` (shown as `aria-sort` and the
 *   caret) and fires `onTableSort`. The table does not reorder `data`: sort the rows and set
 *   `data` again. Set `sortKey` and `sortDirection` yourself to show rows that arrive sorted.
 * - **Selection.** `isSelectable` adds a checkbox per row and a select-all checkbox. Read
 *   `selectedRowKeys` (the `rowKey` values) or listen for `onTableRowSelect` and
 *   `onTableSelectAll`. Set `rowLabelKey` so each checkbox is named for its row ("Select USB-C
 *   dock") instead of "Select row 1".
 * - **Scrolling.** A table wider than its container scrolls sideways inside the component; the
 *   page never does. Set `--al-table-max-block-size` to cap the height: the rows then scroll
 *   under a pinned header row. The scroll box is focusable and named by `caption`.
 * - **Density.** Cell padding comes from the theme's space tokens, so an `<al-theme density>`
 *   around the table changes it.
 *
 * When not to use it:
 * - To arrange cards, fields or other content in columns: use `al-layout variant="grid"`.
 * - For one headline figure and its change: use `al-stat`.
 * - For a chart's numbers: the charts' "View as table" toggle already shows them in an `al-table`.
 *
 * Accessibility: a real `<table>` with a `<caption>` (`isCaptionHidden` hides it visually only),
 * `<th scope="col">` headers, `aria-sort` on sortable headers and native sort buttons and
 * checkboxes. The cells of the `rowLabelKey` column are row headers (`<th scope="row">`), so a
 * screen reader names the row as it moves along it. Meter and sparkline cells are named "<row
 * label>, <column label>". Misspelled column fields, bad JSON and other input the table cannot
 * honour are reported once in the console.
 *
 * @summary Data table from JSON columns and rows: sorting, selection, numeric columns, link/badge/delta/meter/sparkline cells.
 *
 * @slot - Your own `<table>` markup, rendered only while `columns` or `data` is missing. It gets
 *   none of the component's cell styles.
 * @csspart scroll - The scroll box around the table: horizontal always, vertical when `--al-table-max-block-size` caps its height.
 * @csspart table - The generated `<table>` element (data-driven mode only).
 * @cssproperty --al-table-max-block-size - Caps the table's height (e.g. `24rem`, or a layout token): the rows scroll inside it and the header row stays pinned at the top. Unset, the table is as tall as its rows and the page scrolls.
 *
 * @fires {CustomEvent<{ key: string | undefined; direction: 'ascending' | 'descending' | 'none' }>} onTableSort - Fired when a sortable header is activated. `key` is the column now sorted (`undefined` once sorting is cleared) and `direction` its new direction. The table does not reorder `data`; re-sort the rows in response.
 * @fires {CustomEvent<{ rowKey: string; isSelected: boolean; selectedRowKeys: string[] }>} onTableRowSelect - Fired when a row's checkbox is toggled. `rowKey` is that row's key, `isSelected` its new state and `selectedRowKeys` the whole selection.
 * @fires {CustomEvent<{ isSelected: boolean; selectedRowKeys: string[] }>} onTableSelectAll - Fired when the select-all checkbox is toggled. `isSelected` is `true` when every row is now selected and `false` when the selection was cleared.
 */
export class ALTable extends ALElement {
  static el = 'al-table';

  private elementMap = register({
    elements: [
      [ALBadge.el, ALBadge],
      [ALCheckbox.el, ALCheckbox],
      [ALDelta.el, ALDelta],
      [ALIcon.el, ALIcon],
      [ALLink.el, ALLink],
      [ALMeter.el, ALMeter],
      [ALSparkline.el, ALSparkline]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private badgeEl = unsafeStatic(this.elementMap.get(ALBadge.el));
  private checkboxEl = unsafeStatic(this.elementMap.get(ALCheckbox.el));
  private deltaEl = unsafeStatic(this.elementMap.get(ALDelta.el));
  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));
  private linkEl = unsafeStatic(this.elementMap.get(ALLink.el));
  private meterEl = unsafeStatic(this.elementMap.get(ALMeter.el));
  private sparklineEl = unsafeStatic(this.elementMap.get(ALSparkline.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The columns, as a JSON attribute or a JS array of `ALTableColumn`. Pair it with `data`.
   *
   * Only `key` and `label` are required:
   * - `key` (string): the row property the column shows.
   * - `label` (string): the header text.
   * - `isSortable` (boolean): the header becomes a sort button with `aria-sort`; re-sort `data` on `onTableSort`.
   * - `isNumeric` (boolean): end-aligned header and cells, digits in tabular figures. Defaults to true for `numeric` and `delta` cells.
   * - `isWrapping` (boolean): the column's cells wrap onto several lines instead of staying on one, for prose such as descriptions. Other columns never wrap; pair it with `width` to set how wide the prose runs.
   * - `align` ('start' | 'center' | 'end'): defaults to 'end' for a numeric column, else 'start'.
   * - `width` (CSS length, e.g. "8rem"): give one to meter and sparkline columns.
   * - `cellType` ('text' | 'numeric' | 'link' | 'badge' | 'delta' | 'meter' | 'sparkline'): how each cell renders; see `data`. Defaults to 'text'.
   * - `hrefKey` (link): the row property holding the URL: http:, https:, mailto:, tel: or relative. Any other scheme (javascript:, data:, ftp:…) renders as text and is reported.
   * - `statusKey` (badge): the row property holding 'neutral' | 'info' | 'success' | 'warning' | 'danger'. (meter): a status that overrides the thresholds.
   * - `trendKey` (delta, sparkline): the row property holding 'up' | 'down' | 'none'. Never inferred from the value.
   * - `isPolarityInverted` (delta, sparkline): lower is better, so down is drawn as good. Only the colour changes.
   * - `min`, `max`, `low`, `high`, `optimum` (meter): numbers that apply to every row, as on `al-meter`. `minKey`, `maxKey`, `lowKey`, `highKey`, `optimumKey` name a row property holding that row's own number, and win.
   * - `valueTextKey` (meter): the row property holding the value as people say it ("8 of 40").
   *
   * Every `…Key` names a property of each row, so rows can stay the flat records an API returns.
   * Unknown fields and misspellings (`numeric`, `sortable`, `align: "right"`) are reported in the
   * console instead of being ignored in silence.
   */
  @property({ type: Array, converter: jsonAttribute('columns') })
  accessor columns: Array<ALTableColumn>;

  /**
   * The rows, as a JSON attribute or a JS array of flat records (`ALTableRow`). Pair it with
   * `columns`.
   *
   * What a cell shows depends on its column's `cellType`:
   * - `text`, `numeric`: the value as written. The table never formats numbers: pass "1,184" or "$512.00", not 1184.
   * - `link`: the value is the link text and `row[hrefKey]` the URL; an `al-link`. The URL is judged as the browser parses it, so only http:, https:, mailto:, tel: and relative URLs become links.
   * - `badge`: the value is the badge text and `row[statusKey]` its status; an `al-badge`.
   * - `delta`: the value is the formatted, signed change ("+$277.20") and `row[trendKey]` its direction; an `al-delta`.
   * - `meter`: the value is a number; an `al-meter` (size sm, label hidden) named "<row label>, <column label>".
   * - `sparkline`: the value is an array of numbers, oldest first (`null` is a gap); an `al-sparkline` named the same way.
   *
   * A DOM `Node` set from JavaScript renders as-is in any cell: the escape hatch for content no
   * cell type covers, such as row action buttons. When `columns` or `data` is missing, or is not
   * valid JSON (reported in the console), the default slot renders instead.
   */
  @property({ type: Array, converter: jsonAttribute('data') })
  accessor data: Array<ALTableRow>;

  /**
   * The row property that identifies each row: selection is tracked by it (`selectedRowKeys`)
   * and it is written to the row's `data-row-key`. Every row needs a unique value; a row
   * without one falls back to its position ("0", "1"…, prefixed with "#" when a keyed row already
   * uses that value), and both cases are reported when selection is on.
   */
  @property()
  accessor rowKey: string = 'id';

  /**
   * The row property whose text names the row, usually the product, symbol or person in the first
   * column.
   *
   * Each selection checkbox becomes "Select <name>" (without it: "Select row 1", "Select row
   * 2"…), meter and sparkline cells are named "<name>, <column label>", and when a column shows
   * that property its cells become row headers (`<th scope="row">`).
   */
  @property()
  accessor rowLabelKey: string;

  /**
   * The table's caption: its accessible name, and the name of its scroll box so keyboard users
   * know what they are scrolling. Always set it; hide it with `isCaptionHidden` when a heading
   * above the table already says the same.
   */
  @property()
  accessor caption: string;

  /**
   * Hides the caption visually while keeping it in the accessibility tree, as the table's name.
   * Use it when a visible heading above the table already names it.
   */
  @property({ type: Boolean })
  accessor isCaptionHidden: boolean = false;

  /**
   * Hides the caption visually while keeping it in the accessibility tree.
   *
   * @deprecated Use `isCaptionHidden`. `hideCaption` still works, and either one hides the caption.
   */
  @property({ type: Boolean })
  accessor hideCaption: boolean;

  /**
   * Adds a checkbox column for row selection, with a select-all checkbox in the header. Pair it
   * with `rowKey` (identity) and `rowLabelKey` (the checkboxes' names).
   */
  @property({ type: Boolean })
  accessor isSelectable: boolean;

  /**
   * The selected rows, as their `rowKey` values (data-driven mode). The checkboxes update it as
   * they are toggled; set it to restore a selection, read it to act on one.
   */
  @property({ attribute: false })
  accessor selectedRowKeys: Array<string> = [];

  /**
   * The `key` of the column currently sorted. Set it with `sortDirection` to show rows that
   * arrive sorted; the sort buttons update both.
   */
  @property()
  accessor sortKey: string;

  /**
   * The direction `sortKey` is sorted in, in the `aria-sort` vocabulary.
   * - **none** (default) unsorted
   * - **ascending** lowest or first at the top
   * - **descending** highest or last at the top
   */
  @property()
  accessor sortDirection: ALTableSortDirection = 'none';

  /** `columns` with defaults applied and every field checked, rebuilt before every render. */
  private resolvedColumns: ResolvedColumn[] = [];

  private get isDataDriven(): boolean {
    return Array.isArray(this.columns) && Array.isArray(this.data);
  }

  private get rows(): ALTableRow[] {
    return Array.isArray(this.data) ? this.data : [];
  }

  /** Measures the header row, so focus scrolled into view stops below it (table.scss). */
  private headerObserver?: ResizeObserver;
  private observedHeader?: Element;

  connectedCallback() {
    super.connectedCallback();
    this.selectedRowKeys = this.selectedRowKeys ?? [];
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.headerObserver?.disconnect();
    this.headerObserver = undefined;
    this.observedHeader = undefined;
  }

  protected updated(changed: PropertyValues): void {
    super.updated(changed);
    this.observeHeader();
  }

  /**
   * Keep `--_al-table-header-block-size` on the scroll box equal to the header row's height.
   * It is the box's `scroll-padding-block-start`: with the height capped, the header is pinned
   * over the rows, and focus scrolled into view would otherwise land underneath it.
   */
  private observeHeader() {
    const thead = this.shadowRoot?.querySelector('.al-c-table__table > thead') ?? undefined;
    if (thead === this.observedHeader) return;
    const box = this.shadowRoot?.querySelector<HTMLElement>('.al-c-table__scroll');
    this.headerObserver?.disconnect();
    this.observedHeader = thead;
    if (!thead || !box) {
      box?.style.removeProperty('--_al-table-header-block-size');
      return;
    }
    if (typeof ResizeObserver === 'undefined') return;
    const measure = () => box.style.setProperty('--_al-table-header-block-size', `${thead.getBoundingClientRect().height}px`);
    this.headerObserver = new ResizeObserver(measure);
    this.headerObserver.observe(thead);
    measure();
  }

  protected willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);

    if (changed.has('columns')) {
      reportInvalidJson(this, this.columns);
      if (this.columns != null && !Array.isArray(this.columns) && !invalidJson(this.columns)) {
        warnOnce(this, 'columns must be an array of column objects, so it was ignored.');
      }
    }
    // Resolved on every update, not only when `columns` is reassigned: the template used to
    // read `columns` directly, so a column array changed in place and followed by
    // `requestUpdate()` re-rendered. A handful of columns costs nothing to resolve, and each
    // warning is printed once.
    this.resolvedColumns = Array.isArray(this.columns)
      ? this.columns.map((column, index) => resolveColumn(this, column, index)).filter((c): c is ResolvedColumn => c !== null)
      : [];

    if (changed.has('data')) {
      reportInvalidJson(this, this.data);
      if (this.data != null && !Array.isArray(this.data) && !invalidJson(this.data)) {
        warnOnce(this, 'data must be an array of row objects, so it was ignored.');
      }
      if (this.rows.some((row) => !isRecord(row))) {
        warnOnce(this, 'Some entries of data are not objects; their cells are empty.');
      }
    }

    if (changed.has('sortDirection') && this.sortDirection !== undefined && !SORT_DIRECTIONS.includes(this.sortDirection)) {
      warnOnce(this, `sortDirection "${String(this.sortDirection)}" is not ascending, descending or none.`);
    }

    if (this.isDataDriven) this.reportMissingNames();
  }

  /** Report the names the table would otherwise have to make up. */
  private reportMissingNames() {
    if (!this.caption) {
      warnOnce(this, 'Set caption: it is the table\'s accessible name and names its scroll box (hide it with isCaptionHidden).');
    }
    const hasNamedCells = this.resolvedColumns.some((rc) => rc.cellType === 'meter' || rc.cellType === 'sparkline');
    if (!this.rowLabelKey && (this.isSelectable || hasNamedCells)) {
      warnOnce(
        this,
        'Set rowLabelKey to the row property that names each row, so checkboxes read "Select <name>" and meters and sparklines are told apart.'
      );
    }
    if (this.rowLabelKey && this.rows.some((row) => isRecord(row) && !textOf(row[this.rowLabelKey]))) {
      warnOnce(
        this,
        `Some rows have no text in "${this.rowLabelKey}" (rowLabelKey): their checkboxes read "Select row <n>" and their meters and sparklines only the column label.`
      );
    }
  }

  /**
   * Handle activating a sortable column header.
   * 1. A different column was clicked — start it at ascending.
   * 2. The same column cycles ascending -> descending -> none (unsorted).
   */
  private handleSort(key: string) {
    if (this.sortKey !== key) {
      /* 1 */
      this.sortKey = key;
      this.sortDirection = 'ascending';
    } else if (this.sortDirection === 'ascending') {
      /* 2 */
      this.sortDirection = 'descending';
    } else if (this.sortDirection === 'descending') {
      this.sortKey = undefined;
      this.sortDirection = 'none';
    } else {
      this.sortDirection = 'ascending';
    }

    this.dispatch({
      eventName: 'onTableSort',
      detailObj: { key: this.sortKey, direction: this.sortDirection }
    });
  }

  /** The problems already reported, by a stable key (see `warnKeyed`). */
  private reported = new Set<string>();

  /**
   * Warn once per `key`, not per message. A message that quotes the offending cell value would
   * otherwise be new for every distinct value, so a live table fed bad values would log on every
   * update and keep every message for its lifetime. The key names the column and the problem;
   * the message quotes the first value only.
   */
  private warnKeyed(key: string, message: string) {
    if (this.reported.has(key)) return;
    this.reported.add(key);
    warnOnce(this, message);
  }

  /** The `rowKey` value a row holds, as text, or '' without one. */
  private ownKeyOf(row: ALTableRow): string {
    const value = isRecord(row) ? row[this.rowKey] : undefined;
    return value === undefined || value === null ? '' : String(value);
  }

  /** A row's name: the text of its `rowLabelKey` property, or '' without one. */
  private rowLabelFor(row: ALTableRow): string {
    return this.rowLabelKey && isRecord(row) ? textOf(row[this.rowLabelKey]) : '';
  }

  /**
   * Every row's key: its `rowKey` property, or its position when it has none.
   *
   * A position key is the row's index ("0", "1"…) unless a keyed row already holds that value:
   * an unsaved row appended to rows keyed 1 and 2 must not share key "2" with the saved record,
   * or ticking it would select (and a "delete selected" would act on) record 2. Such a key gets a
   * "#" prefix until it is unique. Two keyed rows that share a value cannot be told apart, which
   * is reported once with the value.
   */
  private get rowKeys(): string[] {
    const own = this.rows.map((row) => this.ownKeyOf(row));
    const used = new Set(own.filter(Boolean));
    if (this.isSelectable) {
      const seen = new Set<string>();
      let duplicate: string | undefined;
      for (const key of own) {
        if (!key) continue;
        if (seen.has(key)) {
          duplicate = key;
          break;
        }
        seen.add(key);
      }
      if (duplicate !== undefined) {
        this.warnKeyed(
          'rowKey:duplicate',
          `Several rows share the ${this.rowKey} (rowKey) "${duplicate}", so selecting one selects them all. Give every row a unique ${this.rowKey}.`
        );
      }
      if (own.some((key) => !key)) {
        warnOnce(this, `Some rows have no "${this.rowKey}" (rowKey), so they are identified by their position.`);
      }
    }
    return own.map((key, index) => {
      if (key) return key;
      let position = String(index);
      while (used.has(position)) position = `#${position}`;
      used.add(position);
      if (this.isSelectable && position !== String(index)) {
        this.warnKeyed(
          'rowKey:position-taken',
          `A row with no ${this.rowKey} (rowKey) is at position ${index}, and "${index}" is another row's ${this.rowKey}: the keys would collide, so it is keyed "${position}" instead.`
        );
      }
      return position;
    });
  }

  private handleSelectAll() {
    const allKeys = this.rowKeys;
    const selected = new Set(this.selectedRowKeys ?? []);
    const isSelectingAll = allKeys.some((key) => !selected.has(key));
    this.selectedRowKeys = isSelectingAll ? [...new Set(allKeys)] : [];
    this.dispatch({
      eventName: 'onTableSelectAll',
      detailObj: { isSelected: isSelectingAll, selectedRowKeys: this.selectedRowKeys }
    });
  }

  private handleRowSelect(rowKey: string) {
    const selected = new Set(this.selectedRowKeys ?? []);
    const isSelected = !selected.has(rowKey);
    if (isSelected) {
      selected.add(rowKey);
    } else {
      selected.delete(rowKey);
    }
    this.selectedRowKeys = [...selected];
    this.dispatch({
      eventName: 'onTableRowSelect',
      detailObj: { rowKey, isSelected, selectedRowKeys: this.selectedRowKeys }
    });
  }

  /** Class names shared by a column's header and body cells. */
  private cellClasses(rc: ResolvedColumn) {
    return {
      'al-c-table__cell': true,
      'al-c-table__cell--numeric': rc.isNumeric,
      'al-c-table__cell--wrap': rc.isWrapping,
      'al-c-table__cell--align-center': rc.align === 'center',
      'al-c-table__cell--align-end': rc.align === 'end'
    };
  }

  private renderHeaderCell(rc: ResolvedColumn) {
    const { column } = rc;
    const style = styleMap({ width: typeof column.width === 'string' && column.width ? column.width : undefined });

    if (!column.isSortable) {
      const classes = classMap({ ...this.cellClasses(rc), 'al-c-table__cell--header': true });
      return html` <th scope="col" class=${classes} style=${style}>${column.label}</th> `;
    }

    const isActiveColumn = this.sortKey === column.key;
    const direction: ALTableSortDirection = isActiveColumn && SORT_DIRECTIONS.includes(this.sortDirection) ? this.sortDirection : 'none';
    const iconName = direction === 'ascending' ? 'caret-up' : direction === 'descending' ? 'caret-down' : 'caret-up-down';
    const classes = classMap({ ...this.cellClasses(rc), 'al-c-table__cell--header': true, 'al-c-table__cell--sortable': true });

    return html`
      <th scope="col" class=${classes} style=${style} aria-sort=${direction}>
        <button type="button" class="al-c-table__sort-button" @click=${() => this.handleSort(column.key)}>
          <span>${column.label}</span>
          <${this.iconEl} class="al-c-table__sort-icon" name=${iconName} size="sm"></${this.iconEl}>
        </button>
      </th>
    `;
  }

  /** `trendKey`'s value for a row: up, down or none. */
  private trendOf(column: ALTableColumn, row: ALTableRow): 'up' | 'down' | 'none' {
    const raw = column.trendKey ? textOf(row[column.trendKey]) : '';
    if (raw && !TRENDS.includes(raw)) {
      this.warnKeyed(
        `${column.key}\u0000trend`,
        `Column "${column.key}": trend "${raw}" (from ${column.trendKey}) is not up, down or none, so it reads as none.`
      );
    }
    return raw === 'up' || raw === 'down' ? raw : 'none';
  }

  /**
   * A meter number for a row: the row's `<name>Key` property, else the column's own number.
   *
   * Both are read like the cell value: a number, or a string holding one ("40", from JSON). A
   * declared number that cannot be read is reported once per column and field, quoting the first
   * bad value, instead of falling back in silence to the meter's default (max 1: every bar full,
   * and "1 of 1" announced for every row).
   */
  private meterNumber(column: ALTableColumn, row: ALTableRow, name: (typeof METER_NUMBERS)[number]): number | undefined {
    const rowField = column[`${name}Key`];
    const declared = column[name] as unknown;
    let fixed: number | undefined;
    if (declared !== undefined && declared !== null) {
      const read = readNumber(declared);
      if (read === null) {
        this.warnKeyed(
          `${column.key}\u0000${name}`,
          `Meter column "${column.key}": ${name} ${JSON.stringify(declared)} is not a number, so it is ignored.`
        );
      } else {
        fixed = read;
      }
    }
    if (rowField) {
      const raw = row[rowField];
      const fromRow = readNumber(raw);
      if (fromRow !== null) return fromRow;
      const isMissing = raw === undefined || raw === null || textOf(raw) === '';
      if (!isMissing) {
        this.warnKeyed(
          `${column.key}\u0000${name}Key:value`,
          `Meter column "${column.key}": ${rowField} (${name}Key) must hold a number; "${textOf(raw)}" is not, so ${fixed === undefined ? `that row's ${name} is the meter default` : `the column's ${name} (${fixed}) is used`}.`
        );
      } else if (fixed === undefined) {
        this.warnKeyed(
          `${column.key}\u0000${name}Key:missing`,
          `Meter column "${column.key}": some rows have no ${rowField} (${name}Key) and the column sets no ${name}, so those rows use the meter default.`
        );
      }
    }
    return fixed;
  }

  /** The accessible name of a meter or sparkline cell: "<row label>, <column label>". */
  private cellName(column: ALTableColumn, rowLabel: string): string {
    const label = textOf(column.label);
    return rowLabel ? (label ? `${rowLabel}, ${label}` : rowLabel) : label;
  }

  private renderCellContent(rc: ResolvedColumn, row: ALTableRow, rowLabel: string): unknown {
    const { column } = rc;
    const value = row[column.key];
    // A DOM node is the JavaScript escape hatch: rendered as-is whatever the cell type.
    if (isNode(value)) return value;

    switch (rc.cellType) {
      case 'link': {
        const text = textOf(value);
        const href = column.hrefKey ? textOf(row[column.hrefKey]).trim() : '';
        if (!text) return nothing;
        if (!href) return text;
        // Judge the URL the browser will follow, not its spelling: allow the listed schemes, or
        // the page's own (a relative URL), never one that runs or embeds content.
        const protocol = linkProtocol(href);
        const page = pageProtocol();
        const isAllowed =
          protocol !== null && !UNSAFE_PROTOCOLS.includes(protocol) && (LINK_PROTOCOLS.includes(protocol) || protocol === page);
        if (!isAllowed) {
          const shown = protocol === 'javascript:' ? 'a javascript: URL' : protocol ? `a ${protocol} URL` : 'a URL that does not parse';
          this.warnKeyed(
            `${column.key}\u0000href:${protocol ?? 'invalid'}`,
            `Column "${column.key}": ${shown} in ${column.hrefKey} was not rendered as a link. Links may be http:, https:, mailto:, tel: or relative.`
          );
          return text;
        }
        return html`<${this.linkEl} href=${href} variant="sm">${text}</${this.linkEl}>`;
      }
      case 'badge': {
        const text = textOf(value);
        if (!text) return nothing;
        const status = column.statusKey ? textOf(row[column.statusKey]) : '';
        if (status && !BADGE_STATUSES.includes(status)) {
          this.warnKeyed(
            `${column.key}\u0000badge-status`,
            `Column "${column.key}": status "${status}" is not one of ${BADGE_STATUSES.join(', ')}, so the badge is neutral.`
          );
        }
        return html`<${this.badgeEl} variant=${ifDefined(BADGE_STATUSES.includes(status) ? status : undefined)}>${text}</${this.badgeEl}>`;
      }
      case 'delta': {
        const text = textOf(value);
        if (!text) return nothing;
        return html`
          <${this.deltaEl}
            value=${text}
            trend=${this.trendOf(column, row)}
            .isPolarityInverted=${column.isPolarityInverted === true}
          ></${this.deltaEl}>
        `;
      }
      case 'meter': {
        const reading = readNumber(value);
        if (reading === null) {
          if (textOf(value) !== '') {
            this.warnKeyed(
              `${column.key}\u0000meter-value`,
              `Column "${column.key}": meter values must be numbers; "${textOf(value)}" is not, so its cell is empty.`
            );
          }
          return nothing;
        }
        const status = column.statusKey ? textOf(row[column.statusKey]) : '';
        if (status && !METER_STATUSES.includes(status)) {
          this.warnKeyed(
            `${column.key}\u0000meter-status`,
            `Column "${column.key}": meter status "${status}" is not one of ${METER_STATUSES.join(', ')}, so the thresholds decide.`
          );
        }
        const valueText = column.valueTextKey ? textOf(row[column.valueTextKey]) : '';
        return html`
          <${this.meterEl}
            size="sm"
            isLabelHidden
            label=${this.cellName(column, rowLabel)}
            status=${ifDefined(METER_STATUSES.includes(status) ? status : undefined)}
            valueText=${ifDefined(valueText || undefined)}
            .value=${reading}
            .min=${this.meterNumber(column, row, 'min')}
            .max=${this.meterNumber(column, row, 'max')}
            .low=${this.meterNumber(column, row, 'low')}
            .high=${this.meterNumber(column, row, 'high')}
            .optimum=${this.meterNumber(column, row, 'optimum')}
          ></${this.meterEl}>
        `;
      }
      case 'sparkline': {
        if (!Array.isArray(value)) {
          if (textOf(value) !== '') {
            warnOnce(this, `Column "${column.key}": sparkline values must be an array of numbers, so a cell is empty.`);
          }
          return nothing;
        }
        return html`
          <${this.sparklineEl}
            label=${this.cellName(column, rowLabel)}
            trend=${this.trendOf(column, row)}
            .isPolarityInverted=${column.isPolarityInverted === true}
            .values=${value}
          ></${this.sparklineEl}>
        `;
      }
      default:
        // text and numeric: the value as written, exactly as before cell types existed.
        return value;
    }
  }

  private renderBodyCell(rc: ResolvedColumn, row: ALTableRow, rowLabel: string) {
    // The cell-type class is named `--type-*` so it can never collide with (and switch off)
    // `--numeric`, which `cellClasses` sets from `isNumeric`.
    const classes = classMap({
      ...this.cellClasses(rc),
      [`al-c-table__cell--type-${rc.cellType}`]: rc.cellType !== 'text'
    });
    const content = this.renderCellContent(rc, row, rowLabel);
    return this.rowLabelKey && rc.column.key === this.rowLabelKey
      ? html`<th scope="row" class=${classes}>${content}</th>`
      : html`<td class=${classes}>${content}</td>`;
  }

  private renderRow(row: ALTableRow, index: number, rowKey: string, selected: Set<string>) {
    const record = isRecord(row) ? row : {};
    const rowLabel = this.rowLabelFor(record);
    const isSelected = this.isSelectable && selected.has(rowKey);
    const rowClassNames = classMap({ 'al-c-table__row': true, 'al-is-selected': isSelected });

    return html`
      <tr class=${rowClassNames} data-row-key=${rowKey}>
        ${this.isSelectable
          ? html`
              <td class="al-c-table__cell al-c-table__select-cell">
                <${this.checkboxEl}
                  hideLabel
                  fieldId="al-table-row-${rowKey}"
                  ?isChecked=${isSelected}
                  @onCheckboxChange=${() => this.handleRowSelect(rowKey)}
                >
                  ${rowLabel ? `Select ${rowLabel}` : `Select row ${index + 1}`}
                </${this.checkboxEl}>
              </td>
            `
          : ''}
        ${this.resolvedColumns.map((rc) => this.renderBodyCell(rc, record, rowLabel))}
      </tr>
    `;
  }

  private renderGeneratedTable() {
    const keys = this.rowKeys;
    const selected = new Set(this.selectedRowKeys ?? []);
    const selectedCount = keys.filter((key) => selected.has(key)).length;
    const isAllSelected = keys.length > 0 && selectedCount === keys.length;
    const isIndeterminate = selectedCount > 0 && !isAllSelected;
    const isCaptionHidden = this.isCaptionHidden === true || this.hideCaption === true;

    return html`
      <table class="al-c-table__table" part="table">
        ${this.caption
          ? html`<caption class=${classMap({ 'al-c-table__caption': true, 'al-u-is-vishidden': isCaptionHidden })}>${this.caption}</caption>`
          : ''}
        <thead>
          <tr>
            ${this.isSelectable
              ? html`
                  <th scope="col" class="al-c-table__cell al-c-table__cell--header al-c-table__select-cell">
                    <${this.checkboxEl}
                      hideLabel
                      fieldId="al-table-select-all"
                      ?isChecked=${isAllSelected}
                      ?isIndeterminate=${isIndeterminate}
                      @onCheckboxChange=${this.handleSelectAll}
                    >
                      Select all rows
                    </${this.checkboxEl}>
                  </th>
                `
              : ''}
            ${this.resolvedColumns.map((rc) => this.renderHeaderCell(rc))}
          </tr>
        </thead>
        <tbody>
          ${this.rows.map((row, index) => this.renderRow(row, index, keys[index], selected))}
        </tbody>
      </table>
    `;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-table', {
      'al-c-table--selectable': this.isSelectable === true
    });

    return html`
      <div class="${componentClassNames}">
        <div class="al-c-table__scroll" part="scroll" tabindex="0" role="group" aria-label=${ifDefined(this.caption)}>
          ${this.isDataDriven ? this.renderGeneratedTable() : html`<slot></slot>`}
        </div>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTable.el) === undefined) {
  customElements.define(ALTable.el, ALTable);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-table': ALTable;
  }
}
