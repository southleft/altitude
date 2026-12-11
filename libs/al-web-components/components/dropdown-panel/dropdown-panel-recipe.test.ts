import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './dropdown-panel';
import '../popover/popover';

/**
 * The dropdown-panel recipe (TOK-18, tokens-dtcg/tier-03-recipe/dropdown-panel.json):
 * one slot restyles every anchored panel that wears it.
 */
describe('dropdown-panel recipe', () => {
  it('one slot restyles the dropdown panel and the popover container', async () => {
    const wrap = await fixture<HTMLDivElement>(html`<div><al-dropdown-panel></al-dropdown-panel><al-popover></al-popover></div>`);
    const els = [...wrap.children] as (HTMLElement & { updateComplete?: Promise<unknown> })[];
    await Promise.all(els.map((e) => e.updateComplete));
    const panels = els.map((el) => el.shadowRoot!.querySelector('.al-c-dropdown-panel, .al-c-popover__container') as HTMLElement);
    expect(panels.map(Boolean)).toEqual([true, true]);
    for (const p of panels) p.style.transition = 'none';
    wrap.style.setProperty('--al-recipe-dropdown-panel-background-color', 'rgb(1, 2, 3)');
    expect(panels.map((p) => getComputedStyle(p).backgroundColor)).toEqual(['rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
  });
});
