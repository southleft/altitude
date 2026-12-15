import { html, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ALElement } from '../ALElement';
import styles from './link.scss';

/**
 * An inline text link in the primary colour, underlined, with an optional
 * trailing icon. It renders a native `a` when `href` is set and a native
 * `button type="button"` styled as a link when it is not.
 *
 * Use it with `href` for navigation: in running text, in lists of links, in a
 * header nav or a footer column. Use the no-`href` form only for an in-page
 * action that must read as a link (an inline "Show details" toggle); for a
 * standalone action, prefer `al-button` (`variant="bare"` for a quiet one).
 * Do not use it for the brand mark (use `al-logo`) or for a link that must
 * look like a button (use `al-button` with `href`).
 *
 * Behaviour and accessibility:
 * - `target="_blank"` adds `rel="noopener"`. Say in the link text (or
 *   `linkTitle`) that it opens a new tab.
 * - `label` becomes `aria-label`, which REPLACES the visible text for
 *   assistive technology. Use it only to add context to vague text ("Read
 *   more" becomes "Read more about pricing"), and keep the visible words in it
 *   (WCAG 2.5.3 Label in Name). Prefer descriptive visible text.
 * - `isDisabled` makes the link inert: the `a` loses its `href` (so it is not
 *   focusable and does not navigate) and is exposed as a disabled link; the
 *   `button` form gets `aria-disabled="true"` and stays focusable. Clicks are
 *   swallowed in both forms, so listeners on the element do not run.
 * - The `hidden` attribute hides it, even though the host is
 *   `display: contents`.
 *
 * @summary Inline text link (an `a` with href, a link-styled button without); optional trailing icon slot.
 *
 * @slot - The link text. Keep it descriptive on its own ("View all orders", not "Click here").
 * @slot after - Content after the link text, typically one decorative icon (`al-icon name="caret-right"` or `name="arrow-square-out"` for an external link). The link is `inline-flex` with a `--al-semantic-space-xs` gap and each size re-binds `--al-icon-width` / `--al-icon-height`, so the icon is sized for you; it takes the link's colour.
 *
 * @cssproperty --al-link-text-decoration - The link's `text-decoration`. Defaults to `underline`; set it to `none` only where the context already signals a link (a nav bar, a menu).
 */
export class ALLink extends ALElement {
  static el = 'al-link';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The URL to navigate to.
   * When set the link renders an `a`; when unset it renders a `button
   * type="button"` styled as a link, for in-page actions.
   */
  @property()
  accessor href: string;

  /**
   * The text size. Unset renders body-md (16px).
   * - **xs** body-xs (12px)
   * - **sm** body-sm (14px)
   * - **lg** body-lg (20px)
   */
  @property()
  accessor variant: 'xs' | 'sm' | 'lg';

  /**
   * Where to open the URL. Only applies when `href` is set.
   * - **_blank** a new tab or window; `rel="noopener"` is added for you
   * - **_self** the current browsing context (the browser default)
   * - **_parent** the parent browsing context, or `_self` when there is none
   * - **_top** the top-level browsing context, or `_self` when there is none
   */
  @property()
  accessor target: '_blank' | '_self' | '_parent' | '_top';

  /**
   * An accessible name that REPLACES the visible text for assistive technology (rendered as `aria-label`).
   * Use it only to add context to a vague visible text, and include the visible
   * words in it: visible "Read more", label "Read more about pricing".
   */
  @property()
  accessor label: string;

  /**
   * The id of an element whose text names this link (rendered as `aria-labelledby`), for example a nearby card heading.
   * The id must be in the same DOM scope as the link: an id inside another
   * component's shadow root cannot be referenced.
   */
  @property()
  accessor ariaLabelledBy: string;

  /**
   * Tooltip text (rendered as the `title` attribute), for supplementary information such as "Opens in a new tab".
   * Not a substitute for descriptive link text: many users never see it.
   */
  @property()
  accessor linkTitle: string;

  /**
   * Makes the link inert and dims it.
   * With `href`, the `a` is rendered without its `href` (not focusable, no
   * navigation) and exposed as a disabled link; without `href`, the button gets
   * `aria-disabled="true"`. Clicks are swallowed in both cases.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Swallow activation while disabled.
   * `stopImmediatePropagation` keeps the click from reaching listeners on the
   * host (it is composed, so it would otherwise bubble straight out of the
   * shadow root).
   */
  private handleClick(e: MouseEvent) {
    if (!this.isDisabled) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-link', {
      'al-c-link--xs': this.variant === 'xs',
      'al-c-link--sm': this.variant === 'sm',
      'al-c-link--lg': this.variant === 'lg',
      // No size and no trailing icon: a link in running text, which takes the
      // sentence's type and wraps with it (link.scss).
      'al-c-link--text': !this.variant && !this.slotNotEmpty('after'),
      'al-is-disabled': this.isDisabled
    });

    const after = this.slotNotEmpty('after') && html`<span class="al-c-link__after"><slot name="after"></slot></span>`;

    if (this.href) {
      /*
       * Disabled: drop `href`, which is the only thing that makes an `a`
       * focusable and navigable, and restore the link role it loses with it,
       * so assistive technology still hears "link, dimmed". `aria-disabled`
       * used to be missing on this branch entirely; the class alone styled it
       * while the link stayed fully live.
       */
      // No whitespace around or inside the element: the host is
      // `display: contents`, so any text node here would render as a space in
      // the sentence the link sits in.
      return html`<a
          class="${componentClassNames}"
          href=${ifDefined(this.isDisabled ? undefined : this.href)}
          role=${this.isDisabled ? 'link' : nothing}
          aria-disabled=${this.isDisabled ? 'true' : nothing}
          ?data-disabled=${this.isDisabled}
          target=${ifDefined(this.isDisabled ? undefined : this.target)}
          aria-label=${ifDefined(this.label)}
          aria-labelledby=${ifDefined(this.ariaLabelledBy)}
          title=${ifDefined(this.linkTitle)}
          rel=${ifDefined(this.target === '_blank' && !this.isDisabled ? 'noopener' : undefined)}
          @click=${this.handleClick}
        ><slot></slot>${after}</a>`;
    }

    return html`<button
        class="${componentClassNames}"
        type="button"
        aria-label=${ifDefined(this.label)}
        aria-labelledby=${ifDefined(this.ariaLabelledBy)}
        title=${ifDefined(this.linkTitle)}
        aria-disabled=${this.isDisabled ? 'true' : nothing}
        ?data-disabled=${this.isDisabled}
        @click=${this.handleClick}
      ><slot></slot>${after}</button>`;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALLink.el) === undefined) {
  customElements.define(ALLink.el, ALLink);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-link': ALLink;
  }
}
