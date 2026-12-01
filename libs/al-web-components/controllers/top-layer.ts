// TOP-LAYER POPUPS — the one mechanism behind the floating panels of al-popover, al-select,
// al-combobox, al-search, al-date-picker and al-tooltip.
//
// WHY. Each of them drew its panel `position: absolute` inside its own shadow root, so any
// ancestor that clips overflow cut the panel off. Measured in the dashboards audit (gap
// `floating-clipped`): an open al-select in an al-card was cut at the card's bottom edge, and a
// row-action al-popover in an al-table showed its first item inside a nested scrollbar.
//
// HOW. Where the Popover API exists, the panel becomes a `popover="manual"` element and is shown
// in the TOP LAYER with `showPopover()`: above every stacking context and outside every clip,
// while it stays where it is in the DOM, so events, `composedPath()`, the focus order and CSS
// inheritance (theme tokens) are unchanged. `manual`, not `auto`: each component already owns its
// open state, Escape and outside-click handling, and the browser must not close the panel behind
// its back.
//
// PLACEMENT. The component's stylesheet places the panel with the `--al-anchor-*` custom
// properties of `styles/core/mixins/top-layer.scss`. Where CSS anchor positioning is supported the
// stylesheet defines them as `anchor()` / `anchor-size()`, and the browser follows the trigger
// through scrolling and layout; this controller only links the pair with a per-instance
// `anchor-name` / `position-anchor` (unique, so two selects never share an anchor, whether or not
// the engine scopes anchor names to the shadow tree). Elsewhere the controller measures the anchor
// and writes the same properties in pixels, once per animation frame while the panel is open.
//
// Without the Popover API nothing changes: no attribute is added and the panel keeps the
// component's absolutely positioned rules (which an `overflow: hidden` ancestor still clips).
//
// WHAT THE TOP LAYER CHANGES, AND HOW EACH IS UNDONE (review of 2026-11-29):
// - A panel no longer inherits the clipping or the visibility of the box it sits in. CSS anchor
//   positioning hides it with `position-visibility: anchors-visible`; the measured path does the
//   same by hand (`anchorVisible()`).
// - It paints above every z-index layer, including al-dialog, al-drawer and al-command-palette,
//   which are z-index layers. A modal makes the rest of the page `inert`; a panel whose host is
//   inert is taken out of the top layer (`inertObserver`) and, when the component passes `close`,
//   closed the way its own dismissal closes it, so it does not reappear when the modal lets go.
// - A fixed panel adds nothing to the page's scrollable overflow, so a panel that opens past the
//   end of the page cannot be scrolled into view. With `flip`, the controller places it above
//   its anchor instead (`placeBlock()`).

import type { ReactiveController, ReactiveControllerHost } from 'lit';
import { nanoid } from 'nanoid';

/**
 * The `CSS.supports()` condition for CSS anchor positioning. MUST equal `$al-anchor-supports` in
 * `styles/core/mixins/top-layer.scss`, which gates the stylesheet half of the same decision.
 */
export const ANCHOR_SUPPORTS = '(anchor-name: --a) and (inset-block-start: anchor(self-end)) and (width: anchor-size(width))';

/** The custom properties a placement rule reads, in the order `measure()` writes them. */
const ANCHOR_PROPERTIES = [
  '--al-anchor-bs-s',
  '--al-anchor-bs-e',
  '--al-anchor-bs-c',
  '--al-anchor-be-s',
  '--al-anchor-be-e',
  '--al-anchor-is-s',
  '--al-anchor-is-e',
  '--al-anchor-is-c',
  '--al-anchor-ie-s',
  '--al-anchor-ie-e',
  '--al-anchor-w',
  '--al-anchor-h'
] as const;

let popoverOverride: boolean | undefined;
let anchorOverride: boolean | undefined;

/** Does this browser have the Popover API (`showPopover()`, the top layer for any element)? */
export function supportsPopover(): boolean {
  if (popoverOverride !== undefined) return popoverOverride;
  return typeof HTMLElement !== 'undefined' && Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover');
}

/** Does this browser position the panel with CSS anchor positioning (see `ANCHOR_SUPPORTS`)? */
export function supportsAnchorPositioning(): boolean {
  if (anchorOverride !== undefined) return anchorOverride;
  return typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports(ANCHOR_SUPPORTS);
}

