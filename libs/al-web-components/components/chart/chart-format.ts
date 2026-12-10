/**
 * Reading and formatting chart values: JSON attributes, the locale, Intl formatters, and x values
 * (time and linear). Shared by `ALChartElement` and `al-sparkline`.
 *
 * Every failure here is reported, never swallowed: a bad JSON attribute, an option set Intl
 * rejects, or a value that cannot be read produces one console warning naming the element and
 * the attribute, and the chart degrades to something visible (a gap, the default format, the
 * empty state) instead of rendering a plausible but wrong picture.
 */
import type { ComplexAttributeConverter } from 'lit';

const warned = new WeakMap<Element, Set<string>>();

/** Warn once per element per message, prefixed with the element's tag. */
export function warnOnce(host: Element, message: string): void {
  let seen = warned.get(host);
  if (!seen) {
    seen = new Set();
    warned.set(host, seen);
  }
  if (seen.has(message)) return;
  seen.add(message);
  console.warn(`[${host.localName}] ${message}`);
}

const INVALID_JSON = Symbol('al-chart-invalid-json');

/** What a JSON attribute holds when its text did not parse. */
export interface ALInvalidJson {
  [INVALID_JSON]: true;
  attribute: string;
  text: string;
}

/**
 * A JSON attribute converter that remembers a parse failure instead of dropping it.
 *
 * Lit's own `type: Array` converter turns invalid JSON into `null` without a word, so a typo in a
 * `data` attribute renders an empty chart and nothing says why. This converter returns a marker
 * instead; `invalidJson()` finds it and the element warns, naming the attribute.
 */
export function jsonAttribute(attribute: string): ComplexAttributeConverter {
  return {
    fromAttribute(value: string | null) {
      if (value === null) return undefined;
      try {
        return JSON.parse(value);
      } catch {
        const marker: ALInvalidJson = { [INVALID_JSON]: true, attribute, text: value };
        return marker;
      }
    },
    toAttribute(value: unknown) {
      return value === undefined || value === null ? null : JSON.stringify(value);
    }
  };
}

/** The parse failure a `jsonAttribute()` property holds, if it holds one. */
export function invalidJson(value: unknown): ALInvalidJson | null {
  return value !== null && typeof value === 'object' && INVALID_JSON in (value as object) ? (value as ALInvalidJson) : null;
}

/** Report a JSON attribute that did not parse. Returns true when it did not. */
export function reportInvalidJson(host: Element, value: unknown): boolean {
  const bad = invalidJson(value);
  if (!bad) return false;
  const excerpt = bad.text.length > 60 ? `${bad.text.slice(0, 57)}...` : bad.text;
  warnOnce(host, `The ${bad.attribute} attribute is not valid JSON, so it was ignored: ${excerpt}`);
  return true;
}

/**
 * The locale numbers and dates are written in: `explicit` when set, else the nearest `lang`
 * attribute up the composed tree (across shadow roots), else the runtime default. The page's
 * own language decides, so no locale is imposed on a consumer who set `lang`.
 */
export function resolveLocale(host: Element, explicit?: string): string | undefined {
  if (explicit) return usableLocale(host, explicit, 'locale');
  let node: Node | null = host;
  while (node) {
    if (node.nodeType === 1) {
      const lang = (node as Element).getAttribute('lang');
      if (lang) return usableLocale(host, lang, 'lang');
    }
    const parent: Node | null = node.parentNode;
    node = parent && (parent as ShadowRoot).host ? (parent as ShadowRoot).host : parent;
  }
  return undefined;
}

/**
 * `tag` when Intl accepts it as a BCP 47 language tag. Intl throws on a malformed tag, and the
 * formatters' fallbacks would then drop the consumer's options along with it. A tag written
 * with underscores ("en_US", common in CMS and Java output) is read with hyphens; anything else
 * Intl rejects falls back to the runtime default. Either way one warning names `source`.
 */
