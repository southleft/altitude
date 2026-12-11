import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import '../dialog/dialog';
import '../drawer/drawer';
import '../command-palette/command-palette';

/**
 * The overlay recipe (TOK-17, tokens-dtcg/tier-03-recipe/overlay.json): one
 * slot assigned on a subtree restyles every modal surface inside it.
 */
const SURFACE = '.al-c-dialog__container, .al-c-drawer__container, .al-c-command-palette__container';

describe('overlay recipe', () => {
  it('one slot restyles the dialog, drawer and command palette surfaces', async () => {
    const wrap = await fixture<HTMLDivElement>(html`<div>
      <al-dialog></al-dialog>
      <al-drawer></al-drawer>
      <al-command-palette></al-command-palette>
    </div>`);
    const els = [...wrap.children] as (HTMLElement & { updateComplete?: Promise<unknown> })[];
    await Promise.all(els.map((e) => e.updateComplete));
    const surfaces = els.map((el) => el.shadowRoot!.querySelector(SURFACE) as HTMLElement);
    expect(surfaces.map((s) => Boolean(s))).toEqual([true, true, true]);
    for (const s of surfaces) s.style.transition = 'none';
    wrap.style.setProperty('--al-recipe-overlay-background-color', 'rgb(1, 2, 3)');
    expect(surfaces.map((s) => getComputedStyle(s).backgroundColor)).toEqual(['rgb(1, 2, 3)', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
  });
});
