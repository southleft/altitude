import { html, unsafeCSS } from 'lit';
import { property, queryAssignedNodes } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { FormController } from '../../controllers/form';
import { ALElement } from '../ALElement';
import styles from './button.scss';

/**
 * Attribute parser for `isPressed`.
 *
 * The prop used the default (string) converter, so a bare `isPressed`
 * attribute arrived as `''` and rendered `aria-pressed=""`, a value assistive
 * technology ignores: the toggle announced as an ordinary button. A bare
 * attribute and `"true"` now mean pressed, `"false"` means a toggle that is
 * not pressed, `"mixed"` is the tri-state value, and removing the attribute
 * makes the control an ordinary (non-toggle) button again.
 */
const pressedConverter = {
  fromAttribute(value: string | null): boolean | 'mixed' | undefined {
    if (value === null) return undefined;
    const normalized = value.trim().toLowerCase();
    if (normalized === 'mixed') return 'mixed';
    return normalized !== 'false';
  }
};

/**
 * The system's action control: a real `<button>` that runs an action in the current view, such as
 * saving, submitting or resetting a form, opening a dialog or applying a filter. Setting `href` swaps it
 * for an `<a role="button">`, for the rare navigation that should look and announce like a button.
 *
 * Rank actions with `variant` (emphasis, strongest first: primary, secondary, tertiary, neutral, bare)
 * and size them with `size`. Give each view one primary action. Status is not a button treatment:
 * a destructive confirm is a primary button with destructive copy, and status colour belongs to
 * `al-badge` and `al-alert`.
 *
 * When not to use it:
 * - Navigation that reads as text, in a sentence or a list of destinations: use `al-link`.
 * - A filter pill or view switch that stays selected: use `al-toggle-button`, or set `isPressed` on
 *   a button for a simple toggle (the pressed button gets a selected treatment).
 * - Spacing a row of buttons: there is no button group; nest them in
 *   `<al-layout direction="row" gap="sm">`.
 *
 * Icon-only button pattern: set `hideText` + provide an accessible name via `label`,
 * then place the icon in the `before` slot. Do NOT also include a visible text node —
 * the slot's default text content is hidden but still present in the layout, and a
 * duplicate label produces a redundant accessible name. Example:
 *
 *     <al-button hideText label="More actions">
 *       <al-icon name="dots-three-vertical" slot="before"></al-icon>
 *     </al-button>
 *
 * Toggle pattern: `isPressed="true"` / `isPressed="false"` makes the button a toggle
 * (`aria-pressed`) and the pressed one renders the selected treatment, so a row of
 * same-variant buttons can act as a range picker. Keep the state yourself and wrap the
 * row in an element with `role="group"` and an `aria-label`.
 *
 * Forms: `type="submit"` and `type="reset"` act on the closest ancestor `<form>` (or the
 * form whose id is in the host's `form` attribute). Because the real `<button>` lives in
 * shadow DOM, the button's own `name`/`value` are not added to the submitted form data.
 *
 * @summary Action control with an emphasis ladder (`variant`) and three sizes; `href` renders a link.
 *
 * @slot - The button text. Leave it out of an icon-only button and set `hideText` + `label` instead.
 * @slot before - Content before the text, typically an `<al-icon>`.
 * @slot after - Content after the text, typically an `<al-icon>`.
 *
 * @csspart button - The rendered control: the inner `<button>`, or the `<a>` when `href` is set.
 *
 * @cssproperty --al-button-width - Width of the control. Defaults to `auto` (hug the content); `fullWidth` sets 100%.
 * @cssproperty --al-button-height - Minimum height. Defaults to the control size for `size`: 32px (sm), 40px (md), 48px (lg).
 * @cssproperty --al-button-padding - Padding. Defaults to the horizontal inset for `size`; an icon-only button defaults to an 8px square inset.
 */
export class ALButton extends ALElement {
  static el = 'al-button';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  protected formController = new FormController(this);

  /**
   * What the button does in a form: `submit` submits it, `reset` resets it, `button` does neither.
   *
   * Acts on the closest ancestor `<form>`, or on the form whose id is in the host's `form`
   * attribute. Omitted, the button only fires its click: unlike a native `<button>`, it never
   * submits a form on its own.
   */
  @property()
  accessor type: 'button' | 'submit' | 'reset';

