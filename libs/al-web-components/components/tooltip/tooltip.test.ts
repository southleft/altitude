import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { afterEach, describe, expect, it } from 'vitest';
import { overrideTopLayerSupport } from '../../controllers/top-layer';
import './tooltip';
import '../button/button';
import type { ALTooltip } from './tooltip';

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const trigger = (el: ALTooltip) => el.shadowRoot!.querySelector('.al-c-tooltip__trigger') as HTMLElement;
const panel = (el: ALTooltip) => el.shadowRoot!.querySelector('.al-c-tooltip__container') as HTMLElement;

const simple = async () => {
  const el = await fixture<ALTooltip>(html`
    <al-tooltip><span slot="trigger">?</span>More information</al-tooltip>
  `);
  await el.updateComplete;
  await tick();
  return el;
};

/**
 * Keydown handling lives on the tooltip's root wrapper (tooltip.ts:343), so a
 * key press only reaches it if it is `composed` - a plain non-composed event
 * dispatched inside the shadow root never crosses back out to that listener.
 */
const press = (el: ALTooltip, code: string) =>
  trigger(el).dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, composed: true }));

describe('al-tooltip', () => {
  it('describes its own trigger with an id that resolves inside the same root', async () => {
    const el = await fixture<ALTooltip>(html`
      <al-tooltip><span slot="trigger">?</span>More information</al-tooltip>
    `);
    await el.updateComplete;
    await tick();

    const describedBy = trigger(el).getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(panel(el).id).toBe(describedBy);
    expect(panel(el).getAttribute('role')).toBe('tooltip');
    // Both ends of the IDREF are in the SAME shadow root, which is the only
    // way an IDREF can resolve at all.
    expect(trigger(el).getRootNode()).toBe(panel(el).getRootNode());
  });

  it('gives a non-focusable slotted trigger a tab stop', async () => {
    const el = await fixture<ALTooltip>(html`
      <al-tooltip><span slot="trigger">?</span>More information</al-tooltip>
    `);
    await el.updateComplete;
    await tick();
    expect(trigger(el).getAttribute('tabindex')).toBe('0');
  });

  it('does NOT add a second tab stop when the slotted trigger is already focusable', async () => {
    // tooltip.ts:158-171 — the wrapper used to be unconditionally
    // tabindex="0", so `<al-button slot="trigger">` produced two tab stops for
    // one control.
    const el = await fixture<ALTooltip>(html`
      <al-tooltip><al-button slot="trigger">Help</al-button>More information</al-tooltip>
    `);
    await el.updateComplete;
    await tick();
    expect(trigger(el).hasAttribute('tabindex')).toBe(false);
  });

  it('hides the panel from the accessibility tree until it is shown', async () => {
    const el = await fixture<ALTooltip>(html`
      <al-tooltip><span slot="trigger">?</span>More information</al-tooltip>
    `);
    await el.updateComplete;
    await tick();
    expect(panel(el).getAttribute('aria-hidden')).toBe('true');

    trigger(el).click();
    await el.updateComplete;
    expect(panel(el).getAttribute('aria-hidden')).toBe('false');
  });

  it('KNOWN LIMITATION: the IDREF cannot reach a slotted focusable trigger', async () => {
    // Stated in the a11y commit as partial and not solved: aria-describedby is
    // on the tooltip's OWN wrapper, and an IDREF cannot cross a shadow
    // boundary, so the <al-button>'s inner <button> - the thing that actually
    // takes focus - is not described. This test exists so the day someone
    // solves it, they are told which assertion to update, rather than the gap
    // living only in a commit message.
    const el = await fixture<ALTooltip>(html`
      <al-tooltip><al-button slot="trigger">Help</al-button>More information</al-tooltip>
    `);
    await el.updateComplete;
    await tick();
    const focusable = el.querySelector('al-button')!.shadowRoot!.querySelector('button')!;
    expect(
      focusable.getAttribute('aria-describedby'),
      'if this is no longer null the limitation was fixed - update this test'
    ).toBeNull();
  });
  it('opens on hover and closes again when the pointer leaves', async () => {
    // Ported from tooltip.stories.ts Default and PositionDynamic (which hovered
    // four differently positioned tooltips and asserted the same one thing
    // about each). tooltip.ts:127-128 binds mouseover/mouseout on the HOST, not
    // on the trigger, so the listener sees the retargeted event.
    const el = await simple();
    expect(el.isActive).toBeFalsy();

    await userEvent.hover(trigger(el));
    await el.updateComplete;
    expect(el.isActive).toBe(true);
    expect(panel(el).getAttribute('aria-hidden')).toBe('false');

    await userEvent.unhover(trigger(el));
    await el.updateComplete;
    expect(el.isActive).toBe(false);
    expect(panel(el).getAttribute('aria-hidden')).toBe('true');
  });

  it('opens on focus, so the tooltip is reachable without a pointer', async () => {
    // tooltip.ts:273-277. Hover-only is the classic WCAG 1.4.13 failure; this
    // is the assertion none of the three play functions made.
    const el = await simple();
    trigger(el).focus();
    await el.updateComplete;
    expect(el.isActive).toBe(true);
  });

  it('opens when a slotted focusable trigger takes focus, and closes when focus leaves', async () => {
    // The wrapper listened for `focus`, which does not bubble, so a focusable
    // slotted trigger (an <al-button>) took focus and the tooltip never
    // opened: keyboard users got nothing.
    const wrap = await fixture<HTMLDivElement>(html`
      <div>
        <al-tooltip><al-button slot="trigger">Copy SKU</al-button>Copy to the clipboard</al-tooltip>
        <button class="after">Next</button>
      </div>
    `);
    const el = wrap.querySelector('al-tooltip') as ALTooltip;
    await el.updateComplete;
    await tick();
    const focusable = el.querySelector('al-button')!.shadowRoot!.querySelector('button')!;

    focusable.focus();
    await el.updateComplete;
    expect(el.isActive, 'focus opens it').toBe(true);

    (wrap.querySelector('.after') as HTMLButtonElement).focus();
    await el.updateComplete;
    expect(el.isActive, 'focus leaving the trigger closes it').toBe(false);
  });

  it('turns the arrow off with hasArrow="false"', async () => {
    // hasArrow defaults to true, and Lit's Boolean converter reads every
    // attribute value as true, so the arrow could not be turned off in markup.
    const el = await fixture<ALTooltip>(html`
      <al-tooltip hasArrow="false"><span slot="trigger">?</span>More information</al-tooltip>
    `);
    await el.updateComplete;
    expect(el.hasArrow).toBe(false);
    expect(el.shadowRoot!.querySelector('.al-c-tooltip')!.classList.contains('al-has-arrow')).toBe(false);
  });

  it('toggles on click', async () => {
    // Ported from tooltip.stories.ts VisibleOnClick, which clicked three times.
    const el = await simple();
    expect(el.isActive, 'starts undefined, not false - the property is never initialised').toBeUndefined();

    trigger(el).click();
    await el.updateComplete;
    expect(el.isActive).toBe(true);

    trigger(el).click();
    await el.updateComplete;
    expect(el.isActive).toBe(false);
  });

  it('toggles on Enter and on Space', async () => {
    for (const code of ['Enter', 'Space']) {
      const el = await simple();
      press(el, code);
      await el.updateComplete;
      expect(el.isActive, `${code} opens`).toBe(true);

      press(el, code);
      await el.updateComplete;
      expect(el.isActive, `${code} closes`).toBe(false);
    }
  });

  it('closes on Escape and on Tab, but only while it is open', async () => {
    // tooltip.ts:239-242 - Tab dismisses because focus is leaving the trigger,
    // and the guard on `isActive` keeps a stray Escape elsewhere on the page
    // from firing a spurious onTooltipClose.
    for (const code of ['Escape', 'Tab']) {
      const el = await simple();
      let closes = 0;
      el.addEventListener('onTooltipClose', () => closes++);

      press(el, code);
      await el.updateComplete;
      expect(closes, `${code} while closed must be inert`).toBe(0);

      el.open();
      await el.updateComplete;
      press(el, code);
      await el.updateComplete;
      expect(el.isActive, `${code} closes an open tooltip`).toBe(false);
      expect(closes).toBe(1);
    }
  });

  it('ignores hover and focus entirely when it is interactive', async () => {
    // tooltip.ts:253-277 - an interactive tooltip holds content the user has to
    // be able to move the pointer INTO, so the hover-out that would normally
    // dismiss it has to be disabled along with the hover-in.
    const el = await fixture<ALTooltip>(html`
      <al-tooltip isInteractive><span slot="trigger">?</span>More information</al-tooltip>
    `);
    await el.updateComplete;
    await tick();

    await userEvent.hover(trigger(el));
    await el.updateComplete;
    expect(el.isActive).toBeFalsy();

    trigger(el).focus();
    await el.updateComplete;
    expect(el.isActive).toBeFalsy();

    // Click still works - that is how an interactive tooltip is opened.
    trigger(el).click();
    await el.updateComplete;
    expect(el.isActive).toBe(true);
  });

  it('closes when a mousedown lands outside it', async () => {
    const el = await simple();
    el.open();
    await el.updateComplete;

    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(el.isActive).toBe(false);
  });

  it('keeps the panel out of the layout while closed, not just out of the a11y tree', async () => {
    // tooltip.ts:356 sets `display: none` alongside aria-hidden. A panel that
    // was only aria-hidden would still occupy space and still be hit-testable.
    // Driven explicitly rather than read off a fresh mount: a preceding test
    // leaves Playwright's cursor parked where it last hovered, the new fixture
    // mounts under it, and the tooltip legitimately opens on that real
    // mouseover. Asserting both directions from a known state is
    // order-independent and covers the same branch.
    const el = await simple();
    el.open();
    await el.updateComplete;
    expect(panel(el).getAttribute('style')).not.toContain('display: none');

    el.close();
    await el.updateComplete;
    expect(panel(el).getAttribute('style')).toContain('display: none');
  });

  it('stops listening for outside clicks once it is removed from the document', async () => {
    // tooltip.ts:126/139 add and remove a listener on `globalThis` - a missed
    // removal leaks one listener per mount.
    const el = await simple();
    el.open();
    await el.updateComplete;
    el.remove();

    let closes = 0;
    el.addEventListener('onTooltipClose', () => closes++);
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, composed: true }));
    await tick();
    expect(closes).toBe(0);
  });
});

