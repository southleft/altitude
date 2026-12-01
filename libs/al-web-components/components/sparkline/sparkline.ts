import { html, nothing, PropertyValues, svg, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { ALElement } from '../ALElement';
import { jsonAttribute, numberFormat, readNumber, reportInvalidJson, resolveLocale, warnOnce } from '../chart/chart-format';
import { areaPath, linearScale, linePath } from '../chart/chart-scale';
import styles from './sparkline.scss';

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * A word-sized trend line: the shape of a series beside the number it explains, with no axes,
 * labels or interaction. Use it in a KPI tile under the value, in a table column ("30 days"),
 * or anywhere the direction and shape of a recent history matter more than its exact values.
 *
 * Give it `values`, oldest first, as a JSON attribute or a JS array of numbers; `null` is a gap.
 * The line fills the width it is given and the height of `size`. Without `trend` it is drawn in
 * the muted colour with the latest point in the accent colour, so it supports the number beside
 * it instead of competing with it. With `trend` it takes the positive or negative colour.
 * `trend` is never inferred from the values, because whether a series is "up" depends on its
 * reference point (the previous close, a target, the start of the period), which is yours to
 * decide, as it is for `al-delta`. `isPolarityInverted` marks a metric where lower is better and
 * swaps only the colours.
 *
 * When not to use it:
 * - When readers need values, dates or a comparison of series: use `al-line-chart`, which has
 *   axes, a legend, a crosshair and a table view.
 * - For a single current value: use `al-stat` or `al-delta`. A sparkline supports a number; it
 *   does not replace one.
 * - For a level against a limit: use `al-meter`.
 *
 * Accessibility: rendered as `role="img"`. Its accessible name is `label` followed by a summary
 * computed from the values, written with `valueFormat`: "Inventory value, last 7 weeks: from
 * $2.31M to $2.48M, low $2.31M, high $2.48M". `summary` replaces the computed part, to translate
 * it or say what matters more. Colour is not announced, so put the judgement in the text beside
 * the sparkline (an `al-delta`, a stat's change line). The sparkline is not focusable.
 *
 * @summary Word-sized trend line for KPI tiles and table cells; muted by default, positive or negative with trend.
 */
export class ALSparkline extends ALElement {
  static el = 'al-sparkline';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The numbers to draw, oldest first, as a JSON attribute or a JS array: `[2.31,2.35,2.33,2.48]`.
   *
   * `null` is a gap in the line, and a numeric string is read as a number. Twelve to thirty
   * points read well at this size; a single value draws only the latest-point dot.
   */
  @property({ type: Array, converter: jsonAttribute('values') })
  accessor values: Array<number | null>;

  /**
   * What the line shows, over what period: "Inventory value, last 7 weeks". It is the start of
   * the accessible name; the summary of the values follows it.
   *
   * Always set it. Do not repeat the numbers here: the summary already reads them.
   */
  @property()
  accessor label: string;

  /**
   * Replaces the computed summary that follows `label` in the accessible name ("from $2.31M to
   * $2.48M, low $2.31M, high $2.48M"). Set it to translate that sentence, or to say what matters
   * more, such as "up 7% since Monday".
   */
  @property()
  accessor summary: string;

  /**
   * Which way the series moved, which colours the line. It is never inferred from `values`.
   * - **none** (default) the muted colour, with the latest point in the accent colour
   * - **up** the positive colour (the negative colour with `isPolarityInverted`)
   * - **down** the negative colour (the positive colour with `isPolarityInverted`)
   */
  @property()
  accessor trend: 'up' | 'down' | 'none' = 'none';

  /**
   * Marks a metric where a lower number is better (cost, latency, low-stock items), so a rise is
   * drawn in the negative colour and a fall in the positive one. Only the colour changes.
   */
  @property({ type: Boolean })
  accessor isPolarityInverted: boolean = false;

  /**
   * Fills the area under the line with a wash of the line's colour. Suits a single hero figure;
   * in a column of sparklines, the plain line reads more calmly.
   */
  @property({ type: Boolean })
  accessor hasArea: boolean = false;

  /**
   * Height. The width is always the container's.
   * - **sm** (default) 24px, beside running text and in table cells
   * - **md** 40px, under a KPI value in `al-stat`
   */
  @property()
  accessor size: 'sm' | 'md' = 'sm';

  /**
   * How the numbers in the computed summary are written, as a JSON attribute of
   * `Intl.NumberFormat` options: `{"style":"currency","currency":"USD","notation":"compact"}`.
   */
  @property({ type: Object, converter: jsonAttribute('valueFormat') })
  accessor valueFormat: Intl.NumberFormatOptions;

  /**
   * The BCP 47 locale of the summary's numbers. Defaults to the nearest `lang` attribute above
   * the sparkline, then to the browser's locale.
   */
  @property()
  accessor locale: string;

  protected willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has('values') || changed.has('valueFormat')) {
      reportInvalidJson(this, this.values);
      reportInvalidJson(this, this.valueFormat);
    }
    if ((changed.has('label') || !this.hasUpdated) && !this.label) {
      warnOnce(this, 'Set label to say what the line shows; without it the accessible name is only the summary of its values.');
    }
  }

  /** The values as numbers, `null` for a gap. */
  private get readValues(): Array<number | null> {
    if (!Array.isArray(this.values)) return [];
    let unreadable = 0;
    const read = this.values.map((v) => {
      const n = readNumber(v);
      if (n === null && v !== null && v !== undefined) unreadable += 1;
      return n;
    });
    if (unreadable) warnOnce(this, `${unreadable} values are not numbers and are drawn as gaps.`);
    return read;
  }

  /** The computed summary: first and last values, then the range. */
  private computedSummary(values: number[]): string {
    if (!values.length) return 'no data';
    const format = numberFormat(this, resolveLocale(this, this.locale), this.valueFormat, 'valueFormat');
    const f = (v: number) => format.format(v);
    if (values.length === 1) return f(values[0]);
    const first = values[0];
    const last = values[values.length - 1];
    return `from ${f(first)} to ${f(last)}, low ${f(Math.min(...values))}, high ${f(Math.max(...values))}`;
  }

  render() {
    const values = this.readValues;
    const finite = values.filter((v): v is number => v !== null);
    const summary = this.summary || this.computedSummary(finite);
    const name = this.label ? `${this.label}: ${summary}` : capitalise(summary);

    const trend = this.trend === 'up' || this.trend === 'down' ? this.trend : 'none';
    const isFavourable = trend === 'none' ? null : (trend === 'up') !== (this.isPolarityInverted === true);
    const componentClassNames = this.componentClassNames('al-c-sparkline', {
      'al-c-sparkline--sm': this.size !== 'md',
      'al-c-sparkline--md': this.size === 'md',
      'al-c-sparkline--positive': isFavourable === true,
      'al-c-sparkline--negative': isFavourable === false,
      'al-c-sparkline--neutral': isFavourable === null
    });

    // Drawn in a 100 x 100 box stretched to the element; the stroke does not scale with it.
    const count = values.length;
    const lo = finite.length ? Math.min(...finite) : 0;
    const hi = finite.length ? Math.max(...finite) : 0;
    const x = linearScale(0, Math.max(1, count - 1), 0, 100);
    const y = linearScale(lo, hi, 100, 0);
    const points = values.map((v, i) => (v === null ? null : { x: count > 1 ? x(i) : 50, y: y(v) }));
    const lastIndex = points.reduce<number>((found, p, i) => (p ? i : found), -1);
    const latest = lastIndex >= 0 ? points[lastIndex] : null;

    return html`
      <span class="${componentClassNames}" role="img" aria-label=${name}>
        <span class="al-c-sparkline__plot">
          ${finite.length > 1
            ? html`
                <svg class="al-c-sparkline__svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                  ${this.hasArea ? svg`<path class="al-c-sparkline__area" d=${areaPath(points, 100)}></path>` : nothing}
                  <path class="al-c-sparkline__line" d=${linePath(points)} vector-effect="non-scaling-stroke"></path>
                </svg>
              `
            : nothing}
          ${latest
            ? html`<span class="al-c-sparkline__point" style=${styleMap({ left: `${latest.x}%`, top: `${latest.y}%` })}></span>`
            : nothing}
        </span>
      </span>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSparkline.el) === undefined) {
  customElements.define(ALSparkline.el, ALSparkline);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-sparkline': ALSparkline;
  }
}
