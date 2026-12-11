import { html } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ALIconBase } from './icon-base';
import { getIcon, resolveIcon, hasIconResolver, subscribeToIconRegistry } from './registry';
import { LEGACY_ALIASES } from './icon-aliases';
import type { AltitudeIconDef, ALIconWeight } from './types';

/**
 * Reached through `globalThis`, as in directives/register.ts: the bare `process`
 * identifier needs @types/node to typecheck, and libs/sl-web-components compiles
 * this file (through al-chip) without it. Same runtime rule: no `process` (a
 * browser) is dev; only NODE_ENV=production turns the warnings off.
 */
const isDev = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  ?.NODE_ENV !== 'production';
const warned = new Set<string>();

/**
 * Three Phosphor names (`export`, `function`, `package`) are JS reserved words,
 * so `glyphs.ts` exports them with an `Icon` suffix. Mirror that here or the
 * suggested import in the diagnostic below would not compile.
 */
const RESERVED_EXPORTS = new Set(['export', 'function', 'package']);
function toExportName(kebab: string): string {
  const camel = kebab.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
  return RESERVED_EXPORTS.has(camel) ? `${camel}Icon` : camel;
}

function warnOnce(key: string, message: string, level: 'warn' | 'error' = 'error'): void {
  if (!isDev || warned.has(key)) return;
  warned.add(key);
  console[level](message);
}

/**
 * Run `fn` once the current burst of module evaluation is over: after the next
 * animation frame and then one more macrotask.
 *
 * The missing-glyph diagnostic waits this long because "not registered and no
 * resolver" is routinely a transient state. Importing the package root defines
 * <al-icon>, which upgrades every `<al-icon name>` already in the page
 * synchronously — before a following `import '.../icon/lazy'` (or an explicit
 * `registerIcons(...)`) has run. Judging at that instant logged an error for
 * every icon on a correctly configured page.
 */
function afterStartup(fn: () => void): void {
  const later = () => setTimeout(fn, 0);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(later);
  else later();
}

/**
 * Draws one icon from the Phosphor set (1,512 glyphs, regular weight) by
 * name: `<al-icon name="magnifying-glass">`. This is the only icon element to
 * use in new code; the per-glyph `al-icon-*` elements (`al-icon-close`,
 * `al-icon-add`, ...) are deprecated aliases kept for backwards
 * compatibility.
 *
 * A glyph must be REGISTERED before it can draw. An unregistered name renders
 * an empty, correctly sized box, plus a console error in development. Either:
 * - register what you use (recommended: tree-shakeable, synchronous and
 *   SSR-safe). Glyph exports are camelCase (`caret-down` is `caretDown`;
 *   the reserved words `export`, `function` and `package` get an `Icon`
 *   suffix):
 *   `import { caretDown } from '@southleft/al-web-components/components/icon/glyphs';`
 *   `import { registerIcons } from '@southleft/al-web-components/components/icon/registry';`
 *   `registerIcons({ 'caret-down': caretDown });`
 * - or load every glyph on demand (about 13 KB gzipped plus one request per
 *   icon; does not render under SSR):
 *   `import '@southleft/al-web-components/components/icon/lazy';`
 *
 * Names are Phosphor's kebab-case names (`x`, `plus`, `caret-down`,
 * `magnifying-glass`, `dots-three`). The legacy Altitude names (`close`,
 * `add`, `chevron-down`, `search`, ...) still resolve to their Phosphor
 * equivalents, but only when no Phosphor glyph has that name: `list` is the
 * Phosphor hamburger, not the legacy bulleted list.
 *
 * Size it with `size` (16px by default) or with `--al-icon-width` /
 * `--al-icon-height` from a parent; colour follows `currentColor` unless
 * `--al-icon-fill` is set. Many components size and colour slotted icons for
 * you (buttons, links, inputs, the empty state).
 *
 * Accessibility: without `iconTitle` the icon is decorative and hidden from
 * assistive technology, which is right next to visible text. An icon that is
 * the only content of a control (an icon-only button) needs an accessible
 * name: put it on the control (for example `al-button` `label`), or set
 * `iconTitle`, which exposes the icon as `role="img"` with that name.
 *
 * Do not use it for a logo (use `al-logo`) or for an illustration (use an
 * `img`).
 *
 * @summary Phosphor icon by name; register the glyph (registerIcons) or import the lazy loader before it can draw.
 *
 * @slot - Legacy fallback: an inline `svg` to draw when `name` is NOT set. Ignored whenever `name` is set.
 *
 * @csspart svg - The rendered `svg` element (absent when the default slot is used instead of `name`).
 *
 * @cssproperty --al-icon-width - Icon width. Defaults to `--al-semantic-size-icon` (16px); `size` overrides it.
 * @cssproperty --al-icon-height - Icon height. Defaults to `--al-semantic-size-icon` (16px); `size` overrides it.
 * @cssproperty --al-icon-fill - Glyph colour. Defaults to `currentColor`, so the icon follows the surrounding text colour.
 */
export class ALIcon extends ALIconBase {
  static el = 'al-icon';

  /**
   * The Phosphor glyph to draw, in kebab-case (`caret-down`, `magnifying-glass`, `x`).
   * The glyph must be registered (or the lazy loader imported) first; see the
   * class description. When unset, the default slot renders instead.
   *
   * Typed as `string` rather than a 1,512-member union on purpose: the schema
   * generator expands string-literal unions into JSON Schema `enum`s, which
   * would produce a ~40 KB schema for this one attribute. Names are validated
   * at runtime instead.
   */
  @property()
  accessor name: string | undefined;

