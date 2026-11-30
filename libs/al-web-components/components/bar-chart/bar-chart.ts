import { nothing, svg, SVGTemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALChartElement, ALChartGeometry, ALPointChangeDetail } from '../chart/chart-element';
import { warnOnce } from '../chart/chart-format';
import { ALBarEnd, barPath, clampCentre, linearScale, nearestIndex, niceDomain, thinLabels } from '../chart/chart-scale';
import styles from './bar-chart.scss';

export type { ALChartRow, ALChartSeries, ALChartXType } from '../chart/chart-element';

/** The share of each band the bars of one point may take; the rest is air between bands. */
const BAND_FILL = 0.8;

/** The widest a horizontal chart's category labels may be, as a share of the chart's width. */
const CATEGORY_LABEL_SHARE = 0.4;

interface ALBar {
  tone: string;
  path: string;
}

interface ALBarLabel {
  x: number;
  y: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
  dy: string;
}

interface ALBarChartGeometry extends ALChartGeometry {
  isHorizontal: boolean;
  /** The size of one band along the category axis, in pixels. */
  band: number;
  /** The width (vertical) or height (horizontal) of the bars of one point, side by side. */
  group: number;
  /** Where each band starts along the category axis. */
  bandStarts: number[];
  /** The bars of each point, in series order. */
  bars: ALBar[][];
  /** Per point, the pixel along the value axis furthest from zero that a bar of it reaches. */
  ends: number[];
  valueLabels: ALBarLabel[];
  valueTicks: Array<{ at: number; label: string }>;
  categoryLabels: Array<{ at: number; label: string }>;
  /** The labelled tick positions along the value axis, for gridlines. */
  gridlines: number[];
  /** Pixel of zero along the value axis: the baseline. */
  zero: number;
  hasValueAxis: boolean;
}

/**
 * A bar chart: values compared across categories, or counted per period, as bars growing from
 * one baseline. Use it for stock value by category, units sold per month, or unrealized P/L per
 * position, either side of zero.
 *
 * Give it `data` (rows) and `series` (which row values to draw), as JSON attributes or JS
 * arrays, and name each row's category with `xKey`. One series draws one bar per row; several
 * draw a group of bars per row, side by side, or one stacked bar with `isStacked`.
 * `orientation="horizontal"` lays the bars out top to bottom with the category names down the
 * left, which suits ranked lists and long names. Values are written with `valueFormat` (Intl
 * options) in the page's language, and `hasValueLabels` writes each value at its bar's tip; when
 * every bar is labelled the value axis is left out. A series marked `isSigned` is drawn in the
 * positive colour above zero and the negative colour below it, with signed values, for a gain or
 * a loss. Colours come from the data-visualization tokens, series 1 first.
 *
 * Bars are at most 24px thick, with a rounded data end and a square base on the zero line, and
 * the value axis always includes zero: a bar is read from its baseline, so `valueMin` cannot be
 * above zero nor `valueMax` below it. Rows sit in equal bands, in data order for categories and
 * sorted for dates and numbers.
 *
 * Every chart carries the same furniture: a caption from `heading` and `description`, a legend
 * for two or more series, a highlight with a readout of every series at the point under the
 * pointer or the keys, and a "View as table" toggle that shows every value in an `al-table`.
 *
 * When not to use it:
 * - A trend over many points, where the shape matters more than each value: use `al-line-chart`.
 * - One whole split into a few parts, read at a glance: use `al-segmented-bar`.
 * - One current value: use `al-stat`; one level against a limit: use `al-meter`.
 * - Two measures on different scales: two charts, never a second axis.
 *
 * Accessibility: the chart is a `<figure>` named by `heading` and described by `description`,
 * both shown in its caption. The plot is a focusable `role="slider"` over the rows: the arrow
 * keys (Down and Up in a horizontal chart), Home, End, Page Up and Page Down move the highlight,
 * and its `aria-valuetext` reads the row and every series ("AAPL: Unrealized P/L +$4,586.40") as
 * it moves. Colour is never the only cue: the legend and the readout name each series, a signed
 * series also reads by direction and sign, and the table view holds every value.
 *
 * @summary Bar chart, vertical or horizontal, grouped or stacked: series from tokens, signed bars, value labels, keyboard readout and a table view.
 *
 * @event onBarChartPointChange - Fired when the highlight moves to another row, by pointer or
 *   keyboard, and when it hides. Detail: `{ index, row }`, the row's position in the drawn
 *   order and its entry of `data`, or `-1` and `null` once it hides.
 */