  /**
   * Visual emphasis of the button, from strongest (primary) to weakest (bare).
   *
   * Status is not on this axis: `al-badge` and `al-alert` carry info/success/warning/danger.
   * - **primary** renders the strongest emphasis, and is what an omitted
   *   `variant` renders — it is named here so the axis is expressible in code
   *   the way `Primary` is on the Figma canvas, rather than living as the
   *   absence of a value
   * - **secondary** renders the secondary colour role's own fill
   * - **tertiary** renders an outlined button on a transparent ground
   * - **neutral** renders a low-emphasis filled button
   * - **bare** renders the button with no fill and no border
   */
  @property()
  accessor variant: 'primary' | 'neutral' | 'bare' | 'secondary' | 'tertiary';

  /**
   * Height and text size of the button; omitted renders `md`.
   *
   * - **sm** renders a 32px control with 13px text
   * - **md** renders the 40px control with 14px text, and is what an omitted
   *   `size` renders — named for the same reason `primary` is, so the axis is
   *   expressible rather than living as the absence of a value
   * - **lg** renders a 48px control with 15px text
   */
  @property()
  accessor size: 'sm' | 'md' | 'lg';

  /**
   * Gives the button a fully rounded (pill) radius instead of the default action radius.
   */
  @property({ type: Boolean })
  accessor isPill: boolean;

  /**
   * Where a link-mode button (`href` set) opens its URL; ignored without `href`.
   *
   * - **_blank** yields a link that opens in a new tab
   * - **_self** yields a link that loads the URL into the same browsing context as the current one. This is the default behavior
   * - **_parent** yields a link that loads the URL into the parent browsing context of the current one. If there is no parent, this behaves the same way as _self
   * - **_top** yields a link that loads the URL into the top-level browsing context. If there is no parent, this behaves the same way as _self.
   */
  @property()
  accessor target: '_blank' | '_self' | '_parent' | '_top';

  /**
   * URL to navigate to; setting it renders an `<a role="button">` instead of a `<button>`.
   *
   * URL if this is an <a> element - this swaps <button> for <a>. Use it only for navigation
   * that should look and announce like a button; ordinary navigation belongs to `al-link`.
   */
  @property()
  accessor href: string;

  /**
   * Name rendered on the inner `<button>`; it is not added to submitted form data.
   *
   * The inner `<button>` lives in shadow DOM, so it can never be a form's submitter and its
   * `name`/`value` pair does not reach `FormData`. Put the value in a hidden input inside the
   * form when the server needs to know which button was used.
   */
  @property()
  accessor name: string;

  /**
   * Accessible name (`aria-label`) of the control, required for an icon-only button.
   *
   * When omitted, the button copies its first non-empty slotted text node into `label` shortly
   * after connecting, and keeps that copy in step when the text changes. A label you set yourself
   * is never overwritten.
   */
  @property()
  accessor label: string;

  /**
   * Value rendered on the inner `<button>`; like `name`, it is not added to submitted form data.
   */
  @property()
  accessor value: string;

  /**
   * Makes the button a toggle and says whether it is pressed: `true`, `false` or `mixed`.
   *
   * Rendered as `aria-pressed`. Leave it unset for an ordinary button. As an attribute, a bare
   * `isPressed` or `isPressed="true"` means pressed, `isPressed="false"` means not pressed and
   * `isPressed="mixed"` is the tri-state value. A pressed (or mixed) button renders the selected
   * treatment whatever its `variant`. It is state you keep in sync; the button does not toggle
   * itself when clicked.
   */
  @property({ converter: pressedConverter })
  accessor isPressed: boolean | 'mixed';

  /**
   * Disables the button: sets native `disabled`, so it leaves the tab order and cannot be clicked.
   *
   * In link mode (`href` set), where an `<a>` has no native `disabled`, it renders
   * `aria-disabled="true"` and the component cancels the navigation.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Marks the button disabled for assistive technology while keeping it focusable.
   *
   * - **true** marks the button disabled to assistive tech while leaving it
   *   focusable and clickable — use when the button must stay reachable to
   *   explain why it is unavailable; the component cancels its click, form
   *   submit/reset and link navigation
   * - prefer `isDisabled` (native `disabled`) unless focusability is required
   */
  @property({ type: Boolean })
  accessor isAriaDisabled: boolean;

