import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './spinner.scss';

/**
 * An indeterminate loading indicator: eight wedges that pulse in turn. Use it
 * while data is being fetched or a slow computation runs and you cannot say
 * how long it will take — a table or chart waiting for its first response, a
 * panel refreshing after a filter change.
 *
 * Layout: the spinner is an overlay. It is absolutely centred on its nearest
 * POSITIONED ancestor (`position: absolute` at 50% / 50%) and its host takes
 * no space in the flow (a zero-height block). Put it inside the region that is
 * loading and give that region `position: relative` (and a height), or it
 * centres on whatever positioned ancestor is further up — possibly the page.
 *
 * Accessibility: it renders a `role="status"` polite live region whose text is
 * `label` (visually hidden), so screen readers can find "Loading". Also set
 * `aria-busy="true"` on the region that is loading, and remove the spinner (and
 * the `aria-busy`) once the content has arrived.
 *
 * Do not use it for: progress you can measure (use `<al-progress>`); a
 * placeholder that previews the layout of content still loading (use
 * `<al-skeleton>`); an empty result (use `<al-empty-state>`).
 *
 * @summary Indeterminate "loading" indicator with a screen-reader status.
 */
export class ALSpinner extends ALElement {
  static el = 'al-spinner';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Light-on-dark colouring (wedges in the light background colour) for a
   * spinner placed on a dark or primary-coloured surface.
   */
  @property({ type: Boolean })
  accessor inverted: boolean;

  /**
   * Renders the small spinner (16px, the `--al-semantic-size-icon` size) instead of
   * the default 24px one (`--al-semantic-size-icon-lg`).
   */
  @property({ type: Boolean })
  accessor small = false;

  /**
   * Text announced by screen readers for the spinner (visually hidden).
   * Defaults to `'Loading'`; say what is loading, e.g. `label="Loading orders"`.
   */
  @property()
  accessor label: string = 'Loading';

  render() {
    const componentClassNames = this.componentClassNames('al-c-spinner', {
      'al-c-spinner--small': this.small === true,
      'al-c-spinner--inverted': this.inverted === true
    });

    return html`
      <div class="${componentClassNames}" role="status" aria-atomic="true" aria-live="polite">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            class="al-c-spinner__path--8"
            d="M11.392,5.4988V0c-2.8598,.1429-5.4556,1.2851-7.4465,3.0851l3.8864,3.8869c.9845-.8171,2.2134-1.3484,3.5601-1.4733Z"
          />
          <path
            class="al-c-spinner__path--7"
            d="M6.9719,7.832L3.0856,3.9451C1.2856,5.936,.1423,8.5318,0,11.3922H5.4992c.1244-1.3468,.6556-2.5757,1.4727-3.5602Z"
          />
          <path
            class="al-c-spinner__path--6"
            d="M5.4991,12.6084H-.0002c.1429,2.8593,1.2856,5.4556,3.0856,7.4465l3.8869-3.8869c-.8171-.984-1.3489-2.2129-1.4733-3.5596h.0001Z"
          />
          <path
            class="al-c-spinner__path--5"
            d="M7.8319,17.028l-3.8864,3.8869c1.9904,1.8,4.5867,2.9427,7.4465,3.0851v-5.4988c-1.3472-.1243-2.5756-.6562-3.5601-1.4732Z"
          />
          <path
            class="al-c-spinner__path--4"
            d="M12.6081,18.5013v5.4988c2.8598-.1429,5.4556-1.2851,7.4471-3.0851l-3.8869-3.8869c-.9846,.8171-2.2135,1.3483-3.5602,1.4732Z"
          />
          <path
            class="al-c-spinner__path--3"
            d="M18.501,12.6084c-.1243,1.3467-.6561,2.5756-1.4732,3.5596l3.8869,3.8869c1.8-1.9909,2.9427-4.5872,3.0856-7.4465h-5.4993Z"
          />
          <path
            class="al-c-spinner__path--2"
            d="M18.501,11.3923h5.4993c-.1429-2.8598-1.2851-5.4562-3.0856-7.4471l-3.8869,3.8869c.8171,.984,1.3489,2.2129,1.4732,3.5602Z"
          />
          <path
            class="al-c-spinner__path--1"
            d="M16.1682,6.9722l3.8863-3.8869C18.0642,1.2853,15.4678,.1426,12.608,.0002V5.499c1.3472,.1244,2.5756,.6562,3.5602,1.4733h0Z"
          />
        </svg>
        <span class="al-u-is-vishidden">${this.label || 'Loading'}</span>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSpinner.el) === undefined) {
  customElements.define(ALSpinner.el, ALSpinner);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-spinner': ALSpinner;
  }
}
