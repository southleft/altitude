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

  it('chooses a default date format from the span of the data', () => {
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
