/*
 * BUILDING A CHART ON THIS BASE.
 *
 * Two abstract classes live in this module; neither is registered as a tag.
 *
 * - `ALChartFrame` is everything a chart shows around its marks and does for every reader: the
 *   `<figure>` and its caption (heading, description), the toolbar (`actions` slot and the "View
 *   as table" toggle), the legend, the plot as a `role="slider"` over the chart's points
 *   (keyboard, pointer, readout and the point-change event), the table view, and the
 *   measurement of its own size and tokens. It does not know where its points come from.
 * - `ALChartElement` extends it with rows plotted over an x dimension and the series drawn from
 *   them: `data`, `series`, `xKey`, `xType`, `xLabel`, `xFormat`, `size`, `valueMin` and
 *   `valueMax`. `al-line-chart`, `al-bar-chart` and `al-candlestick-chart` extend it.
 *
 * A chart that is not rows over an x dimension (`al-segmented-bar`, the parts of one whole)
 * extends ALChartFrame directly, so it inherits no attribute it would ignore.
 *
 * Either way, give the class its own `static el` and implement:
 *   - `dispatchPointChange(detail)`: `this.dispatch()` of its own `on<Tag>PointChange` event,
 *     the name written out, documented with @event on the class;
 *   - `layout(width, height)`: pure geometry for the measured size, returning at least the pixel
 *     position of every point along the axis the pointer and keys move on (`positions`,
 *     ascending) and the plot rectangle;
 *   - `renderMarks(geometry)` and `renderIndicator(geometry, index)`: SVG fragments.
 * On ALChartFrame directly, also `prepare()` (read the input into `points`), `readoutRows()`
 * and `tableModel()`. ALChartElement implements those three: it reads `data` and `series` into
 * `points` and `resolvedSeries` (each with its colour `tone`). Override `readoutRows()` and
 * `tableModel()` when a point carries more than one value per series (open/high/low/close),
 * `indexAt()` and `readoutAnchor()` for marks laid out along y, `keyStep()` for points ordered
 * top to bottom, `legendItems()` for a legend that is not one entry per series, and
 * `chartClassNames()` for modifiers (`al-c-chart--swatch-keys` draws legend keys as swatches,
 * for filled marks). Draw marks with `.al-c-chart__series--<tone>` on a group and
 * `var(--al-chart-series-color)` on the mark; measure labels with `measureLabel()`, never with
 * a guessed character width. Text never takes a series colour.
 */
