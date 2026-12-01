import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './link';
import type { ALLink } from './link';

const anchor = (el: ALLink) => el.shadowRoot!.querySelector('a') as HTMLAnchorElement | null;
const button = (el: ALLink) => el.shadowRoot!.querySelector('button') as HTMLButtonElement | null;

describe('al-link', () => {
  it('renders a real anchor with href, target and rel=noopener for _blank', async () => {
    const el = await fixture<ALLink>(html`<al-link href="/orders" target="_blank">Orders</al-link>`);
    const a = anchor(el)!;
    expect(a).not.toBeNull();
    expect(a.getAttribute('href')).toBe('/orders');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toBe('noopener');
    expect(a.hasAttribute('aria-disabled')).toBe(false);
    expect(a.hasAttribute('role')).toBe(false);
  });

  it('renders a type="button" button when there is no href', async () => {
    // A button with no type defaults to "submit"; the link-styled action must
    // never be a submit button.
    const el = await fixture<ALLink>(html`<al-link>Show details</al-link>`);
    expect(anchor(el)).toBeNull();
    expect(button(el)!.getAttribute('type')).toBe('button');
  });

  it('makes a disabled anchor inert: no href, a link role, aria-disabled, not focusable', async () => {
    const el = await fixture<ALLink>(html`<al-link href="/orders" isDisabled>Orders</al-link>`);
    const a = anchor(el)!;
    expect(a.hasAttribute('href')).toBe(false);
    expect(a.getAttribute('role')).toBe('link');
    expect(a.getAttribute('aria-disabled')).toBe('true');
    a.focus();
    expect(el.shadowRoot!.activeElement).not.toBe(a);
  });

  it('restores the live anchor when isDisabled is turned off again', async () => {
    const el = await fixture<ALLink>(html`<al-link href="/orders" isDisabled>Orders</al-link>`);
    el.isDisabled = false;
    await el.updateComplete;
    const a = anchor(el)!;
    expect(a.getAttribute('href')).toBe('/orders');
    expect(a.hasAttribute('aria-disabled')).toBe(false);
    expect(a.hasAttribute('role')).toBe(false);
  });

  it('swallows clicks while disabled, on both branches', async () => {
    for (const markup of [
      html`<al-link href="#nowhere" isDisabled>Orders</al-link>`,
      html`<al-link isDisabled>Show details</al-link>`
    ]) {
      const el = await fixture<ALLink>(markup);
      let clicks = 0;
      el.addEventListener('click', () => clicks++);
      (anchor(el) ?? button(el))!.click();
      expect(clicks).toBe(0);
      if (button(el)) expect(button(el)!.getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('lets clicks through when enabled', async () => {
    const el = await fixture<ALLink>(html`<al-link>Show details</al-link>`);
    let clicks = 0;
    el.addEventListener('click', () => clicks++);
    button(el)!.click();
    expect(clicks).toBe(1);
  });

  it('renders the after slot only when something is slotted there', async () => {
    const plain = await fixture<ALLink>(html`<al-link href="/a">A</al-link>`);
    expect(plain.shadowRoot!.querySelector('.al-c-link__after')).toBeNull();

    const withIcon = await fixture<ALLink>(html`<al-link href="/a">A<span slot="after">→</span></al-link>`);
    expect(withIcon.shadowRoot!.querySelector('.al-c-link__after slot[name="after"]')).not.toBeNull();
  });

  it('is hidden by the hidden attribute even though the host is display: contents', async () => {
    const el = await fixture<ALLink>(html`<al-link href="/a" hidden>A</al-link>`);
    expect(getComputedStyle(el).display).toBe('none');
    expect(anchor(el)!.getBoundingClientRect().height).toBe(0);
  });
});
