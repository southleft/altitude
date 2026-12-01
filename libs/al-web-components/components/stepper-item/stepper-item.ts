import { TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALIconSuccess } from '../icon/icons/success';
import styles from './stepper-item.scss';

/**
 * One step of an `<al-stepper>`: a numbered circle, a connector line to the
 * next step, a label and an optional description. Use it only as a direct
 * child of `<al-stepper>`, which numbers the steps, flags the last one and sets
 * the orientation — do not set `stepNumber`, `isLast` or `variant` yourself
 * inside a stepper; they are overwritten.
 *
 * You set the step's progress: `isComplete` replaces the number with a check
 * mark; `isActive` highlights the current step and marks it
 * `aria-current="step"`. Leave both unset for a step that is still to come.
 * Completion is shown visually only — if screen-reader users need it, say it
 * in the label or description text.
 *
 * Not interactive: it renders no button or link and fires no events.
 *
 * @summary One numbered step of an al-stepper.
 *
 * @slot - The step label (short text, e.g. "Shipping").
 * @slot icon - Optional `<al-icon>` shown with the label (beside it in a row stepper, before the text in a vertical one).
 * @slot description - Optional supporting text shown under the label.
 */
export class ALStepperItem extends ALElement {
  static el = 'al-stepper-item';

  private elementMap = register({
    elements: [[ALIconSuccess.el, ALIconSuccess]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private iconCheckEl = unsafeStatic(this.elementMap.get(ALIconSuccess.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Orientation of the step. Set by the parent `<al-stepper>` from its own
   * `variant`; unset (the default) is the row layout with the label under the number.
   * - **vertical** puts the label beside the number and the connector below it
   */
  @property()
  accessor variant: 'vertical';

  /**
   * Marks this step as the current one: highlighted counter and
   * `aria-current="step"`. Set it on exactly one step at a time.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Marks this step as finished: the step number is replaced by a check mark
   * and the text is de-emphasised.
   */
  @property({ type: Boolean })
  accessor isComplete: boolean;

  /**
   * Hides the connector line after this step. Set automatically by the parent
   * `<al-stepper>` on its last item (and cleared on the others whenever steps
   * change); set it yourself only on a step rendered outside a stepper.
   */
  @property({ type: Boolean })
  accessor isLast: boolean;

  /**
   * The number shown in the step's circle (default `1`). Set automatically by
   * the parent `<al-stepper>` from the step's position (1, 2, 3 …), overwriting
   * any value you set; set it yourself only on a step rendered outside a stepper.
   */
  @property({ type: Number })
  accessor stepNumber: number = 1;

  /**
   * A11y — the role rendered on the internal `<li>`.
   *
   * `listitem` is only legal inside a `list`, and the owning `<ul role="list">`
   * lives in the *parent* component's shadow root. Rendered standalone the
   * hardcoded role has no required parent (axe `aria-required-parent`), while
   * dropping the role leaves a bare `<li>` outside a list (axe `listitem`).
   * `none` is the honest answer for an orphan; `hasAncestorRole` walks the
   * flattened tree, so the slot/shadow hop to the real `<ul>` is followed.
   * @internal
   */
  @state()
  accessor _listRole: 'listitem' | 'none' = 'none';

  /**
   * A11y — recompute the internal `<li>`'s role from the flattened tree.
   * Also runs once on the next frame, because the owning list component may
   * not have rendered its `<ul>` yet when this item first updates.
   */
  private syncListRole() {
    this._listRole = this.hasAncestorRole(['list', 'group'], ['ul', 'ol', 'menu']) ? 'listitem' : 'none';
  }

  async firstUpdated() {
    await this.updateComplete;
    requestAnimationFrame(() => this.syncListRole());
  }

  updated() {
    this.syncListRole();
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-stepper-item', {
      'al-c-stepper-item--vertical': this.variant === 'vertical',
      'al-is-active': this.isActive,
      'al-is-complete': this.isComplete,
      'al-is-last': this.isLast
    });

    return html`
      <li role=${this._listRole} class="${componentClassNames}" aria-current=${ifDefined(this.isActive ? 'step' : null)}>
        <div class="al-c-stepper-item__step">
          <div class="al-c-stepper-item__counter">
            ${this.isComplete ? html`<${this.iconCheckEl}></${this.iconCheckEl}>` : html` ${this.stepNumber} `}
          </div>
          <hr class="al-c-stepper-item__hr" />
        </div>
        <div class="al-c-stepper-item__content">
          ${this.variant === 'vertical' && this.slotNotEmpty('icon')
            ? html`
                <div class="al-c-stepper-item__icon">
                  <slot name="icon"></slot>
                </div>
              `
            : html``}
          <div class="al-c-stepper-item__body">
            <div class="al-c-stepper-item__title">
              ${this.variant !== 'vertical' && this.slotNotEmpty('icon')
                ? html`
                    <div class="al-c-stepper-item__icon">
                      <slot name="icon"></slot>
                    </div>
                  `
                : html``}
              <slot></slot>
            </div>
            ${this.slotNotEmpty('description')
              ? html`
                  <div class="al-c-stepper-item__description">
                    <slot name="description"></slot>
                  </div>
                `
              : html``}
          </div>
        </div>
      </li>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALStepperItem.el) === undefined) {
  customElements.define(ALStepperItem.el, ALStepperItem);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-stepper-item': ALStepperItem;
  }
}