function usableLocale(host: Element, tag: string | undefined, source: string): string | undefined {
  if (!tag) return undefined;
  if (isLocale(tag)) return tag;
  const hyphenated = tag.replace(/_/g, '-');
  if (hyphenated !== tag && isLocale(hyphenated)) {
    warnOnce(host, `${source} "${tag}" is not a valid language tag; it was read as "${hyphenated}".`);
    return hyphenated;
  }
  warnOnce(host, `${source} "${tag}" is not a valid language tag, so numbers and dates use the browser's language.`);
  return undefined;
}

const localeChecks = new Map<string, boolean>();

function isLocale(tag: string): boolean {
  let ok = localeChecks.get(tag);
  if (ok === undefined) {
    try {
      Intl.getCanonicalLocales(tag);
      ok = true;
    } catch {
      ok = false;
    }
    localeChecks.set(tag, ok);
  }
  return ok;
}

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function cached<T>(cache: Map<string, T>, key: string, make: () => T): T {
  let value = cache.get(key);
  if (!value) {
    value = make();
    cache.set(key, value);
  }
  return value;
}

/**
 * An `Intl.NumberFormat` for these options. Options Intl rejects (an unknown currency code, a
 * fraction-digit range out of order) fall back to the default format with a warning that names
 * `attribute`. A locale Intl rejects is reported by name and replaced by the runtime default, and
 * the options are kept.
 */
export function numberFormat(
  host: Element,
  locale: string | undefined,
  options: Intl.NumberFormatOptions | undefined,
  attribute: string
): Intl.NumberFormat {
  const opts = options && typeof options === 'object' && !invalidJson(options) ? options : {};
  const tag = usableLocale(host, locale, 'locale');
  return cached(numberFormats, `${tag ?? ''}|${JSON.stringify(opts)}`, () => {
    try {
      return new Intl.NumberFormat(tag, opts);
    } catch (error) {
      warnOnce(host, `${attribute} could not be used (${(error as Error).message}); numbers use the default format.`);
      try {
        return new Intl.NumberFormat(tag);
      } catch {
        return new Intl.NumberFormat();
      }
    }
  });
}

/** An `Intl.DateTimeFormat` for these options, with the same fallbacks as `numberFormat()`. */
export function dateFormat(
  host: Element,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions | undefined,
  attribute: string
): Intl.DateTimeFormat {
  const opts = options && typeof options === 'object' && !invalidJson(options) ? options : {};
  const tag = usableLocale(host, locale, 'locale');
  return cached(dateFormats, `${tag ?? ''}|${JSON.stringify(opts)}`, () => {
    try {
      return new Intl.DateTimeFormat(tag, opts);
    } catch (error) {
      warnOnce(host, `${attribute} could not be used (${(error as Error).message}); dates use the default format.`);
      try {
        return new Intl.DateTimeFormat(tag);
      } catch {
        return new Intl.DateTimeFormat();
      }
    }
  });
}

/**
 * A number from a row value: a finite number, or a numeric string such as "2140". Anything else
 * (null, "", "1,234", a boolean) is `null`, which charts draw as a gap.
 */
export function readNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** A date-only ISO 8601 string: a year, a month of a year, or a calendar day. */
const DATE_ONLY = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

/** The largest distance from the epoch a `Date` can hold, in milliseconds (ECMAScript § 21.4.1.1). */
const MAX_TIME = 8.64e15;

/**
 * Epoch milliseconds from a time value: epoch milliseconds, a `Date`, or an ISO 8601 string.
 * Anything else, and any instant a `Date` cannot hold (epoch nanoseconds, say), is `null`, so
 * the row is skipped with a warning instead of failing the whole chart.
 *
 * A date-only string, "2026-11-03", "2026-11" or "2026", is read as that calendar day (the
 * first of the month, the first of the year) in the reader's time zone. The JavaScript default
 * reads it as UTC midnight, which every time zone west of UTC then formats as the day, month or
 * year before.
 */
