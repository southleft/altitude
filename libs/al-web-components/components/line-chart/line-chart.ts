import { nothing, svg, SVGTemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALChartElement, ALChartGeometry, ALPointChangeDetail } from '../chart/chart-element';
import { numberFormat } from '../chart/chart-format';
import { areaPath, clampCentre, linearScale, linePath, niceDomain, runs, signedRuns, thinLabels } from '../chart/chart-scale';
import styles from './line-chart.scss';

export type { ALChartRow, ALChartSeries, ALChartXType } from '../chart/chart-element';

/** Direct labels at the line ends are drawn for one to this many series, when they do not collide. */
const MAX_DIRECT_LABELS = 4;

interface ALLineChartGeometry extends ALChartGeometry {
  y: (value: number) => number;
  zeroY: number | null;
  yTicks: Array<{ y: number; label: string }>;
  xTicks: Array<{ x: number; label: string }>;
  endLabels: Array<{ x: number; y: number; text: string }>;
  clip: { x: number; y: number; width: number; height: number };
}

/**
 * A line chart: one to eight series over an ordered x dimension (time, an ordered category,
 * a number), for a trend over time or the change of several measures side by side. Use it for
 * stock received against shipped, a portfolio's value through the day, or daily P/L either side
 * of zero.
 *
 * Give it `data` (rows) and `series` (which row values to plot), as JSON attributes or JS arrays,
 * name the x value with `xKey` and say how to read it with `xType`. Values and x labels are
 * written with `Intl` options (`valueFormat`, `xFormat`) in the page's language. Colours come
 * from the data-visualization tokens, series 1 first. `hasArea` adds a soft fill under each
 * line and starts the axis at zero; a series marked `isSigned` is drawn in the positive colour
 * above zero and the negative colour below it, meeting on the zero line.
 *
 * Every chart carries the same furniture: a caption from `heading` and `description`, a legend
 * for two or more series, labels at the line ends for up to four series (dropped when they would
 * collide), a crosshair with a readout of every series, and a "View as table" toggle that shows
 * every value in an `al-table`.
 *
 * When not to use it:
 * - A trend that sits beside a number, in a KPI tile or a table cell: use `al-sparkline`.
 * - One current value, with or without its change: use `al-stat`, or `al-delta` inline.
 * - A level against a capacity or limit: use `al-meter`.
 * - Comparing separate categories that have no order: a bar chart, not a line.
 * - Two measures on different scales: two charts, never a second axis.
 *
 * Accessibility: the chart is a `<figure>` named by `heading` and described by `description`,
 * both shown in its caption. The plot is a focusable
 * `role="slider"` over the data points: arrow keys, Home, End, Page Up and Page Down move the
 * crosshair, and its `aria-valuetext` reads the point ("Nov 3: Received 1,875, Shipped 2,231")
 * as it moves. Colour is never the only cue: the legend, the end labels and the readout name
 * each series, and the table view holds every value. A signed series also reads by position:
 * gains above the zero line, losses below it.
 *
 * @summary Line chart with optional area fill: series from tokens, legend, end labels, keyboard crosshair and a table view.
 *
 * @event onLineChartPointChange - Fired when the crosshair moves to another point, by pointer or
 *   keyboard, and when it hides. Detail: `{ index, row }`, the point's position in the plotted
 *   (sorted) data and its row from `data`, or `-1` and `null` once it hides. Use it to show the
 *   point's values elsewhere on the page.
 */
export class ALLineChart extends ALChartElement {
  static el = 'al-line-chart';

  static get styles() {
    return [...super.styles, unsafeCSS(styles.toString())];
  }

  /**
   * Fills the area between each line and zero with a wash of the series colour, and starts the
   * value axis at zero, because a filled area is read from its baseline. Suits one series, or a
   * few that do not overlap much.
   */
  @property({ type: Boolean })
  accessor hasArea: boolean = false;

