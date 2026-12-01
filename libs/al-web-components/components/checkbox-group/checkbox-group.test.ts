import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './checkbox-group';
import '../checkbox/checkbox';
import '../layout/layout';
import type { ALCheckboxGroup } from './checkbox-group';
import type { ALCheckbox } from '../checkbox/checkbox';

const boxes = (el: ALCheckboxGroup) => [...el.querySelectorAll('al-checkbox')] as ALCheckbox[];
const input = (box: ALCheckbox) => box.shadowRoot!.querySelector('input.al-c-checkbox__input') as HTMLInputElement;

const group = () =>
  fixture<ALCheckboxGroup>(html`
    <al-checkbox-group label="Toppings">
      <al-checkbox value="cheese">Cheese</al-checkbox>
      <al-checkbox value="basil">Basil</al-checkbox>
      <al-checkbox value="olives">Olives</al-checkbox>
    </al-checkbox-group>
  `);

describe('al-checkbox-group', () => {
  it('renders a real fieldset with a legend — the reason the wrapper exists at all', async () => {
    // Per AGENTS.md "Arrangement vs. semantics", a group survives only for its
    // semantics. If this ever degraded to a <div>, the group would have no
    // reason to exist over <al-layout>.
    const el = await group();
    await el.updateComplete;

    const fieldset = el.shadowRoot!.querySelector('fieldset');
    expect(fieldset).not.toBeNull();
    const legend = fieldset!.querySelector('legend');
    expect(legend, 'the legend is the group\'s accessible name').not.toBeNull();
    expect(legend!.textContent!.trim()).toBe('Toppings');
  });

  it('keeps the legend in the accessibility tree when it is only visually hidden', async () => {
    // hideLegend must be a CSS treatment, not a removal — removing it would
    // strip the group's accessible name instead of hiding it.
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group label="Toppings" hideLegend><al-checkbox value="a">A</al-checkbox></al-checkbox-group>
    `);
    await el.updateComplete;

    expect(el.shadowRoot!.querySelector('fieldset')!.className).toContain('al-has-hidden-legend');
    expect(el.shadowRoot!.querySelector('legend')!.textContent!.trim()).toBe('Toppings');
  });

  it('renders no legend at all when no label is supplied', async () => {
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group><al-checkbox value="a">A</al-checkbox></al-checkbox-group>
    `);
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('legend')).toBeNull();
  });

  it('re-emits a child change as onCheckboxGroupChange carrying every checked value', async () => {
    // checkbox-group.ts:117-142 — before this listener existed the group
    // dispatched nothing and the React wrapper had no event to bind. The
    // aggregate `checkedValues` is the group's actual product; the per-item
    // `checked`/`value` describe the one that just moved.
    const el = await group();
    await el.updateComplete;
    const seen: any[] = [];
    el.addEventListener('onCheckboxGroupChange', (e) => seen.push((e as CustomEvent).detail));

    const [cheese, basil] = boxes(el);
    await userEvent.click(input(cheese));
    await el.updateComplete;
    expect(seen.at(-1)).toMatchObject({ checked: true, value: 'cheese', checkedValues: ['cheese'] });

    await userEvent.click(input(basil));
    await el.updateComplete;
    expect(seen.at(-1)).toMatchObject({ checked: true, value: 'basil', checkedValues: ['cheese', 'basil'] });
  });

  it('shrinks checkedValues when an item is unchecked', async () => {
    // The aggregate has to be recomputed, not appended to — a group event that
    // only ever grows is the classic bug here.
    const el = await group();
    await el.updateComplete;
    const seen: any[] = [];
    el.addEventListener('onCheckboxGroupChange', (e) => seen.push((e as CustomEvent).detail));

    const [cheese, basil] = boxes(el);
    await userEvent.click(input(cheese));
    await userEvent.click(input(basil));
    await el.updateComplete;
    expect(seen.at(-1).checkedValues).toEqual(['cheese', 'basil']);

    await userEvent.click(input(cheese));
    await el.updateComplete;
    expect(seen.at(-1)).toMatchObject({ checked: false, value: 'cheese', checkedValues: ['basil'] });
  });

  it('keeps the originating event on the re-emitted detail', async () => {
    // checkbox-group.ts:134 passes `e` through, so ALElement.dispatch attaches
    // `originalEvent`. Consumers use it to reach the checkbox that changed.
    const el = await group();
    await el.updateComplete;
    let detail: any;
    el.addEventListener('onCheckboxGroupChange', (e) => (detail = (e as CustomEvent).detail));

    await userEvent.click(input(boxes(el)[2]));
    await el.updateComplete;

    expect(detail.originalEvent).toBeInstanceOf(CustomEvent);
    expect(detail.originalEvent.type).toBe('onCheckboxChange');
  });

  it('pushes isRequired and isDisabled down onto every slotted checkbox', async () => {
    // The group props are the only way a consumer can disable the whole set.
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group label="Toppings" isRequired isDisabled>
        <al-checkbox value="a">A</al-checkbox>
        <al-checkbox value="b">B</al-checkbox>
      </al-checkbox-group>
    `);
    await el.updateComplete;
    await Promise.all(boxes(el).map((b) => b.updateComplete));

    for (const box of boxes(el)) {
      expect(box.isRequired).toBe(true);
      expect(box.isDisabled).toBe(true);
      expect(input(box).disabled).toBe(true);
      expect(input(box).required).toBe(true);
    }
  });

  it('leaves untouched checkboxes alone when the group sets neither flag', async () => {
    const el = await group();
    await el.updateComplete;
    for (const box of boxes(el)) {
      expect(box.isDisabled).toBeFalsy();
      expect(box.isRequired).toBeFalsy();
    }
  });

  it('lets each checkbox submit itself: the group adds semantics, not a second value', async () => {
    // al-checkbox is form-associated, so a checked box inside the group lands in
    // FormData under its own name. This pinned the gap ("current behavior — the
    // group is not form-associated") until al-checkbox gained ElementInternals.
    const form = await fixture<HTMLFormElement>(html`
      <form>
        <al-checkbox-group label="Toppings">
          <al-checkbox name="topping" value="cheese">Cheese</al-checkbox>
          <al-checkbox name="topping" value="basil">Basil</al-checkbox>
        </al-checkbox-group>
      </form>
    `);
    const el = form.querySelector('al-checkbox-group') as ALCheckboxGroup;
    await el.updateComplete;

    await userEvent.click(input(boxes(el)[0]));
    await el.updateComplete;

    expect(boxes(el)[0].isChecked).toBe(true);
    expect(new FormData(form).getAll('topping')).toEqual(['cheese']);
  });

  it('finds checkboxes nested inside an <al-layout>, so checkedValues and the cascade still work', async () => {
    // The assigned node of a nested recipe is the layout, not the checkboxes:
    // checkedValues came back [] and isDisabled was set on the layout.
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group label="Toppings" isDisabled>
        <al-layout direction="row" gap="md" wrap>
          <al-checkbox value="cheese">Cheese</al-checkbox>
          <al-checkbox value="basil">Basil</al-checkbox>
        </al-layout>
      </al-checkbox-group>
    `);
    await el.updateComplete;
    expect(boxes(el).every((b) => b.isDisabled === true), 'the cascade reaches nested checkboxes').toBe(true);

    el.isDisabled = false;
    await el.updateComplete;
    await Promise.all(boxes(el).map((b) => b.updateComplete));
    const seen: any[] = [];
    el.addEventListener('onCheckboxGroupChange', (e) => seen.push((e as CustomEvent).detail));
    await userEvent.click(input(boxes(el)[1]));
    await el.updateComplete;
    expect(seen.at(-1)).toMatchObject({ checked: true, value: 'basil', checkedValues: ['basil'] });
  });

  it('cascades isDisabled reactively and undoes only what it set', async () => {
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group label="Toppings">
        <al-checkbox value="cheese">Cheese</al-checkbox>
        <al-checkbox value="olives" isDisabled>Olives (sold out)</al-checkbox>
      </al-checkbox-group>
    `);
    await el.updateComplete;
    const [cheese, olives] = boxes(el);

    el.isDisabled = true;
    await el.updateComplete;
    expect([cheese.isDisabled, olives.isDisabled]).toEqual([true, true]);

    el.isDisabled = false;
    await el.updateComplete;
    expect(cheese.isDisabled, 'the group re-enables the box it disabled').toBe(false);
    expect(olives.isDisabled, 'a box disabled on its own stays disabled').toBe(true);
  });

  it('applies the group flags to a checkbox added after the first render', async () => {
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group label="Toppings" isRequired><al-checkbox value="a">A</al-checkbox></al-checkbox-group>
    `);
    await el.updateComplete;
    const late = document.createElement('al-checkbox') as ALCheckbox;
    late.value = 'b';
    el.append(late);
    await new Promise((r) => setTimeout(r, 0)); // slotchange
    expect(late.isRequired).toBe(true);
  });

  it('describes the FIELDSET with its field note and, while in error, its error note', async () => {
    // aria-describedby used to sit on the <legend>, where it describes nothing,
    // and the error note had no id at all.
    const el = await fixture<ALCheckboxGroup>(html`
      <al-checkbox-group label="Toppings" fieldNote="Pick up to three." errorNote="Pick at least one." isError>
        <al-checkbox value="a">A</al-checkbox>
      </al-checkbox-group>
    `);
    await el.updateComplete;
    const fieldset = el.shadowRoot!.querySelector('fieldset')!;
    expect(el.shadowRoot!.querySelector('legend')!.hasAttribute('aria-describedby')).toBe(false);
    const ids = (fieldset.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    expect(ids).toHaveLength(2);
    const texts = ids.map((id) => el.shadowRoot!.querySelector(`[id="${id}"]`)?.textContent?.trim());
    expect(texts).toEqual(['Pick up to three.', 'Pick at least one.']);
  });
});
