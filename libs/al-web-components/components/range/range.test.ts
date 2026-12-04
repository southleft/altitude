import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './range';
import '../theme/theme';
import type { ALRange } from './range';

const slider = (el: ALRange) => el.shadowRoot!.querySelector('input[type="range"]') as HTMLInputElement;

/** Flat-tree parent: the slot a node is assigned to, its parent element, or its shadow host. */
const flatParent = (n: Element): Element | null =>
  n.assignedSlot ?? n.parentElement ?? (n.parentNode instanceof ShadowRoot ? n.parentNode.host : null);

/** The opacity a node is actually painted at: the product of every opacity on its flat-tree ancestry. */
function effectiveOpacity(n: Element) {
  let o = 1;
  for (let c: Element | null = n; c; c = flatParent(c)) o *= Number(getComputedStyle(c).opacity);
  return o;
}

describe('al-range', () => {
  it('never emits role="range" — it is not a real ARIA role', async () => {
    // The shipped component set role="range" on the input, which overrode the
    // implicit `slider` role and took aria-valuenow/min/max down with it.
    const el = await fixture<ALRange>(html`<al-range label="Volume" min="0" max="10"></al-range>`);
    await el.updateComplete;
    expect(el.shadowRoot!.innerHTML).not.toContain('role="range"');
    expect(slider(el).hasAttribute('role')).toBe(false);
    expect(slider(el).type).toBe('range');
  });

  it('keeps the implicit slider value semantics addressable', async () => {
    const el = await fixture<ALRange>(html`<al-range label="Volume" min="2" max="8" step="2" value="4"></al-range>`);
    await el.updateComplete;
    expect(slider(el).min).toBe('2');
    expect(slider(el).max).toBe('8');
    expect(slider(el).step).toBe('2');
    expect(slider(el).value).toBe('4');
  });

  it('lets the consumer label win instead of shadowing it with aria-label', async () => {
    // range.ts:169-176 — a hardcoded aria-label="range" used to override the
    // real <label for>.
    const el = await fixture<ALRange>(html`<al-range label="Volume"></al-range>`);
    await el.updateComplete;
    expect(slider(el).hasAttribute('aria-label')).toBe(false);

    const label = el.shadowRoot!.querySelector('label.al-c-range__label') as HTMLLabelElement;
    expect(label.htmlFor).toBe(slider(el).id);
    expect(label.htmlFor).toBeTruthy();
  });

  it('still gives the slider a name when there is no label at all', async () => {
    const el = await fixture<ALRange>(html`<al-range></al-range>`);
    await el.updateComplete;
    expect(slider(el).getAttribute('aria-label')).toBe('Range');
  });

  it('submits under the consumer name, not a hardcoded one', async () => {
    const el = await fixture<ALRange>(html`<al-range label="Volume" name="volume"></al-range>`);
    await el.updateComplete;
    expect(slider(el).name).toBe('volume');
    expect(slider(el).name).not.toBe('range');
  });

  it('names both thumbs and both number outputs in dual-range mode', async () => {
    // Two sliders with the same name are indistinguishable to a screen reader.
    const el = await fixture<ALRange>(html`<al-range behavior="range" label="Price" hasOutput min="0" max="100"></al-range>`);
    await el.updateComplete;

    const names = [...el.shadowRoot!.querySelectorAll('input')].map((i) => i.getAttribute('aria-label'));
    expect(names).toEqual(['Price minimum', 'Price maximum', 'Price minimum value', 'Price maximum value']);
    expect(new Set(names).size, 'every control needs a distinct name').toBe(names.length);
  });

  it('falls back to generic thumb names when the dual range has no label', async () => {
    const el = await fixture<ALRange>(html`<al-range behavior="range" min="0" max="100"></al-range>`);
    await el.updateComplete;
    const names = [...el.shadowRoot!.querySelectorAll('input[type="range"]')].map((i) => i.getAttribute('aria-label'));
    expect(names).toEqual(['Minimum', 'Maximum']);
  });

  it('names the single-range number output relative to its label', async () => {
    const el = await fixture<ALRange>(html`<al-range label="Volume" hasOutput></al-range>`);
    await el.updateComplete;
    const output = el.shadowRoot!.querySelector('input.al-c-range__output') as HTMLInputElement;
    expect(output.getAttribute('aria-label')).toBe('Volume value');
  });

  it('describes the slider with its field note', async () => {
    // ariaDescribedBy was never generated, so the field note was tied to the
    // slider only if the consumer invented an id for it.
    const el = await fixture<ALRange>(html`<al-range label="Volume" fieldNote="Applies to every speaker."></al-range>`);
    await el.updateComplete;
    const id = slider(el).getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    expect(el.shadowRoot!.getElementById(id!)!.textContent!.trim()).toBe('Applies to every speaker.');
  });

  it('runs the lower thumb\'s own mouseup handler', async () => {
    // The constructor bound the UPPER handler to `toggleZIndexonLowerRange`, so
    // releasing the lower thumb ran the upper thumb's logic.
    const el = await fixture<ALRange>(html`<al-range behavior="range" min="0" max="100" minSelected="10" maxSelected="50"></al-range>`);
    await el.updateComplete;
    const lower = el.shadowRoot!.querySelector('.al-c-range__input-one') as HTMLInputElement;
    lower.classList.add('al-c-range__input-lower-active-thumb');
    lower.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, composed: true }));
    expect(lower.classList.contains('al-c-range__input-lower-active-thumb')).toBe(false);
  });

  it('reports a settled single value through onRangeDrag', async () => {
    const el = await fixture<ALRange>(html`<al-range label="Volume" value="10"></al-range>`);
    await el.updateComplete;
    const seen: unknown[] = [];
    el.addEventListener('onRangeDrag', (e) => seen.push((e as CustomEvent).detail));
    for (const v of ['20', '30', '40']) {
      slider(el).value = v;
      slider(el).dispatchEvent(new Event('input', { bubbles: true }));
    }
    await new Promise((r) => setTimeout(r, 400));
    expect(seen, 'debounced to one event after the last move').toEqual([{ value: 40 }]);
    expect(el.value).toBe(40);
  });

  // ---- triage 2026-11-29 (forms lane) -------------------------------------

  it('sizes the value bubble and the handle labels from the type role at every density', async () => {
    // Triage 2026-11-29: the readouts read font-size: var(--al-semantic-space-sm)
    // and line-height: var(--al-semantic-space). space-sm is DENSITY-owned, so the
    // number rendered at 4px under density="compact" and 8px under the old "cozy".
    const role = await fixture<HTMLSpanElement>(html`<span style="font: var(--al-semantic-typography-font-weight-regular) var(--al-semantic-typography-body-xs-font-size)/var(--al-semantic-typography-body-xs-line-height) var(--al-semantic-typography-body-xs-font-family)">x</span>`);
    const roleSize = getComputedStyle(role).fontSize;
    const seen = new Map<string, string>();

    for (const density of ['default', 'compact', 'comfortable'] as const) {
      const theme = await fixture<HTMLElement>(html`
        <al-theme density=${density}>
          <al-range label="Volume" hasTooltip value="40"></al-range>
          <al-range label="Price" behavior="range" min="0" max="100" minSelected="20" maxSelected="80"></al-range>
        </al-theme>
      `);
      for (const el of theme.querySelectorAll<ALRange>('al-range')) {
        await el.updateComplete;
        const label = el.shadowRoot!.querySelector('.al-c-range__label')!;
        const labelText = label.getBoundingClientRect().bottom - parseFloat(getComputedStyle(label).paddingBottom);
        const readouts = el.shadowRoot!.querySelectorAll(
          '.al-c-range__tooltip-wrapper, .al-c-range__input-one-label-container, .al-c-range__input-two-label-container'
        );
        expect(readouts.length, `${density} ${el.label}: readouts rendered`).toBeGreaterThan(0);

        for (const r of readouts) {
          const cs = getComputedStyle(r);
          const where = `${density} ${el.label} ${r.className}`;
          expect(cs.fontSize, `${where} font-size`).toBe(roleSize);
          // The line box is density-independent too: one value for every density.
          const line = seen.get(r.className) ?? cs.lineHeight;
          seen.set(r.className, line);
          expect(cs.lineHeight, `${where} line-height`).toBe(line);
          // ...and the bubble, anchored by its bottom edge, stays clear of the label text.
          expect(r.getBoundingClientRect().top, `${where} clears the label`).toBeGreaterThanOrEqual(labelText);
        }
      }
    }
  });

  it('dims a disabled range once: every part ends at the disabled opacity', async () => {
    // Triage 2026-11-29: the root dims to 0.4, and the label (al-label), the
    // number field and its caption (al-input :disabled and `~ *`) and the field
    // note (isDisabled) each dimmed AGAIN inside it, to 0.16. al-input dims each
    // part once; a range now ends at the same 0.4 everywhere.
    const disabled = Number(getComputedStyle(document.documentElement).getPropertyValue('--al-semantic-opacity-disabled'));
    const fieldNoteText = async (el: ALRange) => {
      const note = [...el.shadowRoot!.querySelectorAll('*')].find((n) => n.localName.startsWith('al-field-note')) as
        | (HTMLElement & { updateComplete: Promise<unknown> })
        | undefined;
      expect(note, 'field note rendered').toBeTruthy();
      await note!.updateComplete;
      return note!.shadowRoot!.querySelector('.al-c-field-note')!;
    };

    const single = await fixture<ALRange>(
      html`<al-range label="Volume" hasOutput isDisabled value="40" fieldNote="Applies to every speaker."></al-range>`
    );
    const bubble = await fixture<ALRange>(html`<al-range label="Volume" hasTooltip isDisabled value="40"></al-range>`);
    const dual = await fixture<ALRange>(
      html`<al-range label="Price" behavior="range" hasOutput isDisabled min="0" max="100" minSelected="20" maxSelected="80" fieldNote="Per unit."></al-range>`
    );
    for (const el of [single, bubble, dual]) await el.updateComplete;

    const parts: [string, Element][] = [
      ['single label', single.shadowRoot!.querySelector('.al-c-range__label')!],
      ['single slider', slider(single)],
      ['single number field', single.shadowRoot!.querySelector('input.al-c-range__output')!],
      ['single min text', single.shadowRoot!.querySelector('.al-c-range-prefix-text')!],
      ['single field note', await fieldNoteText(single)],
      ['tooltip bubble', bubble.shadowRoot!.querySelector('.al-c-range__tooltip')!],
      ['dual label', dual.shadowRoot!.querySelector('.al-c-range__label')!],
      ['dual handle label', dual.shadowRoot!.querySelector('.al-c-range__input-one-label')!],
      ['dual number field', dual.shadowRoot!.querySelector('input.al-c-range__output-range-one')!],
      ['dual "Min" caption', dual.shadowRoot!.querySelector('.al-c-range__output-range-one-text')!],
      ['dual field note', await fieldNoteText(dual)],
    ];
    for (const [name, node] of parts) {
      expect(node, `${name} rendered`).toBeTruthy();
      expect(effectiveOpacity(node), name).toBeCloseTo(disabled, 3);
    }
  });
});
