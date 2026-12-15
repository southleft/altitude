import { fixture, html } from '@open-wc/testing-helpers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import './copy-button';
import type { ALCopyButton } from './copy-button';

const status = (el: ALCopyButton) => el.shadowRoot!.querySelector('[role="status"]') as HTMLElement;
const realClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
const stubClipboard = (writeText: (v: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });

describe('al-copy-button', () => {
  afterEach(() => {
    if (realClipboard) Object.defineProperty(navigator, 'clipboard', realClipboard);
    vi.useRealTimers();
  });

  it('writes the value, reports Copied, announces it and fires onCopyButtonCopy', async () => {
    const write = vi.fn(async () => {});
    stubClipboard(write);
    const el = await fixture<ALCopyButton>(html`<al-copy-button value="pnpm add x"></al-copy-button>`);
    const fired = vi.fn();
    el.addEventListener('onCopyButtonCopy', fired);
    expect(await el.copy()).toBe(true);
    await el.updateComplete;
    expect(write).toHaveBeenCalledWith('pnpm add x');
    expect(el.dataset.copyState).toBe('copied');
    expect(status(el).textContent).toBe('Copied');
    expect(fired.mock.calls[0][0].detail.value).toBe('pnpm add x');
  });

  it('reports a refused write and fires onCopyButtonError', async () => {
    stubClipboard(async () => {
      throw new Error('denied');
    });
    const el = await fixture<ALCopyButton>(html`<al-copy-button value="x" failedLabel="Nope"></al-copy-button>`);
    const fired = vi.fn();
    el.addEventListener('onCopyButtonError', fired);
    expect(await el.copy()).toBe(false);
    await el.updateComplete;
    expect(el.dataset.copyState).toBe('failed');
    expect(status(el).textContent).toBe('Nope');
    expect(fired).toHaveBeenCalledTimes(1);
  });

  it('fails cleanly where the Clipboard API is missing', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    const el = await fixture<ALCopyButton>(html`<al-copy-button value="x"></al-copy-button>`);
    expect(await el.copy()).toBe(false);
  });

  it('resets after two seconds, and renders slotted content when bare', async () => {
    stubClipboard(async () => {});
    vi.useFakeTimers();
    const el = await fixture<ALCopyButton>(html`<al-copy-button emphasis="bare" value="x"><span>token</span></al-copy-button>`);
    expect(el.shadowRoot!.querySelector('slot')).not.toBeNull();
    await el.copy();
    vi.advanceTimersByTime(2000);
    await el.updateComplete;
    expect(el.dataset.copyState).toBeUndefined();
  });
});
