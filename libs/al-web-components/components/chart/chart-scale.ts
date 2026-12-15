/**
 * Chart geometry, as pure functions: nice value domains and ticks, linear scales, SVG path data
 * for lines and areas (with gaps and signed runs), pointer hit testing and tick-label thinning.
 * No DOM access, so every rule here is unit-tested directly.
 */

/**
 * Categorical colour slots (`--al-semantic-color-data-viz-categorical-1` to `-8`). Assigned in order
 * and never cycled: a mark past the eighth is drawn muted, never in a generated hue.
 */
export const SLOT_COUNT = 8;

/** A point in SVG pixels, or `null` for a gap (a missing value). */
export type ALChartPixel = { x: number; y: number } | null;

/** A value domain rounded out to clean numbers, with the ticks inside it. */
export interface ALNiceDomain {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

/** The d3 "nice step": 1, 2 or 5 times a power of ten, about `count` steps across the span. */
export function tickStep(min: number, max: number, count: number): number {
  const raw = Math.abs(max - min) / Math.max(1, count);
  if (!Number.isFinite(raw) || raw === 0) return 1;
  const power = Math.floor(Math.log10(raw));
  const base = 10 ** power;
  const error = raw / base;
  const factor = error >= Math.SQRT2 * 5 ? 10 : error >= Math.sqrt(10) ? 5 : error >= Math.SQRT2 ? 2 : 1;
  return factor * base;
}

/** Decimal places needed to write multiples of `step` exactly. */
export function stepDecimals(step: number): number {
  if (!Number.isFinite(step) || step <= 0) return 0;
  return Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
}

/**
 * Extend [min, max] outward to multiples of a nice step, and list the ticks.
 *
 * A flat series (min === max) gets room around its value so it draws mid-plot instead of on an
 * edge; all-zero data gets the domain 0..1.
 */
export function niceDomain(min: number, max: number, count: number): ALNiceDomain {
  let lo = Number.isFinite(min) ? min : 0;
  let hi = Number.isFinite(max) ? max : 1;
  if (lo > hi) [lo, hi] = [hi, lo];
  if (lo === hi) {
    if (lo === 0) {
      hi = 1;
    } else {
      const pad = Math.abs(lo) * 0.1;
      lo -= pad;
      hi += pad;
    }
  }
  let step = tickStep(lo, hi, count);
  let niceMin = Math.floor(lo / step) * step;
  let niceMax = Math.ceil(hi / step) * step;
  // One refinement pass, as d3's nice() does: the rounded domain can call for a larger step.
  const refined = tickStep(niceMin, niceMax, count);
  if (refined !== step) {
    step = refined;
    niceMin = Math.floor(lo / step) * step;
    niceMax = Math.ceil(hi / step) * step;
  }
  const decimals = stepDecimals(step);
  const round = (v: number) => Number(v.toFixed(decimals));
  const ticks: number[] = [];
  const steps = Math.round((niceMax - niceMin) / step);
  for (let i = 0; i <= steps; i += 1) ticks.push(round(niceMin + i * step));
  return { min: round(niceMin), max: round(niceMax), step, ticks };
}

/**
 * A domain fitted to the data instead of rounded out to clean numbers: the data range plus
 * `padding` of it on each side (never below `floor`), with ticks at the clean multiples of a
 * nice step that fall inside it. For an axis read for its range, such as prices, where rounding
 * out would leave a band of the plot empty.
 */
export function fittedDomain(min: number, max: number, count: number, padding = 0.05, floor = -Infinity): ALNiceDomain {
  let lo = Number.isFinite(min) ? min : 0;
  let hi = Number.isFinite(max) ? max : 1;
  if (lo > hi) [lo, hi] = [hi, lo];
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.01 || 1;
    lo -= pad;
    hi += pad;
  }
  const pad = (hi - lo) * padding;
  const dMin = Math.max(floor, lo - pad);
  const dMax = hi + pad;
  const step = tickStep(dMin, dMax, count);
  const decimals = stepDecimals(step);
  const ticks: number[] = [];
  for (let i = Math.ceil(dMin / step - 1e-9); i * step <= dMax + 1e-9; i += 1) ticks.push(Number((i * step).toFixed(decimals)));
  return { min: dMin, max: dMax, step, ticks };
}

