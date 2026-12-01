import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { page } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import '../meter/meter';
import '../sparkline/sparkline';
import './stat';
import type { ALStat } from './stat';

const part = (el: ALStat, name: string) => el.shadowRoot!.querySelector(`[part="${name}"]`) as HTMLElement | null;
const chartBox = (el: ALStat) => part(el, 'chart')!;

async function settle(el: ALStat) {
  await el.updateComplete;
  for (const child of el.querySelectorAll('*')) await (child as any).updateComplete;
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="color: var(${token})">x</span>`);
  return getComputedStyle(probe).color;
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
  });
  return results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('al-stat', () => {
  it('renders the value, the label and, only with a delta, the change line', async () => {
    const el = await fixture<ALStat>(html`<al-stat value="64" label="Components"></al-stat>`);
    await settle(el);
    expect(part(el, 'value')!.textContent).toBe('64');
    expect(el.shadowRoot!.querySelector('.al-c-stat__label')!.textContent).toBe('Components');
    expect(part(el, 'trend')).toBeNull();

    el.trend = 'up';
    el.delta = '+12%';
    await settle(el);
    // The direction is read as text before the delta, never carried by the caret alone.
    expect(part(el, 'trend')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Trending up, +12%');
  });

  it('keeps the chart box out of the layout until something is slotted into it', async () => {
    const el = await fixture<ALStat>(html`<al-stat value="64" label="Components"></al-stat>`);
    await settle(el);
    expect(chartBox(el).hidden).toBe(true);
    expect(getComputedStyle(chartBox(el)).display).toBe('none');
  });

  it('renders a slotted sparkline under the change line and above the footnote, full width', async () => {
    const el = await fixture<ALStat>(html`
      <al-stat value="$2.48M" label="Inventory value" trend="up" delta="+4.1% vs last month" description="Updated 5 minutes ago">
        <al-sparkline slot="chart" size="md" trend="up" values="[2.31,2.35,2.33,2.38,2.41,2.44,2.48]" label="Inventory value, last 7 weeks"></al-sparkline>
      </al-stat>
    `);
    await settle(el);

    const box = chartBox(el);
    expect(box.hidden).toBe(false);
    const trend = part(el, 'trend')!.getBoundingClientRect();
    const chart = box.getBoundingClientRect();
    const footnote = el.shadowRoot!.querySelector('.al-c-stat__description')!.getBoundingClientRect();
    expect(chart.top).toBeGreaterThanOrEqual(trend.bottom);
    expect(footnote.top).toBeGreaterThanOrEqual(chart.bottom);

    // The sparkline takes the tile's content width and keeps its own accessible name.
    const tile = part(el, 'container')!;
    const padding = parseFloat(getComputedStyle(tile).paddingInlineStart) + parseFloat(getComputedStyle(tile).paddingInlineEnd);
    const border = parseFloat(getComputedStyle(tile).borderInlineStartWidth) * 2;
    const line = el.querySelector('al-sparkline')!.shadowRoot!.querySelector('[role="img"]')!;
    expect(Math.abs(line.getBoundingClientRect().width - (tile.getBoundingClientRect().width - padding - border))).toBeLessThan(1);
    expect(line.getAttribute('aria-label')).toMatch(/^Inventory value, last 7 weeks: /);
    expect(chart.height).toBeGreaterThan(0);
  });

  it('spaces a chart that directly follows the label (no change line) like the change line', async () => {
    const el = await fixture<ALStat>(html`
      <al-stat value="$18,450.00" label="Buying power">
        <al-meter slot="chart" size="sm" label="Margin used" isLabelHidden value="6400" max="25000" valueText="$6,400 of $25,000"></al-meter>
      </al-stat>
    `);
    await settle(el);
    const label = el.shadowRoot!.querySelector('.al-c-stat__label')!.getBoundingClientRect();
    const chart = chartBox(el).getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(part(el, 'container')!).rowGap);
    const offset = parseFloat(getComputedStyle(chartBox(el)).marginBlockStart);
    expect(offset).toBeGreaterThan(0);
    expect(Math.abs(chart.top - label.bottom - (gap + offset))).toBeLessThan(1);
    expect(el.querySelector('al-meter')!.shadowRoot!.querySelector('[role="meter"]')!.getAttribute('aria-valuetext')).toBe('$6,400 of $25,000');
  });

  it('shows a chart slotted after the first render (slotchange re-renders)', async () => {
    const el = await fixture<ALStat>(html`<al-stat value="42" label="Low-stock items"></al-stat>`);
    await settle(el);
    expect(chartBox(el).hidden).toBe(true);

    const line = document.createElement('al-sparkline');
    line.setAttribute('slot', 'chart');
    line.setAttribute('label', 'Low-stock items, last 7 days');
    line.setAttribute('values', '[31,33,36,35,38,40,42]');
    el.append(line);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await settle(el);
    expect(chartBox(el).hidden).toBe(false);
  });

  it('scales the value to the hero size with size="lg", and steps the label and change line up', async () => {
    const md = await fixture<ALStat>(html`<al-stat value="$248,312.04" label="Portfolio value" trend="up" delta="+1.31%"></al-stat>`);
    const lg = await fixture<ALStat>(html`<al-stat size="lg" value="$248,312.04" label="Portfolio value" trend="up" delta="+1.31%"></al-stat>`);
    await settle(md);
    await settle(lg);

    const fontSize = (el: ALStat, selector: string) => parseFloat(getComputedStyle(el.shadowRoot!.querySelector(selector)!).fontSize);
    // The runner's default frame is phone-sized: below the md breakpoint the display scale
    // steps down a size (display-lg -> display-md), as it does for every display figure.
    await page.viewport(414, 896);
    const phoneHero = fontSize(lg, '.al-c-stat__value');
    await page.viewport(1280, 800);
    expect(fontSize(lg, '.al-c-stat__value')).toBeGreaterThanOrEqual(48);
    expect(phoneHero).toBeLessThan(fontSize(lg, '.al-c-stat__value'));
    expect(phoneHero).toBeGreaterThan(fontSize(md, '.al-c-stat__value') - 0.01);
    expect(fontSize(lg, '.al-c-stat__value')).toBeGreaterThan(fontSize(md, '.al-c-stat__value'));
    expect(fontSize(lg, '.al-c-stat__label')).toBeGreaterThan(fontSize(md, '.al-c-stat__label'));
    expect(fontSize(lg, '.al-c-stat__trend')).toBeGreaterThan(fontSize(md, '.al-c-stat__trend'));

    const caret = (el: ALStat) => el.shadowRoot!.querySelector('.al-c-stat__trend-icon')!.shadowRoot!.querySelector('svg')!.getBoundingClientRect().width;
    expect(caret(md)).toBe(12);
    expect(caret(lg)).toBe(16);
  });

  it('inverts the colours with isPolarityInverted and with the deprecated invertPolarity alike', async () => {
    const success = await tokenColor('--al-theme-color-content-success-default');
    const danger = await tokenColor('--al-theme-color-content-danger-default');
    const inkOf = (el: ALStat) => getComputedStyle(part(el, 'trend')!).color;

    const plain = await fixture<ALStat>(html`<al-stat value="2.4%" label="Churn" trend="down" delta="-0.8%"></al-stat>`);
    const canonical = await fixture<ALStat>(html`<al-stat value="2.4%" label="Churn" trend="down" delta="-0.8%" isPolarityInverted></al-stat>`);
    const legacy = await fixture<ALStat>(html`<al-stat value="2.4%" label="Churn" trend="down" delta="-0.8%" invertPolarity></al-stat>`);
    await Promise.all([settle(plain), settle(canonical), settle(legacy)]);

    expect(inkOf(plain)).toBe(danger);
    expect(inkOf(canonical)).toBe(success);
    expect(inkOf(legacy)).toBe(success);
    // Only the colour changes: the announced direction still follows `trend`.
    expect(part(canonical, 'trend')!.textContent).toContain('Trending down');
  });

  it('passes axe (WCAG 2.1 A/AA) at both sizes with a sparkline and a meter in the chart slot', async () => {
    const el = await fixture<HTMLDivElement>(html`
      <div>
        <al-stat size="lg" value="$248,312.04" label="Portfolio value" trend="up" delta="+$3,214.55 (+1.31%) today" description="As of 3:59:58 PM ET">
          <al-sparkline slot="chart" size="md" hasArea trend="up" values="[244.1,244.9,245.3,246.8,246.2,247.5,248.3]" label="Portfolio value today"></al-sparkline>
        </al-stat>
        <al-stat value="$18,450.00" label="Buying power">
          <al-meter slot="chart" size="sm" label="Margin used" isLabelHidden value="6400" max="25000" high="18000" optimum="0" valueText="$6,400 of $25,000 margin used"></al-meter>
        </al-stat>
      </div>
    `);
    for (const stat of el.querySelectorAll('al-stat')) await settle(stat as ALStat);
    expect(await axeViolations(el)).toEqual([]);
  });
});
