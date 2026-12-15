import { TemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALIconChevronDown } from '../icon/icons/chevron-down';
import styles from './accordion-panel.scss';
import { nanoid } from 'nanoid';
import { ifDefined } from 'lit/directives/if-defined.js';

/**
 * One collapsible section: a full-width header button that shows or hides a body region. Place panels
 * inside `<al-accordion>`, which numbers them, marks the last one and can keep only one open; a lone
 * panel also works as a simple show/hide disclosure.
 *
 * When not to use it:
 * - Switching between peer views: use `al-tabs` with `al-tab-panel`.
 * - Revealing a list of actions: use `al-menu` in an `al-popover`.
 * - Content everyone must read: do not hide it.
 *
 * Accessibility: the header is a native `<button>` with `aria-expanded` and `aria-controls`; the body
 * is a `role="region"` labelled by that button. A collapsed body is `visibility: hidden`, so its
 * content leaves the tab order and the accessibility tree. The header is not wrapped in a heading
 * element; put the panels after a real heading when the section titles matter to the outline.
 *
 * @summary One collapsible section (header button plus body region); use inside al-accordion.
 *
 * @slot header - The panel title, rendered inside the toggle button. Use text or inline content only: an interactive element here would be nested inside a button.
 * @slot - The panel body, shown while the panel is open.
 *
 * @fires {CustomEvent<{ index: number; expanded: boolean }>} onAccordionPanelOpen - Fired when the panel opens, by click, keyboard or `open()`. `index` is the panel's position in its accordion (0 when standalone) and `expanded` is `true`. Bubbles, so it can be handled on the accordion.
 * @fires {CustomEvent<{ index: number; expanded: boolean }>} onAccordionPanelClose - Fired when the panel closes, by click, keyboard, `close()` or a sibling opening under `expandOneOnly`. `expanded` is `false`. Bubbles.
 */
export class ALAccordionPanel extends ALElement {
  static el = 'al-accordion-panel';

  private elementMap = register({
    elements: [
      [ALIconChevronDown.el, ALIconChevronDown]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private iconChevronDownEl = unsafeStatic(this.elementMap.get(ALIconChevronDown.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Whether the panel is open; set it to open or close the panel without firing events.
   *
   * Clicking the header (or `open()`, `close()`, `toggleActive()`) updates it and fires
   * `onAccordionPanelOpen` / `onAccordionPanelClose`; assigning it directly fires nothing.
   */
  @property({ type: Boolean })
  accessor isActive: boolean;

  /**
   * Disables the header button, so the panel cannot be toggled and keeps its current state.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Marks the last panel of an accordion, which drops its bottom divider.
   *
   * Set automatically by `<al-accordion>` on its last panel (and cleared on the others); set it
   * yourself only on a standalone panel that should have no divider.
   */
  @property({ type: Boolean })
  accessor isLast: boolean;

  /**
   * Position of the panel in its accordion, reported as `index` in event detail.
   * Set by `<al-accordion>`.
   * @internal
   */
  @property({ type: Number })
  accessor idx: number = 0;

  /**
   * Id given to the panel's body region (the button's `aria-controls` target).
   * Generated when unset; not an IDREF to an element of yours.
   * @internal
   */
  @property()
  accessor ariaControls: string;

  /**
   * Id given to the panel's header button (the region's `aria-labelledby` target).
   * Generated when unset; not an IDREF to an element of yours.
   * @internal
   */
  @property()
  accessor ariaLabelledBy: string;

  /**
   * Connected callback
   * 1. Dynamically sets the aria-labelledby and aria-controls for A11y
   */
  connectedCallback() {
    super.connectedCallback();
    /* 1 */
    this.ariaLabelledBy = this.ariaLabelledBy || nanoid();
    this.ariaControls = this.ariaControls || nanoid();
  }

  /**
   * Opens a closed panel or closes an open one, firing the matching event.
   */
  public toggleActive() {
    this.isActive = !this.isActive;
    if (this.isActive) {
      this.open();
    } else {
      this.close();
    }
  }

  /**
   * Opens the panel and fires `onAccordionPanelOpen` with `{ index, expanded: true }`.
   */
  public open() {
    this.isActive = true;
    this.dispatch({
      eventName: 'onAccordionPanelOpen',
      detailObj: {
        index: this.idx,
        expanded: this.isActive
      }
    });
  }

  /**
   * Closes the panel and fires `onAccordionPanelClose` with `{ index, expanded: false }`.
   */
  public close() {
    this.isActive = false;
    this.dispatch({
      eventName: 'onAccordionPanelClose',
      detailObj: {
        index: this.idx,
        expanded: this.isActive
      }
    });
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-accordion-panel', {
      'al-is-active': this.isActive,
      'al-is-disabled': this.isDisabled,
      'al-is-last': this.isLast
    });

    return html`
      <div class="${componentClassNames}">
        <div class="al-c-accordion-panel__header">
          <button
            class="al-c-accordion-panel__button"
            aria-expanded=${this.isActive === true ? 'true' : 'false'}
            aria-controls=${ifDefined(this.ariaControls)}
            id="${this.ariaLabelledBy}"
            @click=${this.toggleActive}
            ?disabled="${this.isDisabled}"
          >
            <div class="al-c-accordion__title">
              <slot name="header"></slot>
            </div>
            <div class="al-c-accordion-panel__icon">
              <${this.iconChevronDownEl} class="al-c-accordion-panel__icon" size="lg"></${this.iconChevronDownEl}>
            </div>
          </button>
        </div>
        <div class="al-c-accordion-panel__body" role="region" aria-labelledby="${this.ariaLabelledBy}" id=${this.ariaControls}>
          <div class="al-c-accordion-panel__body-inner">
            <div class="al-c-accordion-panel__body-content">
              <slot></slot>
            </div>
          </div>
        </div>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALAccordionPanel.el) === undefined) {
  customElements.define(ALAccordionPanel.el, ALAccordionPanel);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-accordion-panel': ALAccordionPanel;
  }
}