  /**
   * Draws a dot at every data point, not only at the line ends. For sparse data, where it
   * matters which points were measured and which are only drawn between them.
   */
  @property({ type: Boolean })
  accessor hasMarkers: boolean = false;

  /** @internal */
  protected dispatchPointChange(detail: ALPointChangeDetail): void {
    this.dispatch({ eventName: 'onLineChartPointChange', detailObj: detail });
  }

  /** @internal */
  protected chartClassNames(): Record<string, boolean> {
    return { 'al-c-line-chart': true, 'al-c-line-chart--area': this.hasArea === true };
  }

  /** @internal */
  protected layout(width: number, height: number): ALLineChartGeometry {
    const m = this.metrics;
    const series = this.resolvedSeries;
    const count = this.points.length;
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

    // The value domain: the data, zero for areas and signed series, then any fixed bound.
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of series) {
      for (const v of s.values) {
        if (v === null) continue;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    }
    if (this.hasArea || series.some((s) => s.isSigned)) {
      lo = Math.min(lo, 0);
      hi = Math.max(hi, 0);
    }
    const fixedMin = Number.isFinite(this.valueMin) ? this.valueMin : null;
    const fixedMax = Number.isFinite(this.valueMax) ? this.valueMax : null;
    if (fixedMin !== null) lo = fixedMin;
    if (fixedMax !== null) hi = fixedMax;

    // Vertical bands: half a label above the top gridline, a gap and a label line below the plot.
    const top = Math.ceil(m.lineHeight / 2);
    const bottom = Math.max(top + 1, height - Math.ceil(m.gap + m.lineHeight));
    const tickTarget = Math.min(8, Math.max(2, Math.floor((bottom - top) / 56)));
    const domain = niceDomain(lo, hi, tickTarget);
    if (fixedMin !== null) domain.min = fixedMin;
    if (fixedMax !== null) domain.max = fixedMax;
    const ticks = domain.ticks.filter((t) => t >= domain.min - 1e-9 && t <= domain.max + 1e-9);
    const y = linearScale(domain.min, domain.max, bottom, top);

    const labels = this.axisLabels(ticks, domain.step, Math.max(Math.abs(domain.min), Math.abs(domain.max)));
    const left = Math.ceil(Math.max(0, ...labels.map((l) => measure(l))) + m.gap);
    const yTicks = ticks.map((t, i) => ({ y: y(t), label: labels[i] }));

    // Labels at the line ends: the value for one series, the series names for two to four,
    // and none when two would overlap. The legend and the readout carry identity regardless.
    const last = count - 1;
    const ends = series.map((s) => ({ s, v: s.values[last] ?? null }));
    let endTexts: Array<{ y: number; text: string }> = [];
    if (ends.every((e) => e.v !== null)) {
      if (series.length === 1) {
        endTexts = [{ y: y(ends[0].v!), text: this.formatSeriesValue(ends[0].s, ends[0].v!) }];
      } else if (series.length <= MAX_DIRECT_LABELS) {
        const placed = ends.map((e) => ({ y: y(e.v!), text: e.s.label })).sort((a, b) => a.y - b.y);
        const isClear = placed.every((p, i) => i === 0 || p.y - placed[i - 1].y >= m.lineHeight);
        endTexts = isClear ? placed : [];
      }
    }
    const dotRoom = m.dotRadius + m.ring;
    const endWidth = endTexts.length ? Math.max(...endTexts.map((t) => measure(t.text, 'al-c-line-chart__label'))) : 0;
    let right = width - (endTexts.length ? dotRoom + m.gap + Math.ceil(endWidth) : dotRoom);
    if (endTexts.length && right - left < width / 2) {
      endTexts = [];
      right = width - dotRoom;
    }
    right = Math.max(left + 1, right);

    // Point positions along x.
    const xs = this.points.map((p) => p.x);
    const isCategory = this.xType !== 'time' && this.xType !== 'linear';
    const x = isCategory
      ? linearScale(0, Math.max(1, count - 1), left, count > 1 ? right : (left + right) / 2)
      : linearScale(xs[0], xs[last], left, right);
    const positions = isCategory
      ? this.points.map((_, i) => (count > 1 ? x(i) : (left + right) / 2))
      : xs.map((v) => x(v));

    // X-axis labels: the data points for categories and time, clean numbers for a linear axis,
    // thinned so none overlap and the last point always keeps its label.
    let xCandidates: Array<{ x: number; label: string }>;
    if (this.xType === 'linear') {
      const xDomain = niceDomain(xs[0], xs[last], Math.max(2, Math.round((right - left) / 96)));
      const xFormat = numberFormat(this, this.resolvedLocale, this.xFormat as Intl.NumberFormatOptions, 'xFormat');
      const inside = xDomain.ticks.filter((t) => t >= xs[0] && t <= xs[last]);
      const values = inside.length >= 2 ? inside : [xs[0], xs[last]];
      xCandidates = values.map((v) => ({ x: x(v), label: xFormat.format(v) }));
    } else {
      xCandidates = this.points.map((p, i) => ({ x: positions[i], label: p.label }));
      // A long series (a day of minute bars) would measure hundreds of labels on every layout.
      // Measure a sample instead, keep only the stride the widest sampled label allows, plus
      // the last point, and thin those exactly.
      if (xCandidates.length > 60) {
        const sampleEvery = Math.ceil(xCandidates.length / 20);
        const widest = Math.max(...xCandidates.filter((_, i) => i % sampleEvery === 0).map((c) => measure(c.label)));
        const spacing = (right - left) / (xCandidates.length - 1);
        const stride = Math.max(1, Math.ceil((widest + m.gap) / Math.max(spacing, 0.01)));
        const lastCandidate = xCandidates.length - 1;
        xCandidates = xCandidates.filter((_, i) => i % stride === 0 || i === lastCandidate);
      }
    }
    // Kept between the plot's left edge (clear of the value-axis labels) and the SVG's right edge.
    const widths = xCandidates.map((c) => measure(c.label));
    const centres = xCandidates.map((c, i) => left + clampCentre(c.x - left, widths[i], width - left));
    const xTicks = thinLabels(centres, widths, m.gap).map((i) => ({ x: centres[i], label: xCandidates[i].label }));

    const endX = positions[last] + dotRoom + m.gap;
    const endLabels = endTexts.map((t) => ({ x: endX, y: t.y, text: t.text }));
    const zeroY = domain.min <= 0 && domain.max >= 0 ? y(0) : null;
    const clip = { x: left - dotRoom, y: top - dotRoom, width: right - left + dotRoom * 2, height: bottom - top + dotRoom * 2 };

    return { positions, top, right, bottom, left, y, zeroY, yTicks, xTicks, endLabels, clip };
  }

