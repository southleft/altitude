import { html, PropertyValues, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './progress.scss';

/**
 * A determinate progress indicator for a task with a known amount of work: a
 * bar by default, or a small ring with `isCircle`. It shows how far
 * `currentProgress` has got toward `endProgress`, optionally with a visible
 * percentage or "done / total" label.
 *
 * Use it for uploads, imports, multi-step jobs, or a countdown: set
 * `endProgress` below the starting `currentProgress` and it counts down, and
 * `duration` animates the value to `endProgress` over that many seconds.
 * Update it by setting `currentProgress`, or call `change(delta)`.
 *
 * Do not use it when the amount of work is unknown (use `al-spinner`), as a
 * placeholder while content loads (use `al-skeleton`), or to show a
 * measurement that is not task progress, such as a stock level or a capacity:
 * it always announces itself as a progress bar and always uses the primary
 * fill, so it cannot signal low or high states.
 *
 * Accessibility: renders `role="progressbar"` with `aria-valuenow`,
 * `aria-valuemin` (0), `aria-valuemax` (the value the bar fills against) and
 * `aria-valuetext` (the label text), named by `labelAria`. The label stays in
 * the accessibility tree when `showLabel` is off.
 *
 * @summary A linear or circular progress indicator for a task of known length.
 *
 * @fires {CustomEvent<{ label: string }>} onProgressChange - Fired by `change()` after it adjusts `currentProgress`. `e.detail.label` is the rendered label text ("45%" or "45 / 100"), not the number. Not fired when `currentProgress` is set directly or animated by `duration`.
 *
 * @cssproperty --al-progress-track-height - Height of the linear bar's track and fill. Defaults to `6px`.
 */
export class ALProgress extends ALElement {
  static el = 'al-progress';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Whether to draw a circular indicator instead of the linear bar. Its size comes from `circleSize`.
   */
  @property({ type: Boolean })
  accessor isCircle: boolean = false;

  /**
   * The diameter of the circular indicator; it applies only with `isCircle`.
   * - **sm** 16px, and what an omitted `circleSize` renders — named so the axis
   *   is expressible in code rather than living as the absence of a value
   * - **md** 24px
   * - **lg** 32px
   * - **xl** 40px
   */
  @property()
  accessor circleSize: 'sm' | 'md' | 'lg' | 'xl';

  /**
   * Whether the label (a percentage, or a ratio with `labelType="ratio"`) is visible next to the
   * indicator, set in body-sm whatever the surrounding text. Hidden, it is still read by assistive
   * technology.
   */
  @property({ type: Boolean })
  accessor showLabel: boolean = false;

  /**
   * Set to `ratio` to label the progress as "current / end" (for example "3 / 10"). Omit it for a
   * percentage label ("30%").
   */
  @property({ type: String })
  accessor labelType: 'ratio';

  /**
   * How many seconds to animate `currentProgress` from its starting value to `endProgress` after
   * the first render. Defaults to 0, which does not animate.
   */
  @property({ type: Number })
  accessor duration: number = 0;

  /**
   * The amount of work done, in the same units as `endProgress`. Defaults to 0. The fill and the
   * label follow it on every update.
   */
  @property({ type: Number })
  accessor currentProgress: number = 0;

  /**
   * The value at which the task is complete. Defaults to 100. When it is below the starting
   * `currentProgress`, the indicator counts down toward it instead.
   */
  @property({ type: Number })
  accessor endProgress: number = 100;

  /**
   * The accessible name of the progress bar. Defaults to "progress", which says nothing about the
   * task: always set it to what is progressing, such as "Import progress".
   */
  @property()
  accessor labelAria: string = 'progress';

  /**
   * The value at which the progress started
   * - Default is 0
   */
  @state()
  private accessor initialProgress: number = 0;

  /**
   * Is Reversed?
   * - **true** Depicts decrementing progress from 100 to 0 percent
   * - **false** Depicts incrementing progress from 0 to 100 percent
   */
  @state()
  private accessor isReversed: boolean = false;

  /**
   * Start timestamp
   * - Used to animate progress when a duration has been set
   */
  @state()
  private accessor startTimestamp: any = performance.now();

  /**
   * Calculates the circumference of a circular progress indicator
   * @returns {number} The circumference value
   * @internal
   */
  get _circumference() {
    if (this.isCircle) {
      let radius;

      switch (this.circleSize) {
        case 'md':
          radius = 12;
          break;
        case 'lg':
          radius = 16;
          break;
        case 'xl':
          radius = 20;
          break;
        // `sm` falls through: it IS the unset default, now named.
        case 'sm':
        default:
          radius = 8;
      }

      return 2 * Math.PI * radius;
    }
  }

  /**
   * Used to scale the circular progress fill to the correct size
   * @returns {number} The scale value for the circle size
   * @internal
   */
  get _circleScale() {
    if (this.isCircle) {
      switch (this.circleSize) {
        case 'md':
          return 0.667;
        case 'lg':
          return 0.5;
        case 'xl':
          return 0.4;
        // `sm` falls through: it IS the unset default, now named.
        case 'sm':
        default:
          return 1;
      }
    }
  }

  /**
   * The fraction (0–1) of the range covered by `currentProgress`.
   * - **default** progress counts up from 0 to `endProgress`
   * - **reversed** progress counts down from its initial value to `endProgress`
   *
   * Derived from `currentProgress` on every read, so the fill reflects the
   * property (or attribute) on first render and on every later update, not
   * only after `change()` or the duration animation has run.
   */
  private get _fraction(): number {
    const denominator = this.isReversed ? this.initialProgress : this.endProgress;
    if (!denominator) {
      return 0;
    }
    return Math.min(Math.max((this.currentProgress ?? 0) / denominator, 0), 1);
  }

  /**
   * The percentage value of the current progress, rounded down
   */
  private get currentPercentage(): number {
    return Math.floor(this._fraction * 100);
  }

  /**
   * Stroke dash offset
   * - Controls the fill for the circular progress indicator
   * - Find the change in pixels from the current progress, scale it, and
   *   subtract it from the circumference
   */
  private get strokeDashOffset(): number {
    return this._circumference - this._circumference * this._fraction * this._circleScale;
  }

  /**
   * The progress label, displayed as a percentage or ratio of units
   * @returns {string} The progress label
   * @internal
   */
  get _label() {
    let label: string;

    if (this.labelType === 'ratio') {
      const denominator = this.isReversed ? this.initialProgress.toLocaleString() : this.endProgress.toLocaleString();
      label = `${this.currentProgress.toLocaleString()} / ${denominator}`;
    } else {
      label = `${this.currentPercentage}%`;
    }

    return label;
  }

  /**
   * Constructor
   * - Binds the animation fill method to the component class
   */
  constructor() {
    super();
    this.animateFillDuration = this.animateFillDuration.bind(this);
  }

  /**
   * Updates the circular progress indicator's stroke-dashoffset to reflect the current progress
   * @deprecated The circle is now derived from `currentProgress` on every render; calling this
   * only requests an update. Kept so existing callers do not break.
   */
  updateCircle() {
    this.requestUpdate();
  }

  /**
   * Animates the progress indicator fill when a duration is provided
   * 1. Calculate the elapsed time
   * 2. Calculate the new progress value based on the elapsed time
   * 3. Set the current progress after checking that:
   * - **default** it is not more than the progress end value of 100
   * - **reversed** it is not less that the progress end value of 0
   * 4. Continue the animation until progress reaches its end value
   *    (the fill and label are derived from currentProgress at render time)
   * @internal
   */
  animateFillDuration() {
    /* 1 */
    const now = performance.now();
    const elapsed = now - this.startTimestamp;
    /* 2 */
    const durationMs = this.duration * 1000;
    const newProgress = this.isReversed
      ? this.initialProgress - (elapsed / durationMs) * this.initialProgress
      : (elapsed / durationMs) * this.endProgress;
    /* 3 */
    this.currentProgress = this.isReversed ? Math.max(newProgress, this.endProgress) : Math.min(newProgress, this.endProgress);
    /* 4 */
    const stopAnimation = this.isReversed ? this.currentProgress <= this.endProgress : this.currentProgress >= this.endProgress;
    if (!stopAnimation) {
      requestAnimationFrame(this.animateFillDuration);
    }
  }

  /**
   * Will update lifecycle method
   * - Before the first render, capture the starting value and whether the
   *   progress counts down, so the first render already draws the right fill
   * 1. Set initial progress to the current progress value
   * 2. Determine if the progress is reversed
   */
  willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (!this.hasUpdated) {
      this.initialProgress = this.currentProgress; /* 1 */
      this.isReversed = this.endProgress < this.initialProgress; /* 2 */
    }
  }

  /**
   * First updated lifecycle method
   * - If the progress is based on duration, start the fill animation
   */
  firstUpdated() {
    if (this.duration) {
      requestAnimationFrame(this.animateFillDuration);
    }
  }

  /**
   * Add `changeValue` (default 1; negative to count down) to `currentProgress` unless the progress
   * has already reached `endProgress`, then fire `onProgressChange` with the new label.
   * @param {number} changeValue The positive or negative number by which to change the progress
   * 1. Check whether or not the progress has reached its end
   * 2. If not, update the current progress value
   * 3. Dispatch the custom event (the fill, label and percentage derive from currentProgress)
   * - The label is dispatched with the custom event so that it can be displayed in other components as needed
   */
  public change(changeValue: number = 1) {
    /* 1 */
    const continueProgress = this.isReversed ? this.currentProgress > this.endProgress : this.currentProgress < this.endProgress;

    if (continueProgress) {
      this.currentProgress += changeValue; /* 2 */
    }

    /* 3 */
    this.dispatch({
      eventName: 'onProgressChange',
      detailObj: {
        label: this._label
      }
    });
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-progress', {
      // Applied for an OMITTED circleSize too: sm IS the unset default, now named.
      'al-is-circle-sm': this.circleSize === 'sm' || !this.circleSize,
      'al-is-circle-md': this.circleSize === 'md',
      'al-is-circle-lg': this.circleSize === 'lg',
      'al-is-circle-xl': this.circleSize === 'xl',
      'al-has-label': this.showLabel === true
    });

    /*
     * The range the fill is drawn against, so assistive technology computes the same percentage
     * the bar shows. Only `aria-valuenow` used to be rendered, which AT reads against an implied
     * 0–100: a 3-of-10 bar was announced as 3%. A countdown fills against its starting value.
     */
    const valueMax = this.isReversed ? this.initialProgress : this.endProgress;

    return html`
      <div
        class="${componentClassNames}"
        role="progressbar"
        aria-label=${this.labelAria}
        aria-valuenow=${this.currentProgress}
        aria-valuemin="0"
        aria-valuemax=${valueMax}
        aria-valuetext=${this._label}
      >
        ${this.isCircle
          ? html`
              <div class="al-c-progress__track--circle"></div>
              <svg class="al-c-progress__fill--circle" xmlns="http://www.w3.org/2000/svg">
                <circle
                  cx="8"
                  cy="8"
                  r="8"
                  stroke-width="4px"
                  style="stroke-dasharray: ${this._circumference}; stroke-dashoffset: ${this.strokeDashOffset}"
                />
              </svg>
            `
          : html`
              <div class="al-c-progress__track">
                <div class="al-c-progress__fill" style="width: ${this.currentPercentage}%"></div>
              </div>
            `}
        <div class="al-c-progress__label${this.showLabel ? '' : ' al-is-u-vishidden'}">${this._label}</div>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALProgress.el) === undefined) {
  customElements.define(ALProgress.el, ALProgress);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-progress': ALProgress;
  }
}
