import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './testimonial.scss';

/**
 * The camelCase spelling of the `attribution-role` attribute, as the HTML
 * parser stores it (`attributionRole="…"` arrives as `attributionrole`).
 * Observed as an alias so markup written to the library-wide camelCase
 * convention works; `attribution-role` stays the canonical, documented name.
 */
const ATTRIBUTION_ROLE_ALIAS = 'attributionrole';

/**
 * A single quotation with its attribution: the quote, the person's name, their
 * job title and company, and an optional headshot. Renders a `<figure>` with a
 * `<blockquote>` and a `<figcaption>`, so the quote and its source stay
 * associated for assistive technology.
 *
 * Use it for social proof on marketing and case-study pages: a row of customer
 * quotes, a pull-quote beside long-form copy, an endorsement in a hero. Put
 * several side by side in an `<al-layout direction="row" wrap>` or a grid
 * `<al-layout>`; the component owns no arrangement of its own.
 *
 * Do not use it for a quotation inside running prose (a plain `<blockquote>`
 * slotted into `<al-text-block>` is styled for that), for a user comment or
 * review feed (no rating, date or author link exists here), or for a stat with
 * a caption (use `<al-stat>`).
 *
 * Set the job title with the `attribution-role` attribute (the `attributionRole`
 * property). The camelCase attribute spelling `attributionRole="…"` is accepted
 * as an alias. Never use `role`: that is the ARIA role attribute.
 *
 * ```html
 * <al-testimonial attribution="Jane Doe" attribution-role="VP of Engineering" company="Acme Corp">
 *   We shipped the redesign in a week.
 *   <al-avatar slot="avatar"><img src="/jane.jpg" alt="" /></al-avatar>
 * </al-testimonial>
 * ```
 *
 * @summary A customer quotation with name, job title, company and optional avatar.
 *
 * @slot - The quotation text. Plain text or inline markup; it renders inside a `<blockquote>`.
 * @slot avatar - Optional headshot, typically an `<al-avatar>`. Give its image an empty `alt` when the name is already in `attribution`.
 */
export class ALTestimonial extends ALElement {
  static el = 'al-testimonial';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Lit's attribute list plus the camelCase `attributionRole` alias.
   * @internal
   */
  static get observedAttributes(): string[] {
    return [...super.observedAttributes, ATTRIBUTION_ROLE_ALIAS];
  }

  /** @internal */
  attributeChangedCallback(name: string, oldValue: string | null, value: string | null) {
    if (name === ATTRIBUTION_ROLE_ALIAS) {
      this.attributionRole = value ?? undefined;
      return;
    }
    super.attributeChangedCallback(name, oldValue, value);
  }

  /**
   * The name of the person being quoted, e.g. "Jane Doe". Rendered first in the caption.
   */
  @property()
  accessor attribution: string;

  /**
   * The quoted person's job title, e.g. "VP of Engineering". Rendered after the
   * name, joined to `company` with a comma.
   *
   * Set it with the `attribution-role` attribute. The camelCase spelling
   * `attributionRole="…"` (which HTML lowercases to `attributionrole`) is also
   * accepted, so markup written to the library's camelCase convention works.
   *
   * The attribute is deliberately not `role`: `role` is the ARIA role
   * attribute, and a job title there is an invalid ARIA role (axe
   * `aria-roles`).
   */
  @property({ attribute: 'attribution-role' })
  accessor attributionRole: string;

  /**
   * Alias of `attributionRole`, kept for existing code that assigns the job
   * title to the `role` PROPERTY (`apps/southleft` does). This accessor shadows
   * the standard `Element.role` ARIA reflection on this element: reading
   * `el.role` returns the job title, and writing it never sets an ARIA role.
   *
   * @deprecated Use `attributionRole` (attribute `attribution-role`).
   */
  get role(): string {
    return this.attributionRole;
  }

  set role(value: string) {
    this.attributionRole = value;
  }

  /**
   * The quoted person's company or organization, e.g. "Acme Corp". Rendered after `attributionRole`.
   */
  @property()
  accessor company: string;

  private get roleAndCompany(): string {
    return [this.attributionRole, this.company].filter(Boolean).join(', ');
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-testimonial');
    const roleAndCompany = this.roleAndCompany;

    return html`
      <figure class="${componentClassNames}">
        <blockquote class="al-c-testimonial__quote">
          <slot></slot>
        </blockquote>
        ${this.attribution || roleAndCompany || this.slotNotEmpty('avatar')
          ? html`
              <figcaption class="al-c-testimonial__attribution">
                ${this.slotNotEmpty('avatar')
                  ? html`
                      <div class="al-c-testimonial__avatar">
                        <slot name="avatar"></slot>
                      </div>
                    `
                  : ''}
                <div class="al-c-testimonial__meta">
                  ${this.attribution ? html`<span class="al-c-testimonial__name">${this.attribution}</span>` : ''}
                  ${roleAndCompany ? html`<span class="al-c-testimonial__role">${roleAndCompany}</span>` : ''}
                </div>
              </figcaption>
            `
          : ''}
      </figure>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTestimonial.el) === undefined) {
  customElements.define(ALTestimonial.el, ALTestimonial);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-testimonial': ALTestimonial;
  }
}
