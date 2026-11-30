import { nothing, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALIcon } from '../icon/icon';
import { caretDown, caretUp } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import styles from './delta.scss';

registerIcons({ 'caret-up': caretUp, 'caret-down': caretDown });

/** The word read before the value when `trendLabel` is not set. */
const DEFAULT_TREND_LABEL = { up: 'Up', down: 'Down', none: '' } as const;

/**
 * Caret box per text size. The caret fills about a third of its box, so the box runs a step
 * larger than the text: 12px beside 12px text, 16px (the icon default) beside 14px, 20px
 * beside 16px. That keeps the stroke close to the weight of the digits.
 */
const ICON_SIZE: Record<'sm' | 'md' | 'lg', 'sm' | 'md' | undefined> = { sm: 'sm', md: undefined, lg: 'md' };

/**
 * An inline signed change: a caret for the direction, the change itself in success or danger
 * ink, and tabular figures so a column of changes lines up on its decimal places. Use it
 * wherever a number moved: a price change in a quote header, a P/L cell in a positions table,
 * an index move in a ticker strip, the change under a KPI.
 *
 * `value` is the text you show, already formatted and signed ("+0.42%", "−$985.50"). The
 * component never parses or formats a number, and `trend` is never inferred from that text.
 * Colour follows meaning, not direction: up is success ink and down is danger ink until
 * `isPolarityInverted` marks a metric where lower is better (cost, latency, churn), which swaps
 * only the colours. `trend="none"` draws no caret and neutral ink.
 *
 * When not to use it:
 * - A headline figure with its own label: use `al-stat`, which carries its own trend line.
 * - A status that is not a change (Active, Overdue, Low stock): use `al-badge`.
 * - How full a quantity is against a range or a limit: use `al-meter`.
 *
 * Accessibility: the caret is decorative. The direction is a visually hidden word read before
 * the value ("Up +0.42%"), so it never depends on colour or on the glyph; `trendLabel`
 * replaces that word, for translation. Whether the change is good or bad is carried by colour
 * only and is not announced, so the value or the text around it has to make that clear.
 *
 * @summary Inline signed change (price move, P/L, KPI delta): direction caret, success or danger ink, tabular figures.
 */
export class ALDelta extends ALElement {
  static el = 'al-delta';

  private elementMap = register({
    elements: [[ALIcon.el, ALIcon]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The change to display, already formatted and signed, such as "+0.42%" or "−$985.50".
   *
   * A string on purpose: you own locale formatting, the sign and the unit. Nothing renders
   * until it is set.
   */
  @property()
  accessor value: string;

  /**
   * Which way the value moved. It is never inferred from the text of `value`.
   * - **none** (default) no caret and neutral ink: unchanged, or a change with no direction
   * - **up** an up caret, in success ink (danger ink with `isPolarityInverted`)
   * - **down** a down caret, in danger ink (success ink with `isPolarityInverted`)
   */
  @property()
  accessor trend: 'up' | 'down' | 'none' = 'none';

  /**
   * Marks a metric where a lower number is better, so down reads as success and up as danger.
   *
   * Use it for cost, latency, churn or an error rate. Only the colour changes: the caret and
   * the announced direction still follow `trend`.
   */
  @property({ type: Boolean })
  accessor isPolarityInverted: boolean = false;

  /**
   * Text size, matched to the type the change sits beside.
   * - **sm** 12px: a footnote, or the change line under a KPI
   * - **md** (default) 14px: a table cell or running text
   * - **lg** 16px: a quote header beside a large price
   */
  @property()
  accessor size: 'sm' | 'md' | 'lg' = 'md';

  /**
   * The word assistive technology reads before the value, replacing the default "Up" or "Down".
   *
   * Set it to translate the direction or to use the metric's own words ("Gained", "Fell");
   * keep it in step with `trend`. With `trend="none"` nothing is read unless this is set.
   */
  @property()
  accessor trendLabel: string;

  render() {
    if (!this.value) {
      return html`` as TemplateResult<1>;
    }

    const trend = this.trend === 'up' || this.trend === 'down' ? this.trend : 'none';
    const size = this.size === 'sm' || this.size === 'lg' ? this.size : 'md';
    // Favourable = success ink. Polarity flips the colour mapping only.
    const isFavourable = trend === 'none' ? null : (trend === 'up') !== (this.isPolarityInverted === true);
    const announced = this.trendLabel ?? DEFAULT_TREND_LABEL[trend];

    const componentClassNames = this.componentClassNames('al-c-delta', {
      'al-c-delta--sm': size === 'sm',
      'al-c-delta--md': size === 'md',
      'al-c-delta--lg': size === 'lg',
      'al-c-delta--positive': isFavourable === true,
      'al-c-delta--negative': isFavourable === false,
      'al-c-delta--neutral': isFavourable === null
    });

    return html`
      <span class="${componentClassNames}">
        ${trend !== 'none'
          ? html`
              <${this.iconEl}
                class="al-c-delta__icon"
                name=${trend === 'up' ? 'caret-up' : 'caret-down'}
                size=${ICON_SIZE[size] ?? nothing}
                aria-hidden="true"
              ></${this.iconEl}>
            `
          : nothing}
        ${announced ? html`<span class="al-c-delta__trend">${announced} </span>` : nothing}
        <span class="al-c-delta__value">${this.value}</span>
      </span>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALDelta.el) === undefined) {
  customElements.define(ALDelta.el, ALDelta);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-delta': ALDelta;
  }
}
