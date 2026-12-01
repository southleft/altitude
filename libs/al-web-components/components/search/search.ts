import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property, query, queryAssignedElements } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { TopLayerController } from '../../controllers/top-layer';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALDropdownPanel } from '../dropdown-panel/dropdown-panel';
import { ALFieldNote } from '../field-note/field-note';
import { ALIconClose } from '../icon/icons/close';
import { ALIconSearch } from '../icon/icons/search';
import { ALListItem } from '../list-item/list-item';
import { ALList } from '../list/list';
import { ALInput } from '../input/input';
import styles from './search.scss';

/** Is `node` an `<al-list-item>` (any registered version of it)? */
function isListItem(node: unknown): node is ALListItem {
  return node instanceof ALListItem || (node instanceof HTMLElement && /^al-list-item(-|$)/.test(node.localName));
}

/** The visible text of a result, whitespace-collapsed. */
function itemLabel(item: ALListItem): string {
  return (item.textContent || '').replace(/\s+/g, ' ').trim();
}

/** The value a result contributes: its `value`, else its text. */
function itemValue(item: ALListItem): string {
  const value = item.value;
  if (value !== undefined && value !== null && value !== '') {
    return typeof value === 'object' ? String((value as { value: unknown }).value ?? '') : String(value);
  }
  return itemLabel(item);
}

/**
 * A search field: a labelled text input with a search icon, a clear (×)
 * button while it has text, an optional Search button, and an optional
 * suggestions panel. Use it for free-text queries — searching a product
 * catalogue, filtering a table by name or SKU, finding a page.
 *
 * Query → results is YOUR job: the component does not filter. Listen to
 * `onSearchChange` (every keystroke, and `null` when cleared), then render the
 * matching results as `<al-list-item value="…">` elements inside one
 * `<al-list>` in the default slot (use `variant="static"` items). The panel is
 * shown while the field has text; with no results, set `isEmpty` and put a
 * message in the `emptyMessage` slot. ArrowDown / ArrowUp highlight results,
 * Enter or a click chooses one (the field takes its value, the panel closes
 * and `onSearchSelect` fires). Enter with nothing highlighted, or the Search
 * button (`buttonText`), fires `onSearchSubmit` with the query. Escape closes
 * the panel; Ctrl+Alt+Space opens it without typing.
 *
 * Do not use it for: choosing one value from a fixed list (use `<al-select>`,
 * which has a `hasSearch` filter box); free text that must match one of a set
 * of items (use `<al-combobox>`); an app-wide command or navigation search
 * (use `<al-command-palette>`); any other text entry (use `<al-input>`).
 *
 * Accessibility limitation: highlighted results are marked `aria-selected`,
 * but the field cannot point `aria-activedescendant` at them across the
 * shadow boundary, so screen readers do not announce the highlight while
 * arrowing; Enter still chooses it.
 *
 * The open results panel renders in the top layer (the Popover API, anchored
 * to the field), so a search is safe inside `<al-card>` (`overflow: hidden`) or
 * a scrolling region: no ancestor clips the panel. A closed panel takes no
 * space. In a browser without the Popover API it falls back to absolute
 * positioning, which such a container clips.
 *
 * @summary Free-text search field with optional suggestions and submit.
 *
 * @slot - The results: one `<al-list>` of `<al-list-item value="…" variant="static">` elements, filtered by you.
 * @slot emptyMessage - Content shown in the panel instead of the results while `isEmpty` is set, e.g. "No products match".
 * @slot field-note - Replaces the `fieldNote` text with custom content (an `<al-field-note>`).
 * @slot error - Replaces the `errorNote` text with custom content; shown only while `isError` is set.
 *
 * @fires {CustomEvent<{ value: string | null }>} onSearchChange - Fired as the user types: `value` is the current query. Fired with `value: null` when the clear (×) button empties the field. Not fired when `value` is set programmatically or a result is chosen.
 * @fires {CustomEvent<{ value: string }>} onSearchSubmit - Fired when the user submits the query: the Search button (`buttonText`) is clicked, or Enter is pressed while no result is highlighted. `value` is the query text.
 * @fires {CustomEvent<{ value: string; label: string }>} onSearchSelect - Fired when the user chooses a result (click, or Enter on the highlighted one). `value` is the result's `value` (its text when it has none) and `label` its text; the field's `value` is set to it.
 */
