import { PropertyValues, TemplateResult, unsafeCSS } from 'lit';
import { property, query } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALLayout } from '../layout/layout';
import { ALCheckbox } from '../checkbox/checkbox';
import { ALFieldNote } from '../field-note/field-note';
import styles from './checkbox-group.scss';

/**
 * Groups related `al-checkbox` elements under one label: a native `<fieldset>` whose `<legend>` is
 * `label`, with a shared field note and error note. Use it whenever two or more checkboxes answer
 * one question ("Notify me about…", "Warehouses", "Product categories").
 *
 * Each checkbox keeps its own `name`, `value` and form submission. The group adds the shared
 * semantics, re-emits every child change as one `onCheckboxGroupChange` carrying all checked
 * values, and passes `isDisabled` / `isRequired` down to its checkboxes, including ones added
 * later. Clearing the flag on the group clears it only on the checkboxes the group set it on.
 *
 * Do not use it for a one-of-many choice (`al-radio-group`) or for a single checkbox, which needs
 * no group. It owns semantics, not layout: items stack in a column, `direction="row"` lays them
 * out inline and wrapping, and anything more elaborate is an `<al-layout>` nested inside.
 *
 * @summary Fieldset and legend around related checkboxes, with a shared note and aggregate change event.
 *
 * @slot - The `al-checkbox` elements. They may be nested inside an `<al-layout>`; the group still finds them.
 * @slot field-note - Rich content to show instead of the `fieldNote` text.
 * @slot error - Rich content to show instead of the `errorNote` text. Rendered only while `isError` is set.
 *
 * @fires {CustomEvent<{ checked: boolean; value: string; checkedValues: string[]; originalEvent: CustomEvent }>} onCheckboxGroupChange - Fired when the user toggles any checkbox in the group. `checked` and `value` describe the checkbox that changed; `checkedValues` lists the `value` of every checkbox in the group that is now checked, in document order; `originalEvent` is the child's `onCheckboxChange`.
 */
export class ALCheckboxGroup extends ALElement {
  static el = 'al-checkbox-group';

