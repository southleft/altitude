import { TemplateResult, unsafeCSS } from 'lit';
import { property, state, queryAssignedElements } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALLayout } from '../layout/layout';
import { ALFieldNote } from '../field-note/field-note';
import { ALRadio } from '../radio/radio';
import styles from './radio-group.scss';

/**
 * A set of radios that are one question with exactly one answer. It renders a
 * real `<fieldset>` and `<legend>` (from `label`) with one shared field note
 * and error note, and it owns the selection: checking a radio unchecks the
 * previous one, the arrow keys move the checked item (wrapping at both ends and
 * skipping disabled radios), and the group is a single tab stop (the checked
 * radio, or the first enabled one).
 *
 * Use it when the options are mutually exclusive, there are roughly two to
 * seven of them, and seeing them all at once helps the user compare: a
 * shipping speed, a plan, an order side (buy or sell).
 *
 * Do not use it when the user may pick several options or none (use
 * `al-checkbox-group`), for a long list (use `al-select`), or for one on/off
 * setting that applies immediately (use `al-toggle`).
 *
 * Arrangement: the radios stack in a column; `direction="row"` lays them out
 * in a wrapping row. The group renders that arrangement with its own nested
 * `<al-layout>`, so do not wrap the radios in a layout of your own.
 *
 * Note: the group is not form-associated; read the answer from
 * `onRadioGroupChange` (or the checked radio's `value`).
 *
 * @summary A fieldset of radios with one answer, a legend, one tab stop and arrow-key selection.
 *
 * @slot - The `<al-radio>` options, in order. Give them a shared `name` and their own `value`.
 * @slot field-note - Replaces the `fieldNote` text with custom content.
 * @slot error - Replaces the `errorNote` text with custom content.
 *
 * @fires {CustomEvent<{ checked: boolean; name: string; value: string }>} onRadioGroupChange - Fired when the user changes the group's selection: a click, Space or Enter on a radio, or an arrow key. `e.detail` is taken from the newly checked radio (`checked` is true). Not fired when `isChecked` is set directly.
 */
export class ALRadioGroup extends ALElement {
  static el = 'al-radio-group';

  /**
   * Lets al-radio recognise its owning group by class, whatever tag the group is registered under.
   * @internal
   */
  static readonly isRadioGroup = true;