export class ALSearch extends ALElement {
  static el = 'al-search';

  private elementMap = register({
    elements: [
      [ALInput.el, ALInput],
      [ALFieldNote.el, ALFieldNote],
      [ALButton.el, ALButton],
      [ALDropdownPanel.el, ALDropdownPanel],
      [ALIconClose.el, ALIconClose],
      [ALIconSearch.el, ALIconSearch],
      [ALList.el, ALList],
      [ALListItem.el, ALListItem]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  /**
   * Shows the open results panel in the top layer, anchored to the field.
   * @internal
   */
  protected readonly topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-search__container'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-search__dropdown-panel'),
    isOpen: () => this.isActiveDropdown === true,
    /* With `isDynamic` the search places itself; otherwise a panel that would open past the end
       of the page opens above the field instead. */
    flip: () => this.isDynamic !== true && this.position !== 'top',
    close: () => this.closePanel()
  });

  private inputEl = unsafeStatic(this.elementMap.get(ALInput.el));
  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private dropdownPanelEl = unsafeStatic(this.elementMap.get(ALDropdownPanel.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private iconSearchEl = unsafeStatic(this.elementMap.get(ALIconSearch.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Id given to the slotted results list (when it has none) and named by the
   * field's `aria-controls`. Generated when unset.
   * @internal
   */
  @property()
  accessor ariaControlsId: string;

  /**
   * Id of the inner text field. Generated when unset; set it only when
   * something outside must reference the field by id.
   */
  @property()
  accessor fieldId: string;

  /**
   * The field's visible label, which is also its accessible name (default
   * `'Search'`). Say what is searched, e.g. `label="Search inventory"`; add
   * `hideLabel` to hide it visually while keeping it for screen readers.
   */
  @property()
  accessor label: string = 'Search';

  /**
   * Helper text shown under the field.
   */
  @property()
  accessor fieldNote: string;

  /**
   * Error message shown under the field while `isError` is set.
   */
  @property()
  accessor errorNote: string;

  /**
   * Hides the label visually while keeping it as the field's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * Shows a primary Search button after the field, with this text (e.g.
   * `buttonText="Search"`). Clicking it fires `onSearchSubmit`. Unset (the
   * default) renders no button; Enter still submits.
   */
  @property()
  accessor buttonText: string;

  /**
   * Accessible name of the clear (×) button shown while the field has text
   * (default `'Clear text'`).
   */
  @property()
  accessor clearButtonText = 'Clear text';

  /**
   * Disables the field (and the Search button): it cannot be focused or typed into.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Has no visible effect.
   * @deprecated Nothing reads it. Use `isActiveDropdown` for the open state of
   * the results panel and `value` for the query.
   */
  @property({ type: Boolean })
  accessor isActive = false;

  /**
   * Whether the results panel is open. The search opens it while the field has
   * text and closes it on Escape, an outside click, Tab, a chosen result or a
   * submit; set it to open or close the panel from code.
   */
  @property({ type: Boolean })
  accessor isActiveDropdown = false;

  /**
   * Shows the error styling, and `errorNote` (or the `error` slot) under the field.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Hint shown in the empty field, e.g. `placeholder="Search products, SKUs, suppliers"`.
   * No default.
   */
  @property()
  accessor placeholder: string;

  /**
   * The query text the field shows. Updated as the user types and when a
   * result is chosen (to that result's value); clearing empties it. Setting it
   * fills the field without firing any event.
   */
  @property()
  accessor value: string;

  /**
   * Id given to the rendered field note.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Chooses `position` automatically each time the results panel opens: `top`
   * when the panel would not fit between the field and the bottom of the page,
   * otherwise `bottom`. (It used to decide once, on first render, before any
   * results existed, so it nearly always chose `bottom`.)
   */
  @property({ type: Boolean })
  accessor isDynamic: boolean;

  /**
   * Query the dynamic dropdown panel element
   * @internal
   */
  @query('.al-c-search--dynamic .al-c-search__dropdown-panel')
  accessor _enDropdownPanel: HTMLElement;

  /**
   * Which side of the field the results panel opens on (default `bottom`).
   * With `isDynamic` the component sets it itself each time the panel opens.
   * - **bottom** the panel opens below the field
   * - **top** the panel opens above the field
   */
  @property()
  accessor position: 'bottom' | 'top' = 'bottom';

  /**
   * Maximum number of characters the field accepts.
   */
  @property({ type: Number })
  accessor maxlength: number;

  /**
   * True while a result is highlighted with the arrow keys.
   * @internal
   */
  @property({ type: Boolean })
  accessor isFocusedIn: boolean;

  /**
   * Set while your results are empty: the open panel shows the `emptyMessage`
   * slot instead of the results (or nothing when that slot is empty).
   */
  @property({ type: Boolean })
  accessor isEmpty: boolean;

  /**
   * The highlighted result.
   * @internal
   */
  @property({ attribute: false })
  accessor currentSelectedItem: ALListItem;

  /**
   * Id of the highlighted result, rendered as the field's `aria-activedescendant`.
   * @internal
   */
  @property()
  accessor ariaActiveDescendantId: string;

  /**
   * Used for multiple keys pressed at the same time
   */
  private keysPressed = <any>{};

  /** Re-applies the listbox semantics when your results change. */
  private resultsObserver: MutationObserver | undefined;

  /**
   * The top-level slotted elements (usually the one `<al-list>`).
   * @internal
   */
  @queryAssignedElements()
  accessor listItems: Array<ALListItem>;

  /** Every `<al-list-item>` result in the default slot, in order. */
  private results(): ALListItem[] {
    return ([...this.querySelectorAll('*')].filter(isListItem) as ALListItem[]).filter((item) => !item.hasAttribute('slot'));
  }

  /** Results that can be highlighted. */
  private enabledResults(): ALListItem[] {
    return this.results().filter((item) => !item.isDisabled);
  }

  /**
   * First updated lifecycle when component is first updated on page
   */
  firstUpdated() {
    if (this.isDynamic) {
      setTimeout(() => {
        this.dynamicPosition();
      }, 1);
    }
    this.setLists();
  }

  /**
   * With `isDynamic`, place the panel again each time it opens: only an open panel has a height
   * to measure (a closed one renders no box). Deferred by a microtask so the `position` change
   * renders as its own update, still before the panel is painted.
   */
  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('isActiveDropdown') && this.isActiveDropdown && this.isDynamic) {
      queueMicrotask(() => this.dynamicPosition());
    }
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
    this.clearSearch = this.clearSearch.bind(this);
    this.onChanged = this.onChanged.bind(this);
  }

  /**
   * Connected callback lifecycle
   */
  connectedCallback() {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid();
    this.ariaControlsId = this.ariaControlsId || nanoid();
    document.addEventListener('mousedown', this.handleOnClickOutside, false);
    if (typeof MutationObserver !== 'undefined') {
      this.resultsObserver = new MutationObserver(() => this.setLists());
      this.resultsObserver.observe(this, { childList: true, subtree: true });
    }
  }

  /**
   * Disconnected callback lifecycle
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('mousedown', this.handleOnClickOutside, false);
    this.resultsObserver?.disconnect();
    this.resultsObserver = undefined;
  }

  /**
   * Change output binding
   * 1. If has input value then show the dropdown panel and clear icon
   * 2. Emit target value to outside of component to be used at application level
   */
  private onChanged(e: any) {
    this.value = e.target.value;
    this.clearHighlight();
    if (this.value.length > 0) {
      this.isActiveDropdown = true;
    } else {
      this.isActiveDropdown = false;
      this.updateScroll(null);
    }
    this.emitOnChangeEvent(this.value);
  }

  /**
   * Close the results panel.
   */
  closePanel() {
    this.isActiveDropdown = false;
  }

  /**
   * Give the slotted results their listbox semantics: `role="listbox"`, an id
   * and (unless you named it) the field's `label` as its name on the
   * `<al-list>`, `role="option"` and an id on each result. Runs on first render
   * and whenever the slotted results change. (An open listbox with no name
   * failed axe's aria-input-field-name.)
   * @internal
   */
  setLists() {
    setTimeout(() => {
      const list = this.querySelector(this.elementMap.get(ALList.el)) || this.querySelector('al-list');
      if (list) {
        list.setAttribute('role', 'listbox');
        if (!list.id) list.id = this.ariaControlsId;
        if (!list.hasAttribute('aria-label') && !list.hasAttribute('aria-labelledby')) list.setAttribute('aria-label', this.label);
      }
      this.results().forEach((item: ALListItem) => {
        item.setAttribute('role', 'option');
        if (!item.id) item.id = nanoid();
      });
    }, 1);
  }

  /**
   * Empty the field, close the panel, return focus to the field and fire
   * `onSearchChange` with `value: null`. Used by the clear (×) button.
   */
  clearSearch() {
    this.isActiveDropdown = false;
    this.value = '';
    const field = this.shadowRoot.querySelector<HTMLInputElement>('.al-c-search__input');
    if (field) field.value = '';
    this.isError = false;
    this.focusField();
    this.emitOnChangeEvent(null);
    this.clearHighlight();
    this.updateScroll(null);
  }

  /**
   * Emit onChange event
   */
  private emitOnChangeEvent(value: string | null): void {
    this.dispatch({ eventName: 'onSearchChange', detailObj: { value } });
  }

  /** Focus the inner `<input>` (the al-input host does not delegate focus). */
  private focusField() {
    const field = this.shadowRoot?.querySelector<HTMLElement>('.al-c-search__input');
    (field?.shadowRoot?.querySelector<HTMLElement>('input') ?? field)?.focus();
  }

  /**
   * Fire `onSearchSubmit` with the current query and close the panel.
   * @internal
   */
  submitSearch() {
    if (this.isDisabled) return;
    this.closePanel();
    this.clearHighlight();
    this.dispatch({ eventName: 'onSearchSubmit', detailObj: { value: this.value ?? '' } });
  }

  /**
   * Handle click outside the component
   * 1. Close the show hide panel on click outside
   * 2) If the nav is already closed then we don't care about outside clicks and we
   * can bail early
   * 3. By the time a user clicks on the page the shadowRoot will almost certainly be
   * defined, but TypeScript isn't that trusting and sees this.shadowRoot as possibly
   * undefined. To work around that we'll check that we have a shadowRoot (and a
   * rendered .host) element here to appease the TypeScript compiler. This should never
   * actually be shown or run for a human end user.
   * 4. Check to see if we clicked inside the active panel
   * 5. If the panel is active and we've clicked outside of the panel then it should
   * be closed.
   * @internal
   */
  handleOnClickOutside(e: MouseEvent) {
    /* 2 */
    if (!this.isActiveDropdown) {
      return;
    }

    /* 3 */
    if (!this.shadowRoot?.host) {
      throw Error('Could not determine panel context during click handler');
    }

    /* 4 */
    const didClickInside = e.composedPath().includes(this.shadowRoot.host);

    /* 5 */
    if (this.isActiveDropdown && !didClickInside) {
      setTimeout(() => {
        this.closePanel();
      }, 1);
    }
  }

  /**
   * A result was chosen (an `<al-list-item>` fires a bubbling `select` event
   * on click / Enter / Space): the field takes its value, the panel closes,
   * focus returns to the field and `onSearchSelect` fires.
   * @internal
   */
  handleOnSelect(e: Event) {
    const item = e.composedPath().find(isListItem) as ALListItem | undefined;
    if (!item || !this.contains(item) || item.isDisabled) return;
    this.chooseResult(item);
  }

  /** Adopt a result as the query and report it. */
  private chooseResult(item: ALListItem) {
    const value = itemValue(item);
    this.value = value;
    const field = this.shadowRoot?.querySelector<HTMLInputElement>('.al-c-search__input');
    if (field) field.value = value;
    this.clearHighlight();
    this.closePanel();
    this.focusField();
    this.dispatch({ eventName: 'onSearchSelect', detailObj: { value, label: itemLabel(item) } });
  }

  /**
   * Toggle the results panel. When called from a result's `select` event,
   * chooses that result instead.
   * @internal
   */
  toggleActive(e?: Event) {
    const item = e?.composedPath?.().find(isListItem) as ALListItem | undefined;
    if (item && this.contains(item)) {
      this.handleOnSelect(e);
      return;
    }
    this.isActiveDropdown = !this.isActiveDropdown;
    if (!this.isActiveDropdown) this.clearHighlight();
  }

  /**
   * Move the highlight to `item` (or clear it). The highlighted result gets
   * `aria-selected="true"` and `isActive`, whose styling makes the highlight
   * visible (`aria-selected` alone paints nothing on a `display: contents` item).
   */
  private highlight(item: ALListItem | undefined) {
    const previous = this.currentSelectedItem;
    if (previous && previous !== item) previous.isActive = false;
    this.results().forEach((result) => {
      if (result !== item) result.removeAttribute('aria-selected');
    });
    this.currentSelectedItem = item;
    if (item) {
      if (!item.id) item.id = nanoid();
      item.isActive = true;
      item.setAttribute('aria-selected', 'true');
      this.ariaActiveDescendantId = item.id;
      this.isFocusedIn = true;
      this.updateScroll(item);
    } else {
      this.ariaActiveDescendantId = undefined;
      this.isFocusedIn = false;
    }
  }

  /** Clear any highlighted result. */
  private clearHighlight() {
    if (this.currentSelectedItem || this.isFocusedIn) this.highlight(undefined);
  }

  /**
   * Highlight the first enabled result.
   * @internal
   */
  focusOnFirstItem() {
    this.highlight(this.enabledResults()[0]);
  }

  /**
   * Highlight the last enabled result.
   * @internal
   */
  focusOnLastItem() {
    const results = this.enabledResults();
    this.highlight(results[results.length - 1]);
  }

  /**
   * Remove the highlight from every result.
   * @internal
   */
  removeAriaSelected() {
    this.clearHighlight();
  }

  /**
   * Update the scroll of the dropdown panel body
   * 1)If selected item is not defined, the dropdown panel scroll is set to top
   * 2. If the current selected item is defined and dropdown panel scrollHeight is greater than the clientHeight,
   * then calculate the scroll distance from the bottom of the panel. Also calculate the bottom of the element.
   * 3. If the bottom of the list is greater than the scroll bottom, scroll the panel the difference
   * between the bottom of the element and dropdown panel body client height.
   * 4. If the current selected item offset top is less than the dropdown panel body scroll top,
   * then scroll the list to the top.
   * @internal
   */
  updateScroll(selectedItem: ALListItem) {
    const dropdownPanelBody = this?.shadowRoot
      ?.querySelector(this.elementMap.get(ALDropdownPanel.el))
      ?.shadowRoot?.querySelector('.al-c-dropdown-panel__body');
    if (!dropdownPanelBody) return;
    if (selectedItem === null) {
      dropdownPanelBody.scrollTop = 0; /* 1 */
    }
    if (selectedItem && dropdownPanelBody.scrollHeight > dropdownPanelBody.clientHeight) {
      const scrollBottom = dropdownPanelBody.clientHeight + dropdownPanelBody.scrollTop; /* 2 */
      const elementBottom = selectedItem.offsetTop + selectedItem.offsetHeight; /* 2 */
      if (elementBottom > scrollBottom) {
        dropdownPanelBody.scrollTop = elementBottom - dropdownPanelBody.clientHeight; /* 3 */
      } else if (selectedItem.offsetTop < dropdownPanelBody.scrollTop) {
        dropdownPanelBody.scrollTop = selectedItem.offsetTop; /* 4 */
      }
    }
  }

  /**
   * Keyboard on the field
   * 1. Escape closes the panel
   * 2. Ctrl+Alt+Space opens the panel without typing
   * 3. ArrowDown / ArrowUp move the highlight through the enabled results, wrapping
   *    (the first press enters the list: ArrowDown, or ArrowUp when the panel opens above)
   * 4. Enter chooses the highlighted result, or submits the query when none is highlighted
   * 5. Tab closes the panel
   * @internal
   */
  handleKeyDown(e: KeyboardEvent) {
    /* 1 */
    if (this.isActiveDropdown === true && e.code === 'Escape') {
      e.preventDefault();
      this.closePanel();
      this.clearHighlight();
      return;
    }

    /* 2 */
    if (this.isActiveDropdown === false) {
      this.keysPressed[e.key] = true;
      if (this.keysPressed['Control'] && this.keysPressed['Alt'] && e.code === 'Space') {
        this.isActiveDropdown = true;
        return;
      }
    }

    /* 4 */
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.isComposing) {
      e.preventDefault();
      if (this.isActiveDropdown && this.isFocusedIn && this.currentSelectedItem) {
        this.chooseResult(this.currentSelectedItem);
      } else {
        this.submitSearch();
      }
      return;
    }

    /* 5 */
    if (e.code === 'Tab') {
      if (this.isActiveDropdown) {
        setTimeout(() => {
          this.closePanel();
          this.clearHighlight();
        }, 1);
      }
      return;
    }

    /* 3 */
    if (this.isActiveDropdown === true && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
      const results = this.enabledResults();
      if (!results.length) return;
      e.preventDefault();
      const current = results.indexOf(this.currentSelectedItem);
      let next: number;
      if (current === -1) {
        const entersFromTop = this.position === 'top' ? e.code === 'ArrowUp' : e.code === 'ArrowDown';
        next = entersFromTop ? 0 : results.length - 1;
      } else {
        next = e.code === 'ArrowDown' ? (current + 1) % results.length : (current - 1 + results.length) % results.length;
      }
      this.highlight(results[next]);
    }
  }

  /**
   * Handle key up
   * 1. Remove the multi-key-selection on key up after keydown combo is selected
   * @internal
   */
  handleKeyUp(e: KeyboardEvent) {
    delete this.keysPressed[e.key]; /* 1 */
  }

  /**
   * Handle all dynamic placement
   * 1. Get the botom position of the body
   * 2. Get the bottom of the field and the height of the open panel (else of the results list) to add together.
   *    The field is measured on its container: the al-input host is `display: contents`, so its own
   *    box was always 0 x 0 and the flip only ever happened for a list taller than the page.
   * 3. If the bottom of the input position plus the list height > bottom position of the body,
   * render the dropdown on top of the input
   * 4. Otherwise, render the dropdown below
   * @internal
   */
  dynamicPosition() {
    if (this._enDropdownPanel) {
      const body = document.querySelector('body');
      const bodyPosition = body.getBoundingClientRect(); /* 1 */
      const listHeight =
        this._enDropdownPanel.getBoundingClientRect().height ||
        this.querySelector(this.elementMap.get(ALList.el))?.shadowRoot?.querySelector('.al-c-list')?.clientHeight ||
        0; /* 2 */
      const inputBottom = this.shadowRoot.querySelector('.al-c-search__container').getBoundingClientRect().bottom; /* 2 */
      const inputAndListHeight = inputBottom + listHeight; /* 2 */
      if (inputAndListHeight > bodyPosition.bottom) {
        /* 3 */
        this.position = 'top';
      } else {
        this.position = 'bottom'; /* 4 */
      }
    }
  }

  render() {
    const componentClassName = this.componentClassNames('al-c-search', {
      'al-c-search--with-button': this.buttonText,
      'al-c-search--top': this.position === 'top',
      'al-c-search--dynamic': this.isDynamic === true,
      'al-is-disabled': this.isDisabled,
      'al-is-error': this.isError,
      'al-is-active': this.isActive === true,
      'al-is-active-dropdown': this.isActiveDropdown === true,
      'al-is-focused-in': this.isFocusedIn === true,
      'al-has-hidden-label': this.hideLabel
    });

    return html`
      <div class="${componentClassName}">
        <div class="al-c-search__container">
          <${this.inputEl}
            class="al-c-search__input"
            type="text"
            id="${this.fieldId}"
            label="${this.label}"
            value="${ifDefined(this.value)}"
            ?hideLabel="${this.hideLabel}"
            ?isDisabled="${this.isDisabled}"
            ?isError="${this.isError}"
            placeholder="${ifDefined(this.placeholder)}"
            aria-expanded=${this.isActiveDropdown === true ? true : false}
            aria-autocomplete="list"
            aria-activedescendant=${ifDefined(this.ariaActiveDescendantId || undefined)}
            aria-controls=${this.ariaControlsId}
            aria-haspopup="listbox"
            role="combobox"
            @keydown=${this.handleKeyDown}
            @keyup=${this.handleKeyUp}
            @input=${(e: Event) => this.onChanged(e)}
            maxLength=${ifDefined(this.maxlength)}
          >
            <${this.iconSearchEl} slot="before" class="al-c-search__icon-search"></${this.iconSearchEl}>
            ${
              this.value?.length
                ? html`
                  <${this.buttonEl} slot="after" @click=${this.clearSearch} class="al-c-search__clear-button" ?hideText=${true} label=${this.clearButtonText} variant="bare">
                    ${this.clearButtonText}
                    <${this.iconCloseEl} slot="after"></${this.iconCloseEl}>
                  </${this.buttonEl}>
                `
                : html``
            }
          </${this.inputEl}>
          ${
            this.isEmpty && this.slotNotEmpty('emptyMessage')
              ? html`
                <${this.dropdownPanelEl} class="al-c-search__dropdown-panel" ?hasScroll=${true}>
                  ${
                    this.slotNotEmpty('emptyMessage') &&
                    html`
                      <div class="al-c-search__empty-message">
                        <slot name="emptyMessage"></slot>
                      </div>
                    `
                  }
                </${this.dropdownPanelEl}>
              `
              : this.isEmpty
                ? ''
                : html`
                <${this.dropdownPanelEl} class="al-c-search__dropdown-panel" ?hasScroll=${true}>
                  <slot @select=${this.handleOnSelect} @slotchange=${this.setLists}></slot>
                </${this.dropdownPanelEl}>
              `
          }
        </div>
        ${
          this.buttonText
            ? html`
              <${this.buttonEl} class="al-c-search__submit-button" variant="primary" ?isDisabled=${this.isDisabled} @click=${this.submitSearch}>
                ${this.buttonText}
              </${this.buttonEl}>
            `
            : ''
        }
        ${
          this.fieldNote || this.slotNotEmpty('field-note')
            ? html`
              <slot name="field-note">
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
              </slot>
            `
            : html``
        }
        ${
          (this.errorNote || this.slotNotEmpty('error')) && this.isError
            ? html`
              <slot name="error">
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true}> ${this.errorNote} </${this.fieldNoteEl}>
              </slot>
            `
            : html``
        }
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSearch.el) === undefined) {
  customElements.define(ALSearch.el, ALSearch);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-search': ALSearch;
  }
}