/**
 * Force the feature detection, so a test can drive the measured fallback (`anchor: false`) or the
 * no-Popover-API path (`popover: false`) in a browser that supports both. Pass `{}` to restore
 * real detection. Affects controllers on their next `sync()`.
 * @internal
 */
export function overrideTopLayerSupport(support: { popover?: boolean; anchor?: boolean }) {
  popoverOverride = support.popover;
  anchorOverride = support.anchor;
}

export interface TopLayerOptions {
  /** The element the panel is placed against, in the host's shadow root. */
  anchor: () => HTMLElement | null | undefined;
  /** The floating panel, in the host's shadow root. It may be re-rendered (or absent) while closed. */
  popup: () => HTMLElement | null | undefined;
  /** Whether the panel should be showing now. */
  isOpen: () => boolean;
  /**
   * Whether the controller may move a panel that opens BELOW its anchor to above it, when the
   * panel would run past the end of the page (a top-layer panel does not make the page longer, so
   * the overflow could never be scrolled into view) and there is room above. Leave it off for a
   * component that places itself (al-select, al-combobox, al-date-picker, a dynamic al-search).
   */
  flip?: () => boolean;
  /**
   * Close the panel the way the component's own dismissal does (outside click, Escape), firing
   * its close event. Called once when a panel that is SHOWING finds its host made inert: a modal
   * (al-dialog, al-drawer, al-command-palette, which are z-index layers) has opened over it, and
   * a panel the user can neither use nor dismiss should not reopen by itself when the modal lets
   * go. Without it the panel only leaves the top layer while the host is inert, and returns after.
   */
  close?: () => void;
}

/** Every connected controller, re-synced when an `inert` attribute changes anywhere in the document. */
const controllers = new Set<TopLayerController>();
let inertObserver: MutationObserver | undefined;

function watchInert(controller: TopLayerController) {
  controllers.add(controller);
  if (inertObserver || typeof MutationObserver === 'undefined' || typeof document === 'undefined') return;
  inertObserver = new MutationObserver(() => controllers.forEach((c) => c.sync()));
  inertObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['inert'], subtree: true });
}

function unwatchInert(controller: TopLayerController) {
  controllers.delete(controller);
  if (controllers.size || !inertObserver) return;
  inertObserver.disconnect();
  inertObserver = undefined;
}

/** The element's parent in the flat tree: its slot, its parent, or its shadow root's host. */
function flatParent(el: Element): Element | null {
  if (el.assignedSlot) return el.assignedSlot;
  if (el.parentElement) return el.parentElement;
  const root = el.getRootNode();
  return root instanceof ShadowRoot ? root.host : null;
}

/** Is the element inert, by its own `inert` attribute or an ancestor's in the flat tree? */
function isInert(el: Element): boolean {
  for (let node: Element | null = el; node; node = flatParent(node)) {
    if (node.hasAttribute('inert')) return true;
  }
  return false;
}

type PopoverElement = HTMLElement & { showPopover(): void; hidePopover(): void };

/**
 * Shows a component's floating panel in the top layer while it is open and anchors it to its
 * trigger. Add one per panel; it syncs after every host update, so the host only has to render its
 * open state as it already does.
 */
export class TopLayerController implements ReactiveController {
  private readonly host: ReactiveControllerHost;
  private readonly options: TopLayerOptions;

  /** This instance's anchor name: a dashed ident no other panel on the page uses. */
  private readonly anchorName = `--al-anchor-${nanoid(10)}`;

  /** The panel this controller put in the top layer. */
  private shown: PopoverElement | undefined;

  /** The measuring loop's animation frame (measured fallback only). */
  private frame = 0;

  /**
   * The panel and values the last measurement wrote, so an unchanged frame writes nothing. Forgotten
   * whenever the panel is hidden: a component may rewrite the panel's whole `style` attribute
   * while it is closed, which deletes the measured values.
   */
  private measured: { popup: HTMLElement; key: string } | undefined;

  /** The anchor's clipping ancestors (measured fallback only), collected once per opening. */
  private clippers: Element[] | undefined;

  /** The panel this opening moved above its anchor (`flip`), so closing can undo it. */
  private flipped: HTMLElement | undefined;

  constructor(host: ReactiveControllerHost, options: TopLayerOptions) {
    this.host = host;
    this.options = options;
    host.addController(this);
  }

