import { nothing, svg, SVGTemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import {
  ALChartElement,
  ALChartGeometry,
  ALChartTableModel,
  ALLegendItem,
  ALPointChangeDetail,
  ALReadoutRow
} from '../chart/chart-element';
import { invalidJson, jsonAttribute, numberFormat, readNumber, reportInvalidJson, warnOnce } from '../chart/chart-format';
import { barPath, clampCentre, fittedDomain, linearScale, linePath, niceDomain, thinLabels } from '../chart/chart-scale';
import type { ALChartRow, ALChartSeries } from '../chart/chart.model';
import styles from './candlestick-chart.scss';

export type { ALChartRow, ALChartSeries, ALChartXType } from '../chart/chart-element';

/** The share of each band a candle body may take; the rest is air between candles. */
const BAND_FILL = 0.7;

/** The share of the plot (below the time labels) the volume pane takes. */
const VOLUME_SHARE = 0.25;

/** One bar of prices, read from a row. */
interface ALCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  /** Traded volume, or null when the row has none. */
  volume: number | null;
}

interface ALCandleMark {
  x: number;
  isUp: boolean;
  wickTop: number;
  wickBottom: number;
  bodyTop: number;
  bodyBottom: number;
  volumeTop: number | null;
}

interface ALCandlestickGeometry extends ALChartGeometry {
  band: number;
  body: number;
  candles: Array<ALCandleMark | null>;
  priceTicks: Array<{ y: number; label: string }>;
  volumeTicks: Array<{ y: number; label: string }>;
  xTicks: Array<{ x: number; label: string }>;
  /** Bottom of the price pane. */
  priceBottom: number;
  /** The volume pane, or null without one. */
  volume: { top: number; bottom: number } | null;
  overlays: Array<{ tone: string; path: string }>;
}

/**
 * A candlestick chart: the open, high, low and close of a price in each period, with the
 * traded volume in a pane of its own below. Use it for an instrument's price through the day or
 * over months, where the range and direction of each period matter, not only where it closed.
 *
 * Give it `data`: one row per period with its time under `xKey` (default "time") and its prices
 * under `openKey`, `highKey`, `lowKey` and `closeKey` (default "open", "high", "low", "close"),
 * as a JSON attribute or a JS array. Each period takes one equal band, in time order, so a
 * market's closed hours and weekends leave no gaps. A period that closed at or above its open
 * is drawn hollow, outlined in the positive colour; one that closed below its open is filled in
 * the negative colour, so the shape carries the direction as well as the hue. Prices are written
 * with `valueFormat` and times with `xFormat` (Intl options) in the page's language.
 * `hasVolume` adds the volume pane, read from `volumeKey` (default "volume") and written with
 * `volumeFormat`; it has its own axis, never a second axis on the price pane. `series` draws
 * lines over the candles on the price axis, such as moving averages.
 *
 * Every chart carries the same furniture: a caption from `heading` and `description`, a legend
 * for the volume pane and any lines drawn over the candles, a highlight with a readout of the
 * period under the pointer or the keys, an `actions` slot for a range picker, and a "View as
 * table" toggle that shows every period in an `al-table`.
 *
 * When not to use it:
 * - A single price or value over time, where only the close matters: use `al-line-chart`.
 * - A price beside a number, in a watchlist row or a KPI tile: use `al-sparkline`.
 * - The last price and its change on their own: use `al-stat` with `al-delta`.
 *
 * Accessibility: the chart is a `<figure>` named by `heading` and described by `description`,
 * both shown in its caption. The plot is a focusable `role="slider"` over the periods: the
 * arrow keys, Home, End, Page Up and Page Down move the highlight, and its `aria-valuetext`
 * reads the period's open, high, low, close, change and volume ("9:30 AM: Open $187.11, High
 * $188.02, Low $186.90, Close $187.84, Change +$0.73 (+0.39%), Volume 6.12M") as it moves.
 * Direction never rests on colour: up periods are hollow and down periods filled, and the
 * readout and the table view state the change with its sign. The words Open, High, Low, Close,
 * Change and Volume in the readout and the table are English.
 *
 * @summary Candlestick chart of open, high, low and close per period, with a volume pane and overlay lines, keyboard readout and a table view.
 *
 * @event onCandlestickChartPointChange - Fired when the highlight moves to another period, by
 *   pointer or keyboard, and when it hides. Detail: `{ index, row }`, the period's position in
 *   time order and its entry of `data`, or `-1` and `null` once it hides.
 */