export class ALBarChart extends ALChartElement {
  static el = 'al-bar-chart';

  static get styles() {
    return [...super.styles, unsafeCSS(styles.toString())];
  }

  /**
   * The direction the bars grow in.
   * - **vertical** (default) columns rising from the baseline, categories along the bottom:
   *   values per period, a handful of categories
   * - **horizontal** bars growing from the left, categories down the left side: ranked lists,
   *   long category names, many rows
   */
  @property()
  accessor orientation: 'vertical' | 'horizontal' = 'vertical';

  /**
   * Stacks the series of each row into one bar instead of setting them side by side, for parts
   * that add up to a total. Positive values stack away from zero on one side, negative values
   * on the other. Has no effect with one series.
   */
  @property({ type: Boolean })
  accessor isStacked: boolean = false;

  /**
   * Writes each bar's value at its tip (each stack's total, when stacked), in text ink. A label
   * that does not fit beside its bar is left out, never clipped; the readout and the table view
   * still give every value. When every bar is labelled, the value axis and its gridlines are
   * left out, because the labels carry the values.
   */
  @property({ type: Boolean })
  accessor hasValueLabels: boolean = false;

  /**
   * How the x values are read and ordered. Each row takes one equal band, whatever the type.
   * - **category** (default) shown as written, in data order: "Electronics", "AAPL", "Q1"
   * - **time** dates or instants, sorted and written with `xFormat`: ISO 8601 strings or epoch
   *   milliseconds. A date-only string ("2026-11-03") is that calendar day in the reader's time zone.
   * - **linear** numbers, sorted and written with `xFormat`
   */
  @property()
  accessor xType: 'category' | 'time' | 'linear' = 'category';

  /** @internal */
  protected dispatchPointChange(detail: ALPointChangeDetail): void {
    this.dispatch({ eventName: 'onBarChartPointChange', detailObj: detail });
  }

  private get isHorizontal(): boolean {
    return this.orientation === 'horizontal';
  }

  /** Stacked only with two or more series. */
  private get isStackedLayout(): boolean {
    return this.isStacked === true && this.resolvedSeries.length > 1;
  }

  /** @internal */
  protected chartClassNames(): Record<string, boolean> {
    return {
      'al-c-bar-chart': true,
      'al-c-bar-chart--horizontal': this.isHorizontal,
      'al-c-chart--swatch-keys': true
    };
  }

  /** @internal */
  protected layout(width: number, height: number): ALBarChartGeometry {
    const labelled = this.hasValueLabels === true;
    // With value labels, try the chart without a value axis first; if any label has to be left
    // out, the axis is needed to read that bar, so lay out again with it.
    if (labelled && !this.isStackedLayout) {
      const bare = this.layoutWith(width, height, false);
      if (!bare.hasValueAxis) return bare;
    }
    return this.layoutWith(width, height, true);
  }

