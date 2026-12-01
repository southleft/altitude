/* eslint-disable lit-a11y/click-events-have-key-events --
 * The trigger wrapper takes `tabindex="0"` only when the slotted trigger has
 * nothing focusable of its own (`syncTriggerFocusability`), and the keydown that
 * activates it — Enter/Space -> `toggleActive` — sits on the PARENT wrapper, so
 * it catches the bubbled event. The rule requires the handler on the same
 * element as the click and cannot follow that. Verified by test: an inert
 * trigger is tabbable and opens on Enter.
 */
/* eslint-disable lit-a11y/accessible-name --
 * `role="tooltip"` here wraps `<slot></slot>`: the tooltip's accessible name IS
 * its slotted content, supplied by the consumer, and at runtime it has one. The
 * rule cannot see through a shadow slot, so it reports every slotted tooltip —
 * the same blind spot that makes `lit-a11y/list` unusable on this library (see
 * eslint.config.js).
 *
 * Adding an `aria-label` to satisfy it would be actively WRONG: it would
 * override the visible text with a generic string, so the tooltip would be
 * announced as something other than what it says on screen. A false positive is
 * better suppressed than appeased.
 */
import { html, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { nanoid } from 'nanoid';
import { ifDefined } from 'lit/directives/if-defined.js';
import { styleMap } from 'lit/directives/style-map.js';
import { ALElement } from '../ALElement';
import getFocusableElements from '../../directives/getFocusableElements';
import { TopLayerController } from '../../controllers/top-layer';
import styles from './tooltip.scss';

/**
 * Boolean attribute parser: a bare attribute or any other value means true,
 * `"false"` means false, and removing the attribute means false. Lit's own
 * Boolean converter reads ANY value, `"false"` included, as true, so markup
 * such as `isActive="false"` (which the usage validator accepts) did the
 * opposite of what it says.
 */
const booleanAttribute = {
  fromAttribute(value: string | null): boolean {
    return value !== null && value.trim().toLowerCase() !== 'false';
  }
};

/**
 * A small floating label attached to a trigger, shown on hover and on keyboard
 * focus: the name of an icon-only control, the definition of a term, a
 * keyboard shortcut. You slot the element it describes into `trigger` and the
 * text into the default slot; the panel is `role="tooltip"` and hidden from
 * assistive technology until shown.
 *
 * It opens on pointer hover and on focus of the trigger, closes when the
 * pointer leaves, on Escape or Tab, when focus leaves the trigger, and on a
 * click outside; clicking the trigger (or Enter/Space) toggles it. With
 * `isInteractive` it ignores hover and focus and opens only on click, so the
 * pointer can move into it.
 *
 * Prefer a non-focusable trigger (a `<span>` or an icon): the tooltip then
 * gives the trigger its tab stop and wires `aria-describedby` to it. A focusable
 * slotted control (an `<al-button>`) keeps its own tab stop and opens the
 * tooltip on focus, but the description cannot reach it across the shadow
 * boundary, so give that control its own accessible name.
 *
 * Do not use it for information the user needs to complete a task (put helper
 * text under the field, e.g. `fieldNote` on `<al-input>`), for content longer
 * than a phrase or with its own controls (use `<al-popover>`), or to report the
 * result of an action (use `<al-toast>`).
 *
 * The shown panel renders in the top layer (the Popover API, anchored to the
 * trigger), so a tooltip is safe inside `<al-card>`, an `<al-table>` cell or a
 * scrolling region: an ancestor that clips overflow does not cut it off. In a
 * browser without the Popover API it falls back to absolute positioning beside
 * the trigger, which such an ancestor clips.
 *
 * @summary Hover and focus label for a trigger: names icon-only controls, defines terms, shows shortcuts.
 *
 * @slot - The tooltip text. Keep it to a short phrase.
 * @slot prefix - Optional content before the text inside the panel, e.g. a keyboard shortcut such as `⌘ C`.
 * @slot trigger - The element the tooltip describes and opens from, e.g. `<span slot="trigger">Reorder point</span>` or an `<al-button slot="trigger">`.
 *
 * @fires {CustomEvent<{ active: true }>} onTooltipOpen - Fired each time the tooltip is shown (hover, focus, click, Enter/Space, or `open()`).
 * @fires {CustomEvent<{ active: false }>} onTooltipClose - Fired each time the tooltip is hidden (pointer leave, Escape, Tab, focus leaving the trigger, outside click, or `close()`).
 *
 * @cssproperty --al-tooltip-container-width - Maximum width of the panel before its text wraps. Defaults to 256px.
 */
export class ALTooltip extends ALElement {
  static el = 'al-tooltip';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Shows the panel in the top layer while `isActive`, anchored to the trigger.
   * @internal
   */
  protected readonly topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-tooltip'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-tooltip__container'),
    isOpen: () => this.isActive === true,
    close: () => this.close()
  });

  /**
   * Draws the small arrow on the panel, pointing at the trigger. On by
   * default; turn it off with `hasArrow="false"` or the property.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor hasArrow: boolean = true;

  /**
   * The side of the trigger the panel opens on: `top` (the default), `bottom`,
   * `left` or `right`. With `isDynamic` the component may change it to keep the
   * panel on screen.
   */
  @property()
  accessor position: 'top' | 'bottom' | 'left' | 'right' = 'top';

  /**
   * Whether the panel is shown. Set and cleared by hover, focus and click; set
   * it yourself to show the tooltip from code (prefer `open()` / `close()`,
   * which also fire the events).
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isActive: boolean;

  /**
   * Each time it opens, checks whether the panel would overflow the viewport
   * and, if so, rewrites `position` to the opposite side.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isDynamic: boolean;

  /**
   * Opens and closes only on click (or Enter/Space on the trigger), ignoring
   * hover and focus, so the pointer can move into the panel. An outside click,
   * Escape or Tab still closes it.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isInteractive: boolean;

  /**
   * The `id` the component gives its own panel, which the trigger wrapper's
   * `aria-describedby` points at. Despite the name it is not a reference to
   * your own element. Generated; set it only when you need a stable id.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Query the tooltip container
   * @internal
   */
  @query('.al-c-tooltip__container')
  accessor tooltipContainer: HTMLElement;

  /**
   * Query the tooltip trigger
   * @internal
   */
  @query('.al-c-tooltip__trigger')
  accessor tooltipTrigger: HTMLElement;

  /**
   * A11y — true when the slotted trigger contains its own focusable control,
   * in which case the trigger wrapper must not add a second tab stop.
   * @internal
   */
  @state()
  accessor triggerHasOwnFocusable: boolean = false;

  /**
   * Get the document dir
   * @internal
   */
  get isRTL(): boolean {
    return document.dir === 'rtl';
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
  }

  /**
   * Connected callback lifecycle
   * 1. Add mousedown event listener
   * 2. Add mouseover event listener
   * 3. Add mouseout event listener
   */
  connectedCallback() {
    super.connectedCallback();
    /* 1. Generate the description id here, not in firstUpdated: the container
       renders `id=${this.ariaDescribedBy}` on the very first pass, and setting
       it later meant the first paint shipped `id="undefined"`. */
    this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    globalThis.addEventListener('mousedown', this.handleOnClickOutside, false); /* 2 */
    this.addEventListener('mouseover', this.handleOnMouseOver);
    this.addEventListener('mouseout', this.handleOnMouseOut);
  }

  /**
   * Disconnected callback lifecycle
   * 1. Remove mousedown event listener
   * 2. Remove mouseover event listener
   * 3. Remove mouseout event listener
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    globalThis.removeEventListener('mousedown', this.handleOnClickOutside, false); /* 2 */
    this.removeEventListener('mouseover', this.handleOnMouseOver);
    this.removeEventListener('mouseout', this.handleOnMouseOut);
  }

  /**
   * First updated lifecycle
   * 1. Wait for slotted components to be loaded
   * 2. Dynamically sets the aria-describedby for A11y
   * 3. Do not display the tooltip container if the height is less than 16px, which means it's empty
   */
  async firstUpdated() {
    await this.updateComplete; /* 1 */
    this.syncTriggerFocusability(); /* 2 */
    /* 3 */
    if (this.tooltipContainer.clientHeight < 16) {
      this.tooltipContainer.style.display = 'none';
    }
  }

  /**
   * A11y — decide whether the trigger wrapper needs its own tab stop.
   *
   * The wrapper was unconditionally `tabindex="0"`. When the consumer slots a
   * control that is already focusable (`<al-button slot="trigger">`) that
   * produced **two** tab stops for one control. The wrapper is only tabbable
   * when the slotted trigger has nothing focusable of its own — which is the
   * documented usage (`<span slot="trigger">`).
   */
  private syncTriggerFocusability() {
    const slotted = Array.from(this.querySelectorAll('[slot="trigger"]'));
    this.triggerHasOwnFocusable = slotted.some(
      (el) => getFocusableElements(el).length > 0
    );
  }

  /**
   * Handle all dynamic placement
   * @internal
   */
  async setDynamicPosition() {
    await this.updateComplete;
    if (this.isDynamic) {
      const body = document.querySelector('body').getBoundingClientRect();
      const tooltipContainter = this.tooltipContainer.getBoundingClientRect();

      /**
       * If tooltip container breaks out the left side of the window, position it to the right
       */
      if (tooltipContainter.left < 0) {
        this.position = this.isRTL ? 'left' : 'right';
      }

      /**
       * If tooltip container breaks out the right side of the window, position it to the left
       */
      if (tooltipContainter.right >= body.width) {
        this.position = this.isRTL ? 'right' : 'left';
      }

      /**
       * If tooltip container breaks out the top side of the window, position it to the bottom
       */
      if (tooltipContainter.top < 0) {
        this.position = 'bottom';
      }

      /**
       * If tooltip container breaks out the bottom side of the window, position it to the top
       */
      if (tooltipContainter.bottom >= window.innerHeight) {
        this.position = 'top';
      }
    }
  }

  /**
   * Handles the click event outside the component:
   * 1. Check if the tooltip is active
   * 2. Determine if the click occurred inside the active tooltip
   * 3. Check if the click occurred outside the active tooltip
   * 4. Close the tooltip if the click occurred outside it
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    /* 1 */
    if (this.isActive) {
      const didClickInside = e.composedPath().includes(this.shadowRoot.host); /* 2 */
      /* 3 */
      if (e.target !== document.querySelector('html') && !didClickInside) {
        /* 4 */
        this.close();
      }
    }
  }

  /**
   * Handle on keydown events
   * 1. If the tooltip is open and escape or tab is keyed, close the tooltip and return focus to the trigger
   * 2. If the enter or spacebar is keyed, toggle the tooltip open or close
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (this.isActive) {
      if (e.code === 'Escape' || e.code === 'Tab') {
        this.close(); /* 1 */
      }
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      this.toggleActive(); /* 2 */
    }
  }

  /**
   * Handle on mouse over events
   * 1. If the toolip is interactive, ignore the mouse handler active state
   * @internal
   */
  handleOnMouseOver() {
    if (!this.isInteractive) {
      this.open();
    }
  }

  /**
   * Handle on mouse out events
   * 1. If the toolip is interactive, ignore the mouse handler active state
   * @internal
   */
  handleOnMouseOut() {
    if (!this.isInteractive) {
      this.close();
    }
  }

  /**
   * Handle on focus events
   * 1. If the toolip is interactive, ignore the focus handler active state
   *
   * Bound to `focusin` on the trigger wrapper, not `focus`. `focus` does not
   * bubble, so it only ever fired for the wrapper's OWN tab stop: a slotted
   * focusable trigger (`<al-button slot="trigger">`) took focus without the
   * tooltip opening, leaving keyboard users nothing (WCAG 1.4.13 / 2.1.1).
   * @internal
   */
  handleOnFocus() {
    if (!this.isInteractive) {
      this.open();
    }
  }

  /**
   * Close a hover/focus tooltip when focus leaves its trigger for somewhere
   * outside this element.
   * @internal
   */
  handleOnBlur(e: FocusEvent) {
    if (this.isInteractive || !this.isActive) return;
    const next = e.relatedTarget as Node | null;
    if (next && (this.contains(next) || this.shadowRoot?.contains(next))) return;
    this.close();
  }

  /**
   * Show the tooltip if it is hidden, hide it if it is shown, firing the matching event.
   */
  toggleActive() {
    this.isActive = !this.isActive; /* 1 */

    /* 2 */
    if (this.isActive) {
      this.open();
    } else {
      this.close();
    }
  }

  /**
   * Show the tooltip (repositioning it first when `isDynamic`) and fire `onTooltipOpen`.
   */
  open() {
    this.isActive = true; /* 1 */
    this.setDynamicPosition(); /* 2 */
    /* 3 */
    this.dispatch({
      eventName: 'onTooltipOpen',
      detailObj: {
        active: this.isActive
      }
    });
  }

  /**
   * Hide the tooltip and fire `onTooltipClose`.
   */
  close() {
    this.isActive = false; /* 1 */
    /* 2 */
    this.dispatch({
      eventName: 'onTooltipClose',
      detailObj: {
        active: this.isActive
      }
    });
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-tooltip', {
      'al-c-tooltip--top': this.position === 'top',
      'al-c-tooltip--bottom': this.position === 'bottom',
      'al-c-tooltip--left': this.position === 'left',
      'al-c-tooltip--right': this.position === 'right',
      'al-is-dynamic': this.isDynamic === true,
      'al-is-active': this.isActive === true,
      'al-is-interactive': this.isInteractive === true,
      'al-has-prefix': this.slotNotEmpty('prefix'),
      'al-has-arrow': this.hasArrow
    });

    return html`
      <div class="${componentClassNames}" @keydown=${this.handleOnKeydown}>
        ${this.slotNotEmpty('trigger') &&
        html`
          <div
            class="al-c-tooltip__trigger"
            tabindex=${ifDefined(this.triggerHasOwnFocusable ? undefined : '0')}
            aria-describedby=${this.ariaDescribedBy}
            @click=${this.toggleActive}
            @focusin=${this.handleOnFocus}
            @focusout=${this.handleOnBlur}
          >
            <slot name="trigger"></slot>
          </div>
        `}
        <div class="al-c-tooltip__container" tabindex="-1" role="tooltip" id=${this.ariaDescribedBy} aria-hidden=${this.isActive ? false : true} style=${styleMap({ display: this.isActive ? undefined : 'none' })}>
          ${this.slotNotEmpty('prefix') &&
          html`
            <div class="al-c-tooltip__prefix">
              <slot name="prefix"></slot>
            </div>
          `}
          <slot></slot>
        </div>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTooltip.el) === undefined) {
  customElements.define(ALTooltip.el, ALTooltip);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-tooltip': ALTooltip;
  }
}
