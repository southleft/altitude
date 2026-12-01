import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import './checkbox';
import type { ALCheckbox } from './checkbox';

const inner = (el: ALCheckbox) => el.shadowRoot!.querySelector('input.al-c-checkbox__input') as HTMLInputElement;
const box = (el: ALCheckbox) => el.shadowRoot!.querySelector('.al-c-checkbox') as HTMLElement;

/** The resolved colour of a token, read off a probe in the same document. */
async function tokenColor(token: string): Promise<string> {
  const probe = await fixture<HTMLSpanElement>(html`<span style="border: 1px solid var(${token})">x</span>`);
  return getComputedStyle(probe).borderTopColor;
}

/** The drawn box's edge colour, with its `transition: all` run to the end. */
function edge(el: ALCheckbox) {
  el.shadowRoot!.getAnimations().forEach((a) => a.finish());
  return getComputedStyle(el.shadowRoot!.querySelector('.al-c-checkbox__custom-check')!).borderTopColor;
}

describe('al-checkbox', () => {
  it('toggles isChecked on a real pointer click, in both directions', async () => {
    // Ported from checkbox.stories.ts Checked. The story started from
    // `isChecked` and clicked once, so it only ever proved true -> false; a
    // handler that hard-assigned `false` would have passed it.
    const el = await fixture<ALCheckbox>(html`<al-checkbox isChecked>Subscribe</al-checkbox>`);
    await el.updateComplete;
    expect(inner(el).checked).toBe(true);

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isChecked).toBe(false);
    expect(inner(el).checked).toBe(false);

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isChecked).toBe(true);
    expect(inner(el).checked).toBe(true);
  });

  it('toggles on Enter, which a native checkbox ignores', async () => {
    // checkbox.ts:157-161. A native <input type=checkbox> fires `change` for
    // Space but does NOTHING for Enter, so this keydown handler is the only
    // thing making Enter work — and the only thing a test can catch regressing.
    const el = await fixture<ALCheckbox>(html`<al-checkbox>Subscribe</al-checkbox>`);
    await el.updateComplete;
    inner(el).focus();

    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    expect(el.isChecked).toBe(true);
    expect(inner(el).checked).toBe(true);
  });

  it('ignores keys other than Enter', async () => {
    const el = await fixture<ALCheckbox>(html`<al-checkbox>Subscribe</al-checkbox>`);
    await el.updateComplete;
    inner(el).focus();

    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(el.isChecked).toBeFalsy();
  });

  it('clears the indeterminate state on the first interaction and never returns to it on its own', async () => {
    // Ported from checkbox.stories.ts Indeterminate. checkbox.ts:138-141 —
    // indeterminate is a transient "some children checked" display state; once
    // the user commits a decision it must not come back without the consumer
    // asking for it.
    const el = await fixture<ALCheckbox>(html`<al-checkbox isIndeterminate>All</al-checkbox>`);
    await el.updateComplete;
    expect(box(el).className).toContain('al-is-indeterminate');

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isIndeterminate).toBe(false);
    expect(box(el).className).not.toContain('al-is-indeterminate');

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isIndeterminate).toBe(false);
  });

  it('reports checked, indeterminate and value together in onCheckboxChange', async () => {
    // All three travel in one detail object — a consumer driving a
    // "select all" parent needs `indeterminate` from the same event that
    // told it `checked` changed, not a second read of the property.
    const el = await fixture<ALCheckbox>(html`<al-checkbox isIndeterminate value="all">All</al-checkbox>`);
    await el.updateComplete;
    const seen: unknown[] = [];
    el.addEventListener('onCheckboxChange', (e) => seen.push((e as CustomEvent).detail));

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(seen).toEqual([{ checked: true, indeterminate: false, value: 'all' }]);
  });

  it('associates the label with the input through a generated, unique id', async () => {
    const a = await fixture<ALCheckbox>(html`<al-checkbox>A</al-checkbox>`);
    const b = await fixture<ALCheckbox>(html`<al-checkbox>B</al-checkbox>`);
    await a.updateComplete;
    await b.updateComplete;
    const label = a.shadowRoot!.querySelector('label') as HTMLLabelElement;

    expect(inner(a).id).toBeTruthy();
    expect(label.htmlFor).toBe(inner(a).id);
    expect(inner(a).id).not.toBe(inner(b).id);
  });

  it('does not fire a change when the input is disabled', async () => {
    const el = await fixture<ALCheckbox>(html`<al-checkbox isDisabled>Subscribe</al-checkbox>`);
    await el.updateComplete;
    expect(inner(el).disabled).toBe(true);
    expect(box(el).className).toContain('al-is-disabled');

    let fired = 0;
    el.addEventListener('onCheckboxChange', () => fired++);
    inner(el).click();
    await el.updateComplete;
    expect(fired).toBe(0);
    expect(el.isChecked).toBeFalsy();
  });

  it('marks the field required on the real input, not only visually', async () => {
    const el = await fixture<ALCheckbox>(html`<al-checkbox isRequired>Terms</al-checkbox>`);
    await el.updateComplete;
    expect(inner(el).required).toBe(true);
    expect(inner(el).checkValidity()).toBe(false);
  });

  it('honours an explicit fieldId instead of generating one', async () => {
    const el = await fixture<ALCheckbox>(html`<al-checkbox fieldId="terms">Terms</al-checkbox>`);
    await el.updateComplete;
    expect(inner(el).id).toBe('terms');
    expect((el.shadowRoot!.querySelector('label') as HTMLLabelElement).htmlFor).toBe('terms');
  });

  it('renders the mixed state on the native input and announces it', async () => {
    // `isIndeterminate` used to be a CSS treatment only — the class and nothing
    // else — so a tri-state "select all" looked mixed and announced as plain
    // unchecked. Fixed 2026-08-24 with both halves: `.indeterminate` (a
    // property with no content attribute, and what paints the native glyph)
    // and `aria-checked="mixed"` (what a screen reader actually reads).
    const el = await fixture<ALCheckbox>(html`<al-checkbox isIndeterminate>All</al-checkbox>`);
    await el.updateComplete;

    expect(box(el).className).toContain('al-is-indeterminate');
    expect(inner(el).indeterminate).toBe(true);
    expect(inner(el).getAttribute('aria-checked')).toBe('mixed');
  });

  it('drops aria-checked once the mixed state resolves, so it cannot shadow the real one', async () => {
    // A stale `aria-checked="mixed"` would keep announcing "mixed" over a box
    // the user has since checked, which is worse than never having set it.
    const el = await fixture<ALCheckbox>(html`<al-checkbox isIndeterminate>All</al-checkbox>`);
    await el.updateComplete;
    el.isIndeterminate = false;
    await el.updateComplete;

    expect(inner(el).indeterminate).toBe(false);
    expect(inner(el).getAttribute('aria-checked')).toBeNull();
  });

  it('describes the input with the field note via aria-describedby', async () => {
    const el = await fixture<ALCheckbox>(html`<al-checkbox fieldNote="You can change this later.">Terms</al-checkbox>`);
    await el.updateComplete;

    const describedBy = inner(el).getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const note = el.shadowRoot!.querySelector(`[id="${describedBy}"]`);
    expect(note, 'aria-describedby must point at a node that exists').not.toBeNull();
    expect(note!.textContent!.trim()).toBe('You can change this later.');
  });

  it('references the error note from the input, and lists both notes when both render', async () => {
    // The id was generated ONLY when a fieldNote existed, and the error note
    // rendered with no id at all — so an errorNote on its own was visible and
    // referenced by nothing. A validation error is the single message that most
    // needs announcing, and it was the one guaranteed not to be.
    //
    // Fixed 2026-08-24: the error note gets its own generated id, and
    // aria-describedby is a LIST of the notes actually rendered. Note
    // al-field-note still declares no role/aria-live, so this makes the message
    // REACHABLE, not automatically announced on change — see field-note.test.ts.
    const el = await fixture<ALCheckbox>(html`<al-checkbox isError errorNote="You must accept the terms.">Terms</al-checkbox>`);
    await el.updateComplete;

    const notes = [...el.shadowRoot!.querySelectorAll('al-field-note')];
    const errorNote = notes.find((n) => n.textContent!.trim() === 'You must accept the terms.')!;
    expect(errorNote, 'the error note renders').toBeTruthy();
    expect(errorNote.id, 'and now carries an id to point at').toBeTruthy();

    const describedBy = inner(el).getAttribute('aria-describedby');
    expect(describedBy, 'the control points at it').toContain(errorNote.id);
  });

  it('drops the error note from aria-describedby when isError is not set', async () => {
    // The note is conditional on `isError`, so referencing it unconditionally
    // would point at an element that is not in the DOM — which makes the whole
    // attribute unreliable rather than merely incomplete.
    const el = await fixture<ALCheckbox>(html`<al-checkbox errorNote="You must accept the terms.">Terms</al-checkbox>`);
    await el.updateComplete;
    expect(inner(el).getAttribute('aria-describedby')).toBeNull();
  });

  it('submits name=value to the owning form while checked, and nothing while unchecked', async () => {
    // al-checkbox is form-associated (ElementInternals), like a native checkbox.
    // It used to declare no `formAssociated`, so its shadow-root <input> was
    // invisible to the form and `name`/`value` were inert.
    const form = await fixture<HTMLFormElement>(html`
      <form><al-checkbox name="terms" value="yes">Terms</al-checkbox></form>
    `);
    const el = form.querySelector('al-checkbox') as ALCheckbox;
    await el.updateComplete;
    expect((el.constructor as any).formAssociated).toBe(true);
    expect(new FormData(form).get('terms'), 'unchecked submits nothing').toBeNull();

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(el.isChecked).toBe(true);
    expect(new FormData(form).get('terms')).toBe('yes');

    await userEvent.click(inner(el));
    await el.updateComplete;
    expect(new FormData(form).get('terms')).toBeNull();
  });

  it('submits "on" when no value is set, mirrors a property-set name, and leaves a disabled box out', async () => {
    const form = await fixture<HTMLFormElement>(html`<form><al-checkbox isChecked>Updates</al-checkbox></form>`);
    const el = form.querySelector('al-checkbox') as ALCheckbox;
    // Frameworks (React via @lit/react) set `name` as a PROPERTY; form
    // association reads the host's name ATTRIBUTE, so the property reflects.
    el.name = 'updates';
    await el.updateComplete;
    expect(el.getAttribute('name')).toBe('updates');
    expect(new FormData(form).get('updates')).toBe('on');

    el.isDisabled = true;
    await el.updateComplete;
    expect(new FormData(form).get('updates'), 'a disabled checkbox is not submitted').toBeNull();
  });

  it('restores the checked state given by the isChecked attribute on form.reset()', async () => {
    const form = await fixture<HTMLFormElement>(html`
      <form>
        <al-checkbox name="a" value="1" isChecked>A</al-checkbox>
        <al-checkbox name="b" value="2">B</al-checkbox>
      </form>
    `);
    const [a, b] = [...form.querySelectorAll('al-checkbox')] as ALCheckbox[];
    await a.updateComplete;
    await b.updateComplete;

    await userEvent.click(inner(a));
    await userEvent.click(inner(b));
    await a.updateComplete;
    await b.updateComplete;
    expect([a.isChecked, b.isChecked]).toEqual([false, true]);

    form.reset();
    await a.updateComplete;
    await b.updateComplete;
    expect([a.isChecked, b.isChecked]).toEqual([true, false]);
    expect(new FormData(form).getAll('a')).toEqual(['1']);
    expect(new FormData(form).getAll('b')).toEqual([]);
  });

  it('does not report a programmatic isChecked change as a user change', async () => {
    const el = await fixture<ALCheckbox>(html`<al-checkbox>Subscribe</al-checkbox>`);
    let fired = 0;
    el.addEventListener('onCheckboxChange', () => fired++);
    el.isChecked = true;
    await el.updateComplete;
    expect(inner(el).checked).toBe(true);
    expect(fired).toBe(0);
  });

  // ---- triage 2026-11-29 (forms lane) -------------------------------------

  it('keeps the danger edge on a checkbox in error whether it is checked, unchecked or indeterminate', async () => {
    // Decision 2026-11-29 #3 (WCAG 1.4.1 / 3.3.1). The checked selector (0,3,0)
    // out-specified `.al-is-error &` (0,2,0), so a CHECKED box in error drew
    // the primary edge and looked valid. Indeterminate + error was already red
    // (equal specificity, error later), so only the checked case changed.
    const danger = await tokenColor('--al-theme-color-border-danger-default');

    const unchecked = await fixture<ALCheckbox>(html`<al-checkbox isError>Accept the terms</al-checkbox>`);
    expect(edge(unchecked), 'unchecked + error').toBe(danger);

    const checked = await fixture<ALCheckbox>(html`<al-checkbox isChecked isError>Accept the terms</al-checkbox>`);
    expect(edge(checked), 'checked + error').toBe(danger);

    const indeterminate = await fixture<ALCheckbox>(html`<al-checkbox isIndeterminate isError>All warehouses</al-checkbox>`);
    expect(edge(indeterminate), 'indeterminate + error').toBe(danger);

    // The usual order in a form: the box is checked, validation flags it later.
    const flaggedLater = await fixture<ALCheckbox>(html`<al-checkbox isChecked>Accept the terms</al-checkbox>`);
    expect(edge(flaggedLater), 'checked and valid').toBe(await tokenColor('--al-theme-color-border-primary-default'));
    flaggedLater.isError = true;
    await flaggedLater.updateComplete;
    expect(edge(flaggedLater), 'checked, then flagged').toBe(danger);
  });
});