/** A linear map from a domain onto a pixel range. A zero-width domain maps to the range's middle. */
export function linearScale(d0: number, d1: number, r0: number, r1: number): (value: number) => number {
  if (d0 === d1) {
    const mid = (r0 + r1) / 2;
    return () => mid;
  }
  const k = (r1 - r0) / (d1 - d0);
  return (value: number) => r0 + (value - d0) * k;
}

const fmt = (n: number) => Number(n.toFixed(2));

/** SVG path data for a line, starting a new subpath after every gap. */
export function linePath(points: ALChartPixel[]): string {
  let d = '';
  let isDrawing = false;
  for (const p of points) {
    if (!p) {
      isDrawing = false;
      continue;
    }
    d += `${isDrawing ? 'L' : 'M'}${fmt(p.x)},${fmt(p.y)}`;
    isDrawing = true;
  }
  return d;
}

/** The runs of consecutive non-gap points. */
export function runs(points: ALChartPixel[]): Array<Array<{ x: number; y: number }>> {
  const out: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  for (const p of points) {
    if (p) {
      current.push(p);
    } else if (current.length) {
      out.push(current);
      current = [];
    }
  }
  if (current.length) out.push(current);
  return out;
}

/** SVG path data for the area between a line and a baseline, one closed shape per run. */
export function areaPath(points: ALChartPixel[], baselineY: number): string {
  return runs(points)
    .filter((run) => run.length > 1)
    .map((run) => {
      const top = run.map((p, i) => `${i === 0 ? 'M' : 'L'}${fmt(p.x)},${fmt(p.y)}`).join('');
      const first = run[0];
      const last = run[run.length - 1];
      return `${top}L${fmt(last.x)},${fmt(baselineY)}L${fmt(first.x)},${fmt(baselineY)}Z`;
    })
    .join('');
}

/** A stretch of a signed series that stays on one side of zero. */
export interface ALSignedRun {
  sign: 'positive' | 'negative';
  points: Array<{ x: number; y: number }>;
}

/**
 * Split a signed series into runs that stay on one side of zero, inserting the exact crossing
 * point where consecutive values change sign, so the positive and negative colours meet on the
 * zero line instead of at a data point. Zero itself counts as positive.
 */
export function signedRuns(
  values: Array<number | null>,
  xs: number[],
  y: (value: number) => number
): ALSignedRun[] {
  const out: ALSignedRun[] = [];
  let current: ALSignedRun | null = null;
  let prev: { x: number; v: number } | null = null;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v === null) {
      if (current) out.push(current);
      current = null;
      prev = null;
      continue;
    }
    const sign: ALSignedRun['sign'] = v >= 0 ? 'positive' : 'negative';
    const point = { x: xs[i], y: y(v) };
    if (current && prev && current.sign !== sign) {
      const t = prev.v / (prev.v - v);
      const crossing = { x: prev.x + (xs[i] - prev.x) * t, y: y(0) };
      current.points.push(crossing);
      out.push(current);
      current = { sign, points: [crossing] };
    }
    if (!current) current = { sign, points: [] };
    current.points.push(point);
    prev = { x: xs[i], v };
  }
  if (current) out.push(current);
  return out;
}

/** Which end of a bar is its data end. The opposite end sits on the baseline. */
export type ALBarEnd = 'top' | 'bottom' | 'left' | 'right';

/**
 * SVG path data for a bar: the rectangle (x, y, width, height) with the two corners of its data
 * end rounded by `radius` and its base square, so every bar grows from one straight baseline.
 * The radius is capped at half the bar's thickness and at its length; zero draws a plain
 * rectangle (an inner segment of a stack).
 */
