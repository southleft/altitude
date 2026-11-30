import { TemplateResult, unsafeCSS } from 'lit';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALPopover } from '../popover/popover';
import { ALButton } from '../button/button';
import { ALMenu } from '../menu/menu';
import { ALMenuItem } from '../menu-item/menu-item';
import { ALIconSettings } from '../icon/icons/settings';
import styles from './theme-switcher.scss';
// T4.5 — legacy stylesheet imports retained for the DEPRECATED global-swap
// fallback (removal target 3.0.0; see MIGRATION.md § "Legacy fallback").
// Reachable only when the switcher finds no <al-theme> ancestor.
// `apps/web-components/index.html` is the remaining in-repo consumer.
import tokensAltitudeDark from '../../styles/dist/scss/brand/tokens-altitude-dark.scss';
import tokensAltitudeLight from '../../styles/dist/scss/brand/tokens-altitude-light.scss';
import tokensSouthleft from '../../styles/dist/scss/brand/tokens-southleft-dark.scss';

/**
 * T4.5 — data-driven brand list. Adding a brand here is a config edit; the
 * component code does not change.
 *
 * Each entry maps a brand+mode tuple to (a) the legacy CSS token blob (for
 * `dual` fallback) and (b) the attributes to set on the nearest
 * `<al-theme>` host (for scoped consumers).
 */
type ThemeKey =
  | 'dark'
  | 'light'
  | 'southleft';

interface BrandEntry {
  key: ThemeKey;
  label: string;
  legacyTokens: string;
  /** Attributes to set on the nearest `<al-theme>` ancestor. */
  themeAttrs: {
    brand: string;
    mode: 'light' | 'dark';
  };
  /** Optional logo identifier for analytics / brand mark. */
  logo?: string;
}

const BRANDS: BrandEntry[] = [
  { key: 'dark', label: 'Theme: Dark', legacyTokens: tokensAltitudeDark, themeAttrs: { brand: 'altitude', mode: 'dark' } },
  { key: 'light', label: 'Theme: Light', legacyTokens: tokensAltitudeLight, themeAttrs: { brand: 'altitude', mode: 'light' } },
  { key: 'southleft', label: 'Brand: Southleft', legacyTokens: tokensSouthleft, themeAttrs: { brand: 'southleft', mode: 'dark' }, logo: 'southleft' },
];

/**
 * A "Settings" menu (a gear icon button that opens a popover menu) that
 * switches the colour MODE of the page or of the enclosing `<al-theme>`. It
 * offers three fixed entries: "Theme: Dark", "Theme: Light" and
 * "Brand: Southleft".
 *
 * What a choice does:
 *
 * - Inside an `<al-theme>` (the scoped path): it sets `mode` on the nearest
 *   ancestor whose tag is exactly `al-theme`, and nothing else on the page.
 *   It also writes a `brand` attribute there, which nothing reads any more
 *   (the brand axis was removed in 2.x), so "Brand: Southleft" only switches
 *   the subtree to dark. It cannot change the design system: that is the
 *   `project/<id>.css` stylesheet the page loads.
 * - With no `<al-theme>` ancestor (DEPRECATED, removal target 3.0.0): it
 *   replaces a document-level `<style id="al-tokens-sheet">` with a
 *   precompiled token sheet for the chosen entry, unless `scopedOnly` is set.
 *
 * The ancestor lookup matches the plain `al-theme` tag only. Under versioned
 * registration (`al-theme-2-0-0`, which the React wrappers use), it finds no
 * host and takes the deprecated global path.
 *
 * Use it for a quick light/dark toggle in a demo, prototype or internal tool.
 * Do not use it as a product theme picker: the entries, their English labels
 * and the trigger's accessible name ("Settings") are fixed. Build that from
 * `<al-popover>` + `<al-menu>` and set `mode` on your own `<al-theme>`.
 *
 * @summary Settings menu that switches the enclosing `<al-theme>` between light and dark mode.
 *
 * @fires {CustomEvent<{ currentTheme: 'dark' | 'light' | 'southleft'; currentLogo: string | undefined; scoped: boolean }>} onThemeSwitcherChange - Fired after an entry is applied. `currentTheme` is the entry key, `currentLogo` is `'southleft'` for the Southleft entry and otherwise undefined, and `scoped` is `true` when an ancestor `<al-theme>` was updated, `false` when the deprecated global swap was used (or suppressed by `scopedOnly`).
 */
export class ALThemeSwitcher extends ALElement {
  static el = 'al-theme-switcher';

