import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './logo.scss';

/**
 * The product wordmark, drawn as inline SVG and always wrapped in a link.
 *
 * Use it once per surface, in the header or footer, to link back to the home
 * page (`href`, default `/`). Omit `variant` for the Altitude wordmark; set
 * `variant="southleft"` for the Southleft wordmark. Text in the default slot
 * renders as a small tagline under the mark, inside the same link.
 *
 * Do not use it for a decorative illustration or for a third-party brand mark;
 * use an `<img>` with its own `alt` text. It is not an unlinked graphic: the
 * component always renders an `<a href>`.
 *
 * Accessibility: the SVG is `role="img"` named by `label` (default "Altitude"
 * or "Southleft"), which names the link. A slotted tagline is part of the link
 * text too, so the link reads as, for example, "Altitude By Southleft".
 *
 * @summary The Altitude or Southleft wordmark as a home link, with an optional tagline.
 *
 * @slot - Optional tagline text shown under the wordmark, inside the link (it becomes part of the link's accessible name).
 *
 * @cssproperty --al-logo-max-width - Maximum width of the wordmark SVG. Defaults to `fit-content`.
 * @cssproperty --al-logo-max-height - Maximum height of the wordmark SVG; the width follows the aspect ratio. Defaults to `24px`.
 * @cssproperty --al-logo-tagline-margin-inline-start - Inline-start offset of the tagline, which lines it up with the wordmark text after the Altitude mark. Defaults to `28px`; the Southleft wordmark uses 0.
 */
export class ALLogo extends ALElement {
  static el = 'al-logo';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Which brand's wordmark to draw: omit it for the Altitude wordmark, or set `southleft` for the Southleft wordmark.
   */
  @property()
  accessor variant: 'southleft';

  /**
   * The URL the logo links to. Defaults to `/` (the site root); the logo always renders as a link.
   */
  @property()
  accessor href: string = '/';

  /**
   * The accessible name of the wordmark, which also names the link. Defaults to the brand the
   * `variant` draws ("Altitude" or "Southleft").
   *
   * The logo renders an inline `<svg>` inside an `<a>`; an `<svg>` with no
   * `role`/name contributes nothing to name-from-content, so the link was
   * nameless (axe `link-name`). The SVG is therefore `role="img"` with this
   * label as its `aria-label`.
   */
  @property()
  accessor label: string;

