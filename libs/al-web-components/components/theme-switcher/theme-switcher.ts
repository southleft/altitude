import { TemplateResult, unsafeCSS } from 'lit';
import { property, query } from 'lit/decorators.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALDrawer } from '../drawer/drawer';
import { ALHeading } from '../heading/heading';
import { ALIconSettings } from '../icon/icons/settings';
import { ALLayout } from '../layout/layout';
import { ALList } from '../list/list';
import { ALListItem } from '../list-item/list-item';
import { ALSelect } from '../select/select';
import styles from './theme-switcher.scss';

/** An axis the switcher sets: the colour scheme or one of `<al-theme>`'s token axes. */
export type ThemeSwitcherAxis = 'color-scheme' | 'density' | 'text-size' | 'contrast' | 'motion' | 'shape';

/** Every axis's value (`null` when unset, so the subtree inherits). */
export type ThemeSwitcherSettings = Record<ThemeSwitcherAxis, string | null>;

interface AxisControl {
  axis: ThemeSwitcherAxis;
  /** The `<al-theme>` property that sets it. */
  prop: 'colorScheme' | 'density' | 'textSize' | 'contrast' | 'motion' | 'shape';
  label: string;
  /** The options, in display order. `default` means "unset": the attribute is removed. */
  options: { value: string; label: string }[];
}

/**
 * The controls, one per axis, in the order the token tree names them: the
 * `color-scheme` collection, then the axis collections
 * (`styles/tokens-dtcg/tier-02-semantic/<axis>/<axis>.<mode>.json`). The unit
 * test checks every mode file has an option here, so a new mode cannot ship
 * without its control.
 */
const AXES: AxisControl[] = [
  { axis: 'color-scheme', prop: 'colorScheme', label: 'Colour scheme', options: [{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }] },
  { axis: 'density', prop: 'density', label: 'Density', options: [{ value: 'default', label: 'Default' }, { value: 'compact', label: 'Compact' }, { value: 'comfortable', label: 'Comfortable' }] },
  { axis: 'text-size', prop: 'textSize', label: 'Text size', options: [{ value: 'small', label: 'Small' }, { value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }] },
  { axis: 'contrast', prop: 'contrast', label: 'Contrast', options: [{ value: 'weak', label: 'Weak' }, { value: 'default', label: 'Default' }, { value: 'strong', label: 'Strong' }] },
  { axis: 'motion', prop: 'motion', label: 'Motion', options: [{ value: 'default', label: 'Default' }, { value: 'reduced', label: 'Reduced' }, { value: 'expressive', label: 'Expressive' }] },
  { axis: 'shape', prop: 'shape', label: 'Shape', options: [{ value: 'default', label: 'Default' }, { value: 'sharp', label: 'Sharp' }, { value: 'pill', label: 'Pill' }] },
];

/** The attribute each axis is selected by; the colour scheme is also written under its v2 name through v3. */
const attrsFor = (axis: ThemeSwitcherAxis) => (axis === 'color-scheme' ? ['data-al-color-scheme', 'data-al-mode'] : [`data-al-${axis}`]);

/** The parent element in the composed tree: a shadow root's host stands in for the root. */
const composedParent = (node: Node): Element | null => {
  const parent = node.parentNode instanceof ShadowRoot ? node.parentNode.host : node.parentNode;
  return parent instanceof Element ? parent : null;
};

/** `<al-theme>` under any registration: the plain tag or a versioned one (`al-theme-2-0-0`). */
const isThemeHost = (el: Element) => /^al-theme(?:-\d|$)/.test(el.localName);

/**
 * A display-settings control: a gear button that opens a drawer of selects for
 * the colour scheme and every theme axis (density, text size, contrast, motion,
 * shape), with "Reset to defaults" at its foot.
 *
 * Where a choice lands:
 *
 * - Inside an `<al-theme>` (plain or versioned tag, found across shadow roots):
 *   on the nearest one, as its property (`colorScheme`, `density`, …) and its
 *   `data-al-<axis>` mirror, so only that subtree changes.
 * - With no theme host above it: as the `data-al-<axis>` attribute on `<html>`,
 *   which the design system's stylesheet selects on, so the whole page changes.
 *
 * "Default" removes the axis (the subtree inherits, or the page gets the
 * stylesheet's own value). "Reset to defaults" puts back what the target
 * carried when the switcher first connected. With `storageKey` set, choices are
 * saved in `localStorage` under that key and restored when the switcher
 * connects; reset clears them.
 *
 * It cannot change the design system: that is the stylesheet the page loads
 * (`project/<id>.css`), so a system picker belongs to the page.
 *
 * Use it for the display settings of an app, a docs site, a demo or an internal
 * tool. Do not use it for one binary setting (use `al-toggle`), or as the only
 * way an app applies its theme (set the props on `<al-theme>`; the switcher
 * changes them).
 *
 * @summary Gear button that opens a drawer to set the colour scheme and the density, text size, contrast, motion and shape axes.
 *
 * @fires {CustomEvent<{ axis: 'color-scheme' | 'density' | 'text-size' | 'contrast' | 'motion' | 'shape' | null; value: string | null; settings: Record<string, string | null>; scoped: boolean; currentTheme: 'light' | 'dark' | null }>} onThemeSwitcherChange - Fired after a choice is applied. `axis` is the axis changed (`null` after "Reset to defaults"), `value` its new value (`null` when removed), `settings` every axis's value now, and `scoped` is `true` when an `<al-theme>` was changed, `false` when `<html>` was. `currentTheme` is the colour scheme, kept for v2 listeners.
 */
