import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import { caretDown, x } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { TopLayerController } from '../../controllers/top-layer';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALDropdownPanel } from '../dropdown-panel/dropdown-panel';
import { ALFieldNote } from '../field-note/field-note';
import { ALIcon } from '../icon/icon';
import { ALInput } from '../input/input';
import { ALList } from '../list/list';
import { ALListItem } from '../list-item/list-item';
import { ALComboboxItem } from './combobox.model';
import styles from './combobox.scss';

registerIcons({ 'caret-down': caretDown, x });

/**
 * A text field with a filtered list of options: the user types to narrow the list and picks one
 * option with the pointer or the keyboard (WAI-ARIA combobox with a listbox popup). Use it when
 * the options are many (roughly 15 or more) or are fetched as the user types: a product, a
 * customer, a SKU, a city.
 *
 * Options come from `items`, an array of `{ label, value?, disabled? }`, set as a JSON attribute
 * or as a property. With `filterMode="auto"` (the default) the combobox filters `items` itself by
 * a case-insensitive substring match on `label`; with `filterMode="manual"` it shows `items` as
 * given and fires `onComboboxFilter` on every keystroke so you can fetch and reassign them.
 *
 * Do not use it for a short fixed list where typing adds nothing (5 to 15 options): use
 * `al-select`. Use `al-search` for a free-text query that is submitted rather than picked from a
 * list, and `al-radio-group` when every option should stay visible. The value is a single
 * option; there is no multi-select mode.
 *
 * The open listbox renders in the top layer (the Popover API, anchored to the field), so a
 * combobox is safe inside `al-card` (`overflow: hidden`), an `al-table` cell or a scrolling region:
 * no ancestor clips the popup. In a browser without the Popover API it falls back to absolute
 * positioning, which such a container clips.
 *
 * @summary Filterable single-select text field with a listbox popup (auto or consumer-driven filtering).
 *
 * @slot field-note - Rich content to show instead of the `fieldNote` text.
 * @slot error - Rich content to show instead of the `errorNote` text. Rendered only while `isError` is set.
 *
 * @fires {CustomEvent<{ query: string }>} onComboboxFilter - Fired on every edit of the text (and with an empty query when the field is cleared), before any filtering. In `filterMode="manual"` this is where you fetch and reassign `items`.
 * @fires {CustomEvent<{ value: string; label: string; item: { label: string; value?: string; disabled?: boolean } }>} onComboboxChange - Fired when the user picks an option. `value` is the option's `value`, or its `label` when it has none; `item` is the option object from `items`.
 * @fires {CustomEvent<{ active: boolean }>} onComboboxOpen - Fired when the listbox opens, by typing, ArrowDown/ArrowUp, a click on the field or setting `isActiveDropdown`. `active` is always `true`.
 * @fires {CustomEvent<{ active: boolean }>} onComboboxClose - Fired when the listbox closes, by a selection, Escape, Tab, an outside click or clearing `isActiveDropdown`. `active` is always `false`.
 */
