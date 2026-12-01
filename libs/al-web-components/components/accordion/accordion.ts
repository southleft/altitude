import { html, PropertyValues, unsafeCSS } from 'lit';
import { property, queryAssignedElements } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import { ALAccordionPanel } from '../accordion-panel/accordion-panel';
import styles from './accordion.scss';

/**
 * A bordered, vertically stacked set of collapsible sections (`<al-accordion-panel>`), each with a
 * header button that shows or hides its body. Use it for FAQs, settings groups and long details pages
 * where people need only a few sections at a time.
 *
 * The accordion numbers its panels, marks the last one (which drops its divider) and, with
 * `expandOneOnly`, keeps at most one open. Panel events (`onAccordionPanelOpen`,
 * `onAccordionPanelClose`, detail `{ index, expanded }`) bubble, so one listener on the accordion
 * observes every panel.
 *
 * When not to use it:
 * - Switching between peer views of the same content: use `al-tabs`.
 * - A list of actions or destinations: use `al-menu`.
 * - Content everyone must read: do not hide it behind a toggle.
 *
 * @summary Bordered stack of collapsible al-accordion-panel sections; can keep one open at a time.
 *
 * @slot - One or more `<al-accordion-panel>` elements.
 */
export class ALAccordion extends ALElement {
  static el = 'al-accordion';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Opens every enabled panel; setting it back to false closes them all.
   *
   * Applied on first render, whenever it changes, and to panels added later while it is true.
   * It sets each panel's `isActive` directly, so it fires no panel events.
   */
  @property({ type: Boolean })
  accessor expandAll: boolean;

  /**
   * Keeps at most one panel open: opening a panel closes the others.
   *
   * Each panel it closes fires `onAccordionPanelClose`. Panels that are already open when it is
   * turned on stay open until another panel opens.
   */
  @property({ type: Boolean })
  accessor expandOneOnly: boolean;

  /**
   * The slotted `<al-accordion-panel>` elements.
   * @internal
   */
  @queryAssignedElements()
  accessor accordionPanels: Array<ALAccordionPanel>;

  constructor() {
    super();
    // Panel events bubble (ALElement.dispatch is bubbles + composed), so one
    // listener sees every panel open, however it opened (click, keyboard, or
    // a caller's open()). This replaced a per-panel `click` listener that
    // fired on ANY click inside a panel, body content included.
    this.addEventListener('onAccordionPanelOpen', (event: Event) => {
      // Only this accordion's own panels: a nested accordion's events bubble
      // through here too, and must not close the outer panels.
      const opened = this.panels().find((p) => p === event.target);
      if (opened) this.setExpandOneOnly(opened);
    });
  }

  /**
   * Slotted panels. Duck-typed rather than `instanceof`, so a panel defined
   * under a versioned tag by another copy of the library still counts, and a
   * stray non-panel child is skipped instead of throwing.
   */
  private panels(): ALAccordionPanel[] {
    return [...(this.accordionPanels ?? [])].filter(
      (el) => typeof (el as ALAccordionPanel).close === 'function' && 'isActive' in el
    );
  }

  /** Panels this accordion has already numbered, so expandAll opens only NEW ones on a re-sync. */
  private seenPanels = new WeakSet<Element>();

  /** Set once the first update cycle has finished; later expandAll changes are applied in updated(). */
  private initialized = false;

  /**
   * Number the panels, mark the last one, and open new panels while
   * `expandAll` is true. Runs on first render and on every slot change, so
   * panels added or removed after mount are numbered and bordered correctly,
   * without reopening a panel the user closed.
   */
  private syncPanels() {
    const panels = this.panels();
    panels.forEach((panel, index) => {
      panel.idx = index;
      panel.isLast = index === panels.length - 1;
      if (!this.seenPanels.has(panel)) {
        this.seenPanels.add(panel);
        if (this.expandAll && !panel.isDisabled) {
          panel.isActive = true;
        }
      }
    });
  }

  firstUpdated() {
    this.syncPanels();
  }

  updated(changed: PropertyValues<this>) {
    // expandAll changed after the first render. An initial value is applied by
    // firstUpdated(); an initial false must not close panels that were opened
    // individually with isActive, and only a true -> false change closes them.
    if (this.initialized && changed.has('expandAll')) {
      const open = this.expandAll === true;
      if (open || changed.get('expandAll') === true) {
        this.panels().forEach((panel) => {
          if (!panel.isDisabled) panel.isActive = open;
        });
      }
    }
    this.initialized = true;
  }

  /**
   * Set expand one panel at a time
   * 1. Close all panels except for the one that was opened, through close() so each fires its event
   * @internal
   */
  setExpandOneOnly(panel: ALAccordionPanel) {
    if (this.expandOneOnly) {
      this.panels()
        .filter((el) => el !== panel && el.isActive)
        .forEach((el) => el.close());
    }
  }

  /**
   * A11y — this used to be a `<dl>` whose `<dt>`/`<dd>` pairs live inside each
   * `<al-accordion-panel>`'s shadow root, so no `<dt>` was ever a DOM child of
   * the `<dl>`: axe reported `definition-list` here and `dlitem` on every
   * panel. An accordion is not a description list, so the definition-list
   * markup is gone rather than patched.
   */
  render() {
    const componentClassNames = this.componentClassNames('al-c-accordion', {});

    return html`
      <div class="${componentClassNames}">
        <slot @slotchange=${this.syncPanels}></slot>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALAccordion.el) === undefined) {
  customElements.define(ALAccordion.el, ALAccordion);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-accordion': ALAccordion;
  }
}
