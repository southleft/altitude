import { html } from 'lit';
import { property, queryAssignedElements } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import getFocusableElements from '../../directives/getFocusableElements';

/**
 * Keeps keyboard focus inside its slotted content while `isActive` is true:
 * Tab from the last focusable element wraps to the first, and Shift+Tab from
 * the first wraps to the last. It is the focus-containment primitive inside
 * `al-dialog`, `al-drawer` (modal), `al-popover` and `al-command-palette`.
 *
 * Use it directly only when you build your own modal surface. If you need a
 * dialog, a side panel or an anchored panel, use `al-dialog`, `al-drawer` or
 * `al-popover`, which already own a trap plus everything a trap alone does
 * not do.
 *
 * What it does:
 * - Recomputes the focusable set on every Tab, so content that appears,
 *   disappears or becomes enabled after activation is respected. Focusable
 *   elements inside nested shadow roots and slots count; `inert`, hidden and
 *   disabled elements do not.
 * - On activation (after `transitionDelay` ms) moves focus to, in order:
 *   `initialFocusEl` when you set it to an element inside the trap; else the
 *   first focusable element carrying the `al-is-selected` class; else the
 *   first focusable element; else the first slotted element itself, made
 *   programmatically focusable with `tabindex="-1"`.
 *
 * What it does NOT do (the owning surface must):
 * - restore focus to the trigger when it is released;
 * - close on Escape;
 * - make the page behind it `inert` or hide it from assistive technology;
 * - add any role or `aria-modal`. It renders no semantics of its own.
 *
 * @summary Wraps Tab / Shift+Tab inside its content while active; the focus-containment primitive behind dialog, drawer and popover.
 *
 * @slot - The content to contain. Every slotted element counts towards the trap; when nothing inside is focusable, the first slotted element receives focus.
 */
export class ALFocusTrap extends ALElement {
  static el = 'al-focus-trap';

  /**
   * Turns the trap on.
   * Setting it to true places initial focus (after `transitionDelay`) and
   * starts wrapping Tab; setting it to false stops wrapping. Releasing the trap
   * does not move focus anywhere.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Milliseconds to wait after `isActive` becomes true before placing initial focus.
   * Set it to the length of an opening transition, because an element that is
   * still `visibility: hidden` cannot receive focus. Defaults to 0.
   */
  @property({ type: Number })
  accessor transitionDelay: number = 0;

  /**
   * The first focusable element found the last time the trap computed its edges.
   * Recomputed on every Tab.
   *
   * @internal
   */
  @property({ attribute: false })
  accessor firstFocusableEl: HTMLElement;

  /**
   * The last focusable element found the last time the trap computed its edges.
   * Recomputed on every Tab.
   *
   * @internal
   */
  @property({ attribute: false })
  accessor lastFocusableEl: HTMLElement;

  /**
   * The element that receives focus when the trap activates.
   * Set it (as a property, it has no attribute) to an element inside the
   * trapped content to override the default choice. When it is unset, or points
   * outside the trap, the trap picks: the `al-is-selected` item, else the first
   * focusable element, else the content itself.
   */
  @property({ attribute: false })
  accessor initialFocusEl: HTMLElement;

  /**
   * The elements assigned to the default slot.
   *
   * @internal
   */
  @queryAssignedElements()
  accessor slottedContent: Array<HTMLElement>;

  /**
   * The element this trap chose for initial focus on its last activation, so a value the trap wrote into `initialFocusEl` itself is never mistaken for a consumer's choice on the next activation.
   */
  private computedInitialFocusEl: HTMLElement | undefined;

  constructor() {
    super();

    this.handleOnKeydown = this.handleOnKeydown.bind(this);
  }

  /**
   * One keydown listener on the trap itself, for the trap's whole lifetime.
   *
   * The previous implementation snapshotted the first and last focusable
   * elements when the trap opened and hung a `keydown` listener on each of
   * them. That snapshot went stale the moment the trapped content changed —
   * an error message appearing, a disabled button enabling, a list filtering
   * down — and focus then escaped past a boundary that no longer existed.
   * `keydown` is `composed`, so one listener here sees Tab from anywhere
   * inside, including nested shadow roots.
   */
  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('keydown', this.handleOnKeydown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('keydown', this.handleOnKeydown);
  }

