import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './layout';
import type { ALLayout } from './layout';

const box = (el: ALLayout) => el.shadowRoot!.querySelector('.al-c-layout') as HTMLElement;
/** Track sizes in px; the computed value also carries the `[full-start]`-style line names. */
const tracks = (el: ALLayout) => (getComputedStyle(box(el)).gridTemplateColumns.match(/[\d.]+px/g) ?? []).map(parseFloat);

describe('al-layout', () => {
  it('keeps both gutters for variant="constrained" size="full"', async () => {
    // size="full" used to set --al-layout-measure: none, which is invalid
    // inside min(): the track list dropped out and the content sat at x=0.
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="inline-size: 1000px">
        <al-layout variant="constrained" size="full" gutter="md"><p>content</p></al-layout>
      </div>
    `);
    const el = wrap.querySelector('al-layout') as ALLayout;
    await el.updateComplete;
    const [start, content, end] = tracks(el);
    expect(start).toBeCloseTo(24, 0);
    expect(end).toBeCloseTo(24, 0);
    expect(content).toBeCloseTo(1000 - 48, 0);
  });

  it('caps the content column at the measure for a sized constrained layout', async () => {
    const wrap = await fixture<HTMLDivElement>(html`
      <div style="inline-size: 1000px">
        <al-layout variant="constrained" style="--al-layout-measure: 600px"><p>content</p></al-layout>
      </div>
    `);
    const el = wrap.querySelector('al-layout') as ALLayout;
    await el.updateComplete;
    expect(tracks(el)[1]).toBeCloseTo(600, 0);
  });

  it('honours the gap prop on variant="bento" (it used to be overridden)', async () => {
    const el = await fixture<ALLayout>(html`<al-layout variant="bento" gap="xl"><div>a</div><div>b</div></al-layout>`);
    expect(getComputedStyle(box(el)).columnGap).toBe('32px');
  });

  it('reads the bento hooks, new name first, deprecated name as a fallback', async () => {
    const renamed = await fixture<ALLayout>(
      html`<al-layout variant="bento" style="--al-layout-bento-gap: 10px; --al-bento-grid-gap: 3px"><div>a</div></al-layout>`
    );
    expect(getComputedStyle(box(renamed)).columnGap).toBe('10px');

    const legacy = await fixture<ALLayout>(html`<al-layout variant="bento" style="--al-bento-grid-gap: 3px"><div>a</div></al-layout>`);
    expect(getComputedStyle(box(legacy)).columnGap).toBe('3px');

    const rows = await fixture<ALLayout>(html`<al-layout variant="bento" style="--al-layout-bento-row-height: 50px"><div>a</div></al-layout>`);
    expect(getComputedStyle(box(rows)).gridAutoRows).toContain('50px');
  });

  it('still zeroes the column gap of a constrained layout when gap is set', async () => {
    // The bento fix must not let gap modifiers into the gutter tracks.
    const el = await fixture<ALLayout>(html`<al-layout variant="constrained" gap="xl"><p>a</p></al-layout>`);
    const cs = getComputedStyle(box(el));
    expect(cs.columnGap).toBe('0px');
    expect(cs.rowGap).toBe('32px');
  });

  it('is hidden by the hidden attribute even though the host is display: contents', async () => {
    const el = await fixture<ALLayout>(html`<al-layout hidden><p>a</p></al-layout>`);
    expect(getComputedStyle(el).display).toBe('none');
    expect(box(el).getBoundingClientRect().height).toBe(0);
  });
});