export function readTime(value: unknown): number | null {
  const valid = (ms: number) => (Number.isFinite(ms) && Math.abs(ms) <= MAX_TIME ? ms : null);
  if (typeof value === 'number') return valid(value);
  if (value instanceof Date) return valid(value.getTime());
  if (typeof value !== 'string' || value.trim() === '') return null;
  const date = DATE_ONLY.exec(value.trim());
  if (date) {
    const [year, month, day] = [Number(date[1]), date[2] ? Number(date[2]) : 1, date[3] ? Number(date[3]) : 1];
    const local = new Date(2000, month - 1, day);
    local.setFullYear(year);
    // "2026-02-30" or "2026-13" names no day; Date would roll it over into the next month.
    if (local.getMonth() !== month - 1 || local.getDate() !== day) return null;
    return valid(local.getTime());
  }
  return valid(Date.parse(value));
}

const DAY = 86_400_000;

/**
 * A date format chosen from the span of the data alone: a time of day within one day, a month
 * and day within about a year, a month and year beyond that.
 *
 * @deprecated Charts no longer use it: a span says nothing about how far apart the points are,
 * so it wrote 13 monthly points as "Nov 1" twice and a single day as "12:00 AM". Use
 * `pointTimeFormat()`.
 */
export function defaultTimeFormat(minMs: number, maxMs: number): Intl.DateTimeFormatOptions {
  const span = Math.abs(maxMs - minMs);
  if (span < DAY) return { hour: 'numeric', minute: '2-digit' };
  if (span <= 400 * DAY) return { month: 'short', day: 'numeric' };
  return { month: 'short', year: 'numeric' };
}

/**
 * The date format used for time x values when `xFormat` is not set, chosen from the resolution
 * of the data so that every point gets its own label. The label is the point's identity in the
 * readout, the slider's spoken value and the table view, so two points must never share one.
 *
 * - every point a local midnight on 1 January: the year ("2026")
 * - every point a local midnight on the first of a month: the month and year ("Nov 2026")
 * - every point a local midnight, or points at least about a day apart on distinct days: the
 *   day ("Nov 3"), with the year when the points cross one ("Nov 3, 2026")
 * - otherwise the time of day ("2:30 PM"), with the day when the points cross one
 *   ("Nov 3, 2:30 PM") and seconds when a point has them
 *
 * `times` are epoch milliseconds in ascending order.
 */
export function pointTimeFormat(times: number[]): Intl.DateTimeFormatOptions {
  if (!times.length) return { month: 'short', day: 'numeric' };
  const dates = times.map((t) => new Date(t));
  const first = dates[0];
  const last = dates[dates.length - 1];
  const crossesYear = first.getFullYear() !== last.getFullYear();
  const isMidnight = (d: Date) => d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0;
  const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

  if (dates.every(isMidnight)) {
    if (dates.every((d) => d.getDate() === 1 && d.getMonth() === 0)) return { year: 'numeric' };
    if (dates.every((d) => d.getDate() === 1)) return { month: 'short', year: 'numeric' };
    return crossesYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' };
  }

  // Daily data stamped at a time of day: UTC midnight read west of UTC, or 24-hour steps that a
  // daylight-saving change moved off midnight. One label per day still names every point.
  let minGap = Infinity;
  for (let i = 1; i < times.length; i += 1) minGap = Math.min(minGap, times[i] - times[i - 1]);
  const days = new Set(dates.map(dayKey));
  if (times.length > 1 && minGap >= DAY - 3_600_000 && days.size === dates.length) {
    return crossesYear ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' };
  }

  const options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  if (dates.some((d) => d.getSeconds() !== 0 || d.getMilliseconds() !== 0)) options.second = '2-digit';
  if (days.size > 1) Object.assign(options, { month: 'short', day: 'numeric' }, crossesYear ? { year: 'numeric' } : {});
  return options;
}

/**
 * The options for a value axis. An axis that reaches 10,000 switches to compact notation
 * (10K, $2.5M) unless the consumer chose a notation, so tick labels stay short; values in the
 * readout and the table keep the full format.
 */
export function axisNumberOptions(options: Intl.NumberFormatOptions | undefined, maxAbs: number): Intl.NumberFormatOptions {
  const opts = options && typeof options === 'object' && !invalidJson(options) ? options : {};
  if (opts.notation || maxAbs < 10_000) return opts;
  return { ...opts, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 };
}