export class ALCandlestickChart extends ALChartElement {
  static el = 'al-candlestick-chart';

  static get styles() {
    return [...super.styles, unsafeCSS(styles.toString())];
  }

  /**
   * The row property that holds each period's time. Defaults to "time".
   */
  @property()
  accessor xKey: string = 'time';

  /**
   * How the period values under `xKey` are read and ordered. Each period takes one equal band,
   * whatever the type.
   * - **time** (default) dates or instants, sorted and written with `xFormat`: ISO 8601 strings
   *   or epoch milliseconds. A date-only string ("2026-11-03") is that calendar day in the
   *   reader's time zone.
   * - **category** shown as written, in data order: "Mon", "Week 1"
   * - **linear** numbers, sorted and written with `xFormat`
   */
  @property()
  accessor xType: 'category' | 'time' | 'linear' = 'time';

  /**
   * Lines drawn over the candles on the price axis, such as moving averages or VWAP, as a JSON
   * attribute or a JS array: `[{"key":"sma20","label":"20-period average"}]`. Optional.
   *
   * Each entry is `{ key, label, colorSlot?, isMuted? }`, read off every row like a line
   * chart's series and named in the legend, the readout and the table. They take categorical
   * colour slots 1 to 8 in order.
   */
  @property({ type: Array, converter: jsonAttribute('series') })
  accessor series: Array<ALChartSeries>;

  /** The row property that holds each period's opening price. Defaults to "open". */
  @property()
  accessor openKey: string = 'open';

  /** The row property that holds each period's highest price. Defaults to "high". */
  @property()
  accessor highKey: string = 'high';

  /** The row property that holds each period's lowest price. Defaults to "low". */
  @property()
  accessor lowKey: string = 'low';

  /** The row property that holds each period's closing price. Defaults to "close". */
  @property()
  accessor closeKey: string = 'close';

  /** The row property that holds each period's traded volume. Defaults to "volume". */
  @property()
  accessor volumeKey: string = 'volume';

  /**
   * Adds the volume pane below the prices: one muted bar per period, on an axis of its own
   * that starts at zero. The prices keep their axis; volume never shares it.
   */
  @property({ type: Boolean })
  accessor hasVolume: boolean = false;

  /**
   * How volumes are written, as a JSON attribute of `Intl.NumberFormat` options, such as
   * `{"notation":"compact"}`. Used by the volume axis, the readout and the table view. The
   * volume axis goes compact on its own once it reaches 10,000.
   */
  @property({ type: Object, converter: jsonAttribute('volumeFormat') })
  accessor volumeFormat: Intl.NumberFormatOptions;

  /**
   * Each period's prices, or null when the row cannot be drawn as a candle.
   * @internal
   */
  private candles: Array<ALCandle | null> = [];

  /** @internal */
  protected dispatchPointChange(detail: ALPointChangeDetail): void {
    this.dispatch({ eventName: 'onCandlestickChartPointChange', detailObj: detail });
  }

  /** @internal */
  protected get isSeriesRequired(): boolean {
    return false;
  }

  /** @internal */
  protected dataPropertyNames(): string[] {
    return [...super.dataPropertyNames(), 'openKey', 'highKey', 'lowKey', 'closeKey', 'volumeKey', 'volumeFormat'];
  }

  /** @internal */
  protected chartClassNames(): Record<string, boolean> {
    return { 'al-c-candlestick-chart': true };
  }

