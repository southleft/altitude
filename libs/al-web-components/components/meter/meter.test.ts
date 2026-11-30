import axe from 'axe-core';
import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './meter';
import type { ALMeter } from './meter';

const meterBox = (el: ALMeter) => el.shadowRoot!.querySelector('[role="meter"]') as HTMLElement;
const header = (el: ALMeter) => el.shadowRoot!.querySelector('.al-c-meter__header') as HTMLElement | null;
const track = (el: ALMeter) => el.shadowRoot!.querySelector('.al-c-meter__track') as HTMLElement;
const fill = (el: ALMeter) => el.shadowRoot!.querySelector('.al-c-meter__fill') as HTMLElement;
const statusOf = (el: ALMeter) =>
  (['info', 'success', 'warning', 'danger'] as const).find((s) => meterBox(el).classList.contains(`al-c-meter--${s}`));

type Attrs = Partial<Record<'value' | 'min' | 'max' | 'low' | 'high' | 'optimum', number>>;

/** Mount an al-meter with exactly these attributes set (unset ones stay absent). */
async function mount(attrs: Attrs, extra: Record<string, string> = {}): Promise<ALMeter> {
  const el = document.createElement('al-meter') as ALMeter;
  el.setAttribute('label', 'Test meter');
  for (const [k, v] of Object.entries({ ...attrs, ...extra })) el.setAttribute(k, String(v));
  const host = await fixture<HTMLDivElement>(html`<div style="inline-size: 200px"></div>`);
  host.append(el);
  await el.updateComplete;
  return el;
}

/** The same attributes on a NATIVE meter, which Chromium normalizes per the HTML Standard. */
function nativeMeter(attrs: Attrs): HTMLMeterElement {
  const m = document.createElement('meter');
  for (const [k, v] of Object.entries(attrs)) m.setAttribute(k, String(v));
  return m;
}

/**
 * The HTML region rule, written out independently of the component and fed the NATIVE
 * meter's actual values, so the component's normalization is checked against Chromium's.
 */
function expectedStatus(m: HTMLMeterElement): 'success' | 'warning' | 'danger' {
  const { value, low, high, optimum } = m;
  if (low <= optimum && optimum <= high) return low <= value && value <= high ? 'success' : 'warning';
  if (optimum < low) return value < low ? 'success' : value <= high ? 'warning' : 'danger';
  return value > high ? 'success' : value >= low ? 'warning' : 'danger';
}