  /**
   * The Phosphor weight.
   * Only `regular` is bundled today: every other value renders the regular
   * glyph and logs a development warning. Leave it unset. Declared now so
   * adding weights later is not a breaking change to the manifest/schema
   * contract.
   */
  @property()
  accessor weight: ALIconWeight = 'regular';

  @state()
  private accessor _def: AltitudeIconDef | undefined;

  private _token = 0;
  private _unsubscribe?: () => void;
  private _missingCheckPending = false;

  connectedCallback(): void {
    super.connectedCallback();
    // Repaint if the glyph is registered after this element first rendered.
    this._unsubscribe = subscribeToIconRegistry(() => this._sync());
    if (this.name) this._sync();
  }

  disconnectedCallback(): void {
    this._unsubscribe?.();
    this._unsubscribe = undefined;
    super.disconnectedCallback();
  }

  willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('name') || changed.has('weight')) this._sync();
  }

  private get _weight(): ALIconWeight {
    if (this.weight && this.weight !== 'regular') {
      warnOnce(
        `weight:${this.weight}`,
        `[altitude] <al-icon weight="${this.weight}"> — only the 'regular' weight is bundled; falling back to it.`,
        'warn'
      );
    }
    return 'regular';
  }

  /**
   * Resolution order.
   * The alias map is one-directional and non-transitive: a legacy name is
   * consulted only *after* the Phosphor catalog misses, so a legacy name can
   * never shadow a real Phosphor icon.
   *
   *   1. `name` as a Phosphor glyph        — `name="list"` is always the hamburger
   *   2. `name` as a legacy Altitude alias — keeps `name="close"`, `name="add"` working
   */
  private _lookup(name: string, weight: ALIconWeight): AltitudeIconDef | undefined {
    const direct = getIcon(name, weight);
    if (direct) return direct;
    const aliased = LEGACY_ALIASES[name];
    return aliased ? getIcon(aliased, weight) : undefined;
  }

  private _sync(): void {
    const name = this.name;
    if (!name) {
      this._def = undefined;
      return;
    }

    const weight = this._weight;

    // Fast path. Assigning here (from willUpdate/connectedCallback) means the
    // first render already has the glyph — there is never a placeholder frame
    // for an explicitly registered icon.
    const hit = this._lookup(name, weight);
    if (hit) {
      this._def = hit;
      return;
    }

    this._def = undefined;

    // Suggest the glyph that will actually be loaded. For a legacy alias that
    // is the Phosphor target (`close` -> `x`), not the name the author typed.
    const target = LEGACY_ALIASES[name] ?? name;

    if (!hasIconResolver()) {
      // Not an error yet: a resolver or an explicit registration may arrive
      // later in this same startup (registry subscribers re-sync this element
      // when it does). Re-check once startup has settled.
      this._scheduleMissingCheck();
      return;
    }

    const token = ++this._token;
    void resolveIcon(target, weight).then((def) => {
      // Guard against out-of-order resolution when `name` changes mid-flight.
      if (token !== this._token) return;
      if (!def) {
        warnOnce(`unknown:${name}`, `[altitude] <al-icon name="${name}"> — no such icon.`);
      }
      this._def = def;
    });
  }

  /**
   * Deferred missing-glyph diagnostic.
   * Logs only if, once startup has settled, this element still has a name that
   * is neither registered nor resolvable.
   */
  private _scheduleMissingCheck(): void {
    if (this._missingCheckPending) return;
    this._missingCheckPending = true;
    afterStartup(() => {
      this._missingCheckPending = false;
      const name = this.name;
      if (!name || this._def) return;

      // Something arrived after all: draw it (or hand off to the resolver,
      // whose own "no such icon" diagnostic covers a name it cannot load).
      if (this._lookup(name, this._weight) || hasIconResolver()) {
        this._sync();
        return;
      }

      const target = LEGACY_ALIASES[name] ?? name;
      const aliasNote =
        target === name ? '' : `  "${name}" is a deprecated alias for the Phosphor icon "${target}".\n`;
      warnOnce(
        `missing:${name}`,
        `[altitude] <al-icon name="${name}"> is not registered and no resolver is installed.\n` +
          aliasNote +
          `  Register it explicitly (recommended — tree-shakeable, SSR-safe):\n` +
          `    import { ${toExportName(target)} } from '@southleft/al-web-components/components/icon/glyphs';\n` +
          `    import { registerIcons } from '@southleft/al-web-components/components/icon/registry';\n` +
          `    registerIcons({ '${target}': ${toExportName(target)} });\n` +
          `  Or enable dynamic loading of all glyphs (+~13 KB gzipped, not SSR-renderable):\n` +
          `    import '@southleft/al-web-components/components/icon/lazy';`
      );
    });
  }

  protected get resolvedIcon(): AltitudeIconDef | undefined {
    return this._def;
  }

  protected renderContent(): unknown {
    // No `name` → original slot behaviour, unchanged.
    if (!this.name) return html`<slot></slot>`;
    return super.renderContent();
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALIcon.el) === undefined) {
  customElements.define(ALIcon.el, ALIcon);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-icon': ALIcon;
  }
}
