import { html, unsafeCSS } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { property, query, queryAssignedElements, state } from 'lit/decorators.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALMenu } from '../menu/menu';
import { ALPopover } from '../popover/popover';
import styles from './toggle-button.scss';

/**
 * True when `el` sits in an `<al-popover>`'s `trigger` slot (directly, or
 * inside the element that carries `slot="trigger"`). Matches the popover by
 * class and by tag, so a versioned registration (`al-popover-2-0-0`) counts.
 */
const isPopoverTrigger = (el: Element): boolean => {
  for (let child = el, parent = el.parentElement; parent; child = parent, parent = parent.parentElement) {
    if (parent instanceof ALPopover || /^al-popover(?:-\d|$)/.test(parent.localName)) {
      return child.getAttribute('slot') === 'trigger';
    }
  }
  return false;
};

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
 * A button with a selected (pressed) state: one segment of a view switch or
 * range picker (Grid | List, 1D | 1W | 1M), a filter that stays on, or the
 * trigger of an `<al-popover>` it contains. It renders `role="button"` with
 * `aria-pressed`, takes focus, and responds to click, Enter and Space.
 *
 * Selection model:
 *
 * - Activating it SELECTS it; activating a selected button keeps it selected.
 *   With `hasToggle` it toggles instead (activating a selected button
 *   deselects it). `hasToggle` is switched on automatically when the first
 *   child is an `<al-popover>` or `<al-menu>`.
 * - A button that controls a popup (it contains an `<al-popover>` or
 *   `<al-menu>`, or it is the `trigger` of an `<al-popover>`) also deselects
 *   on a click outside it and on Escape, as its popup closes.
 * - Any other button keeps its selection until it is activated again (with
 *   `hasToggle`) or you set `isSelected = false`. Siblings do not coordinate:
 *   whatever owns the selection deselects the others.
 *
 * Segmented control or filter row (single select): put the buttons in an
 * `<al-toggle-button-group>`, which owns the selection, the labelled
 * `role="group"` and a single tab stop with arrow-key focus. Give each button a
 * `value`.
 *
 * ```html
 * <al-toggle-button-group label="Chart range" value="1D">
 *   <al-layout direction="row" gap="none">
 *     <al-toggle-button variant="background" value="1D">1D</al-toggle-button>
 *     <al-toggle-button variant="background" value="1W">1W</al-toggle-button>
 *     <al-toggle-button variant="background" value="1M">1M</al-toggle-button>
 *   </al-layout>
 * </al-toggle-button-group>
 * ```
 *
 * Do not use it for a one-off command (use `<al-button>`), for an on/off
 * setting that applies immediately (use `<al-toggle>`), or for choosing one
 * option inside a form (use `<al-radio-group>`). Do not slot another
 * interactive control into it, other than the `<al-popover>` / `<al-menu>`
 * it is built to host: the whole button is one `role="button"`.
 *
 * @summary Selectable button for segmented view switches, persistent filters and popover triggers.
 *
 * @slot - The button content: text, an icon (set `label` when it is icon-only), an `<al-avatar>`, or an `<al-popover>` / `<al-menu>` it opens.
 *
 * @fires {CustomEvent<{ item: ALToggleButton; selected: true }>} onToggleButtonSelect - Fired each time the button is activated into (or stays in) the selected state, and by `selectToggleButton()`. `item` is the button element.
 * @fires {CustomEvent<{ item: ALToggleButton; selected: false }>} onToggleButtonDeselect - Fired when the button is deselected by activation (`hasToggle`), Escape or an outside click (popup-controlling buttons only), its popover's close button, or `deselectToggleButton()`. Setting `isSelected` directly fires nothing.
 *
 * @cssproperty --al-toggle-button-height - Minimum height (and minimum width) of the button. Defaults to `--al-semantic-size-height-sm` (32px).
 * @cssproperty --al-toggle-button-content-width - Width of the content box, e.g. to make every segment of a group equal. Defaults to `auto`.
 * @cssproperty --al-toggle-button-justify-content - Alignment of the content inside the button. Defaults to `center`.
 */
export class ALToggleButton extends ALElement {
  static el = 'al-toggle-button';