  /** A host moved in the DOM: its removal hid the panel, so show it again if it is still open. */
  hostConnected() {
    watchInert(this);
    this.sync();
  }

  hostUpdated() {
    this.sync();
  }

  /** Removing the host hides its panel (the browser does that for a removed popover). */
  hostDisconnected() {
    unwatchInert(this);
    this.stopMeasuring();
    if (this.shown) this.forget(this.shown);
    this.shown = undefined;
  }

  /**
   * Bring the panel's top-layer state in line with `isOpen()`. Runs after every host update; call
   * it yourself only after changing the open state without a render.
   */
  sync() {
    if (!supportsPopover()) return;
    const popup = this.options.popup() as PopoverElement | null | undefined;
    const anchor = this.options.anchor();
    /* The panel shown last time was re-rendered or removed: let the old element go. */
    if (this.shown && this.shown !== popup) this.hide(this.shown);
    if (!popup || !anchor) {
      this.stopMeasuring();
      return;
    }
    if (popup.getAttribute('popover') !== 'manual') popup.setAttribute('popover', 'manual');
    anchor.style.setProperty('anchor-name', this.anchorName);
    popup.style.setProperty('position-anchor', this.anchorName);

    /* An inert host is behind a modal (al-dialog, al-drawer, al-command-palette, which are
       z-index layers): kept in the top layer, its panel would paint over the modal, unusable. */
    const inert = this.host instanceof Element && isInert(this.host);
    if (!this.options.isOpen() || !popup.isConnected || inert) {
      /* Showing until now, so a modal opened over it: close it for good (`close`), not just
         for as long as the modal stays. */
      const closeIt = inert && this.shown === popup && this.options.isOpen() && this.options.close;
      this.hide(popup);
      this.stopMeasuring();
      if (closeIt) closeIt();
      return;
    }
    if (!popup.matches(':popover-open')) {
      try {
        popup.showPopover();
      } catch {
        /* Not connected or not fully active: it stays where the component's own rules put it. */
      }
    }
    this.shown = popup;
    if (supportsAnchorPositioning()) {
      this.stopMeasuring();
      this.clearMeasurement(popup);
    } else {
      this.measure();
      this.startMeasuring();
    }
    this.placeBlock(popup, anchor);
  }

  private hide(popup: PopoverElement) {
    if (this.shown === popup) this.shown = undefined;
    this.forget(popup);
    if (popup.matches(':popover-open')) {
      try {
        popup.hidePopover();
      } catch {
        /* Already hidden. */
      }
    }
  }

  /** Drop what one opening decided: the measurement cache, the hidden state and the flip. */
  private forget(popup: HTMLElement) {
    if (this.measured?.popup === popup) this.measured = undefined;
    this.clippers = undefined;
    if (popup.dataset.alAnchorHidden !== undefined) {
      delete popup.dataset.alAnchorHidden;
      popup.style.removeProperty('visibility');
    }
    if (this.flipped === popup) {
      popup.style.removeProperty('inset-block');
      this.flipped = undefined;
    }
  }

  /**
   * `flip`: a panel that opened below its anchor and runs past the end of the page goes above the
   * anchor instead, when it fits there. "The end of the page" is what scrolling can still reveal:
   * the viewport plus the document's remaining scroll. The gap the component's stylesheet put
   * between anchor and panel is kept. Decided once per opening (re-checked on later updates until
   * it flips, so a panel whose content grows after opening is caught), never flipped back while
   * open, and undone on close.
   */
  private placeBlock(popup: HTMLElement, anchor: HTMLElement) {
    if (!this.options.flip?.() || this.flipped === popup) return;
    const rect = popup.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    /* Not laid out, or not below the anchor (placed above or beside it, or full-screen). */
    if (rect.height === 0 || rect.top < anchorRect.bottom - 1) return;
    const scroller = document.scrollingElement ?? document.documentElement;
    const viewport = document.documentElement.clientHeight;
    const remaining = Math.max(0, scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop);
    if (rect.bottom - remaining <= viewport + 1) return;
    const gap = Math.max(0, rect.top - anchorRect.bottom);
    /* Above the anchor it must not run past the start of the page either. */
    if (anchorRect.top + scroller.scrollTop - gap - rect.height < 0) return;
    popup.style.setProperty('inset-block', `auto calc(var(--al-anchor-be-s) + ${gap}px)`);
    this.flipped = popup;
  }

