import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../theme/theme';
import './line-chart';
import type { ALLineChart } from './line-chart';

const STOCK = [
  { week: '2026-10-26', inbound: 1960, outbound: 2305 },
  { week: '2026-11-02', inbound: 2210, outbound: 2088 },
  { week: '2026-11-09', inbound: 2050, outbound: 2174 },
  { week: '2026-11-16', inbound: 2330, outbound: 1996 }
];
const SERIES = [
  { key: 'inbound', label: 'Received' },
  { key: 'outbound', label: 'Shipped' }
];

type Attrs = Record<string, string | boolean | object>;

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

/** Wait for the first render, the resize observer's measurement and the layout it triggers. */
async function settle(el: ALLineChart) {
  await el.updateComplete;
  await frame();
  await frame();
  await el.updateComplete;
}

/** Mount an al-line-chart with these attributes (objects become JSON) inside a box of `width`. */
async function mount(attrs: Attrs, width = 640, wrap?: (el: HTMLElement) => HTMLElement): Promise<ALLineChart> {
  const host = await fixture<HTMLDivElement>(html`<div style="inline-size: ${width}px"></div>`);
  const el = document.createElement('al-line-chart') as ALLineChart;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) el.setAttribute(name, '');
    else if (value !== false) el.setAttribute(name, typeof value === 'string' ? value : JSON.stringify(value));
  }
  host.append(wrap ? wrap(el) : el);
  await settle(el);
  return el;
}

const stock = (extra: Attrs = {}) =>
  mount({ heading: 'Stock movement', xKey: 'week', xType: 'time', series: SERIES, data: STOCK, ...extra });

const root = (el: ALLineChart) => el.shadowRoot!;
const slider = (el: ALLineChart) => root(el).querySelector('[role="slider"]') as HTMLElement;
const lines = (el: ALLineChart) => [...root(el).querySelectorAll('.al-c-line-chart__line')] as SVGPathElement[];

