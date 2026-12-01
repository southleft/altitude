import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './radio';
import type { ALRadio } from './radio';

const inner = (el: ALRadio) => el.shadowRoot!.querySelector('input.al-c-radio__input') as HTMLInputElement;

/** The resolved colour of a token, read off a probe in the same document. */
async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="border: 1px solid var(${token})">x</span>`);
  return getComputedStyle(probe).borderTopColor;
}

/** The drawn radio's edge colour, with its `transition: all` run to the end. */
function edge(el: ALRadio) {
  el.shadowRoot!.getAnimations().forEach((a) => a.finish());
  return getComputedStyle(el.shadowRoot!.querySelector('.al-c-radio__custom-radio')!).borderTopColor;
}

describe('al-radio', () => {
  it('checks on a real pointer click', async () => {
    // Ported from radio.stories.ts Default.
    const el = await fixture<ALRadio>(html`<al-radio name="size" value="sm">Small</al-radio>`);
    await el.updateComplete;
    expect(inner(el).checked).toBe(false);

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isChecked).toBe(true);
    expect(inner(el).checked).toBe(true);
  });

  it('never UNchecks itself — a radio only leaves its group', async () => {
    // radio.ts:127 hard-assigns `true`, unlike checkbox.ts:137 which flips.
    // That asymmetry is the point: a lone radio has no "off" state a user can
    // reach, and the owning <al-radio-group> is what clears the previous one.
    // The story clicked once and then pressed Enter, asserting `true` both
    // times, which reads as a copy-paste until you know this is deliberate.
    const el = await fixture<ALRadio>(html`<al-radio name="size" value="sm">Small</al-radio>`);
    await el.updateComplete;

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isChecked).toBe(true);

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isChecked, 'clicking a checked radio must leave it checked').toBe(true);
  });

  it('checks on Enter, and fires nothing when it is already checked', async () => {
    // radio.ts:153-157 gates on `!this.isChecked`, so a second Enter must be a
    // no-op rather than a duplicate onRadioChange — the group listens to that
    // event and would re-run its bookkeeping for a state that did not change.
    const el = await fixture<ALRadio>(html`<al-radio name="size" value="sm">Small</al-radio>`);
    await el.updateComplete;
    const seen: unknown[] = [];
    el.addEventListener('onRadioChange', (e) => seen.push((e as CustomEvent).detail));

    inner(el).focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    expect(el.isChecked).toBe(true);
    expect(seen).toEqual([{ checked: true, name: 'size', value: 'sm' }]);

    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    expect(seen).toHaveLength(1);
  });

  it('associates the label with the input through a generated, unique id', async () => {
    const a = await fixture<ALRadio>(html`<al-radio name="size">Small</al-radio>`);
    const b = await fixture<ALRadio>(html`<al-radio name="size">Large</al-radio>`);
    await a.updateComplete;
    await b.updateComplete;
    const label = a.shadowRoot!.querySelector('label') as HTMLLabelElement;

    expect(inner(a).id).toBeTruthy();
    expect(label.htmlFor).toBe(inner(a).id);
    expect(inner(a).id).not.toBe(inner(b).id);
  });

  it('does not change when disabled', async () => {
    const el = await fixture<ALRadio>(html`<al-radio name="size" isDisabled>Small</al-radio>`);
    await el.updateComplete;
    expect(inner(el).disabled).toBe(true);

    let fired = 0;
    el.addEventListener('onRadioChange', () => fired++);
    inner(el).click();
    await el.updateComplete;
    expect(fired).toBe(0);
    expect(el.isChecked).toBeFalsy();
  });

  it('honours an explicit fieldId instead of generating one', async () => {
    const el = await fixture<ALRadio>(html`<al-radio fieldId="plan-pro">Pro</al-radio>`);
    await el.updateComplete;
    expect(inner(el).id).toBe('plan-pro');
    expect((el.shadowRoot!.querySelector('label') as HTMLLabelElement).htmlFor).toBe('plan-pro');
  });

  it('forms a native-like group with the other standalone radios that share its name', async () => {
    // Each <al-radio> renders its <input type="radio"> inside its OWN shadow
    // root, so the platform's one-per-name rule never applied across two
    // elements: both stayed checked, and every input carried tabindex="0", so
    // Tab visited each one. Standalone radios now behave like a native group.
    const host = await fixture<HTMLElement>(html`
      <div>
        <al-radio name="plan" value="basic">Basic</al-radio>
        <al-radio name="plan" value="pro">Pro</al-radio>
        <al-radio name="other" value="x">Other question</al-radio>
      </div>
    `);
    const [basic, pro, other] = [...host.querySelectorAll('al-radio')] as ALRadio[];
    await Promise.all([basic.updateComplete, pro.updateComplete, other.updateComplete]);

    await userEvent.click(inner(basic));
    await userEvent.click(inner(pro));
    await basic.updateComplete;
    await pro.updateComplete;

    expect(pro.isChecked).toBe(true);
    expect(basic.isChecked, 'checking one radio unchecks the others with its name').toBe(false);

    await userEvent.click(inner(other));
    await other.updateComplete;
    expect(pro.isChecked, 'a different name is a different group').toBe(true);
  });

  it('gives a standalone same-name group one tab stop: the checked radio, else the first', async () => {
    const host = await fixture<HTMLElement>(html`
      <div>
        <al-radio name="speed" value="standard">Standard</al-radio>
        <al-radio name="speed" value="express">Express</al-radio>
        <al-radio name="speed" value="overnight">Overnight</al-radio>
      </div>
    `);
    const radios = [...host.querySelectorAll('al-radio')] as ALRadio[];
    await Promise.all(radios.map((r) => r.updateComplete));
    await Promise.all(radios.map((r) => r.updateComplete));
    expect(radios.map((r) => inner(r).getAttribute('tabindex'))).toEqual([null, '-1', '-1']);

    radios[2].isChecked = true;
    await Promise.all(radios.map((r) => r.updateComplete));
    await Promise.all(radios.map((r) => r.updateComplete));
    expect(radios.map((r) => inner(r).getAttribute('tabindex'))).toEqual(['-1', '-1', null]);
  });

  it('moves a standalone same-name selection with the arrow keys, wrapping and skipping disabled radios', async () => {
    const host = await fixture<HTMLElement>(html`
      <div>
        <al-radio name="side" value="buy">Buy</al-radio>
        <al-radio name="side" value="sell">Sell</al-radio>
        <al-radio name="side" value="short" isDisabled>Short</al-radio>
      </div>
    `);
    const radios = [...host.querySelectorAll('al-radio')] as ALRadio[];
    await Promise.all(radios.map((r) => r.updateComplete));
    const seen: unknown[] = [];
    host.addEventListener('onRadioChange', (e) => seen.push((e as CustomEvent).detail.value));

    await userEvent.click(inner(radios[0]));
    await userEvent.keyboard('{ArrowDown}');
    await Promise.all(radios.map((r) => r.updateComplete));
    expect(radios.map((r) => !!r.isChecked)).toEqual([false, true, false]);
    expect(radios[1].shadowRoot!.activeElement).toBe(inner(radios[1]));

    await userEvent.keyboard('{ArrowDown}');
    await Promise.all(radios.map((r) => r.updateComplete));
    expect(radios.map((r) => !!r.isChecked), 'wraps past the disabled radio to the first').toEqual([true, false, false]);
    expect(seen).toEqual(['buy', 'sell', 'buy']);
  });

  it('keeps a lone radio a tab stop of its own', async () => {
    const el = await fixture<ALRadio>(html`<al-radio name="terms" value="yes">I agree</al-radio>`);
    await el.updateComplete;
    expect(inner(el).hasAttribute('tabindex')).toBe(false);
  });

  it('marks the field required on the real input, not only visually', async () => {
    const el = await fixture<ALRadio>(html`<al-radio name="plan" isRequired>Pro</al-radio>`);
    await el.updateComplete;
    expect(inner(el).required).toBe(true);
    expect(inner(el).checkValidity()).toBe(false);
  });

  it('describes the input with the field note via aria-describedby', async () => {
    const el = await fixture<ALRadio>(html`<al-radio name="plan" fieldNote="Billed yearly.">Pro</al-radio>`);
    await el.updateComplete;

    const describedBy = inner(el).getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const note = el.shadowRoot!.querySelector(`[id="${describedBy}"]`);
    expect(note, 'aria-describedby must point at a node that exists').not.toBeNull();
    expect(note!.textContent!.trim()).toBe('Billed yearly.');
  });

  // ---- triage 2026-11-29 (forms lane) -------------------------------------

  it('keeps the danger edge on a radio in error whether it is checked or not', async () => {
    // Decision 2026-11-29 #4 (WCAG 1.4.1 / 3.3.1). The checked selector (0,3,0)
    // out-specified `.al-is-error &` (0,2,0), so a CHECKED radio in error drew
    // the primary edge and looked valid.
    const danger = await tokenColor('--al-theme-color-border-danger-default');

    const unchecked = await fixture<ALRadio>(html`<al-radio name="plan" isError>Pro</al-radio>`);
    expect(edge(unchecked), 'unchecked + error').toBe(danger);

    const checked = await fixture<ALRadio>(html`<al-radio name="tier" isChecked isError>Pro</al-radio>`);
    expect(edge(checked), 'checked + error').toBe(danger);

    // The usual order in a form: the radio is chosen, validation flags it later.
    const flaggedLater = await fixture<ALRadio>(html`<al-radio name="seat" isChecked>Pro</al-radio>`);
    expect(edge(flaggedLater), 'checked and valid').toBe(await tokenColor('--al-theme-color-border-primary-default'));
    flaggedLater.isError = true;
    await flaggedLater.updateComplete;
    expect(edge(flaggedLater), 'checked, then flagged').toBe(danger);
  });
});
