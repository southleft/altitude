import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './card';
import '../avatar/avatar';
import '../calendar/calendar';
import type { ALCard } from './card';
import type { ALAvatar } from '../avatar/avatar';
import type { ALCalendar } from '../calendar/calendar';
// The component's own source, as text (Vite `?raw`), for the declared-API test below.
import cardSource from './card.ts?raw';

/** The literal members of a property's declared union, e.g. `'default' | 'bare'` -> ['bare', 'default']. */
const declaredUnion = (source: string, prop: string) => {
  const match = new RegExp(`accessor\\s+${prop}\\s*:\\s*([^;=]+)[;=]`).exec(source);
  if (!match) return [];
  return match[1]
    .split('|')
    .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
    .filter(Boolean)
    .sort();
};

describe('named defaults on the variant and layout axes', () => {
  it('declares `default` as a real value of both axes', () => {
    // A one-literal type (`variant: 'bare'`, `layout: 'inline'`) is the ONLY
    // place the omitted value had no name. The CEM, the JSON schemas, the
    // contract's enum values and the React prop types are all generated from
    // this declaration, and a single literal yields no enum at all: the contract
    // typed both props as plain strings, so the Figma set's Variant=Default|Bare
    // axis was never compared. Same fix as #42 (button primary/md, badge
    // neutral, progress sm). Rendering is unchanged, which the next test pins.
    expect(declaredUnion(cardSource, 'variant')).toEqual(['bare', 'default']);
    expect(declaredUnion(cardSource, 'layout')).toEqual(['default', 'inline']);
  });

  it('renders variant="default" and layout="default" exactly like the omitted attributes', async () => {
    // Additive by construction: `default` gets no modifier, so the base rules
    // style both spellings. Compared by computed style on the card and every
    // region, not just by class name, so a future `--default` rule that leaks a
    // difference fails here.
    const props = ['display', 'flex-flow', 'gap', 'padding', 'border-top', 'border-bottom', 'border-radius', 'background-color', 'color', 'box-shadow', 'width'];
    const snapshot = async (tpl: ReturnType<typeof html>) => {
      const wrap = await fixture<HTMLElement>(html`<div style="inline-size:480px">${tpl}</div>`);
      const card = wrap.querySelector('al-card') as ALCard;
      await card.updateComplete;
      const nodes = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.al-c-card, .al-c-card > *')];
      return nodes.map((node) => {
        const cs = getComputedStyle(node);
        return `${node.className}: ${props.map((p) => `${p}=${cs.getPropertyValue(p)}`).join('; ')}`;
      });
    };
    const content = html`<span slot="header">Revenue</span><p>Body</p><span slot="actions-end">Open</span><span slot="footer">Updated today</span>`;

    const omitted = await snapshot(html`<al-card>${content}</al-card>`);
    expect(omitted.length, 'header, body, actions and footer all rendered').toBe(5);
    expect(await snapshot(html`<al-card variant="default">${content}</al-card>`)).toEqual(omitted);
    expect(await snapshot(html`<al-card layout="default">${content}</al-card>`)).toEqual(omitted);
    expect(await snapshot(html`<al-card variant="default" layout="default">${content}</al-card>`)).toEqual(omitted);

    // And the non-default values still differ, so the comparison has teeth.
    expect(await snapshot(html`<al-card variant="bare">${content}</al-card>`)).not.toEqual(omitted);
    expect(await snapshot(html`<al-card layout="inline">${content}</al-card>`)).not.toEqual(omitted);
  });
});