async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function press(el: ALLineChart, key: string) {
  slider(el).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  await el.updateComplete;
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

afterEach(() => vi.restoreAllMocks());

describe('al-line-chart', () => {
  it('is a figure named by its heading and described by its description', async () => {
    const el = await stock({ description: 'Units per week, all warehouses' });
    const figure = root(el).querySelector('figure')!;
    const caption = figure.querySelector('figcaption')!;
    expect(caption.querySelector('#heading')!.textContent).toBe('Stock movement');
    expect(figure.getAttribute('aria-labelledby')).toBe('heading');
    expect(figure.getAttribute('aria-describedby')).toBe('description');
    expect(caption.querySelector('#heading')!.localName).toBe('p');

    const outlined = await stock({ headingTagName: 'h3' });
    expect(root(outlined).querySelector('#heading')!.localName).toBe('h3');
  });

  it('shows a legend for two or more series and none for a single series', async () => {
    const two = await stock();
    const items = [...root(two).querySelectorAll('.al-c-chart__legend-item')].map((li) => li.textContent!.trim());
    expect(items).toEqual(['Received', 'Shipped']);

    const one = await stock({ series: [SERIES[0]] });
    expect(root(one).querySelector('.al-c-chart__legend')).toBeNull();
  });

  it('draws the series in categorical slots 1 and 2, in order, from the data-visualization tokens', async () => {
    const el = await stock();
    const [received, shipped] = lines(el);
    expect(getComputedStyle(received).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-1'));
    expect(getComputedStyle(shipped).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-2'));
    // Lines are 2px; text never takes a series colour.
    expect(getComputedStyle(received).strokeWidth).toBe('2px');
    const label = root(el).querySelector('.al-c-line-chart__label') as SVGTextElement;
    expect(getComputedStyle(label).fill).toBe(await tokenColor('--al-semantic-color-content'));
  });

  it('keeps a pinned colorSlot, draws isMuted in the muted colour, and folds a ninth series into muted with a warning', async () => {
    const pinned = await stock({
      series: [
        { key: 'inbound', label: 'Received', colorSlot: 5 },
        { key: 'outbound', label: 'Plan', isMuted: true }
      ]
    });
    const [a, b] = lines(pinned);
    expect(getComputedStyle(a).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-5'));
    expect(getComputedStyle(b).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-muted'));

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const keys = Array.from({ length: 9 }, (_, i) => `s${i}`);
    const rows = [0, 1, 2].map((x) => Object.fromEntries([['x', x], ...keys.map((k, i) => [k, x + i])]));
    const crowded = await mount({ series: keys.map((key) => ({ key, label: key })), data: rows });
    const ninth = lines(crowded)[8];
    expect(getComputedStyle(ninth).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-muted'));
    expect(warn.mock.calls.some(([m]) => String(m).includes('More than 8 series need a colour'))).toBe(true);
  });

  it('reads date-only x values as local calendar days and writes them with xFormat', async () => {
    const el = await stock({ xFormat: { month: 'short', day: 'numeric' }, locale: 'en-US' });
    const ticks = [...root(el).querySelectorAll('.al-c-chart__tick')].map((t) => t.textContent);
    expect(ticks).toContain('Oct 26');
    expect(ticks).toContain('Nov 16');
    expect(ticks).not.toContain('Oct 25');
  });

  it('writes values with valueFormat in the readout, the slider and the table, and goes compact on a large axis', async () => {
    const el = await stock({
      locale: 'en-US',
      valueFormat: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
      series: [{ key: 'inbound', label: 'Received' }],
      data: STOCK.map((row) => ({ ...row, inbound: row.inbound * 1000 }))
    });
    // The axis reaches millions, so its ticks are compact; the end label keeps the full format.
    const ticks = [...root(el).querySelectorAll('.al-c-chart__tick')].map((t) => t.textContent!);
    expect(ticks.some((t) => /^\$\d(\.\d)?M$/.test(t))).toBe(true);
    expect(root(el).querySelector('.al-c-line-chart__label')!.textContent).toBe('$2,330,000');
    expect(slider(el).getAttribute('aria-valuetext')).toBe('Nov 16: Received $2,330,000');
  });

  it('is a slider over the points: arrows, Home, End and Page keys move it, and aria-valuetext reads every series', async () => {
    const el = await stock({ locale: 'en-US' });
    const s = slider(el);
    expect(s.getAttribute('tabindex')).toBe('0');
    expect(s.getAttribute('aria-label')).toBe('Stock movement');
    expect(s.getAttribute('aria-valuemin')).toBe('1');
    expect(s.getAttribute('aria-valuemax')).toBe('4');
    expect(s.getAttribute('aria-valuenow')).toBe('4');
    expect(s.getAttribute('aria-valuetext')).toBe('Nov 16: Received 2,330, Shipped 1,996');

    s.focus();
    await el.updateComplete;
    expect(root(el).querySelector('.al-c-chart__readout')).not.toBeNull();

    await press(el, 'ArrowLeft');
    expect(s.getAttribute('aria-valuenow')).toBe('3');
    expect(s.getAttribute('aria-valuetext')).toBe('Nov 9: Received 2,050, Shipped 2,174');
    await press(el, 'Home');
    expect(s.getAttribute('aria-valuenow')).toBe('1');
    await press(el, 'ArrowLeft');
    expect(s.getAttribute('aria-valuenow')).toBe('1');
    await press(el, 'End');
    expect(s.getAttribute('aria-valuenow')).toBe('4');
    await press(el, 'PageDown');
    expect(s.getAttribute('aria-valuenow')).toBe('3');
    await press(el, 'ArrowUp');
    expect(s.getAttribute('aria-valuenow')).toBe('4');

    // The readout shows every series at that point, value first.
    const readout = root(el).querySelector('.al-c-chart__readout')!;
    expect(readout.querySelector('.al-c-chart__readout-label')!.textContent).toBe('Nov 16');
    expect([...readout.querySelectorAll('.al-c-chart__readout-value')].map((v) => v.textContent)).toEqual(['2,330', '1,996']);

    await press(el, 'Escape');
    expect(root(el).querySelector('.al-c-chart__readout')).toBeNull();
  });

  it('fires onLineChartPointChange on pointer and keyboard moves, and -1 with a null row when the crosshair hides', async () => {
    const el = await stock();
    const seen: Array<{ index: number; row: unknown }> = [];
    el.addEventListener('onLineChartPointChange', (e) => seen.push((e as CustomEvent).detail));

    const box = slider(el).getBoundingClientRect();
    const geometry = (el as unknown as { geometry: { positions: number[] } }).geometry;
    slider(el).dispatchEvent(
      new PointerEvent('pointermove', { clientX: box.left + geometry.positions[1] + 2, clientY: box.top + 40, bubbles: true, pointerType: 'mouse' })
    );
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: 1, row: STOCK[1] });
    expect(root(el).querySelector('.al-c-chart__crosshair')).not.toBeNull();

    slider(el).dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerType: 'mouse' }));
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: -1, row: null });
    expect(root(el).querySelector('.al-c-chart__crosshair')).toBeNull();

    slider(el).focus();
    await el.updateComplete;
    await press(el, 'ArrowLeft');
    expect(seen.at(-1)).toEqual({ index: 0, row: STOCK[0] });
  });

  it('swaps the plot for an al-table of formatted values with the "View as table" toggle', async () => {
    const el = await stock({ xLabel: 'Week of', locale: 'en-US', xFormat: { month: 'short', day: 'numeric' } });
    const toggle = root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement & { isPressed: boolean };
    expect(toggle.isPressed).toBe(false);

    toggle.click();
    await el.updateComplete;
    expect(el.isTableVisible).toBe(true);
    expect(el.hasAttribute('istablevisible')).toBe(true);
    expect(slider(el)).toBeNull();
    const table = root(el).querySelector('.al-c-chart__table-view') as HTMLElement & { columns: Array<{ label: string }>; data: Array<Record<string, string>> };
    expect(table.columns.map((c) => c.label)).toEqual(['Week of', 'Received', 'Shipped']);
    expect(table.data[0]).toMatchObject({ __x: 'Oct 26', __s0: '1,960', __s1: '2,305' });
    expect((root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement & { isPressed: boolean }).isPressed).toBe(true);

    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await settle(el);
    expect(slider(el)).not.toBeNull();
  });

  it('colours a signed series by sign, split exactly on the zero line', async () => {
    const el = await mount({
      xKey: 'day',
      series: [{ key: 'pl', label: 'P/L', isSigned: true }],
      data: [
        { day: 'Mon', pl: 400 },
        { day: 'Tue', pl: -400 },
        { day: 'Wed', pl: -200 }
      ]
    });
    const [up, down] = lines(el);
    expect(getComputedStyle(up).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-positive'));
    expect(getComputedStyle(down).stroke).toBe(await tokenColor('--al-semantic-color-data-viz-negative'));
    const zero = root(el).querySelector('.al-c-chart__zero') as SVGLineElement;
    const zeroY = Number(zero.getAttribute('y1'));
    // The positive run ends, and the negative run starts, at the crossing on the zero line.
    const end = up.getAttribute('d')!.split(/[ML]/).filter(Boolean).at(-1)!.split(',').map(Number);
    const start = down.getAttribute('d')!.split(/[ML]/).filter(Boolean)[0].split(',').map(Number);
    expect(end).toEqual(start);
    expect(Math.abs(end[1] - zeroY)).toBeLessThanOrEqual(0.5);
  });

  it('draws null values as gaps, never as zero', async () => {
    const el = await mount({
      xKey: 'h',
      series: [{ key: 'c', label: 'Temperature' }],
      data: [
        { h: '00', c: 3.1 },
        { h: '01', c: 3 },
        { h: '02', c: null },
        { h: '03', c: 3.6 },
        { h: '04', c: 3.4 }
      ]
    });
    const d = lines(el)[0].getAttribute('d')!;
    expect(d.match(/M/g)!.length).toBe(2);
    expect(slider(el).getAttribute('aria-valuetext')).toBe('04: Temperature 3.4');
  });

  it('shows the empty slot, with no slider and no toggle, when nothing can be plotted, and warns about invalid JSON', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const el = await mount({ heading: 'Returns', series: SERIES });
    el.setAttribute('data', '[{week: 1}]');
    await settle(el);
    expect(slider(el)).toBeNull();
    expect(root(el).querySelector('.al-c-chart__table-toggle')).toBeNull();
    expect(root(el).querySelector('slot[name="empty"]')!.textContent).toBe('No data');
    expect(warn.mock.calls.some(([m]) => String(m).includes('The data attribute is not valid JSON'))).toBe(true);
  });

  it('lays out again when its container is resized', async () => {
    const el = await stock({}, 640);
    const lastX = () => (el as unknown as { geometry: { positions: number[] } }).geometry.positions.at(-1)!;
    const before = lastX();
    (el.parentElement as HTMLElement).style.inlineSize = '420px';
    await frame();
    await settle(el);
    expect(lastX()).toBeLessThan(before);
    expect(Number(root(el).querySelector('svg.al-c-chart__svg')!.getAttribute('width'))).toBe(420);
  });

  it('sizes the plot from the chart height tokens', async () => {
    for (const [size, token] of [
      ['sm', '--al-semantic-size-height-chart-sm'],
      ['md', '--al-semantic-size-height-chart-md'],
      ['lg', '--al-semantic-size-height-chart-lg']
    ]) {
      const el = await stock({ size });
      const probe = await fixture<HTMLDivElement>(html`<div style="block-size: var(${token})"></div>`);
      expect(slider(el).getBoundingClientRect().height, size).toBe(probe.getBoundingClientRect().height);
    }
  });

  it('thins the x labels of a long series so none overlap, keeping the last point labelled', async () => {
    const start = new Date(2026, 0, 1).getTime();
    const data = Array.from({ length: 400 }, (_, i) => ({ t: start + i * 86_400_000, v: 100 + Math.sin(i / 9) * 20 }));
    const el = await mount({ xKey: 't', xType: 'time', locale: 'en-US', series: [{ key: 'v', label: 'Value' }], data });
    const g = (el as unknown as { geometry: { bottom: number } }).geometry;
    const xLabels = [...root(el).querySelectorAll('.al-c-chart__tick')].filter(
      (t) => Number(t.getAttribute('y')) > g.bottom
    ) as SVGTextElement[];
    expect(xLabels.length).toBeGreaterThan(2);
    expect(xLabels.length).toBeLessThan(20);
    const boxes = xLabels.map((t) => t.getBBox()).sort((a, b) => a.x - b.x);
    for (let i = 1; i < boxes.length; i += 1) expect(boxes[i].x).toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].width);
    // The days run into 2027, so each carries its year.
    const lastDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(start + 399 * 86_400_000);
    expect(xLabels.map((t) => t.textContent)).toContain(lastDay);
  });

  it('gives every value-axis tick its own label on a compact axis, counting decimals in the compact unit', async () => {
    const yTicks = (el: ALLineChart) => {
      const g = (el as unknown as { geometry: { bottom: number } }).geometry;
      return [...root(el).querySelectorAll('.al-c-chart__tick')]
        .filter((t) => Number(t.getAttribute('y')) <= g.bottom && t.getAttribute('text-anchor') === 'end')
        .map((t) => t.textContent!);
    };
    const usd = { style: 'currency', currency: 'USD' };
    for (const [low, high, format] of [
      [2_310_000, 2_318_000, usd],
      [10_005, 10_038, undefined],
      [2_310_000, 2_480_000, usd]
    ] as const) {
      const data = [0, 1, 2, 3].map((i) => ({ t: `2026-11-0${i + 2}`, v: low + ((high - low) * i) / 3 }));
      const el = await mount({ xKey: 't', xType: 'time', locale: 'en-US', series: [{ key: 'v', label: 'Value' }], data, ...(format ? { valueFormat: format } : {}) });
      const labels = yTicks(el);
      expect(labels.length, `${low}..${high}`).toBeGreaterThan(1);
      expect(new Set(labels).size, labels.join(' ')).toBe(labels.length);
    }
    const el = await stock({ locale: 'en-US' });
    const axisLabels = (el as unknown as { axisLabels: (t: number[], s: number, m: number, f?: object) => string[] }).axisLabels.bind(el);
    expect(axisLabels([90_150, 90_200, 90_250], 50, 90_250, usd)).toEqual(['$90.15K', '$90.20K', '$90.25K']);
    expect(axisLabels([1_000_000, 1_000_100, 1_000_200], 100, 1_000_200, usd)).toEqual(['$1.0000M', '$1.0001M', '$1.0002M']);
    // Compact labels that need no extra decimals are unchanged.
    expect(axisLabels([1_800_000, 2_000_000, 2_200_000], 200_000, 2_200_000, usd)).toEqual(['$1.8M', '$2.0M', '$2.2M']);
    // A significant-digit cap leaves decimals no say, so the axis drops the cap rather than repeat a label.
    expect(new Set(axisLabels([2_310_000, 2_312_000, 2_314_000], 2000, 2_314_000, { maximumSignificantDigits: 2 })).size).toBe(3);
  });

  it('labels each point by the resolution of the data when xFormat is unset or did not parse', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const series = [{ key: 'v', label: 'Value' }];
    const pointLabels = (el: ALLineChart) => (el as unknown as { points: Array<{ label: string }> }).points.map((p) => p.label);

    // One date-only row is a day, not "12:00 AM".
    const single = await mount({ xKey: 't', xType: 'time', locale: 'en-US', series, data: [{ t: '2026-11-03', v: 42 }] });
    expect(pointLabels(single)).toEqual(['Nov 3']);
    // Monthly keys ("2026-01") are those months in every time zone, and each reads once.
    const monthly = ['2025-11', '2025-12', '2026-01', '2026-11'].map((t, i) => ({ t, v: i }));
    const months = await mount({ xKey: 't', xType: 'time', locale: 'en-US', series, data: monthly });
    expect(pointLabels(months)).toEqual(['Nov 2025', 'Dec 2025', 'Jan 2026', 'Nov 2026']);
    expect(slider(months).getAttribute('aria-valuetext')).toMatch(/^Nov 2026: Value 3$/);

    // An xFormat that is not valid JSON is reported as ignored, and the default applies.
    const intraday = ['2026-11-27T14:30:00', '2026-11-27T15:00:00', '2026-11-27T15:30:00'].map((t, i) => ({ t, v: i }));
    const badFormat = await mount({ xKey: 't', xType: 'time', locale: 'en-US', series, data: intraday, xFormat: '{hour:"numeric"}' });
    expect(pointLabels(badFormat)).toEqual(['2:30 PM', '3:00 PM', '3:30 PM']);
    expect(warn.mock.calls.some(([m]) => String(m).includes('The xFormat attribute is not valid JSON'))).toBe(true);
  });

  it('skips a row whose time a Date cannot hold, with a warning, and still draws the rest', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const data = [
      { t: 1.764e18, v: 1 },
      { t: Date.UTC(2026, 10, 2, 12), v: 2 },
      { t: Date.UTC(2026, 10, 3, 12), v: 3 }
    ];
    const el = await mount({ heading: 'Nanoseconds', xKey: 't', xType: 'time', locale: 'en-US', series: [{ key: 'v', label: 'Value' }], data });
    expect(root(el).querySelector('figcaption')?.textContent).toContain('Nanoseconds');
    expect(lines(el)).toHaveLength(1);
    expect(warn.mock.calls.some(([m]) => String(m).includes('1 of 3 rows have no a date or time'))).toBe(true);
  });

  it('honours valueMin and valueMax on the value axis', async () => {
    const el = await stock({ valueMin: '0', valueMax: '3000', locale: 'en-US' });
    const ticks = [...root(el).querySelectorAll('.al-c-chart__tick')].map((t) => t.textContent);
    expect(ticks).toContain('0');
    expect(ticks).toContain('3,000');
  });

  it('drops the end labels when two would overlap, keeping the legend', async () => {
    const el = await stock({
      data: STOCK.map((row, i) => (i === STOCK.length - 1 ? { ...row, inbound: 2000, outbound: 1999 } : row))
    });
    expect(root(el).querySelectorAll('.al-c-line-chart__label').length).toBe(0);
    expect(root(el).querySelector('.al-c-chart__legend')).not.toBeNull();
  });

  it('glides the crosshair with the theme hover duration, which reduced motion sets to zero', async () => {
    const reduced = await mount({ xKey: 'week', xType: 'time', series: SERIES, data: STOCK }, 640, (chart) => {
      const theme = document.createElement('al-theme');
      theme.setAttribute('motion', 'reduced');
      theme.append(chart);
      return theme;
    });
    slider(reduced).focus();
    await reduced.updateComplete;
    const crosshair = root(reduced).querySelector('.al-c-chart__crosshair') as SVGGElement;
    expect(getComputedStyle(crosshair).transitionDuration).toBe('0s');

    const full = await stock();
    slider(full).focus();
    await full.updateComplete;
    expect(getComputedStyle(root(full).querySelector('.al-c-chart__crosshair')!).transitionDuration).not.toBe('0s');
  });

  it('has no axe violations, in the chart view and in the table view', async () => {
    const el = await stock({ description: 'Units per week', headingTagName: 'h2', hasMarkers: true });
    expect(await axeViolations(el.parentElement!)).toEqual([]);
    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await settle(el);
    expect(await axeViolations(el.parentElement!)).toEqual([]);
  });
});

describe('al-line-chart toolbar in a narrow chart', () => {
  it('wraps its controls inside the chart instead of running past its edge', async () => {
    // A range picker plus the table toggle in a phone-width card ran 39px past
    // the card edge (out of sight and out of reach) because the toolbar could
    // neither shrink nor wrap.
    const el = await mount({ heading: 'Stock movement', xKey: 'week', xType: 'time', series: SERIES, data: STOCK }, 300, (chart) => {
      const actions = document.createElement('div');
      actions.slot = 'actions';
      for (const label of ['1 month', '3 months', '6 months']) {
        const button = document.createElement('button');
        button.textContent = label;
        button.style.whiteSpace = 'nowrap';
        actions.append(button);
      }
      chart.append(actions);
      return chart;
    });
    const chart = root(el).querySelector('figure')!.getBoundingClientRect();
    const toggle = (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).getBoundingClientRect();
    expect(toggle.right, 'the table toggle stays inside the chart').toBeLessThanOrEqual(chart.right + 0.5);
    expect(toggle.width, 'and is still drawn').toBeGreaterThan(0);
  });
});
