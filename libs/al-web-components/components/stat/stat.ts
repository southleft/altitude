import { nothing, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALIcon } from '../icon/icon';
import { caretDown, caretUp } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import styles from './stat.scss';

registerIcons({ 'caret-up': caretUp, 'caret-down': caretDown });

/**
 * A KPI tile: one headline value with its label, an optional change line (a direction caret and
 * the delta text, coloured by whether the change is good), an optional word-sized chart and an
 * optional footnote. Use it for the figures a dashboard leads with: inventory value, open
 * orders, portfolio value, uptime.
 *
 * `value` and `delta` are text you format: the component never parses or formats a number.
 * `trend` is set explicitly, never inferred from `delta`. Up is success ink and down is danger
 * ink until `isPolarityInverted` marks a metric where lower is better (cost, latency, churn),
 * which swaps only the colours. `size="lg"` is the hero figure: use it for the one number the
 * page is about, and `md` (the default) for the tiles around it.
 *
 * Put an `al-sparkline` (the value's recent shape) or an `al-meter` (the value against a limit)
 * in `slot="chart"`; it renders under the change line, full width. Place tiles side by side with
 * `al-layout variant="grid"` and `.al-u-grid__item` span classes on each `al-stat`, never page
 * CSS.
 *
 * When not to use it:
 * - A change inside running text or a table cell: use `al-delta`.
 * - A level against a capacity, on its own: use `al-meter`.
 * - Many values to compare, sort or scan: use `al-table`.
 * - A series people need to read values from: use `al-line-chart`.
 *
 * Accessibility: the caret is decorative; the direction is read as visually hidden text before
 * the delta ("Trending up, +12%"), so it never depends on colour or the glyph. Whether the change
 * is good is carried by colour only, so let `delta` or `description` say it when it matters. The
 * slotted chart keeps its own name: give the sparkline or meter a `label`.
 *
 * @summary KPI tile: value, label, trend and delta, an optional sparkline or meter (slot chart), md or lg (hero) size.
 *
 * @slot icon - Optional leading icon, rendered above the value.
 * @slot chart - Optional word-sized chart under the change line: an `al-sparkline` (the value's recent history) or an `al-meter` (the value against a limit). It takes the tile's full width; give it its own `label`.
 * @csspart container - The tile: border, padding and background.
 * @csspart value - The headline value.
 * @csspart trend - The change line: caret and delta text.
 * @csspart chart - The box that holds the `chart` slot.
 * @cssproperty --al-stat-value-color - Text color of the value. Defaults to `--al-theme-color-content-neutral-default`.
 */
export class ALStat extends ALElement {
  static el = 'al-stat';

  private elementMap = register({
    elements: [[ALIcon.el, ALIcon]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The display value, e.g. "1,234" or "$4.2M". Typed as a string — the
   * consumer owns locale formatting, digit grouping, and unit suffixes.
   */
  @property()
  accessor value: string;

  /**
   * The metric's label, e.g. "Active users".
   */
  @property()
  accessor label: string;

  /**
   * Optional footnote rendered last, below the change line and the chart, such as the period or
   * the time of the reading ("As of 3:59 PM ET", "Trailing 90 days").
   */
  @property()
  accessor description: string;

  /**
   * Trend direction. Never inferred from `delta`.
   * - **none** (default) No trend indicator is rendered
   * - **up** Renders an up chevron, in success ink (danger with `isPolarityInverted`)
   * - **down** Renders a down chevron, in danger ink (success with `isPolarityInverted`)
   */
  @property()
  accessor trend: 'up' | 'down' | 'none' = 'none';

  /**
   * The delta text, e.g. "+12%". Renders next to the trend chevron. The
   * trend row only renders when this is a non-empty string.
   */
  @property()
  accessor delta: string;

  /**
   * Marks a metric where a lower number is better (cost, latency, churn), so down reads as
   * success and up as danger. Only the colour changes: the chevron and the "Trending up/down"
   * text always follow `trend`. Same name and meaning as on `al-delta` and `al-sparkline`, so
   * set it on a slotted sparkline too.
   */
  @property({ type: Boolean })
  accessor isPolarityInverted: boolean = false;

  /**
   * Flips ONLY the success/danger color mapping for metrics where a lower
   * number is better (cost, latency, churn).
   *
   * @deprecated Use `isPolarityInverted`, the name `al-delta` and `al-sparkline` share. `invertPolarity` still works; either one inverts.
   */
  @property({ type: Boolean })
  accessor invertPolarity: boolean;

  /**
   * The tile's scale.
   * - **md** (default) the value in display-sm type (32px in Altitude), for a band of KPI tiles
   * - **lg** the hero figure: the value in display-lg type (48px in Altitude) with a larger label
   *   and change line, for the one number the page is about. Use one per dashboard.
   *
   * Both values step down a size below the md breakpoint, as the display type scale does.
   */
  @property()
  accessor size: 'md' | 'lg' = 'md';

  private get hasIcon(): boolean {
    return this.slotNotEmpty('icon');
  }

  private get hasChart(): boolean {
    return this.slotNotEmpty('chart');
  }

  render() {
    const isPolarityInverted = this.isPolarityInverted === true || this.invertPolarity === true;
    const isLarge = this.size === 'lg';
    const componentClassNames = this.componentClassNames('al-c-stat', {
      'al-c-stat--lg': isLarge,
      'al-c-stat--trend-up': this.trend === 'up',
      'al-c-stat--trend-down': this.trend === 'down',
      'al-c-stat--invert-polarity': isPolarityInverted
    });

    const trendLabel = this.trend === 'up' ? 'Trending up,' : this.trend === 'down' ? 'Trending down,' : '';

    return html`
      <div class="${componentClassNames}" part="container">
        <div class="al-c-stat__icon" ?hidden=${!this.hasIcon}>
          <slot name="icon" @slotchange=${() => this.requestUpdate()}></slot>
        </div>
        <span class="al-c-stat__value" part="value">${this.value}</span>
        <span class="al-c-stat__label">${this.label}</span>
        ${this.delta
          ? html`
              <div class="al-c-stat__trend" part="trend">
                ${this.trend !== 'none'
                  ? html`
                      <${this.iconEl}
                        class="al-c-stat__trend-icon"
                        name=${this.trend === 'up' ? 'caret-up' : 'caret-down'}
                        size=${isLarge ? nothing : 'sm'}
                        aria-hidden="true"
                      ></${this.iconEl}>
                    `
                  : ''}
                ${trendLabel ? html`<span class="al-u-is-vishidden">${trendLabel}</span>` : ''}
                <span>${this.delta}</span>
              </div>
            `
          : ''}
        <div class="al-c-stat__chart" part="chart" ?hidden=${!this.hasChart}>
          <slot name="chart" @slotchange=${() => this.requestUpdate()}></slot>
        </div>
        ${this.description ? html`<p class="al-c-stat__description">${this.description}</p>` : ''}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALStat.el) === undefined) {
  customElements.define(ALStat.el, ALStat);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-stat': ALStat;
  }
}
