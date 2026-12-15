import { TemplateResult, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import styles from './copy-button.scss';

/** How long the button reports Copied (or Copy failed) before it resets. */
const RESET_MS = 2000;

/**
 * Copies a value to the clipboard: a code snippet, a token name, an element's
 * markup. The button reports the result in its label for two seconds (Copied,
 * or Copy failed when the browser refuses), announces it through a polite
 * status region, and reflects it as `data-copy-state` on the host.
 *
 * With `emphasis="bare"` the slotted content is the button (a token name, an
 * icon tile), so the content itself copies and stays as it is; the result is
 * announced and reflected but not written over it.
 *
 * @summary Copies a value to the clipboard and reports Copied or Copy failed, in its label and to assistive technology.
 *
 * @slot - With `emphasis="bare"`, the content that is the button. Unused otherwise.
 *
 * @fires {CustomEvent<{ value: string }>} onCopyButtonCopy - Fired after the value is written to the clipboard.
 * @fires {CustomEvent<{ value: string; error: unknown }>} onCopyButtonError - Fired when the clipboard write is refused or unavailable.
 */
export class ALCopyButton extends ALElement {
  static el = 'al-copy-button';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  private elementMap = register({
    elements: [[ALButton.el, ALButton]],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));

  private resetTimer?: ReturnType<typeof setTimeout>;

  /** The text written to the clipboard. */
  @property()
  accessor value: string = '';

  /** The button's text at rest. With `emphasis="bare"` the slotted content names the button instead. */
  @property()
  accessor label: string = 'Copy';

  /** The label while the copy is reported, and what the status region announces. */
  @property()
  accessor copiedLabel: string = 'Copied';

  /** The label and announcement when the browser refuses the write. */
  @property()
  accessor failedLabel: string = 'Copy failed';

  /**
   * The button's weight.
   * - **tertiary** (default) a small labelled button, beside a code block
   * - **bare** no chrome: the slotted content is the button
   */
  @property()
  accessor emphasis: 'tertiary' | 'bare' = 'tertiary';

  /** The button's size, as `al-button`'s. */
  @property()
  accessor size: 'sm' | 'md' = 'sm';

  @state()
  private accessor copyState: 'idle' | 'copied' | 'failed' = 'idle';

  /** Write `value` to the clipboard and report the result. Resolves true on success. */
  async copy(): Promise<boolean> {
    clearTimeout(this.resetTimer);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('The Clipboard API is not available here.');
      await navigator.clipboard.writeText(this.value ?? '');
      this.copyState = 'copied';
      this.dispatch({ eventName: 'onCopyButtonCopy', detailObj: { value: this.value ?? '' } });
      return true;
    } catch (error) {
      this.copyState = 'failed';
      this.dispatch({ eventName: 'onCopyButtonError', detailObj: { value: this.value ?? '', error } });
      return false;
    } finally {
      this.resetTimer = setTimeout(() => (this.copyState = 'idle'), RESET_MS);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this.resetTimer);
  }

  protected updated() {
    if (this.copyState === 'idle') delete this.dataset.copyState;
    else this.dataset.copyState = this.copyState;
  }

  render() {
    const message = this.copyState === 'copied' ? this.copiedLabel : this.copyState === 'failed' ? this.failedLabel : '';
    const bare = this.emphasis === 'bare';
    const componentClassNames = this.componentClassNames('al-c-copy-button', { 'al-c-copy-button--bare': bare });
    return html`
      <span class="${componentClassNames}">
        <${this.buttonEl}
          variant=${bare ? 'bare' : 'tertiary'}
          size=${this.size === 'md' ? 'md' : 'sm'}
          @click=${() => this.copy()}
          >${bare ? html`<slot></slot>` : message || this.label}</${this.buttonEl}
        >
        <span class="al-c-copy-button__status" role="status">${message}</span>
      </span>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCopyButton.el) === undefined) {
  customElements.define(ALCopyButton.el, ALCopyButton);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-copy-button': ALCopyButton;
  }
}