  /** True when the volume pane is asked for and some period has a volume to draw. */
  private get isVolumeDrawn(): boolean {
    return this.hasVolume === true && this.candles.some((c) => c !== null && c.volume !== null);
  }

  /** @internal */
  protected prepare(): void {
    super.prepare();
    reportInvalidJson(this, this.volumeFormat);
    const keys = { open: this.openKey || 'open', high: this.highKey || 'high', low: this.lowKey || 'low', close: this.closeKey || 'close' };
    let unreadable = 0;
    let inverted = 0;
    this.candles = this.points.map(({ row }) => {
      const read = (key: string) => readNumber((row as ALChartRow)[key]);
      const open = read(keys.open);
      const high = read(keys.high);
      const low = read(keys.low);
      const close = read(keys.close);
      if (open === null || high === null || low === null || close === null) {
        unreadable += 1;
        return null;
      }
      if (high < Math.max(open, close) || low > Math.min(open, close)) inverted += 1;
      return { open, high: Math.max(high, open, close), low: Math.min(low, open, close), close, volume: read(this.volumeKey || 'volume') };
    });
    if (unreadable) {
      warnOnce(
        this,
        `${unreadable} of ${this.points.length} rows lack a number under ${keys.open}, ${keys.high}, ${keys.low} or ${keys.close} and are drawn as gaps.`
      );
    }
    if (inverted) {
      warnOnce(this, `${inverted} rows have a high below their open or close, or a low above them; the candle is stretched to cover all four.`);
    }
    if (this.hasVolume === true && this.points.length && !this.candles.some((c) => c !== null && c.volume !== null)) {
      warnOnce(this, `hasVolume is set but no row has a number under volumeKey "${this.volumeKey || 'volume'}", so no volume pane is drawn.`);
    }
  }

  /** True when at least one period can be drawn as a candle. */
  protected get hasPlottableData(): boolean {
    return this.points.length > 0 && this.candles.some((c) => c !== null);
  }

  /** @internal */
  protected legendItems(): ALLegendItem[] {
    const items: ALLegendItem[] = this.resolvedSeries.map((s) => ({ tone: s.tone, label: s.label }));
    if (this.isVolumeDrawn) items.push({ tone: 'muted', label: 'Volume', isSwatch: true });
    return items;
  }

  /** A price change written with its sign, and its percentage of the open: "+$0.73 (+0.39%)". */
  private formatChange(candle: ALCandle): string {
    const locale = this.resolvedLocale;
    const options = this.valueFormat && typeof this.valueFormat === 'object' && !invalidJson(this.valueFormat) ? this.valueFormat : {};
    const change = candle.close - candle.open;
    const signed = numberFormat(this, locale, { ...options, signDisplay: 'exceptZero' }, 'valueFormat').format(change);
    if (candle.open === 0) return signed;
    const percent = numberFormat(this, locale, { style: 'percent', signDisplay: 'exceptZero', maximumFractionDigits: 2 }, 'valueFormat').format(
      change / candle.open
    );
    return `${signed} (${percent})`;
  }

  private formatVolume(volume: number): string {
    return numberFormat(this, this.resolvedLocale, this.volumeFormat, 'volumeFormat').format(volume);
  }

  /** @internal */
  protected readoutRows(index: number): ALReadoutRow[] {
    const candle = this.candles[index];
    const rows: ALReadoutRow[] = candle
      ? [
          { tone: '', label: 'Open', value: this.formatValue(candle.open) },
          { tone: '', label: 'High', value: this.formatValue(candle.high) },
          { tone: '', label: 'Low', value: this.formatValue(candle.low) },
          { tone: '', label: 'Close', value: this.formatValue(candle.close) },
          { tone: '', label: 'Change', value: this.formatChange(candle) }
        ]
      : [{ tone: '', label: 'Close', value: 'No data' }];
    if (candle && this.isVolumeDrawn && candle.volume !== null) rows.push({ tone: '', label: 'Volume', value: this.formatVolume(candle.volume) });
    return [...rows, ...super.readoutRows(index)];
  }