export class ALThemeSwitcher extends ALElement {
  static el = 'al-theme-switcher';

  private elementMap = register({
    elements: [
      [ALButton.el, ALButton],
      [ALDrawer.el, ALDrawer],
      [ALHeading.el, ALHeading],
      [ALIconSettings.el, ALIconSettings],
      [ALLayout.el, ALLayout],
      [ALList.el, ALList],
      [ALListItem.el, ALListItem],
      [ALSelect.el, ALSelect],
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));
  private drawerEl = unsafeStatic(this.elementMap.get(ALDrawer.el));
  private headingEl = unsafeStatic(this.elementMap.get(ALHeading.el));
  private iconSettingsEl = unsafeStatic(this.elementMap.get(ALIconSettings.el));
  private layoutEl = unsafeStatic(this.elementMap.get(ALLayout.el));
  private listEl = unsafeStatic(this.elementMap.get(ALList.el));
  private listItemEl = unsafeStatic(this.elementMap.get(ALListItem.el));
  private selectEl = unsafeStatic(this.elementMap.get(ALSelect.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The trigger's accessible name (it shows only the gear) and the drawer's heading.
   */
  @property() accessor label: string = 'Display settings';

  /**
   * The text of the button that restores the target's starting values.
   */
  @property() accessor resetText: string = 'Reset to defaults';

  /**
   * A `localStorage` key to save the choices under. Set, choices persist across
   * page loads and are restored when the switcher connects; "Reset to defaults"
   * clears the key. Unset (the default), nothing is stored.
   */
  @property() accessor storageKey: string;

  /**
   * Has no effect. It suppressed the v2 document-level stylesheet swap, which
   * is gone: with no `<al-theme>` above it, the switcher sets `data-al-*` on `<html>`.
   * @deprecated No effect. Removed in v4.
   */
  scopedOnly = false;

  /**
   * The drawer, for `open()`.
   * @internal
   */
  @query('.al-c-theme-switcher__drawer')
  accessor _drawer: HTMLElement & { open(): void; close(): void };

  /** The target's values when the switcher first connected: what reset restores. */
  private defaults: ThemeSwitcherSettings | null = null;

  /**
   * The element the switcher sets: the nearest `<al-theme>` above it, or `<html>`.
   * @internal
   */
  get target(): Element {
    for (let parent = composedParent(this); parent; parent = composedParent(parent)) {
      if (isThemeHost(parent)) return parent;
    }
    return document.documentElement;
  }

  /**
   * Every axis's current value on the target: its `data-al-*` attribute, or on an
   * `<al-theme>` that has not mirrored yet, the host's own attribute (`density`,
   * `color-scheme`, or the v2 `mode`).
   */
  get settings(): ThemeSwitcherSettings {
    const target = this.target;
    const host = isThemeHost(target);
    const read = (axis: ThemeSwitcherAxis) => {
      const names = [...attrsFor(axis), ...(host ? (axis === 'color-scheme' ? ['color-scheme', 'mode'] : [axis]) : [])];
      return names.map((name) => target.getAttribute(name)).find((v) => v !== null) ?? null;
    };
    return Object.fromEntries(AXES.map(({ axis }) => [axis, read(axis)])) as ThemeSwitcherSettings;
  }

  connectedCallback() {
    super.connectedCallback();
    // Read once the parser has finished the target's own attributes.
    queueMicrotask(() => {
      this.defaults ??= this.settings;
      const saved = this.readStored();
      if (saved) for (const [axis, value] of Object.entries(saved)) this.apply(axis as ThemeSwitcherAxis, value);
    });
  }

  /** Open the drawer, showing the target's current values. */
  open() {
    this.requestUpdate();
    this._drawer?.open();
  }

  /** Close the drawer. */
  close() {
    this._drawer?.close();
  }

  /**
   * Set one axis on the target, as choosing it in the drawer does, and fire
   * `onThemeSwitcherChange`. `null` or `"default"` removes it.
   *
   * @param axis - `'color-scheme'`, `'density'`, `'text-size'`, `'contrast'`, `'motion'` or `'shape'`.
   * @param value - One of that axis's values, `"default"`, or `null`.
   */
  setAxis(axis: ThemeSwitcherAxis, value: string | null) {
    if (!AXES.some((a) => a.axis === axis)) return;
    this.apply(axis, value);
    this.store();
    this.announce(axis, this.settings[axis]);
  }

  /** Put back the target's starting values, clear what `storageKey` saved, and fire `onThemeSwitcherChange` with `axis: null`. */
  reset() {
    const defaults = this.defaults ?? this.settings;
    for (const { axis } of AXES) this.apply(axis, defaults[axis]);
    if (this.storageKey) {
      try {
        localStorage.removeItem(this.storageKey);
      } catch {
        /* private mode: nothing was stored */
      }
    }
    this.requestUpdate();
    this.announce(null, null);
  }

  /**
   * Set the colour scheme from a v2 entry key.
   * @deprecated Use `setAxis('color-scheme', 'light' | 'dark')`. `southleft` sets `dark`: a design system is the stylesheet the page loads.
   * @param key - `'dark'`, `'light'` or `'southleft'`.
   */
  setTheme(key: 'dark' | 'light' | 'southleft') {
    if (key !== 'dark' && key !== 'light' && key !== 'southleft') return;
    this.setAxis('color-scheme', key === 'light' ? 'light' : 'dark');
  }

  /**
   * Alias of `setTheme`.
   * @deprecated Use `setAxis('color-scheme', 'light' | 'dark')`.
   * @param key - `'dark'`, `'light'` or `'southleft'`.
   */
  setStyles(key: 'dark' | 'light' | 'southleft') {
    this.setTheme(key);
  }

  /**
   * Write one axis on the target: the `<al-theme>` property when there is a host,
   * and always the `data-al-*` attribute itself, so the change shows even before
   * the host upgrades and a mirror written into the page's HTML is cleared too.
   */
  private apply(axis: ThemeSwitcherAxis, value: string | null) {
    const target = this.target;
    const set = value && value !== 'default' ? value : null;
    const control = AXES.find((a) => a.axis === axis)!;
    if (isThemeHost(target)) {
      (target as any)[control.prop] = set ?? undefined;
    }
    for (const attr of attrsFor(axis)) {
      if (set) target.setAttribute(attr, set);
      else target.removeAttribute(attr);
    }
  }

  private readStored(): Partial<ThemeSwitcherSettings> | null {
    if (!this.storageKey) return null;
    try {
      return JSON.parse(localStorage.getItem(this.storageKey) ?? 'null');
    } catch {
      return null;
    }
  }

  private store() {
    if (!this.storageKey) return;
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.settings));
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  }

  private announce(axis: ThemeSwitcherAxis | null, value: string | null) {
    const settings = this.settings;
    const scheme = settings['color-scheme'];
    this.dispatch({
      eventName: 'onThemeSwitcherChange',
      detailObj: {
        axis,
        value,
        settings,
        scoped: isThemeHost(this.target),
        currentTheme: scheme === 'light' || scheme === 'dark' ? scheme : null,
      },
    });
  }

  private handleSelect(axis: ThemeSwitcherAxis, event: Event) {
    event.stopPropagation();
    this.setAxis(axis, (event as CustomEvent<{ value: string }>).detail.value);
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-theme-switcher', {});
    const settings = this.isConnected ? this.settings : null;
    const shown = (axis: ThemeSwitcherAxis) => {
      const value = settings?.[axis];
      // An unset colour scheme renders light (al-theme's outermost fallback, and the drawer
      // has no "Default" for it); every other unset axis is "Default".
      return value ?? (axis === 'color-scheme' ? 'light' : 'default');
    };

    return html`
      <div class="${componentClassNames}">
        <${this.buttonEl} class="al-c-theme-switcher__trigger" variant="bare" hideText @click=${() => this.open()}>
          <${this.iconSettingsEl} slot="before"></${this.iconSettingsEl}>${this.label}
        </${this.buttonEl}>
        <${this.drawerEl} class="al-c-theme-switcher__drawer" position="right" hasBackdrop @onDrawerOpen=${() => this.requestUpdate()}>
          <${this.headingEl} slot="header" tagName="h2" variant="sm">${this.label}</${this.headingEl}>
          <${this.layoutEl} direction="column" gap="md">
            ${AXES.map(
              ({ axis, label, options }) => html`
                <${this.selectEl}
                  label=${label}
                  data-axis=${axis}
                  .value=${shown(axis)}
                  @onSelectChange=${(e: Event) => this.handleSelect(axis, e)}
                >
                  <${this.listEl}>
                    ${options.map((o) => html`<${this.listItemEl} value=${o.value}>${o.label}</${this.listItemEl}>`)}
                  </${this.listEl}>
                </${this.selectEl}>
              `
            )}
          </${this.layoutEl}>
          <${this.layoutEl} slot="footer" direction="row" justify="end">
            <${this.buttonEl} variant="tertiary" class="al-c-theme-switcher__reset" @click=${() => this.reset()}>${this.resetText}</${this.buttonEl}>
          </${this.layoutEl}>
        </${this.drawerEl}>
      </div>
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
