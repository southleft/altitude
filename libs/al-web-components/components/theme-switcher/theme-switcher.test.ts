import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import './theme-switcher';
import '../theme/theme';
import type { ALThemeSwitcher } from './theme-switcher';
import type { ALTheme } from '../theme/theme';

/** The token tree's mode files: `<axis>/<axis>.<mode>.json` for the colour scheme and every axis. */
const MODE_FILES = Object.keys(import.meta.glob('../../styles/tokens-dtcg/tier-02-semantic/*/*.*.json'));

const root = document.documentElement;
const ROOT_ATTRS = ['data-al-color-scheme', 'data-al-mode', 'data-al-density', 'data-al-text-size', 'data-al-contrast', 'data-al-motion', 'data-al-shape'];

afterEach(() => {
  ROOT_ATTRS.forEach((a) => root.removeAttribute(a));
  localStorage.removeItem('test-switcher');
});

const inTheme = async (attrs = 'color-scheme="dark"') => {
  const host = await fixture<ALTheme>(html`<div></div>`);
  host.innerHTML = `<al-theme ${attrs}><al-theme-switcher></al-theme-switcher></al-theme>`;
  const theme = host.querySelector('al-theme') as ALTheme;
  const sw = host.querySelector('al-theme-switcher') as ALThemeSwitcher;
  await theme.updateComplete;
  await sw.updateComplete;
  await Promise.resolve();
  return { theme, sw };
};

const events = (sw: ALThemeSwitcher) => {
  const seen: any[] = [];
  sw.addEventListener('onThemeSwitcherChange', (e) => seen.push((e as CustomEvent).detail));
  return seen;
};