  /** @internal */
  protected tableModel(): ALChartTableModel {
    const base = super.tableModel();
    const hasVolume = this.isVolumeDrawn;
    const priceColumns = ['Open', 'High', 'Low', 'Close', 'Change', ...(hasVolume ? ['Volume'] : [])].map((label, i) => ({
      key: `__p${i}`,
      label,
      align: 'end' as const
    }));
    const [xColumn, ...seriesColumns] = base.columns;
    const rows = base.rows.map((row, r) => {
      const candle = this.candles[r];
      const values = candle
        ? [
            this.formatValue(candle.open),
            this.formatValue(candle.high),
            this.formatValue(candle.low),
            this.formatValue(candle.close),
            this.formatChange(candle),
            ...(hasVolume ? [candle.volume === null ? '' : this.formatVolume(candle.volume)] : [])
          ]
        : priceColumns.map(() => '');
      return { ...row, ...Object.fromEntries(values.map((v, i) => [`__p${i}`, v])) };
    });
    return { columns: [xColumn, ...priceColumns, ...seriesColumns], rows };
  }

  /** @internal */
  protected layout(width: number, height: number): ALCandlestickGeometry {
    const m = this.metrics;
    const count = this.points.length;
    const candles = this.candles;
    const hasVolume = this.isVolumeDrawn;
    const widthCache = new Map<string, number>();
    const measure = (text: string) => {
      let w = widthCache.get(text);
      if (w === undefined) {
        w = this.measureLabel(text);
        widthCache.set(text, w);
      }
      return w;
    };

    // The price domain: every low and high, and any line drawn over the candles. Never zero
    // unless the prices reach it: a price axis is read from its range, not from a baseline.
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of candles) {
      if (!c) continue;
      lo = Math.min(lo, c.low);
      hi = Math.max(hi, c.high);
    }
    for (const s of this.resolvedSeries) {
      for (const v of s.values) {
        if (v === null) continue;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    const fixedMin = Number.isFinite(this.valueMin) ? this.valueMin : null;
    const fixedMax = Number.isFinite(this.valueMax) ? this.valueMax : null;
    if (fixedMin !== null) lo = fixedMin;
    if (fixedMax !== null) hi = fixedMax;

    // Vertical bands: half a label above the top gridline, the price pane, the volume pane, and
    // a gap and a label line for the times.
    const top = Math.ceil(m.lineHeight / 2);
    const plotBottom = Math.max(top + 1, height - Math.ceil(m.gap + m.lineHeight));
    // The panes sit a label line apart. Both axes are fitted (below), so neither pane has a
    // tick on its inner edge, and the lowest price label and the highest volume label stay clear.
    const paneGap = hasVolume ? Math.ceil(m.lineHeight) : 0;
    const volumeHeight = hasVolume ? Math.max(m.lineHeight * 2, Math.round((plotBottom - top) * VOLUME_SHARE)) : 0;
    const priceBottom = Math.max(top + 1, plotBottom - volumeHeight - paneGap);

    // A price axis is read for its range, so it is fitted to the prices with clean ticks inside,
    // never rounded out: rounding would leave a band of the pane empty and squash the candles.
    const priceTarget = Math.min(10, Math.max(2, Math.floor((priceBottom - top) / 40)));
    const domain =
      fixedMin !== null && fixedMax !== null ? niceDomain(lo, hi, priceTarget) : fittedDomain(lo, hi, priceTarget);
    if (fixedMin !== null) domain.min = fixedMin;
    if (fixedMax !== null) domain.max = fixedMax;
    const ticks = domain.ticks.filter((t) => t >= domain.min - 1e-9 && t <= domain.max + 1e-9);
    const y = linearScale(domain.min, domain.max, priceBottom, top);
    const priceLabels = this.axisLabels(ticks, domain.step, Math.max(Math.abs(domain.min), Math.abs(domain.max)));

    // The volume pane: zero at its bottom, fitted to the largest volume at its top.
    let volumeY: ((v: number) => number) | null = null;
    let volumeTicks: Array<{ y: number; label: string }> = [];
    let volumeLabels: string[] = [];
    if (hasVolume) {
      const maxVolume = Math.max(0, ...candles.map((c) => (c && c.volume !== null ? c.volume : 0)));
      const volumeDomain = fittedDomain(0, maxVolume, Math.max(2, Math.floor(volumeHeight / 32)), 0.08, 0);
      volumeY = linearScale(0, volumeDomain.max, plotBottom, plotBottom - volumeHeight);
      const volumeValues = volumeDomain.ticks.filter((t) => t > 0 && t <= volumeDomain.max + 1e-9);
      volumeLabels = this.axisLabels(volumeValues, volumeDomain.step, volumeDomain.max, this.volumeFormat, 'volumeFormat');
      volumeTicks = volumeValues.map((t, i) => ({ y: volumeY!(t), label: volumeLabels[i] }));
    }

    const left = Math.ceil(Math.max(0, ...priceLabels.map(measure), ...volumeLabels.map(measure)) + m.gap);
    const right = Math.max(left + 1, width);
    const band = (right - left) / Math.max(1, count);
    const body = Math.max(1, Math.min(m.barSize, band * BAND_FILL));
    const positions = this.points.map((_, i) => left + (i + 0.5) * band);

    const marks = candles.map((c, i): ALCandleMark | null => {
      if (!c) return null;
      const yOpen = y(c.open);
      const yClose = y(c.close);
      return {
        x: positions[i],
        isUp: c.close >= c.open,
        wickTop: y(c.high),
        wickBottom: y(c.low),
        bodyTop: Math.min(yOpen, yClose),
        bodyBottom: Math.max(yOpen, yClose),
        volumeTop: volumeY && c.volume !== null && c.volume > 0 ? volumeY(c.volume) : null
      };
    });

    // Time labels under the plot, thinned so none overlap; the latest period keeps its label.
    let xCandidates = this.points.map((p, i) => ({ x: positions[i], label: p.label }));
    if (xCandidates.length > 60) {
      const sampleEvery = Math.ceil(xCandidates.length / 20);
      const widest = Math.max(...xCandidates.filter((_, i) => i % sampleEvery === 0).map((c) => measure(c.label)));
      const stride = Math.max(1, Math.ceil((widest + m.gap) / Math.max(band, 0.01)));
      const last = xCandidates.length - 1;
      xCandidates = xCandidates.filter((_, i) => i % stride === 0 || i === last);
    }
    const widths = xCandidates.map((c) => measure(c.label));
    const centres = xCandidates.map((c, i) => left + clampCentre(c.x - left, widths[i], width - left));
    const xTicks = thinLabels(centres, widths, m.gap).map((i) => ({ x: centres[i], label: xCandidates[i].label }));

    const overlays = this.resolvedSeries.map((s) => ({
      tone: s.tone,
      path: linePath(s.values.map((v, i) => (v === null ? null : { x: positions[i], y: y(v) })))
    }));

    return {
      positions,
      top,
      right,
      bottom: plotBottom,
      left,
      band,
      body,
      candles: marks,
      priceTicks: ticks.map((t, i) => ({ y: y(t), label: priceLabels[i] })),
      volumeTicks,
      xTicks,
      priceBottom,
      volume: hasVolume ? { top: plotBottom - volumeHeight, bottom: plotBottom } : null,
      overlays
    };
  }

  /** @internal */
  protected readoutAnchor(geometry: ALChartGeometry, index: number): { x: number; y: number; isEnd: boolean } | null {
    const g = geometry as ALCandlestickGeometry;
    const centre = g.positions[index];
    if (centre === undefined) return null;
    // Beside the highlighted period, on the side with more room.
    const isEnd = centre > this.chartWidth / 2;
    return { x: isEnd ? centre - g.band / 2 : centre + g.band / 2, y: g.top, isEnd };
  }

  /** @internal */
  protected renderMarks(geometry: ALChartGeometry): SVGTemplateResult {
    const g = geometry as ALCandlestickGeometry;
    const m = this.metrics;
    const crisp = (v: number) => Math.round(v) + 0.5;
    const active = this.isIndicatorShown ? this.currentIndex : -1;
    const half = g.body / 2;

    return svg`
      ${active >= 0 && g.positions[active] !== undefined
        ? svg`<rect class="al-c-candlestick-chart__band" x=${g.positions[active] - g.band / 2} y=${g.top} width=${g.band} height=${Math.max(0, g.bottom - g.top)}></rect>`
        : nothing}
      <g class="al-c-candlestick-chart__grid">
        ${g.priceTicks.map((t) => svg`<line class="al-c-chart__grid" x1=${g.left} x2=${g.right} y1=${crisp(t.y)} y2=${crisp(t.y)}></line>`)}
        ${g.volume
          ? svg`
              ${g.volumeTicks.map((t) => svg`<line class="al-c-chart__grid" x1=${g.left} x2=${g.right} y1=${crisp(t.y)} y2=${crisp(t.y)}></line>`)}
              <line class="al-c-chart__zero" x1=${g.left} x2=${g.right} y1=${crisp(g.volume.bottom)} y2=${crisp(g.volume.bottom)}></line>
            `
          : nothing}
      </g>
      <g class="al-c-candlestick-chart__axis">
        ${g.priceTicks.map((t) => svg`<text class="al-c-chart__tick" x=${g.left - m.gap} y=${t.y} dy="0.32em" text-anchor="end">${t.label}</text>`)}
        ${g.volumeTicks.map((t) => svg`<text class="al-c-chart__tick" x=${g.left - m.gap} y=${t.y} dy="0.32em" text-anchor="end">${t.label}</text>`)}
        ${g.xTicks.map((t) => svg`<text class="al-c-chart__tick" x=${t.x} y=${g.bottom + m.gap} dy="0.71em" text-anchor="middle">${t.label}</text>`)}
      </g>
      ${g.volume
        ? svg`
            <g class="al-c-candlestick-chart__volume al-c-chart__series--muted">
              ${g.candles.map((c) =>
                c && c.volumeTop !== null
                  ? svg`<path class="al-c-candlestick-chart__volume-bar" d=${barPath(c.x - half, c.volumeTop, g.body, g.volume!.bottom - c.volumeTop, 'top', m.radius)}></path>`
                  : nothing
              )}
            </g>
          `
        : nothing}
      <g class="al-c-candlestick-chart__candles">
        ${g.candles.map((c) => {
          if (!c) return nothing;
          const height = Math.max(1, c.bodyBottom - c.bodyTop);
          return svg`
            <g class="al-c-candlestick-chart__candle ${c.isUp ? 'al-c-candlestick-chart__candle--up' : 'al-c-candlestick-chart__candle--down'} al-c-chart__series--${c.isUp ? 'positive' : 'negative'}">
              <line class="al-c-candlestick-chart__wick" x1=${crisp(c.x - 0.5)} x2=${crisp(c.x - 0.5)} y1=${c.wickTop} y2=${c.wickBottom}></line>
              <rect class="al-c-candlestick-chart__body" x=${c.x - half} y=${c.bodyTop} width=${g.body} height=${height}></rect>
            </g>
          `;
        })}
      </g>
      ${g.overlays.map((o) => svg`<path class="al-c-candlestick-chart__overlay al-c-chart__series--${o.tone}" d=${o.path}></path>`)}
    `;
  }

  /** @internal The highlighted period is drawn under the candles, in `renderMarks`. */
  protected renderIndicator(): SVGTemplateResult {
    return svg``;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCandlestickChart.el) === undefined) {
  customElements.define(ALCandlestickChart.el, ALCandlestickChart);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-candlestick-chart': ALCandlestickChart;
  }
}