  /**
   * Measured fallback: write the `--al-anchor-*` properties as the pixel values `anchor()` would
   * resolve to for the same inset property, against the viewport (the top layer's containing
   * block). Inline values also win over the stylesheet's `anchor()` definitions, which is how a
   * test drives this path in a browser that has anchor positioning.
   */
  private measure() {
    const popup = this.shown;
    const anchor = this.options.anchor();
    if (!popup || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    this.setAnchorHidden(popup, !this.anchorVisible(anchor, rect));
    const root = document.documentElement;
    const width = root.clientWidth;
    const height = root.clientHeight;
    const rtl = getComputedStyle(popup).direction === 'rtl';
    /* The anchor's inline-start and inline-end edges, measured from the viewport's inline-start edge. */
    const start = rtl ? width - rect.right : rect.left;
    const end = rtl ? width - rect.left : rect.right;
    const values = [
      rect.top,
      rect.bottom,
      rect.top + rect.height / 2,
      height - rect.top,
      height - rect.bottom,
      start,
      end,
      start + rect.width / 2,
      width - start,
      width - end,
      rect.width,
      rect.height
    ];
    const key = values.join(',');
    /* Skip an unchanged frame, but only while the values are still on the panel. */
    if (this.measured?.popup === popup && this.measured.key === key && popup.style.getPropertyValue(ANCHOR_PROPERTIES[0])) return;
    this.measured = { popup, key };
    ANCHOR_PROPERTIES.forEach((name, index) => popup.style.setProperty(name, `${values[index]}px`));
  }

  /**
   * Measured fallback for `position-visibility: anchors-visible`: is the anchor rendered, and not
   * scrolled wholly out of a container that clips it? A top-layer panel no longer inherits its
   * container's `visibility`, `opacity` or clip, so without this an al-popover in a closing
   * al-dialog, or an al-select scrolled out of its region, keeps painting over the page.
   */
  private anchorVisible(anchor: HTMLElement, rect: DOMRect): boolean {
    if (typeof anchor.checkVisibility === 'function' && !anchor.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
      return false;
    }
    this.clippers ??= this.clippingAncestors(anchor);
    return this.clippers.every((clipper) => {
      const box = clipper.getBoundingClientRect();
      return rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right;
    });
  }

  /** The anchor's flat-tree ancestors that clip their content, short of the root scroller. */
  private clippingAncestors(anchor: HTMLElement): Element[] {
    const clippers: Element[] = [];
    for (let node = flatParent(anchor); node && node !== document.body && node !== document.documentElement; node = flatParent(node)) {
      const { overflowX, overflowY, display } = getComputedStyle(node);
      if (display === 'contents') continue;
      if (overflowX !== 'visible' || overflowY !== 'visible') clippers.push(node);
    }
    return clippers;
  }

  /** Hide or show the panel for `anchorVisible()`, through an inline `visibility` it owns. */
  private setAnchorHidden(popup: HTMLElement, hidden: boolean) {
    if (hidden === (popup.dataset.alAnchorHidden !== undefined)) return;
    if (hidden) {
      popup.dataset.alAnchorHidden = '';
      popup.style.setProperty('visibility', 'hidden');
    } else {
      delete popup.dataset.alAnchorHidden;
      popup.style.removeProperty('visibility');
    }
  }

  /** Drop measured values a panel kept from the fallback path (only when support changes, in tests). */
  private clearMeasurement(popup: HTMLElement) {
    if (this.measured?.popup === popup) this.measured = undefined;
    if (!popup.style.getPropertyValue(ANCHOR_PROPERTIES[0])) return;
    ANCHOR_PROPERTIES.forEach((name) => popup.style.removeProperty(name));
  }

  /**
   * Re-measure every frame while open. Scroll events do not cross shadow boundaries, and a trigger
   * also moves when content above it changes size, so per-frame measurement is the only signal
   * that catches every case; it costs one `getBoundingClientRect()` per frame, only while a panel
   * is open, and only in a browser without anchor positioning.
   */
  private startMeasuring() {
    if (this.frame || typeof requestAnimationFrame !== 'function') return;
    const tick = () => {
      this.measure();
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }

  private stopMeasuring() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
}