  /**
   * Marks the button as a disclosure trigger and reports whether what it controls is open.
   *
   * Rendered as `aria-expanded` (`true` or `false`); leave it unset on a button that discloses
   * nothing. Drive it from the open state of the menu, panel or dialog the button controls.
   */
  @property({ type: Boolean })
  accessor isExpanded: boolean;

  /**
   * Visually hides the button text while keeping it in the accessibility tree.
   *
   * Use it for icon-only buttons, together with `label` and an icon in the `before` slot.
   */
  @property({ type: Boolean })
  accessor hideText: boolean;

  /**
   * Stretches the button to the full width of its container.
   */
  @property({ type: Boolean })
  accessor fullWidth: boolean;

  /**
   * Id of the element this button controls, rendered as `aria-controls` in link mode only.
   *
   * It reaches the DOM only on the `href` branch; the plain `<button>` branch does not render
   * it. ARIA id references also cannot cross the shadow boundary, so assistive technology does
   * not resolve an id that lives in the page. Prefer `isExpanded` to report disclosure state.
   */
  @property()
  accessor ariaControls: string;

  /**
   * Nodes assigned to the default slot; read to derive `label` from the button text.
   * @internal
   */
  @queryAssignedNodes()
  accessor slotNodes: Array<Node>;

  /**
   * The label this button derived from its own slotted text, while it still owns `label`.
   * A consumer-set label never matches it, which is how deriving stops.
   */
  private derivedLabel: string | undefined;

  /** Watches the light DOM so a derived label follows the text it was copied from. */
  private labelObserver: MutationObserver | undefined;

  /** Pending first derivation (connectedCallback waits a tick for the slot to fill). */
  private labelTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Handle click events
   * 1. When we click on button which has type=submit trigger requestSubmit on closest form element in order to invoke submit event on form element
   * @internal
   */
  handleOnClick(event: Event) {
    /*
     * Disabled guard. `isDisabled` sets native `disabled`, so the browser never
     * dispatches this click; `isAriaDisabled` deliberately does not (the button
     * stays focusable), so without this guard a submit or reset button marked
     * `isAriaDisabled` still submitted or reset its form.
     */
    if (this.isDisabled || this.isAriaDisabled) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    /* 1 */
    if (this.type === 'submit' || this.type === 'reset') {
      this.formController.submit(this.type);
    }
  }