import { nothing, PropertyValues, SVGTemplateResult, TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { html, literal, StaticValue, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALTable } from '../table/table';
import type { ALTableColumn, ALTableRow } from '../table/table.model';
import {
  axisNumberOptions,
  cssLength,
  dateFormat,
  invalidJson,
  jsonAttribute,
  measureText,
  numberFormat,
  pointTimeFormat,
  readNumber,
  readTime,
  reportInvalidJson,
  resolveLocale,
  warnOnce,
  watchTheme
} from './chart-format';
import { nearestIndex, SLOT_COUNT, stepDecimals } from './chart-scale';
import type { ALChartRow, ALChartSeries, ALChartXType } from './chart.model';
import baseStyles from './chart-element.scss';

export type { ALChartRow, ALChartSeries, ALChartXType } from './chart.model';

const HEADING_TAGS: Record<string, StaticValue> = {
  h2: literal`h2`,
  h3: literal`h3`,
  h4: literal`h4`,
  h5: literal`h5`,
  h6: literal`h6`
};

/** Properties that only move the crosshair; nothing else has to be laid out again. */
const INDICATOR_PROPERTIES = new Set(['activeIndex', 'isIndicatorShown']);

/** A series as the chart draws it: its values read, its colour resolved. */
export interface ALResolvedSeries {
  key: string;
  label: string;
  /** The colour class suffix: `slot-1` … `slot-8`, `muted`, or `signed` (coloured by sign). */
  tone: string;
  isSigned: boolean;
  /** One value per point, `null` for a gap. */
  values: Array<number | null>;
}

/** A point of a chart: a row over an x dimension, or one part of a whole. */
export interface ALChartPoint {
  /** The entry of `data` the point was read from. */
  row: ALChartRow;
  /** The x value as a number: epoch ms (time), the number (linear), the row's position (category). */
  x: number;
  /** The point as people read it: the x value written with `xFormat`, or the part's name. */
  label: string;
}

/** The plot geometry a chart computes for its current size. */
export interface ALChartGeometry {
  /**
   * Pixel position of each point along the axis the pointer and the keys move on, ascending:
   * x for most charts, y for bars laid out top to bottom. The crosshair snaps to these.
   */
  positions: number[];
  /** The plot rectangle inside the SVG, in pixels. */
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** One line of the crosshair readout and of the slider's spoken value. */
export interface ALReadoutRow {
  /** The colour of the key drawn before the value, or `''` for a row with no key (Open, High). */
  tone: string;
  label: string;
  value: string;
}

/** One entry of the legend. */
export interface ALLegendItem {
  tone: string;
  label: string;
  /** A figure written after the label, in tabular figures, such as a part's share. */
  detail?: string;
  /**
   * Keeps `detail` for assistive technology only, when the plot already prints it (a share
   * written inside its segment), so the legend repeats no number on screen.
   */
  isDetailHidden?: boolean;
  /** Keys this entry with a swatch (a filled mark) where the rest of the legend uses lines. */
  isSwatch?: boolean;
}

/**
 * The detail of a chart's point-change event: the point's position in the drawn order and its
 * entry of `data`, or -1 and null once the crosshair hides. A type, not an interface, so it is
 * a `dispatch()` detail object as it stands.
 */
export type ALPointChangeDetail = { index: number; row: ALChartRow | null };

/** What the table view shows. */
export interface ALChartTableModel {
  columns: ALTableColumn[];
  rows: ALTableRow[];
}

/** Spacing and type the geometry needs, read from the chart's own tokens at layout time. */
export interface ALChartMetrics {
  /** Space between an axis label and the plot, and between labels: `--al-semantic-space-xs`. */
  gap: number;
  /** Radius of an end or crosshair dot: `--al-semantic-space-2xs`. */
  dotRadius: number;
  /** Width of the surface ring around a dot, and of the surface gap between touching fills: `--al-semantic-border-width-md`. */
  ring: number;
  /** The thickest a bar, a candle body or a column may be drawn. */
  barSize: number;
  /** The rounding of a bar's data end and of a segment's corners: `--al-semantic-border-radius-xs`. */
  radius: number;
  /** The axis label font, as a CSS `font` string, its size and its line height in pixels. */
  font: string;
  fontSize: number;
  lineHeight: number;
}

/**
 * The frame of every Altitude chart. Not an element of its own: each chart extends it, most of
 * them through `ALChartElement`, so every chart is captioned, keyed, operated and read the same
 * way.
 *
 * What it owns, for every chart:
 * - **A figure.** `heading` and `description` render as the `<figcaption>` of a `<figure>`; the
 *   figure is named by the heading and described by the description. `headingTagName` makes the
 *   heading a real heading.
 * - **Values written one way.** `valueFormat` and `locale` write every value the chart shows,
 *   in the page's language unless `locale` says otherwise.
 * - **A legend** naming what each colour stands for.
 * - **A crosshair.** Pointer movement, and the arrow keys, Home, End, Page Up and Page Down on
 *   the focused plot, move to the nearest point and show a readout of its values. The plot is a
 *   `role="slider"` over the points whose `aria-valuetext` is that readout, so it is spoken as
 *   it moves.
 * - **A table view.** The "View as table" toggle replaces the plot with an `al-table` of every
 *   value, formatted as in the readout. It is the accessible equivalent of the picture and is
 *   always available, for everyone.
 * - **Width.** The chart is as wide as its container, re-measured on resize.
 * - **Motion.** The crosshair glides between points with the theme's hover duration, which is
 *   zero under `<al-theme motion="reduced">` and the OS reduced-motion setting.
 *
 * @slot actions - Controls for the chart, at the end of its header row: a range picker built
 *   from `al-button`s with `isPressed`, say. The "View as table" toggle always follows them.
 * @slot empty - Shown in place of the plot when there is nothing to draw. Defaults to "No data".
 *
 * @csspart caption - The `<figcaption>` holding the heading and description.
 * @csspart legend - The legend list.
 * @csspart plot - The plot box: the focusable slider that holds the SVG and the readout, or the empty state.
 * @csspart readout - The crosshair readout.
 *
 * @cssproperty --al-chart-surface - The colour behind the chart, drawn as a ring around dots and inside hollow marks (a candle that closed up), so marks stay legible where they meet. Defaults to `--al-semantic-color-background`, the card surface.
 */
export abstract class ALChartFrame extends ALElement {
  static get styles() {
    return [unsafeCSS(baseStyles.toString())];
  }

  private chartElementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALTable.el, ALTable]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private chartButtonEl = unsafeStatic(this.chartElementMap.get(ALButton.el));
  private chartTableEl = unsafeStatic(this.chartElementMap.get(ALTable.el));

  /**
   * How values are written, as a JSON attribute of `Intl.NumberFormat` options:
   * `{"style":"currency","currency":"USD"}`, `{"style":"percent"}`, `{"maximumFractionDigits":0}`.
   *
   * Used wherever the chart writes a value: its value axis and labels, the readout and the
   * table view. A value axis that reaches 10,000 switches to compact notation (10K, $2.5M)
   * unless you set `notation`; the readout and the table keep the full format.
   */
  @property({ type: Object, converter: jsonAttribute('valueFormat') })
  accessor valueFormat: Intl.NumberFormatOptions;

  /**
   * The BCP 47 locale numbers and dates are written in, such as "en-US" or "de-DE".
   *
   * Defaults to the nearest `lang` attribute above the chart (across shadow roots), then to the
   * browser's locale, so a page that sets `lang` needs nothing here.
   */
  @property()
  accessor locale: string;

  /**
   * The chart's title, shown first in its caption and used as its accessible name. Say what is
   * measured: "Stock movement", "Unrealized P/L by position".
   *
   * It renders as a styled paragraph unless `headingTagName` is set.
   */
  @property()
  accessor heading: string;

  /**
   * Renders `heading` as a heading element of this level, so the chart is listed in the page
   * outline and reachable by heading navigation. Pick the level the page's outline calls for.
   * Unset, the heading is a styled paragraph inside the caption.
   */
  @property()
  accessor headingTagName: 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

  /**
   * One line under the heading giving the unit, the period and the scope: "Units per week,
   * all warehouses". Part of the figure's caption, so it is read with the chart.
   */
  @property()
  accessor description: string;

  /**
   * Shows every value in a table in place of the plot. The "View as table" toggle sets it;
   * set it yourself to open a chart in its table view.
   */
  @property({ type: Boolean, reflect: true })
  accessor isTableVisible: boolean = false;

  /**
   * Width of the figure, in pixels, measured on resize.
   * @internal
   */
  @state()
  protected accessor chartWidth: number = 0;

  /**
   * Plot height, in pixels, resolved from the chart's height token.
   * @internal
   */
  @state()
  protected accessor chartHeight: number = 0;

  /**
   * The point under the crosshair, or -1 before one has been chosen.
   * @internal
   */
  @state()
  protected accessor activeIndex: number = -1;

  /**
   * Whether the crosshair and its readout are showing.
   * @internal
   */
  @state()
  protected accessor isIndicatorShown: boolean = false;

  /**
   * The points as the chart draws them, in the order the keys move through them.
   * @internal
   */
  protected points: ALChartPoint[] = [];

  /**
   * The plot geometry at the current size, or null before the chart has been measured.
   * @internal
   */
  protected geometry: ALChartGeometry | null = null;

  /**
   * Spacing and type read from the chart's tokens at layout time.
   * @internal
   */
  protected metrics: ALChartMetrics = {
    gap: 8,
    dotRadius: 4,
    ring: 2,
    barSize: 24,
    radius: 4,
    font: '12px sans-serif',
    fontSize: 12,
    lineHeight: 16
  };

  private resizeObserver?: ResizeObserver;
  private stopWatchingTheme?: () => void;
  private isPointerInside = false;
  private isFocused = false;

  /**
   * Dispatch the chart's own event when the crosshair moves to another point or hides:
   * `this.dispatch({ eventName: 'on<Tag>PointChange', detailObj: detail })`, with the name
   * written out, so the event is found wherever the library is read for its events.
   * @internal
   */
  protected abstract dispatchPointChange(detail: ALPointChangeDetail): void;

  /**
   * Read the chart's input into `points` (and whatever else the chart draws from), warning about
   * everything that cannot be drawn. Called before the first render and whenever one of
   * `dataPropertyNames()` changes.
   * @internal
   */
  protected abstract prepare(): void;

  /**
   * Lay the plot out at this size. Called whenever the data, the options or the size change.
   * @internal
   */
  protected abstract layout(width: number, height: number): ALChartGeometry;

  /**
   * The SVG content of the plot: axes, gridlines and marks.
   * @internal
   */
  protected abstract renderMarks(geometry: ALChartGeometry): SVGTemplateResult;

  /**
   * The SVG content that marks the active point: a crosshair for a line chart, a highlight for bars.
   * @internal
   */
  protected abstract renderIndicator(geometry: ALChartGeometry, index: number): SVGTemplateResult;

  /**
   * The rows of the readout and of the spoken value at a point.
   * @internal
   */
  protected abstract readoutRows(index: number): ALReadoutRow[];

  /**
   * The table view: its columns and one row per point.
   * @internal
   */
  protected abstract tableModel(): ALChartTableModel;

  /**
   * The properties whose change means the input must be read again (`prepare()`).
   * @internal
   */
  protected dataPropertyNames(): string[] {
    return ['valueFormat', 'locale'];
  }

  /**
   * The legend's entries. None by default.
   * @internal
   */
  protected legendItems(): ALLegendItem[] {
    return [];
  }

  /**
   * True to place the legend after the plot instead of before it.
   * @internal
   */
  protected get isLegendAfterPlot(): boolean {
    return false;
  }

  /**
   * Extra modifier classes for the figure.
   * @internal
   */
  protected chartClassNames(): Record<string, boolean> {
    return {};
  }

  /**
   * The figure's size classes. ALChartElement sets them from `size`.
   * @internal
   */
  protected sizeClassNames(): Record<string, boolean> {
    return {};
  }

  connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.observeSize();
    // Re-themed (mode, brand, density, contrast, shape): measure the tokens again and lay out.
    this.stopWatchingTheme = watchTheme(() => {
      const figure = this.renderRoot.querySelector('.al-c-chart') as HTMLElement | null;
      if (figure) this.measure(figure);
    });
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    this.stopWatchingTheme?.();
  }

  protected firstUpdated(): void {
    this.observeSize();
    // Labels are measured in the axis font. If a web font arrives after the first layout, lay
    // out again so the reserved label room matches the drawn text.
    document.fonts?.ready.then(
      () => this.requestUpdate(),
      (): void => undefined
    );
  }

  protected willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.hasUpdated || this.dataPropertyNames().some((name) => changed.has(name))) {
      this.prepare();
    }
    // An update with no changed property (a resize, a loaded font) must lay out again.
    const onlyIndicatorMoved =
      this.geometry !== null && changed.size > 0 && [...changed.keys()].every((key) => INDICATOR_PROPERTIES.has(String(key)));
    if (!onlyIndicatorMoved) {
      this.geometry =
        this.chartWidth > 0 && this.chartHeight > 0 && this.hasPlottableData ? this.layout(this.chartWidth, this.chartHeight) : null;
    }
    if (this.activeIndex >= this.points.length) this.activeIndex = this.points.length - 1;
  }

  /** True when there is anything to draw. */
  protected get hasPlottableData(): boolean {
    return this.points.length > 0;
  }

  /** The point the crosshair is on, or the last point before one has been chosen. */
  protected get currentIndex(): number {
    return this.activeIndex >= 0 && this.activeIndex < this.points.length ? this.activeIndex : this.points.length - 1;
  }

  /** The locale every formatter uses. */
  protected get resolvedLocale(): string | undefined {
    return resolveLocale(this, this.locale);
  }

  /** A value written with `valueFormat`. */
  protected formatValue(value: number): string {
    return numberFormat(this, this.resolvedLocale, this.valueFormat, 'valueFormat').format(value);
  }

  /** The accessible name: the heading, else the description. */
  protected get accessibleName(): string {
    return this.heading || this.description || '';
  }

  /** What the plot slider says for a point: "Nov 3: Received 1,875, Shipped 2,231". */
  protected valueText(index: number): string {
    const point = this.points[index];
    if (!point) return '';
    const rows = this.readoutRows(index)
      .map((r) => `${r.label} ${r.value}`)
      .join(', ');
    return `${point.label}: ${rows}`;
  }

  /** The point nearest a pixel x inside the plot. */
  protected indexAtX(x: number): number {
    return nearestIndex(this.geometry?.positions ?? [], x);
  }

  /** The point under a pointer at this pixel position inside the plot. By default, the nearest by x. */
  protected indexAt(x: number, _y: number): number {
    return this.indexAtX(x);
  }

  /**
   * Where the readout is anchored for a point: beside this pixel x, its top at this pixel y,
   * after x unless `isEnd` puts it before (by default, when x is past the middle of the chart).
   * By default beside the point's position, at the top of the plot.
   */
  protected readoutAnchor(geometry: ALChartGeometry, index: number): { x: number; y: number; isEnd?: boolean } | null {
    const x = geometry.positions[index];
    return x === undefined ? null : { x, y: geometry.top };
  }

  /**
   * `text` as drawn in `className`, shortened with an ellipsis to fit `maxWidth` pixels, or `''`
   * when not even one character and the ellipsis fit. For a label beside a mark (a bar's
   * category name); the readout and the table view always carry the full text.
   * @internal
   */
  protected fitLabel(text: string, maxWidth: number, className?: string): string {
    if (this.measureLabel(text, className) <= maxWidth) return text;
    let lo = 0;
    let hi = text.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (this.measureLabel(`${text.slice(0, mid).trimEnd()}…`, className) <= maxWidth) lo = mid;
      else hi = mid - 1;
    }
    return lo > 0 ? `${text.slice(0, lo).trimEnd()}…` : '';
  }

  /**
   * How many points an arrow key moves the crosshair, or null for a key the chart does not use.
   * Right and Up move to the next point, Left and Down to the previous one.
   */
  protected keyStep(key: string): number | null {
    switch (key) {
      case 'ArrowRight':
      case 'ArrowUp':
        return 1;
      case 'ArrowLeft':
      case 'ArrowDown':
        return -1;
      default:
        return null;
    }
  }

  private observeSize(): void {
    const figure = this.renderRoot.querySelector('.al-c-chart') as HTMLElement | null;
    if (!figure) return;
    if (typeof ResizeObserver === 'undefined') {
      this.measure(figure);
      return;
    }
    this.resizeObserver ??= new ResizeObserver(() => this.measure(figure));
    this.resizeObserver.disconnect();
    this.resizeObserver.observe(figure);
  }

  /**
   * The drawn width of a label, measured on a hidden SVG `<text>` carrying the label's own class,
   * so tabular figures and letter spacing count exactly as they will when drawn.
   * @internal
   */
  protected measureLabel(text: string, className: string = 'al-c-chart__tick'): number {
    const probe = this.renderRoot.querySelector('.al-c-chart__probe text') as SVGTextElement | null;
    if (!probe || typeof probe.getComputedTextLength !== 'function') {
      return measureText(text, this.metrics.font, this.metrics.fontSize);
    }
    probe.setAttribute('class', className);
    probe.textContent = text;
    return probe.getComputedTextLength();
  }

  /** Read the width, the plot height and the label metrics from the rendered figure. */
  private measure(figure: HTMLElement): void {
    const style = getComputedStyle(figure);
    const px = (name: string, fallback: number) => cssLength(style.getPropertyValue(name), figure) ?? fallback;
    const probe = this.renderRoot.querySelector('.al-c-chart__measure') as HTMLElement | null;
    if (probe) {
      const p = getComputedStyle(probe);
      const fontSize = parseFloat(p.fontSize) || 12;
      const lineHeight = parseFloat(p.lineHeight) || fontSize * 1.4;
      this.metrics = {
        gap: px('--al-chart-gap', 8),
        dotRadius: px('--al-chart-dot-radius', 4),
        ring: px('--al-chart-ring', 2),
        barSize: px('--al-chart-bar-size', 24),
        radius: px('--al-chart-radius', 4),
        font: `${p.fontStyle} ${p.fontWeight} ${p.fontSize} ${p.fontFamily}`,
        fontSize,
        lineHeight
      };
    }
    const width = figure.clientWidth;
    const height = px('--al-chart-plot-height', 240);
    if (Math.abs(width - this.chartWidth) >= 0.5 || height !== this.chartHeight) {
      this.chartWidth = width;
      this.chartHeight = height;
    } else {
      // Same box, possibly new metrics (density, a loaded font): lay out again.
      this.requestUpdate();
    }
  }

  /** Move the crosshair, or hide it, and tell listeners. */
  private setIndicator(index: number, isShown: boolean): void {
    if (index === this.activeIndex && isShown === this.isIndicatorShown) return;
    this.activeIndex = index;
    this.isIndicatorShown = isShown;
    const point = isShown ? this.points[index] : undefined;
    // Each chart dispatches and documents this event under its own name. Detail: the point's
    // position in the drawn order and its entry of `data`, or -1 and null once the crosshair hides.
    this.dispatchPointChange({ index: point ? index : -1, row: point ? point.row : null });
  }

  private handleKeydown(e: KeyboardEvent): void {
    const count = this.points.length;
    if (!count) return;
    const current = this.currentIndex;
    const page = Math.max(1, Math.round(count / 10));
    let next: number;
    switch (e.key) {
      // Page Up and Page Down jump the way Arrow Up and Arrow Down step, so a chart that turns
      // the arrows round (rows top to bottom) turns the page keys round with them.
      case 'PageUp':
        next = current + page * Math.sign(this.keyStep('ArrowUp') ?? 1);
        break;
      case 'PageDown':
        next = current + page * Math.sign(this.keyStep('ArrowDown') ?? -1);
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      case 'Escape':
        // Consumed only while the readout is up, so a chart inside a dialog does not close the
        // dialog on the Escape that dismisses its readout; the next Escape reaches the dialog.
        if (this.isIndicatorShown) {
          e.preventDefault();
          e.stopPropagation();
          this.setIndicator(current, false);
        }
        return;
      default: {
        const step = this.keyStep(e.key);
        if (step === null) return;
        next = current + step;
      }
    }
    e.preventDefault();
    this.setIndicator(Math.min(Math.max(next, 0), count - 1), true);
  }

  private handlePointer(e: PointerEvent): void {
    if (!this.geometry) return;
    this.isPointerInside = true;
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const index = this.indexAt(e.clientX - box.left, e.clientY - box.top);
    if (index >= 0) this.setIndicator(index, true);
  }

  private handlePointerLeave(e: PointerEvent): void {
    this.isPointerInside = false;
    // A lifted finger leaves the readout up until focus moves on; a mouse leaving hides it.
    if (e.pointerType === 'touch' || this.isFocused) return;
    this.setIndicator(this.activeIndex, false);
  }

  private handleFocus(): void {
    this.isFocused = true;
    this.setIndicator(this.currentIndex, true);
  }

  private handleBlur(): void {
    this.isFocused = false;
    if (!this.isPointerInside) this.setIndicator(this.activeIndex, false);
  }

  private toggleTable(): void {
    this.setIndicator(this.activeIndex, false);
    this.isTableVisible = !this.isTableVisible;
  }

  private renderCaption() {
    if (!this.heading && !this.description) return nothing;
    const tag = this.headingTagName ? HEADING_TAGS[this.headingTagName] : undefined;
    const heading = this.heading
      ? tag
        ? html`<${tag} class="al-c-chart__heading" id="heading">${this.heading}</${tag}>`
        : html`<p class="al-c-chart__heading" id="heading">${this.heading}</p>`
      : nothing;
    return html`
      <figcaption class="al-c-chart__caption" part="caption">
        ${heading} ${this.description ? html`<p class="al-c-chart__description" id="description">${this.description}</p>` : nothing}
      </figcaption>
    `;
  }

  private renderLegend(items: ALLegendItem[]) {
    return html`
      <ul class="al-c-chart__legend" part="legend">
        ${items.map(
          (item) => html`
            <li class="al-c-chart__legend-item">
              <span
                class="al-c-chart__key al-c-chart__series--${item.tone} ${item.isSwatch ? 'al-c-chart__key--swatch' : ''}"
                aria-hidden="true"
              ></span>${item.label}${item.detail
                ? html`<span class="al-c-chart__legend-detail ${item.isDetailHidden ? 'al-c-chart__legend-detail--hidden' : ''}"
                    >${` ${item.detail}`}</span
                  >`
                : nothing}
            </li>
          `
        )}
      </ul>
    `;
  }

  private renderReadout(geometry: ALChartGeometry, index: number) {
    const point = this.points[index];
    const anchor = this.readoutAnchor(geometry, index);
    if (!point || !anchor) return nothing;
    const rows = this.readoutRows(index);
    const hasKeys = rows.some((row) => row.tone);
    const isEnd = anchor.isEnd ?? anchor.x > this.chartWidth / 2;
    return html`
      <div
        class="al-c-chart__readout ${isEnd ? 'al-c-chart__readout--end' : ''} ${hasKeys ? '' : 'al-c-chart__readout--keyless'}"
        part="readout"
        aria-hidden="true"
        style=${styleMap({ '--al-chart-readout-x': `${anchor.x}px`, '--al-chart-readout-y': `${anchor.y}px` })}
      >
        <span class="al-c-chart__readout-label">${point.label}</span>
        ${rows.map(
          (row) => html`
            ${hasKeys ? html`<span class="al-c-chart__key ${row.tone ? `al-c-chart__series--${row.tone}` : ''}"></span>` : nothing}
            <span class="al-c-chart__readout-value">${row.value}</span>
            <span class="al-c-chart__readout-name">${row.label}</span>
          `
        )}
      </div>
    `;
  }

  private renderPlot() {
    const geometry = this.geometry;
    const index = this.currentIndex;
    const isShown = this.isIndicatorShown && geometry !== null && index >= 0;
    const width = this.chartWidth;
    const height = this.chartHeight;
    return html`
      <div
        class="al-c-chart__plot"
        part="plot"
        role="slider"
        tabindex="0"
        aria-label=${this.accessibleName || 'Chart'}
        aria-valuemin="1"
        aria-valuemax=${this.points.length}
        aria-valuenow=${index + 1}
        aria-valuetext=${this.valueText(index)}
        @keydown=${this.handleKeydown}
        @pointerdown=${this.handlePointer}
        @pointermove=${this.handlePointer}
        @pointerleave=${this.handlePointerLeave}
        @focus=${this.handleFocus}
        @blur=${this.handleBlur}
      >
        ${geometry
          ? html`
              <svg
                class="al-c-chart__svg"
                width=${width}
                height=${height}
                viewBox="0 0 ${width} ${height}"
                aria-hidden="true"
                focusable="false"
              >
                ${this.renderMarks(geometry)} ${isShown ? this.renderIndicator(geometry, index) : nothing}
              </svg>
            `
          : nothing}
        ${isShown ? this.renderReadout(geometry!, index) : nothing}
      </div>
    `;
  }

  private renderTable() {
    const { columns, rows } = this.tableModel();
    return html`
      <div class="al-c-chart__table">
        <${this.chartTableEl}
          class="al-c-chart__table-view"
          caption=${this.accessibleName || 'Chart data'}
          hideCaption
          rowKey="__row"
          .columns=${columns}
          .data=${rows}
        ></${this.chartTableEl}>
      </div>
    `;
  }

  render() {
    const hasData = this.hasPlottableData;
    const componentClassNames = this.componentClassNames('al-c-chart', {
      ...this.sizeClassNames(),
      ...this.chartClassNames()
    });
    const legend = hasData && !this.isTableVisible ? this.legendItems() : [];

    return html`
      <figure
        class="${componentClassNames}"
        aria-labelledby=${this.heading ? 'heading' : this.description ? 'description' : nothing}
        aria-describedby=${this.heading && this.description ? 'description' : nothing}
      >
        ${this.renderCaption()}
        <div class="al-c-chart__toolbar">
          <slot name="actions"></slot>
          ${hasData
            ? html`
                <${this.chartButtonEl}
                  class="al-c-chart__table-toggle"
                  size="sm"
                  variant="tertiary"
                  label="View as table"
                  .isPressed=${this.isTableVisible}
                  @click=${this.toggleTable}
                >View as table</${this.chartButtonEl}>
              `
            : nothing}
        </div>
        ${legend.length && !this.isLegendAfterPlot ? this.renderLegend(legend) : nothing}
        ${!hasData
          ? html`<div class="al-c-chart__plot al-c-chart__plot--empty" part="plot"><slot name="empty">No data</slot></div>`
          : this.isTableVisible
            ? this.renderTable()
            : this.renderPlot()}
        ${legend.length && this.isLegendAfterPlot ? this.renderLegend(legend) : nothing}
        <span class="al-c-chart__measure" aria-hidden="true"></span>
        <svg class="al-c-chart__probe" aria-hidden="true" focusable="false"><text></text></svg>
      </figure>
    ` as TemplateResult<1>;
  }
}

