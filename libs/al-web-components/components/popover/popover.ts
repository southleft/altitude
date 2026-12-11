import { TemplateResult, unsafeCSS } from 'lit';
import { state, property, queryAssignedElements } from 'lit/decorators.js';
import getFocusableElements from '../../directives/getFocusableElements';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALHeading } from '../heading/heading';
import { ALIconClose } from '../icon/icons/close';
import { ALFocusTrap } from '../focus-trap/focus-trap';
import { TopLayerController } from '../../controllers/top-layer';
import styles from './popover.scss';

/**
 * The private names popover.scss reads `--al-popover-offset` / `--al-popover-shift` into are
 * REGISTERED as lengths, so a consumer's unitless `0` (the example apps' account menus,
 * `--al-popover-offset: 0`) computes to `0px`. Unregistered, `0` is a number, and
 * `calc(<length> + 0)` is invalid at computed-value time: every inset fell back to `auto` and the
 * panel lost its placement (review of 2026-11-29). `@property` would not do: it is ignored inside
 * a shadow root's stylesheet. Registration is document-wide and happens once; a second copy of
 * the library (a versioned registry) finds the names registered and leaves them.
 */
function registerPopoverHooks() {
  if (typeof CSS === 'undefined' || typeof CSS.registerProperty !== 'function') return;
  for (const name of ['--al-c-popover-offset', '--al-c-popover-shift']) {
    try {
      CSS.registerProperty({ name, syntax: '<length-percentage>', inherits: true, initialValue: '0px' });
    } catch {
      /* Already registered. */
    }
  }
}
registerPopoverHooks();

/**
 * A floating panel anchored to a trigger, for contextual information or
 * actions: a kebab or account menu (with `variant="menu"` and an `al-menu`
 * inside), a small settings panel, or extra detail that needs interactive
 * content. Supply the trigger in the `trigger` slot and the content in the
 * body, `header` and `footer` slots; `position` picks the side it opens on.
 *
 * Do not use it for a short, non-interactive hint on hover or focus (use
 * `al-tooltip`), for a task that must be completed or dismissed before the
 * page can be used (use `al-dialog`, or `al-drawer` for a side panel), or for
 * choosing a form value (use `al-select` or `al-combobox`).
 *
 * Behaviour: activating the trigger toggles the panel; Escape, a mousedown
 * outside it, the close button (`isDismissible`) and, with `variant="menu"`,
 * selecting an `al-menu-item` close it. While open, focus is trapped in the
 * panel; on close it returns to the trigger. On viewports up to the small
 * breakpoint the panel is centred full-screen instead of anchored.
 *
 * The open panel renders in the top layer (the Popover API, anchored to the
 * trigger with CSS anchor positioning, or measured where that is missing), so
 * it is safe inside `al-card` (`overflow: hidden`), in an `al-table` cell or in
 * any scrolling region: no ancestor clips it, it paints above every stacking
 * context, and it moves with the trigger when the page or a container scrolls.
 * A closed panel takes no space. In a browser without the Popover API it falls
 * back to absolute positioning inside the popover, which such an ancestor clips.
 *
 * Accessibility: the panel is `role="dialog"`, named by its heading or
 * `header` slot when there is one, otherwise by the trigger's `label` or text
 * (so give an icon-only trigger a `label`); the trigger's `isExpanded` (and so its
 * `aria-expanded`) follows the open state. A trigger that is not focusable on
 * its own (plain text) is given a tab stop and opens with Enter or Space.
 *
 * @summary A floating panel or menu anchored to a trigger, with focus trapping and light dismiss.
 *
 * @slot - The body of the panel.
 * @slot header - Header content shown beside the heading, above the body.
 * @slot footer - Footer content below the body, such as actions (put several in an `<al-layout direction="row" justify="end" grow>`).
 * @slot trigger - The control that opens and closes the panel, usually an `<al-button>` (an icon-only one needs `hideText` and `label`).
 *
 * @fires {CustomEvent<{ active: boolean }>} onPopoverOpen - Fired when the popover opens through the trigger, `open()` or `toggleActive()`. `e.detail.active` is `true`. Not fired when `isActive` is set directly.
 * @fires {CustomEvent<{ active: boolean }>} onPopoverClose - Fired when the popover closes by any path (trigger, Escape, outside mousedown, close button, menu selection, `close()`). `e.detail.active` is `false`. Not fired when `isActive` is set directly.
 * @fires {CustomEvent<{ active: boolean }>} onPopoverCloseButton - Fired only when the close button (`isDismissible`) is activated, after `onPopoverClose`. `e.detail.active` is `false`. Use `onPopoverClose` to catch every close path.
 *
 * @cssproperty --al-popover-width - Width of the popover's own box (the trigger row). Defaults to `max-content`.
 * @cssproperty --al-popover-trigger-width - Width of the trigger wrapper. Defaults to `max-content`.
 * @cssproperty --al-popover-trigger-z-index - Stacking order of the trigger wrapper. Defaults to `0`.
 * @cssproperty --al-popover-container-width - Width of the floating panel. Defaults to `max-content` (capped at 432px). Give a length, not a percentage: the open panel renders in the top layer, where a percentage is of the viewport.
 * @cssproperty --al-popover-container-height - Height of the floating panel. Defaults to `auto` (capped at the viewport height).
 * @cssproperty --al-popover-container-padding - Padding of the floating panel. Defaults to `var(--al-semantic-space)`; `variant="menu"` uses 0.
 * @cssproperty --al-popover-body-gap - Gap between children of the body slot. Defaults to `var(--al-semantic-space)`.
 * @cssproperty --al-popover-offset - Distance between the trigger and the panel, a length (a unitless `0` is accepted). Defaults to `var(--al-semantic-space-xs)`, or 0 with `variant="menu"`.
 * @cssproperty --al-popover-shift - Offset of the panel along the trigger edge it aligns to (for example, how far a `bottom-left` panel extends past the trigger's end). Defaults to 0.
 */