  /**
   * Link-mode disabled guard. An `<a>` has no native `disabled`, so an
   * `href` button marked `isDisabled` or `isAriaDisabled` rendered
   * `aria-disabled` and still navigated. Cancel the navigation instead.
   * @internal
   */
  handleOnLinkClick(event: Event) {
    if (this.isDisabled || this.isAriaDisabled) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  /**
   * The first NON-EMPTY slotted text node, trimmed.
   *
   * A template that puts an icon on its own line leaves whitespace as the
   * first text node, which trimmed to `''` and produced `label=""` — an
   * icon-only button with no accessible name at all (WCAG 4.1.2). Both
   * `al-tabs` scroll arrows shipped that way, and nothing caught it
   * because the story clicked them by index and never read a name.
   *
   * Filtering here rather than at each call site fixes the whole class:
   * any button whose slotted text is not the very first node now derives
   * the name a reader actually sees.
   */
  private slottedText(): string | undefined {
    const textNode = [...(this.slotNodes ?? [])].find(
      (node) => node.nodeType === 3 && node.textContent.trim() !== ''
    );
    return textNode?.textContent.trim();
  }

  /**
   * Copy the slotted text into `label`, unless the consumer owns the label.
   *
   * The copy used to be taken ONCE, 10ms after connect, so a button whose
   * text later changed ("Follow" -> "Following") kept announcing the old
   * words: `aria-label` overrides the content. The light-DOM observer below
   * calls this again on every text change while the label is still derived.
   */
  private deriveLabel() {
    if (this.label && this.label !== this.derivedLabel) {
      // Set from outside: theirs, not ours. Stop following the text.
      this.stopDerivingLabel();
      return;
    }
    const text = this.slottedText();
    this.derivedLabel = text;
    if (this.label !== text) this.label = text;
  }

  private stopDerivingLabel() {
    this.labelObserver?.disconnect();
    this.labelObserver = undefined;
    this.derivedLabel = undefined;
  }

  /**
   * Lifecycle connected callback
   * 1. If a label is not provided for aria, dynamically set the label from button's slotted text content,
   *    and keep following that text while the label is derived
   */
  connectedCallback() {
    super.connectedCallback();

    /* 1 */
    if (!this.label || this.label === this.derivedLabel) {
      this.labelTimer = setTimeout(() => {
        this.labelTimer = undefined;
        this.deriveLabel();
        if (this.derivedLabel === undefined && this.label) return;
        if (typeof MutationObserver !== 'undefined' && !this.labelObserver) {
          this.labelObserver = new MutationObserver(() => this.deriveLabel());
          this.labelObserver.observe(this, { childList: true, characterData: true, subtree: true });
        }
      }, 10);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    if (this.labelTimer) clearTimeout(this.labelTimer);
    this.labelTimer = undefined;
    this.labelObserver?.disconnect();
    this.labelObserver = undefined;
  }

  /**
   * `isPressed` as the `aria-pressed` token, or undefined when the button is
   * not a toggle. A JS caller may also hand over the strings 'true'/'false'
   * (the dashboards range recipe does), so those are honoured too.
   */
  private get pressedState(): 'true' | 'false' | 'mixed' | undefined {
    const pressed = this.isPressed as unknown;
    if (pressed === undefined || pressed === null) return undefined;
    if (pressed === 'mixed') return 'mixed';
    return pressed === false || pressed === 'false' ? 'false' : 'true';
  }

  render() {
    const pressed = this.pressedState;
    const componentClassNames = this.componentClassNames('al-c-button', {
      // Applied for an OMITTED variant too: primary is the default emphasis,
      // and the fill now lives on this modifier rather than the base class.
      'al-c-button--primary': this.variant === 'primary' || !this.variant,
      'al-c-button--secondary': this.variant === 'secondary',
      'al-c-button--tertiary': this.variant === 'tertiary',
      'al-c-button--bare': this.variant === 'bare',
      'al-c-button--neutral': this.variant === 'neutral',
      'al-c-button--sm': this.size === 'sm',
      // Applied for an OMITTED size too — see the `primary` note above.
      'al-c-button--md': this.size === 'md' || !this.size,
      'al-c-button--lg': this.size === 'lg',
      'al-c-button--pill': this.isPill === true,
      'al-c-button--full-width': this.fullWidth === true,
      'al-c-button--icon-only': this.hideText === true,
      'al-is-expanded': this.isExpanded === true,
      'al-is-pressed': pressed === 'true',
      'al-is-mixed': pressed === 'mixed',
    });

    if (this.href) {
      return html`
        <a
          href="${ifDefined(this.href)}"
          @click=${this.handleOnLinkClick}
          role="button"
          class="${componentClassNames}"
          aria-label=${ifDefined(this.label)}
          aria-disabled=${ifDefined(this.isDisabled || this.isAriaDisabled ? "true" : undefined)}
          aria-pressed=${ifDefined(pressed)}
          aria-expanded=${ifDefined(this.isExpanded)}
          aria-controls=${ifDefined(this.ariaControls)}
          target=${ifDefined(this.target)}
          part="button"
        >
          ${this.slotNotEmpty('before') && html`<span class="al-c-button__icon"><slot name="before"></slot></span>`}
          <span class="${this.hideText && 'al-u-is-vishidden'} al-c-button__text">
            <slot></slot>
          </span>
          ${this.slotNotEmpty('after') && html`<span class="al-c-button__icon"><slot name="after"></slot></span>`}
        </a>
      `;
    } else {
      return html`
        <button
          @click=${this.handleOnClick}
          class="${componentClassNames}"
          type=${ifDefined(this.type)}
          value=${ifDefined(this.value)}
          name=${ifDefined(this.name)}
          aria-label=${ifDefined(this.label)}
          ?disabled=${this.isDisabled}
          aria-disabled=${ifDefined(this.isAriaDisabled ? "true" : undefined)}
          aria-pressed=${ifDefined(pressed)}
          aria-expanded=${ifDefined(this.isExpanded)}
          part="button"
        >
          ${this.slotNotEmpty('before') && html`<span class="al-c-button__icon"><slot name="before"></slot></span>`}
          <span class="${this.hideText && 'al-u-is-vishidden'} al-c-button__text">
            <slot></slot>
          </span>

          ${this.slotNotEmpty('after') && html`<span class="al-c-button__icon"><slot name="after"></slot></span>`}
        </button>
      `;
    }
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALButton.el) === undefined) {
  customElements.define(ALButton.el, ALButton);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-button': ALButton;
  }
}