/**
 * The base of the charts that plot rows over an x dimension: `al-line-chart`, `al-bar-chart`
 * and `al-candlestick-chart`. Not an element of its own. It adds to `ALChartFrame`:
 *
 * - **Data.** `data` (rows) and `series` (what to plot from each row) as JSON attributes or JS
 *   arrays, an x dimension read by `xKey` and `xType`, and Intl formatting through
 *   `valueFormat`, `xFormat` and `locale`. Unreadable input is warned about by name and drawn as
 *   a gap or the empty state, never as a plausible wrong picture.
 * - **Colour from tokens.** Series take `--al-semantic-color-data-viz-categorical-1` to `-8` in
 *   order, `isMuted` takes the muted colour and `isSigned` the positive and negative colours.
 *   Text never takes a series colour.
 * - **A legend** whenever two or more series are drawn. One series needs none: the heading names it.
 * - **Size.** `size` sets the plot height from `--al-semantic-size-height-chart-sm|md|lg`. The
 *   height includes the axes.
 */
export abstract class ALChartElement extends ALChartFrame {
  /**
   * The rows to plot, as a JSON attribute or a JS array of objects. Each row holds its x value
   * under `xKey` and one value per series under that series' `key`:
   * `[{"week":"2026-11-03","inbound":1875,"outbound":2231}]`.
   *
   * Values are numbers, and a numeric string ("2140") is read as one. `null`, a missing key or
   * any other value is a gap in that series, never a zero. A row with no readable x value is
   * skipped, and the console says which.
   */
  @property({ type: Array, converter: jsonAttribute('data') })
  accessor data: Array<ALChartRow>;

