import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './empty-state';
import type { ALEmptyState } from './empty-state';

const container = (el: ALEmptyState) => el.shadowRoot!.querySelector('[part="container"]') as HTMLElement;

describe('al-empty-state', () => {
  it('renders heading and description as paragraphs inside the container part', async () => {
    const el = await fixture<ALEmptyState>(
      html`<al-empty-state heading="No results" description="Try another search."></al-empty-state>`
    );
    const [heading, description] = [...container(el).querySelectorAll('p')];
    expect(heading.textContent).toBe('No results');
    expect(description.textContent).toBe('Try another search.');
    // Documented: the heading is not a heading element and adds no live region.
    expect(container(el).querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    expect(container(el).hasAttribute('role')).toBe(false);
  });

  it('renders the icon and actions wrappers only when those slots are filled', async () => {
    const bare = await fixture<ALEmptyState>(html`<al-empty-state heading="Empty"></al-empty-state>`);
    expect(bare.shadowRoot!.querySelector('.al-c-empty-state__icon')).toBeNull();
    expect(bare.shadowRoot!.querySelector('.al-c-empty-state__actions')).toBeNull();

    const full = await fixture<ALEmptyState>(html`
      <al-empty-state heading="Empty"><span slot="icon">*</span><button slot="actions">Add</button></al-empty-state>
    `);
    expect(full.shadowRoot!.querySelector('.al-c-empty-state__icon slot[name="icon"]')).not.toBeNull();
    expect(full.shadowRoot!.querySelector('.al-c-empty-state__actions slot[name="actions"]')).not.toBeNull();
  });

  it('is hidden by the hidden attribute even though the host is display: contents', async () => {
    // Measured before the fix: a hidden empty state still rendered 152px tall.
    const el = await fixture<ALEmptyState>(html`<al-empty-state heading="No results" hidden></al-empty-state>`);
    expect(getComputedStyle(el).display).toBe('none');
    expect(container(el).getBoundingClientRect().height).toBe(0);
  });
});
