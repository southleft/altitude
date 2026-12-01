import {fixture,html,waitUntil} from '@open-wc/testing-helpers';
import {describe,it,expect} from 'vitest';
import './toggle-button';
import '../popover/popover';
import type {ALToggleButton} from './toggle-button';

describe('toggle button keyboard contract',()=>{
 it('uses compact spacing for short content after its first layout',async()=>{
  const el=await fixture<ALToggleButton>(html`<al-toggle-button label="Add item">+</al-toggle-button>`);
  await waitUntil(()=>el.isSmall===true);
  await el.updateComplete;
  expect(el.shadowRoot!.querySelector('.al-c-toggle-button--small')).not.toBeNull();
  expect(el.shadowRoot!.querySelector('[role="button"]')!.getAttribute('aria-label')).toBe('Add item');
 });
 it('announces its role and pressed state and uses Space like a click',async()=>{
  const el=await fixture<ALToggleButton>(html`<al-toggle-button variant="background" hasToggle>Toggle</al-toggle-button>`);
  await el.updateComplete;
  const control=el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
  expect(control.getAttribute('aria-pressed')).toBe('false');
  const space=new KeyboardEvent('keydown',{code:'Space',bubbles:true,composed:true,cancelable:true});
  control.dispatchEvent(space);await el.updateComplete;
  expect(space.defaultPrevented).toBe(true);
  expect(control.getAttribute('aria-pressed')).toBe('true');
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',bubbles:true,composed:true}));
  await el.updateComplete;
  expect(control.getAttribute('aria-pressed')).toBe('false');
 });
 it('leaves a slotted input keyboard event alone',async()=>{
  const el=await fixture<ALToggleButton>(html`<al-toggle-button><input aria-label="Filter"></al-toggle-button>`);
  await el.updateComplete;
  const input=el.querySelector('input')!;
  const event=new KeyboardEvent('keydown',{code:'Space',bubbles:true,composed:true,cancelable:true});
  input.dispatchEvent(event);await el.updateComplete;
  expect(event.defaultPrevented).toBe(false);expect(Boolean(el.isSelected)).toBe(false);
 });
 it('preserves select-only activation, and Escape leaves a plain selection alone',async()=>{
  // Escape used to clear ANY selected toggle button. It now clears only one
  // that controls a popup (see the popover tests below): a plain toggle
  // button is a segment or a filter, and Escape is not how either is undone.
  const el=await fixture<ALToggleButton>(html`<al-toggle-button>Choose view</al-toggle-button>`);
  await el.updateComplete;
  const control=el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
  control.click();await el.updateComplete;
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(true);
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(true);
 });
 it('ignores held-key repeats, and an outside click leaves a plain selection alone',async()=>{
  // The segmented gap: every toggle button used to deselect on ANY outside
  // mousedown, so a row of them could not hold a chart range.
  const el=await fixture<ALToggleButton>(html`<al-toggle-button hasToggle>Toggle</al-toggle-button>`);
  await el.updateComplete;
  const control=el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
  control.click();await el.updateComplete;
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Space',repeat:true,bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(true);
  document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(true);
  control.click();await el.updateComplete;
  expect(el.isSelected,'hasToggle: a second activation deselects').toBe(false);
 });
 it('holds a single selection across a segmented row owned by the page',async()=>{
  const row=await fixture<HTMLDivElement>(html`<div role="group" aria-label="Chart range">
   <al-toggle-button isSelected>1D</al-toggle-button><al-toggle-button>1W</al-toggle-button><al-toggle-button>1M</al-toggle-button>
  </div>`);
  const buttons=[...row.querySelectorAll('al-toggle-button')] as ALToggleButton[];
  row.addEventListener('onToggleButtonSelect',(e)=>{for(const b of buttons)b.isSelected=b===(e as CustomEvent).detail.item;});
  await Promise.all(buttons.map((b)=>b.updateComplete));
  buttons[1].shadowRoot!.querySelector<HTMLElement>('[role="button"]')!.click();
  await Promise.all(buttons.map((b)=>b.updateComplete));
  expect(buttons.map((b)=>b.isSelected)).toEqual([false,true,false]);
  document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,composed:true}));
  buttons[1].shadowRoot!.querySelector<HTMLElement>('[role="button"]')!.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true,composed:true}));
  await Promise.all(buttons.map((b)=>b.updateComplete));
  expect(buttons.map((b)=>b.isSelected),'the range survives an outside click and Escape').toEqual([false,true,false]);
  expect(buttons.map((b)=>b.shadowRoot!.querySelector('[role="button"]')!.getAttribute('aria-pressed'))).toEqual(['false','true','false']);
 });
 it('still deselects on an outside click when it hosts a popover',async()=>{
  const el=await fixture<ALToggleButton>(html`<al-toggle-button><al-popover><span slot="trigger">Details</span>Information</al-popover></al-toggle-button>`);
  await el.updateComplete;
  const control=el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(true);
  document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(false);
 });
 it('still deselects on an outside click and Escape when it is an al-popover trigger',async()=>{
  // The header pattern in every example app: <al-popover><al-toggle-button slot="trigger">.
  const popover=await fixture<HTMLElement>(html`<al-popover><al-toggle-button slot="trigger" label="Help">?</al-toggle-button>Help content</al-popover>`);
  const el=popover.querySelector('al-toggle-button') as ALToggleButton;
  await el.updateComplete;
  const control=el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
  control.click();await el.updateComplete;expect(el.isSelected).toBe(true);
  document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(false);
  control.click();await el.updateComplete;expect(el.isSelected).toBe(true);
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true,composed:true}));
  await el.updateComplete;expect(el.isSelected).toBe(false);expect(el.shadowRoot!.activeElement).toBe(control);
 });
 it('reads isSelected="false" as not selected',async()=>{
  const el=await fixture<ALToggleButton>(html`<al-toggle-button isSelected="false">Grid</al-toggle-button>`);
  await el.updateComplete;
  expect(el.isSelected).toBe(false);
  expect(el.shadowRoot!.querySelector('[role="button"]')!.getAttribute('aria-pressed')).toBe('false');
 });
 it('opens and dismisses its slotted popover from the keyboard',async()=>{
  const el=await fixture<ALToggleButton>(html`<al-toggle-button><al-popover><span slot="trigger">Details</span>Information</al-popover></al-toggle-button>`);
  await el.updateComplete;
  const control=el.shadowRoot!.querySelector<HTMLElement>('[role="button"]')!;
  const popover=el.querySelector('al-popover')!;
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Enter',bubbles:true,composed:true}));
  await el.updateComplete;expect(popover.isActive).toBe(true);
  control.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',bubbles:true,composed:true}));
  await el.updateComplete;expect(popover.isActive).toBe(false);expect(el.isSelected).toBe(false);
 });
});