/**
 * A computed CSS length in pixels. Custom properties compute to the token's own text, which
 * is often rem ("0.5rem"), so a bare `parseFloat` would read 8px as 0.5.
 */
export function cssLength(value: string, host: Element): number | null {
  const text = value.trim();
  const n = parseFloat(text);
  if (!Number.isFinite(n)) return null;
  if (text.endsWith('rem')) {
    const root = typeof document !== 'undefined' ? parseFloat(getComputedStyle(document.documentElement).fontSize) : NaN;
    return n * (Number.isFinite(root) ? root : 16);
  }
  if (text.endsWith('em')) {
    const own = parseFloat(getComputedStyle(host).fontSize);
    return n * (Number.isFinite(own) ? own : 16);
  }
  return n;
}

/**
 * The attributes that re-theme a subtree: `<al-theme>`'s props and the `data-al-*` mirrors
 * they write, which any element can also carry directly. The v2 names (`mode`, `data-al-mode`,
 * `data-al-project`) still select the project stylesheet through v3, so they are watched too.
 */
const THEME_ATTRIBUTES = [
  'color-scheme',
  'mode',
  'density',
  'text-size',
  'contrast',
  'shape',
  'data-al-color-scheme',
  'data-al-mode',
  'data-al-theme',
  'data-al-project',
  'data-al-density',
  'data-al-text-size',
  'data-al-contrast',
  'data-al-shape'
];

const themeListeners = new Set<() => void>();
let themeObserver: MutationObserver | undefined;

/**
 * Call `listener` whenever the page is re-themed: a mode, brand, density, contrast or shape
 * attribute changes anywhere in the document, or the OS colour scheme flips. Charts measure
 * tokens into their geometry (label room, the ink a share is printed in), and nothing else
 * tells them a token changed under them. One observer serves every chart. Returns the
 * function that stops listening.
 */
export function watchTheme(listener: () => void): () => void {
  themeListeners.add(listener);
  if (!themeObserver && typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    const notify = () => themeListeners.forEach((l) => l());
    themeObserver = new MutationObserver(notify);
    themeObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: THEME_ATTRIBUTES });
    globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', notify);
  }
  return () => {
    themeListeners.delete(listener);
  };
}

let pixelContext: CanvasRenderingContext2D | null | undefined;

/**
 * The sRGB bytes of a CSS colour, or null when it cannot be read. The colour is painted on one
 * pixel and read back, so any notation and colour space a token resolves to (hex, rgb(),
 * oklch(), color-mix()) is measured the same way.
 */
export function colorBytes(color: string): [number, number, number] | null {
  const text = color.trim();
  if (!text) return null;
  if (pixelContext === undefined) {
    try {
      const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
      if (canvas) canvas.width = canvas.height = 1;
      pixelContext = canvas ? canvas.getContext('2d', { willReadFrequently: true }) : null;
    } catch {
      pixelContext = null;
    }
  }
  if (!pixelContext) return null;
  const sentinel = '#010203';
  pixelContext.fillStyle = sentinel;
  pixelContext.fillStyle = text;
  if (pixelContext.fillStyle === sentinel) return null;
  pixelContext.clearRect(0, 0, 1, 1);
  pixelContext.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = pixelContext.getImageData(0, 0, 1, 1).data;
  return a === 0 ? null : [r, g, b];
}

/** The WCAG 2 contrast ratio of two sRGB colours, from 1 to 21. */
export function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const luminance = (rgb: [number, number, number]) => {
    const [r, g, bl] = rgb.map((v) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

let measureContext: CanvasRenderingContext2D | null | undefined;

/**
 * The rendered width of `text` in a CSS `font`. Used to reserve room for axis and end labels
 * before they are drawn, so labels are never clipped or overlapped.
 */
export function measureText(text: string, font: string, fontSizePx: number): number {
  if (measureContext === undefined) {
    try {
      measureContext = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
    } catch {
      measureContext = null;
    }
  }
  if (!measureContext) return text.length * fontSizePx * 0.6;
  measureContext.font = font;
  return measureContext.measureText(text).width;
}
