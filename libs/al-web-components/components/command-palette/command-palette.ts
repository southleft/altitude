/* eslint-disable lit-a11y/click-events-have-key-events --
 * The `role="option"` rows carry `@click` and no keydown, and correctly so:
 * this is the aria-activedescendant pattern. The options are NEVER focused —
 * focus stays in the combobox input, which owns the whole keyboard contract
 * (ArrowUp/ArrowDown/Home/End move `activeIndex`, Enter calls
 * `chooseAction(results[this.activeIndex])`). A keydown handler on an element
 * that can never receive focus would be dead code, and adding tabindex to the
 * options would BREAK the pattern by moving focus out of the input.
 * The trigger wrapper is the same shape as al-dialog's: its keyboard path is
 * the slotted control's own (or `handleTriggerKeydown` for an inert one).
 */
import { PropertyValues, TemplateResult, nothing, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import getFocusableElements from '../../directives/getFocusableElements';
import { magnifyingGlass } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALFocusTrap } from '../focus-trap/focus-trap';
import { ALIcon } from '../icon/icon';
import { ALCommandAction, fuzzySearchActions } from './command-palette.model';
import styles from './command-palette.scss';

registerIcons({ 'magnifying-glass': magnifyingGlass });

/**
 * A modal search over the app's actions, in the cmd/ctrl+K style: the user types, the matching
 * actions are fuzzy-ranked, and Enter or a click runs one ("Go to Orders", "Export inventory",
 * "Switch to dark theme"). The component only reports the choice through
 * `onCommandPaletteAction`; your handler performs it.
 *
 * Open it with a control in the `trigger` slot, with Cmd/Ctrl+K when `enableShortcut` is set,
 * with `open()`, or by setting `isActive`. While open it traps focus, makes the rest of the page
 * inert and locks page scroll; closing (Escape, a click on the backdrop, or choosing an action)
 * returns focus to where it was. The action list is `actions`, an array of
 * `{ id, label, group?, keywords?, icon? }`.
 *
 * Do not use it to filter data on the page (`al-search`, or `al-combobox` to pick a value), for a
 * short list of actions attached to one control (`al-popover` with `al-menu`), or for a form or
 * confirmation (`al-dialog`).
 *
 * @summary Modal cmd/ctrl+K action search with fuzzy ranking, keyboard navigation and focus restore.
 *
 * @slot trigger - Optional control that opens the palette when activated, such as `<al-button>Search…</al-button>`. Without it, open the palette with the shortcut, `open()` or `isActive`.
 * @slot - Optional content shown above the results list, such as a "Recent" note.
 *
 * @fires {CustomEvent<{ active: boolean }>} onCommandPaletteOpen - Fired when the palette opens, by any means (trigger, shortcut, `open()` or setting `isActive`). `active` is always `true`.
 * @fires {CustomEvent<{ active: boolean }>} onCommandPaletteClose - Fired when the palette closes, by any means (Escape, a backdrop click, choosing an action, `close()` or clearing `isActive`). `active` is always `false`.
 * @fires {CustomEvent<{ action: { id: string; label: string; group?: string; keywords?: string[]; icon?: string } }>} onCommandPaletteAction - Fired when the user chooses an action (click, or Enter on the highlighted one), just before the palette closes. `action` is the chosen entry of `actions`.
 *
 * @cssproperty --al-command-palette-width - Maximum width of the palette panel. Defaults to `560px`; on small screens the panel fills the viewport.
 */
export class ALCommandPalette extends ALElement {
  static el = 'al-command-palette';

