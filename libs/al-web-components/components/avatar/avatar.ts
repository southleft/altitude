import { TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALBadge } from '../badge/badge';
import styles from './avatar.scss';

/**
 * A person's (or team's) photo, initials or placeholder icon in a 40px circle, with an optional
 * status dot. Use it beside a name in lists, table rows, comments and headers.
 *
 * Supply the accessible name through the content: meaningful `alt` text on a slotted `<img>`, or
 * visible initials. The built-in status dot (`hasBadge`) carries no text, so state the status in
 * nearby text too, or slot your own badge with a label into `badge`.
 *
 * When not to use it:
 * - A company or product mark: use `al-logo`.
 * - A status label on its own: use `al-badge`.
 * - An ordinary content image: use `<img>`.
 *
 * @summary Circular photo, initials or icon for a person, with an optional status dot.
 *
 * @slot - The avatar content: an `<img alt="…">` for a photo, one or two initials, or an
 * `<al-icon name="user">` placeholder. The host **renders as a circle by default** (no `variant` /
 * `shape` attribute is needed for the circular form). The accessible name comes from slotted
 * content — supply meaningful `alt` text on `<img>` or visible initials; a bare `aria-hidden`
 * decorative avatar leaves the avatar unlabeled.
 *
 * @slot badge - Replaces the built-in status dot at the bottom-right corner. Rendered only when
 * `hasBadge` is set.
 */
export class ALAvatar extends ALElement {
  static el = 'al-avatar';

  private elementMap = register({
    elements: [[ALBadge.el, ALBadge]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private badgeEl = unsafeStatic(this.elementMap.get(ALBadge.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Size of the avatar: `sm` renders a 32px circle; omit it for the default 40px.
   *
   * - omitted: 40px circle (`--al-semantic-size-icon-3xl`) with body-md semibold initials
   * - **sm** 32px circle (`--al-semantic-size-icon-xl`) with body-xs semibold initials and a smaller icon
   */
  @property()
  accessor variant: 'sm';

  /**
   * Shows a status dot at the bottom-right corner (or the content of the `badge` slot).
   */
  @property({ type: Boolean })
  accessor hasBadge: boolean;

  /**
   * Tone of the built-in status dot: success, warning or danger; omit for a neutral dot.
   *
   * Used only with `hasBadge`. The dot is colour alone and is not announced, so say the status in
   * text as well.
   * - **success** renders a success (green) dot
   * - **warning** renders a warning (amber) dot
   * - **danger** renders a danger (red) dot
   */
  @property()
  accessor badgeVariant: 'success' | 'warning' | 'danger';

  render() {
    const componentClassName = this.componentClassNames('al-c-avatar', {
      'al-c-avatar--sm': this.variant === 'sm'
    });

    return html`
      <div class="${componentClassName}">
        <slot></slot>
        ${this.hasBadge
          ? html`
            <span class="al-c-avatar__status"><slot name="badge"><${this.badgeEl}
              class="al-c-avatar__badge"
              ?isDot=${true}
              variant=${ifDefined(this.badgeVariant)}
            >
            </${this.badgeEl}></slot></span>`
          : null}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALAvatar.el) === undefined) {
  customElements.define(ALAvatar.el, ALAvatar);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-avatar': ALAvatar;
  }
}
