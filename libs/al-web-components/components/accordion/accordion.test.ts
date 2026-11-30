import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './accordion';
import '../accordion-panel/accordion-panel';
import type { ALAccordion } from './accordion';
import type { ALAccordionPanel } from '../accordion-panel/accordion-panel';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const panelsOf = (el: ALAccordion) => [...el.querySelectorAll(':scope > al-accordion-panel')] as ALAccordionPanel[];
const headerButton = (panel: ALAccordionPanel) => panel.shadowRoot!.querySelector('button') as HTMLButtonElement;

async function accordion(attrs: { expandAll?: boolean; expandOneOnly?: boolean } = {}) {
  const el = await fixture<ALAccordion>(html`
    <al-accordion ?expandAll=${attrs.expandAll} ?expandOneOnly=${attrs.expandOneOnly}>
      <al-accordion-panel><span slot="header">One</span><p>1</p></al-accordion-panel>
      <al-accordion-panel><span slot="header">Two</span><p>2</p></al-accordion-panel>
      <al-accordion-panel isDisabled><span slot="header">Three</span><p>3</p></al-accordion-panel>
    </al-accordion>
  `);
  await el.updateComplete;
  await Promise.all(panelsOf(el).map((p) => p.updateComplete));
  return el;
}

describe('al-accordion', () => {
  it('numbers its panels and marks only the last one', async () => {
    const el = await accordion();
    const panels = panelsOf(el);
    expect(panels.map((p) => p.idx)).toEqual([0, 1, 2]);
    expect(panels.map((p) => !!p.isLast)).toEqual([false, false, true]);
  });

  it('re-marks the last panel when a panel is added after mount', async () => {
    const el = await accordion();
    const added = document.createElement('al-accordion-panel') as ALAccordionPanel;
    added.innerHTML = '<span slot="header">Four</span><p>4</p>';
    el.append(added);
    await tick(20);
    const panels = panelsOf(el);
    expect(panels.map((p) => !!p.isLast)).toEqual([false, false, false, true]);
    expect(added.idx).toBe(3);
  });

  it('expandAll opens every enabled panel and leaves a disabled one closed', async () => {
    const el = await accordion({ expandAll: true });
    expect(panelsOf(el).map((p) => !!p.isActive)).toEqual([true, true, false]);
  });

  it('applies expandAll when it changes after the first render, and closes them again on true -> false', async () => {
    const el = await accordion();
    expect(panelsOf(el).some((p) => p.isActive)).toBe(false);

    el.expandAll = true;
    await el.updateComplete;
    expect(panelsOf(el).map((p) => !!p.isActive)).toEqual([true, true, false]);

    el.expandAll = false;
    await el.updateComplete;
    expect(panelsOf(el).some((p) => p.isActive)).toBe(false);
  });

  it('expandOneOnly closes the open sibling through close(), so it fires onAccordionPanelClose', async () => {
    // Siblings used to be closed by assigning isActive = false: they changed
    // state silently and a listener tracking open panels fell out of step.
    const el = await accordion({ expandOneOnly: true });
    const [one, two] = panelsOf(el);
    const closed: number[] = [];
    el.addEventListener('onAccordionPanelClose', (e) => closed.push((e as CustomEvent).detail.index));

    headerButton(one).click();
    await one.updateComplete;
    expect(one.isActive).toBe(true);

    headerButton(two).click();
    await two.updateComplete;
    await one.updateComplete;
    expect(two.isActive).toBe(true);
    expect(one.isActive).toBe(false);
    expect(closed).toEqual([0]);
  });

  it('does not close siblings when a click lands inside an open panel body', async () => {
    // The old per-panel `click` listener ran expandOneOnly for ANY click inside
    // a panel, body content included.
    const el = await accordion({ expandOneOnly: true });
    const [one, two] = panelsOf(el);
    one.isActive = true;
    two.isActive = true;
    await one.updateComplete;
    (two.querySelector('p') as HTMLElement).click();
    await tick();
    expect(one.isActive).toBe(true);
    expect(two.isActive).toBe(true);
  });

  it('leaves the panels of a nested accordion out of its own expandOneOnly', async () => {
    const outer = await fixture<ALAccordion>(html`
      <al-accordion expandOneOnly>
        <al-accordion-panel isActive>
          <span slot="header">Outer</span>
          <al-accordion>
            <al-accordion-panel><span slot="header">Inner</span><p>x</p></al-accordion-panel>
          </al-accordion>
        </al-accordion-panel>
      </al-accordion>
    `);
    await outer.updateComplete;
    const outerPanel = outer.querySelector('al-accordion-panel') as ALAccordionPanel;
    const innerPanel = outerPanel.querySelector('al-accordion-panel') as ALAccordionPanel;
    await innerPanel.updateComplete;
    innerPanel.open();
    await tick();
    expect(outerPanel.isActive, 'opening an inner panel must not close the outer one').toBe(true);
  });
});