  private elementMap = register({
    elements: [
      [ALFocusTrap.el, ALFocusTrap],
      [ALIcon.el, ALIcon]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private focusTrapEl = unsafeStatic(this.elementMap.get(ALFocusTrap.el));
  private iconEl = unsafeStatic(this.elementMap.get(ALIcon.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The actions to search: an array of `{ id: string; label: string; group?: string;
   * keywords?: string[]; icon?: string }`. `label` is shown and matched; `keywords` are matched
   * but not shown; actions with the same `group` render under that group heading (ungrouped ones
   * first); `icon` is a registered `<al-icon>` name (the palette does not register glyphs for you);
   * `id` comes back in `onCommandPaletteAction`. Settable as a JSON attribute as well as a
   * property, so the palette works from static HTML and SSR.
   */
  @property({ type: Array })
  accessor actions: Array<ALCommandAction> = [];

  /**
   * Whether the palette is open. Setting it opens or closes the palette exactly as `open()` /
   * `close()` do: focus, page inertness, scroll lock and the open/close events all follow.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Opt in to a document-level Cmd/Ctrl+K shortcut that toggles the palette. Off by default, so
   * two palettes, or a page that already owns the shortcut, do not collide.
   */
  @property({ type: Boolean })
  accessor enableShortcut: boolean;

  /** Hint text in the search field. It is not the field's accessible name; see `searchLabel`. */
  @property()
  accessor placeholder: string = 'Type a command or search…';

  /** Text shown when no action matches the query. */
  @property()
  accessor emptyText: string = 'No matching commands';

  /**
   * Accessible name of the palette's dialog, announced when it opens.
   * @default 'Command palette'
   */
  @property()
  accessor dialogLabel: string;

  /**
   * Deprecated alias for `dialogLabel`, kept so existing markup keeps working; `dialogLabel` wins
   * when both are set. Its HTML attribute is `arialabel`, not `aria-label`: an `aria-label` on
   * the host labels nothing.
   *
   * @deprecated Use `dialogLabel`. This name shadows the element's built-in `ariaLabel`
   * (ARIA reflection), so `aria-label="…"` on the host was silently ignored.
   */
  @property()
  accessor ariaLabel: string;

  /**
   * Accessible name of the search field. It is set separately from `placeholder` because a
   * placeholder is not an accessible name: it disappears from the accessibility tree as soon as
   * the user types.
   */
  @property()
  accessor searchLabel: string = 'Search commands';

  /**
   * Milliseconds to wait after opening before focus moves into the search field, matching the
   * open transition. Lower it if you shorten the transition.
   */
  @property({ type: Number })
  accessor transitionDelay: number = 200;

  /**
   * The current search query.
   */
  @state()
  private accessor query: string = '';

  /**
   * Index of the keyboard-highlighted result, or `-1` when none.
   */
  @state()
  private accessor activeIndex: number = -1;

  /**
   * True when the slotted trigger contains its own focusable control, in which case the trigger
   * wrapper must not add a second tab stop.
   */
  @state()
  private accessor triggerHasOwnFocusable: boolean = false;

  @query('.al-c-command-palette__container')
  private accessor container: HTMLElement;

  private listboxId = nanoid();

  /**
   * Whether the open side effects (inert page, captured focus, open event) are currently applied.
   * They are applied and undone exactly once per open, whether `open()`/`close()` or a direct
   * `isActive` change triggered them.
   */
  private isOpenApplied = false;

  private get results(): Array<ALCommandAction> {
    return fuzzySearchActions(this.actions ?? [], this.query);
  }

  /** The dialog's accessible name: `dialogLabel`, the deprecated `ariaLabel`, or the default. */
  private get resolvedDialogLabel(): string {
    return this.dialogLabel || this.ariaLabel || 'Command palette';
  }

  constructor() {
    super();
    this.handleGlobalShortcut = this.handleGlobalShortcut.bind(this);
    this.handleOnClickOutside = this.handleOnClickOutside.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    globalThis.addEventListener('mousedown', this.handleOnClickOutside, false);
    if (this.enableShortcut) {
      document.addEventListener('keydown', this.handleGlobalShortcut, false);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    globalThis.removeEventListener('mousedown', this.handleOnClickOutside, false);
    document.removeEventListener('keydown', this.handleGlobalShortcut, false);
    /* Never leave the page inert or scroll-locked behind a removed palette. */
    if (this.isOpenApplied) {
      this.setOutsideInert(false);
      document.querySelector('body')?.style.removeProperty('overflow');
      this.isOpenApplied = false;
    }
  }

  firstUpdated() {
    this.syncTriggerFocusability();
  }

  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('enableShortcut')) {
      document.removeEventListener('keydown', this.handleGlobalShortcut, false);
      if (this.enableShortcut) {
        document.addEventListener('keydown', this.handleGlobalShortcut, false);
      }
    }
    if (changedProperties.has('isActive')) {
      /* A direct `isActive` change runs the same side effects open()/close() do. */
      if (this.isActive) {
        this.applyOpen();
      } else {
        this.applyClose();
      }
      this.setBodyOverflow();
      if (this.isActive) {
        // Focus the search field once the open transition has had time to run.
        setTimeout(() => {
          this.shadowRoot?.querySelector<HTMLInputElement>('.al-c-command-palette__input')?.focus();
        }, this.transitionDelay);
      }
    }
  }

  /**
   * Prevent the page from scrolling behind the overlay while it's open,
   * mirroring al-dialog's setBodyOverflow.
   */
  private setBodyOverflow() {
    const body = document.querySelector('body');
    if (this.isActive) {
      body.style.overflow = 'hidden';
    } else {
      body.style.removeProperty('overflow');
    }
  }

  /**
   * Document-level Cmd/Ctrl+K listener, opt-in via `enableShortcut`.
   */
  private handleGlobalShortcut(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.toggle();
    }
  }

  /**
   * Close on a press outside the panel. The backdrop is drawn inside this component, so the test
   * is "outside the panel", not "outside the host": testing the host meant a click on the
   * backdrop counted as inside and never closed the palette.
   */
  private handleOnClickOutside(e: MouseEvent) {
    if (!this.isActive) {
      return;
    }
    const didClickInside = this.container ? e.composedPath().includes(this.container) : false;
    if (!didClickInside) {
      this.close();
    }
  }

  /** Opens the palette when it is closed and closes it when it is open. */
  public toggle() {
    if (this.isActive) {
      this.close();
    } else {
      this.open();
    }
  }

  /**
   * The element that had focus when the palette opened, so close() can put it
   * back (WCAG 2.4.3). The palette is opened from anywhere by a shortcut, so
   * there is no "trigger" element to fall back to.
   */
  private previouslyFocused: HTMLElement | null = null;

  private getActiveElement(): HTMLElement | null {
    let active = document.activeElement as HTMLElement | null;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement as HTMLElement;
    }
    return active;
  }

  /**
   * Opens the palette with an empty query: focus moves into the search field after
   * `transitionDelay`, the rest of the page becomes inert, and `onCommandPaletteOpen` fires.
   */
  public open() {
    this.isActive = true;
    this.applyOpen();
  }

  /**
   * Closes the palette, restores the page and returns focus to the element that had it when the
   * palette opened. Fires `onCommandPaletteClose`.
   */
  public close() {
    this.isActive = false;
    this.applyClose();
  }

  /** Open side effects, applied once per open whichever path opened the palette. */
  private applyOpen() {
    if (this.isOpenApplied) return;
    this.isOpenApplied = true;
    this.query = '';
    this.activeIndex = -1;
    this.previouslyFocused = this.getActiveElement();
    this.setOutsideInert(true);
    this.dispatch({ eventName: 'onCommandPaletteOpen', detailObj: { active: true } });
  }

  /** Close side effects, undone once per close whichever path closed the palette. */
  private applyClose() {
    if (!this.isOpenApplied) return;
    this.isOpenApplied = false;
    this.setOutsideInert(false);
    /* Focus went into the palette's own input; hand it back to whatever the
       user was on before, or it lands on <body>. */
    const restoreTo = this.previouslyFocused;
    this.previouslyFocused = null;
    if (restoreTo && typeof restoreTo.focus === 'function' && restoreTo.isConnected) {
      setTimeout(() => restoreTo.focus(), 1);
    }
    this.dispatch({ eventName: 'onCommandPaletteClose', detailObj: { active: false } });
  }

  /**
   * The trigger wrapper takes its own tab stop only when the slotted trigger has no focusable
   * control of its own (the same rule as al-dialog's trigger).
   */
  private syncTriggerFocusability() {
    const slotted = Array.from(this.querySelectorAll('[slot="trigger"]'));
    this.triggerHasOwnFocusable = slotted.some((el) => getFocusableElements(el).length > 0);
  }

  /** Enter/Space on the wrapper, for an inert slotted trigger. */
  private handleTriggerKeydown(e: KeyboardEvent) {
    if (this.triggerHasOwnFocusable) return;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      this.open();
    }
  }

  private handleInput(e: Event) {
    this.query = (e.target as HTMLInputElement).value;
    this.activeIndex = this.results.length ? 0 : -1;
  }

  private chooseAction(action: ALCommandAction | undefined) {
    if (!action) {
      return;
    }
    this.dispatch({ eventName: 'onCommandPaletteAction', detailObj: { action } });
    this.close();
  }

  private handleKeyDown(e: KeyboardEvent) {
    const results = this.results;

    switch (e.code) {
      case 'ArrowDown':
        e.preventDefault();
        if (results.length) {
          this.activeIndex = (this.activeIndex + 1 + results.length) % results.length;
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (results.length) {
          this.activeIndex = (this.activeIndex - 1 + results.length) % results.length;
        }
        break;
      case 'Home':
        if (results.length) {
          e.preventDefault();
          this.activeIndex = 0;
        }
        break;
      case 'End':
        if (results.length) {
          e.preventDefault();
          this.activeIndex = results.length - 1;
        }
        break;
      case 'Enter':
        e.preventDefault();
        this.chooseAction(results[this.activeIndex]);
        break;
      case 'Escape':
        e.preventDefault();
        this.close();
        break;
      default:
        break;
    }
  }

  private optionId(index: number): string {
    return `${this.listboxId}-option-${index}`;
  }

  /**
   * A11y note for `render()`: when there are no results the `<ul
   * role="listbox">` is not rendered at all. An empty listbox has no `option`
   * children (axe `aria-required-children`) and the "no matches" message used
   * to be an `<li>` whose only list context was that listbox (axe `listitem`).
   * With nothing to choose from there is no listbox — just a status message.
   */
  private renderResults() {
    const results = this.results;

    let lastGroup: string | undefined;

    return results.map((action, index) => {
      const showGroupHeading = action.group !== lastGroup;
      lastGroup = action.group;

      return html`
        ${showGroupHeading && action.group ? html`<li role="presentation" class="al-c-command-palette__group">${action.group}</li>` : ''}
        <li
          id=${this.optionId(index)}
          role="option"
          aria-selected=${index === this.activeIndex}
          class=${classMap({ 'al-c-command-palette__option': true, 'al-is-active': index === this.activeIndex })}
          ?data-highlighted=${index === this.activeIndex}
          @mouseenter=${() => (this.activeIndex = index)}
          @click=${() => this.chooseAction(action)}
        >
          ${action.icon ? html`<${this.iconEl} name=${action.icon} class="al-c-command-palette__option-icon"></${this.iconEl}>` : ''}
          <span class="al-c-command-palette__option-label">${action.label}</span>
        </li>
      `;
    });
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-command-palette', {
      'al-is-active': this.isActive === true
    });

    const activeId = this.activeIndex > -1 ? this.optionId(this.activeIndex) : undefined;

    return html`
      <div class="${componentClassNames}">
        ${this.slotNotEmpty('trigger')
          ? html`
              <div
                class="al-c-command-palette__trigger"
                tabindex=${ifDefined(this.triggerHasOwnFocusable ? undefined : '0')}
                role=${ifDefined(this.triggerHasOwnFocusable ? undefined : 'button')}
                @click=${this.open}
                @keydown=${this.handleTriggerKeydown}
              >
                <slot name="trigger" @slotchange=${this.syncTriggerFocusability}></slot>
              </div>
            `
          : nothing}
        <${this.focusTrapEl} .transitionDelay=${this.transitionDelay} ?isActive=${this.isActive}>
          <div class="al-c-command-palette__container" role="dialog" aria-modal="true" aria-label=${this.resolvedDialogLabel}>
            <div class="al-c-command-palette__search">
              <${this.iconEl} name="magnifying-glass" class="al-c-command-palette__search-icon"></${this.iconEl}>
              <input
                class="al-c-command-palette__input"
                type="text"
                role="combobox"
                aria-label=${this.searchLabel}
                aria-expanded="true"
                aria-controls=${this.listboxId}
                aria-autocomplete="list"
                aria-activedescendant=${ifDefined(activeId)}
                placeholder=${this.placeholder}
                .value=${this.query}
                @input=${this.handleInput}
                @keydown=${this.handleKeyDown}
              />
            </div>
            <slot></slot>
            ${this.results.length
              ? html`
                  <ul class="al-c-command-palette__list" role="listbox" id=${this.listboxId} aria-label="Commands">
                    ${this.renderResults()}
                  </ul>
                `
              : html`
                  <div class="al-c-command-palette__list al-c-command-palette__empty" id=${this.listboxId} role="status">
                    ${this.emptyText}
                  </div>
                `}
            <div class="al-c-command-palette__footer">
              <span><kbd>&uarr;</kbd><kbd>&darr;</kbd> to navigate</span>
              <span><kbd>&crarr;</kbd> to select</span>
              <span><kbd>Esc</kbd> to close</span>
            </div>
          </div>
        </${this.focusTrapEl}>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCommandPalette.el) === undefined) {
  customElements.define(ALCommandPalette.el, ALCommandPalette);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-command-palette': ALCommandPalette;
  }
}