  private layoutWith(width: number, height: number, withAxis: boolean): ALBarChartGeometry {
    const m = this.metrics;
    const series = this.resolvedSeries;
    const count = this.points.length;
    const isHorizontal = this.isHorizontal;
    const isStacked = this.isStackedLayout;
    const hasLabels = this.hasValueLabels === true;
    const labelClass = 'al-c-bar-chart__label';
    const widthCache = new Map<string, number>();
    const measure = (text: string, className?: string) => {
      const key = `${className ?? ''}|${text}`;
      let w = widthCache.get(key);
      if (w === undefined) {
        w = this.measureLabel(text, className);
        widthCache.set(key, w);
      }
      return w;
    };

    // Stack extents (or plain values), the value domain and the labels at the bar tips.
    const stacks = this.points.map((_, i) => {
      let positive = 0;
      let negative = 0;
      for (const s of series) {
        const v = s.values[i];
        if (v === null) continue;
        if (v >= 0) positive += v;
        else negative += v;
      }
      return { positive, negative };
    });
    let lo = 0;
    let hi = 0;
    if (isStacked) {
      for (const s of stacks) {
        lo = Math.min(lo, s.negative);
        hi = Math.max(hi, s.positive);
      }
    } else {
      for (const s of series) {
        for (const v of s.values) {
          if (v === null) continue;
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
      }
    }
    let fixedMin: number | null = null;
    let fixedMax: number | null = null;
    if (Number.isFinite(this.valueMin)) {
      if (this.valueMin > 0) warnOnce(this, 'Bars start at zero, so valueMin cannot be above zero; it was ignored.');
      else fixedMin = this.valueMin;
    }
    if (Number.isFinite(this.valueMax)) {
      if (this.valueMax < 0) warnOnce(this, 'Bars start at zero, so valueMax cannot be below zero; it was ignored.');
      else fixedMax = this.valueMax;
    }
    if (fixedMin !== null) lo = fixedMin;
    if (fixedMax !== null) hi = fixedMax;

    // The text at each bar's tip: per bar, or per stack (its net total).
    const tipTexts: Array<Array<{ value: number; text: string } | null>> = this.points.map((_, i) => {
      if (!hasLabels) return [];
      if (isStacked) {
        const total = stacks[i].positive + stacks[i].negative;
        const anyValue = series.some((s) => s.values[i] !== null);
        return anyValue ? [{ value: total, text: this.formatValue(total) }] : [null];
      }
      return series.map((s) => {
        const v = s.values[i];
        return v === null ? null : { value: v, text: this.formatSeriesValue(s, v) };
      });
    });
    const tipWidths = (sign: 1 | -1) =>
      Math.max(0, ...tipTexts.flat().filter((t) => t !== null && (sign > 0 ? t.value >= 0 : t.value < 0)).map((t) => measure(t!.text, labelClass)));

    // The plot rectangle and the scale along the value axis.
    let top: number;
    let bottom: number;
    let left: number;
    let right: number;
    let categoryColumn = 0;
    if (isHorizontal) {
      categoryColumn = Math.min(Math.max(0, ...this.points.map((p) => measure(p.label))), width * CATEGORY_LABEL_SHARE);
      top = 0;
      bottom = Math.max(1, height - (withAxis ? Math.ceil(m.gap + m.lineHeight) : 0));
      left = Math.ceil(categoryColumn + m.gap);
      right = width;
    } else {
      top = withAxis ? Math.ceil(m.lineHeight / 2) : 0;
      bottom = Math.max(top + 1, height - Math.ceil(m.gap + m.lineHeight));
      left = 0;
      right = width;
    }

    const valueExtent = isHorizontal ? right - left : bottom - top;
    const tickTarget = isHorizontal
      ? Math.min(8, Math.max(2, Math.floor(valueExtent / 96)))
      : Math.min(8, Math.max(2, Math.floor(valueExtent / 56)));
    const domain = withAxis ? niceDomain(lo, hi, tickTarget) : { min: lo, max: hi === lo ? lo + 1 : hi, step: 0, ticks: [] as number[] };
    if (fixedMin !== null) domain.min = fixedMin;
    if (fixedMax !== null) domain.max = fixedMax;
    const ticks = withAxis ? domain.ticks.filter((t) => t >= domain.min - 1e-9 && t <= domain.max + 1e-9) : [];
    const tickLabels = withAxis
      ? this.axisLabels(ticks, domain.step, Math.max(Math.abs(domain.min), Math.abs(domain.max)))
      : [];

    if (!isHorizontal && withAxis) left = Math.ceil(Math.max(0, ...tickLabels.map((l) => measure(l))) + m.gap);

    // Room beyond the bar ends for the tip labels.
    const tipRoom = (sign: 1 | -1) => {
      if (!hasLabels) return 0;
      if (isHorizontal) {
        const w = tipWidths(sign);
        return w ? Math.ceil(w + m.gap / 2) : 0;
      }
      return tipTexts.flat().some((t) => t !== null && (sign > 0 ? t.value >= 0 : t.value < 0)) ? Math.ceil(m.lineHeight + m.gap / 2) : 0;
    };
    const positiveRoom = hi > 0 ? tipRoom(1) : 0;
    const negativeRoom = lo < 0 ? tipRoom(-1) : 0;
    const value = isHorizontal
      ? linearScale(domain.min, domain.max, left + negativeRoom, right - positiveRoom)
      : linearScale(domain.min, domain.max, bottom - negativeRoom, top + positiveRoom);
    const clampValue = (px: number) =>
      isHorizontal ? Math.min(Math.max(px, left), right) : Math.min(Math.max(px, top), bottom);
    const zero = clampValue(value(Math.min(Math.max(0, domain.min), domain.max)));

    // Bands along the category axis, and the bars of one point side by side inside each.
    const catStart = isHorizontal ? top : left;
    const catEnd = isHorizontal ? bottom : right;
    const band = (catEnd - catStart) / Math.max(1, count);
    const perBand = isStacked ? 1 : Math.max(1, series.length);
    const thickness = Math.max(1, Math.min(m.barSize, (band * BAND_FILL - (perBand - 1) * m.ring) / perBand));
    const group = perBand * thickness + (perBand - 1) * m.ring;
    const bandStarts = this.points.map((_, i) => catStart + i * band);
    const positions = bandStarts.map((start) => start + band / 2);

    const bars: ALBar[][] = [];
    const ends: number[] = [];
    const valueLabels: ALBarLabel[] = [];
    let isEveryLabelPlaced = true;

    // A bar from value `from` (nearer zero) to value `to`, in the `slot`-th place of its group.
    // `inset` pulls its base away from zero by the surface gap, when it sits on another segment.
    const makeBar = (slot: number, from: number, to: number, isRounded: boolean, inset: number) => {
      const isNegative = to < from;
      // +1 when values grow toward larger pixels along the value axis (right), -1 when toward smaller (up).
      const direction = (isHorizontal ? 1 : -1) * (isNegative ? -1 : 1);
      const base = clampValue(value(from)) + direction * inset;
      const tip = clampValue(value(to));
      return { slot, base, tip, isNegative, isRounded, length: (tip - base) * direction };
    };

    this.points.forEach((_, i) => {
      const groupStart = positions[i] - group / 2;
      const pieces: Array<ReturnType<typeof makeBar> & { tone: string }> = [];
      if (isStacked) {
        let positive = 0;
        let negative = 0;
        const lastPositive = series.reduce((found, s, j) => ((s.values[i] ?? 0) > 0 ? j : found), -1);
        const lastNegative = series.reduce((found, s, j) => ((s.values[i] ?? 0) < 0 ? j : found), -1);
        series.forEach((s, j) => {
          const v = s.values[i];
          if (v === null || v === 0) return;
          const from = v > 0 ? positive : negative;
          const to = from + v;
          const isFirst = v > 0 ? positive === 0 : negative === 0;
          const piece = makeBar(0, from, to, j === (v > 0 ? lastPositive : lastNegative), isFirst ? 0 : m.ring);
          pieces.push({ ...piece, tone: this.toneOf(s, v) });
          if (v > 0) positive = to;
          else negative = to;
        });
      } else {
        series.forEach((s, j) => {
          const v = s.values[i];
          if (v === null) return;
          const piece = makeBar(j, 0, v, true, 0);
          pieces.push({ ...piece, tone: this.toneOf(s, v) });
        });
      }

      const drawn: ALBar[] = [];
      let end = zero;
      for (const piece of pieces) {
        const along = piece.length;
        // A zero bar draws nothing, and a stacked segment thinner than the gap that separates it
        // is not drawn; their values stay in the readout and the table.
        if (along < (isStacked ? 0.5 : Number.EPSILON)) continue;
        const crossStart = groupStart + piece.slot * (thickness + m.ring);
        let endName: ALBarEnd;
        let x: number;
        let y: number;
        let w: number;
        let h: number;
        if (isHorizontal) {
          endName = piece.isNegative ? 'left' : 'right';
          x = Math.min(piece.base, piece.tip);
          w = along;
          y = crossStart;
          h = thickness;
        } else {
          endName = piece.isNegative ? 'bottom' : 'top';
          y = Math.min(piece.base, piece.tip);
          h = along;
          x = crossStart;
          w = thickness;
        }
        drawn.push({ tone: piece.tone, path: barPath(x, y, w, h, endName, piece.isRounded ? m.radius : 0) });
        if (Math.abs(piece.tip - zero) > Math.abs(end - zero)) end = piece.tip;
      }
      bars.push(drawn);
      ends.push(end);

      // Labels at the tips.
      if (!hasLabels) return;
      tipTexts[i].forEach((tip, j) => {
        if (tip === null) return;
        const slot = isStacked ? 0 : j;
        const centre = groupStart + slot * (thickness + m.ring) + thickness / 2;
        const isNegative = tip.value < 0;
        const tipPx = isStacked
          ? clampValue(value(isNegative ? stacks[i].negative : stacks[i].positive))
          : clampValue(value(tip.value));
        const textWidth = measure(tip.text, labelClass);
        if (isHorizontal) {
          const room = perBand === 1 ? band : thickness + m.ring;
          if (m.lineHeight > room) {
            isEveryLabelPlaced = false;
            return;
          }
          valueLabels.push({
            x: isNegative ? tipPx - m.gap / 2 : tipPx + m.gap / 2,
            y: centre,
            text: tip.text,
            anchor: isNegative ? 'end' : 'start',
            dy: '0.32em'
          });
        } else {
          const room = perBand === 1 ? band - m.gap : thickness + m.ring;
          if (textWidth > room) {
            isEveryLabelPlaced = false;
            return;
          }
          valueLabels.push({
            x: centre,
            y: isNegative ? tipPx + m.gap / 2 : tipPx - m.gap / 2,
            text: tip.text,
            anchor: 'middle',
            dy: isNegative ? '0.71em' : '0'
          });
        }
      });
    });

    const hasValueAxis = withAxis || !isEveryLabelPlaced;

    // Value-axis ticks, kept apart along the bottom of a horizontal chart.
    let valueTicks: Array<{ at: number; label: string }> = [];
    if (withAxis) {
      if (isHorizontal) {
        const widths = tickLabels.map((l) => measure(l));
        const centres = ticks.map((t, i) => clampCentre(value(t), widths[i], width));
        valueTicks = thinLabels(centres, widths, m.gap).map((i) => ({ at: centres[i], label: tickLabels[i] }));
      } else {
        valueTicks = ticks.map((t, i) => ({ at: value(t), label: tickLabels[i] }));
      }
    }

    // Category labels: centred under each column, or shortened to fit the column of names.
    let categoryLabels: Array<{ at: number; label: string }>;
    if (isHorizontal) {
      const kept = thinLabels(positions, positions.map(() => m.lineHeight), 0);
      categoryLabels = kept.map((i) => ({ at: positions[i], label: this.fitLabel(this.points[i].label, categoryColumn) }));
    } else {
      const widths = this.points.map((p) => measure(p.label));
      const centres = positions.map((c, i) => left + clampCentre(c - left, widths[i], width - left));
      categoryLabels = thinLabels(centres, widths, m.gap).map((i) => ({ at: centres[i], label: this.points[i].label }));
    }

    return {
      positions,
      top,
      right,
      bottom,
      left,
      isHorizontal,
      band,
      group,
      bandStarts,
      bars,
      ends,
      valueLabels,
      valueTicks,
      categoryLabels,
      gridlines: withAxis ? ticks.map((t) => value(t)) : [],
      zero,
      hasValueAxis
    };
  }

  /** @internal */
  protected indexAt(x: number, y: number): number {
    return nearestIndex(this.geometry?.positions ?? [], this.isHorizontal ? y : x);
  }

  /** @internal */
  protected keyStep(key: string): number | null {
    // Rows run top to bottom in a horizontal chart, so Down moves to the next one.
    if (this.isHorizontal && key === 'ArrowDown') return 1;
    if (this.isHorizontal && key === 'ArrowUp') return -1;
    return super.keyStep(key);
  }

  /** @internal */
  protected readoutAnchor(geometry: ALChartGeometry, index: number): { x: number; y: number; isEnd: boolean } | null {
    const g = geometry as ALBarChartGeometry;
    const centre = g.positions[index];
    if (centre === undefined) return null;
    if (g.isHorizontal) {
      // Hung just below the row, from its bars' tip, so the row itself stays in view.
      const end = g.ends[index];
      return { x: end, y: g.bandStarts[index] + g.band, isEnd: end > (g.left + g.right) / 2 };
    }
    // Beside the bars of the row, on the side with more room.
    const isEnd = centre > this.chartWidth / 2;
    return { x: isEnd ? centre - g.group / 2 : centre + g.group / 2, y: g.top, isEnd };
  }

  /** @internal */
  protected renderMarks(geometry: ALChartGeometry): SVGTemplateResult {
    const g = geometry as ALBarChartGeometry;
    const m = this.metrics;
    const crisp = (v: number) => Math.round(v) + 0.5;
    const active = this.isIndicatorShown ? this.currentIndex : -1;
    const highlight =
      active >= 0 && g.bandStarts[active] !== undefined
        ? g.isHorizontal
          ? svg`<rect class="al-c-bar-chart__band" x=${g.left} y=${g.bandStarts[active]} width=${Math.max(0, g.right - g.left)} height=${g.band}></rect>`
          : svg`<rect class="al-c-bar-chart__band" x=${g.bandStarts[active]} y=${g.top} width=${g.band} height=${Math.max(0, g.bottom - g.top)}></rect>`
        : nothing;

    const gridlines = g.isHorizontal
      ? g.gridlines.map((x) => svg`<line class="al-c-chart__grid" x1=${crisp(x)} x2=${crisp(x)} y1=${g.top} y2=${g.bottom}></line>`)
      : g.gridlines.map((y) => svg`<line class="al-c-chart__grid" x1=${g.left} x2=${g.right} y1=${crisp(y)} y2=${crisp(y)}></line>`);
    const zero = g.isHorizontal
      ? svg`<line class="al-c-chart__zero" x1=${crisp(g.zero)} x2=${crisp(g.zero)} y1=${g.top} y2=${g.bottom}></line>`
      : svg`<line class="al-c-chart__zero" x1=${g.left} x2=${g.right} y1=${crisp(g.zero)} y2=${crisp(g.zero)}></line>`;

    const valueTicks = g.isHorizontal
      ? g.valueTicks.map(
          (t) => svg`<text class="al-c-chart__tick" x=${t.at} y=${g.bottom + m.gap} dy="0.71em" text-anchor="middle">${t.label}</text>`
        )
      : g.valueTicks.map(
          (t) => svg`<text class="al-c-chart__tick" x=${g.left - m.gap} y=${t.at} dy="0.32em" text-anchor="end">${t.label}</text>`
        );
    const categoryLabels = g.isHorizontal
      ? g.categoryLabels.map(
          (c) => svg`<text class="al-c-chart__tick" x=${g.left - m.gap} y=${c.at} dy="0.32em" text-anchor="end">${c.label}</text>`
        )
      : g.categoryLabels.map(
          (c) => svg`<text class="al-c-chart__tick" x=${c.at} y=${g.bottom + m.gap} dy="0.71em" text-anchor="middle">${c.label}</text>`
        );

    return svg`
      ${highlight}
      <g class="al-c-bar-chart__grid">${gridlines}</g>
      <g class="al-c-bar-chart__bars">
        ${g.bars.map(
          (row) => svg`<g class="al-c-bar-chart__row">${row.map(
            (bar) => svg`<path class="al-c-bar-chart__bar al-c-chart__series--${bar.tone}" d=${bar.path}></path>`
          )}</g>`
        )}
      </g>
      ${zero}
      <g class="al-c-bar-chart__axis">${valueTicks} ${categoryLabels}</g>
      ${g.valueLabels.map(
        (l) => svg`<text class="al-c-bar-chart__label" x=${l.x} y=${l.y} dy=${l.dy} text-anchor=${l.anchor}>${l.text}</text>`
      )}
    `;
  }

  /** @internal The highlighted band is drawn under the bars, in `renderMarks`. */
  protected renderIndicator(): SVGTemplateResult {
    return svg``;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALBarChart.el) === undefined) {
  customElements.define(ALBarChart.el, ALBarChart);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-bar-chart': ALBarChart;
  }
}
