import { describe, expect, it, vi } from 'vitest';
import {
  axisNumberOptions,
  colorBytes,
  contrastRatio,
  cssLength,
  defaultTimeFormat,
  invalidJson,
  jsonAttribute,
  numberFormat,
  pointTimeFormat,
  readNumber,
  readTime,
  reportInvalidJson,
  resolveLocale
} from './chart-format';

describe('chart-format', () => {
  it('reads numbers and numeric strings, and nothing else, as values', () => {
    expect(readNumber(2140)).toBe(2140);
    expect(readNumber('2140')).toBe(2140);
    expect(readNumber(' -3.5 ')).toBe(-3.5);
    expect(readNumber('1,234')).toBeNull();
    expect(readNumber('')).toBeNull();
    expect(readNumber(null)).toBeNull();
    expect(readNumber(Number.NaN)).toBeNull();
    expect(readNumber(true)).toBeNull();
  });

  it('reads a date-only string as that calendar day in local time, not UTC midnight', () => {
    const ms = readTime('2026-11-03')!;
    const d = new Date(ms);
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 10, 3, 0]);
    expect(readTime('2026-11-27T14:30:00Z')).toBe(Date.UTC(2026, 10, 27, 14, 30));
    expect(readTime(1_700_000_000_000)).toBe(1_700_000_000_000);
    expect(readTime('not a date')).toBeNull();
  });

  it('reads a month ("2026-11") and a year ("2026") as local calendar dates, not UTC midnight', () => {
    const local = (ms: number | null) => {
      const d = new Date(ms!);
      return [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()];
    };
    expect(local(readTime('2026-01'))).toEqual([2026, 0, 1, 0]);
    expect(local(readTime('2026-11'))).toEqual([2026, 10, 1, 0]);
    expect(local(readTime('2026'))).toEqual([2026, 0, 1, 0]);
    expect(local(readTime('0099-05-02'))).toEqual([99, 4, 2, 0]);
    // A day or month that does not exist is unreadable, not rolled into the next month.
    expect(readTime('2026-13')).toBeNull();
    expect(readTime('2026-02-30')).toBeNull();
  });

  it('reads an instant a Date cannot hold (epoch nanoseconds) as unreadable instead of throwing later', () => {
    expect(readTime(1.764e18)).toBeNull();
    expect(readTime(-8.64e15 - 1)).toBeNull();
    expect(readTime(8.64e15)).toBe(8.64e15);
    expect(readTime(new Date(Number.NaN))).toBeNull();
  });

  it('chooses the default date format from the resolution of the data, so every point has its own label', () => {
    const day = 86_400_000;
    const at = (y: number, m: number, d: number, h = 0, min = 0, sec = 0) => new Date(y, m, d, h, min, sec).getTime();
    const labels = (times: number[]) => {
      const f = new Intl.DateTimeFormat('en-US', pointTimeFormat(times));
      return times.map((t) => f.format(t));
    };
    // One date-only row is a day, not "12:00 AM".
    expect(labels([at(2026, 10, 3)])).toEqual(['Nov 3']);
    // Two days 23 hours apart (a daylight-saving change) are two days.
    expect(labels([at(2026, 2, 8), at(2026, 2, 9)])).toEqual(['Mar 8', 'Mar 9']);
    // Thirteen monthly points across a year: months, each once.
    const monthly = Array.from({ length: 13 }, (_, i) => at(2025, 10 + i, 1));
    expect(new Set(labels(monthly)).size).toBe(13);
    expect(labels(monthly)[0]).toBe('Nov 2025');
    expect(labels([at(2024, 0, 1), at(2025, 0, 1)])).toEqual(['2024', '2025']);
    // 500 daily points: one label per day, with the year.
    const daily = Array.from({ length: 500 }, (_, i) => at(2025, 0, 1 + i));
    expect(new Set(labels(daily)).size).toBe(500);
    expect(labels(daily)[0]).toBe('Jan 1, 2025');
    // Hourly points over five days carry the day and the time.
    const hourly = Array.from({ length: 35 }, (_, i) => at(2026, 10, 2) + i * 3 * 3_600_000);
    expect(new Set(labels(hourly)).size).toBe(35);
    // Intraday points within one day stay a time of day, and a single instant keeps its time.
    expect(labels([at(2026, 10, 30, 9, 30), at(2026, 10, 30, 10, 0)])).toEqual(['9:30 AM', '10:00 AM']);
    expect(labels([at(2026, 10, 30, 9, 30)])).toEqual(['9:30 AM']);
    // Daily points stamped off midnight are still one label per day.
    const offMidnight = Array.from({ length: 5 }, (_, i) => at(2026, 10, 2, 19) + i * day);
    expect(labels(offMidnight)).toEqual(['Nov 2', 'Nov 3', 'Nov 4', 'Nov 5', 'Nov 6']);
  });

  it('keeps the old span-based format available, deprecated', () => {
    const day = 86_400_000;
    expect(defaultTimeFormat(0, 6 * 3_600_000)).toEqual({ hour: 'numeric', minute: '2-digit' });
    expect(defaultTimeFormat(0, 60 * day)).toEqual({ month: 'short', day: 'numeric' });
    expect(defaultTimeFormat(0, 800 * day)).toEqual({ month: 'short', year: 'numeric' });
  });

  it('goes compact on an axis that reaches 10,000, unless a notation was chosen', () => {
    expect(axisNumberOptions({ style: 'currency', currency: 'USD' }, 9_999)).toEqual({ style: 'currency', currency: 'USD' });
    const compact = axisNumberOptions({ style: 'currency', currency: 'USD' }, 2_500_000);
    expect(compact).toMatchObject({ notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
    expect(new Intl.NumberFormat('en-US', compact).format(2_500_000)).toBe('$2.5M');
    expect(axisNumberOptions({ notation: 'standard' }, 2_500_000)).toEqual({ notation: 'standard' });
  });

  it('remembers invalid JSON instead of dropping it, and reports it once by attribute name', () => {
    const converter = jsonAttribute('data');
    const fromAttribute = converter.fromAttribute as (value: string | null) => unknown;
    expect(fromAttribute('[{"x":1}]')).toEqual([{ x: 1 }]);
    expect(fromAttribute(null)).toBeUndefined();
    const bad = fromAttribute("[{x: 1}]");
    expect(invalidJson(bad)).toMatchObject({ attribute: 'data', text: '[{x: 1}]' });

    const host = document.createElement('al-line-chart');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(reportInvalidJson(host, bad)).toBe(true);
    reportInvalidJson(host, bad);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('[al-line-chart] The data attribute is not valid JSON');
    warn.mockRestore();
  });

  it('falls back to the default format, with a warning, when Intl rejects the options', () => {
    const host = document.createElement('al-sparkline');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const format = numberFormat(host, 'en-US', { style: 'currency', currency: 'NOT-A-CODE' }, 'valueFormat');
    expect(format.format(1234.5)).toBe('1,234.5');
    expect(String(warn.mock.calls[0][0])).toContain('valueFormat could not be used');
    warn.mockRestore();
  });

  it('reads a lang written with underscores as the hyphenated tag, and keeps the options either way', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const page = document.createElement('div');
    page.setAttribute('lang', 'en_US');
    const host = document.createElement('al-sparkline');
    page.append(host);
    document.body.append(page);
    expect(resolveLocale(host)).toBe('en-US');
    expect(String(warn.mock.calls[0][0])).toContain('lang "en_US" is not a valid language tag');
    expect(numberFormat(host, resolveLocale(host), { style: 'percent' }, 'valueFormat').format(0.25)).toBe('25%');
    // A tag no rewrite saves still keeps the options, and the warning names the locale.
    const other = document.createElement('al-line-chart');
    expect(numberFormat(other, 'en_US_not a tag', { style: 'percent' }, 'valueFormat').format(0.25)).toMatch(/25\s?%/);
    expect(warn.mock.calls.some(([m]) => String(m).includes('locale "en_US_not a tag" is not a valid language tag'))).toBe(true);
    expect(warn.mock.calls.some(([m]) => String(m).includes('valueFormat could not be used'))).toBe(false);
    page.remove();
    warn.mockRestore();
  });

  it('takes the locale from the nearest lang attribute, across shadow roots', () => {
    const outer = document.createElement('div');
    outer.setAttribute('lang', 'de-DE');
    const shadowHost = document.createElement('div');
    outer.append(shadowHost);
    const inner = document.createElement('span');
    shadowHost.attachShadow({ mode: 'open' }).append(inner);
    document.body.append(outer);
    expect(resolveLocale(inner)).toBe('de-DE');
    expect(resolveLocale(inner, 'fr-FR')).toBe('fr-FR');
    outer.remove();
  });

  it('converts rem and em token values to pixels', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
    expect(cssLength('0.5rem', el)).toBe(0.5 * rootSize);
    expect(cssLength('240px', el)).toBe(240);
    expect(cssLength('', el)).toBeNull();
    el.remove();
  });

  it('reads any CSS colour as sRGB bytes, and reports an unreadable one as null', () => {
    expect(colorBytes('#2e5ce6')).toEqual([46, 92, 230]);
    expect(colorBytes('rgb(255 255 255)')).toEqual([255, 255, 255]);
    const oklch = colorBytes('oklch(0.5 0.2 260)')!;
    expect(oklch).toHaveLength(3);
    expect(colorBytes('not-a-colour')).toBeNull();
    expect(colorBytes('')).toBeNull();
  });

  it('computes the WCAG contrast ratio either way round', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrastRatio([255, 255, 255], [46, 92, 230])).toBeCloseTo(5.54, 2);
    expect(contrastRatio([46, 92, 230], [255, 255, 255])).toBeCloseTo(5.54, 2);
    expect(contrastRatio([120, 120, 120], [120, 120, 120])).toBe(1);
  });
});
