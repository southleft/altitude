import { PropertyValues, TemplateResult, nothing, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { x } from '../icon/glyphs';
import { ALIcon } from '../icon/icon';
import { registerIcons } from '../icon/registry';
import styles from './chip.scss';

registerIcons({ x });

/**
 * A compact pill that labels a value the user applied or can remove: an active filter
 * ("Category: Electronics"), a selected tag, a recipient. With `isDismissible` it shows an × that
 * removes it, and Escape, Delete or Backspace remove it while it has focus.
 *
 * Every chip renders a native `<button>`, so it is focusable and clickable: listen for the native
 * `click` event to make a chip do something (reopen the filter it represents, toggle it), and for
 * `onChipClose` to learn it was dismissed. Several chips sit in an
 * `<al-layout direction="row" gap="xs" wrap>`; there is no chip-group component.
 *
 * Do not use it for a read-only status or category label: that is `al-badge`, which is not a tab
 * stop. Use `al-toggle-button` for an on/off choice, `al-button` for an action, and `al-link` for
 * navigation.
 *
 * @summary Compact, optionally dismissible pill for an applied filter, tag or selection.
 *
 * @slot - The chip label. Put an `<al-icon>` before the text for a leading icon.
 *
 * @fires {CustomEvent<Record<string, never>>} onChipClose - Fired once when the chip is dismissed: its × is clicked, Escape/Delete/Backspace is pressed while it has focus, or `close()` is called. The detail carries nothing; read the chip from `event.target`.
 *
 * @cssproperty --al-chip-background - Fill of the chip when no `variant` is set (a variant sets its own fill). Defaults to `--al-theme-color-background-transparent-default`.
 * @cssproperty --al-chip-color - Label colour when no `variant` is set. Defaults to `--al-theme-color-content-neutral-default`.
 * @cssproperty --al-chip-border - Border shorthand when no `variant` is set. Defaults to `var(--al-theme-border-width) solid var(--al-theme-color-border-neutral-default)` (a hairline).
 * @cssproperty --al-chip-border-radius - Corner radius. Defaults to `--al-theme-border-radius-pill`. `type="squared"` ignores it and uses `--al-theme-border-radius`.
 * @cssproperty --al-chip-padding - Padding shorthand. Defaults to `0 var(--al-theme-space-sm)`.
 * @cssproperty --al-chip-gap - Gap between the label, a leading icon and the ×. Defaults to `--al-theme-space-xs`.
 * @cssproperty --al-chip-height - Minimum height. Defaults to `--al-theme-size-control-sm`.
 * @cssproperty --al-chip-font-family - Label font family. Defaults to `inherit`.
 * @cssproperty --al-chip-cursor - Pointer over the chip. Defaults to `pointer`; set `default` for a chip that does nothing on click.
 */
export class ALChip extends ALElement {
  static el = 'al-chip';

  private elementMap = register({
    elements: [[ALIcon.el, ALIcon]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Visual emphasis of the chip (the same axis as `al-button`; status colours belong to
   * `al-badge` and `al-alert`). Omit it for the resting outlined pill, which `tertiary` restates.
   * - **primary** filled with the primary role
   * - **secondary** filled with the secondary role
   * - **tertiary** hairline outline on a transparent ground (the same as omitting it)
   * - **neutral** a low-emphasis grey fill
   * - **bare** no fill and no border
   */
  @property()
  accessor variant: 'neutral' | 'bare' | 'primary' | 'secondary' | 'tertiary';

  /**
   * The chip's corner shape. Omit it for the pill (fully rounded ends); `squared` uses the theme's
   * standard corner radius instead. (This is the chip's shape axis under a historical name; it
   * has nothing to do with a button's `type`.)
   */
  @property()
  accessor type: 'squared';

  /**
   * Shows an × after the label that removes the chip, and lets Escape, Delete or Backspace remove
   * it while it has focus. Removing sets `isDismissed` and fires `onChipClose`.
   */
  @property({ type: Boolean })
  accessor isDismissible: boolean;

  /**
   * Whether the chip has been dismissed. A dismissed chip is hidden (`display: none`) and its host
   * carries the `al-is-dismissed` class. Set it back to `false` to show the chip again.
   */
  @property({ type: Boolean })
  accessor isDismissed: boolean;

  /**
   * Dismisses the chip: sets `isDismissed`, hides it and fires `onChipClose`. Works whether or not
   * `isDismissible` is set, so a parent can remove a chip programmatically.
   */
  public close() {
    this.isDismissed = true;
    this.dispatch({ eventName: 'onChipClose' });
  }

  /**
   * Keep the host's `al-is-dismissed` class in step with `isDismissed`, in both directions. It is
   * the one piece of state the chip publishes outside its shadow root (consumer CSS selects on it),
   * and it used to be added by `close()` and never removed, so a chip shown again by setting
   * `isDismissed = false` kept the class.
   */
  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('isDismissed')) {
      this.classList.toggle('al-is-dismissed', this.isDismissed === true);
    }
  }

  /**
   * Escape, Delete or Backspace dismisses a dismissible chip that has focus.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (this.isDismissible && (e.code === 'Escape' || e.code === 'Delete' || e.code === 'Backspace')) {
      e.preventDefault();
      this.close();
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-chip', {
      'al-c-chip--secondary': this.variant === 'secondary',
      'al-c-chip--neutral': this.variant === 'neutral',
      'al-c-chip--bare': this.variant === 'bare',
      'al-c-chip--primary': this.variant === 'primary',
      'al-c-chip--tertiary': this.variant === 'tertiary',
      'al-c-chip--squared': this.type === 'squared',
      'al-is-dismissible': this.isDismissible,
      'al-is-dismissed': this.isDismissed
    });

    /*
     * The × is decorative to assistive technology (an <al-icon> with no iconTitle is
     * aria-hidden): the chip's accessible name stays its label, and keyboard users remove it with
     * Escape/Delete/Backspace. It is a ternary, not `isDismissible && html`, because
     * `isDismissible = false` would otherwise render the text "false" inside the chip.
     */
    return html`
      <button class="${componentClassNames}" @keydown=${this.handleOnKeydown}>
        <slot></slot>
        ${this.isDismissible
          ? html` <${this.iconEl} name="x" class="al-c-chip__close" @click=${this.close}></${this.iconEl}> `
          : nothing}
      </button>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALChip.el) === undefined) {
  customElements.define(ALChip.el, ALChip);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-chip': ALChip;
  }
}
