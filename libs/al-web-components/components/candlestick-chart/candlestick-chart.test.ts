import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './candlestick-chart';
import type { ALCandlestickChart } from './candlestick-chart';

/** Four 30-minute bars: down, up, up, down. */
const BARS = [
  { time: '2026-11-30T14:30:00Z', open: 187.11, high: 187.16, low: 186.48, close: 186.83, volume: 6100000, sma: null },
  { time: '2026-11-30T15:00:00Z', open: 186.83, high: 187.4, low: 186.49, close: 187.2, volume: 2763000, sma: 186.9 },
  { time: '2026-11-30T15:30:00Z', open: 187.2, high: 187.9, low: 187.05, close: 187.75, volume: 3818000, sma: 187.1 },
  { time: '2026-11-30T16:00:00Z', open: 187.75, high: 187.8, low: 186.9, close: 187.02, volume: 3151000, sma: 187.2 }
];

type Attrs = Record<string, string | boolean | object>;
type Geometry = { positions: number[]; top: number; bottom: number; priceBottom: number; volume: { top: number; bottom: number } | null };

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

async function settle(el: ALCandlestickChart) {
  await el.updateComplete;
  await frame();
  await frame();
  await el.updateComplete;
}

async function mount(attrs: Attrs, width = 640): Promise<ALCandlestickChart> {
  const host = await fixture<HTMLDivElement>(html`<div style="inline-size: ${width}px"></div>`);
  const el = document.createElement('al-candlestick-chart') as ALCandlestickChart;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) el.setAttribute(name, '');
    else if (value !== false) el.setAttribute(name, typeof value === 'string' ? value : JSON.stringify(value));
  }
  host.append(el);
  await settle(el);
  return el;
}

