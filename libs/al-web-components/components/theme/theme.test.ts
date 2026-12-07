import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import './theme';
import type { ALTheme } from './theme';

/**
 * `data-al-mode` is the whole contract between `<al-theme>` and the design
 * system's stylesheet (`project/<id>.css` selects `[data-al-mode='…']`), so
 * these tests assert the mirror, not colours: the unit runner loads main.scss
 * only, not a project bundle.
 */
const modeOf = (el: Element) => el.getAttribute('data-al-mode');

afterEach(() => {
  document.documentElement.removeAttribute('data-al-mode');
});

describe('al-theme', () => {
  it('mirrors an explicit mode onto data-al-mode', async () => {
    const el = await fixture<ALTheme>(html`<al-theme mode="dark"></al-theme>`);
    await el.updateComplete;
    expect(modeOf(el)).toBe('dark');

    el.mode = 'light';
    await el.updateComplete;
    expect(modeOf(el)).toBe('light');
  });

  it('mirrors every axis prop onto data-al-<axis>, and drops it when unset (#117)', async () => {
    const el = await fixture<ALTheme>(
      html`<al-theme density="compact" contrast="weak" motion="reduced" shape="pill"></al-theme>`
    );
    await el.updateComplete;
    for (const [axis, value] of [['density', 'compact'], ['contrast', 'weak'], ['motion', 'reduced'], ['shape', 'pill']]) {
      expect(el.getAttribute(`data-al-${axis}`), axis).toBe(value);
    }

    // A property set (what @lit/react does) mirrors too, and unset removes the
    // attribute so the host inherits its ancestor's value.
    el.density = 'default';
    el.shape = undefined;
    await el.updateComplete;
    expect(el.getAttribute('data-al-density')).toBe('default');
    expect(el.hasAttribute('data-al-shape')).toBe(false);
  });

  it('renders light when it is the outermost host and sets no mode', async () => {
    // The pre-fix default, kept: a standalone bare <al-theme> looks exactly as
    // it always has.
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(el.mode).toBeUndefined();
    expect(modeOf(el)).toBe('light');
  });

  it('lets a nested host without mode inherit the parent mode', async () => {
    // theme-nested-mode: mode used to default to 'light' and was always
    // mirrored, so <al-theme density="compact"> inside a dark theme re-lit its
    // whole subtree.
    const outer = await fixture<ALTheme>(html`
      <al-theme mode="dark"><al-theme density="compact"><span>row</span></al-theme></al-theme>
    `);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await outer.updateComplete;
    await inner.updateComplete;

    expect(modeOf(outer)).toBe('dark');
    expect(inner.hasAttribute('data-al-mode'), 'no mirror, so the parent mode inherits').toBe(false);
    expect(inner.getAttribute('density')).toBe('compact');
  });

  it('still lets a nested host override the parent mode', async () => {
    const outer = await fixture<ALTheme>(html`<al-theme mode="dark"><al-theme mode="light"></al-theme></al-theme>`);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await inner.updateComplete;
    expect(modeOf(inner)).toBe('light');
  });

  it('inherits from any ancestor that carries data-al-mode, such as <html>', async () => {
    document.documentElement.setAttribute('data-al-mode', 'dark');
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(el.hasAttribute('data-al-mode')).toBe(false);
  });

  it('inherits across a shadow boundary', async () => {
    const host = await fixture<HTMLDivElement>(html`<div data-al-mode="dark"></div>`);
    const root = host.attachShadow({ mode: 'open' });
    const el = document.createElement('al-theme') as ALTheme;
    root.append(el);
    await el.updateComplete;
    expect(el.hasAttribute('data-al-mode')).toBe(false);
  });

  it('treats a data-al-project scope without a mode as the edge of inheritance', async () => {
    // The project block re-declares the stylesheet's DEFAULT mode on that
    // element, so there is nothing above it to inherit: the light fallback holds.
    document.documentElement.setAttribute('data-al-mode', 'dark');
    const scope = await fixture<HTMLDivElement>(html`<div data-al-project="altitude"><al-theme></al-theme></div>`);
    const el = scope.querySelector('al-theme') as ALTheme;
    await el.updateComplete;
    expect(modeOf(el)).toBe('light');
  });

  it('keeps the light fallback for a host that carries its own data-al-project', async () => {
    const outer = await fixture<ALTheme>(html`
      <al-theme mode="dark"><al-theme data-al-project="altitude"></al-theme></al-theme>
    `);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await inner.updateComplete;
    expect(modeOf(inner)).toBe('light');
  });

  it('drops the mirror again when mode is cleared inside a themed subtree', async () => {
    // The docs playground writes `el.mode = undefined` for an empty control.
    const outer = await fixture<ALTheme>(html`<al-theme mode="dark"><al-theme mode="light"></al-theme></al-theme>`);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await inner.updateComplete;
    inner.mode = undefined;
    await inner.updateComplete;
    expect(inner.hasAttribute('data-al-mode')).toBe(false);
  });

  it('re-evaluates inheritance when it is moved into a themed subtree', async () => {
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(modeOf(el)).toBe('light');

    const dark = await fixture<ALTheme>(html`<al-theme mode="dark"></al-theme>`);
    dark.append(el);
    await el.updateComplete;
    expect(el.hasAttribute('data-al-mode')).toBe(false);
  });
});
