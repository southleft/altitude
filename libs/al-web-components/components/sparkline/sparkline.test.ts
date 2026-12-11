import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './sparkline';
import type { ALSparkline } from './sparkline';

const VALUES = [2.31e6, 2.35e6, 2.33e6, 2.38e6, 2.41e6, 2.48e6];
const COMPACT_USD = { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 };

type Attrs = Record<string, string | boolean | object>;

/** Mount an al-sparkline with these attributes (objects become JSON) in a 240px column. */
async function mount(attrs: Attrs): Promise<ALSparkline> {
  const host = await fixture<HTMLDivElement>(html`<div style="inline-size: 240px"></div>`);
  const el = document.createElement('al-sparkline') as ALSparkline;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) el.setAttribute(name, '');
    else if (value !== false) el.setAttribute(name, typeof value === 'string' ? value : JSON.stringify(value));
  }
  host.append(el);
  await el.updateComplete;
  return el;
}

const img = (el: ALSparkline) => el.shadowRoot!.querySelector('[role="img"]') as HTMLElement;
const line = (el: ALSparkline) => el.shadowRoot!.querySelector('.al-c-sparkline__line') as SVGPathElement | null;
const point = (el: ALSparkline) => el.shadowRoot!.querySelector('.al-c-sparkline__point') as HTMLElement | null;

async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function tokenHeight(token: string): Promise<number> {
  const probe = await fixture<HTMLDivElement>(html`<div style="block-size: var(${token})"></div>`);
  return probe.getBoundingClientRect().height;
}

afterEach(() => vi.restoreAllMocks());

describe('al-sparkline', () => {
  it('is an image named by its label and a summary of first, last, low and high, written with valueFormat', async () => {
    const el = await mount({ label: 'Inventory value, last 6 weeks', values: VALUES, valueFormat: COMPACT_USD, locale: 'en-US' });
    expect(img(el).getAttribute('aria-label')).toBe(
      'Inventory value, last 6 weeks: from $2.31M to $2.48M, low $2.31M, high $2.48M'
    );
    expect(el.shadowRoot!.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(img(el).hasAttribute('tabindex')).toBe(false);
  });

  it('lets summary replace the computed part, and stands the summary alone without a label', async () => {
    const custom = await mount({ label: 'Low-stock items', summary: 'up 11 since Monday', values: [31, 42] });
    expect(img(custom).getAttribute('aria-label')).toBe('Low-stock items: up 11 since Monday');

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const bare = await mount({ values: [3, 5, 4], locale: 'en-US' });
    expect(img(bare).getAttribute('aria-label')).toBe('From 3 to 4, low 3, high 5');
    expect(warn.mock.calls.some(([m]) => String(m).includes('[al-sparkline] Set label'))).toBe(true);
  });

  it('draws no trend in the muted colour with the latest point in the accent colour', async () => {
    const el = await mount({ label: 'Value', values: VALUES });
    expect(getComputedStyle(line(el)!).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-muted'));
    expect(getComputedStyle(point(el)!).backgroundColor).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-1'));
  });

  it('colours by trend, positive for up and negative for down, and isPolarityInverted swaps only the colour', async () => {
    const positive = await tokenColor('--al-semantic-color-data-viz-positive');
    const negative = await tokenColor('--al-semantic-color-data-viz-negative');
    const cases: Array<[Attrs, string]> = [
      [{ trend: 'up' }, positive],
      [{ trend: 'down' }, negative],
      [{ trend: 'up', isPolarityInverted: true }, negative],
      [{ trend: 'down', isPolarityInverted: true }, positive]
    ];
    for (const [attrs, expected] of cases) {
      const el = await mount({ label: 'Value', values: VALUES, ...attrs });
      expect(getComputedStyle(line(el)!).stroke, JSON.stringify(attrs)).toBe(expected);
      expect(getComputedStyle(point(el)!).backgroundColor, JSON.stringify(attrs)).toBe(expected);
    }
  });

  it('never infers the trend from the values', async () => {
    const el = await mount({ label: 'Value', values: [1, 2, 3, 4] });
    expect(getComputedStyle(line(el)!).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-muted'));
  });

  it('draws null as a gap, never as zero, and puts the latest point on the last value', async () => {
    const el = await mount({ label: 'Value', values: [5, 6, null, null, 7, 8] });
    expect(line(el)!.getAttribute('d')!.match(/M/g)!.length).toBe(2);
    expect(point(el)!.style.left).toBe('100%');
    // 8 is the highest value, so the latest point sits on the top edge.
    expect(point(el)!.style.top).toBe('0%');
  });

  it('keeps a 2px line at any width', async () => {
    const el = await mount({ label: 'Value', values: VALUES });
    expect(getComputedStyle(line(el)!).vectorEffect).toBe('non-scaling-stroke');
    expect(getComputedStyle(line(el)!).strokeWidth).toBe('2px');
  });

  it('takes its height from size and the width of its container', async () => {
    const sm = await mount({ label: 'Value', values: VALUES });
    expect(img(sm).getBoundingClientRect().height).toBe(await tokenHeight('--al-semantic-size-height-sparkline-sm'));
    expect(img(sm).getBoundingClientRect().width).toBe(240);
    const md = await mount({ label: 'Value', values: VALUES, size: 'md' });
    expect(img(md).getBoundingClientRect().height).toBe(await tokenHeight('--al-semantic-size-height-sparkline-md'));
  });

  it('fills the area under the line with hasArea', async () => {
    const el = await mount({ label: 'Value', values: VALUES, hasArea: true });
    const area = el.shadowRoot!.querySelector('.al-c-sparkline__area') as SVGPathElement;
    expect(area.getAttribute('d')).toMatch(/Z$/);
    expect(getComputedStyle(area).fillOpacity).toBe('0.1');
  });

  it('warns about invalid JSON and unreadable values, and names the empty state', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const broken = await mount({ label: 'Value', values: '[1, 2,' });
    expect(img(broken).getAttribute('aria-label')).toBe('Value: no data');
    expect(line(broken)).toBeNull();
    expect(warn.mock.calls.some(([m]) => String(m).includes('The values attribute is not valid JSON'))).toBe(true);

    const mixed = await mount({ label: 'Value', values: [1, 'n/a', 3] });
    expect(line(mixed)).not.toBeNull();
    expect(warn.mock.calls.some(([m]) => String(m).includes('1 values are not numbers'))).toBe(true);
  });

  it('has no axe violations', async () => {
    const el = await mount({ label: 'Inventory value, last 6 weeks', values: VALUES, trend: 'up', hasArea: true });
    const results = await axe.run(el.parentElement!, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
    });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