  /**
   * What to plot from each row, in legend order, as a JSON attribute or a JS array:
   * `[{"key":"inbound","label":"Received"},{"key":"outbound","label":"Shipped"}]`.
   *
   * Each entry is `{ key, label, colorSlot?, isMuted?, isSigned? }`. `key` is read off every
   * row; `label` names the series in the legend, the readout and the table. Series take
   * categorical colour slots 1 to 8 in order; `colorSlot` pins a series to one, so it keeps
   * its colour when others are filtered out. `isMuted` draws a comparison, target or "Other"
   * series in the muted colour. `isSigned` colours a series by sign around zero and writes its
   * values with a sign. A ninth unpinned series is drawn muted with a warning: fold the tail
   * into "Other" or split the chart.
   */
  @property({ type: Array, converter: jsonAttribute('series') })
  accessor series: Array<ALChartSeries>;

  /**
   * The row property that holds each row's x value. Defaults to "x".
   */
  @property()
  accessor xKey: string = 'x';

  /**
   * How the x values are read and spaced.
   * - **category** (default) labels in data order, evenly spaced: "Q1", "North", "Electronics"
   * - **time** dates or instants, spaced by elapsed time and sorted: ISO 8601 strings or epoch
   *   milliseconds. A date-only string ("2026-11-03") is that calendar day in the reader's time zone.
   * - **linear** numbers, spaced proportionally and sorted
   */
  @property()
  accessor xType: 'category' | 'time' | 'linear' = 'category';

