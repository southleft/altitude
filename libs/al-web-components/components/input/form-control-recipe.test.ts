import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it } from 'vitest';
import '../input/input';
import '../textarea/textarea';
import '../input-stepper/input-stepper';
import '../select/select';
import '../search/search';
import '../combobox/combobox';
import '../checkbox/checkbox';
import '../radio/radio';

/**
 * The form-control recipe (TOK-15, tokens-dtcg/tier-03-recipe/form-control.json):
 * one slot assigned on :root restyles every text-entry control, because they
 * all wear the generated mixin (through al-input, or directly for the stepper).
 */
const FIELD = '.al-c-input__input, textarea, .al-c-input-stepper__body';

/** The bordered field inside a control, through any nested shadow roots. */
function fieldOf(root: Element): HTMLElement | null {
  const queue: (Element | ShadowRoot)[] = [root];
  while (queue.length) {
    const node = queue.shift()!;
    const scope = node instanceof ShadowRoot ? node : node.shadowRoot;
    if (!scope) continue;
    const hit = scope.querySelector(FIELD) as HTMLElement | null;
    if (hit) return hit;
    queue.push(...scope.querySelectorAll('*'));
  }
  return null;
}

async function controls() {
  const wrap = await fixture<HTMLDivElement>(html`<div>
    <al-input label="Name"></al-input>
    <al-textarea label="Notes"></al-textarea>
    <al-input-stepper label="Count"></al-input-stepper>
    <al-select label="Pick"></al-select>
    <al-search label="Search"></al-search>
    <al-combobox label="Find"></al-combobox>
  </div>`);
  const els = [...wrap.children] as (HTMLElement & { updateComplete?: Promise<unknown> })[];
  await Promise.all(els.map((e) => e.updateComplete));
  await new Promise((r) => requestAnimationFrame(r));
  return els.map((el) => ({ tag: el.localName, field: fieldOf(el) }));
}

describe('form-control recipe', () => {
  afterEach(() => document.documentElement.style.removeProperty('--al-recipe-form-control-border-radius'));

  it('every text-entry control renders a field that wears the recipe', async () => {
    const found = await controls();
    expect(found.filter((c) => !c.field).map((c) => c.tag)).toEqual([]);
  });

  it('one slot assigned on :root restyles all of them', async () => {
    const found = await controls();
    const before = found.map((c) => getComputedStyle(c.field!).borderTopLeftRadius);
    expect(before.every((r) => r !== '13px')).toBe(true);
    document.documentElement.style.setProperty('--al-recipe-form-control-border-radius', '13px');
    const after = found.map((c) => `${c.tag}:${getComputedStyle(c.field!).borderTopLeftRadius}`);
    expect(after).toEqual(found.map((c) => `${c.tag}:13px`));
  });

  it('one selection slot restyles checkbox and radio together', async () => {
    const wrap = await fixture<HTMLDivElement>(html`<div><al-checkbox label="A"></al-checkbox><al-radio label="B"></al-radio></div>`);
    const els = [...wrap.children] as (HTMLElement & { updateComplete?: Promise<unknown> })[];
    await Promise.all(els.map((e) => e.updateComplete));
    const boxes = els.map((el) => el.shadowRoot!.querySelector('.al-c-checkbox__custom-check, .al-c-radio__custom-radio') as HTMLElement);
    expect(boxes.every(Boolean)).toBe(true);
    // The box transitions `all`; read the end state, not the first frame.
    for (const b of boxes) b.style.transition = 'none';
    wrap.style.setProperty('--al-recipe-form-control-selection-box-border-color', 'rgb(255, 0, 0)');
    expect(boxes.map((b) => getComputedStyle(b).borderTopColor)).toEqual(['rgb(255, 0, 0)', 'rgb(255, 0, 0)']);
  });
});
