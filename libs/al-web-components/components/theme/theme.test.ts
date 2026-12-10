import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import './theme';
import type { ALTheme } from './theme';

/**
 * `data-al-color-scheme` is the whole contract between `<al-theme>` and the
 * design system's stylesheet (`project/<id>.css` selects
 * `[data-al-color-scheme='…']`, and its v2 name `[data-al-mode='…']` through
 * v3), so these tests assert the mirror, not colours: the unit runner loads
 * main.scss only, not a project bundle.
 */
const schemeOf = (el: Element) => el.getAttribute('data-al-color-scheme');
const hasScheme = (el: Element) => el.hasAttribute('data-al-color-scheme') || el.hasAttribute('data-al-mode');

afterEach(() => {
  document.documentElement.removeAttribute('data-al-color-scheme');
  document.documentElement.removeAttribute('data-al-mode');
});

describe('al-theme', () => {
  it('mirrors an explicit color-scheme onto data-al-color-scheme, and its v2 name', async () => {
    const el = await fixture<ALTheme>(html`<al-theme color-scheme="dark"></al-theme>`);
    await el.updateComplete;
    expect(schemeOf(el)).toBe('dark');
    expect(el.getAttribute('data-al-mode'), 'v2 mirror, kept through v3').toBe('dark');

    el.colorScheme = 'light';
    await el.updateComplete;
    expect(schemeOf(el)).toBe('light');
    expect(el.getAttribute('data-al-mode')).toBe('light');
  });

  it('still honours the deprecated mode prop, below color-scheme', async () => {
    const el = await fixture<ALTheme>(html`<al-theme mode="dark"></al-theme>`);
    await el.updateComplete;
    expect(schemeOf(el)).toBe('dark');

    el.colorScheme = 'light';
    await el.updateComplete;
    expect(schemeOf(el), 'colorScheme wins over mode').toBe('light');

    el.colorScheme = undefined;
    await el.updateComplete;
    expect(schemeOf(el), 'falls back to mode').toBe('dark');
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

  it('renders light when it is the outermost host and sets no scheme', async () => {
    // The pre-fix default, kept: a standalone bare <al-theme> looks exactly as
    // it always has.
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(el.colorScheme).toBeUndefined();
    expect(schemeOf(el)).toBe('light');
  });

  it('lets a nested host without a scheme inherit the parent scheme', async () => {
    // theme-nested-mode: the scheme used to default to 'light' and was always
    // mirrored, so <al-theme density="compact"> inside a dark theme re-lit its
    // whole subtree.
    const outer = await fixture<ALTheme>(html`
      <al-theme color-scheme="dark"><al-theme density="compact"><span>row</span></al-theme></al-theme>
    `);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await outer.updateComplete;
    await inner.updateComplete;

    expect(schemeOf(outer)).toBe('dark');
    expect(hasScheme(inner), 'no mirror, so the parent scheme inherits').toBe(false);
    expect(inner.getAttribute('density')).toBe('compact');
  });

  it('still lets a nested host override the parent scheme', async () => {
    const outer = await fixture<ALTheme>(html`<al-theme color-scheme="dark"><al-theme color-scheme="light"></al-theme></al-theme>`);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await inner.updateComplete;
    expect(schemeOf(inner)).toBe('light');
  });

  it('inherits from any ancestor that carries data-al-color-scheme, such as <html>', async () => {
    document.documentElement.setAttribute('data-al-color-scheme', 'dark');
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(hasScheme(el)).toBe(false);
  });

  it('inherits from an ancestor that carries the v2 data-al-mode', async () => {
    document.documentElement.setAttribute('data-al-mode', 'dark');
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(hasScheme(el)).toBe(false);
  });

  it('inherits across a shadow boundary', async () => {
    const host = await fixture<HTMLDivElement>(html`<div data-al-color-scheme="dark"></div>`);
    const root = host.attachShadow({ mode: 'open' });
    const el = document.createElement('al-theme') as ALTheme;
    root.append(el);
    await el.updateComplete;
    expect(hasScheme(el)).toBe(false);
  });

  it('treats a data-al-theme scope without a scheme as the edge of inheritance', async () => {
    // The theme block re-declares the stylesheet's DEFAULT scheme on that
    // element, so there is nothing above it to inherit: the light fallback holds.
    document.documentElement.setAttribute('data-al-color-scheme', 'dark');
    const scope = await fixture<HTMLDivElement>(html`<div data-al-theme="altitude"><al-theme></al-theme></div>`);
    const el = scope.querySelector('al-theme') as ALTheme;
    await el.updateComplete;
    expect(schemeOf(el)).toBe('light');
  });

  it('treats the v2 data-al-project the same way', async () => {
    document.documentElement.setAttribute('data-al-color-scheme', 'dark');
    const scope = await fixture<HTMLDivElement>(html`<div data-al-project="altitude"><al-theme></al-theme></div>`);
    const el = scope.querySelector('al-theme') as ALTheme;
    await el.updateComplete;
    expect(schemeOf(el)).toBe('light');
  });

  it('keeps the light fallback for a host that carries its own data-al-theme', async () => {
    const outer = await fixture<ALTheme>(html`
      <al-theme color-scheme="dark"><al-theme data-al-theme="altitude"></al-theme></al-theme>
    `);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await inner.updateComplete;
    expect(schemeOf(inner)).toBe('light');
  });

  it('drops the mirror again when the scheme is cleared inside a themed subtree', async () => {
    // The docs playground writes `el.colorScheme = undefined` for an empty control.
    const outer = await fixture<ALTheme>(html`<al-theme color-scheme="dark"><al-theme color-scheme="light"></al-theme></al-theme>`);
    const inner = outer.querySelector('al-theme') as ALTheme;
    await inner.updateComplete;
    inner.colorScheme = undefined;
    await inner.updateComplete;
    expect(hasScheme(inner)).toBe(false);
  });

  it('re-evaluates inheritance when it is moved into a themed subtree', async () => {
    const el = await fixture<ALTheme>(html`<al-theme></al-theme>`);
    await el.updateComplete;
    expect(schemeOf(el)).toBe('light');

    const dark = await fixture<ALTheme>(html`<al-theme color-scheme="dark"></al-theme>`);
    dark.append(el);
    await el.updateComplete;
    expect(hasScheme(el)).toBe(false);
  });
});
