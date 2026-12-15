import { html, unsafeCSS } from 'lit';
import { ALElement } from '../ALElement';
import styles from './footer.scss';

/**
 * The page footer landmark: renders a `<footer>` (the `contentinfo` landmark
 * when it is not nested inside an `article`, `aside`, `main`, `nav` or
 * `section`) and owns only its chrome: block padding, the gap between stacked
 * rows, the content colour and the opt-in surface and top rule.
 *
 * Use one per page, after the main content, for link columns, legal copy and
 * social links. Arrangement is not the footer's job: lay each row out with an
 * `al-layout` (for example a `direction="row" justify="between" wrap` row for
 * the logo and link columns, an `al-divider`, then a legal row). Slotted
 * children stack in a single column with `--al-footer-gap` between them.
 *
 * The footer has NO inline padding, because the page measure belongs to the
 * page: put it inside your `al-layout variant="constrained"` page shell, or
 * give it a constrained layout of its own, so its content lines up with the
 * rest of the page. Do not use it for the footer of a card, dialog or drawer;
 * those components have their own `footer` slots.
 *
 * Rows wrap, so a footer composed with `wrap` on its rows reflows from 1440px
 * down to 350px without breakpoints. See "Arrangement vs. semantics" in
 * AGENTS.md.
 *
 * @summary Page footer landmark (`<footer>`) that owns block padding, row gap and surface; arrange its rows with al-layout.
 *
 * @slot - The footer rows. Each top-level child is one stacked row; wrap a row's contents in an `al-layout` to arrange them.
 *
 * @cssproperty --al-footer-gap - Block gap between top-level children. Defaults to `--al-semantic-space-lg`.
 * @cssproperty --al-footer-padding-block - Block padding above and below the content. Defaults to three space units.
 * @cssproperty --al-footer-background - Footer surface. Defaults to `transparent` so the page background shows through; set it to a sunken token to separate the footer from the content above.
 * @cssproperty --al-footer-border-block-start - Hairline rule above the footer. Defaults to `none`.
 */
export class ALFooter extends ALElement {
  static el = 'al-footer';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-footer');

    return html`
      <footer class="${componentClassNames}">
        <slot></slot>
      </footer>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALFooter.el) === undefined) {
  customElements.define(ALFooter.el, ALFooter);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-footer': ALFooter;
  }
}
