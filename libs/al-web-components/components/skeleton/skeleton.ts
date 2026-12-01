import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './skeleton.scss';

/**
 * A pulsing grey placeholder that stands in for content while it loads, so
 * the page keeps its final layout instead of jumping when the data arrives.
 * Compose several to sketch what is coming: bars for lines of text, a circle
 * for an avatar, a square for a thumbnail or chart.
 *
 * Sizing: with no `width` the placeholder fills its container's width; with no
 * `height` it is a single text-line bar (about 16px tall). `width` and
 * `height` are numbers of PIXELS. `variant="circle"` / `"square"` keep a 1:1
 * aspect ratio, so give them a `width` (their height follows it). For other
 * units, set `--al-skeleton-width` / `--al-skeleton-height` from CSS instead.
 *
 * Accessibility: it renders no text and no role, so screen readers ignore it.
 * Put `aria-busy="true"` on the region that is loading and announce the wait
 * once (for example with an `<al-spinner label="…">` or visually hidden text);
 * swap the skeletons for the real content and clear `aria-busy` when done.
 *
 * Do not use it for: a wait whose duration or layout you cannot predict
 * (use `<al-spinner>`); measurable progress (use `<al-progress>`); an empty
 * result set (use `<al-empty-state>`).
 *
 * @summary Pulsing placeholder that previews the layout of loading content.
 *
 * @cssproperty --al-skeleton-width - Width of the placeholder, any CSS length (default `100%`). The `width` attribute writes it as an inline style in px, which overrides a stylesheet value.
 * @cssproperty --al-skeleton-height - Height of the placeholder, any CSS length (default `auto`: one text line). The `height` attribute writes it as an inline style in px.
 */
export class ALSkeleton extends ALElement {
  static el = 'al-skeleton';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Shape of the placeholder. Unset (the default) is a rounded rectangle —
   * a text-line bar.
   * - **circle** a circle (1:1), e.g. for an avatar; set `width`
   * - **square** a square (1:1) with rounded corners, e.g. for a thumbnail; set `width`
   */
  @property()
  accessor variant: 'circle' | 'square';

  /**
   * Width in pixels, as a number (`width="240"`). Unset fills the
   * container's width (100%).
   */
  @property({ type: Number })
  accessor width: number;

  /**
   * Height in pixels, as a number (`height="80"`). Unset is one text line
   * (about 16px), or the `width` for `circle` / `square`.
   */
  @property({ type: Number })
  accessor height: number;

  /**
   * Updated lifecycle: (re)apply `width` / `height` whenever they change, not
   * only on the first render.
   */
  updated(changedProperties: Map<string, unknown>) {
    if (changedProperties.has('width') || changedProperties.has('height')) {
      this.setWidthHeight();
    }
  }

  /** The inline custom properties this component wrote (so only ours are removed). */
  private appliedSizes = new Set<string>();

  /**
   * Write `width` / `height` to the `--al-skeleton-width` / `--al-skeleton-height`
   * custom properties in px, and remove them when the attribute is cleared.
   * Only a value this component wrote is removed: an inline
   * `style="--al-skeleton-width: 60%"` (the documented way to use other units)
   * survives a `height` change, as dialog/drawer `setWidth` already do.
   * @internal
   */
  setWidthHeight() {
    const apply = (name: string, value: number) => {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        this.style.setProperty(name, `${value}px`);
        this.appliedSizes.add(name);
      } else if (this.appliedSizes.has(name)) {
        this.style.removeProperty(name);
        this.appliedSizes.delete(name);
      }
    };
    apply('--al-skeleton-width', this.width);
    apply('--al-skeleton-height', this.height);
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-skeleton', {
      'al-c-skeleton--circle': this.variant === 'circle',
      'al-c-skeleton--square': this.variant === 'square'
    });

    return html` <div class="${componentClassNames}"></div> `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSkeleton.el) === undefined) {
  customElements.define(ALSkeleton.el, ALSkeleton);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-skeleton': ALSkeleton;
  }
}
