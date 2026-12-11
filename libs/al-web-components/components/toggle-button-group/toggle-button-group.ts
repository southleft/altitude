import { html, TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { ALElement } from '../ALElement';
import type { ALToggleButton } from '../toggle-button/toggle-button';
import styles from './toggle-button-group.scss';

/** `<al-toggle-button>` under any registration: the plain tag or a versioned one (`al-toggle-button-2-0-0`). */
const isToggleButton = (el: Element): el is ALToggleButton => /^al-toggle-button(?:-\d|$)/.test(el.localName);

/**
 * A set of `<al-toggle-button>`s with one selected: a segmented view switch
 * (Grid | List), a range picker (1D | 1W | 1M) or a row of filter chips where
 * one filter applies at a time. It renders a labelled `role="group"`, owns the
 * selection (selecting one button deselects the others), and makes the set a
 * single tab stop: Tab reaches the selected button, the arrow keys move focus
 * between buttons (wrapping at both ends), Home and End jump to the first and
 * last, and Enter or Space selects the focused button.
 *
 * Arrangement belongs to `<al-layout>`: nest the buttons in one inside the
 * group, `gap="xs"` for a segmented row or `wrap gap="xs"` for a row of
 * chips that may wrap. The group finds its buttons at any depth.
 *
 * Use it when exactly one option of a small set is active and choosing applies
 * immediately: a view, a range, a category filter. Do not use it for a form
 * answer submitted later (use `al-radio-group`), for switching panels of
 * content (use `al-tabs`), for options that combine (several
 * `<al-toggle-button>`s, each its own on/off), or for a long list (use
 * `al-select`).
 *
 * @summary A labelled group of toggle buttons with one selected, one tab stop and arrow-key focus.
 *
 * @slot - The `<al-toggle-button>`s, usually inside an `<al-layout>`. Give each a `value`.
 *
 * @fires {CustomEvent<{ value: string; item: ALToggleButton }>} onToggleButtonGroupChange - Fired when the user selects a different button (a click, Enter or Space). `value` is the button's `value` (its text when it has none) and `item` the button. Not fired when `value` is set directly, or when the selected button is activated again.
 */
export class ALToggleButtonGroup extends ALElement {
  static el = 'al-toggle-button-group';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The group's accessible name, such as "Chart range" or "Filter by status".
   * It is not shown: label the group visibly nearby when the options alone
   * do not say what they choose.
   */
  @property()
  accessor label: string;

  /**
   * The selected button's value (its `value`, or its text when it has none).
   * Set it to select the matching button; setting it fires no event. Unset, the
   * group takes the value of whichever button is `isSelected`.
   */
  @property()
  accessor value: string;

  private observer: MutationObserver | null = null;

  /** The group's buttons, in document order. */
  get buttons(): ALToggleButton[] {
    return Array.from(this.querySelectorAll('*')).filter(isToggleButton);
  }

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('onToggleButtonSelect', this.handleSelect as EventListener);
    this.addEventListener('keydown', this.handleKeydown);
    // Buttons added or removed later (a filter list rendered from data) join the roving focus.
    this.observer = new MutationObserver(() => this.sync());
    this.observer.observe(this, { childList: true, subtree: true });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('onToggleButtonSelect', this.handleSelect as EventListener);
    this.removeEventListener('keydown', this.handleKeydown);
    this.observer?.disconnect();
  }

  firstUpdated() {
    this.sync();
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('value')) this.sync();
  }

  private valueFor(button: ALToggleButton): string {
    return button.value ?? button.textContent?.trim() ?? '';
  }

  /**
   * Reconcile the buttons with `value`: exactly the matching button selected,
   * and only it (or the first button, with none selected) in the tab order.
   */
  private sync() {
    const buttons = this.buttons;
    if (!buttons.length) return;
    let selected = this.value !== undefined ? buttons.find((b) => this.valueFor(b) === this.value) : undefined;
    selected ??= buttons.find((b) => b.isSelected);
    for (const button of buttons) {
      if (button.isSelected !== (button === selected)) button.isSelected = button === selected;
    }
    if (selected && this.value !== this.valueFor(selected)) this.value = this.valueFor(selected);
    const stop = selected ?? buttons[0];
    for (const button of buttons) button._groupTabIndex = button === stop ? 0 : -1;
  }

  private handleSelect = (event: CustomEvent<{ item: ALToggleButton }>) => {
    const item = event.detail?.item;
    if (!item || !this.buttons.includes(item)) return;
    const value = this.valueFor(item);
    const changed = value !== this.value;
    this.value = value;
    this.sync();
    if (changed) this.dispatch({ eventName: 'onToggleButtonGroupChange', detailObj: { value, item } });
  };

  private handleKeydown = (event: KeyboardEvent) => {
    const buttons = this.buttons;
    const current = buttons.findIndex((b) => b === event.target || b.contains(event.target as Node));
    if (current < 0) return;
    const last = buttons.length - 1;
    const next =
      event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (current === last ? 0 : current + 1)
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (current === 0 ? last : current - 1)
      : event.key === 'Home' ? 0
      : event.key === 'End' ? last
      : -1;
    if (next < 0) return;
    event.preventDefault();
    for (const button of buttons) button._groupTabIndex = button === buttons[next] ? 0 : -1;
    buttons[next].focus();
  };

  render() {
    return html`<div class="al-c-toggle-button-group" role="group" aria-label=${ifDefined(this.label)}><slot></slot></div>` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALToggleButtonGroup.el) === undefined) {
  customElements.define(ALToggleButtonGroup.el, ALToggleButtonGroup);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-toggle-button-group': ALToggleButtonGroup;
  }
}