const bars = (extra: Attrs = {}) =>
  mount({
    heading: 'AAPL · Apple Inc.',
    locale: 'en-US',
    xFormat: { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' },
    valueFormat: { style: 'currency', currency: 'USD' },
    volumeFormat: { notation: 'compact', maximumFractionDigits: 2 },
    data: BARS,
    ...extra
  });

const root = (el: ALCandlestickChart) => el.shadowRoot!;
const slider = (el: ALCandlestickChart) => root(el).querySelector('[role="slider"]') as HTMLElement;
const geometry = (el: ALCandlestickChart) => (el as unknown as { geometry: Geometry }).geometry;
const candles = (el: ALCandlestickChart) => [...root(el).querySelectorAll('.al-c-candlestick-chart__candle')] as SVGGElement[];

async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function press(el: ALCandlestickChart, key: string) {
  slider(el).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  await el.updateComplete;
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

afterEach(() => vi.restoreAllMocks());

describe('al-candlestick-chart', () => {
  it('reads time, open, high, low and close from the default keys, with no series required', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const el = await bars();
    expect(el.xKey).toBe('time');
    expect(el.xType).toBe('time');
    expect(candles(el)).toHaveLength(4);
    expect(warn.mock.calls.some(([m]) => String(m).includes('Set series'))).toBe(false);
  });

  it('is a slider over the periods whose aria-valuetext reads open, high, low, close, change and volume', async () => {
    const el = await bars({ hasVolume: true });
    const s = slider(el);
    expect(s.getAttribute('aria-label')).toBe('AAPL · Apple Inc.');
    expect(s.getAttribute('aria-valuemax')).toBe('4');
    await press(el, 'Home');
    expect(s.getAttribute('aria-valuetext')).toBe(
      '9:30 AM: Open $187.11, High $187.16, Low $186.48, Close $186.83, Change -$0.28 (-0.15%), Volume 6.1M'
    );
    await press(el, 'ArrowRight');
    expect(s.getAttribute('aria-valuetext')).toContain('Change +$0.37 (+0.2%)');
    // The readout lists the same rows, values first, with no colour keys.
    s.focus();
    await el.updateComplete;
    const readout = root(el).querySelector('.al-c-chart__readout')!;
    expect(readout.classList.contains('al-c-chart__readout--keyless')).toBe(true);
    expect([...readout.querySelectorAll('.al-c-chart__readout-name')].map((n) => n.textContent)).toEqual([
      'Open',
      'High',
      'Low',
      'Close',
      'Change',
      'Volume'
    ]);
  });

  it('draws an up period hollow in the positive colour and a down period filled in the negative colour', async () => {
    const el = await bars();
    const [down, up] = candles(el);
    expect(up.classList.contains('al-c-candlestick-chart__candle--up')).toBe(true);
    expect(down.classList.contains('al-c-candlestick-chart__candle--down')).toBe(true);
    const upBody = up.querySelector('.al-c-candlestick-chart__body')!;
    const downBody = down.querySelector('.al-c-candlestick-chart__body')!;
    expect(getComputedStyle(upBody).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-positive'));
    expect(getComputedStyle(upBody).fill).toBe(await tokenColor('--al-semantic-color-background'));
    expect(getComputedStyle(downBody).fill).toBe(await tokenColor('--al-semantic-color-data-viz-negative'));
    // The wick spans the high to the low; the body the open to the close.
    const wick = up.querySelector('.al-c-candlestick-chart__wick')!;
    const bodyBox = (upBody as SVGRectElement).getBBox();
    expect(Number(wick.getAttribute('y1'))).toBeLessThan(bodyBox.y);
    expect(Number(wick.getAttribute('y2'))).toBeGreaterThan(bodyBox.y + bodyBox.height);
    expect(bodyBox.width).toBeLessThanOrEqual(24 + 0.01);
  });

  it('puts volume in a pane of its own below the prices, never on a second axis of the price pane', async () => {
    const el = await bars({ hasVolume: true, size: 'lg' });
    const g = geometry(el);
    expect(g.volume).not.toBeNull();
    expect(g.volume!.top).toBeGreaterThan(g.priceBottom);
    for (const bar of root(el).querySelectorAll('.al-c-candlestick-chart__volume-bar')) {
      const box = (bar as SVGPathElement).getBBox();
      expect(box.y).toBeGreaterThanOrEqual(g.volume!.top - 0.5);
      expect(box.y + box.height).toBeLessThanOrEqual(g.volume!.bottom + 0.5);
    }
    // Every candle stays in the price pane.
    for (const wick of root(el).querySelectorAll('.al-c-candlestick-chart__wick')) {
      expect(Number(wick.getAttribute('y2'))).toBeLessThanOrEqual(g.priceBottom + 0.5);
    }
    // The volume bars are muted, and the legend names the pane with a swatch.
    const bar = root(el).querySelector('.al-c-candlestick-chart__volume-bar')!;
    expect(getComputedStyle(bar).fill).toBe(await tokenColor('--al-semantic-color-data-viz-muted'));
    const legend = [...root(el).querySelectorAll('.al-c-chart__legend-item')].map((li) => li.textContent!.trim());
    expect(legend).toEqual(['Volume']);
  });

  it('warns and draws no volume pane when hasVolume finds no volumes', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const el = await bars({ hasVolume: true, volumeKey: 'qty' });
    expect(geometry(el).volume).toBeNull();
    expect(warn.mock.calls.some(([m]) => String(m).includes('no row has a number under volumeKey "qty"'))).toBe(true);
  });

  it('gives every period one equal band in time order, whatever the order and the gaps in the data', async () => {
    const shuffled = [BARS[2], BARS[0], { ...BARS[3], time: '2026-12-01T14:30:00Z' }, BARS[1]];
    const el = await bars({ data: shuffled, xFormat: { month: 'short', day: 'numeric', hour: 'numeric', timeZone: 'America/New_York' } });
    const positions = geometry(el).positions;
    expect(positions[1] - positions[0]).toBeCloseTo(positions[3] - positions[2], 3);
    await press(el, 'Home');
    expect(slider(el).getAttribute('aria-valuetext')).toMatch(/^Nov 30, 9 AM: Open \$187\.11/);
    await press(el, 'End');
    expect(slider(el).getAttribute('aria-valuetext')).toMatch(/^Dec 1, 9 AM: Open \$187\.75/);
  });

  it('draws series as lines over the candles, named in the legend, the readout and the table', async () => {
    const el = await bars({ hasVolume: true, series: [{ key: 'sma', label: '3-bar average' }] });
    const overlay = root(el).querySelector('.al-c-candlestick-chart__overlay') as SVGPathElement;
    expect(overlay.getAttribute('d')!.match(/M/g)).toHaveLength(1);
    expect(getComputedStyle(overlay).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-1'));
    const legend = [...root(el).querySelectorAll('.al-c-chart__legend-item')].map((li) => li.textContent!.trim());
    expect(legend).toEqual(['3-bar average', 'Volume']);
    await press(el, 'End');
    expect(slider(el).getAttribute('aria-valuetext')).toContain('3-bar average $187.20');

    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await el.updateComplete;
    const table = root(el).querySelector('.al-c-chart__table-view') as HTMLElement & { columns: Array<{ label: string }>; data: Array<Record<string, string>> };
    expect(table.columns.map((c) => c.label)).toEqual(['Time', 'Open', 'High', 'Low', 'Close', 'Change', 'Volume', '3-bar average']);
    expect(table.data[0]).toMatchObject({ __x: '9:30 AM', __p0: '$187.11', __p3: '$186.83', __p4: '-$0.28 (-0.15%)', __p5: '6.1M', __s0: '' });
  });

  it('draws a row without four prices as a gap, and stretches a candle whose high is below its close, warning about both', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const el = await bars({
      data: [BARS[0], { ...BARS[1], close: null }, { ...BARS[2], high: 187.5 }, BARS[3]]
    });
    expect(candles(el)).toHaveLength(3);
    expect(warn.mock.calls.some(([m]) => String(m).includes('1 of 4 rows lack a number'))).toBe(true);
    expect(warn.mock.calls.some(([m]) => String(m).includes('have a high below their open or close'))).toBe(true);
    await press(el, 'Home');
    await press(el, 'ArrowRight');
    expect(slider(el).getAttribute('aria-valuetext')).toBe('10:00 AM: Close No data');
  });

  it('fires onCandlestickChartPointChange as the highlight moves, and -1 with a null row when it hides', async () => {
    const el = await bars();
    const seen: Array<{ index: number; row: unknown }> = [];
    el.addEventListener('onCandlestickChartPointChange', (e) => seen.push((e as CustomEvent).detail));
    const box = slider(el).getBoundingClientRect();
    slider(el).dispatchEvent(
      new PointerEvent('pointermove', { clientX: box.left + geometry(el).positions[1], clientY: box.top + 30, bubbles: true, pointerType: 'mouse' })
    );
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: 1, row: BARS[1] });
    expect(root(el).querySelector('.al-c-candlestick-chart__band')).not.toBeNull();
    slider(el).dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerType: 'mouse' }));
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: -1, row: null });
  });

  it('fits the price axis to the prices instead of starting it at zero', async () => {
    const el = await bars();
    const ticks = [...root(el).querySelectorAll('.al-c-chart__tick')].map((t) => t.textContent!);
    expect(ticks.some((t) => t.startsWith('$187'))).toBe(true);
    expect(ticks).not.toContain('$0');
  });

  it('has no axe violations, in the chart view and in the table view', async () => {
    const el = await bars({ hasVolume: true, description: '30-minute bars, today', headingTagName: 'h2' });
    expect(await axeViolations(el.parentElement!)).toEqual([]);
    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await settle(el);
    expect(await axeViolations(el.parentElement!)).toEqual([]);
  });
});
