import { TemplateResult, nothing, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALCopyButton } from '../copy-button/copy-button';
import { ALKicker } from '../kicker/kicker';
import styles from './code-block.scss';

/**
 * A block of code: an install command, a snippet, a whole page. It renders a
 * real `pre` and `code`, keeps the slotted text's whitespace and scrolls
 * sideways instead of wrapping. A `label` names it in a caption above (the
 * block becomes a `figure`), and `hasCopy` adds a copy button that copies the
 * code as it currently reads, even after a script replaces it.
 *
 * Set `data-al-color-scheme="dark"` on it for a dark block in a light page,
 * as on any element. Use `<al-code>` for a literal inside a sentence.
 *
 * @summary A block of code on a real pre, with an optional caption label and copy button.
 *
 * @slot - The code, as text. Escape `<` and `&` as you would in HTML.
 *
 * @fires {CustomEvent<{ value: string }>} onCopyButtonCopy - From the copy button, after the code is written to the clipboard.
 * @fires {CustomEvent<{ value: string; error: unknown }>} onCopyButtonError - From the copy button, when the write is refused.
 */
export class ALCodeBlock extends ALElement {
  static el = 'al-code-block';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  private elementMap = register({
    elements: [
      [ALCopyButton.el, ALCopyButton],
      [ALKicker.el, ALKicker]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private copyEl = unsafeStatic(this.elementMap.get(ALCopyButton.el));

  private kickerEl = unsafeStatic(this.elementMap.get(ALKicker.el));

  /** A caption above the code: its language or what it is ("Install", "HTML"). */
  @property()
  accessor label: string;

  /** Adds a copy button that copies the code as it currently reads. */
  @property({ type: Boolean })
  accessor hasCopy: boolean;

  /**
   * The size of the code. Unset renders the `md` size.
   * - **md** (default) code-sm with roomy padding, for a page's main snippet
   * - **sm** code-xs with tighter padding, for short snippets in a panel
   */
  @property()
  accessor size: 'sm' | 'md' = 'md';

  /** The code's text, refreshed whenever the slotted content changes. */
  @state()
  private accessor code = '';

  private readCode = () => {
    this.code = this.textContent ?? '';
  };

  connectedCallback() {
    super.connectedCallback();
    this.readCode();
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-code-block', {
      'al-c-code-block--sm': this.size === 'sm'
    });
    const label = this.label ? html`<${this.kickerEl} size="xs">${this.label}</${this.kickerEl}>` : html`<span></span>`;
    const copy = this.hasCopy ? html`<${this.copyEl} value=${this.code}></${this.copyEl}>` : nothing;
    // With a label the head IS the figure's caption (a figcaption must be the
    // figure's own child); without one it is a plain row for the copy button.
    const head = this.label
      ? html`<figcaption class="al-c-code-block__head">${label}${copy}</figcaption>`
      : this.hasCopy
        ? html`<div class="al-c-code-block__head">${label}${copy}</div>`
        : nothing;
    const body = html`<pre class="al-c-code-block__pre"><code><slot @slotchange=${this.readCode}></slot></code></pre>`;
    return (
      this.label
        ? html`<figure class="${componentClassNames}">${head}${body}</figure>`
        : html`<div class="${componentClassNames}">${head}${body}</div>`
    ) as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALCodeBlock.el) === undefined) {
  customElements.define(ALCodeBlock.el, ALCodeBlock);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-code-block': ALCodeBlock;
  }
}