  /**
   * The deepest active element, following shadow roots down from the
   * DOCUMENT.
   *
   * It used to start at this trap's own root node. A trap rendered inside a
   * component's shadow root (al-drawer, al-dialog, al-popover) contains that
   * component's SLOTTED content, which lives in the light DOM, so with focus on
   * a slotted field the shadow root's `activeElement` is null. Every Tab from
   * a slotted control then read as "focus is outside" and wrapped to the first
   * control: in a drawer form, Tab cycled between the close button and the
   * first field, and every other field and the footer buttons were out of
   * reach from the keyboard.
   */
  private getActiveElement(): HTMLElement | null {
    let active = (this.ownerDocument ?? document).activeElement as HTMLElement | null;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement as HTMLElement;
    }
    return active;
  }

  /**
   * Every focusable element across ALL slotted elements, in slot order.
   *
   * This used to look at `slottedContent[0]` only, so a trap holding two
   * sibling elements (`<al-focus-trap><input><button></al-focus-trap>`) let
   * focus escape from the second one. The library's own composites slot a
   * single container, so for them this is unchanged.
   */
  private getTrappedFocusables(): HTMLElement[] {
    return (this.slottedContent ?? []).flatMap((el) => getFocusableElements(el));
  }

  /**
   * Is `node` inside this trap, following slots and shadow roots up the
   * composed tree?
   */
  private containsComposed(node: Node | null | undefined): boolean {
    let current: Node | null | undefined = node;
    while (current) {
      if (current === this) return true;
      current = (current as HTMLElement).assignedSlot ?? current.parentNode ?? (current as ShadowRoot).host;
    }
    return false;
  }

  /**
   * Wrap Tab / Shift+Tab at the live edges of the trap.
   * 1. Recompute the focusable set on *every* Tab, so it is never stale
   * 2. Keep the first/last properties in sync
   * 3. Wrap when focus is at (or has somehow left) an edge
   *
   * @internal
   */
  handleOnKeydown(evt: KeyboardEvent) {
    if (!this.isActive || evt.code !== 'Tab' || !this.slottedContent?.length) {
      return;
    }

    const focusableElements = this.getTrappedFocusables(); /* 1 */
    if (!focusableElements.length) {
      evt.preventDefault();
      return;
    }

    /* 2 */
    this.firstFocusableEl = focusableElements[0];
    this.lastFocusableEl = focusableElements[focusableElements.length - 1];

    /* 3 — only focus OUTSIDE the trap is pulled back in. A control inside it
       that the list does not hold (one the visibility check skips, such as
       al-file-upload's opacity-0 file input, which the browser still tabs to)
       is not an edge: the browser moves focus on from it. Treating it as
       "outside" wrapped Tab back to the first control and stranded the
       controls after it (a drawer's footer actions). */
    const active = this.getActiveElement();
    const index = active ? focusableElements.indexOf(active) : -1;
    const isOutside = index === -1 && !this.containsComposed(active);

    if (evt.shiftKey && (index === 0 || isOutside)) {
      this.lastFocusableEl.focus();
      evt.preventDefault();
    } else if (!evt.shiftKey && (index === focusableElements.length - 1 || isOutside)) {
      this.firstFocusableEl.focus();
      evt.preventDefault();
    }
  }

  /**
   * Updated lifecycle
   * 1. Listen for changes to the isActive property
   * 2. If the focus trap is active, apply the focus trap
   * 3. If the focus trap is inactive, remove the focus trap
   */
  updated(changedProperties: Map<string, unknown>) {
    /* 1 */
    if (changedProperties.has('isActive')) {
      /* 2 */
      if (this.isActive === true) {
        setTimeout(() => this.applyFocusTrap(), this.transitionDelay);
      /* 3 */
      } else if (this.isActive === false) {
        this.removeFocusTrap();
      }
    }
  }

  /**
   * Place initial focus when the trap opens.
   * 1. Query all focusable elements within the focus trap, including those nested within the shadow DOM.
   * 2. If there are no focusable elements, make the slotted content itself focusable and use it.
   * 3. Record the current edges (Tab recomputes them).
   * 4. Honour an `initialFocusEl` the consumer set to an element inside the trap.
   * 5. Otherwise prefer the selected item, then the first focusable element.
   * 6. Send focus to the initial focus element.
   *
   * @internal
   */
  applyFocusTrap() {
    if (!this.slottedContent?.length) {
      return;
    }

    const focusableElements = this.getTrappedFocusables(); /* 1 */

    /* 4 — a value this trap wrote itself on an earlier activation is not a
       consumer's choice, so it is recomputed rather than replayed. */
    const preset =
      this.initialFocusEl && this.initialFocusEl !== this.computedInitialFocusEl && this.containsComposed(this.initialFocusEl)
        ? this.initialFocusEl
        : undefined;

    /* 2 */
    if (!focusableElements.length) {
      this.firstFocusableEl = this.slottedContent[0];
      this.lastFocusableEl = this.slottedContent[0];

      if (preset) {
        preset.focus(); /* 6 */
        return;
      }

      this.slottedContent[0].setAttribute('tabindex', '-1');
      this.computedInitialFocusEl = this.slottedContent[0];
    } else {
      /* 3 */
      this.firstFocusableEl = focusableElements[0];
      this.lastFocusableEl = focusableElements[focusableElements.length - 1];

      if (preset) {
        preset.focus(); /* 6 */
        return;
      }

      /* 5 — `.al-is-selected` is looked up here rather than being treated as a
         focusable selector: it marks the item that should *receive* focus, and
         the elements that carry it are already focusable in their own right. */
      const selectedItem = focusableElements.find((item) => item.classList.contains('al-is-selected'));
      this.computedInitialFocusEl = selectedItem || this.firstFocusableEl;
    }

    this.initialFocusEl = this.computedInitialFocusEl;
    this.initialFocusEl.focus(); /* 6 */
  }

  /**
   * Release the trap.
   * - The keydown listener lives on this element for its whole lifetime, so
   *   there is nothing to detach; `isActive` gates it.
   * - Focus is deliberately NOT restored here: the owning surface knows where
   *   it should go (usually the trigger that opened it).
   *
   * @internal
   */
  removeFocusTrap() {
    this.firstFocusableEl = undefined;
    this.lastFocusableEl = undefined;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-focus-trap', { });

    return html`
      <div class="${componentClassNames}">
	      <slot></slot>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALFocusTrap.el) === undefined) {
  customElements.define(ALFocusTrap.el, ALFocusTrap);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-focus-trap': ALFocusTrap;
  }
}