  render() {
    const componentClassNames = this.componentClassNames('al-c-logo', {
      'al-c-logo--southleft': this.variant === 'southleft',
    });

    let logoSvg = html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420.57 50" role="img" aria-label=${this.label ?? 'Altitude'}><path d="M42.07,37.94l-21.12-11.1L0,37.74v11.08l20.94-11.17,21.12,11.27v-10.99ZM42.07,11.1L20.94,0,0,10.9v11.08l20.94-11.17,21.12,11.27v-10.99h0Z" fill="var(--al-theme-color-content-primary-default)" stroke-width="0"/><path d="M140.66,40.49h-10.57V8.45c0-4.44,1.06-6.13,3.59-7.82l-.07-.63h-17.68l-.07.63c2.61,1.69,3.59,3.38,3.59,7.82v32.39c0,4.44-.99,6.13-3.59,7.82l.07.63h33.95l2.82-12.82-.56-.28c-3.38,3.03-6.83,4.3-11.48,4.3ZM154.11,0l-2.68,12.18.63.35c3.1-2.54,6.2-4.01,11.27-4.01h3.87v31.97c0,4.58-1.27,6.27-4.23,8.17l.07.63h18.88l.07-.63c-2.89-1.9-4.15-3.59-4.15-8.17V8.52h3.8c5.14,0,8.24,1.48,11.27,4.01l.7-.35-2.75-12.18h-36.77ZM218.07.63l-.07-.63h-17.82l-.07.63c2.68,1.69,3.73,3.38,3.73,7.82v32.39c0,4.44-1.06,6.13-3.73,7.82l.07.63h17.82l.07-.63c-2.68-1.69-3.73-3.38-3.73-7.82V8.45c0-4.44,1.06-6.13,3.73-7.82ZM227.3,0l-2.68,12.18.63.35c3.1-2.54,6.2-4.01,11.27-4.01h3.87v31.97c0,4.58-1.27,6.27-4.23,8.17l.07.63h18.88l.07-.63c-2.89-1.9-4.16-3.59-4.16-8.17V8.52h3.8c5.14,0,8.24,1.48,11.27,4.01l.7-.35-2.75-12.18h-36.77ZM301.81,0l-.07.63c2.54,1.69,3.59,3.38,3.59,7.82v22.11c0,5.7-3.8,9.65-9.37,9.65s-9.44-3.94-9.44-9.65V8.45c0-4.44,1.06-6.13,3.59-7.82l-.07-.63h-17.68l-.07.63c2.61,1.69,3.59,3.38,3.59,7.82v22.82c0,11.13,8.17,18.73,20.14,18.73s19.93-7.61,19.93-18.73V8.45c0-4.44.99-6.13,3.59-7.82l-.07-.63h-17.68ZM348.79,0h-21.13l-.07.63c2.61,1.69,3.59,3.38,3.59,7.82v32.39c0,4.44-.99,6.13-3.59,7.82l.07.63h21.13c14.16,0,24.93-10.63,24.93-24.65S362.95,0,348.79,0ZM348.65,39.93h-6.83V9.37h6.83c8.1,0,14.23,6.55,14.23,15.28s-6.13,15.28-14.23,15.28ZM419.93,36.2c-3.45,3.03-6.83,4.3-11.41,4.3h-12.96v-12.54h9.23c3.38,0,5.14.77,6.9,2.89l.63-.07v-14.3l-.63-.07c-1.76,2.11-3.52,2.96-6.9,2.96h-9.23v-10.56h11.48c4.65,0,8.03,1.2,11.41,4.15l.63-.28L416.27,0h-34.86l-.07.63c2.61,1.69,3.59,3.38,3.59,7.82v32.39c0,4.44-.99,6.13-3.59,7.82l.07.63h36.34l2.82-12.82-.63-.28ZM104.83,41.2L89.62,0h-16.76l-.14.7c3.45,1.69,3.87,4.3,2.61,7.75l-12.26,32.75c-1.55,4.16-2.89,5.77-5,7.46v.63h16.62l.07-.63c-2.13-1.46-2.62-2.87-1.54-6.28l10.74-5.65,10.23,5.38c1.25,3.6.79,5.04-1.46,6.54l.07.63h16.97l.07-.63c-2.11-1.69-3.52-3.31-5-7.46ZM77.57,30.06l6.2-17.6,6.12,17.37-5.94-3.13-6.38,3.35Z" fill="var(--al-theme-color-content-neutral-default)" stroke-width="0"/></svg>`;
    if (this.variant === 'southleft') {
      logoSvg = html`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 475.12 60" role="img" aria-label=${this.label ?? 'Southleft'}><path d="M7.75,57.35c-1.45,0-2.7.56-3.74,2.09L0,35.56l.35-.14c5.33,8.22,13.7,13.22,20.91,13.22,5.26,0,8.72-2.16,8.72-5.78s-4.84-5.57-12.6-8.22C10.04,32,.97,27.96.97,17.24c0-9.58,8.72-17.03,20.9-17.03,6.78,0,9.97,1.88,12.25,1.88,1.32,0,2.21-.42,3.11-1.6l2.63,21.16-.35.14c-3.95-6.68-10.66-10.58-17.58-10.58-5.47,0-9.07,2.5-9.07,5.78,0,3.76,4.78,5.29,9.83,7.31,8.65,2.99,19.45,7.1,19.38,18.38,0,9.95-8.65,17.12-20.21,17.12-6.92,0-11.56-2.44-14.12-2.44h0ZM89.77,30c0-10.93-5.33-18.45-13.15-18.45s-13.08,7.52-13.08,18.45,5.33,18.45,13.08,18.45,13.15-7.52,13.15-18.45ZM51.22,30C51.22,12.18,61.67,0,76.63,0s25.41,12.18,25.41,30-10.45,30-25.41,30-25.4-12.18-25.4-30h0ZM112.9,37.86V7.94c0-3.83-1.66-5.71-4.15-6.82v-.14h20.21v.14c-2.49,1.04-4.15,2.99-4.15,6.82v29.3c0,7.1,4.43,10.93,9.69,10.93s9.69-3.83,9.69-10.93V7.94c0-3.83-1.66-5.71-4.08-6.82v-.14h20.21v.14c-2.5,1.04-4.15,2.99-4.15,6.82v29.93c0,13.44-9.62,22.13-21.67,22.13s-21.6-8.7-21.6-22.13h0ZM213.33,15.87l-.14.07c-3.81-3.48-7.4-4.11-12.53-4.11h-4.71l.07,40.16c0,3.83,1.66,5.71,4.08,6.82v.14h-20.21v-.14c2.49-1.04,4.15-2.99,4.15-6.82V11.83h-4.64c-5.12,0-8.79.69-12.53,4.11l-.14-.07,4.02-14.89h38.48l4.08,14.89h.02ZM271.2,58.82v.14h-20.21v-.14c2.49-1.04,4.15-2.99,4.15-6.82v-16.57l-9.62,5.08-9.55-5.08v16.57c0,3.83,1.66,5.71,4.15,6.82v.14h-20.21v-.14c2.49-1.04,4.15-2.99,4.15-6.82V7.94c0-3.83-1.66-5.71-4.15-6.82v-.14h20.21v.14c-2.49,1.04-4.15,2.99-4.15,6.82v15.24l9.55,5.15,9.55-5.15V7.94c0-3.83-1.66-5.71-4.15-6.82v-.14h20.21v.14c-2.49,1.04-4.15,2.99-4.15,6.82l.07,44.06c0,3.83,1.66,5.78,4.15,6.82ZM321.8,43.99l-4.15,14.97h-37.72v-.14c2.49-1.04,4.15-2.99,4.15-6.82V7.94c0-3.83-1.66-5.71-4.15-6.82v-.14h20.21v.14c-2.49,1.04-4.15,2.99-4.15,6.82v40.16h13.08c4.91,0,8.79-.56,12.53-4.25l.21.14h0ZM371.91,44.06l-3.95,14.9h-40.63v-.14c2.49-1.04,4.15-2.99,4.15-6.82V7.94c0-3.83-1.66-5.71-4.15-6.82v-.14h39.73l3.74,14.97-.14.14c-3.74-3.55-7.34-4.32-12.46-4.32h-14.74v12.25h11.77c3.95,0,5.82-1.74,6.99-4.32h.14v19.42h-.14c-1.18-2.57-3.05-4.32-6.99-4.32h-11.77v13.22h15.64c5.12,0,8.79-.77,12.53-4.25l.28.28h0ZM395.1,24.57h11.77c3.95,0,5.88-1.74,6.99-4.32h.14v19.42h-.14c-1.17-2.57-3.04-4.32-6.99-4.32h-11.77v16.63c0,3.83,1.66,5.71,4.15,6.82v.14h-20.21v-.14c2.49-1.04,4.15-2.99,4.15-6.82V7.94c0-3.83-1.66-5.71-4.15-6.82v-.14h39.32l3.8,14.97-.28.14c-3.6-3.55-7.27-4.32-12.46-4.32h-14.33v12.81h0ZM475.12,15.87l-.14.07c-3.81-3.48-7.41-4.11-12.53-4.11h-4.78l.07,40.16c0,3.83,1.66,5.71,4.15,6.82v.14h-20.21v-.14c2.49-1.04,4.15-2.99,4.15-6.82V11.83h-4.71c-5.12,0-8.79.69-12.52,4.11l-.14-.07,4.02-14.89h38.49s4.15,14.89,4.15,14.89Z" fill="var(--al-theme-color-content-neutral-default)" stroke-width="0"/></svg>`;
    }

    return html`
      <a class="${componentClassNames}" href="${this.href}">
        ${logoSvg}
        <div class="al-c-logo__tagline"><slot></slot></div>
      </a>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALLogo.el) === undefined) {
  customElements.define(ALLogo.el, ALLogo);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-logo': ALLogo;
  }
}