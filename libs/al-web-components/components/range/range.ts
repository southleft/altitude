import { TemplateResult, unsafeCSS } from 'lit';
import { property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALFieldNote } from '../field-note/field-note';
import styles from './range.scss';
const LOWER_RANGE = 'LOWERRANGE';
const UPPER_RANGE = 'UPPERRANGE';

/**
 * A slider for picking a number in a range (`min` to `max`, in `step`s), or,
 * with `behavior="range"`, a pair of thumbs for picking a lower and an upper
 * bound (a price or date span). It can show the value in a tooltip above the
 * thumb (`hasTooltip`) and a number field to type it (`hasOutput`).
 *
 * Use it when an approximate value along a continuum is easier to drag to than
 * to type: a volume, a threshold, a price band for a filter.
 *
 * Do not use it when the exact number matters or the range is large (use
 * `al-input` with `type="number"`, or `al-input-stepper` for small
 * increments), for a choice between a few named options (use
 * `al-radio-group`), or to display progress (use `al-progress`).
 *
 * Keyboard: the native slider keys (arrows step by `step`, Page Up/Down and
 * Home/End). In dual mode each thumb is its own slider.
 *
 * Accessibility: the single slider is named by `label` through a real
 * `<label for>` (or "Range" when there is no label) and described by the field
 * note; in dual mode the thumbs are named "<label> minimum" and
 * "<label> maximum". Known limitation: dual mode stacks two 4px-tall range
 * inputs on one track, so once the selected span is narrower than the track
 * axe's target-size check (WCAG 2.5.8) fails on them; prefer single mode, or
 * two single sliders, where that matters.
 *
 * @summary A single-value or dual-thumb slider with optional value tooltip and number field.
 *
 * @slot field-note - Helper text replacing the fieldNote property.
 * @slot error - Error text replacing the errorNote property.
 * @slot label - Replaces the visible label text (`label`). A slotted label cannot be tied to the input with `for`, so keep `label` set for the accessible name or the slider is named "Range".
 * @slot before - Replaces the `min` value shown before the track.
 * @slot after - Replaces the `max` value shown after the track.
 *
 * @fires {CustomEvent<{ value?: number; minValue?: number; maxValue?: number; minSelected?: number; maxSelected?: number }>} onRangeDrag - Fired once the value settles: debounced, 300ms after the last movement of a thumb (or typing in the number field). Single mode sends `{ value }`; dual mode (`behavior="range"`) sends `{ minValue, maxValue }` (the current lower and upper values) plus the initial `minSelected` and `maxSelected`.
 * @fires {CustomEvent<{ value: number }>} onRangeOutputValueChange - Fired on every keystroke in a number field (`hasOutput`), with the typed number as `e.detail.value` (before it is clamped to `min`/`max` or snapped to `step`).
 *
 * @cssproperty --al-range-thumb-size - Diameter of the thumb. Defaults to `var(--al-semantic-space)` (16px).
 * @cssproperty --al-range-track-height - Height of the track. Defaults to `0.25rem`.
 */
export class ALRange extends ALElement {
  static el = 'al-range';

