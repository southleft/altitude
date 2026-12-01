import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './testimonial';
import type { ALTestimonial } from './testimonial';

const caption = (el: ALTestimonial) => el.shadowRoot!.querySelector('figcaption');
const roleLine = (el: ALTestimonial) => el.shadowRoot!.querySelector('.al-c-testimonial__role')?.textContent?.trim();

describe('al-testimonial', () => {
  it('renders the quote in a blockquote and the attribution in the figcaption', async () => {
    const el = await fixture<ALTestimonial>(html`
      <al-testimonial attribution="Jane Doe" attribution-role="VP of Engineering" company="Acme Corp">We shipped in a week.</al-testimonial>
    `);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('figure > blockquote slot')).not.toBeNull();
    expect(caption(el)!.querySelector('.al-c-testimonial__name')!.textContent!.trim()).toBe('Jane Doe');
    expect(roleLine(el)).toBe('VP of Engineering, Acme Corp');
  });

  it('accepts the camelCase attributionRole attribute as well as attribution-role', async () => {
    // Every other attribute in the library is camelCase, so attributionRole="…"
    // is what an author (or an agent) writes by convention. It used to be
    // ignored silently.
    const el = await fixture<ALTestimonial>(html`
      <al-testimonial attribution="Jane Doe" attributionRole="Design Lead">Quote</al-testimonial>
    `);
    await el.updateComplete;
    expect(el.attributionRole).toBe('Design Lead');
    expect(roleLine(el)).toBe('Design Lead');

    el.setAttribute('attributionrole', 'Head of Design');
    await el.updateComplete;
    expect(roleLine(el)).toBe('Head of Design');

    el.removeAttribute('attributionrole');
    await el.updateComplete;
    expect(el.attributionRole).toBeUndefined();
  });

  it('keeps the deprecated role property working without writing an ARIA role', async () => {
    const el = await fixture<ALTestimonial>(html`<al-testimonial attribution="Jane Doe">Quote</al-testimonial>`);
    (el as ALTestimonial & { role: string }).role = 'Director of Product';
    await el.updateComplete;
    expect(el.attributionRole).toBe('Director of Product');
    expect(el.hasAttribute('role'), 'a job title must never become an ARIA role').toBe(false);
  });

  it('omits the caption entirely when there is nothing to attribute', async () => {
    const el = await fixture<ALTestimonial>(html`<al-testimonial>Anonymous praise</al-testimonial>`);
    await el.updateComplete;
    expect(caption(el)).toBeNull();
  });
});