export function barPath(x: number, y: number, width: number, height: number, end: ALBarEnd, radius: number): string {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  const isVertical = end === 'top' || end === 'bottom';
  const r = Math.max(0, Math.min(radius, isVertical ? w / 2 : h / 2, isVertical ? h : w));
  const [x0, y0, x1, y1] = [fmt(x), fmt(y), fmt(x + w), fmt(y + h)];
  if (r === 0) return `M${x0},${y0}H${x1}V${y1}H${x0}Z`;
  const a = (toX: number, toY: number) => `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(toX)},${fmt(toY)}`;
  switch (end) {
    case 'top':
      return `M${x0},${y1}V${fmt(y + r)}${a(x + r, y)}H${fmt(x + w - r)}${a(x + w, y + r)}V${y1}Z`;
    case 'bottom':
      return `M${x0},${y0}H${x1}V${fmt(y + h - r)}${a(x + w - r, y + h)}H${fmt(x + r)}${a(x, y + h - r)}Z`;
    case 'right':
      return `M${x0},${y0}H${fmt(x + w - r)}${a(x + w, y + r)}V${fmt(y + h - r)}${a(x + w - r, y + h)}H${x0}Z`;
    default:
      return `M${x1},${y0}V${y1}H${fmt(x + r)}${a(x, y + h - r)}V${fmt(y + r)}${a(x + r, y)}Z`;
  }
}

/**
 * SVG path data for a horizontal segment of a bar laid end to end with others: the rectangle
 * (x, y, width, height) with its two start (left) corners rounded by `startRadius` and its two
 * end (right) corners by `endRadius`, each capped at half the height and half the width.
 */
export function segmentPath(x: number, y: number, width: number, height: number, startRadius: number, endRadius: number): string {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  const cap = (r: number) => Math.max(0, Math.min(r, h / 2, w / 2));
  const rs = cap(startRadius);
  const re = cap(endRadius);
  const a = (r: number, toX: number, toY: number) => (r > 0 ? `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(toX)},${fmt(toY)}` : `L${fmt(toX)},${fmt(toY)}`);
  return (
    `M${fmt(x + rs)},${fmt(y)}H${fmt(x + w - re)}${a(re, x + w, y + re)}V${fmt(y + h - re)}${a(re, x + w - re, y + h)}` +
    `H${fmt(x + rs)}${a(rs, x, y + h - rs)}V${fmt(y + rs)}${a(rs, x + rs, y)}Z`
  );
}

/** The index of the position nearest `x`. `positions` must be ascending. */
export function nearestIndex(positions: number[], x: number): number {
  const n = positions.length;
  if (n === 0) return -1;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (positions[mid] <= x) lo = mid;
    else hi = mid;
  }
  return Math.abs(positions[hi] - x) < Math.abs(positions[lo] - x) ? hi : lo;
}

/** Where a centred label of `width` sits once kept inside [0, extent]. */
export function clampCentre(centre: number, width: number, extent: number): number {
  const half = width / 2;
  if (width >= extent) return extent / 2;
  return Math.min(Math.max(centre, half), extent - half);
}

/**
 * Which tick labels to draw along a horizontal axis so none overlap: an even stride wide enough
 * for the widest label, always keeping the last tick (the most recent point of a time series)
 * and dropping whichever earlier label would collide with it.
 *
 * `centres` are ascending label centres in pixels, already clamped inside the axis.
 */
export function thinLabels(centres: number[], widths: number[], gap: number): number[] {
  const n = centres.length;
  if (n <= 1) return n ? [0] : [];
  const widest = Math.max(...widths);
  const spacing = (centres[n - 1] - centres[0]) / (n - 1);
  const stride = spacing > 0 ? Math.max(1, Math.ceil((widest + gap) / spacing)) : n;
  const fits = (a: number, b: number) => centres[b] - centres[a] >= (widths[a] + widths[b]) / 2 + gap;

  const picks: number[] = [];
  for (let i = 0; i < n; i += stride) {
    if (!picks.length || fits(picks[picks.length - 1], i)) picks.push(i);
  }
  const last = n - 1;
  if (picks[picks.length - 1] !== last) {
    while (picks.length && !fits(picks[picks.length - 1], last)) picks.pop();
    picks.push(last);
  }
  return picks;
}
