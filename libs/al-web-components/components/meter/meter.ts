import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { ALElement } from '../ALElement';
import styles from './meter.scss';

type ALMeterStatus = 'info' | 'success' | 'warning' | 'danger';
type ALMeterRegion = 'optimum' | 'suboptimal' | 'even-less-good';

const STATUSES: readonly string[] = ['info', 'success', 'warning', 'danger'];

/** Region -> colour. The region the optimum sits in is good; the far side of it is danger. */
const REGION_STATUS: Record<ALMeterRegion, ALMeterStatus> = {
  optimum: 'success',
  suboptimal: 'warning',
  'even-less-good': 'danger'
};

/**
 * A usable number, or undefined for "unset". A numeric string counts: Lit's `type: Number`
 * converts attributes only, and frameworks that set properties (Svelte, Vue, React 19 on a
 * custom element) pass `value="64"` through as the string "64". An empty or blank string is
 * unset, as is anything that does not parse to a finite number.
 */
const finite = (value: unknown): number | undefined => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

const clamp = (value: number, lower: number, upper: number) => Math.min(Math.max(value, lower), upper);

/**
 * The HTML meter's actual values, with its defaults and clamping: min 0, max 1 (never below
 * min), value 0, low = min, high = max (never below low), optimum = the midpoint. Same order
 * of operations as HTMLMeterElement in Chromium, so a set of attributes normalizes exactly as
 * it would on a native meter.
 */
function normalize(meter: ALMeter) {
  const min = finite(meter.min) ?? 0;
  const max = Math.max(finite(meter.max) ?? 1, min);
  const value = clamp(finite(meter.value) ?? 0, min, max);
  const low = clamp(finite(meter.low) ?? min, min, max);
  const high = clamp(finite(meter.high) ?? max, low, max);
  const optimum = clamp(finite(meter.optimum) ?? (min + max) / 2, min, max);
  return { min, max, value, low, high, optimum };
}

/**
 * The HTML meter's region rule (HTML Standard, the meter element; Chromium's GetGaugeRegion):
 * - optimum within low..high (inclusive): the middle is optimum, either side suboptimal
 * - optimum below low: below low is optimum, low..high suboptimal, above high even less good
 * - optimum above high: above high is optimum, low..high suboptimal, below low even less good
 */
function regionOf({ value, low, high, optimum }: ReturnType<typeof normalize>): ALMeterRegion {
  if (low <= optimum && optimum <= high) {
    return low <= value && value <= high ? 'optimum' : 'suboptimal';
  }
  if (optimum < low) {
    if (value < low) return 'optimum';
    return value <= high ? 'suboptimal' : 'even-less-good';
  }
  if (high < value) return 'optimum';
  return low <= value ? 'suboptimal' : 'even-less-good';
}

/**
 * A gauge for one quantity inside a known range: stock on hand against capacity, how full a
 * warehouse is, margin used against a limit, a quota consumed. It is HTML's meter drawn with
 * the system's tokens: the same `value`, `min`, `max`, `low`, `high` and `optimum`, with the
 * same defaults (min 0, max 1) and the same clamping, exposed as `role="meter"`.
 *
 * Colour is a judgement, derived from the thresholds by the HTML meter's own region rule.
 * Where `optimum` falls says which region is good. Between `low` and `high` (inclusive), the
 * middle is good and either side is a warning. Below `low`, lower is better: under `low` is
 * good, `low` to `high` a warning, above `high` danger. Above `high`, higher is better: over
 * `high` is good, `low` to `high` a warning, under `low` danger. Good draws the success fill.
 * With none of `low`, `high` or `optimum` set, the meter makes no judgement and draws the info
 * fill, where a native meter would draw its "good" colour. `status` overrides all of it.
 *
 * When not to use it:
 * - Progress through a task that will finish (an upload, a multi-step form): use `al-progress`.
 * - A value the user sets by dragging: use `al-range`.
 * - A long list of quantities to compare: put them in `al-table`, one meter per row.
 *
 * Accessibility: `role="meter"` with aria-valuenow, aria-valuemin and aria-valuemax, named by
 * `label`. Always set `label`, including when `isLabelHidden` hides it. `valueText` is both
 * the visible value and aria-valuetext, so what is shown and what is announced cannot disagree.
 * Colour is not announced: when the status matters, say it in `valueText` ("91% full, over
 * the 85% limit").
 *
 * @summary Gauge for a value within a known range (stock level, capacity, quota), coloured by HTML meter thresholds.
 */
export class ALMeter extends ALElement {
  static el = 'al-meter';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The measured value, clamped to the `min`..`max` range as in HTML. Defaults to 0.
   *
   * A number, because the bar is computed from it. The text people read is `valueText`.
   */
  @property({ type: Number })
  accessor value: number = 0;

