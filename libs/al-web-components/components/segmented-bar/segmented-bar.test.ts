import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '../theme/theme';
import { colorBytes, contrastRatio } from '../chart/chart-format';
import './segmented-bar';
import type { ALSegmentedBar } from './segmented-bar';

const STOCK = [
  { label: 'Austin', value: 942000 },
  { label: 'Reno', value: 720000 },
  { label: 'Columbus', value: 611000 },
  { label: 'Savannah', value: 207000 }
];
const ALLOCATION = [
  { label: 'Technology', value: 0.48 },
  { label: 'Health care', value: 0.18 },
  { label: 'Financials', value: 0.15 },
  { label: 'Cash and other', value: 0.19 }
];

type Attrs = Record<string, string | boolean | object>;
type Geometry = { segments: Array<{ index: number; x: number; width: number; label: { ink: string } | null }>; y: number; thickness: number };

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));

async function settle(el: ALSegmentedBar) {
  await el.updateComplete;
  await frame();
  await frame();
  await el.updateComplete;
}

async function mount(attrs: Attrs, width = 640, wrap?: (el: HTMLElement) => HTMLElement): Promise<ALSegmentedBar> {
  const host = await fixture<HTMLDivElement>(html`<div style="inline-size: ${width}px"></div>`);
  const el = document.createElement('al-segmented-bar') as ALSegmentedBar;
  for (const [name, value] of Object.entries(attrs)) {
    if (value === true) el.setAttribute(name, '');
    else if (value !== false) el.setAttribute(name, typeof value === 'string' ? value : JSON.stringify(value));
  }
  host.append(wrap ? wrap(el) : el);
  await settle(el);
  return el;
}

const stock = (extra: Attrs = {}, width = 640) =>
  mount({
    heading: 'Stock value by warehouse',
    locale: 'en-US',
    partLabel: 'Warehouse',
    valueLabel: 'Stock value',
    valueFormat: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
    data: STOCK,
    ...extra
  }, width);
const allocation = (extra: Attrs = {}, width = 640, wrap?: (el: HTMLElement) => HTMLElement) =>
  mount({ heading: 'Allocation by sector', locale: 'en-US', isTall: true, valueFormat: { style: 'percent' }, data: ALLOCATION, ...extra }, width, wrap);

const root = (el: ALSegmentedBar) => el.shadowRoot!;
const slider = (el: ALSegmentedBar) => root(el).querySelector('[role="slider"]') as HTMLElement;
const segments = (el: ALSegmentedBar) => [...root(el).querySelectorAll('.al-c-segmented-bar__segment')] as SVGPathElement[];
const geometry = (el: ALSegmentedBar) => (el as unknown as { geometry: Geometry }).geometry;
const legend = (el: ALSegmentedBar) => [...root(el).querySelectorAll('.al-c-chart__legend-item')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());

async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function tokenLength(token: string): Promise<number> {
  const probe = await fixture<HTMLDivElement>(html`<div style="block-size: var(${token})"></div>`);
  return probe.getBoundingClientRect().height;
}

async function press(el: ALSegmentedBar, key: string) {
  slider(el).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }));
  await el.updateComplete;
}

