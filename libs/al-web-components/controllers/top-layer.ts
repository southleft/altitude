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
}

type PopoverElement = HTMLElement & { showPopover(): void; hidePopover(): void };

/**
 * Shows a component's floating panel in the top layer while it is open and anchors it to its
 * trigger. Add one per panel; it syncs after every host update, so the host only has to render its
 * open state as it already does.
 */
export class TopLayerController implements ReactiveController {
  private readonly options: TopLayerOptions;

  /** This instance's anchor name: a dashed ident no other panel on the page uses. */
  private readonly anchorName = `--al-anchor-${nanoid(10)}`;

  /** The panel this controller put in the top layer. */
  private shown: PopoverElement | undefined;

  /** The measuring loop's animation frame (measured fallback only). */
  private frame = 0;

  /** The panel and values the last measurement wrote, so an unchanged frame writes nothing. */
  private measured: { popup: HTMLElement; key: string } | undefined;

  constructor(host: ReactiveControllerHost, options: TopLayerOptions) {
    this.options = options;
    host.addController(this);
  }

  /** A host moved in the DOM: its removal hid the panel, so show it again if it is still open. */
  hostConnected() {
    this.sync();
  }

  hostUpdated() {
    this.sync();
  }

  /** Removing the host hides its panel (the browser does that for a removed popover). */
  hostDisconnected() {
    this.stopMeasuring();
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

    if (!this.options.isOpen() || !popup.isConnected) {
      this.hide(popup);
      this.stopMeasuring();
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
  }

  private hide(popup: PopoverElement) {
    if (this.shown === popup) this.shown = undefined;
    if (popup.matches(':popover-open')) {
      try {
        popup.hidePopover();
      } catch {
        /* Already hidden. */
      }
    }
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
    if (this.measured?.popup === popup && this.measured.key === key) return;
    this.measured = { popup, key };
    ANCHOR_PROPERTIES.forEach((name, index) => popup.style.setProperty(name, `${values[index]}px`));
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