/** The shown panel renders in the top layer (controllers/top-layer.ts; dashboards gap floating-clipped). */
describe('al-tooltip in the top layer', () => {
  afterEach(() => overrideTopLayerSupport({}));

  const anchorBox = (el: ALTooltip) => el.shadowRoot!.querySelector('.al-c-tooltip')!.getBoundingClientRect();

  it('is not cut off by an overflow: hidden ancestor', async () => {
    // A card header's info icon with the default `top` tooltip: the card's top edge used to cut it.
    const box = await fixture<HTMLDivElement>(html`
      <div style="margin: 80px 0 0 160px; overflow: hidden; padding: 4px">
        <al-tooltip><span slot="trigger">Low stock</span>Items below their reorder point in every warehouse</al-tooltip>
      </div>
    `);
    const el = box.querySelector('al-tooltip') as ALTooltip;
    await el.updateComplete;
    el.open();
    await el.updateComplete;
    await tick(400); // the fade-in: a box that is still `visibility: hidden` is not hit-testable
    const p = panel(el).getBoundingClientRect();
    expect(panel(el).matches(':popover-open')).toBe(true);
    expect(p.bottom, 'the panel sits above the clipping box').toBeLessThan(box.getBoundingClientRect().top);
    const hit = document.elementFromPoint(p.left + 10, p.top + p.height / 2);
    expect(hit === el || el.contains(hit), 'painted above the clipping box').toBe(true);
    el.close();
    await el.updateComplete;
    expect(panel(el).matches(':popover-open')).toBe(false);
  });

  /* Each side against the trigger, offset 10px (the arrow's), in the three modes; all must agree. */
  const expectations: Record<string, (p: DOMRect, a: DOMRect) => Array<[string, number, number]>> = {
    top: (p, a) => [['bottom', p.bottom, a.top - 10], ['centre', (p.left + p.right) / 2, (a.left + a.right) / 2]],
    bottom: (p, a) => [['top', p.top, a.bottom + 10], ['centre', (p.left + p.right) / 2, (a.left + a.right) / 2]],
    left: (p, a) => [['right', p.right, a.left - 10], ['middle', (p.top + p.bottom) / 2, (a.top + a.bottom) / 2]],
    right: (p, a) => [['left', p.left, a.right + 10], ['middle', (p.top + p.bottom) / 2, (a.top + a.bottom) / 2]]
  };

  for (const mode of ['anchor positioning', 'measured fallback', 'no Popover API'] as const) {
    it(`opens on each side of the trigger (${mode})`, async () => {
      if (mode === 'measured fallback') overrideTopLayerSupport({ anchor: false });
      if (mode === 'no Popover API') overrideTopLayerSupport({ popover: false });
      const wrap = await fixture<HTMLDivElement>(html`
        <div style="padding: 200px 0 0 200px"><al-tooltip><span slot="trigger">Reorder point</span>Stock level that triggers a purchase order</al-tooltip></div>
      `);
      const el = wrap.querySelector('al-tooltip') as ALTooltip;
      await el.updateComplete;
      el.open();
      for (const [position, expected] of Object.entries(expectations)) {
        el.position = position as ALTooltip['position'];
        await el.updateComplete;
        await new Promise((r) => requestAnimationFrame(r));
        await new Promise((r) => requestAnimationFrame(r));
        for (const [edge, actual, want] of expected(panel(el).getBoundingClientRect(), anchorBox(el))) {
          expect(Math.round(actual), `${position}: ${edge}`).toBe(Math.round(want));
        }
      }
      el.close();
      await el.updateComplete;
    });
  }

  it('is placed on its trigger every time it re-opens without anchor positioning (review 2026-11-29)', async () => {
    // The panel's `style` binding used to rewrite the whole attribute on each open and close,
    // deleting the measured --al-anchor-* values; an unchanged trigger was never measured again,
    // so the second opening sat at the viewport's top-left corner.
    overrideTopLayerSupport({ anchor: false });
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="padding: 200px 0 0 300px"><al-tooltip position="bottom"><span slot="trigger">Reorder point</span>Stock level that triggers a purchase order</al-tooltip></div>
    `);
    const el = wrap.querySelector('al-tooltip') as ALTooltip;
    await el.updateComplete;
    // Emulate a browser without anchor positioning in full: Chromium would otherwise still place
    // the panel through the stylesheet's `@supports (anchor-name…)` block.
    const dropAnchorRules = (rules: CSSRuleList) => {
      for (let i = rules.length - 1; i >= 0; i--) {
        const rule = rules[i] as CSSRule & { cssRules?: CSSRuleList; deleteRule?: (i: number) => void };
        if (rule instanceof CSSSupportsRule && rule.conditionText.includes('anchor-name')) (rule.parentRule as any ?? rule.parentStyleSheet)!.deleteRule(i);
        else if (rule.cssRules) dropAnchorRules(rule.cssRules);
      }
    };
    // On copies: the adopted sheets are shared by every al-tooltip.
    el.shadowRoot!.adoptedStyleSheets = el.shadowRoot!.adoptedStyleSheets.map((sheet) => {
      const copy = new CSSStyleSheet();
      copy.replaceSync([...sheet.cssRules].map((rule) => rule.cssText).join('\n'));
      dropAnchorRules(copy.cssRules);
      return copy;
    });
    for (let opening = 1; opening <= 3; opening++) {
      el.open();
      await el.updateComplete;
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => requestAnimationFrame(r));
      expect(panel(el).style.getPropertyValue('--al-anchor-bs-e'), `opening ${opening}: measured values on the panel`).not.toBe('');
      const p = panel(el).getBoundingClientRect();
      const a = anchorBox(el);
      expect(Math.round(p.top), `opening ${opening}: top`).toBe(Math.round(a.bottom + 10));
      expect(Math.round((p.left + p.right) / 2), `opening ${opening}: centre`).toBe(Math.round((a.left + a.right) / 2));
      el.close();
      await el.updateComplete;
      await new Promise((r) => requestAnimationFrame(r));
    }
  });
});
