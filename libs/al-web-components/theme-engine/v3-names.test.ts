import { describe, expect, it } from 'vitest';
import renameMap from '../../../.altitude/token-rename-map.json';
import tokens from '../styles/dist/tokens.json';
import axes from '../styles/dist/axes.json';
import { buildTheme } from './engine';
import { v3NamesFor } from './v3-names';

/**
 * The engine names its palette in v2 terms and adds v3 successors by RULE
 * (v3-names.ts). This proves the rules agree with the rename map for every
 * primitive the engine writes, and that each successor is a real emitted
 * token, so a derived theme reaches the v3 var() chains.
 */
const entries = (renameMap as { entries: Record<string, { status: string; path?: string; new?: string | null }> }).entries;
const cssOf = (path: string) => `--al-${path.split('.').filter((s) => s !== '@').join('-')}`;
const emitted = new Set(Object.keys(tokens as Record<string, string>).map((k) => `--${k}`));
// Axis-only names (shape / motion roles) are declared by the <al-theme> host rules, not :root.
for (const axis of Object.values(axes.axes)) for (const rule of axis.rules) for (const n of Object.keys(rule.declarations)) emitted.add(n);

describe('theme-engine v3 names', () => {
  const written = new Set(Object.keys(buildTheme({ prompt: 'ocean editorial' }).palette));

  it('maps every v2 primitive the engine writes to the rename map successor', () => {
    const wrong: string[] = [];
    for (const name of written) {
      const e = entries[name];
      if (!e || e.status !== 'private' || !e.path) continue;
      const got = v3NamesFor(name);
      if (!got.includes(cssOf(e.path))) wrong.push(`${name}: rules ${JSON.stringify(got)}, map ${cssOf(e.path)}`);
    }
    expect(wrong).toEqual([]);
  });

  it('maps every renamed semantic the engine writes, so components (on v3 names) see the derived theme', () => {
    const all = { ...buildTheme({ prompt: 'ocean editorial' }).palette, ...buildTheme({ prompt: 'brutalist pill playful' }).palette };
    const wrong: string[] = [];
    for (const name of Object.keys(all)) {
      const e = entries[name];
      if (!e || e.status !== 'renamed' || !e.new) continue;
      if (!v3NamesFor(name).includes(e.new)) wrong.push(`${name}: expected ${e.new}`);
    }
    expect(wrong).toEqual([]);
  });

  it('writes each successor under a name the token build emits', () => {
    const missing = [...written].flatMap((n) => v3NamesFor(n)).filter((n) => !emitted.has(n));
    expect(missing).toEqual([]);
  });

  it('a derived theme reaches the semantic colour chain (writes the primitives it aliases)', () => {
    expect(written.has('--al-primitive-color-brand-primary-500')).toBe(true);
    expect(written.has('--al-primitive-color-neutral-light-0') && written.has('--al-primitive-color-neutral-dark-0')).toBe(true);
  });
});
