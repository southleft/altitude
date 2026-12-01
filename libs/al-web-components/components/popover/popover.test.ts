import { fixture, html } from '@open-wc/testing-helpers';
import { page, userEvent } from '@vitest/browser/context';
import { afterEach, describe, expect, it } from 'vitest';
import { overrideTopLayerSupport } from '../../controllers/top-layer';
import './popover';
import '../button/button';
import '../dialog/dialog';
import type { ALPopover } from './popover';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const container = (el: ALPopover) => el.shadowRoot!.querySelector('.al-c-popover__container') as HTMLElement;
const closeButton = (el: ALPopover) => el.shadowRoot!.querySelector('.al-c-popover__close-button') as HTMLElement;
// The slotted trigger sits in the LIGHT dom; the @click that opens the popover
// is on the shadow-root wrapper the slot lives in, so either node works for a
// pointer click — but the wrapper is what actually has the handler.
const triggerWrapper = (el: ALPopover) => el.shadowRoot!.querySelector('.al-c-popover__trigger') as HTMLElement;

const withTrigger = async (extra = '') => {
  const el = await fixture<ALPopover>(html`
    <al-popover heading="Options" .transitionDelay=${0} ?isDismissible=${extra === 'dismissible'}>
      <al-button slot="trigger">Open</al-button>
      <p>Body</p>
    </al-popover>
  `);
  await el.updateComplete;
  await tick();
  return el;
};

