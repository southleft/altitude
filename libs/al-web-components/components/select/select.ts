import { TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { FormAssociatedController } from '../../controllers/form-associated';
import { TopLayerController } from '../../controllers/top-layer';
import { ALElement } from '../ALElement';
import { ALCheckbox } from '../checkbox/checkbox';
import { ALDropdownPanel } from '../dropdown-panel/dropdown-panel';
import { ALFieldNote } from '../field-note/field-note';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import { ALListItem } from '../list-item/list-item';
import { ALSearch } from '../search/search';
import { ALInput } from '../input/input';
import { PartialDataSource } from './select.model';
import styles from './select.scss';

/** Dev-only diagnostics, once per message. */
const isDev = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.NODE_ENV !== 'production';
const warned = new Set<string>();
function warnOnce(message: string) {
  if (!isDev || warned.has(message)) return;
  warned.add(message);
  console.warn(message);
}

/** Is `node` an `<al-list-item>` (any registered version of it)? */
function isListItem(node: unknown): node is ALListItem {
  return node instanceof ALListItem || (node instanceof HTMLElement && /^al-list-item(-|$)/.test(node.localName));
}

/** The value an option contributes: its `value`, else its trimmed text. */
function optionValue(item: ALListItem): string {
  const value = item.value;
  if (value !== undefined && value !== null && value !== '') {
    return typeof value === 'object' ? String((value as { value: unknown }).value ?? '') : String(value);
  }
  return optionLabel(item);
}

/** The visible text of an option, whitespace-collapsed. */
function optionLabel(item: ALListItem): string {
  return (item.textContent || '').replace(/\s+/g, ' ').trim();
}

/**
 * A single-choice dropdown field: a labelled, read-only field that opens a
 * panel of options and shows the chosen option's text. Use it to pick ONE
 * value from a known list of roughly 5–30 options in a form or a filter bar
 * (category, warehouse, period, sort order).
 *
 * Options are `<al-list-item value="…">Text</al-list-item>` elements, usually
 * inside one `<al-list>`, in the default slot. `value` holds the chosen
 * option's `value` attribute (its text when it has none), `selectedLabel` its
 * text, and `onSelectChange` fires when the user picks an option. The select
 * is form-associated: inside a `<form>`, `value` is submitted under `name`.
 * Set `hasSearch` to add a filter box above long lists.
 *
 * Keyboard: Enter, Space or ArrowDown on the field opens the panel and moves
 * focus to the selected (or first) option; ArrowUp / ArrowDown / Home / End
 * move between options; Enter or Space picks one; Escape closes the panel and
 * returns focus to the field; Tab past the last option closes it.
 *
 * Do not use it for: 2–5 options that should all stay visible (use
 * `<al-radio-group>`); several choices at once (use `<al-checkbox-group>`);
 * free text with suggestions (use `<al-combobox>` or `<al-search>`); a menu of
 * ACTIONS rather than a value (use `<al-menu>` in an `<al-popover>`).
 *
 * The open panel renders in the top layer (the Popover API, anchored to the
 * field), so a select is safe inside `<al-card>` (`overflow: hidden`), an
 * `<al-table>` cell or a scrolling region: no ancestor clips the panel, and it
 * follows the field when the page scrolls. In a browser without the Popover
 * API it falls back to absolute positioning, which such a container clips.
 *
 * @summary Single-choice dropdown field whose value is the chosen option's value.
 *
 * @slot - The options: `<al-list-item value="…">` elements, optionally wrapped in one `<al-list>`.
 * @slot before - Optional leading content inside the field, e.g. an `<al-icon>`.
 * @slot field-note - Replaces the `fieldNote` text with custom content (an `<al-field-note>`).
 * @slot error - Replaces the `errorNote` text with custom content; shown only while `isError` is set.
 *
 * @fires {CustomEvent<{ value: string; label: string }>} onSelectChange - Fired when the user picks an option that differs from the current one. `value` is the option's value (its text when it has no `value`) and `label` its visible text. Not fired when `value` is set programmatically.
 * @fires {CustomEvent<{ active: boolean }>} onSelectOpen - Fired when the option panel opens. `active` is always `true`.
 * @fires {CustomEvent<{ active: boolean }>} onSelectClose - Fired when the option panel closes. `active` is always `false`.
 */
export class ALSelect extends ALElement {
  static el = 'al-select';

  /** Form-associated: `value` is submitted with the owning `<form>` under `name`. */
  static formAssociated = true;

  /**
   * Mirrors `value` into the owning form.
   * @internal
   */
  protected formInternals = new FormAssociatedController(this);

  /**
   * Shows the open option panel in the top layer, anchored to the field.
   * @internal
   */
  protected readonly topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-select__container'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.al-c-select__panel'),
    isOpen: () => this.isActiveDropdown === true,
    close: () => {
      if (this.isActiveDropdown) this.toggleActive();
    }
  });

  private elementMap = register({
    elements: [
      [ALDropdownPanel.el, ALDropdownPanel],
      [ALFieldNote.el, ALFieldNote],
      [ALIconChevronDown.el, ALIconChevronDown],
      [ALInput.el, ALInput],
      [ALSearch.el, ALSearch],
      [ALListItem.el, ALListItem],
      [ALCheckbox.el, ALCheckbox]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private dropdownPanelEl = unsafeStatic(this.elementMap.get(ALDropdownPanel.el));
  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));
  private inputEl = unsafeStatic(this.elementMap.get(ALInput.el));
  private searchEl = unsafeStatic(this.elementMap.get(ALSearch.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Set to `true` once the user has picked an option.
   * @deprecated Has no visible effect. To know whether an option is selected,
   * check `value`; to know whether the panel is open, read `isActiveDropdown`.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Whether the option panel is open. The select toggles it itself (click,
   * Enter / Space / ArrowDown, Escape, outside click, picking an option); set
   * it to open or close the panel from code. Setting it directly does not fire
   * `onSelectOpen` / `onSelectClose` — call `toggleActive()` for that.
   */
  @property({ type: Boolean })
  accessor isActiveDropdown: boolean;

  /**
   * Id of the inner field element. Generated when unset; set it only when
   * something outside must reference the field by id.
   */
  @property()
  accessor fieldId: string;

  /**
   * A11y — id of the dropdown panel, referenced by the input's `aria-controls`.
   *
   * `<al-select>` had no combobox semantics at all: no `role="combobox"`, no
   * `aria-expanded`, no `aria-haspopup`, no `aria-controls`, so a screen-reader
   * user was told "edit text" and never that a list opens. `<al-combobox>`
   * already does this correctly and this mirrors it rather than inventing a
   * third pattern.
   *
   * The options themselves stay un-roled: they are consumer-supplied light-DOM
   * `<al-list-item>`s that render their own `<button>`, so stamping
   * `role="option"` on them would nest an interactive control inside an
   * interactive role. `aria-haspopup="listbox"` states the intent without
   * lying about the tree.
   */
  private panelId = nanoid();

  /** Id for the rendered field note when `ariaDescribedBy` is not set. */
  private fieldNoteId = nanoid();

  /**
   * The field's visible label, which is also its accessible name. Always set
   * it — the default `'Label'` is a placeholder, not content. To hide it
   * visually but keep it for screen readers, add `hideLabel`.
   */
  @property()
  accessor label: string = 'Label';

  /**
   * Formerly used to look the selected option up by its label.
   * @deprecated No longer read. It never rendered options — the options are
   * always the slotted `<al-list-item>` elements, matched against `value`.
   */
  @property({ attribute: false })
  accessor dataSource: Array<PartialDataSource>;

  /**
   * Form field name: inside a `<form>`, `value` is submitted under this name
   * (the select is form-associated). Reflected to the host attribute, which is what form
   * association reads (`@lit/react` sets it as a property).
   */
  @property({ reflect: true })
  accessor name: string;

  /**
   * The selected option's value — the `value` attribute of the chosen
   * `<al-list-item>`, or its trimmed text when it has no `value`. Set it to
   * preselect an option (`value="30d"`); empty means nothing is selected.
   * The field shows the option's TEXT (see `selectedLabel`), not this value.
   *
   * Compatibility: a `value` that matches no option's value but does match an
   * option's text still selects that option and is then replaced by that
   * option's value (with a dev warning). Matching by text is deprecated.
   */
  @property()
  accessor value: string;

  /**
   * Hint shown in the empty field, e.g. `placeholder="Choose a category"`.
   */
  @property()
  accessor placeholder: string;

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
   * Id to give the rendered field note, which the field references through
   * `aria-describedby`. Optional: an id is generated when unset.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Marks the field as required: an asterisk is shown with the label. It is a
   * visual marker only — it does not block form submission, so check `value`
   * yourself and set `isError` / `errorNote` when it is empty.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean = false;

  /**
   * Marks the field as optional: "(Optional)" is shown after the label.
   */
  @property({ type: Boolean })
  accessor isOptional: boolean;

  /**
   * Disables the field: it cannot be opened or changed and is shown dimmed.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Shows the error styling, and `errorNote` (or the `error` slot) under the field.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Keeps the field read-only (default `true`): the user chooses from the
   * panel and cannot type. Setting `false` lets the user type into the field,
   * but typed text is NOT a filter — it clears the current value and opens the
   * panel. Use `hasSearch` for a filter box, or `<al-combobox>` for free text.
   */
  @property({ type: Boolean })
  accessor isReadonly: boolean = true;

  /**
   * Hides the label visually while keeping it as the field's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * Adds a filter box at the top of the open panel: typing hides the options
   * whose text does not contain the query (case-insensitive), ArrowDown moves
   * into the remaining options and Enter picks the first one. Use it for long
   * lists (roughly 10+).
   */
  @property({ type: Boolean })
  accessor hasSearch: boolean = false;

  /**
   * Accessible label and placeholder of the `hasSearch` filter box
   * (default `'Filter options'`).
   */
  @property()
  accessor searchLabel: string = 'Filter options';

  /**
   * Which side of the field the panel opens on (default `bottom`). With
   * `bottom`, the panel flips above the field for that opening when there is
   * not enough room below; `align` itself is left unchanged.
   * - **bottom** the panel opens below the field
   * - **top** the panel always opens above the field
   */
  @property()
  accessor align: 'bottom' | 'top' = 'bottom';

  /** The panel was flipped above the field for this opening (`align` stays as set). */
  @state()
  private accessor _flipped = false;

  /** The option panel's filter query (`hasSearch`). */
  private searchQuery = '';

  /** Re-render when options are added, removed or relabelled. */
  private optionObserver: MutationObserver | undefined;

  /* Active item */
  private activeElement: ALListItem;

  /**
   * The slotted `<al-list-item>` options, in document order.
   * @internal
   */
  get listItems(): Array<ALListItem> {
    return [...this.querySelectorAll('*')].filter(isListItem) as ALListItem[];
  }

  /**
   * The option whose value matches `value` (or, deprecated, whose text does).
   * `undefined` when nothing is selected or no option matches.
   */
  get selectedOption(): ALListItem | undefined {
    if (this.value === undefined || this.value === null || this.value === '') return undefined;
    const wanted = String(this.value);
    const items = this.listItems;
    return items.find((item) => optionValue(item) === wanted) ?? items.find((item) => optionLabel(item) === wanted);
  }

  /**
   * The visible text of the selected option — what the field displays.
   * Empty when nothing is selected; `value` itself when it matches no option.
   */
  get selectedLabel(): string {
    const option = this.selectedOption;
    if (option) return optionLabel(option);
    return this.value === undefined || this.value === null ? '' : String(this.value);
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
    this.handleOnChange = this.handleOnChange.bind(this);
  }

  /**
   * Connected Callback lifecycle
   * 1. Close dropdown panel when you click outside of the element
   * 2. Autogenerate the fieldID
   * 3. Re-render when the options change (the field shows the selected option's text)
   */
  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('mousedown', this.handleOnClickOutside, false); /* 1 */
    this.fieldId = this.fieldId || nanoid(); /* 2 */
    /* 3 */
    if (typeof MutationObserver !== 'undefined') {
      this.optionObserver = new MutationObserver(() => this.requestUpdate());
      this.optionObserver.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value'] });
    }
  }

  /**
   * Disconnected callback lifecycle
   * 1. Remove event listeners
   */
  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('mousedown', this.handleOnClickOutside, false);
    this.optionObserver?.disconnect();
    this.optionObserver = undefined;
  }

  /**
   * Handle auto expand(isActiveDropdown : true default)
   */
  firstUpdated() {
    if (this.isActiveDropdown) {
      this.handleOnActiveDropdown();
    }
  }

  /**
   * Keep everything that derives from `value` in step with it.
   * 1. Deprecated text match: replace the text with the option's value
   * 2. Mark only the selected option active
   * 3. Mirror the value into the owning form
   */
  updated(changedProperties: Map<string, unknown>) {
    const option = this.selectedOption;
    /* 1 */
    if (option && optionValue(option) !== String(this.value)) {
      const replacement = optionValue(option);
      warnOnce(
        `[al-select] value "${this.value}" matched an option by its TEXT; use value="${replacement}" (the option's value). ` +
          'Matching by text is deprecated.'
      );
      this.value = replacement;
      return;
    }
    /* 2 — every update, so options added after `value` was set are marked too */
    this.listItems.forEach((item) => {
      item.isActive = item === option;
    });
    this.activeElement = option;
    /* 3 */
    if (changedProperties.has('value') || changedProperties.has('isDisabled')) {
      /* A disabled field submits nothing, as with al-date-picker. */
      this.formInternals?.setValue(this.isDisabled === true ? null : (this.value ?? null));
    }
  }

  /**
   * Handle click outside the component
   * 1. Close the show hide panel on click outside
   * 2. If the nav is already closed then we don't care about outside clicks and we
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
      this.toggleActive();
    }
  }

  /**
   * Open the option panel when it is closed, close it when it is open, and
   * fire `onSelectOpen` / `onSelectClose`. While `isDisabled` it will not
   * open the panel.
   */
  toggleActive() {
    if (!this.isActiveDropdown && this.isDisabled) return;
    this.isActiveDropdown = !this.isActiveDropdown;
    if (this.isActiveDropdown === true) {
      this.handleOnActiveDropdown();
      this.dispatch({ eventName: 'onSelectOpen', detailObj: { active: true } });
    } else {
      this.resetFilter();
      this._flipped = false;
      this.dispatch({ eventName: 'onSelectClose', detailObj: { active: false } });
    }
  }

  /**
   * Handles the activation behavior of the select:
   * 1. Flips the panel above the field when there is not enough room below
   * 2. With `hasSearch`, focuses the filter box
   * 3. Otherwise focuses the selected option (scrolled into view), or the first enabled one
   * @internal
   */
  handleOnActiveDropdown() {
    setTimeout(() => {
      /* 1 */
      const dropdownPanel = this.shadowRoot.querySelector<HTMLElement>('.al-c-select__panel')?.getBoundingClientRect();
      const body = this.closest('#root-inner') || document.querySelector('body');
      const bodyPosition = body.getBoundingClientRect();
      if (this.align !== 'top' && bodyPosition.height > dropdownPanel?.height && dropdownPanel?.bottom > bodyPosition.bottom) {
        this._flipped = true;
      }

      this.activeElement = this.selectedOption;
      if (this.activeElement) {
        this.activeElement.isActive = true;
        // Scroll to the Active item
        const panel = this.shadowRoot.querySelector(this.elementMap.get(ALDropdownPanel.el))?.shadowRoot?.querySelector('.al-c-dropdown-panel__body');
        const searchHeight = this.hasSearch
          ? this.shadowRoot.querySelector(this.elementMap.get(ALDropdownPanel.el))?.shadowRoot?.querySelector('.al-c-dropdown-panel__header')?.clientHeight
          : 0;
        if (panel) panel.scrollTop = this.activeElement?.offsetTop - (searchHeight || 0) || 0;
      }

      if (this.hasSearch) {
        this.focusSearch(); /* 2 */
      } else {
        this.focusOption(this.activeElement && !this.activeElement.isDisabled ? this.activeElement : this.visibleOptions()[0]); /* 3 */
      }
    }, 0);
  }

  /** Options that are enabled and not filtered out. */
  private visibleOptions(): ALListItem[] {
    return this.listItems.filter((item) => !item.isDisabled && item.style.display !== 'none');
  }

  /** Focus an option's inner control. */
  private focusOption(item: ALListItem | undefined) {
    item?.shadowRoot?.querySelector<HTMLElement>('.al-c-list-item__link')?.focus();
  }

  /** Focus the field's inner `<input>` (the al-input host does not delegate focus). */
  private focusField() {
    const field = this.shadowRoot?.querySelector<HTMLElement>('.al-c-select__input');
    (field?.shadowRoot?.querySelector<HTMLElement>('input') ?? field)?.focus();
  }

  /** Focus the panel's filter box input (`hasSearch`). */
  private focusSearch() {
    const search = this.shadowRoot?.querySelector<HTMLElement>('.al-c-select__search');
    const field = search?.shadowRoot?.querySelector<HTMLElement>('.al-c-search__input');
    (field?.shadowRoot?.querySelector<HTMLElement>('input') ?? field)?.focus();
  }

  /**
   * Handle on select input keydown
   * 1. Enter or Space toggles the panel
   * 2. ArrowDown opens a closed panel, or moves focus into an open one
   * 3. Escape closes an open panel
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    if (e.code === 'Enter' || e.code === 'Space') {
      if (this.isReadonly) e.preventDefault();
      this.toggleActive();
    } else if (e.code === 'ArrowDown') {
      e.preventDefault();
      if (!this.isActiveDropdown) {
        this.toggleActive();
      } else if (this.hasSearch) {
        this.focusSearch();
      } else {
        this.focusOption(this.selectedOption && !this.selectedOption.isDisabled ? this.selectedOption : this.visibleOptions()[0]);
      }
    } else if (e.code === 'Escape' && this.isActiveDropdown) {
      e.preventDefault();
      this.toggleActive();
    }
  }

  /**
   * Keyboard inside the open panel (capture phase, so it runs before an option's own handler)
   * 1. Escape closes the panel and returns focus to the field
   * 2. ArrowUp / ArrowDown / Home / End move between the enabled, unfiltered options, wrapping
   * 3. Tab from the last option closes the panel
   * @internal
   */
  handleOnKeydownDropdownPanel(e: KeyboardEvent) {
    /* 1 */
    if (this.isActiveDropdown === true && e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.toggleActive();
      this.focusField();
      return;
    }

    const options = this.visibleOptions();
    const path = e.composedPath();
    const fromSearch = path.some((node) => node instanceof HTMLElement && node.classList?.contains('al-c-select__search'));
    const current = options.findIndex((item) => path.includes(item));

    /* 2 */
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.code) && (current !== -1 || (fromSearch && e.code === 'ArrowDown'))) {
      if (!options.length) return;
      e.preventDefault();
      e.stopPropagation();
      let next = 0;
      if (fromSearch) next = 0;
      else if (e.code === 'ArrowDown') next = (current + 1) % options.length;
      else if (e.code === 'ArrowUp') next = (current - 1 + options.length) % options.length;
      else if (e.code === 'End') next = options.length - 1;
      this.focusOption(options[next]);
      return;
    }

    /* 3 */
    if (this.isActiveDropdown === true && e.code === 'Tab' && !e.shiftKey && current !== -1 && current === options.length - 1) {
      this.toggleActive();
    }
  }

  /**
   * An option was chosen (an `<al-list-item>` fires a bubbling `select` event on click / Enter / Space)
   * 1. Ignore anything that is not one of this select's options (e.g. a native `select` event)
   * 2. Adopt its value, close the panel and return focus to the field
   * 3. Report a changed value through `onSelectChange`
   * @internal
   */
  handleOnSelect(e: Event) {
    /* 1 */
    const item = e.composedPath().find(isListItem) as ALListItem | undefined;
    if (!item || !this.contains(item) || item.isDisabled) return;
    this.pickOption(item);
  }

  /** Adopt `item` as the selection (steps 2-3 of `handleOnSelect`). */
  private pickOption(item: ALListItem) {
    /* 2 */
    const previous = this.value;
    const value = optionValue(item);
    this.value = value;
    this.isActive = true;
    this.listItems.forEach((option) => {
      option.isActive = option === item;
    });
    this.activeElement = item;
    if (this.isActiveDropdown) this.toggleActive();
    this.focusField();
    /* 3 */
    if (previous !== value) {
      this.dispatch({ eventName: 'onSelectChange', detailObj: { value, label: optionLabel(item) } });
    }
  }

  /**
   * Kept for compatibility: options are now handled through the bubbling
   * `select` event (see `handleOnSelect`), so options added at any time work.
   * @internal
   * @deprecated No-op.
   */
  addClickHandlers() {}

  /**
   * Filter box input (`hasSearch`): hide the options whose text does not contain the query.
   * @internal
   */
  handleOnSearch(e: CustomEvent<{ value: string | null }>) {
    e.stopPropagation();
    this.searchQuery = (e.detail?.value || '').trim().toLowerCase();
    this.listItems.forEach((item) => {
      const matches = !this.searchQuery || optionLabel(item).toLowerCase().includes(this.searchQuery);
      item.style.display = matches ? '' : 'none';
    });
  }

  /**
   * Enter in the filter box (`hasSearch`) picks the first option that is still shown.
   * The inner search's own events never leave the select.
   * @internal
   */
  handleOnSearchSubmit(e: Event) {
    e.stopPropagation();
    const first = this.visibleOptions()[0];
    if (first) this.pickOption(first);
  }

  /** Show every option again (the filter only lasts while the panel is open). */
  private resetFilter() {
    if (!this.searchQuery) return;
    this.searchQuery = '';
    this.listItems.forEach((item) => {
      item.style.display = '';
    });
  }

  /**
   * Typing into a non-read-only field (`isReadonly=false`) clears the value and opens the panel.
   * @internal
   */
  handleOnChange() {
    this.value = '';
    this.isActiveDropdown = true;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-select', {
      'al-is-disabled': this.isDisabled,
      'al-is-required': this.isRequired,
      'al-is-error': this.isError,
      'al-is-active': this.isActive === true,
      'al-is-active-dropdown': this.isActiveDropdown === true,
      'al-has-search': this.hasSearch,
      'al-has-hidden-label': this.hideLabel === true,
      'al-c-select--align-bottom': this.align !== 'top' && !this._flipped,
      'al-c-select--align-top': this.align === 'top' || this._flipped
    });

    const fieldNoteId = this.ariaDescribedBy || this.fieldNoteId;
    const hasFieldNote = !!this.fieldNote || !!this.slotNotEmpty('field-note');
    const display = this.selectedLabel;

    return html`
      <div class="${componentClassNames}">
        <div class="al-c-select__container">
          <${this.inputEl}
            class="al-c-select__input"
            type="text"
            role="combobox"
            label="${this.label}"
            id="${this.fieldId}"
            name="${ifDefined(this.name)}"
            value="${display}"
            ?hideLabel="${this.hideLabel}"
            ?isReadonly=${this.isReadonly}
            ?isRequired="${this.isRequired}"
            ?isOptional="${this.isOptional}"
            ?isDisabled="${this.isDisabled}"
            ?isError="${this.isError}"
            aria-describedby="${ifDefined(hasFieldNote ? fieldNoteId : undefined)}"
            aria-expanded=${this.isActiveDropdown === true}
            aria-haspopup="listbox"
            aria-controls=${ifDefined(this.isActiveDropdown ? this.panelId : undefined)}
            placeholder="${ifDefined(this.placeholder)}"
            @click=${this.toggleActive}
            @keydown=${this.handleOnKeydown}
            @input=${this.handleOnChange}
          >
            ${this.slotNotEmpty('before') ? html`<div class="al-c-select__icon-before" slot="before"><slot name="before"></slot></div>` : html``}
            <${this.iconChevronDownEl} size="lg" slot="after" class="al-c-select__icon-arrow"></${this.iconChevronDownEl}>
          </${this.inputEl}>
          ${
            this.isActiveDropdown
              ? html`
                <${this.dropdownPanelEl} id=${this.panelId} @keydown=${{ handleEvent: (e: KeyboardEvent) => this.handleOnKeydownDropdownPanel(e), capture: true }} class="al-c-select__panel" ?hasHeader=${this.hasSearch} ?hasScroll=${true}>
                  ${
                    this.hasSearch
                      ? html` <${this.searchEl} slot="header" class="al-c-select__search" label=${this.searchLabel} ?hideLabel=${true} placeholder=${this.searchLabel} .value=${''} ?isEmpty=${true} @onSearchChange=${this.handleOnSearch} @onSearchSubmit=${this.handleOnSearchSubmit} @onSearchSelect=${(e: Event) => e.stopPropagation()}> </${this.searchEl}> `
                      : html``
                  }
                  <slot @select=${this.handleOnSelect}></slot>
                </${this.dropdownPanelEl}>
              `
              : html``
          }
        </div>
        ${
          hasFieldNote
            ? html`
              <slot name="field-note">
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${fieldNoteId}> ${this.fieldNote} </${this.fieldNoteEl}>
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

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSelect.el) === undefined) {
  customElements.define(ALSelect.el, ALSelect);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-select': ALSelect;
  }
}