  /** The dots of one series: every point with `hasMarkers`, else the last point and any isolated one. */
  private renderDots(values: Array<number | null>, positions: number[], y: (v: number) => number, toneOf: (v: number) => string) {
    const m = this.metrics;
    const lastValue = values.reduce<number>((found, v, i) => (v !== null ? i : found), -1);
    return values.map((v, i) => {
      if (v === null) return nothing;
      const isIsolated = (values[i - 1] ?? null) === null && (values[i + 1] ?? null) === null;
      if (!this.hasMarkers && i !== lastValue && !isIsolated) return nothing;
      return svg`
        <g class="al-c-chart__series--${toneOf(v)}">
          <circle class="al-c-chart__ring" cx=${positions[i]} cy=${y(v)} r=${m.dotRadius + m.ring}></circle>
          <circle class="al-c-chart__dot" cx=${positions[i]} cy=${y(v)} r=${m.dotRadius}></circle>
        </g>
      `;
    });
  }

  /** @internal */
  protected renderMarks(geometry: ALChartGeometry): SVGTemplateResult {
    const g = geometry as ALLineChartGeometry;
    const m = this.metrics;
    const crisp = (v: number) => Math.round(v) + 0.5;
    const baseline = g.zeroY ?? g.bottom;

    const lines = this.resolvedSeries.map((s) => {
      const pixels = s.values.map((v, i) => (v === null ? null : { x: g.positions[i], y: g.y(v) }));
      if (s.isSigned) {
        const signed = signedRuns(s.values, g.positions, g.y);
        return svg`
          <g class="al-c-line-chart__series">
            ${this.hasArea
              ? signed.map((r) => svg`<path class="al-c-line-chart__area al-c-chart__series--${r.sign}" d=${areaPath(r.points, baseline)}></path>`)
              : nothing}
            ${signed.map((r) => svg`<path class="al-c-line-chart__line al-c-chart__series--${r.sign}" d=${linePath(r.points)}></path>`)}
            ${this.renderDots(s.values, g.positions, g.y, (v) => (v < 0 ? 'negative' : 'positive'))}
          </g>
        `;
      }
      return svg`
        <g class="al-c-line-chart__series al-c-chart__series--${s.tone}">
          ${this.hasArea ? svg`<path class="al-c-line-chart__area" d=${areaPath(pixels, baseline)}></path>` : nothing}
          ${runs(pixels).length ? svg`<path class="al-c-line-chart__line" d=${linePath(pixels)}></path>` : nothing}
          ${this.renderDots(s.values, g.positions, g.y, () => s.tone)}
        </g>
      `;
    });

    return svg`
      <g class="al-c-line-chart__grid">
        ${g.yTicks.map((t) => svg`<line class="al-c-chart__grid" x1=${g.left} x2=${g.right} y1=${crisp(t.y)} y2=${crisp(t.y)}></line>`)}
      </g>
      ${g.zeroY !== null
        ? svg`<line class="al-c-chart__zero" x1=${g.left} x2=${g.right} y1=${crisp(g.zeroY)} y2=${crisp(g.zeroY)}></line>`
        : nothing}
      <g class="al-c-line-chart__axis">
        ${g.yTicks.map((t) => svg`<text class="al-c-chart__tick" x=${g.left - m.gap} y=${t.y} dy="0.32em" text-anchor="end">${t.label}</text>`)}
        ${g.xTicks.map((t) => svg`<text class="al-c-chart__tick" x=${t.x} y=${g.bottom + m.gap} dy="0.71em" text-anchor="middle">${t.label}</text>`)}
      </g>
      <svg
        class="al-c-line-chart__marks"
        x=${g.clip.x}
        y=${g.clip.y}
        width=${g.clip.width}
        height=${g.clip.height}
        viewBox="${g.clip.x} ${g.clip.y} ${g.clip.width} ${g.clip.height}"
        overflow="hidden"
      >
        ${lines}
      </svg>
      ${g.endLabels.map((l) => svg`<text class="al-c-line-chart__label" x=${l.x} y=${l.y} dy="0.32em">${l.text}</text>`)}
    `;
  }

  /** @internal */
  protected renderIndicator(geometry: ALChartGeometry, index: number): SVGTemplateResult {
    const g = geometry as ALLineChartGeometry;
    const m = this.metrics;
    const x = g.positions[index];
    return svg`
      <g class="al-c-chart__crosshair" style="transform: translateX(${x}px)">
        <line class="al-c-chart__crosshair-line" x1="0" x2="0" y1=${g.top} y2=${g.bottom}></line>
        ${this.resolvedSeries.map((s) => {
          const v = s.values[index] ?? null;
          if (v === null) return nothing;
          return svg`
            <g class="al-c-chart__crosshair-dot al-c-chart__series--${this.toneOf(s, v)}" style="transform: translateY(${g.y(v)}px)">
              <circle class="al-c-chart__ring" r=${m.dotRadius + m.ring}></circle>
              <circle class="al-c-chart__dot" r=${m.dotRadius}></circle>
            </g>
          `;
        })}
      </g>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALLineChart.el) === undefined) {
  customElements.define(ALLineChart.el, ALLineChart);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-line-chart': ALLineChart;
  }
}