describe('al-theme-switcher', () => {
  it('offers a select for the colour scheme and every axis, with an option for every mode file', async () => {
    const { sw } = await inTheme();
    const selects = [...sw.shadowRoot!.querySelectorAll('al-select')];
    expect(selects.map((s) => s.getAttribute('data-axis'))).toEqual(['color-scheme', 'density', 'text-size', 'contrast', 'motion', 'shape']);

    // Every mode the token tree defines has an option, so a new mode cannot ship without its control.
    const offered = new Map(selects.map((s) => [s.getAttribute('data-axis'), [...s.querySelectorAll('al-list-item')].map((i) => i.getAttribute('value'))]));
    const modes = MODE_FILES.map((f) => f.match(/\/([a-z-]+)\/\1\.([a-z-]+)\.json$/)).filter(Boolean) as RegExpMatchArray[];
    expect(modes.length, 'the glob found the mode files').toBeGreaterThan(10);
    for (const [, axis, mode] of modes) {
      if (!offered.has(axis)) continue; // a recipe axis (appearance) is not an <al-theme> prop
      expect(offered.get(axis), `${axis}.${mode}`).toContain(mode);
    }
  });

  it('sets the nearest <al-theme>: its property and its data-al-* mirror', async () => {
    const { theme, sw } = await inTheme();
    const seen = events(sw);

    sw.setAxis('density', 'compact');
    sw.setAxis('color-scheme', 'light');
    await theme.updateComplete;

    expect(theme.density).toBe('compact');
    expect(theme.getAttribute('data-al-density')).toBe('compact');
    expect(theme.colorScheme).toBe('light');
    expect(theme.getAttribute('data-al-color-scheme')).toBe('light');
    expect(theme.getAttribute('data-al-mode'), 'v2 mirror').toBe('light');
    expect(root.hasAttribute('data-al-density'), 'nothing above the host changes').toBe(false);
    expect(seen.at(-1)).toMatchObject({ axis: 'color-scheme', value: 'light', scoped: true, currentTheme: 'light' });
    expect(seen.at(-1).settings).toMatchObject({ 'color-scheme': 'light', density: 'compact' });
  });

  it('"default" removes the axis so the subtree inherits', async () => {
    const { theme, sw } = await inTheme('color-scheme="dark" shape="pill"');
    sw.setAxis('shape', 'default');
    await theme.updateComplete;
    expect(theme.shape).toBeUndefined();
    expect(theme.hasAttribute('data-al-shape')).toBe(false);
  });

  it('clears a data-al-* mirror written into the HTML, which <al-theme> never set', async () => {
    // A page serializes the mirror beside the prop for first paint (apps/docs Shell.astro).
    const { theme, sw } = await inTheme('color-scheme="dark" data-al-density="compact"');
    sw.setAxis('density', 'default');
    await theme.updateComplete;
    expect(theme.hasAttribute('data-al-density')).toBe(false);
  });

  it('finds a versioned <al-theme-*> host too', async () => {
    class VersionedTheme extends (customElements.get('al-theme') as typeof HTMLElement) {}
    if (!customElements.get('al-theme-9-9-9')) customElements.define('al-theme-9-9-9', VersionedTheme);
    const host = await fixture<HTMLElement>(html`<div></div>`);
    host.innerHTML = '<al-theme-9-9-9 color-scheme="dark"><al-theme-switcher></al-theme-switcher></al-theme-9-9-9>';
    const sw = host.querySelector('al-theme-switcher') as ALThemeSwitcher;
    await sw.updateComplete;
    sw.setAxis('contrast', 'strong');
    expect(host.firstElementChild!.getAttribute('data-al-contrast')).toBe('strong');
    expect(root.hasAttribute('data-al-contrast')).toBe(false);
  });

  it('with no theme host, sets data-al-* on <html>', async () => {
    const sw = await fixture<ALThemeSwitcher>(html`<al-theme-switcher></al-theme-switcher>`);
    const seen = events(sw);
    sw.setAxis('color-scheme', 'dark');
    sw.setAxis('motion', 'reduced');
    expect(root.getAttribute('data-al-color-scheme')).toBe('dark');
    expect(root.getAttribute('data-al-motion')).toBe('reduced');
    expect(seen.at(-1).scoped).toBe(false);
    expect(document.querySelector('style#al-tokens-sheet'), 'the v2 stylesheet swap is gone').toBeNull();
  });

  it('reset puts back the starting values and fires with axis null', async () => {
    const { theme, sw } = await inTheme('color-scheme="dark" density="compact"');
    const seen = events(sw);
    sw.setAxis('color-scheme', 'light');
    sw.setAxis('density', 'comfortable');
    sw.setAxis('shape', 'sharp');

    sw.reset();
    await theme.updateComplete;
    expect(theme.getAttribute('data-al-color-scheme')).toBe('dark');
    expect(theme.getAttribute('data-al-density')).toBe('compact');
    expect(theme.hasAttribute('data-al-shape')).toBe(false);
    expect(seen.at(-1)).toMatchObject({ axis: null, value: null });
  });

  it('with storageKey, saves choices, restores them on connect, and reset clears them', async () => {
    const host = await fixture<HTMLElement>(html`<div></div>`);
    host.innerHTML = '<al-theme color-scheme="dark"><al-theme-switcher storageKey="test-switcher"></al-theme-switcher></al-theme>';
    let sw = host.querySelector('al-theme-switcher') as ALThemeSwitcher;
    await sw.updateComplete;
    await Promise.resolve();
    sw.setAxis('shape', 'pill');
    expect(JSON.parse(localStorage.getItem('test-switcher')!)).toMatchObject({ shape: 'pill' });

    // A fresh page: a new host and switcher restore the saved choice.
    host.innerHTML = '<al-theme color-scheme="dark"><al-theme-switcher storageKey="test-switcher"></al-theme-switcher></al-theme>';
    sw = host.querySelector('al-theme-switcher') as ALThemeSwitcher;
    await sw.updateComplete;
    await Promise.resolve();
    expect(host.querySelector('al-theme')!.getAttribute('data-al-shape')).toBe('pill');

    sw.reset();
    expect(localStorage.getItem('test-switcher')).toBeNull();
  });

  it('applies a choice made in the drawer', async () => {
    const { theme, sw } = await inTheme();
    const select = sw.shadowRoot!.querySelector('al-select[data-axis="text-size"]')!;
    select.dispatchEvent(new CustomEvent('onSelectChange', { detail: { value: 'large', label: 'Large' }, bubbles: true, composed: true }));
    await theme.updateComplete;
    expect(theme.getAttribute('data-al-text-size')).toBe('large');
  });

  it('keeps the v2 setTheme keys working, and ignores an unknown one', async () => {
    const { theme, sw } = await inTheme('color-scheme="light"');
    const seen = events(sw);
    sw.setTheme('southleft');
    await theme.updateComplete;
    expect(theme.getAttribute('data-al-color-scheme')).toBe('dark');
    (sw as any).setTheme('does-not-exist');
    expect(seen).toHaveLength(1);
  });

  it('names its trigger with label, and the drawer heading with it', async () => {
    const { sw } = await inTheme();
    sw.label = 'Appearance';
    await sw.updateComplete;
    expect(sw.shadowRoot!.querySelector('.al-c-theme-switcher__trigger')!.textContent!.trim()).toBe('Appearance');
    expect(sw.shadowRoot!.querySelector('al-heading')!.textContent!.trim()).toBe('Appearance');
  });
});
