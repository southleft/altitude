import { fixture, html } from '@open-wc/testing-helpers';
import { LitElement, css } from 'lit';
import { property } from 'lit/decorators.js';
import { afterEach, describe, expect, it } from 'vitest';
import { ANCHOR_SUPPORTS, TopLayerController, overrideTopLayerSupport, supportsAnchorPositioning, supportsPopover } from './top-layer';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)));

/**
 * The smallest host the controller serves: an anchor, a panel rendered only while open (like
 * al-select's), and a panel that is always rendered (like al-popover's).
 */
class TopLayerProbe extends LitElement {
  static styles = css`
    .anchor { display: inline-block; width: 120px; height: 30px; }
    .panel { position: absolute; }
    .panel[popover] { position: fixed; inset: auto; margin: 0; border: 0; padding: 0; }
  `;

  @property({ type: Boolean }) accessor open = false;
  @property({ type: Boolean }) accessor conditional = false;
  /** Bind the panel's whole `style` attribute to the open state, as al-tooltip once did. */
  @property({ type: Boolean }) accessor restyle = false;

  topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.anchor'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.panel'),
    isOpen: () => this.open
  });

  render() {
    const panel = this.restyle
      ? html`<div class="panel" style=${this.open ? '' : 'display: none'}>Panel</div>`
      : html`<div class="panel">Panel</div>`;
    return html`<span class="anchor">Anchor</span>${this.conditional ? (this.open ? panel : '') : panel}`;
  }
}
customElements.define('x-top-layer-probe', TopLayerProbe);

/** A probe placed BELOW its anchor through the --al-anchor-* properties, with `flip` switchable. */
class TopLayerFlipProbe extends LitElement {
  static styles = css`
    :host { display: block; }
    .anchor { display: block; width: 120px; height: 30px; }
    .panel { position: absolute; height: 200px; width: 100px; }
    .panel[popover] { position: fixed; inset: auto; margin: 0; border: 0; padding: 0; }
    @supports (anchor-name: --a) and (inset-block-start: anchor(self-end)) and (width: anchor-size(width)) {
      .panel[popover] { --al-anchor-bs-e: anchor(self-end); --al-anchor-be-s: anchor(self-start); --al-anchor-is-s: anchor(self-start); }
    }
    .panel[popover] { inset-block: calc(var(--al-anchor-bs-e) + 4px) auto; inset-inline: var(--al-anchor-is-s) auto; }
  `;

  @property({ type: Boolean }) accessor open = false;
  @property({ type: Boolean }) accessor flip = false;

  topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.anchor'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.panel'),
    isOpen: () => this.open,
    flip: () => this.flip
  });

  render() {
    return html`<span class="anchor">Anchor</span><div class="panel">Panel</div>`;
  }
}
customElements.define('x-top-layer-flip-probe', TopLayerFlipProbe);

/** A host that passes `close`, as every shipped floating component does. */
class TopLayerClosingProbe extends LitElement {
  @property({ type: Boolean }) accessor open = false;
  closes = 0;

  topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.anchor'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.panel'),
    isOpen: () => this.open,
    close: () => {
      this.closes += 1;
      this.open = false;
    }
  });

  render() {
    return html`<span class="anchor">Anchor</span><div class="panel">Panel</div>`;
  }
}
customElements.define('x-top-layer-closing-probe', TopLayerClosingProbe);

const panel = (el: TopLayerProbe | TopLayerClosingProbe) => el.shadowRoot!.querySelector('.panel') as HTMLElement | null;
const anchor = (el: TopLayerProbe) => el.shadowRoot!.querySelector('.anchor') as HTMLElement;

afterEach(() => overrideTopLayerSupport({}));

