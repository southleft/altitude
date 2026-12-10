import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './toggle-button-group';
import '../toggle-button/toggle-button';
import '../layout/layout';
import type { ALToggleButtonGroup } from './toggle-button-group';
import type { ALToggleButton } from '../toggle-button/toggle-button';

const group = async (value?: string) => {
  const el = await fixture<ALToggleButtonGroup>(html`
    <al-toggle-button-group label="Range" value=${value ?? ''}>
      <al-layout direction="row" gap="none">
        <al-toggle-button value="d">1D</al-toggle-button>
        <al-toggle-button value="w">1W</al-toggle-button>
        <al-toggle-button value="m">1M</al-toggle-button>
      </al-layout>
    </al-toggle-button-group>
  `);
  if (!value) el.removeAttribute('value');
  const buttons = [...el.querySelectorAll('al-toggle-button')] as ALToggleButton[];
  await el.updateComplete;
  await Promise.all(buttons.map((b) => b.updateComplete));
  return { el, buttons };
};

const inner = (b: ALToggleButton) => b.shadowRoot!.querySelector('[role="button"]') as HTMLElement;
const tabStops = (buttons: ALToggleButton[]) => buttons.map((b) => inner(b).getAttribute('tabindex'));

describe('al-toggle-button-group', () => {
  it('renders a labelled group', async () => {
    const { el } = await group('w');
    const role = el.shadowRoot!.querySelector('[role="group"]')!;
    expect(role.getAttribute('aria-label')).toBe('Range');
  });

  it('selects the button matching value, and makes it the one tab stop', async () => {
    const { buttons } = await group('w');
    expect(buttons.map((b) => b.isSelected)).toEqual([false, true, false]);
    await Promise.all(buttons.map((b) => b.updateComplete));
    expect(tabStops(buttons)).toEqual(['-1', '0', '-1']);
  });

  it('with nothing selected, the first button is the tab stop', async () => {
    const { buttons } = await group();
    await Promise.all(buttons.map((b) => b.updateComplete));
    expect(buttons.some((b) => b.isSelected)).toBe(false);
    expect(tabStops(buttons)).toEqual(['0', '-1', '-1']);
  });

  it('selecting a button deselects the others and fires onToggleButtonGroupChange once', async () => {
    const { el, buttons } = await group('d');
    const seen: any[] = [];
    el.addEventListener('onToggleButtonGroupChange', (e) => seen.push((e as CustomEvent).detail));

    inner(buttons[2]).click();
    await el.updateComplete;
    expect(buttons.map((b) => b.isSelected)).toEqual([false, false, true]);
    expect(el.value).toBe('m');
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ value: 'm', item: buttons[2] });

    // Activating the selected button again changes nothing.
    inner(buttons[2]).click();
    expect(seen).toHaveLength(1);
  });

  it('setting value selects silently', async () => {
    const { el, buttons } = await group('d');
    let fired = 0;
    el.addEventListener('onToggleButtonGroupChange', () => fired++);
    el.value = 'w';
    await el.updateComplete;
    expect(buttons.map((b) => b.isSelected)).toEqual([false, true, false]);
    expect(fired).toBe(0);
  });

  it('arrow keys move focus and the tab stop, wrapping; Home and End jump; nothing is selected by moving', async () => {
    const { buttons } = await group('d');
    const key = (b: ALToggleButton, k: string) =>
      inner(b).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true }));

    key(buttons[0], 'ArrowRight');
    await Promise.all(buttons.map((b) => b.updateComplete));
    expect(buttons[1].shadowRoot!.activeElement).toBe(inner(buttons[1]));
    expect(tabStops(buttons)).toEqual(['-1', '0', '-1']);
    expect(buttons[0].isSelected, 'moving focus does not select').toBe(true);

    key(buttons[0], 'ArrowLeft');
    await Promise.all(buttons.map((b) => b.updateComplete));
    expect(tabStops(buttons), 'wraps to the end').toEqual(['-1', '-1', '0']);

    key(buttons[2], 'Home');
    await Promise.all(buttons.map((b) => b.updateComplete));
    expect(tabStops(buttons)).toEqual(['0', '-1', '-1']);

    key(buttons[0], 'End');
    await Promise.all(buttons.map((b) => b.updateComplete));
    expect(tabStops(buttons)).toEqual(['-1', '-1', '0']);
  });

  it('a button added later joins the group', async () => {
    const { el, buttons } = await group('d');
    const extra = document.createElement('al-toggle-button') as ALToggleButton;
    extra.value = 'y';
    extra.textContent = '1Y';
    buttons[0].parentElement!.append(extra);
    await new Promise((r) => setTimeout(r));
    await extra.updateComplete;
    expect(el.buttons).toHaveLength(4);
    expect(inner(extra).getAttribute('tabindex')).toBe('-1');
  });

  it('uses the button text when it has no value', async () => {
    const el = await fixture<ALToggleButtonGroup>(html`
      <al-toggle-button-group label="View"><al-toggle-button>Grid</al-toggle-button><al-toggle-button isSelected>List</al-toggle-button></al-toggle-button-group>
    `);
    await el.updateComplete;
    expect(el.value).toBe('List');
  });
});
