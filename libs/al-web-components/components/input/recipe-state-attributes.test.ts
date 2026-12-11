import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import '../input/input';
import '../textarea/textarea';
import '../input-stepper/input-stepper';
import '../checkbox/checkbox';
import '../radio/radio';
import '../menu-item/menu-item';
import '../command-palette/command-palette';
import '../time-selector-list/time-selector-list';

/**
 * Recipe state attributes (lore log 2026-12-08-rebaseline-on-mortar, phase 4):
 * every recipe wearer reflects its states as the standard `data-*` attributes
 * on the element the recipe styles, because the generated mixins key their
 * states on those selectors. The ARIA is unchanged; these are styling hooks.
 */
type Lit = HTMLElement & { updateComplete: Promise<unknown> };
const part = (el: Element, selector: string) => el.shadowRoot!.querySelector(selector) as HTMLElement;
const attrs = (node: HTMLElement, names: string[]) => names.filter((n) => node.hasAttribute(n));
const settle = async (el: Lit) => {
  await el.updateComplete;
  await new Promise((r) => requestAnimationFrame(r));
};

describe('recipe state attributes', () => {
  it('text fields reflect invalid, disabled and readonly on the field', async () => {
    for (const tag of ['al-input', 'al-textarea']) {
      const el = (await fixture(`<${tag} label="Name" isError isDisabled isReadonly></${tag}>`)) as Lit;
      const field = part(el, tag === 'al-input' ? '.al-c-input__input' : '.al-c-textarea__input');
      expect(attrs(field, ['data-invalid', 'data-disabled', 'data-readonly']), tag).toEqual(['data-invalid', 'data-disabled', 'data-readonly']);
      Object.assign(el, { isError: false, isDisabled: false, isReadonly: false });
      await el.updateComplete;
      expect(attrs(field, ['data-invalid', 'data-disabled', 'data-readonly']), tag).toEqual([]);
    }
  });

  it('the stepper reflects its states on the bordered body', async () => {
    const el = await fixture<Lit>(html`<al-input-stepper label="Count" isError isDisabled></al-input-stepper>`);
    expect(attrs(part(el, '.al-c-input-stepper__body'), ['data-invalid', 'data-disabled'])).toEqual(['data-invalid', 'data-disabled']);
  });

  it('checkbox and radio reflect checked, indeterminate, invalid and disabled on the drawn box', async () => {
    const box = await fixture<Lit>(html`<al-checkbox isChecked isIndeterminate isError isDisabled>A</al-checkbox>`);
    const check = part(box, '.al-c-checkbox__custom-check');
    expect(attrs(check, ['data-checked', 'data-indeterminate', 'data-invalid', 'data-disabled'])).toHaveLength(4);
    Object.assign(box, { isChecked: false, isIndeterminate: false, isError: false, isDisabled: false });
    await box.updateComplete;
    expect(attrs(check, ['data-checked', 'data-indeterminate', 'data-invalid', 'data-disabled'])).toEqual([]);

    const radio = await fixture<Lit>(html`<al-radio name="r" isChecked isError>B</al-radio>`);
    expect(attrs(part(radio, '.al-c-radio__custom-radio'), ['data-checked', 'data-invalid', 'data-disabled'])).toEqual(['data-checked', 'data-invalid']);
  });

  it('a selected menu item reflects data-selected on its link', async () => {
    const el = await fixture<Lit>(html`<al-menu-item href="#a" isSelected>One</al-menu-item>`);
    await settle(el);
    const link = part(el.shadowRoot!.querySelector('.al-c-menu-item__link')!, '.al-c-link');
    expect(link.hasAttribute('data-selected')).toBe(true);
    (el as Lit & { isSelected: boolean }).isSelected = false;
    await settle(el);
    expect(link.hasAttribute('data-selected')).toBe(false);
  });

  it('the active command-palette option reflects data-highlighted', async () => {
    const actions = [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }];
    const el = await fixture<Lit & { open(): void }>(html`<al-command-palette transitionDelay="0" .actions=${actions}></al-command-palette>`);
    el.open();
    await el.updateComplete;
    const options = () => [...el.shadowRoot!.querySelectorAll('.al-c-command-palette__option')];
    options()[1].dispatchEvent(new MouseEvent('mouseenter'));
    await el.updateComplete;
    expect(options().map((o) => o.hasAttribute('data-highlighted'))).toEqual([false, true]);
  });

  it('the active time reflects data-selected', async () => {
    const el = await fixture<Lit>(html`<al-time-selector-list timeStart="9" timeEnd="10"></al-time-selector-list>`);
    const first = part(el, '.al-c-time-selector-list__button');
    expect(first.hasAttribute('data-selected')).toBe(false);
    first.click();
    await el.updateComplete;
    expect(part(el, '.al-c-time-selector-list__button').hasAttribute('data-selected')).toBe(true);
  });
});