describe('al-popover', () => {
  it('opens and closes on repeated trigger clicks', async () => {
    // Ported from popover.stories.ts WithMenu, which clicked the trigger three
    // times. Two is enough to prove the toggle; the third only re-proved the
    // first.
    const el = await withTrigger();
    const seen: Array<[string, boolean]> = [];
    el.addEventListener('onPopoverOpen', (e) => seen.push(['open', (e as CustomEvent).detail.active]));
    el.addEventListener('onPopoverClose', (e) => seen.push(['close', (e as CustomEvent).detail.active]));

    await userEvent.click(triggerWrapper(el));
    await el.updateComplete;
    expect(el.isActive).toBe(true);
    expect(el.shadowRoot!.querySelector('.al-c-popover')!.className).toContain('al-is-active');

    // The second click goes through `.click()`, not the real pointer: once the
    // popover is open its panel is absolutely positioned OVER the trigger in a
    // bare fixture, and Playwright correctly refuses to click an obscured
    // element ("al-heading ... intercepts pointer events"). That is fixture
    // geometry, not a component defect — the story gives the trigger room. The
    // handler under test is the same one either way.
    triggerWrapper(el).click();
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect(seen).toEqual([
      ['open', true],
      ['close', false],
    ]);
  });

  it('opens on Enter from the slotted trigger', async () => {
    // popover.ts:223-232 — the handler matches on `[slot="trigger"]`, so the
    // event has to originate at the SLOTTED element, not the shadow wrapper
    // around it. A test that dispatched at the wrapper would pass nothing.
    const el = await withTrigger();
    const trigger = el.querySelector('al-button') as HTMLElement;

    trigger.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActive).toBe(true);
  });

  it('closes on Escape from anywhere inside it', async () => {
    // Ported from popover.stories.ts Default / WithMenu / WithContent — all
    // three sent Escape from a different node (the container, the first menu
    // item, the close button). One assertion covers the contract: the keydown
    // listener is on the popover's root element, so any composed Escape from
    // within reaches it.
    for (const from of ['container', 'close-button'] as const) {
      const el = await withTrigger('dismissible');
      el.open();
      await el.updateComplete;
      await tick();
      expect(el.isActive).toBe(true);

      const source = from === 'container' ? container(el) : closeButton(el);
      expect(source, from).not.toBeNull();
      source.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, composed: true }));
      await el.updateComplete;
      expect(el.isActive, `Escape from the ${from}`).toBe(false);
    }
  });

  it('does not react to Escape when it is already closed', async () => {
    // popover.ts:236 gates on `isActive === true`. Without the gate an Escape
    // aimed at something else on the page would fire a spurious onPopoverClose.
    const el = await withTrigger();
    let closes = 0;
    el.addEventListener('onPopoverClose', () => closes++);

    el.shadowRoot!
      .querySelector('.al-c-popover')!
      .dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, composed: true }));
    await el.updateComplete;
    expect(closes).toBe(0);
  });

  it('closes when a mousedown lands outside it', async () => {
    const el = await withTrigger();
    el.open();
    await el.updateComplete;
    await tick();

    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActive).toBe(false);
  });

  it('stays open when the mousedown is inside its own tree', async () => {
    // popover.ts:209 uses `composedPath().includes(host)` rather than
    // `contains()`, because a click on the slotted trigger or on anything in
    // the shadow root would otherwise read as "outside" and close the panel
    // the user just interacted with.
    const el = await withTrigger();
    el.open();
    await el.updateComplete;
    await tick();

    container(el).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActive).toBe(true);
    el.close();
  });

  it('closes through the close button and says so with its own event', async () => {
    // Ported from popover.stories.ts WithContent. onPopoverCloseButton is
    // distinct from onPopoverClose — a consumer distinguishing "user dismissed
    // deliberately" from "closed for any reason" needs both to fire.
    const el = await withTrigger('dismissible');
    el.open();
    await el.updateComplete;
    await tick();

    let closes = 0;
    let closeButtons = 0;
    el.addEventListener('onPopoverClose', () => closes++);
    el.addEventListener('onPopoverCloseButton', () => closeButtons++);

    await userEvent.click(closeButton(el).shadowRoot!.querySelector('button') as HTMLElement);
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect([closes, closeButtons]).toEqual([1, 1]);
  });

  it('renders no close button unless isDismissible is set', async () => {
    const el = await withTrigger();
    expect(closeButton(el)).toBeNull();
  });

  it('stops listening for outside clicks once it is removed from the document', async () => {
    // popover.ts:155/164 add and remove a listener on `globalThis`, not on the
    // element — a missed removal leaks one listener per mount and keeps a
    // detached popover reacting to page clicks forever.
    const el = await withTrigger();
    el.open();
    await el.updateComplete;
    el.remove();

    let closes = 0;
    el.addEventListener('onPopoverClose', () => closes++);
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await tick();
    expect(closes).toBe(0);
  });

  it('opens from a NON-focusable slotted trigger by keyboard', async () => {
    // The trigger wrapper is a plain <div> carrying @click. A focusable slotted
    // control produces a click on Enter that bubbles up to it; an inert one had
    // NO keyboard path at all, so the component could not be opened without a
    // mouse (WCAG 2.1.1). Fixed 2026-08-25 with al-tooltip's existing pattern.
    const el = await fixture<ALPopover>(html`
      <al-popover><span slot="trigger">Open</span><p>Body</p></al-popover>
    `);
    await el.updateComplete;
    await tick();

    const trigger = el.shadowRoot!.querySelector('.al-c-popover__trigger') as HTMLElement;
    expect(trigger.getAttribute('tabindex'), 'an inert trigger needs its own tab stop').toBe('0');

    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    await tick();
    expect(el.isActive, 'Enter must open it').toBe(true);
  });

  it('does NOT add a second tab stop when the slotted trigger is already focusable', async () => {
    const el = await fixture<ALPopover>(html`
      <al-popover><al-button slot="trigger">Open</al-button><p>Body</p></al-popover>
    `);
    await el.updateComplete;
    await tick();

    const trigger = el.shadowRoot!.querySelector('.al-c-popover__trigger') as HTMLElement;
    expect(trigger.hasAttribute('tabindex'), 'the slotted button is the tab stop').toBe(false);
  });

  it('reports the open state on the trigger (aria-expanded)', async () => {
    // setAria() assigned `isExpanded` to the native <button> INSIDE al-button's
    // shadow root, where it is an inert expando, so no trigger ever said
    // whether its popover was open.
    const el = await withTrigger();
    const inner = el.querySelector('al-button')!.shadowRoot!.querySelector('button')!;
    expect(inner.getAttribute('aria-expanded')).toBe('false');
    el.open();
    await el.updateComplete;
    await (el.querySelector('al-button') as any).updateComplete;
    expect(inner.getAttribute('aria-expanded')).toBe('true');
  });

  it('gives an inert trigger button semantics and the open state', async () => {
    const el = await fixture<ALPopover>(html`<al-popover><span slot="trigger">Open</span><p>Body</p></al-popover>`);
    await el.updateComplete;
    await tick();
    const wrapper = triggerWrapper(el);
    expect(wrapper.getAttribute('role')).toBe('button');
    expect(wrapper.getAttribute('aria-expanded')).toBe('false');
    el.open();
    await el.updateComplete;
    expect(wrapper.getAttribute('aria-expanded')).toBe('true');
  });

  it('adds no button of its own inside an interactive host (no nested-interactive)', async () => {
    // Hosted by al-toggle-button, the host already renders role="button" and
    // opens the popover on Enter/Space; a second role="button" + tabindex on
    // the trigger wrapper nested one button in another (axe nested-interactive,
    // caught by the story-fixture sweep 2026-11-30) and added a second tab stop.
    const host = await fixture<HTMLDivElement>(html`
      <div role="button" tabindex="0"><al-popover><span slot="trigger">Open</span><p>Body</p></al-popover></div>
    `);
    const el = host.querySelector('al-popover') as ALPopover;
    await el.updateComplete;
    await tick();
    const wrapper = triggerWrapper(el);
    expect(wrapper.hasAttribute('role')).toBe(false);
    expect(wrapper.hasAttribute('tabindex')).toBe(false);
    expect(wrapper.hasAttribute('aria-expanded')).toBe(false);
  });

  it('takes a closed panel out of layout so it cannot widen the page', async () => {
    // Closed, the panel was only invisible: an absolutely positioned box at the
    // right edge still counted toward scrollable overflow (measured: 303px of
    // horizontal scroll from one closed account menu).
    const el = await withTrigger();
    expect(getComputedStyle(container(el)).display).toBe('none');
    el.open();
    await el.updateComplete;
    expect(getComputedStyle(container(el)).display).toBe('flex');
  });

  it('honours --al-popover-offset set on the host', async () => {
    // The component declared the hook on an inner element, which shadowed any
    // value set on the host. Wide viewport: below the small breakpoint the
    // panel is centred full-screen and no offset applies.
    await page.viewport(1280, 800);
    const el = await fixture<ALPopover>(html`
      <al-popover style="--al-popover-offset: 30px" .transitionDelay=${0}>
        <al-button slot="trigger">Open</al-button>
        <p>Body</p>
      </al-popover>
    `);
    await el.updateComplete;
    el.open();
    await el.updateComplete;
    await tick();
    const trigger = el.querySelector('al-button')!.getBoundingClientRect();
    const panel = container(el).getBoundingClientRect();
    expect(Math.round(panel.top - trigger.bottom)).toBe(30);
  });

  it('titles the panel with an h2 and names it only when a title renders', async () => {
    const titled = await withTrigger();
    const heading = titled.shadowRoot!.querySelector('al-heading') as any;
    expect(heading.getAttribute('tagName') ?? heading.tagName).toBe('h2');
    expect(container(titled).getAttribute('aria-labelledby')).toBeTruthy();

    const untitled = await fixture<ALPopover>(html`<al-popover><al-button slot="trigger">Open</al-button><p>Body</p></al-popover>`);
    await untitled.updateComplete;
    expect(container(untitled).hasAttribute('aria-labelledby'), 'no dangling reference').toBe(false);
  });
});

