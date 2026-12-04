import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './bar-chart';
import type { ALBarChart } from './bar-chart';

const FLOW = [
  { warehouse: 'Austin', received: 2140, shipped: 2382 },
  { warehouse: 'Reno', received: 1875, shipped: 1631 },
  { warehouse: 'Columbus', received: 1402, shipped: 1518 }
];
const FLOW_SERIES = [
  { key: 'received', label: 'Received' },
  { key: 'shipped', label: 'Shipped' }
];
const PL = [
  { symbol: 'AAPL', pl: 4586.4 },
  { symbol: 'MSFT', pl: 5335.2 },
  { symbol: 'JNJ', pl: -985.5 }
];
const PL_SERIES = [{ key: 'pl', label: 'Unrealized P/L', isSigned: true }];

type Attrs = Record<string, string | boolean | object>;
type Geometry = {
  positions: number[];
  top: number;
  bottom: number;
  left: number;
  right: number;
  zero: number;
  band: number;
  hasValueAxis: boolean;
};

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/** Wait for the first render, the resize observer's measurement and the layout it triggers. */
async function settle(el: ALBarChart) {
  await el.updateComplete;
  await frame();
  await frame();
  await el.updateComplete;
}

/** Mount an al-bar-chart with these attributes (objects become JSON) inside a box of `width`. */
async function mount(attrs: Attrs, width = 640): Promise<ALBarChart> {
  const host = await fixture<HTMLDivElement>(html`<div style="inline-size: ${width}px"></div>`);
  const el = document.createElement('al-bar-chart') as ALBarChart;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) el.setAttribute(name, '');
    else if (value !== false) el.setAttribute(name, typeof value === 'string' ? value : JSON.stringify(value));
  }
  host.append(el);
  await settle(el);
  return el;
}

const flow = (extra: Attrs = {}) =>
  mount({ heading: 'Stock movement by warehouse', xKey: 'warehouse', locale: 'en-US', series: FLOW_SERIES, data: FLOW, ...extra });
const pl = (extra: Attrs = {}) =>
  mount({ heading: 'Unrealized P/L by position', xKey: 'symbol', locale: 'en-US', orientation: 'horizontal', series: PL_SERIES, data: PL, ...extra });

const root = (el: ALBarChart) => el.shadowRoot!;
const slider = (el: ALBarChart) => root(el).querySelector('[role="slider"]') as HTMLElement;
const bars = (el: ALBarChart) => [...root(el).querySelectorAll('.al-c-bar-chart__bar')] as SVGPathElement[];
const geometry = (el: ALBarChart) => (el as unknown as { geometry: Geometry }).geometry;
const labels = (el: ALBarChart) => [...root(el).querySelectorAll('.al-c-bar-chart__label')].map((t) => t.textContent);