export class ALPopover extends ALElement {
  static el = 'al-popover';

  private elementMap = register({
    elements: [
      [ALHeading.el, ALHeading],
      [ALButton.el, ALButton],
      [ALIconClose.el, ALIconClose],
      [ALFocusTrap.el, ALFocusTrap]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  /**
   * Shows the panel in the top layer while `isActive`, anchored to the popover's own box.
   * @internal
   */
  protected readonly topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-popover'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-popover__container'),
    isOpen: () => this.isActive === true,
    /* A panel that would open past the end of the page opens above its trigger instead. */
    flip: () => true,
    /* A modal opened over the open panel (e.g. a "Sign out…" confirm launched from it). */
    close: () => this.close()
  });

  private headingEl = unsafeStatic(this.elementMap.get(ALHeading.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private focusTrapEl = unsafeStatic(this.elementMap.get(ALFocusTrap.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The panel style.
   * - **default** (or omitted) is a padded content panel
   * - **menu** removes the padding and the trigger offset, so an `al-menu` sits flush, and
   *   selecting an `al-menu-item` inside closes the popover
   */
  @property()
  accessor variant: 'default' | 'menu';

  /**
   * The panel's title, rendered as an `h2` at the top of the panel; it also names the panel
   * (`aria-labelledby`). Omit it for a panel without a title.
   */
  @property()
  accessor heading: string;

  /**
   * Where the panel opens: the first word is the side of the trigger, the second the direction the
   * panel extends from it (measured; left-to-right layout). Defaults to `bottom-left`. A trigger at
   * the right edge of its container (a kebab in a card's top-right corner) wants `bottom-left`,
   * which opens inward; a trigger at the left edge wants `bottom-right`.
   * - **bottom-left** (default) below; right edges aligned, extends to the left
   * - **bottom-right** below; left edges aligned, extends to the right
   * - **bottom-center** below, centred on the trigger
   * - **top-left** / **top-right** / **top-center** the same, above the trigger
   * - **left** / **right** beside the trigger on that side; top edges aligned, extends down
   * - **left-top** / **right-top** beside the trigger on that side; bottom edges aligned, extends up
   */
  @property()
  accessor position:
    | 'bottom-center'
    | 'bottom-right'
    | 'bottom-left'
    | 'top-center'
    | 'top-right'
    | 'top-left'
    | 'left'
    | 'left-top'
    | 'right'
    | 'right-top' = 'bottom-left';

  /**
   * Whether the panel is open. Setting it directly shows or hides the panel without firing
   * `onPopoverOpen`/`onPopoverClose` or returning focus to the trigger; call `open()`, `close()`
   * or `toggleActive()` for that.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Whether the panel shows a close button in its header. Escape and an outside mousedown close it
   * either way.
   */
  @property({ type: Boolean })
  accessor isDismissible: boolean;

  /**
   * The id given to the panel's own title, which labels the panel through `aria-labelledby`.
   * Generated by the component; it is not a reference to an external label.
   * @internal
   */
  @property()
  accessor ariaLabelledBy: string;

  /**
   * How many milliseconds after opening the focus trap activates and moves focus into the panel,
   * so focus does not land before the fade-in transition has made the panel visible. Defaults to 400.
   */
  @property({ type: Number })
  accessor transitionDelay: number = 400;

  /**
   * Query the popover trigger
   * @internal
   */
  @queryAssignedElements({ slot: 'trigger' })
  accessor popoverTrigger: any[];

  /**
   * Query the popover trigger inner element
   * @internal
   */
  get popoverTriggerButton(): any {
    if (this.popoverTrigger[0] && this.popoverTrigger[0].shadowRoot) {
      return this.popoverTrigger[0].shadowRoot.querySelector('*');
    }
  }

  /**
   * Contructor
   * 1. Bind the context of the handleOnClickOutside method
   * 2. Add a listener that closes the popover when a selection is made within its slotted menu component (if it has one)
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this); /* 1 */
    /* 2 */
    this.addEventListener('onMenuItemSelect', () => {
      if (this.variant == 'menu') {
        this.close();
      }
    });
  }

  /**
   * Connected callback lifecycle
   * 1. Add mousedown event listener
   */
  connectedCallback() {
    super.connectedCallback();
    globalThis.addEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
  }

  /**
   * Disconnected callback lifecycle
   * 1. Remove mousedown event listener
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    globalThis.removeEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
  }

  /**
   * A11y — true when the slotted trigger contains its own focusable control, or
   * the popover itself sits inside an interactive host (see
   * isHostedInControl), in which case the trigger wrapper must not add a second
   * tab stop.
   * @internal
   */
  @state()
  accessor triggerHasOwnFocusable: boolean = false;

  /**
   * A11y — decide whether the trigger wrapper needs its own tab stop.
   *
   * The wrapper is a plain `<div>` carrying `@click`. When the consumer slots a
   * control that is already focusable (`<al-button slot="trigger">`) the click
   * a keyboard press produces bubbles up to it and everything works. When they
   * slot something inert (`<span slot="trigger">`) there was NO keyboard path
   * at all — measured before this fix: the wrapper was not tabbable and Enter
   * did nothing, so the component could not be opened without a mouse (WCAG
   * 2.1.1). al-tooltip already solved this; the same shape is used here.
   */
  private syncTriggerFocusability() {
    const slotted = Array.from(this.querySelectorAll('[slot="trigger"]'));
    this.triggerHasOwnFocusable = this.isHostedInControl() || slotted.some((el) => getFocusableElements(el).length > 0);
  }

  /**
   * A11y — true when the popover is slotted inside a control that is already
   * the button: an `<al-toggle-button>` (which renders `role="button"` around
   * its content and opens the popover it hosts), or a native `<button>` /
   * `[role="button"]` ancestor. The wrapper's own `role="button"` +
   * `tabindex` would then nest one button inside another (axe
   * `nested-interactive`, WCAG 4.1.2) and add a second tab stop for the same
   * action. Matches by tag so a versioned registration
   * (`al-toggle-button-2-0-0`) counts.
   */
  private isHostedInControl(): boolean {
    for (let parent = this.parentElement; parent; parent = parent.parentElement) {
      if (/^al-toggle-button(?:-\d|$)/.test(parent.localName)) return true;
      if (parent.matches('button, [role="button"]')) return true;
    }
    return false;
  }

  /** A11y — Enter/Space on the wrapper, for the inert-trigger case above. */
  private handleTriggerKeydown(e: KeyboardEvent) {
    if (this.triggerHasOwnFocusable) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.toggleActive();
    }
  }

  /**
   * First updated lifecycle
   * 1. Wait for slotted components to be loaded
   * 2. Set aria-expanded on the trigger for A11y
   */
  async firstUpdated() {
    await this.updateComplete;
    this.syncTriggerFocusability();
    await this.updateComplete; /* 1 */
    this.setAria(); /* 2 */
  }

  /**
   * Updated lifecycle
   * 1. Update aria-expanded on the trigger based on if isActive
   */
  updated() {
    this.setAria();
  }

  /**
   * Report the open state on the trigger
   * 1. Dynamically sets the aria-labelledby for A11y
   * 2. A trigger with an `isExpanded` property (al-button) renders `aria-expanded` on its own
   *    control. This used to be assigned to the control INSIDE the trigger's shadow root — a
   *    native `<button>`, where `isExpanded` is an inert expando — so no trigger ever reported
   *    the open state.
   * 3. A native control slotted directly (`<button slot="trigger">`) gets the attribute itself.
   *    An inert trigger is covered by the wrapper's own `role="button"` + `aria-expanded` (render).
   * @internal
   */
  setAria() {
    /* 1 */
    this.ariaLabelledBy = this.ariaLabelledBy || nanoid();
    const trigger = this.popoverTrigger?.[0] as (HTMLElement & { isExpanded?: boolean }) | undefined;
    if (!trigger) {
      return;
    }
    const expanded = this.isActive === true;
    if ('isExpanded' in trigger) {
      trigger.isExpanded = expanded; /* 2 */
    } else if (trigger.matches('button, a[href], [role="button"]')) {
      trigger.setAttribute('aria-expanded', String(expanded)); /* 3 */
    }
  }

  /**
   * Handles the click event outside the component:
   * 1. Check if the popover is active
   * 2. Determine if the click occurred inside the active popover
   * 3. Check if the click occurred outside the active popover
   * 4. Close the popover if the click occurred outside it
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    /* 1 */
    if (this.isActive) {
      const didClickInside = e.composedPath().includes(this.shadowRoot.host); /* 2 */
      /* 3 */
      if (!didClickInside) {
        /* 4 */
        this.close();
      }
    }
  }

  /**
   * Handle on keydown events
   * 1. When the Enter key is pressed on the trigger, open the popover and prevent default button click
   * 2. If the popover is open and escape is keyed, close the popover and return focus to the trigger button
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    const { target } = e as any;
    /* 1 */
    if (this.slotNotEmpty('trigger') && target.matches('[slot="trigger"]') && e.code === 'Enter') {
      e.preventDefault();
      this.toggleActive();
    }
    /* 2 */
    if (this.isActive === true && e.code === 'Escape') {
      this.close();
    }
  }