  private elementMap = register({
    elements: [
      [ALFieldNote.el, ALFieldNote],
      [ALRadio.el, ALRadio],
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
   * Whether the group shows the error treatment. Pair it with an `errorNote`.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Whether the whole group is disabled. Passed to every radio when the group first renders.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Whether an answer is required. Passed to every radio (as `required` on its input) when the
   * group first renders.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /**
   * Whether the legend is visually hidden, for when the surrounding UI already asks the question.
   * It stays the group's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLegend: boolean;

  /**
   * How the radios are laid out: `column` (the default) stacks them, `row` lays them out inline,
   * wrapping when they run out of room.
   *
   * This does NOT re-introduce a hand-rolled arrangement prop. The group
   * already renders an `<al-layout>` around its slotted items; this
   * parameterises THAT layout rather than styling the items here, so
   * `<al-layout>` remains the single arrangement primitive. The row form is
   * a documented variant of the group in the design library (Radio Group
   * example, "Horizontal" column), which is why it earns a prop instead of
   * being left to each consumer to compose.
   */
  @property()
  accessor direction: 'row' | 'column';

  /**
   * The question, rendered as the `<legend>` that names the group. Always set it; use
   * `hideLegend` to hide it visually.
   */
  @property()
  accessor label: string;

  /**
   * Error text shown below the radios (with the `error` slot as an alternative). Pair it with `isError`.
   */
  @property()
  accessor errorNote: string;

  /**
   * Helper text shown below the radios; the legend references it with `aria-describedby`.
   */
  @property()
  accessor fieldNote: string;

  /**
   * An id for the group. A unique one is generated when omitted.
   */
  @property()
  accessor fieldId: string;

  /**
   * The id given to the field note, which the legend references with `aria-describedby`.
   * Generated when a `fieldNote` is set; it is not a reference to an element of yours.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * The currently checked radio in the radio group
   * @internal
   */
  @state()
  accessor checkedItem: ALRadio;

  /**
   * The elements assigned to the default slot.
   */
  @queryAssignedElements({ flatten: true, slot: '' })
  private accessor radioItems: Array<ALRadio>;

  /**
   * The group's radios, in order: the slotted al-radio elements, including radios nested one
   * level down in a wrapper (the slot documentation used to say to wrap them in an `<al-layout>`,
   * which left the group with no radios to manage).
   * @internal
   */
  get radios(): ALRadio[] {
    const tag = this.elementMap.get(ALRadio.el);
    const isRadio = (el: Element) => el instanceof ALRadio || el.localName === tag || el.localName === ALRadio.el;
    const out: ALRadio[] = [];
    for (const el of this.radioItems ?? []) {
      if (isRadio(el)) {
        out.push(el as ALRadio);
      } else {
        out.push(...(Array.from(el.querySelectorAll('*')).filter(isRadio) as ALRadio[]));
      }
    }
    return out;
  }

  /**
   * Initialize functions
   */
  constructor() {
    super();
    /**
     * Observe changes to the selected state of radio items and update the radio
     */
    this.addEventListener('onRadioChange', (e: CustomEvent) => this.handleOnRadioChange(e.target as ALRadio));
  }

  /**
   * Connected callback
   * 1. Dynamically sets the fieldId and ariaDescribedBy for A11y
   */
  connectedCallback() {
    super.connectedCallback();
    /* 1 */
    this.fieldId = this.fieldId || nanoid();
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
  }

  /**
   * First updated lifecycle
   * 1. If isRequired is true, set isRequired on all the radio items
   * 2. If isDisabled is true, set isDisabled on all the radio items
   * 3. Pick up an initially checked radio and give the group its single tab stop
   */
  firstUpdated() {
    this.radios.forEach((radioItems) => {
      /* 1 */
      if (this.isRequired) {
        radioItems.isRequired = this.isRequired;
      }
      /* 2 */
      if (this.isDisabled) {
        radioItems.isDisabled = this.isDisabled;
      }
    });
    this.syncTabStops(); /* 3 */
  }

  /**
   * Keep the radios in step when the slotted options change.
   */
  private handleSlotChange() {
    this.syncTabStops();
  }

  /**
   * Make the group a single tab stop — the checked radio, else the first enabled one — and record
   * the checked radio. Each radio's input sits in its own shadow root, where the browser's
   * one-tab-stop-per-group rule cannot reach, so without this Tab visited every radio (while the
   * group's documentation already promised one tab stop). Radios call this when their checked or
   * disabled state changes.
   * @internal
   */
  syncTabStops() {
    const radios = this.radios;
    radios.forEach((radio) => {
      radio._group = this;
    });
    const checked = radios.find((radio) => radio.isChecked);
    this.checkedItem = checked;
    const stop = (checked && !checked.isDisabled ? checked : undefined) ?? radios.find((radio) => !radio.isDisabled);
    radios.forEach((radio) => {
      radio._isTabStop = radio === stop;
    });
  }

  /**
   * When a radio becomes checked by the user (its `onRadioChange`):
   * 1. Uncheck every other radio of the group
   * 2. Store the newly checked item on the group's state and move the tab stop to it
   * 3. Fire `onRadioGroupChange` when the selection actually changed. It used to fire only for
   *    the arrow keys, so a click changed the answer without the documented group event.
   * @internal
   */
  handleOnRadioChange(item: ALRadio) {
    if (!item) {
      return;
    }
    const previous = this.checkedItem;
    /* 1 */
    for (const radio of this.radios) {
      if (radio !== item && radio.isChecked) {
        radio.isChecked = false;
      }
    }
    /* 2 */
    this.checkedItem = item;
    this.syncTabStops();
    /* 3 */
    if (previous !== item) {
      this.dispatch({
        eventName: 'onRadioGroupChange',
        detailObj: {
          checked: item.isChecked,
          name: item.name,
          value: item.value
        }
      });
    }
  }

  /**
   * Check the radio before or after `fromItem` (skipping disabled radios, wrapping at both ends)
   * and focus it. The newly checked radio fires `onRadioChange`, which this group turns into
   * `onRadioGroupChange` through handleOnRadioChange.
   * @param fromItem - The radio the move starts from (the focused or checked one)
   * @param isPrevious - Whether to move to the previous radio (true) or the next one (false)
   * 1. Get the index of the radio the move starts from
   * 2. Calculate the total number of radio's in the list
   * 4. Calculate the index of the new radio based on the 'isPrevious' flag
   * 5. Handle boundary conditions by looping to the other end if necessary
   * 6. Find the next valid radio that is not disabled
   * 7. Handle boundary conditions again if necessary
   * 8. Check the new radio and move focus to it
   * @internal
   */
  setCheckedAdjacentItem(fromItem: ALRadio, isPrevious: boolean) {
    const radios = this.radios;
    if (!radios.length) {
      return;
    }
    const activeIndex = radios.indexOf(fromItem); /* 1 */
    const radioListLength = radios.length - 1; /* 2 */
    let newIndex = isPrevious ? activeIndex - 1 : activeIndex + 1; /* 4 */
    /* 5 */
    if (newIndex < 0) {
      newIndex = radioListLength;
    } else if (newIndex > radioListLength) {
      newIndex = 0;
    }
    /*
     * 6. Bounded, because the unbounded form hung the browser.
     *
     * This walked until it found an enabled item, which never terminates when
     * EVERY item is disabled — an arrow key on such a group span-locked the tab.
     * The wrap in step 7 is what makes it infinite rather than merely wrong:
     * the index keeps cycling instead of running off the end.
     *
     * One full pass is enough to prove there is nothing to land on. The
     * `<= radioListLength` bound (not `<`) matches step 5's wrap, which treats
     * `radioListLength` as a valid index rather than the length.
     */
    let stepsRemaining = radioListLength + 1;
    while (radios[newIndex].isDisabled && stepsRemaining > 0) {
      newIndex = isPrevious ? newIndex - 1 : newIndex + 1;
      stepsRemaining -= 1;
      /* 7 */
      if (newIndex < 0) {
        newIndex = radioListLength;
      } else if (newIndex > radioListLength) {
        newIndex = 0;
      }
    }
    /*
     * Every item disabled: there is no legal target, so leave selection and
     * focus exactly where they are.
     */
    if (radios[newIndex].isDisabled) return;
    /* 8 */
    const next = radios[newIndex];
    if (!next.isChecked) {
      next.toggleChecked();
    }
    next.focusInput();
  }

  /**
   * Handle on keydown events
   * 1. Start from the focused radio (the event target), falling back to the checked one
   * 2. If arrow left or arrow up is pressed, set previous radio as checked
   * 3. If arrow right or arrow down is pressed, set next radio as checked
   * The arrows are prevented from scrolling the page. Enter is the radio's own (it checks an
   * unchecked radio); handling it here as well used to UNcheck the radio Enter had just checked.
   * @internal
   */
  handleOnKeydown(e: KeyboardEvent) {
    /* 1 */
    const radios = this.radios;
    const target = radios.includes(e.target as ALRadio) ? (e.target as ALRadio) : this.checkedItem ?? radios[0];
    if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
      e.preventDefault();
      this.setCheckedAdjacentItem(target, true); /* 2 */
    } else if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
      e.preventDefault();
      this.setCheckedAdjacentItem(target, false); /* 3 */
    }
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-radio-group', {
      'al-is-error': this.isError === true,
      'al-is-disabled': this.isDisabled === true,
      'al-has-hidden-legend': this.hideLegend
    });

    return html`
      <fieldset class="${componentClassNames}" @keydown=${this.handleOnKeydown}>
        ${this.label && html` <legend class="al-c-radio-group__legend" aria-describedby="${this.ariaDescribedBy}">${this.label}</legend> `}
        <${this.layoutEl}
          direction=${ifDefined(this.direction)}
          gap=${this.direction === 'row' ? 'md' : 'none'}
          ?wrap=${this.direction === 'row'}
        >
          <slot @slotchange=${this.handleSlotChange}></slot>
        </${this.layoutEl}>
        ${(this.fieldNote || this.slotNotEmpty('field-note')) &&
        html`
          <slot name="field-note">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
          </slot>
        `}
        ${(this.errorNote || this.slotNotEmpty('error')) &&
        html`
          <slot name="error">
            <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true}> ${this.errorNote} </${this.fieldNoteEl}>
          </slot>
        `}
      </fieldset>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALRadioGroup.el) === undefined) {
  customElements.define(ALRadioGroup.el, ALRadioGroup);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-radio-group': ALRadioGroup;
  }
}