  /**
   * The name of the x dimension, such as "Week" or "Month". It heads the first column of the
   * table view. Defaults to `xKey` with a capital letter.
   */
  @property()
  accessor xLabel: string;

  /**
   * How x values are written, as a JSON attribute: `Intl.DateTimeFormat` options for
   * `xType="time"` (`{"month":"short","day":"numeric"}`), `Intl.NumberFormat` options for
   * `xType="linear"`. Ignored for categories, which are shown as written.
   *
   * Without it, time labels follow the resolution of the data, so every point has its own label:
   * the year for yearly points ("2026"), the month for monthly points ("Nov 2026"), the day for
   * daily points ("Nov 3", with the year when the data crosses one), and the time of day
   * otherwise ("2:30 PM", with the day when the data crosses one).
   */
  @property({ type: Object, converter: jsonAttribute('xFormat') })
  accessor xFormat: Intl.DateTimeFormatOptions | Intl.NumberFormatOptions;

  /**
   * The plot height, axes included; the heading, legend and table sit outside it.
   * - **sm** 160px (`--al-semantic-size-height-chart-sm`), for a chart in a narrow column
   * - **md** (default) 240px (`--al-semantic-size-height-chart-md`)
   * - **lg** 360px (`--al-semantic-size-height-chart-lg`), for the main chart of a view
   */
  @property()
  accessor size: 'sm' | 'md' | 'lg' = 'md';