  private elementMap = register({
    elements: [
      [ALFieldNote.el, ALFieldNote],
      [ALLayout.el, ALLayout]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));

  private layoutEl = unsafeStatic(this.elementMap.get(ALLayout.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Shows the error treatment and, while set, renders `errorNote` (or the `error` slot) below the
   * group. It does not put the individual checkboxes into their error state.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Disables the whole group: the fieldset renders dimmed and every checkbox in it is disabled.
   * Clearing it re-enables only the checkboxes the group disabled.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Marks every checkbox in the group as required (see `al-checkbox`'s `isRequired`). It does not
   * enforce "at least one": validate the selection in your submit handler.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /**
   * Hides the legend visually while keeping it as the group's accessible name. Use it only where
   * the question is already clear from a visible heading next to the group.
   */
  @property({ type: Boolean })
  accessor hideLegend: boolean;

  /**
   * How the checkboxes are arranged: `column` (the default) stacks them; `row` lays them out
   * inline with a medium gap, wrapping when they run out of room.
   * @default 'column'
   */
  @property()
  accessor direction: 'row' | 'column';

  /** The group's label, rendered as the fieldset's `<legend>`. Without it no legend is rendered. */
  @property()
  accessor label: string;

  /** Error message shown below the group while `isError` is set. */
  @property()
  accessor errorNote: string;

  /** Helper text shown below the group. The fieldset is described by it (`aria-describedby`). */
  @property()
  accessor fieldNote: string;

  /** The id of the fieldset. Generated when omitted. */
  @property()
  accessor fieldId: string;

  /**
   * The id given to the rendered field note, which the fieldset's `aria-describedby` points at.
   * Generated when omitted. It is not a reference to an element of yours.
   */
  @property()
  accessor ariaDescribedBy: string;

  @query('slot:not([name])')
  private accessor defaultSlot: HTMLSlotElement;

  /** Generated id of the error note, so `aria-describedby` can reference it. */
  private errorNoteId = nanoid();

  /** The checkboxes this group itself switched each flag on for, so clearing undoes only those. */
  private cascaded = {
    isDisabled: new WeakSet<HTMLElement>(),
    isRequired: new WeakSet<HTMLElement>()
  };

  /**
   * Every `al-checkbox` in the default slot, including ones nested inside a layout element.
   *
   * Assigned nodes alone are not enough: the documented row recipe nests the items in an
   * `<al-layout>`, and the assigned node is then the layout, so `checkedValues` came back empty
   * and the disabled/required cascade landed on the layout instead of the checkboxes.
   */
  private get checkboxes(): Array<ALCheckbox> {
    const isCheckbox = (el: Element) =>
      el instanceof ALCheckbox || (el.localName.startsWith(ALCheckbox.el) && 'isChecked' in el);
    const assigned = this.defaultSlot?.assignedElements({ flatten: true }) ?? Array.from(this.children);
    return assigned.flatMap((el) =>
      isCheckbox(el) ? [el as ALCheckbox] : (Array.from(el.querySelectorAll('*')).filter(isCheckbox) as Array<ALCheckbox>)
    );
  }

  constructor() {
    super();
    /*
     * Every slotted `<al-checkbox>` bubbles `onCheckboxChange` (ALElement.dispatch
     * defaults to bubbles + composed); the group re-emits it as one group-level
     * event. Without this the group dispatched nothing at all, so the
     * @southleft/al-react `<ALCheckboxGroup>` wrapper had no event to map.
     */
    this.addEventListener('onCheckboxChange', (e: Event) => this.handleOnCheckboxChange(e as CustomEvent));
  }

  /**
   * Re-emits a child's change as `onCheckboxGroupChange` with the group's aggregate selection.
   * @internal
   */
  handleOnCheckboxChange(e: CustomEvent) {
    const target = e.target as ALCheckbox;
    const checkedValues = this.checkboxes.filter((item) => item.isChecked === true).map((item) => item.value);
    this.dispatch({
      e,
      eventName: 'onCheckboxGroupChange',
      detailObj: {
        checked: target?.isChecked,
        value: target?.value,
        checkedValues
      }
    });
  }

  connectedCallback() {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid();
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
  }

  updated(changedProperties: PropertyValues<this>) {
    super.updated?.(changedProperties);
    if (changedProperties.has('isDisabled') || changedProperties.has('isRequired')) {
      this.cascade();
    }
  }

  /**
   * Push `isDisabled` / `isRequired` down to the checkboxes. It used to run once, in
   * `firstUpdated`, and only for `true`, so toggling the group later and checkboxes added later
   * were both ignored. A flag the group switches on it remembers, so switching it off again
   * restores exactly what the group changed and leaves a checkbox that was disabled on its own
   * alone.
   */
  private cascade() {
    for (const checkbox of this.checkboxes) {
      for (const key of ['isDisabled', 'isRequired'] as const) {
        if (this[key] === true) {
          if (checkbox[key] !== true) {
            checkbox[key] = true;
            this.cascaded[key].add(checkbox);
          }
        } else if (this.cascaded[key].has(checkbox)) {
          checkbox[key] = false;
          this.cascaded[key].delete(checkbox);
        }
      }
    }
  }

  /** The ids the fieldset's `aria-describedby` points at: the rendered notes, in reading order. */
  private get describedBy(): string | undefined {
    const ids = [
      this.fieldNote || this.slotNotEmpty('field-note') ? this.ariaDescribedBy : undefined,
      (this.errorNote || this.slotNotEmpty('error')) && this.isError ? this.errorNoteId : undefined
    ].filter(Boolean);
    return ids.length ? ids.join(' ') : undefined;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-checkbox-group', {
      'al-is-error': this.isError === true,
      'al-is-disabled': this.isDisabled === true,
      'al-has-hidden-legend': this.hideLegend
    });

    /*
     * `aria-describedby` sits on the fieldset (the group), not on the <legend>, where it described
     * nothing; and the error note now has an id, so the error is reachable from the group too.
     */
    return html`
      <fieldset class="${componentClassNames}" id=${ifDefined(this.fieldId)} aria-describedby=${ifDefined(this.describedBy)}>
        ${this.label && html` <legend class="al-c-checkbox-group__legend">${this.label}</legend> `}
        <${this.layoutEl}
          direction=${ifDefined(this.direction)}
          gap=${this.direction === 'row' ? 'md' : 'none'}
          ?wrap=${this.direction === 'row'}
        >
          <slot @slotchange=${() => this.cascade()}></slot>
        </${this.layoutEl}>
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
                <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true} id=${this.errorNoteId}> ${this.errorNote} </${this.fieldNoteEl}>
              </slot>
            `
          : html``}
      </fieldset>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCheckboxGroup.el) === undefined) {
  customElements.define(ALCheckboxGroup.el, ALCheckboxGroup);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-checkbox-group': ALCheckboxGroup;
  }
}
