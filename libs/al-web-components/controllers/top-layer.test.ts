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

  topLayer = new TopLayerController(this, {
    anchor: () => this.shadowRoot?.querySelector<HTMLElement>('.anchor'),
    popup: () => this.shadowRoot?.querySelector<HTMLElement>('.panel'),
    isOpen: () => this.open
  });

  render() {
    const panel = html`<div class="panel">Panel</div>`;
    return html`<span class="anchor">Anchor</span>${this.conditional ? (this.open ? panel : '') : panel}`;
  }
}
customElements.define('x-top-layer-probe', TopLayerProbe);

const panel = (el: TopLayerProbe) => el.shadowRoot!.querySelector('.panel') as HTMLElement | null;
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