async function tokenBackground(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="background-color: var(${token})">x</span>`);
  return getComputedStyle(probe).backgroundColor;
}

async function axeViolations(el: Element) {
  const results = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
  });
  return results.violations.map((v) => v.id);
}

describe('al-meter', () => {
  it('uses the HTML meter defaults: min 0, max 1, value 0, and exposes them on role="meter"', async () => {
    const el = await mount({});
    expect(meterBox(el).getAttribute('aria-valuemin')).toBe('0');
    expect(meterBox(el).getAttribute('aria-valuemax')).toBe('1');
    expect(meterBox(el).getAttribute('aria-valuenow')).toBe('0');
    expect(fill(el).style.inlineSize).toBe('0%');
  });

  it('normalizes value, min and max exactly as a native <meter> does', async () => {
    const cases: Attrs[] = [
      { value: 0.4 },
      { value: 64, max: 100 },
      { value: 150, max: 100 }, // clamped to max
      { value: -5, min: 0, max: 10 }, // clamped to min
      { value: 5, min: 10, max: 2 }, // max below min is min
      { value: 3, min: 2 }, // default max 1 is below min: max becomes min
      { value: 0.5, min: -1, max: 1 }
    ];
    for (const attrs of cases) {
      const el = await mount(attrs);
      const native = nativeMeter(attrs);
      const label = JSON.stringify(attrs);
      expect(Number(meterBox(el).getAttribute('aria-valuemin')), label).toBe(native.min);
      expect(Number(meterBox(el).getAttribute('aria-valuemax')), label).toBe(native.max);
      expect(Number(meterBox(el).getAttribute('aria-valuenow')), label).toBe(native.value);
    }
  });

  it('derives its status from low/high/optimum by the HTML region rule, matching native normalization', async () => {
    const cases: Attrs[] = [
      // optimum within low..high: the middle band is good, both sides suboptimal
      { value: 45, max: 100, low: 40, high: 60, optimum: 50 },
      { value: 40, max: 100, low: 40, high: 60, optimum: 50 }, // boundary is inside the band
      { value: 72, max: 100, low: 40, high: 60, optimum: 50 },
      { value: 10, max: 100, low: 40, high: 60, optimum: 50 },
      // optimum below low: lower is better
      { value: 48, max: 100, low: 85, high: 95, optimum: 0 },
      { value: 85, max: 100, low: 85, high: 95, optimum: 0 }, // value == low is suboptimal
      { value: 95, max: 100, low: 85, high: 95, optimum: 0 }, // value == high is still suboptimal
      { value: 97, max: 100, low: 85, high: 95, optimum: 0 },
      // optimum above high: higher is better
      { value: 320, max: 400, low: 40, high: 100, optimum: 400 },
      { value: 100, max: 400, low: 40, high: 100, optimum: 400 }, // value == high is suboptimal
      { value: 40, max: 400, low: 40, high: 100, optimum: 400 }, // value == low is suboptimal
      { value: 12, max: 400, low: 40, high: 100, optimum: 400 },
      // out-of-range thresholds are clamped before the rule runs
      { value: 50, max: 100, low: -20, high: 300, optimum: 500 },
      { value: 20, max: 100, low: 70, high: 30 }, // high below low becomes low
      // one threshold alone is still a judgement
      { value: 91, max: 100, high: 85, optimum: 50 },
      { value: 6400, max: 25000, high: 18000, optimum: 0 },
      { value: 0.3, optimum: 0.9 }
    ];
    for (const attrs of cases) {
      const el = await mount(attrs);
      expect(statusOf(el), JSON.stringify(attrs)).toBe(expectedStatus(nativeMeter(attrs)));
    }
  });

  it('reads numeric strings set as properties, as frameworks that set properties pass them', async () => {
    // Svelte 5 compiles <al-meter value="91" max="100" high="85" optimum="50"> to property
    // assignments of the strings ("91", not 91); Lit's Number converter only covers attributes.
    const host = await fixture<HTMLDivElement>(html`<div style="inline-size: 200px"></div>`);
    const austin = document.createElement('al-meter') as ALMeter;
    const margin = document.createElement('al-meter') as ALMeter;
    host.append(austin, margin);
    Object.assign(austin, { label: 'Austin', value: '64', max: '100' });
    Object.assign(margin, { label: 'Margin used', value: '91', max: '100', high: '85', optimum: '50' });
    await austin.updateComplete;
    await margin.updateComplete;

    expect(meterBox(austin).getAttribute('aria-valuenow')).toBe('64');
    expect(meterBox(austin).getAttribute('aria-valuemax')).toBe('100');
    expect(fill(austin).style.inlineSize).toBe('64%');
    expect(statusOf(austin)).toBe('info');

    expect(meterBox(margin).getAttribute('aria-valuenow')).toBe('91');
    expect(meterBox(margin).getAttribute('aria-valuemax')).toBe('100');
    expect(fill(margin).style.inlineSize).toBe('91%');
    expect(statusOf(margin)).toBe('warning');

    // A blank or non-numeric string is unset, falling back to the HTML defaults.
    Object.assign(austin, { value: '  ', max: 'abc', low: '' });
    await austin.updateComplete;
    expect(meterBox(austin).getAttribute('aria-valuenow')).toBe('0');
    expect(meterBox(austin).getAttribute('aria-valuemax')).toBe('1');
    expect(statusOf(austin), 'a blank threshold is no threshold').toBe('info');
  });

  it('makes no judgement without thresholds: the info fill, where a native meter would show "good"', async () => {
    const el = await mount({ value: 64, max: 100 });
    expect(statusOf(el)).toBe('info');
  });

  it('lets status override the thresholds, and ignores a value outside the status set', async () => {
    const overridden = await mount({ value: 48, max: 100, low: 85, high: 95, optimum: 0 }, { status: 'danger' });
    expect(statusOf(overridden)).toBe('danger');

    const bogus = await mount({ value: 48, max: 100, low: 85, high: 95, optimum: 0 }, { status: 'critical' });
    expect(statusOf(bogus), 'an unknown status falls back to the thresholds').toBe('success');
  });

  it('paints the fill with the status token and sizes it to the fraction of the range', async () => {
    const tokens = {
      info: '--al-theme-color-content-info-default',
      success: '--al-theme-color-content-success-default',
      warning: '--al-theme-color-content-warning-default',
      danger: '--al-theme-color-content-danger-default'
    };
    for (const [status, token] of Object.entries(tokens)) {
      const el = await mount({ value: 30, min: 10, max: 90 }, { status });
      expect(getComputedStyle(fill(el)).backgroundColor, status).toBe(await tokenBackground(token));
      expect(fill(el).style.inlineSize, status).toBe('25%');
      // 200px host: the measured width is the fraction of the track, not of the page.
      expect(fill(el).getBoundingClientRect().width).toBeCloseTo(track(el).getBoundingClientRect().width * 0.25, 0);
    }
  });

  it('draws an empty bar, not a full one, when the range is empty (max == min)', async () => {
    const el = await mount({ value: 5, min: 5, max: 5 });
    expect(fill(el).style.inlineSize).toBe('0%');
  });

  it('is named by its label and announces valueText, shown once in the label row', async () => {
    const el = await mount({ value: 91, max: 100 }, { valueText: '91% full' });
    const box = meterBox(el);
    const labelledBy = box.getAttribute('aria-labelledby')!;
    expect(el.shadowRoot!.getElementById(labelledBy)!.textContent).toBe('Test meter');
    expect(box.getAttribute('aria-valuetext')).toBe('91% full');
    expect(header(el)!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Test meter 91% full');
    // The row is the meter's name and value already; exposed, it was read twice.
    expect(header(el)!.getAttribute('aria-hidden')).toBe('true');
  });

  it('omits aria-valuetext without valueText, so the bare number is announced', async () => {
    const el = await mount({ value: 0.5 });
    expect(meterBox(el).hasAttribute('aria-valuetext')).toBe(false);
  });

  it('isLabelHidden hides the label row visually but keeps the accessible name', async () => {
    const el = await mount({ value: 0.5 }, { islabelhidden: '', valueText: '50%' });
    const row = getComputedStyle(header(el)!);
    expect(row.position).toBe('absolute');
    expect(row.width).toBe('1px');
    expect(meterBox(el).getAttribute('aria-labelledby')).toBe('label');
    expect(meterBox(el).getAttribute('aria-valuetext')).toBe('50%');
  });

  it('sizes the bar from the space scale: md 8px, sm 4px', async () => {
    const md = await mount({ value: 0.5 });
    expect(getComputedStyle(track(md)).blockSize).toBe('8px');
    expect(getComputedStyle(fill(md)).blockSize).toBe('8px');

    const sm = await mount({ value: 0.5 }, { size: 'sm' });
    expect(getComputedStyle(track(sm)).blockSize).toBe('4px');
    expect(getComputedStyle(fill(sm)).blockSize).toBe('4px');
  });

  it('passes axe (WCAG 2.1 A/AA) when labelled, and axe catches the unlabelled meter', async () => {
    const named = await mount({ value: 91, max: 100, high: 85, optimum: 50 }, { valueText: '91% full' });
    expect(await axeViolations(named.parentElement!)).toEqual([]);

    const unnamed = document.createElement('al-meter') as ALMeter;
    unnamed.setAttribute('value', '0.5');
    const host = await fixture<HTMLDivElement>(html`<div></div>`);
    host.append(unnamed);
    await unnamed.updateComplete;
    expect(await axeViolations(host)).toContain('aria-meter-name');
  });
});