  /**
   * The lowest value the value axis shows. Without it the axis is fitted to the data and
   * rounded to a clean number. Set the same `valueMin` and `valueMax` on charts that are
   * compared side by side, so equal heights mean equal values.
   */
  @property({ type: Number })
  accessor valueMin: number;

  /**
   * The highest value the value axis shows. Without it the axis is fitted to the data and
   * rounded to a clean number.
   */
  @property({ type: Number })
  accessor valueMax: number;

  /**
   * The series as the chart draws them.
   * @internal
   */
  protected resolvedSeries: ALResolvedSeries[] = [];

  /** @internal */
  protected dataPropertyNames(): string[] {
    return [...super.dataPropertyNames(), 'data', 'series', 'xKey', 'xType', 'xFormat'];
  }

  /**
   * Whether the chart needs `series` to draw anything. A chart that draws its own marks from
   * named row keys (open, high, low, close) and takes series only as extras says false.
   * @internal
   */
  protected get isSeriesRequired(): boolean {
    return true;
  }

  /** True when at least one series has at least one value to draw. */
  protected get hasPlottableData(): boolean {
    return this.points.length > 0 && this.resolvedSeries.some((s) => s.values.some((v) => v !== null));
  }

  /** The accessible name: the heading, else the description, else the series names. */
  protected get accessibleName(): string {
    return super.accessibleName || this.resolvedSeries.map((s) => s.label).join(', ');
  }