  /**
   * Handle on click of close button
   * 1. Toggle the active state between true and false
   * 2. Dispatch a custom event on click of close button
   * @internal
   */
  handleOnCloseButton() {
    this.toggleActive();
    this.dispatch({
      eventName: 'onPopoverCloseButton',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /**
   * Open the panel when it is closed and close it when it is open, firing `onPopoverOpen` or
   * `onPopoverClose`. This is what activating the trigger does.
   */
  public toggleActive() {
    this.isActive = !this.isActive; /* 1 */

    /* 2 */
    if (this.isActive) {
      this.open();
    } else {
      this.close();
    }
  }

  /**
   * Open the panel and fire `onPopoverOpen`. Focus moves into the panel after `transitionDelay`.
   */
  public open() {
    this.isActive = true; /* 1 */
    /* 2 */
    this.dispatch({
      eventName: 'onPopoverOpen',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /**
   * Close the panel, return focus to the trigger and fire `onPopoverClose`.
   */
  public close() {
    this.isActive = false; /* 1 */
    /* 2 */
    if (this.popoverTriggerButton) {
      setTimeout(() => {
        this.popoverTriggerButton.focus();
      }, 1);
    }
    /* 3 */
    this.dispatch({
      eventName: 'onPopoverClose',
      detailObj: {
        active: this.isActive
      }
    });
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-popover', {
      'al-c-popover--menu': this.variant === 'menu',
      'al-c-popover--bottom-center': this.position === 'bottom-center',
      'al-c-popover--bottom-right': this.position === 'bottom-right',
      'al-c-popover--bottom-left': this.position === 'bottom-left',
      'al-c-popover--top-center': this.position === 'top-center',
      'al-c-popover--top-right': this.position === 'top-right',
      'al-c-popover--top-left': this.position === 'top-left',
      'al-c-popover--left': this.position === 'left',
      'al-c-popover--left-top': this.position === 'left-top',
      'al-c-popover--right': this.position === 'right',
      'al-c-popover--right-top': this.position === 'right-top',
      'al-is-active': this.isActive === true
    });
    /*
     * The panel is named by its title when one renders (the reference used to dangle when there was
     * none). Without a title — a menu popover — it takes the trigger's name, since an id reference
     * cannot reach the trigger across the shadow boundary.
     */
    const hasTitle = !!(this.slotNotEmpty('header') || this.heading);
    const trigger = this.querySelector<HTMLElement>('[slot="trigger"]');
    const triggerName = hasTitle ? undefined : (trigger?.getAttribute('label') || trigger?.textContent || '').replace(/\s+/g, ' ').trim();

    return html`
      <div class="${componentClassNames}" @keydown=${this.handleOnKeydown}>
        ${this.slotNotEmpty('trigger') &&
        html`
          <div
            class="al-c-popover__trigger"
            tabindex=${ifDefined(this.triggerHasOwnFocusable ? undefined : '0')}
            role=${ifDefined(this.triggerHasOwnFocusable ? undefined : 'button')}
            aria-expanded=${ifDefined(this.triggerHasOwnFocusable ? undefined : this.isActive === true ? 'true' : 'false')}
            @click=${this.toggleActive}
            @keydown=${this.handleTriggerKeydown}
          >
            <slot name="trigger"></slot>
          </div>
        `}
        <${this.focusTrapEl} .transitionDelay=${this.transitionDelay} ?isActive=${this.isActive}>
          <div
            class="al-c-popover__container"
            role="dialog"
            aria-labelledby=${ifDefined(hasTitle ? this.ariaLabelledBy : undefined)}
            aria-label=${ifDefined(triggerName || undefined)}
          >
          ${(this.slotNotEmpty('header') || this.heading || this.isDismissible) &&
            html`
              <div class="al-c-popover__header">
                ${(this.slotNotEmpty('header') || this.heading) &&
                html`
                  <div class="al-c-popover__title" id=${this.ariaLabelledBy}>
                    ${this.heading &&
                    html`
                      <${this.headingEl} tagName="h2">${this.heading}</${this.headingEl}>
                    `}
                    <slot name="header"></slot>
                  </div>
                `}
                ${this.isDismissible
                  ? html`
                  <${this.buttonEl} class="al-c-popover__close-button" variant="bare" ?hideText=${true} @click=${this.handleOnCloseButton}>
                    Close<${this.iconCloseEl} class="al-c-popover__icon-close" slot="after"></${this.iconCloseEl}>
                  </${this.buttonEl}>
                `
                  : html``}
              </div>
            `}
            <div class="al-c-popover__body">
              <slot></slot>
            </div>
            ${this.slotNotEmpty('footer') &&
            html`
              <div class="al-c-popover__footer">
                <slot name="footer"></slot>
              </div>
            `}
          </div>
        </${this.focusTrapEl}>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALPopover.el) === undefined) {
  customElements.define(ALPopover.el, ALPopover);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-popover': ALPopover;
  }
}