  private elementMap = register({
    elements: [
      [ALPopover.el, ALPopover],
      [ALMenu.el, ALMenu]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * `background` gives the button a filled surface with a hairline border, the
   * usual look for segments in a row. Unset, the button is transparent until
   * hovered or selected.
   */
  @property()
  accessor variant: 'background';

  /**
   * Accessible name for an icon-only toggle button, e.g. "Grid view". When set
   * it replaces the visible text as the button's name; omit it when the slotted
   * text already says what the button does.
   */
  @property()
  accessor label: string;

  /**
   * Whether the button is selected (pressed), mirrored to `aria-pressed`. Set
   * it to choose the initial selection, or to deselect a sibling in a group;
   * setting it fires no event.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor isSelected: boolean = false;

  /**
   * Removes the content padding. Set automatically after the first layout when
   * the content is 48px wide or less (an icon-only button), and never unset
   * again by the component.
   */
  @property({ type: Boolean })
  accessor isSmall: boolean;

  /**
   * Makes activation toggle the selection (a selected button deselects when
   * activated again) instead of always selecting. Switched on automatically
   * when the first child is an `<al-popover>` or `<al-menu>`.
   */
  @property({ type: Boolean, converter: booleanAttribute })
  accessor hasToggle: boolean;

  /**
   * The value this button stands for. `<al-toggle-button-group>` reports it as
   * the group's `value` when this button is selected; without it the group
   * uses the button's text.
   */
  @property()
  accessor value: string;

  /**
   * The tab index of the button, set by an enclosing `<al-toggle-button-group>`
   * so the group is one tab stop. Unset, the button is its own tab stop.
   * @internal
   */
  @state()
  accessor _groupTabIndex: number | undefined;

  /** Move focus to the button. */
  focus(options?: FocusOptions) {
    this.toggleButton?.focus(options);
  }

  /**
   * Query the toggle button
   * @internal
   */
  @query('.al-c-toggle-button')
  accessor toggleButton: HTMLElement;

  /**
   * Query the toggle button content
   * @internal
   */
  @query('.al-c-toggle-button__content')
  accessor toggleButtonContent: HTMLElement;

  /**
   * Query the slotted elements
   * @internal
   */
  @queryAssignedElements()
  accessor slottedEls: Array<any>;

  /**
   * Check if toggle button has a popover and set property
   * @internal
   */
  get hasPopover(): boolean {
    if (this.slottedEls[0] && this.slottedEls[0].nodeName === this.elementMap.get(ALPopover.el).toUpperCase()) {
      return true;
    } else {
      return false;
    }
  }

  /**
   * True when this button drives a popup: it hosts an `<al-popover>` or an
   * `<al-menu>`, or it is the `trigger` of an `<al-popover>` (the header
   * pattern `<al-popover><al-toggle-button slot="trigger">`). Only such a
   * button clears its selection on an outside click or Escape, because the
   * popup it stands for closes then too.
   *
   * Every button used to deselect on ANY outside mousedown, so a row of toggle
   * buttons could not hold a selection: clicking anywhere else on the page
   * cleared a segmented range picker.
   * @internal
   */
  get controlsPopup(): boolean {
    const first = this.slottedEls?.[0];
    if (this.hasPopover || (first && first.nodeName === this.elementMap.get(ALMenu.el).toUpperCase())) return true;
    return isPopoverTrigger(this);
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
    this.deselectToggleButton = this.deselectToggleButton.bind(this);
  }

  /**
   * Connected callback lifecycle
   * 1. Add mousedown event listener
   * 2. Add popoverCloseButton event listener
   */
  connectedCallback() {
    super.connectedCallback();
    globalThis.addEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
    this.addEventListener('onPopoverCloseButton', this.deselectToggleButton, false); /* 2 */
  }

  /**
   * Disconnected callback lifecycle
   * 1. Remove mousedown event listener
   * 2. Remove popoverCloseButton event listener
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    globalThis.removeEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
    this.removeEventListener('onPopoverCloseButton', this.deselectToggleButton, false); /* 2 */
  }

  /**
   * First updated lifecycle method
   * 1. The timeout allows for the slotted elements to load in the DOM
   * 2. Determine if the toggle button is small
   * 3. If there is a ALPopover or ALMenu slotted, then dynamically set hasToggle to true
   */
  firstUpdated() {
    /* 1 */
    setTimeout(() => {
      this.setIsSmall(); /* 2 */
    }, 1);

    /* 3 */
    if (
      this.slottedEls[0] &&
      (this.slottedEls[0].nodeName === this.elementMap.get(ALPopover.el).toUpperCase() ||
        this.slottedEls[0].nodeName === this.elementMap.get(ALMenu.el).toUpperCase())
    ) {
      this.hasToggle = true;
    }
  }

  /**
   * Set is small
   * 1. If the toggle button content width is less than 48, then set isSmall to true to remove the padding.
   * @internal
   */
  setIsSmall() {
    if (this.toggleButtonContent.clientWidth <= 48) {
      this.isSmall = true;
    }
  }

  /**
   * Toggle toggle button selected state
   * 1. Toggle the selected state between true and false
   * 2. Select/deselect the toggle button based on isSelected
   * @internal
   */
  toggleSelected() {
    if (this.hasToggle) {
      this.isSelected = !this.isSelected; /* 1 */
    } else {
      this.isSelected = true;
    }

    /* 2 */
    if (this.isSelected) {
      this.selectToggleButton();
    } else {
      this.deselectToggleButton();
    }
  }

  /**
   * Select the button, open its slotted `<al-popover>` (if any) and fire
   * `onToggleButtonSelect`.
   */
  public selectToggleButton() {
    this.isSelected = true; /* 1 */
    /* 2 */
    if (this.hasPopover) {
      this.slottedEls[0].isActive = true;
    }
    /* 3 */
    this.dispatch({
      eventName: 'onToggleButtonSelect',
      detailObj: {
        item: this,
        selected: this.isSelected
      }
    });
  }

  /**
   * Deselect the button, move focus to it, close its slotted `<al-popover>`
   * (if any) and fire `onToggleButtonDeselect`. To clear the other buttons of
   * a group without moving focus, set their `isSelected = false` instead.
   */
  public deselectToggleButton() {
    this.isSelected = false; /* 1 */
    /* 2 */
    if (this.toggleButton) {
      this.toggleButton.focus();
    }
    /* 3 */
    if (this.hasPopover) {
      this.slottedEls[0].isActive = false;
    }
    /* 4 */
    this.dispatch({
      eventName: 'onToggleButtonDeselect',
      detailObj: {
        item: this,
        selected: this.isSelected
      }
    });
  }

  /**
   * Handle on click
   * 1. If the toggle button is clicked, toggle the selected state
   * @internal
   */
  handleOnClick(e: MouseEvent) {
    if ((this.hasPopover && e.target === this.toggleButtonContent) || !this.hasPopover) {
      this.toggleSelected();
    }
  }

  /**
   * Handle on keydown
   * Enter and Space use the same selection behavior as a click; Escape
   * deselects a button that controls a popup.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    // Do not consume keyboard input from an interactive slotted descendant.
    if (e.composedPath()[0] !== this.toggleButton) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.toggleSelected();
    }

    /* 2 */
    if (this.isSelected === true && e.code === 'Escape' && this.controlsPopup) {
      this.deselectToggleButton();
    }
  }

  /**
   * Handles the click event outside the component:
   * 1. Check if the toggle button is selected and controls a popup
   * 2. Determine if the click occurred inside the selected toggle button
   * 3. Check if the click occurred outside the selected toggle button
   * 4. Close the toggle button if the click occurred outside it
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    /* 1 */
    if (this.isSelected && this.controlsPopup) {
      const didClickInside = e.composedPath().includes(this.shadowRoot.host); /* 2 */
      /* 3 */
      if (!didClickInside) {
        /* 4 */
        this.deselectToggleButton();
      }
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-toggle-button', {
      'al-c-toggle-button--background': this.variant === 'background',
      'al-c-toggle-button--small': this.isSmall === true,
      'al-is-selected': this.isSelected === true,
      'al-has-popover': this.hasPopover === true
    });

    return html`
      <div class="${componentClassNames}" role="button" aria-label=${ifDefined(this.label)} aria-pressed=${this.isSelected ? 'true' : 'false'} @click=${this.handleOnClick} @keydown=${this.handleOnKeydown} tabindex=${this._groupTabIndex ?? 0}>
        <div class="al-c-toggle-button__content">
          <slot></slot>
        </div>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALToggleButton.el) === undefined) {
  customElements.define(ALToggleButton.el, ALToggleButton);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-toggle-button': ALToggleButton;
  }
}