  /**
   * When true, a choice made with no `<al-theme>` ancestor does nothing to the
   * page instead of swapping the deprecated global token sheet (the event
   * still fires, with `scoped: false`). A plain JavaScript property: there is
   * no attribute, so set it from script (`el.scopedOnly = true`).
   *
   * @deprecated The swap it disables is itself deprecated (removal target
   * 3.0.0). Wrapping content in `<al-theme>` makes both this flag and the swap
   * irrelevant: the scoped path is taken automatically, and it moves `mode`
   * (the `brand` attribute it also writes is no longer read by anything).
   * See MIGRATION.md § "Legacy fallback".
   */
  scopedOnly = false;

  private elementMap = register({
    elements: [
      [ALPopover.el, ALPopover],
      [ALButton.el, ALButton],
      [ALMenu.el, ALMenu],
      [ALMenuItem.el, ALMenuItem],
      [ALIconSettings.el, ALIconSettings],
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private popoverEl = unsafeStatic(this.elementMap.get(ALPopover.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private menuEl = unsafeStatic(this.elementMap.get(ALMenu.el));
  private menuItemEl = unsafeStatic(this.elementMap.get(ALMenuItem.el));
  private iconSettingsEl = unsafeStatic(this.elementMap.get(ALIconSettings.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  // `key` spells out the union (it is `ThemeKey`) so the manifest shows the
  // legal keys rather than an opaque alias name.
  /**
   * Apply one of the menu's entries, exactly as clicking it does.
   *
   *   1. If an ancestor `<al-theme>` exists (exact tag), set its `mode`
   *      attribute (`dark` for `dark` and `southleft`, `light` for `light`)
   *      and its inert `brand` attribute. No global mutation.
   *   2. Otherwise, unless `scopedOnly` is set, perform the deprecated
   *      `<style id="al-tokens-sheet">` swap (removal target 3.0.0; kept
   *      because `apps/web-components/index.html` uses the switcher with no
   *      wrapper). See MIGRATION.md § "Legacy fallback".
   *   3. Dispatch `onThemeSwitcherChange`.
   *
   * An unknown key does nothing and fires no event.
   *
   * @param key - The entry to apply: `'dark'`, `'light'` or `'southleft'`.
   */
  setTheme(key: 'dark' | 'light' | 'southleft') {
    const entry = BRANDS.find((b) => b.key === key);
    if (!entry) return;

    /* 1 — scoped path */
    const themeHost = this.closest('al-theme');
    if (themeHost) {
      themeHost.setAttribute('brand', entry.themeAttrs.brand);
      themeHost.setAttribute('mode', entry.themeAttrs.mode);
    }

    /* 2 — legacy `dual` fallback */
    if (!themeHost && !this.scopedOnly) {
      const existingStyles = document.querySelectorAll('style[type="text/css"]');
      existingStyles.forEach((style) => {
        if (style.id === 'al-tokens-sheet') style.remove();
      });
      const themeStyleElement = document.createElement('style');
      themeStyleElement.innerHTML = entry.legacyTokens;
      themeStyleElement.setAttribute('type', 'text/css');
      themeStyleElement.setAttribute('id', 'al-tokens-sheet');
      document.head.appendChild(themeStyleElement);
    }

    /* 3 — dispatch */
    this.dispatch({
      eventName: 'onThemeSwitcherChange',
      detailObj: {
        currentTheme: key,
        currentLogo: entry.logo,
        scoped: Boolean(themeHost),
      }
    });
  }

  /**
   * Alias of `setTheme`.
   *
   * @deprecated Use `setTheme(key)`.
   * @param key - The entry to apply: `'dark'`, `'light'` or `'southleft'`.
   */
  setStyles(key: 'dark' | 'light' | 'southleft') { this.setTheme(key); }

  render() {
    const componentClassNames = this.componentClassNames('al-c-theme-switcher', { });

    return html`
      <${this.popoverEl} class="${componentClassNames}" variant="menu">
        <${this.buttonEl} slot="trigger" hideText={true} variant="bare"><${this.iconSettingsEl} slot="before"></${this.iconSettingsEl}>Settings</${this.buttonEl}>
        <${this.menuEl}>
          ${BRANDS.map(
            (b) =>
              html`<${this.menuItemEl} @click=${() => this.setTheme(b.key)}>${b.label}</${this.menuItemEl}>`
          )}
        </${this.menuEl}>
      </${this.popoverEl}>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALThemeSwitcher.el) === undefined) {
  customElements.define(ALThemeSwitcher.el, ALThemeSwitcher);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-theme-switcher': ALThemeSwitcher;
  }
}