describe('TopLayerController', () => {
  it('runs in a browser with both features (the CSS path is what ships to Chromium)', () => {
    expect(supportsPopover()).toBe(true);
    expect(supportsAnchorPositioning()).toBe(true);
    expect(CSS.supports(ANCHOR_SUPPORTS)).toBe(true);
  });

  it('shows the panel in the top layer only while open, as a manual popover', async () => {
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe></x-top-layer-probe>`);
    expect(panel(el)!.getAttribute('popover')).toBe('manual');
    expect(panel(el)!.matches(':popover-open')).toBe(false);

    el.open = true;
    await el.updateComplete;
    expect(panel(el)!.matches(':popover-open')).toBe(true);

    el.open = false;
    await el.updateComplete;
    expect(panel(el)!.matches(':popover-open')).toBe(false);
  });

  it('links the anchor and the panel with a name no other instance uses', async () => {
    const wrap = await fixture<HTMLDivElement>(html`<div><x-top-layer-probe open></x-top-layer-probe><x-top-layer-probe open></x-top-layer-probe></div>`);
    const [a, b] = [...wrap.querySelectorAll('x-top-layer-probe')] as TopLayerProbe[];
    await a.updateComplete;
    await b.updateComplete;
    const nameA = anchor(a).style.getPropertyValue('anchor-name');
    const nameB = anchor(b).style.getPropertyValue('anchor-name');
    expect(nameA).toMatch(/^--al-anchor-/);
    expect(nameA).not.toBe(nameB);
    expect(panel(a)!.style.getPropertyValue('position-anchor')).toBe(nameA);
    expect(panel(b)!.style.getPropertyValue('position-anchor')).toBe(nameB);
  });

  it('shows a panel that is re-rendered on every opening', async () => {
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe conditional></x-top-layer-probe>`);
    expect(panel(el)).toBeNull();
    el.open = true;
    await el.updateComplete;
    const first = panel(el)!;
    expect(first.matches(':popover-open')).toBe(true);
    el.open = false;
    await el.updateComplete;
    expect(panel(el)).toBeNull();
    el.open = true;
    await el.updateComplete;
    expect(panel(el)).not.toBe(first);
    expect(panel(el)!.matches(':popover-open')).toBe(true);
  });

  it('shows an open panel again after its host moves in the document', async () => {
    const wrap = await fixture<HTMLDivElement>(html`<div><section></section><x-top-layer-probe open></x-top-layer-probe></div>`);
    const el = wrap.querySelector('x-top-layer-probe') as TopLayerProbe;
    await el.updateComplete;
    expect(panel(el)!.matches(':popover-open')).toBe(true);
    // Removal hides a popover; the reconnect must put it back.
    wrap.querySelector('section')!.append(el);
    expect(panel(el)!.matches(':popover-open')).toBe(true);
  });

  it('measures the anchor into the --al-anchor-* properties where anchor positioning is missing', async () => {
    overrideTopLayerSupport({ anchor: false });
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe style="margin: 40px 0 0 60px; display: block"></x-top-layer-probe>`);
    el.open = true;
    await el.updateComplete;
    const r = anchor(el).getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const px = (name: string) => parseFloat(panel(el)!.style.getPropertyValue(name));
    expect(px('--al-anchor-bs-e')).toBeCloseTo(r.bottom, 1);
    expect(px('--al-anchor-be-s')).toBeCloseTo(vh - r.top, 1);
    expect(px('--al-anchor-is-s')).toBeCloseTo(r.left, 1);
    expect(px('--al-anchor-ie-e')).toBeCloseTo(vw - r.right, 1);
    expect(px('--al-anchor-is-c')).toBeCloseTo(r.left + r.width / 2, 1);
    expect(px('--al-anchor-w')).toBeCloseTo(r.width, 1);

    // It follows the anchor while open...
    el.style.marginTop = '90px';
    await frame();
    await frame();
    expect(px('--al-anchor-bs-e')).toBeCloseTo(anchor(el).getBoundingClientRect().bottom, 1);

    // ...and stops once closed.
    el.open = false;
    await el.updateComplete;
    const frozen = px('--al-anchor-bs-e');
    el.style.marginTop = '10px';
    await frame();
    await frame();
    expect(px('--al-anchor-bs-e')).toBe(frozen);
  });

  it('measures inline edges from the start side in right-to-left', async () => {
    overrideTopLayerSupport({ anchor: false });
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe dir="rtl" style="display: block" open></x-top-layer-probe>`);
    await el.updateComplete;
    const r = anchor(el).getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const px = (name: string) => parseFloat(panel(el)!.style.getPropertyValue(name));
    // inline-start is the right edge: the anchor's start (right) edge, measured from the viewport's right edge.
    expect(px('--al-anchor-is-s')).toBeCloseTo(vw - r.right, 1);
    expect(px('--al-anchor-ie-e')).toBeCloseTo(r.left, 1);
  });

  it('drops the measured values when anchor positioning takes over', async () => {
    overrideTopLayerSupport({ anchor: false });
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe open></x-top-layer-probe>`);
    await el.updateComplete;
    expect(panel(el)!.style.getPropertyValue('--al-anchor-bs-e')).not.toBe('');
    overrideTopLayerSupport({});
    el.requestUpdate();
    await el.updateComplete;
    expect(panel(el)!.style.getPropertyValue('--al-anchor-bs-e')).toBe('');
  });

  it('writes the measured values again when a panel re-opens after its style attribute was rewritten', async () => {
    overrideTopLayerSupport({ anchor: false });
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe restyle style="display: block; margin: 50px 0 0 70px"></x-top-layer-probe>`);
    for (let opening = 1; opening <= 3; opening++) {
      el.open = true;
      await el.updateComplete;
      await frame();
      expect(panel(el)!.style.getPropertyValue('--al-anchor-bs-e'), `opening ${opening}`).not.toBe('');
      expect(parseFloat(panel(el)!.style.getPropertyValue('--al-anchor-bs-e'))).toBeCloseTo(anchor(el).getBoundingClientRect().bottom, 1);
      el.open = false;
      await el.updateComplete;
      await frame();
    }
  });

  for (const mode of ['css', 'measured'] as const) {
    it(`takes the panel out of the top layer while its host is inert, and back after (${mode})`, async () => {
      if (mode === 'measured') overrideTopLayerSupport({ anchor: false });
      const wrap = await fixture<HTMLDivElement>(html`<div><x-top-layer-probe open></x-top-layer-probe></div>`);
      const el = wrap.querySelector('x-top-layer-probe') as TopLayerProbe;
      await el.updateComplete;
      expect(panel(el)!.matches(':popover-open')).toBe(true);

      wrap.setAttribute('inert', '');
      await tick();
      expect(panel(el)!.matches(':popover-open'), 'a modal made the host inert').toBe(false);

      wrap.removeAttribute('inert');
      await tick();
      expect(panel(el)!.matches(':popover-open'), 'the modal let go').toBe(true);
    });

    it(`closes, through \`close\`, a SHOWING panel whose host a modal makes inert (${mode})`, async () => {
      if (mode === 'measured') overrideTopLayerSupport({ anchor: false });
      const wrap = await fixture<HTMLDivElement>(html`<div><x-top-layer-closing-probe open></x-top-layer-closing-probe></div>`);
      const el = wrap.querySelector('x-top-layer-closing-probe') as TopLayerClosingProbe;
      await el.updateComplete;
      expect(panel(el)!.matches(':popover-open')).toBe(true);

      wrap.setAttribute('inert', '');
      await tick();
      expect(el.open, 'the component was told to close').toBe(false);
      expect(el.closes, 'exactly once').toBe(1);
      expect(panel(el)!.matches(':popover-open')).toBe(false);

      wrap.removeAttribute('inert');
      await tick();
      expect(panel(el)!.matches(':popover-open'), 'it does not reappear when the modal lets go').toBe(false);
    });

    it(`does not close a panel opened while its host is already inert (${mode})`, async () => {
      if (mode === 'measured') overrideTopLayerSupport({ anchor: false });
      const wrap = await fixture<HTMLDivElement>(html`<div inert><x-top-layer-closing-probe></x-top-layer-closing-probe></div>`);
      const el = wrap.querySelector('x-top-layer-closing-probe') as TopLayerClosingProbe;
      await el.updateComplete;
      el.open = true;
      await el.updateComplete;
      await tick();
      expect(el.closes, 'never shown, so nothing a modal opened over').toBe(0);
      expect(panel(el)!.matches(':popover-open')).toBe(false);
      wrap.removeAttribute('inert');
      await tick();
      expect(panel(el)!.matches(':popover-open'), 'shown once the host is usable').toBe(true);
    });

    it(`moves a panel that would run past the end of the page above its anchor with flip (${mode})`, async () => {
      if (mode === 'measured') overrideTopLayerSupport({ anchor: false });
      const vh = document.documentElement.clientHeight;
      const wrap = await fixture<HTMLDivElement>(html`
        <div>
          <div style="height: ${vh * 2}px"></div>
          <x-top-layer-flip-probe></x-top-layer-flip-probe>
          <x-top-layer-flip-probe flip></x-top-layer-flip-probe>
        </div>
      `);
      const [plain, flipping] = [...wrap.querySelectorAll('x-top-layer-flip-probe')] as TopLayerFlipProbe[];
      const scroller = document.scrollingElement!;
      scroller.scrollTop = scroller.scrollHeight;
      await frame();
      try {
        // Control: without flip the panel opens below the last anchor and nothing can scroll to it.
        plain.open = true;
        await plain.updateComplete;
        await frame();
        expect(panel(plain)!.getBoundingClientRect().bottom).toBeGreaterThan(vh + 1);
        plain.open = false;
        await plain.updateComplete;

        flipping.open = true;
        await flipping.updateComplete;
        await frame();
        const box = panel(flipping)!.getBoundingClientRect();
        const anchorTop = anchor(flipping).getBoundingClientRect().top;
        expect(box.bottom).toBeLessThanOrEqual(vh + 1);
        expect(box.bottom).toBeCloseTo(anchorTop - 4, 0);

        // Closing undoes the flip.
        flipping.open = false;
        await flipping.updateComplete;
        expect(panel(flipping)!.style.getPropertyValue('inset-block')).toBe('');
      } finally {
        scroller.scrollTop = 0;
      }
    });
  }

  it('hides a measured panel while its anchor is scrolled out of a clipping container, or hidden', async () => {
    overrideTopLayerSupport({ anchor: false });
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="height: 120px; overflow: auto">
        <x-top-layer-probe open style="display: block"></x-top-layer-probe>
        <div style="height: 600px"></div>
      </div>
    `);
    const el = wrap.querySelector('x-top-layer-probe') as TopLayerProbe;
    await el.updateComplete;
    await frame();
    expect(getComputedStyle(panel(el)!).visibility).toBe('visible');

    wrap.scrollTop = 300;
    await frame();
    await frame();
    expect(getComputedStyle(panel(el)!).visibility, 'anchor scrolled out of its container').toBe('hidden');

    wrap.scrollTop = 0;
    await frame();
    await frame();
    expect(getComputedStyle(panel(el)!).visibility).toBe('visible');

    wrap.style.visibility = 'hidden';
    await frame();
    await frame();
    expect(panel(el)!.style.getPropertyValue('visibility'), 'anchor hidden (a closing dialog)').toBe('hidden');

    wrap.style.visibility = '';
    el.open = false;
    await el.updateComplete;
    expect(panel(el)!.style.getPropertyValue('visibility'), 'closing drops the inline visibility').toBe('');
  });

  it('changes nothing without the Popover API', async () => {
    overrideTopLayerSupport({ popover: false });
    const el = await fixture<TopLayerProbe>(html`<x-top-layer-probe open></x-top-layer-probe>`);
    await el.updateComplete;
    expect(panel(el)!.hasAttribute('popover')).toBe(false);
    expect(anchor(el).style.getPropertyValue('anchor-name')).toBe('');
    expect(getComputedStyle(panel(el)!).position).toBe('absolute');
    await tick();
  });
});
