import { html, unsafeCSS } from 'lit';
import { property, queryAssignedElements } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import { ALStepperItem } from '../stepper-item/stepper-item';
import styles from './stepper.scss';

/**
 * A read-only progress indicator for an ordered, multi-step task — checkout,
 * onboarding, a setup wizard. It shows every step with its number, which steps
 * are complete and which one is current.
 *
 * Put one `<al-stepper-item>` per step in the default slot, in order. The
 * stepper numbers them (1, 2, 3 …), hides the connector after the last one and
 * applies its orientation to every item; steps added or removed later are
 * renumbered. YOU drive progress: as the user advances, set `isComplete` on
 * finished steps and `isActive` on the current one (it gets
 * `aria-current="step"`).
 *
 * It is display-only: it fires no events and its steps are not clickable or
 * focusable, so put the Back / Next controls (`<al-button>`) in your own
 * layout. Renders a `<ul role="list">` of steps.
 *
 * Do not use it for: switching between peer views (use `<al-tabs>`); progress
 * of a single operation (use `<al-progress>`); showing where a page sits in a
 * hierarchy (use `<al-breadcrumbs>`); paging through results (use `<al-pagination>`).
 *
 * @summary Read-only progress through the ordered steps of a task.
 *
 * @slot - The `<al-stepper-item>` elements, one per step, in order.
 */
export class ALStepper extends ALElement {
  static el = 'al-stepper';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Orientation of the whole stepper; it is pushed to every `<al-stepper-item>`.
   * Unset (the default) lays the steps out in a row with the labels under
   * the numbers.
   * - **vertical** stacks the steps in a column, labels beside the numbers
   */
  @property()
  accessor variant: 'vertical';

  /**
   * The slotted `<al-stepper-item>` elements.
   * @internal
   */
  @queryAssignedElements({ flatten: true })
  accessor stepperItems: Array<ALStepperItem>;

  constructor() {
    super();
    this.handleOnSlotChange = this.handleOnSlotChange.bind(this);
  }

  /**
   * Updated lifecycle
   * 1. Apply the orientation to the items (also when it changes back from vertical)
   * 2. Set the step number and last-step flag on each item
   */
  updated(changedProperties: Map<string, unknown>) {
    this.setVerticalItems(changedProperties.get('variant') === 'vertical'); /* 1 */
    this.setStepNumber(); /* 2 */
  }

  /**
   * Steps were added, removed or reordered: renumber and re-apply the orientation.
   * @internal
   */
  handleOnSlotChange() {
    this.setVerticalItems(false);
    this.setStepNumber();
  }

  /**
   * Set step number
   * 1. Number every item from 1 in slot order
   * 2. Flag the last item so it hides its connector
   * @internal
   */
  setStepNumber() {
    const items = this.items();
    items.forEach((item: ALStepperItem, idx: number) => {
      item.stepNumber = idx + 1; /* 1 */
      item.isLast = idx === items.length - 1; /* 2 */
    });
  }

  /**
   * Set vertical items
   * 1. A vertical stepper makes every item vertical
   * 2. When the stepper stops being vertical, its items go back to the row layout
   * @internal
   */
  setVerticalItems(wasVertical = false) {
    const items = this.items();
    if (this.variant === 'vertical') {
      items.forEach((item: ALStepperItem) => {
        item.variant = 'vertical'; /* 1 */
      });
    } else if (wasVertical) {
      items.forEach((item: ALStepperItem) => {
        item.variant = undefined; /* 2 */
      });
    }
  }

  /** Only the stepper items among the slotted elements. */
  private items(): ALStepperItem[] {
    return ((this.stepperItems || []) as Element[]).filter(
      (item): item is ALStepperItem => item instanceof ALStepperItem || /^al-stepper-item(-|$)/.test(item.localName)
    );
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-stepper', {
      'al-c-stepper--vertical': this.variant === 'vertical'
    });

    return html`
      <ul role="list" class="${componentClassNames}">
        <slot @slotchange=${this.handleOnSlotChange}></slot>
      </ul>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALStepper.el) === undefined) {
  customElements.define(ALStepper.el, ALStepper);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-stepper': ALStepper;
  }
}