export class ALCombobox extends ALElement {
  static el = 'al-combobox';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALDropdownPanel.el, ALDropdownPanel],
      [ALFieldNote.el, ALFieldNote],
      [ALIcon.el, ALIcon],
      [ALInput.el, ALInput],
      [ALList.el, ALList],
      [ALListItem.el, ALListItem]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  /**
   * Shows the open listbox popup in the top layer, anchored to the field.
   * @internal
   */
  protected readonly topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-combobox__container'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-combobox__panel'),
    isOpen: () => this.isActiveDropdown === true,
    close: () => this.closeDropdown()
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private dropdownPanelEl = unsafeStatic(this.elementMap.get(ALDropdownPanel.el));
  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));
  private inputEl = unsafeStatic(this.elementMap.get(ALInput.el));
  private listEl = unsafeStatic(this.elementMap.get(ALList.el));
  private listItemEl = unsafeStatic(this.elementMap.get(ALListItem.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The options: an array of `{ label: string; value?: string; disabled?: boolean }`. `label` is
   * the visible text (and what `filterMode="auto"` matches); `value` is what selection reports,
   * falling back to `label`; `disabled` shows the option but makes it unselectable. Settable as a
   * JSON attribute (`items='[{"label":"Apple","value":"apple"}]'`) or as a property.
   */
  @property({ type: Array })
  accessor items: Array<ALComboboxItem> = [];

  /**
   * How `items` is filtered as the user types.
   * - **auto** filters `items` in the browser by a case-insensitive substring match on `label`
   * - **manual** does no filtering: listen for `onComboboxFilter` and reassign `items` yourself,
   *   for example with the results of a server search
   */
  @property()
  accessor filterMode: 'auto' | 'manual' = 'auto';

  /** The id given to the text field. Generated when omitted. */
  @property()
  accessor fieldId: string;

  /**
   * The visible label of the field, also used as the listbox's accessible name. Always set it:
   * the default, `'Label'`, is a placeholder.
   */
  @property()
  accessor label: string = 'Label';

  /**
   * Hides the label visually while keeping it as the field's accessible name. Use it only where a
   * visible heading already says what the field is for.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * The text in the field. While the user types it is their query; once they pick an option it is
   * that option's `label`. Set it (with `selectedValue`) to show an initial selection.
   */
  @property()
  accessor value: string = '';

  /**
   * The `value` of the picked option (its `label` when it has no `value`). Cleared to `undefined`
   * as soon as the user edits the text again, so it only holds a value that matches the field.
   */
  @property()
  accessor selectedValue: string;

  /** Hint text shown in the empty field. It is not a label: set `label` as well. */
  @property()
  accessor placeholder: string;

  /** Text shown in the popup when no option matches the query. */
  @property()
  accessor noResultsText: string = 'No results found';

  /**
   * Accessible name of the clear (×) button shown while the field has text. Translate it with
   * the rest of the page.
   */
  @property()
  accessor clearButtonText: string = 'Clear';

  /**
   * Whether the listbox popup is open. The combobox opens and closes it itself; setting it opens
   * or closes the popup and fires `onComboboxOpen` / `onComboboxClose` exactly as user
   * interaction does.
   */
  @property({ type: Boolean })
  accessor isActiveDropdown: boolean;

  /**
   * Where the popup opens relative to the field: `bottom` (below) or `top` (above). When there is
   * not enough room below, a `bottom` popup flips above for as long as it is open; the flip is not
   * written back to this property.
   * @default 'bottom'
   */
  @property()
  accessor position: 'bottom' | 'top';

  /**
   * Deprecated alias for `position`, kept so existing markup keeps working. `position` wins when
   * both are set.
   *
   * @deprecated Use `position`. `align` is the cross-axis alignment name everywhere else in the
   * library, and this component used to overwrite it with the flipped placement.
   */
  @property()
  accessor align: 'bottom' | 'top' = 'bottom';

  /** Helper text shown below the field. */
  @property()
  accessor fieldNote: string;

  /** Error message shown below the field while `isError` is set. */
  @property()
  accessor errorNote: string;

  /**
   * The id given to the rendered field note, referenced by the field's `aria-describedby`.
   * Generated when omitted. It is not a reference to an element of yours.
   */
  @property()
  accessor ariaDescribedBy: string;

  /** Marks the field required: an asterisk is added to the label and the input is `required`. */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /** Adds "(Optional)" after the label. */
  @property({ type: Boolean })
  accessor isOptional: boolean;

  /** Disables the field: it cannot be focused, typed in or opened, and renders dimmed. */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Shows the error treatment and, while set, renders `errorNote` (or the `error` slot) below the
   * field.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Index of the keyboard-highlighted option within `filteredItems`, or `-1` when none.
   */
  @state()
  private accessor activeIndex: number = -1;

  private listboxId: string;

  /**
   * True while a `bottom` popup has been flipped above the field for lack of room. Internal
   * state, reset on close: it used to be written into `align`, which then stayed `top` forever.
   */
  @state()
  private accessor flippedToTop: boolean = false;

  /** The open state last announced through onComboboxOpen / onComboboxClose. */
  private announcedOpen = false;

  /** The placement actually rendered: the requested `position` (or `align`), or the flip. */
  private get resolvedPosition(): 'bottom' | 'top' {
    if (this.flippedToTop) return 'top';
    return (this.position ?? this.align) === 'top' ? 'top' : 'bottom';
  }

  /**
   * The options currently shown: `items` filtered by the text in `filterMode="auto"`, or `items`
   * as given in `filterMode="manual"`.
   * @internal
   */
  get filteredItems(): Array<ALComboboxItem> {
    const items = this.items ?? [];
    if (this.filterMode === 'manual' || !this.value) {
      return items;
    }
    const query = this.value.toLowerCase();
    return items.filter((item) => item.label.toLowerCase().includes(query));
  }

  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid();
    this.listboxId = this.listboxId || nanoid();
    /* The field note needs an id for aria-describedby to point at, as in al-input and al-select. */
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
    document.addEventListener('mousedown', this.handleOnClickOutside, false);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('mousedown', this.handleOnClickOutside, false);
  }

  /**
   * Handle click outside the component
   * Mirrors al-select's click-outside handling.
   */
  private handleOnClickOutside(e: MouseEvent) {
    if (!this.isActiveDropdown) {
      return;
    }
    if (!this.shadowRoot?.host) {
      throw Error('Could not determine combobox context during click handler');
    }
    const didClickInside = e.composedPath().includes(this.shadowRoot.host);
    if (this.isActiveDropdown && !didClickInside) {
      this.closeDropdown();
    }
  }

  private openDropdown() {
    if (this.isDisabled || this.isActiveDropdown) {
      return;
    }
    this.isActiveDropdown = true;
    this.announceOpenState();
  }

  private closeDropdown() {
    if (!this.isActiveDropdown) {
      return;
    }
    this.isActiveDropdown = false;
    this.activeIndex = -1;
    this.announceOpenState();
  }

  /**
   * Fire onComboboxOpen / onComboboxClose once per real change of `isActiveDropdown`, whichever
   * path changed it. Setting the property directly used to open the popup with no event at all.
   */
  private announceOpenState() {
    const open = this.isActiveDropdown === true;
    if (open === this.announcedOpen) {
      return;
    }
    this.announcedOpen = open;
    /* Literal event names on purpose: the CEM's dispatch-site inference and
       scripts/check-react-wrapper-contract.js both read `eventName: '<literal>'`. */
    if (open) {
      this.dispatch({ eventName: 'onComboboxOpen', detailObj: { active: true } });
    } else {
      this.dispatch({ eventName: 'onComboboxClose', detailObj: { active: false } });
    }
  }

  willUpdate(changedProperties: PropertyValues<this>) {
    super.willUpdate?.(changedProperties);
    // A closed popup forgets its highlight and its flip, however it was closed.
    if (changedProperties.has('isActiveDropdown') && !this.isActiveDropdown) {
      this.activeIndex = -1;
      this.flippedToTop = false;
    }
  }

  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('isActiveDropdown')) {
      this.announceOpenState();
      if (this.isActiveDropdown) {
        this.positionPanel();
      }
    }
  }

  /**
   * Flip a `bottom` popup above the field when it would overflow the page, mirroring al-select.
   */
  private positionPanel() {
    setTimeout(() => {
      if (!this.isActiveDropdown || this.resolvedPosition === 'top') {
        return;
      }
      const panel = this.shadowRoot?.querySelector<HTMLElement>('.al-c-combobox__panel')?.getBoundingClientRect();
      const body = this.closest('#root-inner') || document.querySelector('body');
      const bodyPosition = body?.getBoundingClientRect();
      if (panel && bodyPosition && bodyPosition.height > panel.height && panel.bottom > bodyPosition.bottom) {
        this.flippedToTop = true;
      }
    }, 0);
  }

  /**
   * Focus the real text input. `<al-input>` is a custom element with no `delegatesFocus`, so
   * calling `.focus()` on it (as this used to) did nothing and focus stayed wherever the click
   * left it.
   */
  private focusField() {
    const field = this.shadowRoot?.querySelector<HTMLElement>('.al-c-combobox__input');
    (field?.shadowRoot?.querySelector<HTMLInputElement>('input') ?? field)?.focus();
  }

  private handleInput(e: Event) {
    this.value = (e.target as HTMLInputElement).value;
    this.selectedValue = undefined;
    this.activeIndex = -1;
    if (!this.isActiveDropdown) {
      this.openDropdown();
    }
    this.dispatch({ eventName: 'onComboboxFilter', detailObj: { query: this.value } });
  }

  private handleClear() {
    this.value = '';
    this.selectedValue = undefined;
    this.activeIndex = -1;
    this.dispatch({ eventName: 'onComboboxFilter', detailObj: { query: '' } });
    this.focusField();
  }

  private selectItem(item: ALComboboxItem | undefined) {
    if (!item || item.disabled) {
      return;
    }
    this.value = item.label;
    this.selectedValue = item.value ?? item.label;
    this.closeDropdown();
    this.dispatch({
      eventName: 'onComboboxChange',
      detailObj: { value: this.selectedValue, label: item.label, item }
    });
    this.focusField();
  }

  private firstEnabledIndex(items: Array<ALComboboxItem>): number {
    return items.findIndex((item) => !item.disabled);
  }

  private lastEnabledIndex(items: Array<ALComboboxItem>): number {
    for (let i = items.length - 1; i >= 0; i--) {
      if (!items[i].disabled) {
        return i;
      }
    }
    return -1;
  }

  private moveActive(delta: 1 | -1) {
    const items = this.filteredItems;
    if (!items.length) {
      return;
    }
    let index = this.activeIndex;
    for (let step = 0; step < items.length; step++) {
      index = (index + delta + items.length) % items.length;
      if (!items[index].disabled) {
        this.activeIndex = index;
        return;
      }
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    const items = this.filteredItems;

    switch (e.code) {
      case 'ArrowDown':
        e.preventDefault();
        if (!this.isActiveDropdown) {
          this.openDropdown();
          this.activeIndex = this.firstEnabledIndex(items);
        } else {
          this.moveActive(1);
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!this.isActiveDropdown) {
          this.openDropdown();
          this.activeIndex = this.lastEnabledIndex(items);
        } else {
          this.moveActive(-1);
        }
        break;
      case 'Home':
        if (this.isActiveDropdown) {
          e.preventDefault();
          this.activeIndex = this.firstEnabledIndex(items);
        }
        break;
      case 'End':
        if (this.isActiveDropdown) {
          e.preventDefault();
          this.activeIndex = this.lastEnabledIndex(items);
        }
        break;
      case 'Enter':
        if (this.isActiveDropdown && this.activeIndex > -1) {
          e.preventDefault();
          this.selectItem(items[this.activeIndex]);
        }
        break;
      case 'Escape':
        if (this.isActiveDropdown) {
          e.preventDefault();
          this.closeDropdown();
        }
        break;
      case 'Tab':
        this.closeDropdown();
        break;
      default:
        break;
    }
  }

  private optionId(index: number): string {
    return `${this.listboxId}-option-${index}`;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-combobox', {
      'al-is-disabled': this.isDisabled,
      'al-is-required': this.isRequired,
      'al-is-error': this.isError,
      'al-has-hidden-label': this.hideLabel === true,
      'al-is-active-dropdown': this.isActiveDropdown === true,
      'al-c-combobox--align-bottom': this.resolvedPosition === 'bottom',
      'al-c-combobox--align-top': this.resolvedPosition === 'top'
    });

    const items = this.filteredItems;
    const activeId = this.activeIndex > -1 ? this.optionId(this.activeIndex) : undefined;

    return html`
      <div class="${componentClassNames}">
        <div class="al-c-combobox__container">
          <${this.inputEl}
            class="al-c-combobox__input"
            type="text"
            role="combobox"
            label="${this.label}"
            id="${this.fieldId}"
            value="${ifDefined(this.value)}"
            ?hideLabel="${this.hideLabel}"
            ?isRequired="${this.isRequired}"
            ?isOptional="${this.isOptional}"
            ?isDisabled="${this.isDisabled}"
            ?isError="${this.isError}"
            aria-describedby="${ifDefined(this.ariaDescribedBy)}"
            aria-expanded=${this.isActiveDropdown === true}
            aria-controls=${this.listboxId}
            aria-autocomplete="list"
            aria-haspopup="listbox"
            aria-activedescendant=${ifDefined(activeId)}
            placeholder="${ifDefined(this.placeholder)}"
            @click=${this.openDropdown}
            @input=${this.handleInput}
            @keydown=${this.handleKeyDown}
          >
            ${this.value && !this.isDisabled
              ? html`
                  <${this.buttonEl} slot="after" class="al-c-combobox__clear-button" ?hideText=${true} variant="bare" @click=${this.handleClear}>
                    ${this.clearButtonText}
                    <${this.iconEl} name="x" slot="after"></${this.iconEl}>
                  </${this.buttonEl}>
                `
              : html`<${this.iconEl} slot="after" name="caret-down" class="al-c-combobox__icon-arrow"></${this.iconEl}>`}
          </${this.inputEl}>
          ${this.isActiveDropdown
            ? html`
                <${this.dropdownPanelEl} class="al-c-combobox__panel" ?hasScroll=${true}>
                  <${this.listEl} id=${this.listboxId} role="listbox" aria-label="${this.label}">
                    ${items.length
                      ? items.map(
                          (item, index) => html`
                            <${this.listItemEl}
                              id=${this.optionId(index)}
                              role="option"
                              aria-selected=${index === this.activeIndex}
                              variant="static"
                              ?isDisabled=${item.disabled}
                              ?isActive=${index === this.activeIndex}
                              ?isCurrent=${(item.value ?? item.label) === this.selectedValue}
                              @click=${() => this.selectItem(item)}
                            >
                              ${item.label}
                            </${this.listItemEl}>
                          `
                        )
                      : html`<div class="al-c-combobox__empty">${this.noResultsText}</div>`}
                  </${this.listEl}>
                </${this.dropdownPanelEl}>
              `
            : ''}
        </div>
        ${this.fieldNote || this.slotNotEmpty('field-note')
          ? html`
              <slot name="field-note">
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
              </slot>
            `
          : html``}
        ${(this.errorNote || this.slotNotEmpty('error')) && this.isError
          ? html`
              <slot name="error">
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true}> ${this.errorNote} </${this.fieldNoteEl}>
              </slot>
            `
          : html``}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCombobox.el) === undefined) {
  customElements.define(ALCombobox.el, ALCombobox);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-combobox': ALCombobox;
  }
}