  private elementMap = register({
    elements: [[ALFieldNote.el, ALFieldNote]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));

  // Holds the reference for clearing the timeout
  private clearSetTimeout: ReturnType<typeof setTimeout>;
  private canAllowDispatch = false;

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Whether the label is visually hidden. It stays the slider's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * Whether the slider shows the error treatment. In single mode the error note only shows while
   * this is set.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * Whether the slider (both thumbs and any number field) is disabled.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * A unit appended to the value in the thumb tooltip (`hasTooltip`), such as `%` or ` kg`.
   * Single mode only. (It is the thumb, or handle, label's unit, not an event handler.)
   */
  @property({ type: String })
  accessor handleLabelUnit: string;

  /**
   * The lowest selectable value. Defaults to 0.
   */
  @property({ type: Number })
  accessor min = 0;

  /**
   * Dual mode: the starting lower value, read on the first render (ignored when outside
   * `min`..`max`). The live lower value is `lowerRangeValue`.
   */
  @property({ type: Number })
  accessor minSelected: number;

  /**
   * The highest selectable value. Defaults to 100.
   */
  @property({ type: Number })
  accessor max = 100;

  /**
   * Dual mode: the starting upper value, read on the first render (ignored when outside
   * `min`..`max`). The live upper value is `upperRangeValue`.
   */
  @property({ type: Number })
  accessor maxSelected: number;

  /**
   * The increment the value moves in. Defaults to 1.
   */
  @property({ type: Number })
  accessor step = 1;

  /**
   * Whether to show a number field beside the slider (two in dual mode) for typing the value.
   */
  @property({ type: Boolean })
  accessor hasOutput: boolean;

  /**
   * Single mode: the current value. Defaults to `min`; updates as the user drags or types.
   */
  @property({ type: Number })
  accessor value: number;

  /**
   * Dual mode: the current lower value. Set from `minSelected` (or `min`) on the first render and
   * updated as the user moves the lower thumb.
   */
  @property({ type: Number })
  accessor lowerRangeValue: number;

  /**
   * Dual mode: the current upper value. Set from `maxSelected` (or `max`) on the first render and
   * updated as the user moves the upper thumb.
   */
  @property({ type: Number })
  accessor upperRangeValue: number;

  /**
   * The visible label, tied to the single slider with `<label for>` (and the prefix of the thumb
   * names in dual mode). Without it the slider is named "Range".
   */
  @property()
  accessor label: string;

  /**
   * Helper text shown below the slider; the single slider references it with `aria-describedby`.
   */
  @property()
  accessor fieldNote: string;

  /**
   * Error text shown below the slider (with the `error` slot as an alternative). In single mode it
   * shows only while `isError` is set.
   */
  @property()
  accessor errorNote: string;

  /**
   * The id given to the field note, which the single slider references with `aria-describedby`.
   * Generated when a `fieldNote` is set; it is not a reference to an element of yours.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * The id of the single slider's input, which its `<label>` points at. A unique id is generated
   * when omitted.
   */
  @property()
  accessor fieldId: string;

  /**
   * The `name` of the single slider's `<input type="range">`.
   * - Previously hardcoded to `"range"`, which silently overrode whatever the
   *   consumer submitted the field as.
   */
  @property()
  accessor name: string;

  /**
   * A11y — the accessible name for the slider.
   *
   * Returns `undefined` when a real `<label for>` (or slotted label) already
   * names the input, so the consumer's label wins. The component used to
   * hardcode `aria-label="range"`, which overrode it. Only when there is no
   * label at all does this fall back to a generic name, so the input is never
   * nameless (axe `label`).
   * @internal
   */
  get accessibleName(): string | undefined {
    // `this.label` renders the fallback `<label for>` in the shadow root, so
    // the association is real and aria-label must not shadow it. A *slotted*
    // label lives in the light DOM and `for` cannot cross the shadow boundary,
    // so there the input would otherwise have no name at all.
    if (this.label) return undefined;
    return 'Range';
  }

  /**
   * Whether to show the current value in a tooltip above the thumb (single mode).
   */
  @property({ type: Boolean })
  accessor hasTooltip: boolean;

  /**
   * Set to `range` for a dual-thumb slider that selects a lower and an upper value
   * (`lowerRangeValue`, `upperRangeValue`); omit it for a single-value slider (`value`).
   */
  @property()
  accessor behavior: 'range';

  /**
   * Queries the default range
   * @internal
   */
  @query('.al-c-range__input')
  accessor defaultRange: HTMLInputElement;

  /**
   * Queries the lower range/lower input of range
   * @internal
   */
  @query('.al-c-range__input-one')
  accessor lowerRange: HTMLInputElement;

  /**
   * Queries the upper range/upper input of range
   * @internal
   */
  @query('.al-c-range__input-two')
  accessor upperRange: HTMLInputElement;

  /**
   * Queries the container for the label of the lower range in the range
   * @internal
   */
  @query('.al-c-range__input-one-label-container')
  accessor lowerRangeLabelContainer: HTMLElement;

  /**
   * Queries the container for the label of the upper range in the range
   * @internal
   */
  @query('.al-c-range__input-two-label-container')
  accessor upperRangeLabelContainer: HTMLElement;

  /**
   * Queries the element for the range color in the range
   * @internal
   */
  @query('.al-c-range__input-color')
  accessor rangeColor: HTMLElement;

  /**
   * Queries the wrapper for the tooltip associated with the range
   * @internal
   */
  @query('.al-c-range__tooltip-wrapper')
  accessor defaultLabelWrapper: HTMLElement;

  /**
   * Represents the result as a string
   * @internal
   */
  @state()
  accessor result: string;

  /**
   * Represents the output value as a number
   * @internal
   */
  @state()
  accessor outputValue: number;

  /**
   * Represents the output value of the lower range as a number for a range
   * @internal
   */
  @state()
  accessor outputValueLowerRange: number;

  /**
   * Represents the output value of the upper range as a number for a range
   * @internal
   */
  @state()
  accessor outputValueUpperRange: number;

  constructor() {
    super();
    this.updateValue = this.updateValue.bind(this);
    this.syncOutFieldToRangeField = this.syncOutFieldToRangeField.bind(this);
    this.syncOutFieldToLowerRange = this.syncOutFieldToLowerRange.bind(this);
    this.syncOutFieldToUpperRange = this.syncOutFieldToUpperRange.bind(this);
    this.upperRangeOnInput = this.upperRangeOnInput.bind(this);
    this.lowerRangeOnInput = this.lowerRangeOnInput.bind(this);
    this.toggleZIndexonLowerRange = this.toggleZIndexonLowerRange.bind(this);
    // This line used to assign the UPPER handler to `toggleZIndexonLowerRange`, so a mouseup on the
    // lower thumb ran the upper thumb's z-index logic, and the overwritten name showed up as a stray
    // public field in the manifest.
    this.toggleZIndexonUppserRange = this.toggleZIndexonUppserRange.bind(this);
  }

  firstUpdated() {
    if (this.behavior !== 'range') {
      if (this.value === undefined) {
        this.value = this.min;
      }
      this.outputValue = this.value;
      this.setPercentageLabel(); /* 1 */
    } else {
      this.outputValueLowerRange = this.minSelected ? this.minSelected : this.min;
      this.outputValueUpperRange = this.maxSelected ? this.maxSelected : this.max;
      this.lowerRangeValue = this.minSelected ? this.minSelected : this.min;
      this.upperRangeValue = this.maxSelected ? this.maxSelected : this.max;
      this.handleRangeRange(this.lowerRangeValue, this.minSelected, LOWER_RANGE);
      this.handleRangeRange(this.upperRangeValue, this.maxSelected, UPPER_RANGE);
      this.doubleRange();
    }
  }

  /**
   * function to sets the background style of default ranges when it is dragged
   * @internal
   */
  generateLinearGradient(value1: number, value2: number) {
    return `linear-gradient(var(--rtlGradientToRight, to right), var(--al-semantic-color-background-primary) 0%, var(--al-semantic-color-background-primary)
    ${value1}%, var(--al-semantic-color-background-strong)
    ${value2}%, var(--al-semantic-color-background-strong) 100%)`;
  }

  /**
   *
   * called when range-range is used. This function sets the position of  min and maxselected and
     handles styling for labels.
   * @internal
   */
  handleRangeRange(value: number, min_max_selected: number, rangeType: string) {
    let val = value; /* 2 */
    /**
   *
   * if minselected and maxselected values lies within the range of range, then assign the corresponding
    values to the values of range-range.
    If it does not lie within the range, then leave the range values to the min and max values itself.
   */
    if (min_max_selected && min_max_selected >= this.min && min_max_selected <= this.max) {
      if (rangeType === LOWER_RANGE) {
        this.lowerRangeValue = min_max_selected;
      } else {
        this.upperRangeValue = min_max_selected;
      }
      val = min_max_selected;
    } else {
      if (rangeType === LOWER_RANGE) {
        this.lowerRangeValue = this.min;
      } else {
        this.upperRangeValue = this.max;
      }
    }
    const percentage = this.calculatePercentage(val);

    if (rangeType === LOWER_RANGE) {
      // @ts-ignore
      this.lowerRangeLabelContainer.style.insetInlineStart = `calc(${percentage + 0.3}% + (${10 - percentage * 0.2}px))`; /* 6 */
    } else {
      // @ts-ignore
      this.upperRangeLabelContainer.style.insetInlineStart = `calc(${percentage - 0.3}% + (${10 - percentage * 0.2}px))`; /* 6 */
    }
  }

  /**
   * function to set the position of labels when they become equal and handle z-index when they become equal.
   * @internal
   */
  checkEquality(rangeType: string) {
    const lowerVal = this.lowerRangeValue;
    const upperVal: number = this.upperRangeValue;

    if (lowerVal === upperVal) {
      if (rangeType === UPPER_RANGE && !this.upperRange.classList.contains('al-c-range__input-upper-active-thumb')) {
        const percentage = this.calculatePercentage(this.upperRangeValue);
        this.upperRange.classList.add('al-c-range__input-upper-active-thumb');
        // @ts-ignore
        this.upperRangeLabelContainer.style.insetInlineStart = `calc(${percentage + 0.3}% + (${10 - percentage * 0.2}px))`;
      } else if (rangeType === LOWER_RANGE && !this.lowerRange.classList.contains('al-c-range__input-lower-active-thumb')) {
        const percentage = this.calculatePercentage(this.lowerRangeValue);
        this.lowerRange.classList.add('al-c-range__input-lower-active-thumb');
        // @ts-ignore
        this.lowerRangeLabelContainer.style.insetInlineStart = `calc(${percentage - 0.3}% + (${10 - percentage * 0.2}px))`; /* 6 */
      }
    } else if (lowerVal !== upperVal) {
      if (rangeType === UPPER_RANGE && this.upperRange.classList.contains('al-c-range__input-upper-active-thumb')) {
        this.upperRange.classList.remove('al-c-range__input-upper-active-thumb');
      } else if (rangeType === LOWER_RANGE && this.lowerRange.classList.contains('al-c-range__input-lower-active-thumb')) {
        this.lowerRange.classList.remove('al-c-range__input-lower-active-thumb');
      }
    }
  }

  /**
   * called when upper range  oninput event occurs
   * i.e when the element gets user input
   * @internal
   */
  upperRangeOnInput(e: Event) {
    this.upperRangeLabelContainer.style.zIndex = 'var(--al-semantic-z-index-raised-stronger)';
    this.upperRangeValue = Number((e.target as HTMLInputElement).value !== '' ? (e.target as HTMLInputElement).value : '0');
    const percentage = this.calculatePercentage(+this.upperRangeValue);
    this.setUpperPercentageRangeLabel(percentage);
    this.checkEquality(UPPER_RANGE);

    this.outputValueUpperRange = this.upperRangeValue;

    if (this.canAllowDispatch) {
      this.emitSlideEvent({
        minValue: this.lowerRangeValue,
        maxValue: this.upperRangeValue,
        minSelected: this.minSelected,
        maxSelected: this.maxSelected
      });
    }
  }

  /**
   * sets the position of upper range label corresponding to value and add style to ranges correspondingly.
   * @internal
   */
  setUpperPercentageRangeLabel(newVal: number) {
    const upperVal = this.upperRangeValue;
    const lowerVal = this.lowerRangeValue;

    if (upperVal < lowerVal) {
      this.upperRangeValue = lowerVal; //Here we are resetting upper range to minimum/equal value
      this.canAllowDispatch = false;

      // TODO: explore fix for larger than 3 digits
    } else if (lowerVal !== upperVal) {
      // @ts-ignore
      this.upperRangeLabelContainer.style.insetInlineStart = `calc(${newVal - 0.3}% + (${10 - newVal * 0.2}px))`; /* 6 */
      this.canAllowDispatch = true;
    }
    if (this.rangeColor) {
      // @ts-ignore
      const upperInitialValue = this.upperRange.max;

      this.rangeColor.style.marginInlineEnd =
        ((+upperInitialValue - this.upperRangeValue) / (+this.upperRange.max - +this.lowerRange.min)) * 100 + '%'; /* 5 */
      this.rangeColor.style.width =
        ((this.upperRangeValue - this.lowerRangeValue) / (+this.upperRange.max - +this.lowerRange.min)) * 100 + '%'; /* 5 */
    }
  }

  /**
   * sets the position of lower range label corresponding to value and add style to ranges correspondingly.
   * @internal
   */
  setLowerPercentageRangeLabel(newVal: number) {
    const upperVal = this.upperRangeValue;
    const lowerVal = this.lowerRangeValue;
    if (lowerVal > upperVal) {
      this.lowerRangeValue = upperVal; //Here we are resetting lower range to maximum/equal value
      this.canAllowDispatch = false;
    } else if (lowerVal !== upperVal) {
      // @ts-ignore
      this.lowerRangeLabelContainer.style.insetInlineStart = `calc(${newVal + 0.3}% + (${10 - newVal * 0.2}px))`; /* 6 */
      this.canAllowDispatch = true;
    }
    if (this.rangeColor) {
      // @ts-ignore
      const lowerInitialValue = this.lowerRange.min;

      this.rangeColor.style.marginInlineStart =
        ((this.lowerRangeValue - +lowerInitialValue) / (+this.upperRange.max - +this.lowerRange.min)) * 100 + '%'; /* 5 */
      this.rangeColor.style.width =
        ((this.upperRangeValue - this.lowerRangeValue) / (+this.upperRange.max - +this.lowerRange.min)) * 100 + '%'; /* 5 */
    }
  }

  /**
   * called when user drags the lower range of range (the left-side range)
   * @internal
   */
  lowerRangeOnInput(evt: Event) {
    this.lowerRangeLabelContainer.style.zIndex = 'var(--al-semantic-z-index-raised-stronger)';
    this.lowerRangeValue = Number((evt.target as HTMLInputElement).value !== '' ? (evt.target as HTMLInputElement).value : '0');

    const lowerVal = this.lowerRangeValue;

    const percentage = this.calculatePercentage(lowerVal);
    this.setLowerPercentageRangeLabel(percentage);
    this.checkEquality(LOWER_RANGE);
    this.outputValueLowerRange = this.lowerRangeValue;
    if (this.canAllowDispatch) {
      this.emitSlideEvent({
        minValue: this.lowerRangeValue,
        maxValue: this.upperRangeValue,
        minSelected: this.minSelected,
        maxSelected: this.maxSelected
      });
    }
  }

  /**
   * function that dispatch event for ranges
   * @internal
   */
  emitSlideEvent(detailObj: { minValue?: number; maxValue?: number; minSelected?: number; maxSelected?: number; value?: number }) {
    if (this.clearSetTimeout) {
      clearTimeout(this.clearSetTimeout);
    }
    this.clearSetTimeout = setTimeout(() => {
      clearTimeout(this.clearSetTimeout);
      this.dispatch({
        eventName: 'onRangeDrag',
        detailObj
      });
    }, 300);
  }

  /**
   * Dispatch onRangeOutputValueChange with the typed number.
   * @internal
   */
  emitOutputFieldEvent(value: number) {
    this.dispatch({ eventName: 'onRangeOutputValueChange', detailObj: { value } });
  }

  /**
   * Set the default / on load configuration for range-ranges
   * @internal
   */
  async doubleRange() {
    const lowerRange: HTMLInputElement = this.lowerRange; /* 1 */
    const upperRange: HTMLInputElement = this.upperRange; /* 1 */
    if (this.minSelected && this.maxSelected) {
      const upperInitialValue = upperRange.max;
      const lowerInitialValue = lowerRange.min;
      this.rangeColor.style.marginInlineEnd =
        ((+upperInitialValue - this.upperRangeValue) / (+upperRange.max - +lowerRange.min)) * 100 + '%'; /* 5 */
      this.rangeColor.style.width = ((this.upperRangeValue - this.lowerRangeValue) / (+upperRange.max - +lowerRange.min)) * 100 + '%'; /* 5 */
      this.rangeColor.style.marginInlineStart =
        ((this.lowerRangeValue - +lowerInitialValue) / (+upperRange.max - +lowerRange.min)) * 100 + '%'; /* 5 */
    }
  }

  /**
   * called when mouseup event happens for lower range.
   * set the lower range label back to its original z-index and removes the z-index of lower-range
   * @internal
   */
  toggleZIndexonLowerRange() {
    if (!(this.upperRangeValue - this.lowerRangeValue <= 3)) {
      this.lowerRangeLabelContainer.style.zIndex = `var(--al-semantic-z-index-raised-stronger)`;
    }
    if (this.upperRangeValue !== this.lowerRangeValue) {
      if (this.lowerRange.classList.contains('al-c-range__input-lower-active-thumb')) {
        this.lowerRange.classList.remove('al-c-range__input-lower-active-thumb');
      }
    }
  }

  /**
   * called when mouseup event happens for upper range.
   * set the upper range label back to its original z-index and removes the z-index of upper-range
   * @internal
   */
  toggleZIndexonUppserRange() {
    if (!(this.upperRangeValue - this.lowerRangeValue <= 2)) {
      this.upperRangeLabelContainer.style.zIndex = `var(--al-semantic-z-index-raised-stronger)`;
    }
    if (this.upperRangeValue !== this.lowerRangeValue) {
      if (this.upperRange.classList.contains('al-c-range__input-upper-active-thumb')) {
        this.upperRange.classList.remove('al-c-range__input-upper-active-thumb');
      }
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.fieldId = this.fieldId || nanoid();
  }

  /**
   * Will update lifecycle method
   * - Give the field note an id the slider can reference. `ariaDescribedBy` was never generated
   *   here (al-radio and al-radio-group generate theirs), so unless the consumer invented an id the
   *   field note was not tied to the slider at all.
   */
  willUpdate(changedProperties: Map<PropertyKey, unknown>) {
    super.willUpdate(changedProperties);
    if (!this.ariaDescribedBy && (this.fieldNote || this.slotNotEmpty('field-note'))) {
      this.ariaDescribedBy = nanoid();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
  }

  /**
   * Alias of `value` with a capital V.
   * @deprecated Use `value`.
   * @internal
   */
  set Value(value: number) {
    const oldValue = this.value;

    this.value = value;
    this.requestUpdate('value', oldValue);
  }

  /**
   * Alias of `value` with a capital V.
   * @deprecated Use `value`.
   * @internal
   */
  get Value() {
    return this.value;
  }

  /**
   * called when default range becomed active i.e when user drags the range.
   * @internal
   */
  handleDefaulRangeChange(e: Event) {
    this.value = Number((e.target as HTMLInputElement).value !== '' ? (e.target as HTMLInputElement).value : '0');
    this.outputValue = this.value;
    this.updateValue();
  }

  /**
   * calculates percentage and update the value of range label ,sets its position and dispatch the value
   * @internal
   */
  updateValue() {
    const percentage = this.calculatePercentage(this.value);
    this.setPercentageLabel();
    this.defaultRange.style.background = this.generateLinearGradient(percentage, percentage);
    this.emitSlideEvent({ value: this.value });
  }

  /**
   * called when user sets the position of range using input-field. when the value is lesser than min , rest the value to min..and when it is greater than max, reset it to max
   * @internal
   */
  checkValue() {
    if (this.outputValue < this.min) {
      this.value = this.min;
    } else if (this.outputValue > this.max) {
      this.value = this.max;
    } else {
      if (this.step > 1) {
        this.calculateValueOnStep();
      } else {
        this.value = this.outputValue;
      }
    }
  }

  /**
   * function to update the range value when step value greater than one is given
   * @internal
   */
  calculateValueOnStep() {
    let currValue = this.min + this.step;
    let prevValue = this.min;
    while (this.outputValue > currValue) {
      prevValue = currValue;
      currValue = prevValue + this.step;
    }

    if (this.outputValue - prevValue < currValue - this.outputValue || this.outputValue - prevValue === currValue - this.outputValue) {
      this.value = prevValue;
    } else if (this.outputValue === 0) {
      this.value = this.min;
    } else {
      this.value = currValue;
    }
  }

  /**
   * update default range based on user-input from its corresponding input-field
   * @internal
   */
  syncOutFieldToRangeField(e: Event) {
    this.outputValue = +((e.target as HTMLInputElement).value !== '' ? (e.target as HTMLInputElement).value : '0');
    this.emitOutputFieldEvent(this.outputValue);
    this.checkValue();
    this.updateValue();
  }

  /**
   * update lower range (left-side-range) based on user-input from its corresponding input-field
   * @internal
   */
  syncOutFieldToLowerRange(e: Event) {
    if ((e.target as HTMLInputElement).value === '' || +(e.target as HTMLInputElement).value < this.min) {
      this.lowerRangeValue = this.min;
    } else if (+(e.target as HTMLInputElement).value > this.upperRangeValue || +(e.target as HTMLInputElement).value > this.max) {
      this.outputValueLowerRange = this.upperRangeValue;
      this.lowerRangeValue = this.upperRangeValue;
    } else {
      this.lowerRangeValue = +(e.target as HTMLInputElement).value;
    }
    const percentage = this.calculatePercentage(this.lowerRangeValue);
    this.setLowerPercentageRangeLabel(percentage);
    this.checkEquality(LOWER_RANGE);
    if (this.canAllowDispatch) {
      this.emitSlideEvent({
        minValue: this.lowerRangeValue,
        maxValue: this.upperRangeValue,
        minSelected: this.minSelected,
        maxSelected: this.maxSelected
      });
    }
    this.emitOutputFieldEvent(+(e.target as HTMLInputElement).value);
  }

  /**
   * update upper range (right-side-range) based on user-input from its corresponding input-field
   * @internal
   */
  syncOutFieldToUpperRange(e: Event) {
    if ((e.target as HTMLInputElement).value === '' || +(e.target as HTMLInputElement).value > this.max) {
      this.upperRangeValue = this.max;
    } else if (+(e.target as HTMLInputElement).value < this.lowerRangeValue || +(e.target as HTMLInputElement).value < this.min) {
      this.outputValueUpperRange = this.lowerRangeValue;
      this.upperRangeValue = this.lowerRangeValue;
    } else {
      this.upperRangeValue = +(e.target as HTMLInputElement).value;
    }
    const percentage = this.calculatePercentage(this.upperRangeValue);
    this.setUpperPercentageRangeLabel(percentage);
    this.checkEquality(UPPER_RANGE);
    if (this.canAllowDispatch) {
      this.emitSlideEvent({
        minValue: this.lowerRangeValue,
        maxValue: this.upperRangeValue,
        minSelected: this.minSelected,
        maxSelected: this.maxSelected
      });
    }
    this.emitOutputFieldEvent(+(e.target as HTMLInputElement).value);
  }

  /**
   * Dynamic styling on range as a percentage. sets the label value and sets the position of label
   * @internal
   */
  setPercentageLabel() {
    const percentage = this.calculatePercentage(this.value);
    if (this.defaultRange) this.defaultRange.style.background = this.generateLinearGradient(percentage, percentage);
    if (this.handleLabelUnit !== undefined) {
      this.result = this.value + this.handleLabelUnit;
    } else {
      this.result = `${this.value}`;
    }
    if (this.defaultLabelWrapper) {
      // @ts-ignore
      this.defaultLabelWrapper.style.insetInlineStart = `calc(${percentage + 0.3}% + (${10 - percentage * 0.24}px))`;
    }
  }

  /**
   * returns the percentage value.
   * @internal
   */
  calculatePercentage(value: number) {
    return ((value - this.min) * 100) / (this.max - this.min);
  }

  /**
   * returns the code of range
   * @internal
   */
  renderRangeRange() {
    return html`
      ${this.label || this.slotNotEmpty('label') ? html`<slot name="label"><label class="al-c-range__label">${this.label}</label></slot>` : html``}
      <div class="al-c-range__input-container">
        <slot name="before"> <span class="al-c-range-prefix-text">${this.min}</span></slot>
        <div class="al-c-range__input">
          <input
            class="al-c-range__input-one al-c-range__input-input"
            type="range"
            min=${ifDefined(this.min)}
            max=${ifDefined(this.max)}
            @input=${this.lowerRangeOnInput}
            .value=${live(`${this.lowerRangeValue}`)}
            step=${ifDefined(this.step)}
            aria-label=${this.label ? `${this.label} minimum` : 'Minimum'}
            ?disabled="${this.isDisabled}"
            @mouseup=${this.toggleZIndexonLowerRange}
          />
          <span class="al-c-range__input-color"></span>
          <input
            class="al-c-range__input-two al-c-range__input-input"
            type="range"
            min=${ifDefined(this.min)}
            max=${ifDefined(this.max)}
            @input=${(e: Event) => this.upperRangeOnInput(e)}
            .value=${live(`${this.upperRangeValue}`)}
            step=${ifDefined(this.step)}
            ?disabled="${this.isDisabled}"
            aria-label=${this.label ? `${this.label} maximum` : 'Maximum'}
            @mouseup=${this.toggleZIndexonUppserRange}
          />
          <div>
            <span class="al-c-range__input-one-label-container"><span class="al-c-range__input-one-label"> ${this.lowerRangeValue} </span></span>
            <span class="al-c-range__input-two-label-container"><span class="al-c-range__input-two-label"> ${this.upperRangeValue}</span></span>
          </div>
        </div>
        <slot name="after"> <span class="al-c-range-suffix-text">${this.max}</span></slot>
        ${this.hasOutput
          ? html`
              <div>
                <input
                  type="number"
                  min=${ifDefined(this.min)}
                  max=${ifDefined(this.max)}
                  step=${ifDefined(this.step)}
                  .value=${this.outputValueLowerRange}
                  class="al-c-range__output-range-one"
                  aria-label=${this.label ? `${this.label} minimum value` : 'Minimum value'}
                  @input=${this.syncOutFieldToLowerRange}
                  ?disabled="${this.isDisabled}"
                  ?data-disabled=${this.isDisabled}
                  ?data-invalid=${this.isError}
                />
                <div class="al-c-range__output-range-one-text">Min</div>
              </div>
            `
          : ''}
        ${this.hasOutput
          ? html`
              <div>
                <input
                  type="number"
                  min=${ifDefined(this.min)}
                  max=${ifDefined(this.max)}
                  step=${ifDefined(this.step)}
                  .value=${this.outputValueUpperRange}
                  class="al-c-range__output-range-two"
                  aria-label=${this.label ? `${this.label} maximum value` : 'Maximum value'}
                  @input=${this.syncOutFieldToUpperRange}
                  ?disabled="${this.isDisabled}"
                  ?data-disabled=${this.isDisabled}
                  ?data-invalid=${this.isError}
                />
                <div class="al-c-range__output-range-two-text">Max</div>
              </div>
            `
          : ''}
      </div>
      ${this.fieldNote || this.slotNotEmpty('field-note')
        ? html`
            <slot name="field-note">
              <${this.fieldNoteEl} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
            </slot>
          `
        : html``}
      ${this.errorNote || this.slotNotEmpty('error')
        ? html`
            <slot name="error">
              <${this.fieldNoteEl} ?isError=${true}> ${this.errorNote} </${this.fieldNoteEl}>
            </slot>
          `
        : html``}
    `;
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-range', {
      'al-c-range--range': this.behavior === 'range',
      'al-has-output': this.hasOutput,
      'al-is-disabled': this.isDisabled,
      'al-is-error': this.isError,
      'al-has-hidden-label': this.hideLabel,
      'al-has-tooltip': this.hasTooltip
    });

    /*
     * The field and error notes are NOT given `isDisabled`: a disabled range
     * dims its whole root once (range.scss), and a note that dimmed itself as
     * well rendered at 0.4 x 0.4 = 0.16. The dual-range branch never passed it.
     */
    return html`
      <div class="${componentClassNames}">
        ${this.behavior === 'range'
          ? this.renderRangeRange()
          : html`
              ${this.label || this.slotNotEmpty('label')
                ? html`<slot name="label"><label class="al-c-range__label" for="${this.fieldId}">${this.label}</label></slot>`
                : html``}
              <div class="al-c-range__output-container">
                <slot name="before"><span class="al-c-range-prefix-text">${this.min}</span></slot>
                <div class="al-c-range__tooltip-container">
                  ${this.hasTooltip
                    ? html` <span class="al-c-range__tooltip-wrapper"><output class="al-c-range__tooltip"> ${this.result} </output></span> `
                    : ''}
                  <input
                    ?disabled="${this.isDisabled}"
                    class="al-c-range__input"
                    type="range"
                    min=${ifDefined(this.min)}
                    max=${ifDefined(this.max)}
                    step=${ifDefined(this.step)}
                    .value=${live(`${this.value}`)}
                    @input=${(e: Event) => this.handleDefaulRangeChange(e)}
                    @change=${(e: Event) => this.handleDefaulRangeChange(e)}
                    id="${this.fieldId}"
                    name=${ifDefined(this.name)}
                    aria-label=${ifDefined(this.accessibleName)}
                    aria-describedby=${ifDefined(this.fieldNote || this.slotNotEmpty('field-note') ? this.ariaDescribedBy : undefined)}
                  />
                </div>
                <slot name="after"><span class="al-c-range-suffix-text">${this.max}</span></slot>
                ${this.hasOutput
                  ? html`
                      <input
                        min=${ifDefined(this.min)}
                        max=${ifDefined(this.max)}
                        type="number"
                        @input=${this.syncOutFieldToRangeField}
                        step=${ifDefined(this.step)}
                        .value=${this.outputValue}
                        class="al-c-range__output"
                        aria-label=${this.label ? `${this.label} value` : 'Value'}
                        ?disabled="${this.isDisabled}"
                        ?data-disabled=${this.isDisabled}
                        ?data-invalid=${this.isError}
                      />
                    `
                  : ''}
              </div>
              ${this.fieldNote || this.slotNotEmpty('field-note')
                ? html`
                    <slot name="field-note">
                      <${this.fieldNoteEl} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
                    </slot>
                  `
                : html``}
              ${(this.errorNote || this.slotNotEmpty('error')) && this.isError
                ? html`
                    <slot name="error">
                      <${this.fieldNoteEl} ?isError=${true}> ${this.errorNote} </${this.fieldNoteEl}>
                    </slot>
                  `
                : html``}
            `}
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALRange.el) === undefined) {
  customElements.define(ALRange.el, ALRange);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-range': ALRange;
  }
}