/**
 * The open panel renders in the top layer (controllers/top-layer.ts), so an `overflow: hidden`
 * ancestor no longer clips it (dashboards gap floating-clipped: a row-action menu in an al-table
 * showed one item inside a nested scrollbar; a card's header menu was cut at the card's edge).
 */
describe('al-popover in the top layer', () => {
  afterEach(() => overrideTopLayerSupport({}));

  const anchorBox = (el: ALPopover) => el.shadowRoot!.querySelector('.al-c-popover')!.getBoundingClientRect();
  /** Is the popover what the user sees (and would click) at this point? */
  const paintedAt = (el: ALPopover, x: number, y: number) => {
    const hit = document.elementFromPoint(x, y);
    return !!hit && (hit === el || el.contains(hit));
  };

  it('is not clipped by an overflow: hidden ancestor, and leaves the top layer when closed', async () => {
    await page.viewport(1280, 800);
    const box = await fixture<HTMLDivElement>(html`
      <div style="overflow: hidden; height: 64px; padding: 8px">
        <al-popover position="bottom-right" .transitionDelay=${0}>
          <al-button slot="trigger">Row actions</al-button>
          <p>Edit product</p>
          <p>Adjust stock</p>
          <p>Archive</p>
        </al-popover>
      </div>
    `);
    const el = box.querySelector('al-popover') as ALPopover;
    await el.updateComplete;
    el.open();
    await el.updateComplete;
    await tick();

    const panel = container(el).getBoundingClientRect();
    const clip = box.getBoundingClientRect();
    expect(container(el).matches(':popover-open')).toBe(true);
    expect(panel.bottom, 'the panel reaches past the clipping box').toBeGreaterThan(clip.bottom + 20);
    expect(paintedAt(el, panel.left + 10, clip.bottom + 10), 'painted below the clipping box').toBe(true);

    el.close();
    await el.updateComplete;
    expect(container(el).matches(':popover-open')).toBe(false);
  });

  /*
   * Each placement, measured against the popover's own box with --al-popover-offset: 10px. The
   * same table runs three ways: CSS anchor positioning (what Chromium ships), the measured
   * fallback (no anchor positioning), and no Popover API at all, which is the absolutely
   * positioned original. All three must agree, so the top layer reproduces the original geometry.
   */
  const expectations: Record<string, (p: DOMRect, a: DOMRect) => Array<[string, number, number]>> = {
    'bottom-left': (p, a) => [['top', p.top, a.bottom + 10], ['right', p.right, a.right]],
    'bottom-center': (p, a) => [['top', p.top, a.bottom + 10], ['centre', (p.left + p.right) / 2, (a.left + a.right) / 2]],
    'bottom-right': (p, a) => [['top', p.top, a.bottom + 10], ['left', p.left, a.left]],
    'top-left': (p, a) => [['bottom', p.bottom, a.top - 10], ['right', p.right, a.right]],
    'top-center': (p, a) => [['bottom', p.bottom, a.top - 10], ['centre', (p.left + p.right) / 2, (a.left + a.right) / 2]],
    'top-right': (p, a) => [['bottom', p.bottom, a.top - 10], ['left', p.left, a.left]],
    left: (p, a) => [['right', p.right, a.left - 10], ['top', p.top, a.top]],
    'left-top': (p, a) => [['right', p.right, a.left - 10], ['bottom', p.bottom, a.bottom]],
    right: (p, a) => [['left', p.left, a.right + 10], ['top', p.top, a.top]],
    'right-top': (p, a) => [['left', p.left, a.right + 10], ['bottom', p.bottom, a.bottom]]
  };

  for (const mode of ['anchor positioning', 'measured fallback', 'no Popover API'] as const) {
    it(`places all ten positions against the trigger (${mode})`, async () => {
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      if (mode === 'no Popover API') overrideTopLayerSupport({ popover: false });
      await page.viewport(1280, 800);
      const wrap = await fixture<HTMLDivElement>(html`
        <div style="padding: 320px 0 0 560px">
          <al-popover style="--al-popover-offset: 10px" .transitionDelay=${0}>
            <al-button slot="trigger">Options</al-button>
            <p>Body</p>
          </al-popover>
        </div>
      `);
      const el = wrap.querySelector('al-popover') as ALPopover;
      await el.updateComplete;
      el.open();
      await el.updateComplete;
      expect(container(el).matches('[popover]'), 'top layer used').toBe(mode !== 'no Popover API');

      for (const [position, expected] of Object.entries(expectations)) {
        el.position = position as ALPopover['position'];
        await el.updateComplete;
        await new Promise((r) => requestAnimationFrame(r));
        await new Promise((r) => requestAnimationFrame(r));
        for (const [edge, actual, want] of expected(container(el).getBoundingClientRect(), anchorBox(el))) {
          expect(Math.round(actual), `${position}: ${edge}`).toBe(Math.round(want));
        }
      }
      el.close();
      await el.updateComplete;
    });
  }

  it('mirrors in right-to-left: bottom-right aligns the start (right) edges', async () => {
    await page.viewport(1280, 800);
    const wrap = await fixture<HTMLDivElement>(html`
      <div dir="rtl" style="padding: 200px 480px 0 0">
        <al-popover position="bottom-right" .transitionDelay=${0}>
          <al-button slot="trigger">Options</al-button>
          <p>Body</p>
        </al-popover>
      </div>
    `);
    const el = wrap.querySelector('al-popover') as ALPopover;
    await el.updateComplete;
    el.open();
    await el.updateComplete;
    expect(Math.round(container(el).getBoundingClientRect().right)).toBe(Math.round(anchorBox(el).right));
  });

  /*
   * The example apps' account menu: `--al-popover-offset: 0; --al-popover-shift: 0` (UNITLESS) on a
   * wrapper around a top-right menu popover. A unitless 0 made `calc(<length> + 0)` invalid, every
   * inset fell back to auto and the menu opened at the viewport's top-left (review 2026-11-29).
   */
  for (const mode of ['anchor positioning', 'measured fallback', 'no Popover API'] as const) {
    it(`accepts a unitless 0 for --al-popover-offset and --al-popover-shift (${mode})`, async () => {
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      if (mode === 'no Popover API') overrideTopLayerSupport({ popover: false });
      await page.viewport(1280, 800);
      const wrap = await fixture<HTMLDivElement>(html`
        <div style="padding: 420px 0 0 300px">
          <div style="width: 260px; --al-popover-offset: 0; --al-popover-shift: 0">
            <al-popover position="top-right" variant="menu" .transitionDelay=${0}>
              <al-button slot="trigger">TJ Pitre</al-button>
              <p>Profile</p>
              <p>Sign out</p>
            </al-popover>
          </div>
        </div>
      `);
      const el = wrap.querySelector('al-popover') as ALPopover;
      await el.updateComplete;
      el.open();
      await el.updateComplete;
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
      const p = container(el).getBoundingClientRect();
      const a = anchorBox(el);
      expect(Math.round(p.bottom), 'the menu sits right above the trigger').toBe(Math.round(a.top));
      expect(Math.round(p.left), 'start edges aligned').toBe(Math.round(a.left));
      el.close();
      await el.updateComplete;
    });
  }

  for (const mode of ['anchor positioning', 'measured fallback'] as const) {
    it(`opens above its trigger when the panel would run past the end of the page (${mode})`, async () => {
      // A top-layer panel adds nothing to the page's scrollable overflow, so a panel opening below
      // the last row of a page scrolled to its end could never be scrolled into view (review 2026-11-29).
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      await page.viewport(1024, 600);
      const wrap = await fixture<HTMLDivElement>(html`
        <div>
          <div style="height: 1400px"></div>
          <al-popover style="--al-popover-offset: 8px" .transitionDelay=${0}>
            <al-button slot="trigger">Row actions</al-button>
            <p>Edit product</p><p>Adjust stock</p><p>Duplicate</p><p>Move</p><p>Archive</p><p>Delete</p>
          </al-popover>
        </div>
      `);
      const el = wrap.querySelector('al-popover') as ALPopover;
      await el.updateComplete;
      const scroller = document.scrollingElement!;
      scroller.scrollTop = scroller.scrollHeight;
      try {
        await new Promise((r) => requestAnimationFrame(r));
        el.open();
        await el.updateComplete;
        await new Promise((r) => requestAnimationFrame(r));
        await new Promise((r) => requestAnimationFrame(r));
        const p = container(el).getBoundingClientRect();
        const a = anchorBox(el);
        expect(p.height, 'the panel has content').toBeGreaterThan(100);
        expect(Math.round(p.bottom), 'above the trigger, with the offset').toBe(Math.round(a.top - 8));
        expect(p.bottom).toBeLessThanOrEqual(window.innerHeight);
        el.close();
        await el.updateComplete;
        expect(container(el).style.getPropertyValue('inset-block'), 'closing undoes the flip').toBe('');
      } finally {
        scroller.scrollTop = 0;
        await page.viewport(1280, 800);
      }
    });
  }

  it('closes when a modal makes it inert, and does not come back after (review 2026-11-29)', async () => {
    await page.viewport(1280, 800);
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="padding: 200px 0 0 400px">
        <al-popover .transitionDelay=${0}><al-button slot="trigger">Account</al-button><p>Sign out</p></al-popover>
      </div>
    `);
    const el = wrap.querySelector('al-popover') as ALPopover;
    await el.updateComplete;
    el.open();
    await el.updateComplete;
    expect(container(el).matches(':popover-open')).toBe(true);
    let closed = 0;
    el.addEventListener('onPopoverClose', () => (closed += 1));
    wrap.setAttribute('inert', ''); // what an opening al-dialog's setOutsideInert() does
    await tick();
    expect(container(el).matches(':popover-open'), 'not painted over the modal').toBe(false);
    expect(el.isActive, 'closed, as its own dismissal closes it').toBe(false);
    expect(closed, 'onPopoverClose fired once').toBe(1);
    wrap.removeAttribute('inert');
    await tick();
    expect(container(el).matches(':popover-open'), 'it does not reappear when the modal lets go').toBe(false);
  });

  it('is not painted over an al-dialog opened while it is open (review 2026-11-29)', async () => {
    // al-dialog is a z-index layer; a panel still in the top layer painted over its scrim and surface.
    await page.viewport(1280, 800);
    const wrap = await fixture<HTMLDivElement>(html`
      <div>
        <div style="padding: 200px 0 0 400px">
          <al-popover .transitionDelay=${0}><al-button slot="trigger">Account</al-button><p>Sign out</p></al-popover>
        </div>
        <al-dialog heading="Sign out?" .transitionDelay=${0}><p>You will be signed out.</p></al-dialog>
      </div>
    `);
    const el = wrap.querySelector('al-popover') as ALPopover;
    const dialog = wrap.querySelector('al-dialog') as any;
    await el.updateComplete;
    el.open();
    await el.updateComplete;
    expect(container(el).matches(':popover-open')).toBe(true);
    dialog.open();
    await dialog.updateComplete;
    await tick();
    expect(container(el).matches(':popover-open'), 'out of the top layer while the dialog is open').toBe(false);
    expect(el.isActive, 'closed when the dialog opened over it').toBe(false);
    dialog.close();
    await dialog.updateComplete;
    await tick();
    expect(container(el).matches(':popover-open'), 'back once the dialog lets go').toBe(el.isActive);
  });

  it('keeps the full-screen panel on small viewports', async () => {
    await page.viewport(400, 700);
    const el = await withTrigger();
    el.open();
    await el.updateComplete;
    const panel = container(el).getBoundingClientRect();
    expect(container(el).matches(':popover-open')).toBe(true);
    expect(Math.round(panel.width)).toBe(400);
    el.close();
    await el.updateComplete;
    await page.viewport(1280, 800);
  });
});

// The component's own source, as text (Vite `?raw`), for the declared-API test below.
import popoverSource from './popover.ts?raw';

describe('al-popover surface and named default (triage 2026-11-29)', () => {
  it('paints its own foreground, so panel copy never takes the colour of the region it opens from', async () => {
    // Same defect and fix as al-dialog: the container paints the surface
    // background (background-neutral-default) but set no `color`, so its
    // heading and slotted body inherited the trigger's ancestors' colour.
    // Opened from an inverse or dark region that is light text on the light
    // surface (WCAG 1.4.3).
    const probe = await fixture<HTMLElement>(html`<span style="color: var(--al-theme-color-content-neutral-default)"></span>`);
    const expected = getComputedStyle(probe).color;
    const host = await fixture<HTMLElement>(html`
      <div style="color: rgb(250, 250, 250)">
        <al-popover heading="Options" .transitionDelay=${0}>
          <al-button slot="trigger">Open</al-button>
          <p>Body</p>
        </al-popover>
      </div>
    `);
    const el = host.querySelector('al-popover') as ALPopover;
    await el.updateComplete;
    triggerWrapper(el).click();
    await el.updateComplete;
    await tick();
    expect(expected, 'the probe must resolve to a real colour').not.toBe('rgb(250, 250, 250)');
    expect(getComputedStyle(container(el)).color).toBe(expected);
    expect(getComputedStyle(el.querySelector('p')!).color, 'slotted body copy').toBe(expected);
  });

  it('declares `default` as a real value of variant, rendering exactly like the omitted attribute', async () => {
    // A one-literal type (`variant: 'menu'`) gives the omitted value no name, so
    // the CEM, schemas, contract enum and React types carried no enum at all and
    // the Figma Variant=Default|Menu axis was never compared. Same fix as #42 and
    // al-card. Additive: `default` gets no modifier class.
    const union = (/accessor\s+variant\s*:\s*([^;=]+)[;=]/.exec(popoverSource)?.[1] ?? '')
      .split('|').map((p) => p.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean).sort();
    expect(union).toEqual(['default', 'menu']);
    const named = await fixture<ALPopover>(html`<al-popover variant="default" heading="H"><p>Body</p></al-popover>`);
    const omitted = await fixture<ALPopover>(html`<al-popover heading="H"><p>Body</p></al-popover>`);
    await named.updateComplete; await omitted.updateComplete;
    expect(container(named).className).toBe(container(omitted).className);
    expect(named.shadowRoot!.querySelector('.al-c-popover')!.className).toBe(omitted.shadowRoot!.querySelector('.al-c-popover')!.className);
  });
});