describe('al-card stretched beside a taller sibling', () => {
  it('keeps the header hugging its content instead of absorbing the extra height', async () => {
    // GAP card-stretch: in a grid row the card's wrapped region rows shared the
    // extra height (align-content: normal), so the header band grew to ~150px.
    const wrap = await fixture<HTMLElement>(html`
      <div style="display:grid; block-size:480px; inline-size:360px">
        <al-card fill>
          <span slot="header">Revenue</span>
          <p>Body</p>
        </al-card>
      </div>
    `);
    const card = wrap.querySelector('al-card') as ALCard;
    await card.updateComplete;
    const box = card.shadowRoot!.querySelector('.al-c-card') as HTMLElement;
    const header = card.shadowRoot!.querySelector('.al-c-card__header') as HTMLElement;
    expect(box.getBoundingClientRect().height, 'fill must still stretch the card').toBeGreaterThan(400);
    expect(header.getBoundingClientRect().height, 'the header must hug its one line').toBeLessThan(80);
  });

  it('gives the extra height to the body, so the footer sits on the bottom edge', async () => {
    // A stretched card used to pack its rows at the top: the tinted footer band
    // floated mid-card above an empty strip (inventory dashboard pattern).
    const wrap = await fixture<HTMLElement>(html`
      <div style="display:grid; block-size:480px; inline-size:360px">
        <al-card fill>
          <span slot="header">Warehouse capacity</span>
          <p>Body</p>
          <a slot="footer" href="#warehouses">Manage warehouses</a>
        </al-card>
      </div>
    `);
    const card = wrap.querySelector('al-card') as ALCard;
    await card.updateComplete;
    const box = card.shadowRoot!.querySelector('.al-c-card') as HTMLElement;
    const body = card.shadowRoot!.querySelector('.al-c-card__body') as HTMLElement;
    const footer = card.shadowRoot!.querySelector('.al-c-card__footer') as HTMLElement;
    const boxRect = box.getBoundingClientRect();
    const footerRect = footer.getBoundingClientRect();
    expect(Math.abs(boxRect.bottom - footerRect.bottom), 'the footer ends where the card ends (within its border)').toBeLessThanOrEqual(2);
    expect(body.getBoundingClientRect().height, 'the body absorbs the extra height').toBeGreaterThan(300);
    expect(footerRect.height, 'the footer hugs its one line').toBeLessThan(80);
  });

  it('keeps layout="inline" a wrapping row', async () => {
    const el = await fixture<ALCard>(html`
      <al-card layout="inline" style="inline-size:600px">
        <span slot="header">Title</span>
        <p>Body</p>
      </al-card>
    `);
    await el.updateComplete;
    const box = el.shadowRoot!.querySelector('.al-c-card') as HTMLElement;
    expect(getComputedStyle(box).flexDirection).toBe('row');
    expect(getComputedStyle(box).flexWrap).toBe('wrap');
  });
});

describe('documented content slots', () => {
  it('keeps a card action visible and operable without a header', async () => {
    const el = await fixture<ALCard>(html`<al-card><button slot="action-right">Actions</button>Body</al-card>`);
    await el.updateComplete;
    const action = el.querySelector('button')!;
    expect(action.assignedSlot?.name).toBe('action-right');
    expect(action.getBoundingClientRect().width).toBeGreaterThan(0);
    action.focus();
    expect(document.activeElement).toBe(action);
  });

  it('projects an avatar badge override only when the badge is enabled', async () => {
    const el = await fixture<ALAvatar>(html`<al-avatar hasBadge>A<span slot="badge">Online</span></al-avatar>`);
    await el.updateComplete;
    const badge = el.querySelector('span')!;
    expect(badge.assignedSlot?.name).toBe('badge');
    el.hasBadge = false;
    await el.updateComplete;
    expect(badge.assignedSlot).toBeNull();
  });

  it('projects distinct previous and next calendar icons', async () => {
    const el = await fixture<ALCalendar>(html`<al-calendar><span slot="before">Previous icon</span><span slot="after">Next icon</span></al-calendar>`);
    await el.updateComplete;
    const icons = el.querySelectorAll('span');
    expect(icons[0].assignedSlot?.name).toBe('before');
    expect(icons[1].assignedSlot?.name).toBe('after');
    expect(icons[0].assignedSlot).not.toBe(icons[1].assignedSlot);
  });
});

describe('slot detection looks at direct children only', () => {
  it('draws no footer for a footer that belongs to an element nested inside the card', async () => {
    // A card holding a dialog whose actions sit in the DIALOG's footer slot. The old descendant
    // query (`querySelector('[slot="footer"]')`) matched that nested element, so the card drew an
    // empty tinted footer strip of its own (trader dashboard order ticket, 2026-11-30).
    const el = await fixture<ALCard>(html`
      <al-card>
        <div>
          <div slot="footer">The nested element's own footer</div>
        </div>
      </al-card>
    `);
    await el.updateComplete;
    expect(el.slotNotEmpty('footer')).toBeFalsy();
    expect(el.shadowRoot!.querySelector('.al-c-card__footer')).toBeNull();
  });

  it('still draws the footer for a direct child in it', async () => {
    const el = await fixture<ALCard>(html`
      <al-card>
        <div slot="footer">Card footer</div>
      </al-card>
    `);
    await el.updateComplete;
    expect(el.slotNotEmpty('footer')).toBe(true);
    expect(el.shadowRoot!.querySelector('.al-c-card__footer')).not.toBeNull();
  });
});
