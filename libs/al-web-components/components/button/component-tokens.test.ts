import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import './button';
import '../input/input';

/**
 * Tier 4 component tokens (TOK-20, #107; .altitude/COMPONENT-TOKENS.md): the
 * build wraps button's and input's hookable declarations in generated
 * --al-component-* hooks. Unset, they render the authored value; set on :root,
 * an ancestor or the element, they reach through the shadow root.
 *
 * Fixtures that read a resting colour turn pointer events off: the pointer an
 * earlier test left behind would otherwise put the button in :hover, which
 * reads the -hover hook instead.
 */
const SENTINEL = 'rgb(1, 2, 3)';
const button = (el: Element) => el.shadowRoot!.querySelector('.al-c-button') as HTMLElement;
const field = (el: Element) => el.shadowRoot!.querySelector('.al-c-input__input') as HTMLElement;
const settle = async (el: HTMLElement & { updateComplete?: Promise<unknown> }) => {
  await el.updateComplete;
};
/** The resolved value of a token, read off a probe in the same document. */
async function tokenBackground(token: string) {
  const probe = await fixture<HTMLSpanElement>(html`<span style="background-color: var(${token})">x</span>`);
  return getComputedStyle(probe).backgroundColor;
}

describe('component tokens: button and input', () => {
  afterEach(() => document.documentElement.style.removeProperty('--al-component-button-primary-background'));

  it('unset, a hook renders the authored token exactly', async () => {
    const el = await fixture<HTMLElement>(html`<al-button variant="primary">Save</al-button>`);
    await settle(el);
    button(el).style.transition = 'none';
    expect(getComputedStyle(button(el)).backgroundColor).toBe(await tokenBackground('--al-semantic-color-background-primary'));
  });

  it('set on :root, an ancestor or the element, it reaches through the shadow root; the nearest wins', async () => {
    const wrap = await fixture<HTMLElement>(html`<div style="pointer-events: none"><al-button variant="primary">A</al-button><al-button variant="primary">B</al-button></div>`);
    const [a, b] = [...wrap.children] as HTMLElement[];
    await Promise.all([settle(a), settle(b)]);
    for (const el of [a, b]) button(el).style.transition = 'none';
    document.documentElement.style.setProperty('--al-component-button-primary-background', 'rgb(9, 9, 9)');
    expect(getComputedStyle(button(a)).backgroundColor).toBe('rgb(9, 9, 9)');
    wrap.style.setProperty('--al-component-button-primary-background', 'rgb(8, 8, 8)');
    expect(getComputedStyle(button(a)).backgroundColor).toBe('rgb(8, 8, 8)');
    a.style.setProperty('--al-component-button-primary-background', SENTINEL);
    expect(getComputedStyle(button(a)).backgroundColor).toBe(SENTINEL);
    expect(getComputedStyle(button(b)).backgroundColor, 'a hook set on one element does not leak to its sibling').toBe('rgb(8, 8, 8)');
  });

  it('a variant hook leaves the other variants alone', async () => {
    const wrap = await fixture<HTMLElement>(html`<div style="pointer-events: none; --al-component-button-primary-background: ${SENTINEL}">
      <al-button variant="primary">P</al-button><al-button variant="secondary">S</al-button></div>`);
    const [p, s] = [...wrap.children] as HTMLElement[];
    await Promise.all([settle(p), settle(s)]);
    for (const el of [p, s]) button(el).style.transition = 'none';
    expect(getComputedStyle(button(p)).backgroundColor).toBe(SENTINEL);
    expect(getComputedStyle(button(s)).backgroundColor).not.toBe(SENTINEL);
  });

  it('the v2 hand-written hook still works, inside the generated one', async () => {
    const el = await fixture<HTMLElement>(html`<al-button style="--al-button-width: 222px">Wide</al-button>`);
    await settle(el);
    button(el).style.transition = 'none';
    expect(getComputedStyle(button(el)).width).toBe('222px');
    el.style.setProperty('--al-component-button-width', '111px');
    expect(getComputedStyle(button(el)).width, 'the generated hook wins over the v2 one').toBe('111px');
  });

  it('input: the field hooks reach the field, under their renamed part', async () => {
    const el = await fixture<HTMLElement>(html`<al-input label="Name" style="--al-component-input-field-background: ${SENTINEL}"></al-input>`);
    await settle(el);
    field(el).style.transition = 'none';
    expect(getComputedStyle(field(el)).backgroundColor).toBe(SENTINEL);
  });
});