  /** @internal */
  protected sizeClassNames(): Record<string, boolean> {
    const size = this.size === 'sm' || this.size === 'lg' ? this.size : 'md';
    return { 'al-c-chart--sm': size === 'sm', 'al-c-chart--md': size === 'md', 'al-c-chart--lg': size === 'lg' };
  }

  /**
   * Read `data` and `series` into points and resolved series, warning about everything that
   * cannot be drawn.
   * @internal
   */
  protected prepare(): void {
    for (const value of [this.data, this.series, this.valueFormat, this.xFormat]) reportInvalidJson(this, value);

    const rows: ALChartRow[] = Array.isArray(this.data) ? this.data.filter((row) => row !== null && typeof row === 'object') : [];
    if (Array.isArray(this.data) && rows.length !== this.data.length) {
      warnOnce(this, 'Some entries of data are not objects and were skipped.');
    }

    const xType: ALChartXType = this.xType === 'time' || this.xType === 'linear' ? this.xType : 'category';
    const key = this.xKey || 'x';
    let skipped = 0;
    const read: Array<{ row: ALChartRow; x: number }> = [];
    rows.forEach((row) => {
      const raw = row[key];
      const x = xType === 'time' ? readTime(raw) : xType === 'linear' ? readNumber(raw) : raw === undefined || raw === null ? null : read.length;
      if (x === null) skipped += 1;
      else read.push({ row, x });
    });
    if (skipped) {
      const kind = xType === 'time' ? 'a date or time' : xType === 'linear' ? 'a number' : 'a value';
      warnOnce(this, `${skipped} of ${rows.length} rows have no ${kind} under xKey "${key}" and were skipped.`);
    }
    if (xType !== 'category') read.sort((a, b) => a.x - b.x);

    const label = this.xLabeller(xType, read);
    this.points = read.map(({ row, x }) => ({ row, x, label: label(row[key], x) }));
    this.resolvedSeries = this.resolveSeries();
  }

  /** How x values are written, by type. */
  private xLabeller(xType: ALChartXType, read: Array<{ x: number }>): (raw: unknown, x: number) => string {
    if (xType === 'time') {
      // An xFormat that did not parse holds the invalid-JSON marker, which is not nullish; it
      // was reported as ignored, so it falls back to the default like no xFormat at all.
      const custom = this.xFormat && typeof this.xFormat === 'object' && !invalidJson(this.xFormat);
      const options = custom ? (this.xFormat as Intl.DateTimeFormatOptions) : pointTimeFormat(read.map((r) => r.x));
      const format = dateFormat(this, this.resolvedLocale, options, 'xFormat');
      return (_raw, x) => format.format(x);
    }
    if (xType === 'linear') {
      const format = numberFormat(this, this.resolvedLocale, this.xFormat as Intl.NumberFormatOptions, 'xFormat');
      return (_raw, x) => format.format(x);
    }
    return (raw) => String(raw);
  }

  /** Read each series' values and give it its colour. */
  private resolveSeries(): ALResolvedSeries[] {
    if (!Array.isArray(this.series)) {
      if (this.series !== undefined && this.series !== null && !invalidJson(this.series)) {
        warnOnce(this, 'series must be an array of { key, label } objects.');
      } else if (this.isSeriesRequired && this.series === undefined && Array.isArray(this.data) && this.data.length) {
        warnOnce(this, 'Set series to say which values to plot, such as [{"key":"value","label":"Value"}].');
      }
      return [];
    }
    const entries = this.series.filter((s): s is ALChartSeries => !!s && typeof s === 'object' && typeof s.key === 'string');
    if (entries.length !== this.series.length) warnOnce(this, 'Series entries without a string key were skipped.');

    const pinned = new Set<number>();
    for (const s of entries) {
      if (s.colorSlot === undefined || s.isMuted || s.isSigned) continue;
      if (Number.isInteger(s.colorSlot) && s.colorSlot >= 1 && s.colorSlot <= SLOT_COUNT) {
        if (pinned.has(s.colorSlot)) warnOnce(this, `Two series are pinned to colorSlot ${s.colorSlot}.`);
        pinned.add(s.colorSlot);
      } else {
        warnOnce(this, `colorSlot must be a whole number from 1 to ${SLOT_COUNT}; ${String(s.colorSlot)} was ignored.`);
      }
    }

    let next = 1;
    let overflow = 0;
    return entries.map((s) => {
      let tone: string;
      if (s.isSigned) tone = 'signed';
      else if (s.isMuted) tone = 'muted';
      else if (Number.isInteger(s.colorSlot) && s.colorSlot! >= 1 && s.colorSlot! <= SLOT_COUNT) tone = `slot-${s.colorSlot}`;
      else {
        while (pinned.has(next)) next += 1;
        if (next > SLOT_COUNT) {
          tone = 'muted';
          overflow += 1;
        } else {
          tone = `slot-${next}`;
          pinned.add(next);
        }
      }
      if (overflow === 1 && tone === 'muted' && !s.isMuted) {
        warnOnce(
          this,
          `More than ${SLOT_COUNT} series need a colour; the extra series are drawn muted. Fold them into "Other" or split the chart.`
        );
      }

      let unreadable = 0;
      const values = this.points.map((p) => {
        const raw = p.row[s.key];
        const v = readNumber(raw);
        if (v === null && raw !== null && raw !== undefined) unreadable += 1;
        return v;
      });
      if (unreadable) warnOnce(this, `${unreadable} values of series "${s.key}" are not numbers and are drawn as gaps.`);
      if (this.points.length && values.every((v) => v === null)) {
        warnOnce(this, `No row has a number under series key "${s.key}".`);
      }
      const hasLabel = typeof s.label === 'string' && s.label !== '';
      if (!hasLabel) warnOnce(this, `Series "${s.key}" has no label, so its key is shown in the legend, readout and table.`);
      return { key: s.key, label: hasLabel ? s.label : s.key, tone, isSigned: !!s.isSigned, values };
    });
  }

