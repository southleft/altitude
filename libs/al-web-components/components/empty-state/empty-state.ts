import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './empty-state.scss';

/**
 * A centred placeholder for a region that has nothing to show yet: an icon or
 * illustration, a short heading, one supporting sentence and an optional row
 * of actions.
 *
 * Use it for zero-data states: a search or filter that matched nothing, an
 * empty table or list, a dashboard panel before its first data arrives, or a
 * first-run screen that should point at the first action ("Create your first
 * project"). Render it IN PLACE of the empty content, inside the same card or
 * panel, so the surrounding layout does not jump.
 *
 * Do not use it for errors (a failed request is `al-alert` or `al-banner`),
 * for loading (`al-skeleton` or `al-spinner`), or for a transient
 * confirmation (`al-toast`).
 *
 * Accessibility:
 * - `heading` renders as a styled paragraph, not a heading element, so it does
 *   not add an entry to the document outline. When the empty state is the
 *   main content of a page, put a real `al-heading` above it.
 * - It is not a live region. Showing it after a search announces nothing; if
 *   the user must hear "No results", place it inside your own
 *   `role="status"` container.
 * - The icon slot is decorative: give an `al-icon` no `iconTitle` and an
 *   `img` an empty `alt`.
 * - The `hidden` attribute hides it, even though the host is
 *   `display: contents`.
 *
 * @summary Centred "nothing here yet" placeholder with heading, description, icon and actions for zero-data states.
 *
 * @slot icon - Optional decorative icon or illustration, rendered above the heading. An `al-icon` placed here is sized to `--al-semantic-size-icon-2xl` and tinted with the weak content colour automatically.
 * @slot actions - Optional actions (`al-button`, `al-link`), rendered below the description in a centred row that wraps.
 *
 * @csspart container - The centred column (at most 32rem wide) that holds the icon, heading, description and actions.
 */
export class ALEmptyState extends ALElement {
  static el = 'al-empty-state';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Short title of the empty state, such as "No results found".
   * Renders as a semibold paragraph, not a heading element. Omit it and
   * nothing renders in its place.
   */
  @property()
  accessor heading: string;

  /**
   * One sentence below the heading that says what to do next.
   * For example "Try a different search term". Omit it and nothing renders in
   * its place.
   */
  @property()
  accessor description: string;

  render() {
    const componentClassNames = this.componentClassNames('al-c-empty-state');

    return html`
      <div class="${componentClassNames}" part="container">
        ${this.slotNotEmpty('icon')
          ? html`
              <div class="al-c-empty-state__icon">
                <slot name="icon"></slot>
              </div>
            `
          : ''}
        ${this.heading ? html`<p class="al-c-empty-state__heading">${this.heading}</p>` : ''}
        ${this.description ? html`<p class="al-c-empty-state__description">${this.description}</p>` : ''}
        ${this.slotNotEmpty('actions')
          ? html`
              <div class="al-c-empty-state__actions">
                <slot name="actions"></slot>
              </div>
            `
          : ''}
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALEmptyState.el) === undefined) {
  customElements.define(ALEmptyState.el, ALEmptyState);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-empty-state': ALEmptyState;
  }
}
