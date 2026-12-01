import { afterEach, describe, expect, it } from 'vitest';
// The shadow-root prelude every component compiles in (`@use '../../styles/component'`),
// as a CSS string — the rewrite-scss-imports plugin adds `?inline`.
import componentCss from './component.scss';
import '../components/card/card';

/**
 * A stand-in component: the shared prelude plus the host rule most Altitude
 * components declare, in the layer they declare it in. Testing the prelude on
 * its own keeps the assertion about `core/reset.scss`, not about whichever
 * component happens to restate `:host([hidden])` itself.
 */
class HostProbe extends HTMLElement {
  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`${componentCss.toString()}
      @layer al.component {
        :host { display: contents; }
        .box { display: block; block-size: 40px; }
      }`);
    root.adoptedStyleSheets = [sheet];
    root.innerHTML = '<div class="box">content</div>';
  }
}
if (!customElements.get('al-test-host-probe')) customElements.define('al-test-host-probe', HostProbe);

/**
 * Mount inside a wrapper's shadow root. The runner's document loads main.css,
 * whose page-level `[hidden]` rule would hide a host on its own; inside another
 * shadow root no document rule reaches, so only the component's own sheet can.
 */
const wrappers: HTMLElement[] = [];
function mount(tag: string, pageCss = '') {
  const wrapper = document.createElement('div');
  wrappers.push(wrapper);
  const root = wrapper.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${pageCss}</style>`;
  const el = document.createElement(tag);
  root.append(el);
  document.body.append(wrapper);
  return el as HTMLElement;
}

afterEach(() => {
  wrappers.splice(0).forEach((w) => w.remove());
});

const contentHeight = (el: HTMLElement) => el.shadowRoot!.querySelector('.box')!.getBoundingClientRect().height;

describe('component reset: the hidden attribute hides the host', () => {
  it('renders a display:contents host normally without it (control)', () => {
    const el = mount('al-test-host-probe');
    expect(getComputedStyle(el).display).toBe('contents');
    expect(contentHeight(el)).toBe(40);
  });

  it('hides a display:contents host and everything it renders', () => {
    const el = mount('al-test-host-probe');
    el.hidden = true;
    expect(getComputedStyle(el).display).toBe('none');
    expect(contentHeight(el)).toBe(0);
  });

  it('wins over page CSS that sets a display on the host', () => {
    const el = mount('al-test-host-probe', 'al-test-host-probe { display: block; }');
    el.hidden = true;
    expect(getComputedStyle(el).display).toBe('none');
  });

  it('shows the host again when the attribute is removed', () => {
    const el = mount('al-test-host-probe');
    el.hidden = true;
    el.hidden = false;
    expect(getComputedStyle(el).display).toBe('contents');
    expect(contentHeight(el)).toBe(40);
  });

  it('leaves hidden="until-found" to the browser', () => {
    const el = mount('al-test-host-probe');
    el.setAttribute('hidden', 'until-found');
    expect(getComputedStyle(el).display).toBe('contents');
  });

  it('applies to a real component (al-card declares a host display)', async () => {
    const el = mount('al-card');
    await (el as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    expect(getComputedStyle(el).display).not.toBe('none');
    el.hidden = true;
    expect(getComputedStyle(el).display).toBe('none');
  });
});
