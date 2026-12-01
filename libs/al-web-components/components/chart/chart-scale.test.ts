import { describe, expect, it } from 'vitest';
import {
  areaPath,
  barPath,
  clampCentre,
  fittedDomain,
  linePath,
  linearScale,
  nearestIndex,
  niceDomain,
  segmentPath,
  signedRuns,
  thinLabels,
  tickStep
} from './chart-scale';

describe('chart-scale', () => {
  it('picks 1, 2 or 5 times a power of ten as the tick step', () => {
    expect(tickStep(0, 10, 5)).toBe(2);
    expect(tickStep(0, 100, 4)).toBe(20);
    expect(tickStep(1875, 2402, 4)).toBe(100);
    expect(tickStep(0, 0.9, 4)).toBeCloseTo(0.2);
  });

  it('rounds a domain out to clean ticks that include both ends of the data', () => {
    const d = niceDomain(1875, 2402, 4);
    expect(d.min).toBeLessThanOrEqual(1875);
    expect(d.max).toBeGreaterThanOrEqual(2402);
    expect(d.ticks[0]).toBe(d.min);
    expect(d.ticks[d.ticks.length - 1]).toBe(d.max);
    // Evenly spaced by the step, and written exactly (no 0.30000000000000004).
    const gaps = d.ticks.slice(1).map((t, i) => t - d.ticks[i]);
    expect(new Set(gaps).size).toBe(1);
    expect(niceDomain(0.1, 0.7, 4).ticks.every((t) => String(t).length <= 4)).toBe(true);
  });

  it('gives a flat series room around its value, and all-zero data the domain 0..1', () => {
    const flat = niceDomain(187.5, 187.5, 4);
    expect(flat.min).toBeLessThan(187.5);
    expect(flat.max).toBeGreaterThan(187.5);
    expect(niceDomain(0, 0, 4)).toMatchObject({ min: 0, max: 1 });
  });

  it('maps a domain onto a range, and a zero-width domain to the middle', () => {
    const y = linearScale(0, 100, 200, 0);
    expect(y(0)).toBe(200);
    expect(y(100)).toBe(0);
    expect(y(25)).toBe(150);
    expect(linearScale(5, 5, 0, 100)(5)).toBe(50);
  });

  it('starts a new subpath after every gap, so null is never drawn as a value', () => {
    const d = linePath([{ x: 0, y: 10 }, { x: 10, y: 20 }, null, { x: 30, y: 5 }, { x: 40, y: 15 }]);
    expect(d).toBe('M0,10L10,20M30,5L40,15');
    expect(linePath([null, null])).toBe('');
  });

  it('closes one area per run down to the baseline, skipping single points', () => {
    const d = areaPath([{ x: 0, y: 10 }, { x: 10, y: 20 }, null, { x: 30, y: 5 }], 100);
    expect(d).toBe('M0,10L10,20L10,100L0,100Z');
  });

  it('splits a signed series at the exact zero crossing', () => {
    const xs = [0, 10, 20];
    const y = linearScale(-10, 10, 100, 0);
    const out = signedRuns([5, -5, -10], xs, y);
    expect(out.map((r) => r.sign)).toEqual(['positive', 'negative']);
    // Halfway between +5 and -5 is zero: x 5, on the zero line (y 50).
    expect(out[0].points[out[0].points.length - 1]).toEqual({ x: 5, y: 50 });
    expect(out[1].points[0]).toEqual({ x: 5, y: 50 });
    // A gap ends a run without inventing a crossing.
    expect(signedRuns([5, null, -5], xs, y).map((r) => r.points.length)).toEqual([1, 1]);
  });

  it('finds the nearest position for pointer hit testing', () => {
    const positions = [0, 100, 200, 300];
    expect(nearestIndex(positions, -20)).toBe(0);
    expect(nearestIndex(positions, 149)).toBe(1);
    expect(nearestIndex(positions, 151)).toBe(2);
    expect(nearestIndex(positions, 999)).toBe(3);
    expect(nearestIndex([], 10)).toBe(-1);
  });

  it('keeps a centred label inside its extent', () => {
    expect(clampCentre(0, 40, 300)).toBe(20);
    expect(clampCentre(300, 40, 300)).toBe(280);
    expect(clampCentre(150, 40, 300)).toBe(150);
    expect(clampCentre(10, 500, 300)).toBe(150);
  });

  it('thins axis labels so none overlap, always keeping the last', () => {
    const centres = Array.from({ length: 30 }, (_, i) => i * 20);
    const widths = centres.map(() => 36);
    const picks = thinLabels(centres, widths, 8);
    expect(picks[picks.length - 1]).toBe(29);
    for (let i = 1; i < picks.length; i += 1) {
      const a = picks[i - 1];
      const b = picks[i];
      expect(centres[b] - centres[a]).toBeGreaterThanOrEqual((widths[a] + widths[b]) / 2 + 8);
    }
    expect(thinLabels([10, 60, 110], [20, 20, 20], 8)).toEqual([0, 1, 2]);
  });

  it('fits a domain to the data with clean ticks inside, never rounding out past the padding or below the floor', () => {
    const d = fittedDomain(166.41, 187.59, 5);
    expect(d.min).toBeCloseTo(166.41 - (187.59 - 166.41) * 0.05, 6);
    expect(d.max).toBeCloseTo(187.59 + (187.59 - 166.41) * 0.05, 6);
    expect(d.ticks).toEqual([170, 175, 180, 185]);
    const volume = fittedDomain(0, 6_100_000, 2, 0.08, 0);
    expect(volume.min).toBe(0);
    expect(volume.ticks[0]).toBe(0);
    expect(volume.ticks.every((t) => t <= volume.max)).toBe(true);
    const flat = fittedDomain(5, 5, 4);
    expect(flat.min).toBeLessThan(5);
    expect(flat.max).toBeGreaterThan(5);
  });

  it('rounds only the data end of a bar, capped at half its thickness, and squares a zero radius', () => {
    expect(barPath(10, 20, 24, 100, 'top', 4)).toBe('M10,120V24A4,4 0 0 1 14,20H30A4,4 0 0 1 34,24V120Z');
    expect(barPath(0, 0, 10, 2, 'right', 4)).toContain('A1,1');
    expect(barPath(0, 0, 10, 10, 'bottom', 0)).toBe('M0,0H10V10H0Z');
    // Each end's corners sit on the side of its name.
    expect(barPath(0, 0, 20, 40, 'bottom', 4)).toMatch(/^M0,0H20V36A4,4/);
    expect(barPath(0, 0, 40, 20, 'left', 4)).toMatch(/^M40,0V20H4A4,4/);
  });

  it('rounds the start and end of a segment separately, and draws straight corners where the radius is zero', () => {
    const pill = segmentPath(0, 0, 100, 8, 4, 4);
    expect(pill.match(/A/g)).toHaveLength(4);
    const inner = segmentPath(10, 0, 50, 8, 0, 0);
    expect(inner).not.toContain('A');
    const first = segmentPath(0, 0, 50, 8, 4, 0);
    expect(first.match(/A/g)).toHaveLength(2);
    expect(segmentPath(0, 0, 4, 28, 4, 4)).toContain('A2,2');
  });
});
