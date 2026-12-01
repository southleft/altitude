import { html, PropertyValues, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './badge.scss';

/**
 * A short, non-interactive label for a status, category or count, such as "Active", "Low stock",
 * "v2.0" or "12". Tone comes from `variant` (neutral by default, or info, success, warning, danger);
 * `isDot` shrinks it to a dot, and `position` pins it to a corner of its parent, like a notification
 * marker on an icon button.
 *
 * When not to use it:
 * - Something the user can click, remove or toggle: use `al-chip`, `al-button` or `al-toggle-button`.
 * - A message that needs a sentence and possibly an action: use `al-alert`.
 * - A figure with a label and a trend: use `al-stat`.
 *
 * Accessibility: a badge is plain text to assistive technology, with no role of its own. A dot hides
 * its text visually but keeps it readable by screen readers, so always put the status text in the slot;
 * colour alone is not announced.
 *
 * @summary Short non-interactive status, category or count label; can render as a dot.
 *
 * @slot - The badge text. Keep it to a word or two, or a number. Still required with `isDot`, where
 * it is visually hidden but read by screen readers.
 *
 * @cssproperty --al-badge-transform - Offset of a badge positioned `bottom-right`. Defaults to `translate(50%, 50%)`, centring it on the corner; `al-avatar` sets `none` to tuck its status dot inside the circle.
 * @cssproperty --al-badge-border-width - Width of the ring drawn around a dot badge. Defaults to `0` (no ring).
 * @cssproperty --al-badge-outline-color - Colour of the ring drawn around a dot badge. Defaults to the neutral background, so the ring reads as a cut-out against the surface behind it.
 */
export class ALBadge extends ALElement {
  static el = 'al-badge';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Renders the badge as a small dot instead of a text pill.
   *
   * The slotted text stays in the accessibility tree, visually hidden, so keep a label in the slot.
   */
  @property({ type: Boolean })
  accessor isDot: boolean;

  /**
   * Tone of the badge: neutral (the default), info, success, warning or danger.
   *
   * - **neutral** renders the non-status badge, and is what an omitted
   *   `variant` renders — named so the axis is expressible in code the way the
   *   Figma set names it, rather than living as the absence of a value
   * - **info** renders a badge with info state treatment
   * - **success** renders a badge with success state treatment
   * - **warning** renders a badge with warning state treatment
   * - **danger** renders a badge with danger state treatment
   */
  @property()
  accessor variant: 'neutral' | 'info' | 'success' | 'warning' | 'danger';

  /**
   * Pins the badge to a corner of its parent element, centred on that corner.
   *
   * Side effect: the badge sets `position: relative` inline on its parent element so the corner
   * offsets resolve against it. Leave it unset for a badge that sits in the text flow.
   * - **top-left** places the badge to the top left
   * - **top-right** places the badge to the top right
   * - **bottom-left** places the badge to the bottom left
   * - **bottom-right** places the badge to the bottom right
   */
  @property()
  accessor position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

  /**
   * Re-apply the parent side effect whenever `position` changes (it used to
   * run once, in firstUpdated, so a position set later had no anchor).
   */
  updated(changed: PropertyValues<this>) {
    if (changed.has('position')) {
      this.handlePosition();
    }
  }

  /**
   * Handle position
   * 1. If a position is defined, then apply position: relative to the direct parent element
   * @internal
   */
  handlePosition() {
    if (this.position && this.parentElement) {
      this.parentElement.style.position = 'relative';
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-badge', {
      // Applied for an OMITTED variant too: neutral is the non-status default,
      // and its fill now lives on this modifier rather than the base class.
      'al-c-badge--neutral': this.variant === 'neutral' || !this.variant,
      'al-c-badge--info': this.variant === 'info',
      'al-c-badge--success': this.variant === 'success',
      'al-c-badge--warning': this.variant === 'warning',
      'al-c-badge--danger': this.variant === 'danger',
      'al-c-badge--top-left': this.position === 'top-left',
      'al-c-badge--top-right': this.position === 'top-right',
      'al-c-badge--bottom-left': this.position === 'bottom-left',
      'al-c-badge--bottom-right': this.position === 'bottom-right',
      'al-is-dot': this.isDot
    });

    return html`
      <div class="${componentClassNames}">
        ${this.isDot ? html`<span class="al-c-badge__dot-label"><slot></slot></span>` : html`<slot></slot>`}
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALBadge.el) === undefined) {
  customElements.define(ALBadge.el, ALBadge);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-badge': ALBadge;
  }
}