  /** The tone a value of this series is drawn in: its slot, or positive/negative for a signed series. */
  protected toneOf(series: ALResolvedSeries, value: number | null): string {
    if (!series.isSigned) return series.tone;
    return value !== null && value < 0 ? 'negative' : 'positive';
  }

  /**
   * A value of this series written with `valueFormat`. A signed series is written with its sign
   * (+1,240, −380) unless `valueFormat` sets `signDisplay` itself.
   */
  protected formatSeriesValue(series: ALResolvedSeries, value: number): string {
    if (!series.isSigned) return this.formatValue(value);
    const options = this.valueFormat && typeof this.valueFormat === 'object' && !invalidJson(this.valueFormat) ? this.valueFormat : {};
    const signed = { ...options, signDisplay: options.signDisplay ?? 'exceptZero' } as Intl.NumberFormatOptions;
    return numberFormat(this, this.resolvedLocale, signed, 'valueFormat').format(value);
  }

  /** @internal */
  protected legendItems(): ALLegendItem[] {
    return this.resolvedSeries.length >= 2 ? this.resolvedSeries.map((s) => ({ tone: s.tone, label: s.label })) : [];
  }

  /** The rows of the readout and of the spoken value at a point: every series. */
  protected readoutRows(index: number): ALReadoutRow[] {
    return this.resolvedSeries.map((s) => {
      const v = s.values[index] ?? null;
      return { tone: this.toneOf(s, v), label: s.label, value: v === null ? 'No data' : this.formatSeriesValue(s, v) };
    });
  }

  /** The table view: the x column, then one column per series. */
  protected tableModel(): ALChartTableModel {
    const columns: ALTableColumn[] = [
      { key: '__x', label: this.xColumnLabel },
      ...this.resolvedSeries.map((s, i) => ({ key: `__s${i}`, label: s.label, align: 'end' as const }))
    ];
    const rows = this.points.map((point, r) => {
      const row: ALTableRow = { __row: String(r), __x: point.label };
      this.resolvedSeries.forEach((s, i) => {
        const v = s.values[r];
        row[`__s${i}`] = v === null ? '' : this.formatSeriesValue(s, v);
      });
      return row;
    });
    return { columns, rows };
  }

  /** The table view's first column header: `xLabel`, else `xKey` with a capital letter. */
  protected get xColumnLabel(): string {
    return this.xLabel || (this.xKey ? this.xKey.charAt(0).toUpperCase() + this.xKey.slice(1) : 'X');
  }

  /**
   * Value-axis labels: compact once the axis reaches 10,000, no trailing zeros the ticks do not
   * need, enough decimals that no two ticks read the same (counted in the compact unit on a
   * compact axis, and the full number when no count of decimals is enough), and one decimal
   * count for the whole axis ("$1.8M, $2.0M", not "$1.8M, $2M"). Written with `valueFormat`, or
   * with `format` for an axis of another measure (volume), whose attribute `attribute` names in
   * warnings.
   */
  protected axisLabels(
    ticks: number[],
    step: number,
    maxAbs: number,
    format: Intl.NumberFormatOptions | undefined = this.valueFormat,
    attribute: string = 'valueFormat'
  ): string[] {
    const locale = this.resolvedLocale;
    const write = (options: Intl.NumberFormatOptions) => {
      const formatter = numberFormat(this, locale, options, attribute);
      return { formatter, labels: ticks.map((t) => formatter.format(t)) };
    };
    const isDistinct = (list: string[]) => new Set(list).size === list.length;
    // The first count of decimals at which no two ticks read the same. On a compact axis the
    // decimals count in the compact unit, not in the step: ticks 100 apart on a $2.3M axis need
    // "$2.3123M", four decimals, where the step itself needs none. So try counts upward.
    const distinct = (base: Intl.NumberFormatOptions) => {
      let options: Intl.NumberFormatOptions = { ...base, minimumFractionDigits: 0 };
      let written = write(options);
      if (isDistinct(written.labels)) return { options, ...written };
      const from = Math.max(stepDecimals(step), 1);
      for (let digits = from; digits <= Math.min(20, from + 15); digits += 1) {
        options = { ...base, minimumFractionDigits: 0, maximumFractionDigits: digits };
        written = write(options);
        if (isDistinct(written.labels)) break;
      }
      return { options, ...written };
    };
    // Fallbacks, in order, for when no count of decimals tells the ticks apart: without a
    // significant-digit cap (which overrides fraction digits), then without the compact notation
    // the chart chose (never one the consumer chose), then without both.
    const withoutSignificant = (o: Intl.NumberFormatOptions) => {
      const { maximumSignificantDigits, minimumSignificantDigits, ...rest } = o;
      return maximumSignificantDigits === undefined && minimumSignificantDigits === undefined ? o : rest;
    };
    const chosen = axisNumberOptions(format, maxAbs);
    const standard = axisNumberOptions(format, 0);
    const candidates = [...new Set([chosen, withoutSignificant(chosen), standard, withoutSignificant(standard)])];
    let { options, formatter, labels } = distinct(candidates[0]);
    for (const base of candidates.slice(1)) {
      if (isDistinct(labels)) break;
      ({ options, formatter, labels } = distinct(base));
    }
    const fraction = (t: number) =>
      formatter
        .formatToParts(t)
        .filter((part) => part.type === 'fraction')
        .reduce((n, part) => n + part.value.length, 0);
    const digits = Math.max(0, ...ticks.map(fraction));
    if (digits > 0) ({ labels } = write({ ...options, minimumFractionDigits: digits, maximumFractionDigits: digits }));
    return labels;
  }
}
