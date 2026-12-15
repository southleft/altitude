import { PropertyValues, TemplateResult, unsafeCSS, html } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './text-block.scss';

/**
 * A container for long-form body copy: CMS output, article text, legal copy,
 * release notes. Slot ordinary HTML (`<p>`, `<h1>`-`<h6>`, `<ul>`, `<ol>`, `<a>`,
 * `<blockquote>`) and the component sets the type, the heading scale and the
 * vertical rhythm, so rich text renders on-system without any classes.
 *
 * It styles its DIRECT children only (`::slotted()` cannot reach deeper): a
 * heading wrapped in a `<div>` keeps the page's default styling. Set
 * `isRich` for rendered Markdown or CMS output, where lists, inline code,
 * code blocks, tables, rules and nested links sit inside other elements. Children stack
 * in one column with a `--al-semantic-space` gap, and each child is only as wide
 * as its content (up to the block's width). Body text is body-md; use
 * `--al-text-block-font` for lead copy.
 *
 * Do not use it for a single heading (use `<al-heading>`), for a short label or
 * one-line caption (plain text or a typography utility class), or to lay out
 * components (use `<al-layout>`). It owns no arrangement beyond the text
 * column.
 *
 * @summary Body-copy container that styles slotted headings, paragraphs, lists, links and quotes.
 *
 * @slot - The text content: paragraphs, headings, lists, links and blockquotes as direct children.
 *
 * @cssproperty --al-text-block-font - The block's base typography, as a `font` shorthand. Defaults to body-md. Needed because that default compiles to a `font` shorthand, which resets `font-size`/`line-height` and so cannot be overridden by inheritance from the host — build it from a type role (e.g. `var(--al-semantic-typography-font-weight-regular) var(--al-semantic-typography-body-lg-font-size)/var(--al-semantic-typography-body-lg-line-height) var(--al-semantic-typography-body-lg-font-family)`) to set lead copy.
 */
/** The component's stylesheet, adopted into a rich block's root once per root. */
let richSheet: CSSStyleSheet | undefined;

export class ALTextBlock extends ALElement {
  static el = 'al-text-block';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Caps the line length of the text. `sm` limits the block to
   * `--al-semantic-size-max-width-sm` (600px); leave it unset for the full
   * width of the container.
   */
  @property()
  accessor maxWidth: 'sm';

  /**
   * Styles nested markup too: list items, inline code, code blocks, tables,
   * horizontal rules and links inside paragraphs, the shape of rendered
   * Markdown. The element adopts its stylesheet into the document (or the
   * shadow root it sits in) so the rules reach past its direct children, and
   * each element's look is a generated `--al-component-text-block-rich-*` hook.
   */
  @property({ type: Boolean })
  accessor isRich: boolean;

  connectedCallback() {
    super.connectedCallback();
    this.adoptRichSheet();
  }

  protected updated(changed: PropertyValues) {
    super.updated?.(changed);
    if (changed.has('isRich')) {
      this.classList.toggle('al-c-text-block--rich', Boolean(this.isRich));
      this.adoptRichSheet();
    }
  }

  /** Adopt the rich rules into this block's root, once per root. */
  private adoptRichSheet() {
    if (!this.isRich || typeof CSSStyleSheet === 'undefined') return;
    const root = this.getRootNode() as Document | ShadowRoot;
    if (!('adoptedStyleSheets' in root)) return;
    if (!richSheet) {
      richSheet = new CSSStyleSheet();
      richSheet.replaceSync(styles.toString());
    }
    if (!root.adoptedStyleSheets.includes(richSheet)) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, richSheet];
    }
  }

  render() {
    const componentClassName = this.componentClassNames('al-c-text-block', {
      'al-c-text-block--max-width-sm': this.maxWidth === 'sm'
    });

    return html`
      <div class="${componentClassName}">
        <slot></slot>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALTextBlock.el) === undefined) {
  customElements.define(ALTextBlock.el, ALTextBlock);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-text-block': ALTextBlock;
  }
}