/** The contrast between each printed share and the segment it is printed on. */
function printedContrasts(el: ALSegmentedBar): number[] {
  return [...root(el).querySelectorAll('.al-c-segmented-bar__segments .al-c-segmented-bar__share')].map((text) => {
    const segment = text.previousElementSibling as SVGPathElement;
    return contrastRatio(colorBytes(getComputedStyle(text).fill)!, colorBytes(getComputedStyle(segment).fill)!);
  });
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

afterEach(() => vi.restoreAllMocks());

describe('al-segmented-bar', () => {
  it('is a figure with a slider over the parts that reads each part, its value and its share', async () => {
    const el = await stock({ description: 'At cost' });
    const figure = root(el).querySelector('figure')!;
    expect(figure.getAttribute('aria-labelledby')).toBe('heading');
    const s = slider(el);
    expect(s.getAttribute('aria-label')).toBe('Stock value by warehouse');
    expect(s.getAttribute('aria-valuemax')).toBe('4');
    await press(el, 'Home');
    expect(s.getAttribute('aria-valuetext')).toBe('Austin: $942,000, 38%');
    await press(el, 'ArrowRight');
    expect(s.getAttribute('aria-valuetext')).toBe('Reno: $720,000, 29%');

    // Values that are shares already are read once.
    const shares = await allocation();
    await press(shares, 'Home');
    expect(slider(shares).getAttribute('aria-valuetext')).toBe('Technology: 48%');
  });

  it('makes each segment as wide as its share, the whole as wide as the chart, with 2px gaps between', async () => {
    const el = await stock({}, 600);
    const g = geometry(el);
    const total = STOCK.reduce((sum, p) => sum + p.value, 0);
    const available = 600 - 3 * 2;
    g.segments.forEach((s, i) => expect(s.width).toBeCloseTo((STOCK[i].value / total) * available, 3));
    for (let i = 1; i < g.segments.length; i += 1) {
      expect(g.segments[i].x - (g.segments[i - 1].x + g.segments[i - 1].width)).toBeCloseTo(2, 3);
    }
    const last = g.segments.at(-1)!;
    expect(last.x + last.width).toBeCloseTo(600, 3);
  });

  it('draws the thin form as an 8px rounded bar in a 24px target, with the shares in the legend', async () => {
    const el = await stock();
    const g = geometry(el);
    expect(g.thickness).toBe(await tokenLength('--al-semantic-space-xs'));
    expect(slider(el).getBoundingClientRect().height).toBe(await tokenLength('--al-semantic-size-icon-lg'));
    const paths = segments(el).map((p) => p.getAttribute('d')!);
    expect(paths[0]).toContain('A');
    expect(paths[1]).not.toContain('A');
    expect(paths.at(-1)).toContain('A');
    expect(root(el).querySelectorAll('.al-c-segmented-bar__segments .al-c-segmented-bar__share')).toHaveLength(0);
    expect(legend(el)).toEqual(['Austin 38%', 'Reno 29%', 'Columbus 25%', 'Savannah 8%']);
    // Parts take the categorical slots in order; the legend keys them with swatches.
    expect(getComputedStyle(segments(el)[1]).fill).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-2'));
  });

  it('prints each share inside its tall block in an ink that reaches the large-text contrast, and leaves the legend free of repeats', async () => {
    const el = await allocation();
    const g = geometry(el);
    expect(g.thickness).toBe(await tokenLength('--al-semantic-space-xl'));
    const contrasts = printedContrasts(el);
    expect(contrasts).toHaveLength(4);
    for (const c of contrasts) expect(c).toBeGreaterThanOrEqual(3);
    const share = root(el).querySelector('.al-c-segmented-bar__segments .al-c-segmented-bar__share') as SVGTextElement;
    expect(parseFloat(getComputedStyle(share).fontSize)).toBeGreaterThanOrEqual(18.66);
    // The legend keeps every share for assistive technology, hidden where the block prints it.
    const details = [...root(el).querySelectorAll('.al-c-chart__legend-detail')];
    expect(details.map((d) => d.textContent!.trim())).toEqual(['48%', '18%', '15%', '19%']);
    expect(details.every((d) => d.classList.contains('al-c-chart__legend-detail--hidden'))).toBe(true);
  });

  it('moves the share of a block too narrow to print it into the legend', async () => {
    const el = await allocation({ data: [...ALLOCATION.slice(0, 3), { label: 'Cash', value: 0.01 }, { label: 'Other', value: 0.18 }] }, 400);
    const narrow = geometry(el).segments[3];
    expect(narrow.label).toBeNull();
    const detail = root(el).querySelectorAll('.al-c-chart__legend-detail')[3];
    expect(detail.classList.contains('al-c-chart__legend-detail--hidden')).toBe(false);
    expect(detail.textContent!.trim()).toBe('1%');
  });

  it('picks the ink again when the theme switches mode under it', async () => {
    let theme!: HTMLElement;
    const el = await allocation({}, 640, (chart) => {
      theme = document.createElement('al-theme');
      theme.setAttribute('color-scheme', 'dark');
      theme.append(chart);
      return theme;
    });
    const darkInks = geometry(el).segments.map((s) => s.label?.ink);
    // The unit-test page carries only the dark token bundle, so switching to light is simulated
    // the way the light bundle does it for the two inks: content turns dark and
    // content-on-secondary (the opposite ink) light. The mode attribute is what tells the chart
    // to measure again.
    theme.style.setProperty('--al-semantic-color-content', 'var(--al-primitive-color-neutral-light-800)');
    theme.style.setProperty('--al-semantic-color-content-on-secondary', 'var(--al-primitive-color-neutral-light-0)');
    theme.setAttribute('color-scheme', 'light');
    await frame();
    await settle(el);
    await frame();
    await settle(el);
    const lightInks = geometry(el).segments.map((s) => s.label?.ink);
    expect(lightInks).not.toEqual(darkInks);
    for (const c of printedContrasts(el)) expect(c).toBeGreaterThanOrEqual(3);
  });

  it('draws nothing for a part at zero but keeps it in the legend and the table, and leaves out a negative part with a warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const el = await stock({ data: [...STOCK.slice(0, 2), { label: 'Columbus', value: 0 }, { label: 'Refunds', value: -500 }, STOCK[3]] });
    expect(segments(el)).toHaveLength(3);
    expect(legend(el)).toContain('Columbus 0%');
    expect(legend(el).some((l) => l.startsWith('Refunds'))).toBe(false);
    expect(warn.mock.calls.some(([m]) => String(m).includes('1 parts have a negative value'))).toBe(true);
    // The keys still reach the part at zero.
    await press(el, 'Home');
    await press(el, 'ArrowRight');
    await press(el, 'ArrowRight');
    expect(slider(el).getAttribute('aria-valuetext')).toBe('Columbus: $0, 0%');
  });

  it('draws isMuted in the muted colour, keeps a pinned colorSlot, and warns past six parts', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const many = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((label, i) => ({ label, value: 10 - i }));
    const el = await mount({ data: [...many.slice(0, 6), { label: 'Other', value: 3, isMuted: true }, { label: 'Pinned', value: 2, colorSlot: 8 }] });
    const fills = segments(el).map((s) => getComputedStyle(s).fill);
    expect(fills[6]).toBe(await tokenColor('--al-semantic-color-data-viz-muted'));
    expect(fills[7]).toBe(await tokenColor('--al-semantic-color-data-viz-categorical-8'));
    expect(warn.mock.calls.some(([m]) => String(m).includes('8 parts are hard to tell apart'))).toBe(true);
  });

  it('warns when percent values do not add up to the whole', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await allocation({ data: ALLOCATION.slice(0, 3) });
    expect(warn.mock.calls.some(([m]) => String(m).includes('the values add up to 81%'))).toBe(true);
  });

  it('shows every value and share in the table view, and no share column when the values are shares', async () => {
    const el = await stock();
    (root(el).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await el.updateComplete;
    const table = root(el).querySelector('.al-c-chart__table-view') as HTMLElement & { columns: Array<{ label: string }>; data: Array<Record<string, string>> };
    expect(table.columns.map((c) => c.label)).toEqual(['Warehouse', 'Stock value', 'Share']);
    expect(table.data[0]).toMatchObject({ __x: 'Austin', __v: '$942,000', __share: '38%' });

    const shares = await allocation();
    (root(shares).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await shares.updateComplete;
    const shareTable = root(shares).querySelector('.al-c-chart__table-view') as HTMLElement & { columns: Array<{ label: string }> };
    expect(shareTable.columns.map((c) => c.label)).toEqual(['Part', 'Value']);
  });

  it('finds the part under the pointer, outlines it, and fires onSegmentedBarPartChange', async () => {
    const el = await stock();
    const seen: Array<{ index: number; row: unknown }> = [];
    el.addEventListener('onSegmentedBarPartChange', (e) => seen.push((e as CustomEvent).detail));
    const box = slider(el).getBoundingClientRect();
    const reno = geometry(el).segments[1];
    slider(el).dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + reno.x + 3, clientY: box.top + 10, bubbles: true, pointerType: 'mouse' }));
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: 1, row: STOCK[1] });
    expect(root(el).querySelector('.al-c-segmented-bar__outline')).not.toBeNull();
    slider(el).dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerType: 'mouse' }));
    await el.updateComplete;
    expect(seen.at(-1)).toEqual({ index: -1, row: null });
    expect(root(el).querySelector('.al-c-segmented-bar__outline')).toBeNull();
  });

  it('has no axe violations, thin, tall and in the table view', async () => {
    const thin = await stock({ description: 'At cost', headingTagName: 'h2' });
    expect(await axeViolations(thin.parentElement!)).toEqual([]);
    const tall = await allocation();
    expect(await axeViolations(tall.parentElement!)).toEqual([]);
    (root(tall).querySelector('.al-c-chart__table-toggle') as HTMLElement).click();
    await settle(tall);
    expect(await axeViolations(tall.parentElement!)).toEqual([]);
  });
});