  /**
   * The lower end of the range. Defaults to 0.
   */
  @property({ type: Number })
  accessor min: number = 0;

  /**
   * The upper end of the range. Defaults to 1, as in HTML, so set it: 100 for a percentage,
   * or the capacity being measured against. A `max` below `min` is treated as `min`.
   */
  @property({ type: Number })
  accessor max: number = 1;

  /**
   * The point below which a value is low. Defaults to `min`; clamped to `min`..`max`.
   */
  @property({ type: Number })
  accessor low: number;

  /**
   * The point above which a value is high. Defaults to `max`; clamped to `low`..`max`.
   */
  @property({ type: Number })
  accessor high: number;

  /**
   * The best value. Which region it falls in (below `low`, between, or above `high`) decides
   * which region is good. Defaults to the midpoint of `min` and `max`.
   */
  @property({ type: Number })
  accessor optimum: number;

  /**
   * Sets the colour directly, overriding the one the thresholds would give.
   *
   * Use it when the judgement comes from somewhere the thresholds cannot express, such as an
   * item marked discontinued. Unset, the colour comes from `low`, `high` and `optimum`.
   * - **info** the no-judgement fill, also what a meter without thresholds draws
   * - **success** a good value
   * - **warning** a value that needs attention
   * - **danger** a value that needs action now
   */
  @property()
  accessor status: 'info' | 'success' | 'warning' | 'danger';

  /**
   * What is being measured, such as "Austin" or "Margin used". It is the meter's accessible name.
   *
   * Always set it, also when `isLabelHidden` hides it visually.
   */
  @property()
  accessor label: string;

  /**
   * Visually hides the label row, the label and `valueText`, keeping both for assistive technology.
   *
   * Use it where the context already names the bar, such as a table column headed "Stock level".
   */
  @property({ type: Boolean })
  accessor isLabelHidden: boolean = false;

  /**
   * The value as people read it, such as "91% full" or "$6,400 of $25,000".
   *
   * Shown at the end of the label row and announced as aria-valuetext. Without it the bar shows
   * no value, and assistive technology reads the bare number.
   */
  @property()
  accessor valueText: string;

  /**
   * Bar thickness and text size.
   * - **sm** a 4px bar with 12px text, for table cells and dense lists
   * - **md** (default) an 8px bar with 14px text
   */
  @property()
  accessor size: 'sm' | 'md' = 'md';

  render() {
    const actual = normalize(this);
    const hasThresholds = [this.low, this.high, this.optimum].some((v) => finite(v) !== undefined);
    const status: ALMeterStatus = STATUSES.includes(this.status)
      ? this.status
      : hasThresholds
        ? REGION_STATUS[regionOf(actual)]
        : 'info';
    const fraction = actual.max <= actual.min ? 0 : (actual.value - actual.min) / (actual.max - actual.min);
    const size = this.size === 'sm' ? 'sm' : 'md';
    const hasHeader = Boolean(this.label) || Boolean(this.valueText);

    const componentClassNames = this.componentClassNames('al-c-meter', {
      'al-c-meter--sm': size === 'sm',
      'al-c-meter--md': size === 'md',
      'al-c-meter--info': status === 'info',
      'al-c-meter--success': status === 'success',
      'al-c-meter--warning': status === 'warning',
      'al-c-meter--danger': status === 'danger',
      'al-c-meter--label-hidden': this.isLabelHidden === true
    });

    return html`
      <div
        class="${componentClassNames}"
        role="meter"
        aria-labelledby=${this.label ? 'label' : nothing}
        aria-valuenow=${actual.value}
        aria-valuemin=${actual.min}
        aria-valuemax=${actual.max}
        aria-valuetext=${this.valueText || nothing}
      >
        ${hasHeader
          ? html`
              <!--
                aria-hidden: the meter already carries this row as its name (aria-labelledby,
                which still resolves through aria-hidden content) and as aria-valuetext.
                Exposed, it was read a second time as loose text after the meter.
              -->
              <div class="al-c-meter__header" aria-hidden="true">
                <span class="al-c-meter__label" id="label">${this.label}</span>
                ${this.valueText ? html`<span class="al-c-meter__value">${this.valueText}</span>` : nothing}
              </div>
            `
          : nothing}
        <div class="al-c-meter__track">
          <div class="al-c-meter__fill" style=${styleMap({ inlineSize: `${fraction * 100}%` })}></div>
        </div>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALMeter.el) === undefined) {
  customElements.define(ALMeter.el, ALMeter);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-meter': ALMeter;
  }
}
