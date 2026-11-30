import { fixture, html } from '@open-wc/testing-helpers';
import { userEvent } from '@vitest/browser/context';
import { describe, expect, it } from 'vitest';
import { ALChip } from './chip';
import chipSource from './chip.ts?raw';

const button = (el: ALChip) => el.shadowRoot!.querySelector('button.al-c-chip') as HTMLButtonElement;
const closeIcon = (el: ALChip) => el.shadowRoot!.querySelector('.al-c-chip__close') as HTMLElement;

/**
 * The `@cssproperty` tags of the class JSDoc, each with the default it states. The CEM serves
 * these lines to AI clients as the chip's theming API, so a wrong default there is a wrong
 * answer. The stated default is the first code span right after "Defaults to"; a bare `--al-*`
 * name stands for `var(--al-*)`. A tag may wrap onto continuation lines.
 */
const documentedHooks = () => {
  const end = chipSource.indexOf('export class ALChip');
  const block = chipSource.slice(chipSource.lastIndexOf('/**', end) + 3, chipSource.lastIndexOf('*/', end));
  const tags: string[] = [];
  let open = false;
  for (const line of block.split('\n').map((l) => l.replace(/^\s*\*? ?/, '').trim())) {
    if (line.startsWith('@')) {
      tags.push(line);
      open = true;
    } else if (!line) {
      open = false;
    } else if (open) {
      tags[tags.length - 1] += ` ${line}`;
    }
  }
  return tags.flatMap((tag) => {
    const hook = /^@cssprop(?:erty)?\s+(--[\w-]+)\s+-\s+(.*)$/.exec(tag);
    if (!hook) return [];
    const stated = /Defaults to `([^`]+)`/.exec(hook[2])?.[1].trim();
    return [{ name: hook[1], value: stated?.startsWith('--') ? `var(${stated})` : stated }];
  });
};

/** The `--al-chip-*` hooks the compiled stylesheet actually reads. */
const hooksTheStylesheetReads = () =>
  [...new Set(Array.from(ALChip.styles.cssText.matchAll(/var\(\s*(--al-chip-[\w-]+)/g), (m) => m[1]))].sort();

/** Every computed property an `--al-chip-*` hook feeds, read off the chip's button. */
const HOOKED_PROPERTIES = [
  'background-color',
  'color',
  ...['top', 'right', 'bottom', 'left'].flatMap((side) => [
    `border-${side}-width`,
    `border-${side}-style`,
    `border-${side}-color`,
    `padding-${side}`
  ]),
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'row-gap',
  'column-gap',
  'min-height',
  'font-family',
  'cursor'
];
const box = (el: ALChip): Record<string, string> => {
  const style = getComputedStyle(button(el));
  return Object.fromEntries(HOOKED_PROPERTIES.map((property) => [property, style.getPropertyValue(property)]));
};

describe('al-chip', () => {
  it('dismisses when the close icon is clicked', async () => {
    // Ported from chip.stories.ts WithIconDismissible.
    const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
    await el.updateComplete;
    expect(closeIcon(el), 'isDismissible must render a close affordance').not.toBeNull();

    await userEvent.click(closeIcon(el));
    await el.updateComplete;
    expect(el.isDismissed).toBe(true);
  });

  it('mirrors the dismissed state onto the HOST class list, not only the shadow root', async () => {
    // The host's `al-is-dismissed` class is what consumer CSS selects on to
    // reflow the remaining chips. It is the only state this component publishes
    // outside its own shadow root, so a shadow-root-only assertion would miss it
    // disappearing.
    const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
    await el.updateComplete;
    expect(el.classList.contains('al-is-dismissed')).toBe(false);

    el.close();
    await el.updateComplete;
    expect(el.classList.contains('al-is-dismissed')).toBe(true);
    expect(button(el).className).toContain('al-is-dismissed');
  });

  it('dismisses on Escape while focused', async () => {
    const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
    await el.updateComplete;
    button(el).focus();

    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(el.isDismissed).toBe(true);
  });

  it('ignores Escape when the chip is not dismissible', async () => {
    // chip.ts:92-95 gates the Escape handler on `isDismissible`. Without the
    // gate a decorative chip would silently vanish under a stray Escape — and
    // the story only ever exercised the dismissible case.
    const el = await fixture<ALChip>(html`<al-chip>Static</al-chip>`);
    await el.updateComplete;
    button(el).focus();

    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(el.isDismissed).toBeFalsy();
    expect(el.classList.contains('al-is-dismissed')).toBe(false);
  });

  it('renders no close affordance unless isDismissible is set', async () => {
    const el = await fixture<ALChip>(html`<al-chip>Static</al-chip>`);
    await el.updateComplete;
    expect(closeIcon(el)).toBeNull();
  });

  it('emits onChipClose exactly once per dismissal path', async () => {
    const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
    await el.updateComplete;
    let fired = 0;
    el.addEventListener('onChipClose', () => fired++);

    await userEvent.click(closeIcon(el));
    await el.updateComplete;
    expect(fired).toBe(1);
  });

  it('removes the host class again when the chip is shown again', async () => {
    // close() used to ADD the host class and nothing ever removed it, so a chip
    // brought back with `isDismissed = false` stayed hidden to consumer CSS.
    const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
    el.close();
    await el.updateComplete;
    expect(el.classList.contains('al-is-dismissed')).toBe(true);

    el.isDismissed = false;
    await el.updateComplete;
    expect(el.classList.contains('al-is-dismissed')).toBe(false);
    expect(button(el).className).not.toContain('al-is-dismissed');
  });

  it('dismisses on Delete and Backspace as well as Escape', async () => {
    for (const key of ['{Delete}', '{Backspace}']) {
      const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
      await el.updateComplete;
      let fired = 0;
      el.addEventListener('onChipClose', () => fired++);
      button(el).focus();

      await userEvent.keyboard(key);
      await el.updateComplete;
      expect(el.isDismissed, key).toBe(true);
      expect(fired, key).toBe(1);
    }
  });

  it('renders no stray text when isDismissible is explicitly false', async () => {
    // `${this.isDismissible && html`...`}` rendered the literal text "false"
    // inside the chip when a framework passed isDismissible={false}.
    const el = await fixture<ALChip>(html`<al-chip .isDismissible=${false}>Static</al-chip>`);
    await el.updateComplete;
    expect(button(el).textContent!.trim()).toBe('');
    expect(closeIcon(el)).toBeNull();
  });

  it('renders the close affordance as the canonical <al-icon name="x">', async () => {
    const el = await fixture<ALChip>(html`<al-chip isDismissible>Filter</al-chip>`);
    await el.updateComplete;
    expect(closeIcon(el).localName).toBe('al-icon');
    expect(closeIcon(el).getAttribute('name')).toBe('x');
  });
});

describe('al-chip --al-chip-* hooks', () => {
  it('documents exactly the hooks its stylesheet reads, each with a stated default', () => {
    // --al-chip-height was read by chip.scss and documented nowhere, so the CEM did not offer it.
    const hooks = documentedHooks();
    expect(
      hooks.map((hook) => hook.name).sort(),
      'the @cssproperty tags vs. the --al-chip-* hooks chip.scss reads'
    ).toEqual(hooksTheStylesheetReads());
    expect(
      hooks.filter((hook) => !hook.value).map((hook) => hook.name),
      'hooks whose description has no "Defaults to `<css value>`"'
    ).toEqual([]);
  });

  it('renders each documented default exactly as the unset hook does', async () => {
    // Setting a hook to the default its doc states must change nothing. The old docs stated
    // defaults chip.scss never used: a grey fill, a weak label, no border, a 4px radius, and
    // bare token names ("space-xxs space-sm") that are not CSS at all.
    const hooks = documentedHooks();
    expect(hooks.length, 'parsed no @cssproperty tags').toBeGreaterThan(0);
    const el = await fixture<ALChip>(html`<al-chip>Filter</al-chip>`);
    const resting = box(el);
    expect(resting['border-top-style'], 'the theme tokens must resolve, or every hook would compare equal').toBe(
      'solid'
    );

    const wrong: string[] = [];
    for (const { name, value } of hooks) {
      el.style.setProperty(name, value ?? '');
      const now = box(el);
      const changed = HOOKED_PROPERTIES.filter((property) => now[property] !== resting[property]);
      if (changed.length) wrong.push(`${name}: ${value} changes ${changed.join(', ')}`);
      el.style.removeProperty(name);
    }
    expect(wrong, 'documented defaults that do not render as the stylesheet default').toEqual([]);
  });

  it('keeps the theme radius under type="squared" whatever --al-chip-border-radius says, as documented', async () => {
    const plain = await fixture<ALChip>(html`<al-chip type="squared">Filter</al-chip>`);
    const hooked = await fixture<ALChip>(
      html`<al-chip type="squared" style="--al-chip-border-radius: 13px">Filter</al-chip>`
    );
    const radius = (el: ALChip) => getComputedStyle(button(el)).borderTopLeftRadius;
    expect(radius(hooked)).toBe(radius(plain));
    expect(radius(hooked)).not.toBe('13px');
  });
});