async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function press(el: ALBarChart, key: string) {
  slider(el).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  await el.updateComplete;
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

afterEach(() => vi.restoreAllMocks());

describe('al-bar-chart', () => {
  it('is a figure named by its heading, with a slider over the rows that reads every series', async () => {
    const el = await flow({ description: 'Units, November' });
    const figure = root(el).querySelector('figure')!;
    expect(figure.getAttribute('aria-labelledby')).toBe('heading');
    expect(figure.getAttribute('aria-describedby')).toBe('description');
    const s = slider(el);
    expect(s.getAttribute('tabindex')).toBe('0');
    expect(s.getAttribute('aria-label')).toBe('Stock movement by warehouse');
    expect(s.getAttribute('aria-valuemax')).toBe('3');
    expect(s.getAttribute('aria-valuetext')).toBe('Columbus: Received 1,402, Shipped 1,518');
    await press(el, 'Home');
    expect(s.getAttribute('aria-valuetext')).toBe('Austin: Received 2,140, Shipped 2,382');
    await press(el, 'ArrowRight');
    expect(s.getAttribute('aria-valuenow')).toBe('2');
  });

  it('draws grouped bars no thicker than the bar size token, side by side, rising from the zero line', async () => {
    const el = await flow({}, 900);
    const rects = bars(el).map((b) => b.getBBox());
    expect(rects).toHaveLength(6);
    const g = geometry(el);
    for (const r of rects) {
      expect(r.width).toBeLessThanOrEqual(24 + 0.01);
      // A positive bar's base sits on the baseline.
      expect(Math.abs(r.y + r.height - g.zero)).toBeLessThanOrEqual(0.5);
    }
    // The two bars of a group are kept apart by the 2px surface gap, never touching.
    expect(rects[1].x - (rects[0].x + rects[0].width)).toBeCloseTo(2, 1);
  });

  it('colours series from the categorical slots and a signed series from the positive and negative tokens', async () => {
    const el = await flow();
    const [received, shipped] = bars(el);
    expect(getComputedStyle(received).fill).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-1'));
    expect(getComputedStyle(shipped).fill).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-2'));

    const signed = await pl();
    const fills = bars(signed).map((b) => getComputedStyle(b).fill);
    const positive = await tokenColor('--al-semantic-color-data-viz-positive');
    const negative = await tokenColor('--al-semantic-color-data-viz-negative');
    expect(fills).toEqual([positive, positive, negative]);
  });

  it('writes signed values with their sign at the bar tips, in text ink, and leaves out the value axis when every bar is labelled', async () => {
    const el = await pl({ hasValueLabels: true, valueFormat: { style: 'currency', currency: 'USD' } });
    expect(labels(el)).toEqual(['+$4,586.40', '+$5,335.20', '-$985.50']);
    const label = root(el).querySelector('.al-c-bar-chart__label') as SVGTextElement;
    expect(getComputedStyle(label).fill).toBe(await tokenColor('--al-semantic-color-content'));
    expect(geometry(el).hasValueAxis).toBe(false);
    expect(root(el).querySelectorAll('.al-c-chart__grid')).toHaveLength(0);
    // The readout and the table write the signed values the same way.
    expect(slider(el).getAttribute('aria-valuetext')).toBe('JNJ: Unrealized P/L -$985.50');
    // A loss grows left from zero, a gain right.
    const [aapl, , jnj] = bars(el).map((b) => b.getBBox());
    const zero = geometry(el).zero;
    expect(Math.abs(aapl.x - zero)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(jnj.x + jnj.width - zero)).toBeLessThanOrEqual(0.5);
  });

  it('keeps the value axis when a value label does not fit beside its bar, and never clips the label', async () => {
    const el = await flow({ hasValueLabels: true, valueFormat: { style: 'currency', currency: 'USD' } }, 320);
    // Grouped columns are too narrow for "$2,140.00", so those labels are left out and the axis stays.
    expect(geometry(el).hasValueAxis).toBe(true);
    expect(root(el).querySelectorAll('.al-c-chart__grid').length).toBeGreaterThan(0);
    for (const text of root(el).querySelectorAll('.al-c-bar-chart__label')) {
      const box = (text as SVGTextElement).getBBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
  });

  it('is laid out top to bottom when horizontal: Down moves to the next row, and the pointer finds a row by y', async () => {
    const el = await pl();
    const s = slider(el);
    s.focus();
    await el.updateComplete;
    await press(el, 'Home');
    expect(s.getAttribute('aria-valuetext')).toBe('AAPL: Unrealized P/L +4,586.4');
    await press(el, 'ArrowDown');
    expect(s.getAttribute('aria-valuenow')).toBe('2');
    await press(el, 'ArrowUp');
    expect(s.getAttribute('aria-valuenow')).toBe('1');

    const seen: Array<{ index: number; row: unknown }> = [];
    el.addEventListener('onBarChartPointChange', (e) => seen.push((e as CustomEvent).detail));
    const box = s.getBoundingClientRect();
    const g = geometry(el);
    s.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + 10, clientY: box.top + g.positions[2], bubbles: true, pointerType: 'mouse' }));
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: 2, row: PL[2] });
    expect(root(el).querySelector('.al-c-bar-chart__band')).not.toBeNull();
    expect(root(el).querySelector('.al-c-chart__readout-label')!.textContent).toBe('JNJ');
  });

  it('moves Page Up and Page Down the same way on screen as Arrow Up and Arrow Down, horizontal or not', async () => {
    const data = Array.from({ length: 30 }, (_, i) => ({ name: `P${String(i + 1).padStart(2, '0')}`, units: 100 + i }));
    const series = [{ key: 'units', label: 'Units' }];
    // [orientation, the step Arrow Down takes]; a page is 30 / 10 = 3 rows.
    for (const [orientation, down] of [['vertical', -1], ['horizontal', 1]] as const) {
      const el = await mount({ xKey: 'name', locale: 'en-US', orientation, series, data });
      const s = slider(el);
      s.focus();
      await el.updateComplete;
      const after = async (key: string) => {
        await press(el, 'Home');
        for (let i = 0; i < 10; i += 1) await press(el, 'ArrowRight');
        expect(s.getAttribute('aria-valuenow')).toBe('11');
        await press(el, key);
        return Number(s.getAttribute('aria-valuenow')) - 11;
      };
      expect(await after('ArrowDown'), `${orientation} ArrowDown`).toBe(down);
      expect(await after('ArrowUp'), `${orientation} ArrowUp`).toBe(-down);
      expect(await after('PageDown'), `${orientation} PageDown`).toBe(3 * down);
      expect(await after('PageUp'), `${orientation} PageUp`).toBe(-3 * down);
    }
  });

  it('fires onBarChartPointChange with -1 and a null row when the highlight hides', async () => {
    const el = await flow();
    const seen: Array<{ index: number; row: unknown }> = [];
    el.addEventListener('onBarChartPointChange', (e) => seen.push((e as CustomEvent).detail));
    const box = slider(el).getBoundingClientRect();
    slider(el).dispatchEvent(
      new PointerEvent('pointermove', { clientX: box.left + geometry(el).positions[0], clientY: box.top + 40, bubbles: true, pointerType: 'mouse' })
    );
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: 0, row: FLOW[0] });
    slider(el).dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerType: 'mouse' }));
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: -1, row: null });
    expect(root(el).querySelector('.al-c-bar-chart__band')).toBeNull();
  });

  it('stacks series with a surface gap between segments, rounds only the outermost, and labels each stack with its total', async () => {
    const el = await mount({
      xKey: 'month',
      locale: 'en-US',
      isStacked: true,
      hasValueLabels: true,
      series: [
        { key: 'web', label: 'Web' },
        { key: 'retail', label: 'Retail' }
      ],
      data: [
        { month: 'Oct', web: 2000, retail: 1000 },
        { month: 'Nov', web: 2400, retail: 1300 }
      ]
    });
    const [web, retail] = bars(el);
    const a = web.getBBox();
    const b = retail.getBBox();
    expect(a.x).toBeCloseTo(b.x, 3);
    // Retail sits on top of Web, 2px of surface between them.
    expect(a.y - (b.y + b.height)).toBeCloseTo(2, 1);
    expect(web.getAttribute('d')).not.toContain('A');
    expect(retail.getAttribute('d')).toContain('A');
    expect(labels(el)).toEqual(['3,000', '3,700']);
    // Stacked segments are not labelled one by one, so the value axis stays.
    expect(geometry(el).hasValueAxis).toBe(true);
  });

  it('gives every row of a time axis one equal band, sorted, whatever the gaps between dates', async () => {
    const el = await mount({
      xKey: 'day',
      xType: 'time',
      locale: 'en-US',
      xFormat: { month: 'short', day: 'numeric' },
      series: [{ key: 'pl', label: 'P/L', isSigned: true }],
      data: [
        { day: '2026-11-09', pl: -640 },
        { day: '2026-11-05', pl: 560 },
        { day: '2026-11-06', pl: -1890 }
      ]
    });
    const positions = geometry(el).positions;
    expect(positions[1] - positions[0]).toBeCloseTo(positions[2] - positions[1], 3);
    await press(el, 'Home');
    expect(slider(el).getAttribute('aria-valuetext')).toBe('Nov 5: P/L +560');
  });

  it('always includes zero on the value axis and warns when valueMin would cut it off', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const el = await flow({ valueMin: '1000' });
    const g = geometry(el);
    expect(Math.abs(g.zero - g.bottom)).toBeLessThanOrEqual(0.5);
    expect(warn.mock.calls.some(([m]) => String(m).includes('valueMin cannot be above zero'))).toBe(true);
  });

  it('shortens category names that are wider than the label column, keeping the full name in the slider', async () => {
    const long = 'USB-C docking station with dual 4K HDMI output';
    const el = await mount(
      { xKey: 'product', orientation: 'horizontal', locale: 'en-US', series: [{ key: 'units', label: 'Units' }], data: [{ product: long, units: 1284 }] },
      320
    );
    const drawn = [...root(el).querySelectorAll('.al-c-chart__tick')].map((t) => t.textContent!).find((t) => t.startsWith('USB-C'))!;
    expect(drawn.endsWith('…')).toBe(true);
    expect(drawn.length).toBeLessThan(long.length);
    expect(slider(el).getAttribute('aria-valuetext')).toBe(`${long}: Units 1,284`);
  });

  it('keys a legend of two or more series with swatches, and has none for one series', async () => {
    const el = await flow();
    const key = root(el).querySelector('.al-c-chart__legend .al-c-chart__key') as HTMLElement;
    const box = key.getBoundingClientRect();
    expect(box.width).toBe(box.height);
    expect(box.width).toBeGreaterThan(2);
    const one = await pl();
    expect(root(one).querySelector('.al-c-chart__legend')).toBeNull();
  });

  it('swaps the plot for an al-table of formatted values with the "View as table" toggle', async () => {
    const el = await pl({ xLabel: 'Symbol', valueFormat: { style: 'currency', currency: 'USD' } });
    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await el.updateComplete;
    expect(el.isTableVisible).toBe(true);
    const table = root(el).querySelector('.al-c-chart__table-view') as HTMLElement & { columns: Array<{ label: string }>; data: Array<Record<string, string>> };
    expect(table.columns.map((c) => c.label)).toEqual(['Symbol', 'Unrealized P/L']);
    expect(table.data[2]).toMatchObject({ __x: 'JNJ', __s0: '-$985.50' });
    expect(table.data[0]).toMatchObject({ __s0: '+$4,586.40' });
  });

  it('has no axe violations, in the chart view and in the table view', async () => {
    const el = await flow({ description: 'Units, November', headingTagName: 'h2', hasValueLabels: true });
    expect(await axeViolations(el.parentElement!)).toEqual([]);
    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await settle(el);
    expect(await axeViolations(el.parentElement!)).toEqual([]);
  });
});
