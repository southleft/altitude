import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './progress';
import type { ALProgress } from './progress';

const bar = (el: ALProgress) => el.shadowRoot!.querySelector('[role="progressbar"]') as HTMLElement;
const label = (el: ALProgress) => el.shadowRoot!.querySelector('.al-c-progress__label') as HTMLElement;
const fill = (el: ALProgress) => el.shadowRoot!.querySelector('.al-c-progress__fill') as HTMLElement;

describe('al-progress', () => {
  // progress.stories.ts has 22 `play` functions and NOT ONE ASSERTION between
  // them — every one just calls `updateProgress()`, a setInterval that drives
  // `change()` so the Storybook snapshot has something moving in it. They are
  // animation drivers, not tests. What they exercised without ever checking is
  // `change()`, so that is what is pinned here.

  it('advances currentProgress by the requested delta and stops at endProgress', async () => {
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${0} .endProgress=${100}></al-progress>`);
    await el.updateComplete;

    el.change(10);
    expect(el.currentProgress).toBe(10);

    el.change(10);
    expect(el.currentProgress).toBe(20);

    // Run past the end. `change()` guards on `currentProgress < endProgress`,
    // so the last step lands exactly on 100 and every later call is a no-op —
    // the interval in the stories relied on that to terminate itself.
    for (let i = 0; i < 20; i++) el.change(10);
    expect(el.currentProgress).toBe(100);
  });

  it('counts DOWN when endProgress is below the starting value', async () => {
    // progress.ts:246 derives `isReversed` in firstUpdated from the initial
    // values — there is no `reversed` prop. A caller that set the properties
    // AFTER first render would silently get a forward bar.
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${100} .endProgress=${0}></al-progress>`);
    await el.updateComplete;

    el.change(-10);
    expect(el.currentProgress).toBe(90);

    for (let i = 0; i < 20; i++) el.change(-10);
    expect(el.currentProgress).toBe(0);
  });

  it('publishes the current value on the progressbar role for assistive technology', async () => {
    // The visible label is opt-in (`showLabel`), so aria-valuenow is the only
    // thing a screen reader has. It has to track `change()`, not just the
    // initial render.
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${0} .endProgress=${100}></al-progress>`);
    await el.updateComplete;
    expect(bar(el).getAttribute('aria-valuenow')).toBe('0');
    expect(bar(el).getAttribute('aria-label')).toBe('progress');

    el.change(25);
    await el.updateComplete;
    expect(bar(el).getAttribute('aria-valuenow')).toBe('25');
  });

  it('publishes the range the fill is drawn against, so AT computes the same percentage', async () => {
    // Only aria-valuenow was rendered, which assistive technology reads against
    // an implied 0-100: 3 of 10 was announced as 3%.
    const el = await fixture<ALProgress>(html`<al-progress labelType="ratio" .currentProgress=${3} .endProgress=${10}></al-progress>`);
    await el.updateComplete;
    expect(bar(el).getAttribute('aria-valuemin')).toBe('0');
    expect(bar(el).getAttribute('aria-valuemax')).toBe('10');
    expect(bar(el).getAttribute('aria-valuenow')).toBe('3');
    expect(bar(el).getAttribute('aria-valuetext')).toBe('3 / 10');
  });

  it('fills a countdown against its starting value', async () => {
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${60} .endProgress=${0}></al-progress>`);
    await el.updateComplete;
    expect(bar(el).getAttribute('aria-valuemax')).toBe('60');
    expect(bar(el).getAttribute('aria-valuetext')).toBe('100%');
  });

  it('renders the percentage label by default and a ratio when labelType is set', async () => {
    const pct = await fixture<ALProgress>(html`<al-progress showLabel .currentProgress=${0} .endProgress=${200}></al-progress>`);
    await pct.updateComplete;
    pct.change(50);
    await pct.updateComplete;
    expect(label(pct).textContent!.trim()).toBe('25%');

    const ratio = await fixture<ALProgress>(
      html`<al-progress showLabel labelType="ratio" .currentProgress=${0} .endProgress=${200}></al-progress>`
    );
    await ratio.updateComplete;
    ratio.change(50);
    await ratio.updateComplete;
    expect(label(ratio).textContent!.trim()).toBe('50 / 200');
  });

  it('keeps the label in the accessibility tree when showLabel is off', async () => {
    // The label node is rendered either way and only visually hidden —
    // dropping it entirely would take the text out of the a11y tree.
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${10} .endProgress=${100}></al-progress>`);
    await el.updateComplete;
    expect(label(el)).not.toBeNull();
    expect(label(el).className).toContain('al-is-u-vishidden');
    expect(el.shadowRoot!.querySelector('.al-c-progress')!.className).not.toContain('al-has-label');
  });

  it('drives the bar width from the percentage, not the raw value', async () => {
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${0} .endProgress=${50}></al-progress>`);
    await el.updateComplete;
    el.change(25);
    await el.updateComplete;
    expect(fill(el).getAttribute('style')).toContain('width: 50%');
  });

  it('reports the rendered label with every onProgressChange', async () => {
    // progress.ts:288-294 — the label travels in the event so a sibling
    // component can display it without reaching into this shadow root.
    const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${0} .endProgress=${100}></al-progress>`);
    await el.updateComplete;
    const seen: unknown[] = [];
    el.addEventListener('onProgressChange', (e) => seen.push((e as CustomEvent).detail.label));

    el.change(40);
    el.change(10);
    expect(seen).toEqual(['40%', '50%']);
  });

  it('renders an svg circle instead of a bar when isCircle is set', async () => {
    const el = await fixture<ALProgress>(html`<al-progress isCircle .currentProgress=${0} .endProgress=${100}></al-progress>`);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.al-c-progress__fill--circle circle')).not.toBeNull();
    expect(fill(el), 'the linear bar must not also render').toBeNull();
  });

  describe('reflects currentProgress without change()', () => {
    // The fill was driven only by `change()` and the duration animation: a
    // progress declared as `<al-progress currentProgress="40">`, or one whose
    // property was assigned later, rendered an empty bar and a "0%" label.

    it('draws the fill from the currentProgress attribute on first render', async () => {
      const el = await fixture<ALProgress>(html`<al-progress showLabel currentProgress="40"></al-progress>`);
      await el.updateComplete;
      expect(fill(el).getAttribute('style')).toContain('width: 40%');
      expect(label(el).textContent!.trim()).toBe('40%');
    });

    it('scales the first-render fill against endProgress', async () => {
      const el = await fixture<ALProgress>(html`<al-progress .currentProgress=${50} .endProgress=${200}></al-progress>`);
      await el.updateComplete;
      expect(fill(el).getAttribute('style')).toContain('width: 25%');
    });

    it('follows later property assignments', async () => {
      const el = await fixture<ALProgress>(html`<al-progress showLabel></al-progress>`);
      await el.updateComplete;
      expect(fill(el).getAttribute('style')).toContain('width: 0%');

      el.currentProgress = 70;
      await el.updateComplete;
      expect(fill(el).getAttribute('style')).toContain('width: 70%');
      expect(label(el).textContent!.trim()).toBe('70%');

      el.setAttribute('currentprogress', '15');
      await el.updateComplete;
      expect(fill(el).getAttribute('style')).toContain('width: 15%');
    });

    it('draws the circular fill from currentProgress on first render and on update', async () => {
      const el = await fixture<ALProgress>(html`<al-progress isCircle currentProgress="50"></al-progress>`);
      await el.updateComplete;
      const circle = () => el.shadowRoot!.querySelector('.al-c-progress__fill--circle circle') as SVGCircleElement;
      const circumference = 2 * Math.PI * 8;
      expect(parseFloat(circle().style.strokeDashoffset)).toBeCloseTo(circumference / 2, 3);

      el.currentProgress = 100;
      await el.updateComplete;
      expect(parseFloat(circle().style.strokeDashoffset)).toBeCloseTo(0, 3);
    });

    it('starts a reversed bar full', async () => {
      const el = await fixture<ALProgress>(html`<al-progress showLabel .currentProgress=${100} .endProgress=${0}></al-progress>`);
      await el.updateComplete;
      expect(fill(el).getAttribute('style')).toContain('width: 100%');
      expect(label(el).textContent!.trim()).toBe('100%');
    });
  });

  it('sets its label in body-sm, whatever text surrounds the bar', async () => {
    // The component owns its readout (triage decision #2). The label set only a
    // colour, so it inherited the page's body-md (16/24), or whatever its
    // container used, while the Figma set draws it in body-sm (14/20).
    const probe = await fixture<HTMLElement>(html`
      <span style="font: var(--al-semantic-typography-font-weight-regular) var(--al-semantic-typography-body-sm-font-size)/var(--al-semantic-typography-body-sm-line-height) var(--al-semantic-typography-body-sm-font-family); letter-spacing: var(--al-semantic-typography-letter-spacing-normal)">45%</span>
    `);
    const want = getComputedStyle(probe);
    const typeOf = (cs: CSSStyleDeclaration) => [cs.fontFamily, cs.fontSize, cs.lineHeight, cs.fontWeight, cs.letterSpacing];
    expect(want.fontSize, 'body-sm resolves').toBe('14px');

    for (const context of ['font: 700 22px/40px serif; letter-spacing: 3px', '']) {
      const host = await fixture<HTMLElement>(html`
        <div style=${context}><al-progress showLabel .currentProgress=${45} .endProgress=${100}></al-progress></div>
      `);
      const el = host.querySelector('al-progress') as ALProgress;
      await el.updateComplete;
      expect(typeOf(getComputedStyle(label(el))), context || 'page default').toEqual(typeOf(want));
    }
  });

  it('keeps the circular fill exactly on its track beside a label, at every size', async () => {
    // The fill svg is absolutely positioned from the top of the row while the
    // track is centred in it, so the row's height (the label's line-height when
    // it is taller than the circle) decides where the track lands. The small
    // circle's offset was a fixed space token that assumed a 24px label row.
    const misses: string[] = [];
    for (const size of ['sm', 'md', 'lg', 'xl']) {
      const el = await fixture<ALProgress>(html`<al-progress isCircle showLabel circleSize=${size} currentProgress="50"></al-progress>`);
      await el.updateComplete;
      const track = el.shadowRoot!.querySelector('.al-c-progress__track--circle')!.getBoundingClientRect();
      const ring = el.shadowRoot!.querySelector('.al-c-progress__fill--circle')!.getBoundingClientRect();
      const off = [ring.top - track.top, ring.left - track.left, ring.width - track.width, ring.height - track.height];
      if (off.some((d) => Math.abs(d) > 0.5)) misses.push(`${size}: top/left/width/height off by ${off.map((d) => d.toFixed(1)).join('/')}`);
    }
    expect(misses).toEqual([]);
  });
});
