/* eslint-disable */
/**
 * measure-lib.js — injected into the harness page.
 *
 *   window.__spec(state)   full spec of every case in a given interaction state
 *
 * TOKEN PROVENANCE — the important part
 * -------------------------------------
 * Earlier passes recovered tokens by matching a computed colour back to the token
 * table. That is guesswork: dozens of tokens share a hex, and it cannot recover a
 * SPACING or RADIUS token at all (16 is four different tokens).
 *
 * But the component CSS already names its tokens:
 *
 *     .al-c-button { background-color: var(--al-theme-color-background-primary-default); }
 *
 * So instead of inferring, we READ the authored declaration off the matching CSS rule
 * and take the custom-property name verbatim. `--al-theme-color-background-primary-default`
 * maps 1:1 to the Figma variable `theme/color/background/primary-default`. Exact, not
 * inferred, and it works for colour, spacing, radius and border width alike.
 *
 * INTERACTION STATES
 * ------------------
 * Hover / Focus / Active / Disabled are CSS pseudo-classes, invisible to
 * getComputedStyle. We do NOT try to make the browser apply them — an injected sheet
 * loses to `@layer al.component`, and inline styles behaved unreliably. We only need
 * to know WHICH rules would match, so we rewrite the pseudo to a class, add that class,
 * and test `el.matches(...)`. The authored declarations of the matching rules are the
 * state delta; their token names resolve against the token table on the Node side.
 */
(function () {
  const FORCE = '__al_forced';
  const STATE_PSEUDO = {
    default: [],
    hover: [':hover'],
    focus: [':focus-visible', ':focus'],
    active: [':active'],
    disabled: [':disabled'],
  };

  /**
   * Properties worth carrying into Figma.
   *
   * Shorthands are included on purpose. `padding: var(--al-theme-space-xs) var(--al-theme-space-@)`
   * is how the SCSS actually authors spacing, and reading only the longhands returns ''
   * for it — losing exactly the spacing/radius tokens we need. `expand()` below splits
   * a shorthand back into sides/corners while keeping each `var()` intact.
   */
  const PROPS = [
    'background-color', 'color', 'opacity', 'box-shadow',
    'border-top-color', 'border-top-width', 'border-top-style',
    'border-top-left-radius', 'border-top-right-radius',
    'border-bottom-right-radius', 'border-bottom-left-radius',
    // LOGICAL corner radii — the same gap as logical padding below, one family over.
    // al-dropdown-panel authors its panel AND body corners only as
    // `border-start-start-radius: var(--hook, var(--al-theme-border-radius-role-surface, …))`
    // (dropdown-panel.scss:14-17, :27-30), so probing only the physical corners
    // recorded no radius token at all: the contract root had none while the browser
    // computed r=[6,6,6,6], and the generated panel would have had square corners
    // (found 2026-11-29 in the 22-component build prep). expand() folds these onto
    // the physical corners, exactly as it folds logical padding.
    'border-start-start-radius', 'border-start-end-radius',
    'border-end-end-radius', 'border-end-start-radius',
    'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
    // LOGICAL padding — the library authors these, not the physical longhands, in 27 of
    // its components (list-item, menu-item, input, chip, field-note, tab-panel, …).
    // Reading only the physical names returns '' for every one of them, so the spacing
    // token was never recorded and the component generated into Figma with NO PADDING.
    // That is the single largest reason a generated set "looks nothing like the app"
    // (found 2026-08-27 via al-list-item: `padding-block-start: var(--al-theme-space-xs)`
    // at list-item.scss:43-46 produced a contract whose link node bound no padding at
    // all). expand() below folds these onto the physical sides.
    'padding-block-start', 'padding-block-end', 'padding-inline-start', 'padding-inline-end',
    'padding-block', 'padding-inline',
    'gap', 'column-gap', 'row-gap',
    'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing',
    'text-decoration-line', 'text-transform', 'text-align',
    'outline-color', 'outline-width', 'outline-style', 'outline-offset',
    'width', 'height', 'min-width', 'min-height',
    // PER-SIDE and LOGICAL border shorthands. `border:` was read but none of these
    // were, so a component that draws a single edge lost BOTH its tokens — the width
    // and the colour. Found 2026-08-31 on al-tabs, whose header is
    // `border-bottom: var(--al-theme-border-width) solid var(--al-theme-color-border-neutral-default)`
    // (tabs.scss:18) and whose contract bound neither; al-table's row divider
    // (`border-block-end`, table.scss:62) was missing the same way. Same family as the
    // logical-padding gap above and the `background:` shorthand below: the probe has to
    // name the property the SCSS actually writes.
    'border-top', 'border-right', 'border-bottom', 'border-left',
    'border-block-start', 'border-block-end', 'border-inline-start', 'border-inline-end',
    'border-block', 'border-inline',
    // shorthands
    'padding', 'border-radius', 'border', 'border-width', 'border-color', 'border-style',
    'outline', 'font',
    // `background:` (not -color) is how 38 declarations across 19 components author
    // their fill token (e.g. toggle-button's hover). Probing only the longhand
    // returns '' for them — the token vanishes.
    'background',
  ];

  /** Longhand -> the shorthand it may have come from, for !important inheritance. */
  const SHORTHAND_OF = {
    'background-color': 'background',
    'padding-top': 'padding', 'padding-right': 'padding', 'padding-bottom': 'padding', 'padding-left': 'padding',
    'border-top-left-radius': 'border-radius', 'border-top-right-radius': 'border-radius',
    'border-bottom-right-radius': 'border-radius', 'border-bottom-left-radius': 'border-radius',
    'border-top-width': 'border', 'border-top-style': 'border', 'border-top-color': 'border',
    'outline-width': 'outline', 'outline-style': 'outline', 'outline-color': 'outline',
    'row-gap': 'gap', 'column-gap': 'gap',
  };

  /** Split a shorthand on top-level whitespace, keeping `var(a, b)` groups whole. */
  function parts(value) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of value) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (/\s/.test(ch) && depth === 0) { if (cur) { out.push(cur); cur = ''; } continue; }
      cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  }

  /** CSS 1-to-4 value expansion -> [top, right, bottom, left]. */
  function box(p) {
    if (p.length === 1) return [p[0], p[0], p[0], p[0]];
    if (p.length === 2) return [p[0], p[1], p[0], p[1]];
    if (p.length === 3) return [p[0], p[1], p[2], p[1]];
    return [p[0], p[1], p[2], p[3]];
  }

  /**
   * Split a `border` / `outline` shorthand into width / style / colour.
   *
   * A naive classifier assigns anything that is not a literal length or a style keyword
   * to COLOUR — which is wrong here, because the values are `var()` references:
   *   outline: var(--al-theme-border-width-md) solid var(--al-theme-color-focus-ring, …)
   * would record the WIDTH token as the outline colour. The token names say which is
   * which, so use them, and fall back to CSS shorthand order (width style colour).
   */
  function classifyBorder(segs) {
    const out = {};
    const rest = [];
    for (const seg of segs) {
      if (/^(solid|dashed|dotted|none|hidden|double|auto)$/.test(seg)) { out.style = seg; continue; }
      if (/^[\d.]+(px|rem|em)$/.test(seg) || /^(thin|medium|thick)$/.test(seg)) { out.width = seg; continue; }
      if (/var\(\s*--al-[a-z0-9-]*-width/i.test(seg)) { out.width = seg; continue; }
      if (/var\(\s*--al-[a-z0-9-]*-color|var\(\s*--al-color/i.test(seg)) { out.color = seg; continue; }
      rest.push(seg);
    }
    for (const seg of rest) {
      if (!out.width) out.width = seg;
      else if (!out.color) out.color = seg;
    }
    return out;
  }

  /** Rewrite shorthands into the longhands the Figma builder consumes. */
  function expand(auth) {
    const out = { ...auth };
    // LOGICAL -> PHYSICAL padding, applied BEFORE the `padding` shorthand below so a
    // logical longhand beats the shorthand (it is the more specific declaration), while
    // an explicitly authored PHYSICAL longhand still beats both (it is already in `out`
    // and every assignment here is `||`-guarded).
    //
    // LTR is assumed: `inline-start` -> left, `inline-end` -> right. This library ships
    // no RTL sheet and Figma auto-layout padding is physical, so there is nothing to
    // carry a direction-aware value into. If RTL is ever added, this is the seam.
    if (out['padding-block']) {
      const p = parts(out['padding-block']);
      const [t, b] = p.length === 1 ? [p[0], p[0]] : [p[0], p[1]];
      out['padding-top'] = out['padding-top'] || t;
      out['padding-bottom'] = out['padding-bottom'] || b;
    }
    if (out['padding-inline']) {
      const p = parts(out['padding-inline']);
      const [s, e] = p.length === 1 ? [p[0], p[0]] : [p[0], p[1]];
      out['padding-left'] = out['padding-left'] || s;
      out['padding-right'] = out['padding-right'] || e;
    }
    if (out['padding-block-start']) out['padding-top'] = out['padding-top'] || out['padding-block-start'];
    if (out['padding-block-end']) out['padding-bottom'] = out['padding-bottom'] || out['padding-block-end'];
    if (out['padding-inline-start']) out['padding-left'] = out['padding-left'] || out['padding-inline-start'];
    if (out['padding-inline-end']) out['padding-right'] = out['padding-right'] || out['padding-inline-end'];
    // Drop the logical names once folded: they are an AUTHORING detail, and everything
    // downstream (token-map's CSS_TO_TOKEN, the Figma auto-layout emitters) speaks
    // physical sides only. Leaving them in would add anatomy keys that resolve to a null
    // Figma variable and read as unmapped tokens.
    for (const k of ['padding-block', 'padding-inline', 'padding-block-start', 'padding-block-end', 'padding-inline-start', 'padding-inline-end']) delete out[k];
    if (out.padding) {
      const [t, r, b, l] = box(parts(out.padding));
      out['padding-top'] = out['padding-top'] || t;
      out['padding-right'] = out['padding-right'] || r;
      out['padding-bottom'] = out['padding-bottom'] || b;
      out['padding-left'] = out['padding-left'] || l;
    }
    // LOGICAL -> PHYSICAL corners, BEFORE the `border-radius` shorthand for the same
    // reason logical padding goes before `padding`: a logical longhand beats the
    // shorthand, an explicitly authored physical corner (already in `out`) beats
    // both. LTR + horizontal-tb assumed, the same seam as logical padding:
    // start-start = top-left, start-end = top-right, end-end = bottom-right,
    // end-start = bottom-left. The logical names are dropped once folded so no
    // anatomy key resolves to a null Figma variable.
    for (const [logical, physical] of [
      ['border-start-start-radius', 'border-top-left-radius'],
      ['border-start-end-radius', 'border-top-right-radius'],
      ['border-end-end-radius', 'border-bottom-right-radius'],
      ['border-end-start-radius', 'border-bottom-left-radius'],
    ]) {
      if (out[logical]) out[physical] = out[physical] || out[logical];
      delete out[logical];
    }
    if (out['border-radius']) {
      const [tl, tr, br, bl] = box(parts(out['border-radius']));
      out['border-top-left-radius'] = out['border-top-left-radius'] || tl;
      out['border-top-right-radius'] = out['border-top-right-radius'] || tr;
      out['border-bottom-right-radius'] = out['border-bottom-right-radius'] || br;
      out['border-bottom-left-radius'] = out['border-bottom-left-radius'] || bl;
    }
    if (out.border) {
      const c = classifyBorder(parts(out.border));
      if (c.width) out['border-top-width'] = c.width;
      if (c.style) out['border-top-style'] = c.style;
      if (c.color) out['border-top-color'] = c.color;
    }
    // Fold every per-side / logical border onto the canonical `border-top-*` keys this
    // file already uses as the single representative of "the border". LTR assumed, the
    // same assumption expand() makes for logical padding.
    for (const side of ['border-bottom', 'border-top', 'border-left', 'border-right',
                        'border-block-end', 'border-block-start', 'border-inline-start', 'border-inline-end',
                        'border-block', 'border-inline']) {
      if (!out[side]) continue;
      const c = classifyBorder(parts(out[side]));
      if (c.width) out['border-top-width'] = out['border-top-width'] || c.width;
      if (c.style) out['border-top-style'] = out['border-top-style'] || c.style;
      if (c.color) out['border-top-color'] = out['border-top-color'] || c.color;
    }
    if (out['border-width']) out['border-top-width'] = out['border-top-width'] || box(parts(out['border-width']))[0];
    if (out['border-color']) out['border-top-color'] = out['border-top-color'] || box(parts(out['border-color']))[0];
    if (out['border-style']) out['border-top-style'] = out['border-top-style'] || box(parts(out['border-style']))[0];
    if (out.gap) {
      const p = parts(out.gap);
      out['row-gap'] = out['row-gap'] || p[0];
      out['column-gap'] = out['column-gap'] || (p[1] || p[0]);
    }
    if (out.outline) {
      const c = classifyBorder(parts(out.outline));
      if (c.width) out['outline-width'] = c.width;
      if (c.style) out['outline-style'] = c.style;
      if (c.color) out['outline-color'] = c.color;
    }
    if (out.background && !out['background-color']) {
      // Single-colour `background: var(--al-theme-color-…)` becomes the fill token.
      // Gradients (skeleton, list fades, range track) are kept under background-image
      // instead — binding a gradient's first var() as a SOLID fill would be a lie.
      if (/gradient|url\(/i.test(out.background)) out['background-image'] = out.background;
      else out['background-color'] = out.background;
    }
    for (const k of Object.keys(out)) if (out[k] === '') delete out[k];
    return out;
  }

  const hosts = () => [...document.querySelectorAll('.case')].map((w) => w.firstElementChild).filter(Boolean);

  function shadowRoots(node, out) {
    out = out || [];
    const walk = (n) => {
      if (n.shadowRoot) { out.push(n.shadowRoot); for (const c of n.shadowRoot.querySelectorAll('*')) walk(c); }
      for (const c of n.children || []) walk(c);
    };
    walk(node);
    return out;
  }

  /** Flatten a shadow root's rules to [{sel, style, order}], honouring @media. */
  function rulesOf(sr) {
    const out = [];
    let order = 0;
    const visit = (rule) => {
      if (rule.cssRules && !rule.selectorText) {
        if (rule.media && !window.matchMedia(rule.media.mediaText).matches) return;
        for (const r of rule.cssRules) visit(r);
        return;
      }
      if (!rule.selectorText) return;
      out.push({ sel: rule.selectorText, style: rule.style, order: order++ });
    };
    for (const sheet of sr.adoptedStyleSheets || []) {
      let top;
      try { top = sheet.cssRules; } catch (e) { continue; }
      for (const r of top) visit(r);
    }
    return out;
  }

  /** Approximate specificity: [ids, classes+pseudo-classes+attrs, elements]. */
  function spec(sel) {
    const s = sel.replace(/::[a-z-]+/g, '');
    const ids = (s.match(/#[\w-]+/g) || []).length;
    const cls = (s.match(/\.[\w-]+|\[[^\]]+\]|:(?!not|is|where)[\w-]+/g) || []).length;
    const els = (s.match(/(^|[\s>+~(])[a-z][\w-]*/gi) || []).length;
    return ids * 10000 + cls * 100 + els;
  }

  /**
   * Specificity of a selector LIST against one element: the highest of the
   * complex selectors that match it, never the sum of all of them. Summing
   * ranked `:focus-visible, :hover { outline: none }` over the later
   * `:focus-visible { outline: ring }` and `:disabled, :disabled:focus,
   * :disabled:hover` over `.al-is-active` (al-calendar, 2026-11-30): the
   * browser draws the ring and keeps a disabled active day's fill.
   */
  function specFor(el, sel) {
    const list = [];
    let d = 0, start = 0;
    for (let i = 0; i < sel.length; i++) {
      const c = sel[i];
      if (c === '(' || c === '[') d++;
      else if (c === ')' || c === ']') d--;
      else if (c === ',' && d === 0) { list.push(sel.slice(start, i)); start = i + 1; }
    }
    list.push(sel.slice(start));
    if (list.length === 1) return spec(sel);
    let best = -1;
    for (const one of list) {
      let hit = false;
      try { hit = el.matches(one); } catch (e) { continue; }
      if (hit) best = Math.max(best, spec(one));
    }
    return best < 0 ? spec(sel) : best;
  }

  /**
   * Authored declarations that apply to `el`, last-wins by (specificity, order).
   * Returns { prop: authoredValue } where authoredValue may be `var(--al-…)`.
   */
  function authored(el, rules) {
    const best = {};
    for (const r of rules) {
      let hit = false;
      try { hit = el.matches(r.sel); } catch (e) { continue; }
      if (!hit) continue;
      const rank = specFor(el, r.sel) * 100000 + r.order;
      // Iterating a CSSStyleDeclaration yields LONGHANDS. When a shorthand contains a
      // var() the browser cannot expand it at parse time — the longhands become
      // "pending substitution" and getPropertyValue returns ''. So probe the shorthands
      // explicitly too, otherwise `padding: var(--hook, var(--tok) var(--tok))` is lost.
      const decl = {};
      for (const prop of new Set([...r.style, ...PROPS])) {
        if (!PROPS.includes(prop)) continue;
        const value = r.style.getPropertyValue(prop).trim();
        if (value) decl[prop] = unwrapVar(el, value);
      }
      // Expand PER RULE, before merging. Expanding after the merge lets a base rule's
      // `border: none` longhands outrank a more specific rule's `border:` shorthand,
      // which is exactly how the tertiary button lost its border.
      const expanded = expand(decl);
      for (const [prop, value] of Object.entries(expanded)) {
        // !important is PER DECLARATION, not per rule. Computing it per rule meant a
        // single `!important` anywhere in `.al-c-button` promoted every property in that
        // rule above all others — which is why the base rule kept beating the hover and
        // variant rules no matter how specificity was ranked.
        const prio = r.style.getPropertyPriority(prop) === 'important'
          || (SHORTHAND_OF[prop] && r.style.getPropertyPriority(SHORTHAND_OF[prop]) === 'important');
        (best[prop] = best[prop] || []).push({ value, score: (prio ? 1e12 : 0) + rank });
      }
    }
    for (const k of Object.keys(best)) best[k].sort((a, b) => b.score - a.score);
    return best; // { prop: [{value, score}, …] highest-ranked first }
  }

  /**
   * Choose among candidate declarations using the COMPUTED value as arbiter.
   *
   * Emulating the cascade exactly (layers, specificity ties, shorthand-vs-longhand
   * precedence) is a rabbit hole — a base `border: none` kept beating a more specific
   * `border: var(--tok) solid var(--tok)` no matter how the ranking was tweaked. But the
   * browser has already done the cascade for us: `getComputedStyle` IS the answer.
   *
   * So: rank is only a hint. The winner is the highest-ranked candidate whose resolved
   * value actually equals what the browser computed. That makes token recovery immune
   * to cascade-emulation bugs, and any property where no candidate matches is reported
   * rather than silently guessed.
   */
  const ROOT_PX = 16;

  /** Colour -> [r,g,b,a] 0-255, from `#rgb`, `#rrggbb[aa]` or `rgb()/rgba()`. */
  function asColor(v) {
    const s = String(v).trim();
    let m = s.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      let h = m[1];
      if (h.length === 3) h = h.split('').map((c) => c + c).join('');
      if (h.length === 6) h += 'ff';
      if (h.length !== 8) return null;
      return [0, 2, 4, 6].map((i) => parseInt(h.slice(i, i + 2), 16));
    }
    m = s.match(/^rgba?\(([^)]+)\)$/i);
    if (m) {
      const p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat);
      return [Math.round(p[0]), Math.round(p[1]), Math.round(p[2]), Math.round((p[3] === undefined ? 1 : p[3]) * 255)];
    }
    return null;
  }

  /** Length -> px number. Handles px / rem / em / unitless. */
  function asPx(v, el) {
    const s = String(v).trim();
    let m = s.match(/^(-?[\d.]+)px$/);
    if (m) return parseFloat(m[1]);
    m = s.match(/^(-?[\d.]+)rem$/);
    if (m) return parseFloat(m[1]) * ROOT_PX;
    m = s.match(/^(-?[\d.]+)em$/);
    if (m) return parseFloat(m[1]) * parseFloat(getComputedStyle(el).fontSize);
    m = s.match(/^(-?[\d.]+)$/);
    if (m) return parseFloat(m[1]);
    return null;
  }

  /**
   * Do a candidate's resolved value and the browser's computed value agree?
   * They are rarely string-identical: a token holds `#4375ff` while the computed style
   * reports `rgb(67, 117, 255)`, and `1rem` computes to `16px`. Compare by TYPE.
   */
  function sameValue(el, resolved, target) {
    const rc = asColor(resolved), tc = asColor(target);
    if (rc && tc) return rc[0] === tc[0] && rc[1] === tc[1] && rc[2] === tc[2] && Math.abs(rc[3] - tc[3]) <= 1;
    const rp = asPx(resolved, el), tp = asPx(target, el);
    if (rp !== null && tp !== null) return Math.abs(rp - tp) < 0.5;
    return String(resolved).trim().toLowerCase() === String(target).trim().toLowerCase();
  }

  function pick(el, candidates, computedValue) {
    if (!candidates || !candidates.length) return null;
    const cs = getComputedStyle(el);
    for (const c of candidates) {
      const m = c.value.match(/var\(\s*(--[a-z0-9-]+)/i);
      const resolved = m ? cs.getPropertyValue(m[1]).trim() : c.value;
      if (sameValue(el, resolved, computedValue)) return c;
    }
    return null;
  }

  /**
   * Resolve a `var()` fallback chain down to the declaration that actually applies.
   *
   * The SCSS routes almost everything through a per-component override hook:
   *   padding: var(--al-button-padding, var(--al-theme-space-xs) var(--al-theme-space));
   * `--al-button-padding` is deliberately undefined, so the REAL tokens live in the
   * fallback. Taking the first `var()` name would record `button-padding` — a hook, not
   * a token — and lose the spacing entirely. So: if the custom property is defined on
   * this element, that is the token; otherwise recurse into the fallback.
   */
  function unwrapVar(el, value, depth) {
    depth = depth || 0;
    if (typeof value !== 'string' || depth > 6) return value;
    // Scan LEFT-TO-RIGHT, consuming each var() exactly once. The earlier version
    // re-recursed on the whole string from index 0, so an already-resolved first
    // var() burned one depth level per pass and the depth cap was hit before any
    // LATER var() in the same shorthand was reached — which is how
    // `outline: var(width) solid var(--al-theme-color-focus-ring, fallback)` kept
    // the undefined focus-ring hook instead of unwrapping to its fallback token.
    let out = '';
    let rest = value;
    for (;;) {
      const i = rest.indexOf('var(');
      if (i === -1) { out += rest; break; }
      out += rest.slice(0, i);
      let d = 0, end = -1;
      for (let j = i; j < rest.length; j++) {
        if (rest[j] === '(') d++;
        else if (rest[j] === ')') { d--; if (d === 0) { end = j; break; } }
      }
      if (end === -1) { out += rest.slice(i); break; }
      const inner = rest.slice(i + 4, end);
      const comma = (() => { let dd = 0; for (let j = 0; j < inner.length; j++) { const c = inner[j]; if (c === '(') dd++; else if (c === ')') dd--; else if (c === ',' && dd === 0) return j; } return -1; })();
      const name = (comma === -1 ? inner : inner.slice(0, comma)).trim();
      const fallback = comma === -1 ? '' : inner.slice(comma + 1).trim();
      const defined = getComputedStyle(el).getPropertyValue(name).trim();
      out += defined !== '' ? 'var(' + name + ')' : unwrapVar(el, fallback, depth + 1);
      rest = rest.slice(end + 1);
    }
    return out;
  }

  /** `var(--al-theme-color-background-primary-default)` -> `theme-color-background-primary-default`. */
  function tokenOf(value) {
    if (typeof value !== 'string') return null;
    const m = value.match(/var\(\s*--al-([a-z0-9-]+)/i);
    return m ? m[1] : null;
  }

  const px = (v) => (typeof v === 'string' && v.endsWith('px') ? parseFloat(v) : v);

  function describe(el, rootBox, rules, arbitrate) {
    const cs = getComputedStyle(el);
    const b = el.getBoundingClientRect();
    const cands = authored(el, rules);
    // Computed values, keyed the same way as the candidate properties, so `pick()` can
    // arbitrate each one against what the browser actually resolved.
    const computedFor = {
      'background-color': cs.backgroundColor, 'color': cs.color, 'opacity': cs.opacity,
      'border-top-width': cs.borderTopWidth, 'border-top-color': cs.borderTopColor,
      'border-top-left-radius': cs.borderTopLeftRadius, 'border-top-right-radius': cs.borderTopRightRadius,
      'border-bottom-right-radius': cs.borderBottomRightRadius, 'border-bottom-left-radius': cs.borderBottomLeftRadius,
      'padding-top': cs.paddingTop, 'padding-right': cs.paddingRight,
      'padding-bottom': cs.paddingBottom, 'padding-left': cs.paddingLeft,
      'column-gap': cs.columnGap === 'normal' ? '0px' : cs.columnGap,
      'row-gap': cs.rowGap === 'normal' ? '0px' : cs.rowGap,
      'font-size': cs.fontSize, 'font-weight': cs.fontWeight, 'line-height': cs.lineHeight,
      'letter-spacing': cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing,
      'outline-width': cs.outlineWidth, 'outline-color': cs.outlineColor, 'outline-offset': cs.outlineOffset,
    };
    const auth = {};
    const tokens = {};
    let chains = null;
    const unmatched = [];
    for (const [prop, list] of Object.entries(cands)) {
      const expected = computedFor[prop];
      // Properties we cannot read back (shorthands, style keywords) keep the top-ranked
      // candidate; everything else is arbitrated against the computed value.
      // Arbitration only works for the DEFAULT state: for hover/focus/active/disabled
      // the browser's computed value is still the default one (we never apply the
      // pseudo-class), so it would reject the state's own rule. When it cannot decide,
      // fall back to the highest-ranked candidate.
      // Only the DEFAULT state may be arbitrated. In hover/focus/active/disabled the
      // computed value is still the default, so arbitration would actively pick the BASE
      // rule over the state's own rule — the exact opposite of what we want.
      let chosen = (arbitrate && expected !== undefined) ? pick(el, list, expected) : null;
      if (!chosen) { chosen = list[0]; if (arbitrate && expected !== undefined) unmatched.push(prop); }
      auth[prop] = chosen.value;
      const t = tokenOf(chosen.value);
      if (t) tokens[prop] = t;
      // A private hook (--al-chart-series-color) names no token: keep what it aliases.
      if (t && (prop === 'background-color' || prop === 'color')) {
        const chain = varChain(el, chosen.value);
        if (chain.length > 1) (chains || (chains = {}))[prop] = chain;
      }
    }
    return {
      ...(chains ? { chains } : {}),
      tag: el.tagName.toLowerCase(),
      cls: (typeof el.className === 'string' ? el.className : '').split(' ').filter((c) => c && c !== FORCE).join(' '),
      x: Math.round((b.left - rootBox.left) * 100) / 100,
      y: Math.round((b.top - rootBox.top) * 100) / 100,
      w: Math.round(b.width * 100) / 100,
      h: Math.round(b.height * 100) / 100,
      computed: {
        // `dir` is flex-direction, which computes to its initial value 'row'
        // on every NON-flex element — meaningless there. Consumers must gate
        // it on `display` (see layoutAxisFor in build-set-code.mjs).
        display: cs.display, dir: cs.flexDirection, align: cs.alignItems, justify: cs.justifyContent,
        // Recorded only when it actually wraps: `nowrap` is the initial value
        // on every element, so storing it unconditionally would add a dead
        // key to all ~680 anatomy nodes in the contract set.
        wrap: cs.flexWrap === 'wrap' || cs.flexWrap === 'wrap-reverse' ? cs.flexWrap : null,
        // flex-grow, recorded only when non-zero (same discipline as `wrap`:
        // 0 is the initial value on every element). This is the ONE CSS fact
        // that means "fill the container" — without it a generator can only
        // hug, which is the top recurring defect in the generated Figma sets
        // (a filling message renders at its max-content width and overflows).
        grow: (parseFloat(cs.flexGrow) || 0) > 0 ? (parseFloat(cs.flexGrow) || 0) : null,
        // align-self, recorded only when the child OVERRIDES its parent's
        // cross-axis alignment ('auto' is the initial value on every element,
        // 'normal' the resolved default — same null-at-initial discipline as
        // wrap/grow). Consumers combine it with the PARENT's align: a child
        // that opts out of stretch (align-self: flex-start) must not FILL
        // even under a stretching parent (spec 2026-08-28-layout-fill-and-
        // grow-facts).
        alignSelf: cs.alignSelf && cs.alignSelf !== 'auto' && cs.alignSelf !== 'normal' ? cs.alignSelf : null,
        // flex/grid `order`, recorded only when non-zero (0 is the initial
        // value; same null-at-initial discipline). The anatomy is kept in DOM
        // order, so without it a reordered item is drawn where the markup puts
        // it (al-card inline's actions row, order: 4, sat before the footer).
        order: (parseInt(cs.order, 10) || 0) !== 0 ? parseInt(cs.order, 10) : null,
        // overflow-x / overflow-y as COMPUTED, recorded only when either axis
        // is not 'visible' (the initial value; same null-at-initial discipline
        // as wrap/grow/alignSelf). It is the one fact that says a box clips its
        // content: build-set-code.mjs sets clipsContent from it and nowhere
        // else, because createFrame clips by default while a CSS box paints its
        // overflow (focus halos and error rings on nested fields were cut at
        // plain wrapper edges, repair-input 2026-11-30). UA sheets count: a
        // textarea computes overflow auto.
        overflow: cs.overflowX !== 'visible' || cs.overflowY !== 'visible' ? [cs.overflowX, cs.overflowY] : null,
        pos: cs.position, vis: cs.visibility, opacityRaw: cs.opacity,
        gap: cs.columnGap === 'normal' ? 0 : px(cs.columnGap),
        pad: [px(cs.paddingTop), px(cs.paddingRight), px(cs.paddingBottom), px(cs.paddingLeft)],
        bg: cs.backgroundColor, fc: cs.color,
        // The hero's whole backdrop is a repeating gradient LATTICE, not a fill.
        // Probing only background-color loses it and the section reads as flat black.
        bgImage: cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage : null,
        bgSize: cs.backgroundSize && cs.backgroundSize !== 'auto' ? cs.backgroundSize : null,
        bw: px(cs.borderTopWidth), bc: cs.borderTopColor, bstyle: cs.borderTopStyle,
        // Per-side border widths (footer round 3): a divider is border-top
        // ONLY — collapsing to the top width rendered full boxes around the
        // footer's quote and legal rows.
        bw4: [px(cs.borderTopWidth), px(cs.borderRightWidth), px(cs.borderBottomWidth), px(cs.borderLeftWidth)],
        r: [px(cs.borderTopLeftRadius), px(cs.borderTopRightRadius), px(cs.borderBottomRightRadius), px(cs.borderBottomLeftRadius)],
        op: parseFloat(cs.opacity),
        shadow: cs.boxShadow === 'none' ? null : cs.boxShadow,
        ff: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
        fs: px(cs.fontSize), fw: cs.fontWeight, lh: px(cs.lineHeight),
        ls: cs.letterSpacing === 'normal' ? 0 : px(cs.letterSpacing),
        td: cs.textDecorationLine,
      },
      authored: auth,
      tokens,
      unmatched,
    };
  }

  /**
   * A nested al-* custom element -> an INSTANCE BOUNDARY node. The host element carries
   * what the Figma instance needs: attributes pick the variant, light-DOM text fills the
   * Text property, and the host's own rect is the placement box. The inner shadow tree is
   * still walked so a component missing from Figma can fall back to a flattened build.
   */
  function boundary(child, rootBox, depth, arbitrate) {
    // The HOST's box is what takes part in the parent's layout. A hidden host that is
    // out of flow (al-search's closed dropdown panel: visibility hidden + absolute)
    // reserves nothing, so its inner tree must not come back as a spacer (see tree()).
    const hcs = getComputedStyle(child);
    if ((hcs.visibility === 'hidden' || hcs.visibility === 'collapse') && (hcs.position === 'absolute' || hcs.position === 'fixed')) return null;
    const innerRules = rulesOf(child.shadowRoot);
    const inner = [...child.shadowRoot.children].find((n) => n.tagName !== 'STYLE');
    const sub = inner ? tree(inner, rootBox, innerRules, depth + 1, arbitrate) : null;
    if (!sub) return null;
    // The HOST's margin is what spaces this instance inside its parent (the outer
    // rules, or the host's own :host rules); the inner root's margin is internal to
    // the nested component's own set, so the host's facts replace it here. A
    // display:contents host generates no box (al-stat's :host): its inner root IS
    // the box in the parent's layout, so that root keeps its own margin.
    if (hcs.display !== 'contents') applyMargin(sub, marginFacts(child, hcs), !sub.spacer);
    sub.host = child.tagName.toLowerCase();
    const ha = {};
    for (const a of child.attributes) ha[a.name] = a.value;
    sub.hostAttrs = ha;
    const hb = child.getBoundingClientRect();
    sub.hostBox = {
      x: Math.round((hb.left - rootBox.left) * 100) / 100,
      y: Math.round((hb.top - rootBox.top) * 100) / 100,
      w: Math.round(hb.width * 100) / 100,
      h: Math.round(hb.height * 100) / 100,
    };
    const ht = (child.textContent || '').trim();
    if (ht) sub.hostText = ht;
    // Which NAMED slots the host actually fills. Figma models optional slots as BOOLEAN
    // properties (Button's 'Slot Before' / 'Slot After'), and an instance inherits the
    // default variant's value — so a button with no icon still renders the default
    // variant's icons unless we explicitly turn them off. Presence has to be measured.
    const named = [];
    for (const c of child.children) {
      const sn = c.getAttribute && c.getAttribute('slot');
      if (sn && named.indexOf(sn) === -1) named.push(sn);
    }
    sub.hostSlots = named;
    // An OUT-OF-FLOW host (al-toast's close al-button: position absolute, anchored
    // top-right by inset-inline-end / inset-block-start). The host is the box the
    // composite positions; the inner root walked above stays in flow inside it, so
    // its own `pos` says nothing about the host. Recorded only for absolute/fixed
    // (the null-at-initial discipline), with the sides its insets anchor.
    if (hcs.position === 'absolute' || hcs.position === 'fixed') {
      sub.hostPos = hcs.position;
      const hostAnchors = insetSides(child, hcs);
      if (hostAnchors) sub.hostInset = hostAnchors;
    }
    return sub;
  }

  // Depth cap. 6 is right for a COMPONENT (its own shadow tree is shallow) and far too
  // shallow for a PAGE SECTION: the Southleft hero nests
  // section > layout > layout > grid > layout > text-block, so its buttons and token
  // chips sat below the cut and vanished. __section raises it; components keep 6.
  let MAX_DEPTH = 6;
  window.__setMaxDepth = (n) => { MAX_DEPTH = Number(n) || 6; };


  /**
   * ::before / ::after that PAINT, with a derived box.
   *
   * A pseudo-element has no node, so a DOM walk cannot see it (skill trap 17) — which is
   * why `.sl-section-rule`'s numbered hairline was missing from every built frame. There
   * is no API for a pseudo's geometry either, but the common decorative case is a flex
   * child: ::before takes the space from the parent's content edge to the first real
   * child, ::after from the last real child to the content end. Derive exactly that, and
   * emit nothing when the shape is not a horizontal flex row we can reason about.
   */
  function pseudoBoxes(el, cs) {
    const out = [];
    for (const which of ['::before', '::after']) {
      let p;
      try { p = getComputedStyle(el, which); } catch (e) { continue; }
      if (!p || p.content === 'none' || p.display === 'none') continue;
      const bg = p.backgroundColor;
      const paints = (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent')
        || (p.backgroundImage && p.backgroundImage !== 'none');
      if (!paints) continue;
      if (cs.display !== 'flex' && cs.display !== 'inline-flex') continue;
      if ((cs.flexDirection || 'row').indexOf('row') !== 0) continue;

      const pr = el.getBoundingClientRect();
      const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
      const contentL = pr.left + padL, contentR = pr.right - padR;
      const gap = parseFloat(cs.columnGap) || 0;
      const rects = [...el.children]
        .map((c) => c.getBoundingClientRect())
        .filter((r) => r.width > 0 || r.height > 0)
        .sort((a, b) => a.left - b.left);
      if (!rects.length) continue;

      const thick = parseFloat(p.blockSize || p.height) || 1;
      const x = which === '::before' ? contentL : rects[rects.length - 1].right + gap;
      const right = which === '::before' ? rects[0].left - gap : contentR;
      const w = right - x;
      if (!(w > 0.5)) continue;
      // RELATIVE TO THE OWNING ELEMENT. Everything else in the tree is stored relative
      // to the section root, so emitting viewport coordinates here made the builder
      // subtract a relative value from an absolute one — the rules landed at y=1411
      // inside a 190px frame and were clipped out of sight.
      out.push({
        which,
        x: x - pr.left, y: (pr.height - thick) / 2,
        w, h: thick,
        bg, bgImage: p.backgroundImage !== 'none' ? p.backgroundImage : null,
      });
    }
    return out.length ? out : undefined;
  }

  /* ---------- STRUCTURED PAINT FACTS (2026-11-29) -------------------------------
   * Four things a component paints that the per-property token walk above cannot
   * express, found while preparing 22 components for generation. Each is recorded ONLY
   * on a node that has it (the null-at-initial discipline of wrap/grow), so a node
   * without one serializes exactly as before, and each carries TOKEN provenance read
   * from the authored CSS, never inferred from a colour:
   *
   *   node.gradients  background-image gradients as stops (token + resolved colour +
   *                   position). The skeleton fill is `background: linear-gradient(…)`
   *                   and was kept only as a computed string, so a generated set
   *                   painted nothing and logged no miss.
   *   node.shadow     box-shadow as layers (x/y/blur/spread/colour/inset). The token
   *                   was already recorded under tokens['box-shadow'] (it names a
   *                   Figma EFFECT STYLE, not a variable), but no geometry was.
   *   node.svg        an inline <svg> as viewBox + one path per shape, each with its
   *                   fill/stroke paint resolved to the custom-property CHAIN it came
   *                   from (presentation attribute, stylesheet rule or currentColor).
   *                   The logo's two-colour wordmark and the spinner's wedges were
   *                   `path` leaves with no paint and no geometry.
   *   node.spacer     a visibility:hidden node that still takes layout space. These
   *                   were dropped, so a last stepper item hugged 36px where the
   *                   browser keeps 136px.
   * Paint/gradient facts are taken in the DEFAULT state only (`arbitrate`), the same
   * gate as token arbitration: the contract samples default rows for anatomy and
   * diffs only token maps across states. */
  const SVG_NS = 'http://www.w3.org/2000/svg';

  /** Split on a top-level separator, keeping `fn(a, b)` groups whole. */
  function splitTop(value, sep) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of String(value)) {
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === sep && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  // Per-__spec caches: rule lists per root, rebuilt source rules per shadow root, and
  // declOn() results per (property, element) — a token lookup walks to :root and
  // matches every document rule on the way, for every shape that uses that token.
  let RULES_BY_ROOT = new Map();
  let RAW_RULES = new Map();
  let DECLS = new Map();
  function resetFactCaches() { RULES_BY_ROOT = new Map(); RAW_RULES = new Map(); DECLS = new Map(); }

  /** The rules visible to `node`'s own tree: its shadow root's adopted sheets, or the
   * document's sheets for light DOM. */
  function rulesFor(node) {
    const root = node.getRootNode && node.getRootNode();
    if (!root) return [];
    if (!RULES_BY_ROOT.has(root)) RULES_BY_ROOT.set(root, root.host ? rulesOf(root) : docRules());
    return RULES_BY_ROOT.get(root);
  }

  /** A selector list's `:host` / `:host(<sel>)` parts, rewritten to test the host
   * element itself; parts that reach past the host (`:host .x`) are not the host's. */
  function hostSelector(sel) {
    const keep = [];
    for (const part of splitTop(sel, ',')) {
      if (part === ':host') keep.push('*');
      else {
        const m = part.match(/^:host\((.+)\)$/);
        if (m) keep.push(m[1]);
      }
    }
    return keep.length ? keep.join(', ') : null;
  }

  /** The winning declaration of `prop` on element `n` itself: inline style, then the
   * rules of n's own tree, then (lower: the outer context wins over :host) its shadow
   * root's :host rules. Custom properties keep their raw text, so this is also how a
   * hook like `--al-icon-fill: var(--al-theme-color-content-success-default)` is read. */
  function declOn(n, prop) {
    if (!n || n.nodeType !== 1) return null;
    if (!DECLS.has(prop)) DECLS.set(prop, new Map());
    const memo = DECLS.get(prop);
    if (!memo.has(n)) memo.set(n, declOnUncached(n, prop));
    return memo.get(n);
  }
  function declOnUncached(n, prop) {
    if (n.style && n.style.getPropertyValue) {
      const v = n.style.getPropertyValue(prop).trim();
      if (v) return { value: v, src: 'style' };
    }
    const best = (list, selOf) => {
      let hit = null;
      for (const r of list) {
        const sel = selOf(r);
        if (!sel) continue;
        let ok = false;
        try { ok = n.matches(sel); } catch (e) { continue; }
        if (!ok) continue;
        const v = r.style.getPropertyValue(prop).trim();
        if (!v) continue;
        const score = (r.style.getPropertyPriority(prop) === 'important' ? 1e12 : 0) + spec(sel) * 100000 + r.order;
        if (!hit || score >= hit.score) hit = { value: v, src: 'rule', score };
      }
      return hit;
    };
    const outer = best(rulesFor(n), (r) => r.sel);
    if (outer) return { value: outer.value, src: outer.src };
    if (n.shadowRoot) {
      const host = best(rulesOf(n.shadowRoot), (r) => hostSelector(r.sel));
      if (host) return { value: host.value, src: host.src };
    }
    return null;
  }

  /** Flattened-tree parent: a slotted node inherits from its slot, a shadow root's
   * top-level element from the host. */
  function parentOf(n) {
    return n.assignedSlot || n.parentElement || (n.parentNode && n.parentNode.host) || null;
  }

  /** Nearest ancestor-or-self of `n` declaring custom property `name`: { value, el }. */
  function customPropDecl(n, name) {
    for (let m = n; m; m = parentOf(m)) {
      const d = declOn(m, name);
      if (d) return { value: d.value, el: m };
    }
    return null;
  }

  /** Follow a value's var() references through the declarations that define them and
   * return the custom-property NAMES visited, outermost first (`--al-` stripped):
   * `var(--al-icon-fill)` -> ['icon-fill', 'theme-color-content-success-default', …].
   * Component HOOKS (icon-fill, panel-box-shadow) and design TOKENS look alike here;
   * the Node side keeps the first name its token table knows. Capped at 4 hops. */
  function varChain(at, value) {
    const chain = [];
    let v = unwrapVar(at, value);
    let n = at;
    for (let i = 0; i < 4; i++) {
      const name = tokenOf(v);
      if (!name) break;
      chain.push(name);
      const d = customPropDecl(n, '--al-' + name);
      if (!d) break;
      const next = unwrapVar(d.el, d.value);
      if (!/var\(/i.test(next)) break;
      v = next;
      n = d.el;
    }
    return chain;
  }

  /** Where an INHERITED property's value on `el` is declared: the nearest
   * ancestor-or-self with a style/rule declaration, or (SVG) a presentation attribute,
   * which beats inheritance but loses to any rule matching the same element. */
  function inheritedDecl(el, prop) {
    for (let n = el; n; n = parentOf(n)) {
      const d = declOn(n, prop);
      if (d) return { ...d, el: n };
      if (n.namespaceURI === SVG_NS && n.getAttribute) {
        const a = (n.getAttribute(prop) || '').trim();
        if (a && a !== 'inherit') return { value: a, src: 'attr', el: n };
      }
    }
    return null;
  }

  /** An SVG paint (fill / stroke) with its provenance. `css` is the resolved paint;
   * `chain` the custom properties it came through; `currentColor` when it resolved
   * through the inherited text colour. Null when nothing is painted. */
  function paintOf(el, prop) {
    const css = getComputedStyle(el).getPropertyValue(prop).trim();
    if (!css || css === 'none') return null;
    const out = { css };
    const d = inheritedDecl(el, prop);
    if (!d) return out; // the initial black, authored nowhere
    out.src = d.src;
    let at = d.el;
    let v = unwrapVar(at, d.value).trim();
    if (/^currentcolor$/i.test(v)) {
      out.currentColor = true;
      // currentColor resolves against the colour of the element USING it.
      const c = inheritedDecl(el, 'color');
      if (!c) return out;
      at = c.el;
      v = c.value;
    }
    const chain = varChain(at, v);
    if (chain.length) out.chain = chain;
    return out;
  }

  const num = (v) => {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : 0;
  };
  const r2 = (n) => Math.round(n * 100) / 100;

  /** One SVG basic shape as path data, from its geometry attributes. Null when the
   * shape uses units this cannot resolve (percentages) or is not a shape. */
  function shapePath(c) {
    const tag = c.tagName.toLowerCase();
    const a = (k) => c.getAttribute(k);
    if ([...c.attributes].some((x) => /^(x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height)$/.test(x.name) && /%/.test(x.value))) return null;
    if (tag === 'path') return a('d') || null;
    if (tag === 'line') return `M${num(a('x1'))} ${num(a('y1'))}L${num(a('x2'))} ${num(a('y2'))}`;
    if (tag === 'polyline' || tag === 'polygon') {
      const p = (a('points') || '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
      if (p.length < 4) return null;
      let d = `M${p[0]} ${p[1]}`;
      for (let i = 2; i + 1 < p.length; i += 2) d += `L${p[i]} ${p[i + 1]}`;
      return tag === 'polygon' ? d + 'Z' : d;
    }
    if (tag === 'circle' || tag === 'ellipse') {
      const cx = num(a('cx')), cy = num(a('cy'));
      const rx = tag === 'circle' ? num(a('r')) : num(a('rx'));
      const ry = tag === 'circle' ? rx : num(a('ry'));
      if (!(rx > 0 && ry > 0)) return null;
      return `M${r2(cx - rx)} ${cy}A${rx} ${ry} 0 1 0 ${r2(cx + rx)} ${cy}A${rx} ${ry} 0 1 0 ${r2(cx - rx)} ${cy}Z`;
    }
    if (tag === 'rect') {
      const x = num(a('x')), y = num(a('y')), w = num(a('width')), h = num(a('height'));
      if (!(w > 0 && h > 0)) return null;
      let rx = a('rx') !== null ? num(a('rx')) : null;
      let ry = a('ry') !== null ? num(a('ry')) : null;
      if (rx === null) rx = ry || 0;
      if (ry === null) ry = rx;
      rx = Math.min(rx, w / 2); ry = Math.min(ry, h / 2);
      if (!rx || !ry) return `M${x} ${y}H${r2(x + w)}V${r2(y + h)}H${x}Z`;
      return `M${r2(x + rx)} ${y}H${r2(x + w - rx)}A${rx} ${ry} 0 0 1 ${r2(x + w)} ${r2(y + ry)}`
        + `V${r2(y + h - ry)}A${rx} ${ry} 0 0 1 ${r2(x + w - rx)} ${r2(y + h)}`
        + `H${r2(x + rx)}A${rx} ${ry} 0 0 1 ${x} ${r2(y + h - ry)}`
        + `V${r2(y + ry)}A${rx} ${ry} 0 0 1 ${r2(x + rx)} ${y}Z`;
    }
    return null;
  }

  /** The `transform` of a shape composed with its ancestor groups up to the <svg>, as
   * [a, b, c, d, e, f]; null when it is the identity. */
  function shapeMatrix(c, svg) {
    let m = new DOMMatrix();
    for (let n = c; n && n !== svg; n = n.parentElement) {
      const list = n.transform && n.transform.baseVal;
      if (!list || !list.numberOfItems) continue;
      const t = list.consolidate();
      if (!t) continue;
      const k = t.matrix;
      m = new DOMMatrix([k.a, k.b, k.c, k.d, k.e, k.f]).multiply(m);
    }
    if (m.isIdentity) return null;
    return [m.a, m.b, m.c, m.d, m.e, m.f].map((v) => Math.round(v * 10000) / 10000);
  }

  const SVG_SKIP = new Set(['defs', 'title', 'desc', 'style', 'metadata', 'clippath', 'mask', 'lineargradient', 'radialgradient', 'pattern', 'symbol', 'marker', 'filter']);
  const SVG_SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);

  /** An inline <svg> as vector facts: viewBox + every painted shape as path data with
   * its resolved paint. Elements it cannot express (text, use, image, foreignObject,
   * percentage geometry) are NAMED in `unsupported`, never silently dropped. */
  /** One <text> inside an <svg>: its string, its box relative to the svg, type and paint. */
  function svgTextFact(el, svg) {
    const s = (el.textContent || '').trim();
    const r = el.getBoundingClientRect();
    const o = svg.getBoundingClientRect();
    if (!s || !(r.width > 0.5 && r.height > 0.5)) return null;
    const cs = getComputedStyle(el);
    const r2 = (v) => Math.round(v * 100) / 100;
    return {
      text: s, x: r2(r.left - o.left), y: r2(r.top - o.top), w: r2(r.width), h: r2(r.height),
      fsPx: parseFloat(cs.fontSize) || null, ffCss: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
      fwCss: cs.fontWeight, fill: paintOf(el, 'fill'),
    };
  }

  function svgFact(svg) {
    const shapes = [];
    const unsupported = [], texts = [];
    const walk = (n) => {
      for (const c of n.children) {
        const tag = c.tagName.toLowerCase();
        if (SVG_SKIP.has(tag)) continue;
        const ccs = getComputedStyle(c);
        if (ccs.display === 'none' || ccs.visibility === 'hidden') continue;
        if (tag === 'g' || tag === 'a') { walk(c); continue; }
        // A nested <svg> whose viewBox is its own x, y, width and height maps 1:1 onto
        // the parent's coordinates (the chart clip): walk it like a group.
        if (tag === 'svg' && (c.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number).join(' ')
          === ['x', 'y', 'width', 'height'].map((k) => num(c.getAttribute(k))).join(' ')) { walk(c); continue; }
        if (tag === 'text') { const tf = svgTextFact(c, svg); if (tf) texts.push(tf); continue; }
        if (!SVG_SHAPES.has(tag)) { unsupported.push(tag); continue; }
        const d = shapePath(c);
        if (!d) { unsupported.push(tag); continue; }
        const shape = { tag, d };
        const fill = paintOf(c, 'fill');
        if (fill) shape.fill = fill;
        const stroke = paintOf(c, 'stroke');
        if (stroke) {
          shape.stroke = stroke;
          shape.strokeWidth = num(ccs.strokeWidth);
          if (ccs.strokeLinecap && ccs.strokeLinecap !== 'butt') shape.linecap = ccs.strokeLinecap;
          if (ccs.strokeLinejoin && ccs.strokeLinejoin !== 'miter') shape.linejoin = ccs.strokeLinejoin;
        }
        if (ccs.fillRule === 'evenodd') shape.fillRule = 'evenodd';
        const m = shapeMatrix(c, svg);
        if (m) shape.matrix = m;
        // A running animation makes computed opacity a snapshot of a moment, so it is
        // never recorded for an animated shape — only the animation's name is.
        if (ccs.animationName && ccs.animationName !== 'none') shape.animation = ccs.animationName;
        else {
          const op = parseFloat(ccs.opacity);
          if (Number.isFinite(op) && op < 1) shape.opacity = op;
          const fo = parseFloat(ccs.fillOpacity);
          if (Number.isFinite(fo) && fo < 1) shape.fillOpacity = fo;
        }
        shapes.push(shape);
      }
    };
    walk(svg);
    const fact = { viewBox: svg.getAttribute('viewBox') || null, shapes };
    if (texts.length) fact.texts = texts;
    const par = svg.getAttribute('preserveAspectRatio');
    if (par && par !== 'xMidYMid meet') fact.preserveAspectRatio = par;
    if (unsupported.length) fact.unsupported = unsupported;
    return fact;
  }

  /** box-shadow layers from the COMPUTED value (Chrome serializes each layer colour
   * first: `rgba(19, 19, 17, 0.3) 0px 12px 32px -8px[ inset]`). */
  function shadowLayers(value) {
    const out = [];
    for (const layer of splitTop(value, ',')) {
      const segs = parts(layer);
      const lens = [];
      let color = null, inset = false;
      for (const s of segs) {
        if (s === 'inset') inset = true;
        else if (/^-?[\d.]+(px)?$/.test(s)) lens.push(parseFloat(s));
        else color = s;
      }
      if (lens.length < 2) continue;
      out.push({ x: lens[0], y: lens[1], blur: lens[2] || 0, spread: lens[3] || 0, color, ...(inset ? { inset: true } : {}) });
    }
    return out.length ? out : null;
  }

  /** A host's component CSS rebuilt from its SOURCE TEXT with background declarations
   * renamed to custom properties. Needed because the CSSOM cannot give the authored
   * value back: `background: linear-gradient(var(--a) 0%, …)` followed by
   * `background-size: 400% 400%` leaves every background longhand "pending
   * substitution", which serializes EMPTY (`background-image: ;` — probed on
   * al-skeleton 2026-11-29). A custom property keeps its raw text, so the renamed
   * sheet does. Same rules, same order, same selectors as the adopted sheet. */
  function rawRulesOf(sr) {
    if (!sr || !sr.host) return [];
    if (RAW_RULES.has(sr)) return RAW_RULES.get(sr);
    const out = [];
    let order = 0;
    const visit = (rule) => {
      if (rule.cssRules && !rule.selectorText) {
        if (rule.media && !window.matchMedia(rule.media.mediaText).matches) return;
        for (const r of rule.cssRules) visit(r);
        return;
      }
      if (rule.selectorText) out.push({ sel: rule.selectorText, style: rule.style, order: order++ });
    };
    const styles = (sr.host.constructor && sr.host.constructor.elementStyles) || [];
    for (const s of styles) {
      const text = s && typeof s.cssText === 'string' ? s.cssText : null;
      if (!text) continue;
      try {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(text.replace(/(^|[{;\s])(background-image|background)\s*:/g, '$1--al-raw-$2:'));
        for (const r of sheet.cssRules) visit(r);
      } catch (e) { /* unparseable source: no authored text, colours only */ }
    }
    RAW_RULES.set(sr, out);
    return out;
  }

  /** The winning authored `background` / `background-image` text for `el`, or null.
   * An inline style wins (al-range writes its track fill as `style.background =
   * linear-gradient(…)` from JS); otherwise the highest-ranked source rule. */
  function authoredBackground(el) {
    if (el.style && el.style.getPropertyValue) {
      const inline = el.style.getPropertyValue('background-image').trim() || el.style.getPropertyValue('background').trim();
      if (inline) return inline;
    }
    const root = el.getRootNode && el.getRootNode();
    if (!root || !root.host) return null;
    let best = null;
    for (const r of rawRulesOf(root)) {
      let hit = false;
      try { hit = el.matches(r.sel); } catch (e) { continue; }
      if (!hit) continue;
      for (const p of ['--al-raw-background', '--al-raw-background-image']) {
        const v = r.style.getPropertyValue(p).trim();
        if (!v) continue;
        const score = (r.style.getPropertyPriority(p) === 'important' ? 1e12 : 0) + specFor(el, r.sel) * 100000 + r.order;
        if (!best || score >= best.score) best = { value: v, score };
      }
    }
    return best ? best.value : null;
  }

  /** Each top-level layer's gradient function as { type, args }, or null for a
   * non-gradient layer (url(), none). */
  function gradientLayers(text) {
    return splitTop(text, ',').map((layer) => {
      const m = layer.match(/((?:repeating-)?(?:linear|radial|conic)-gradient)\(/i);
      if (!m) return null;
      const start = m.index + m[0].length;
      let d = 1, j = start;
      for (; j < layer.length && d > 0; j++) { if (layer[j] === '(') d++; else if (layer[j] === ')') d--; }
      return { type: m[1].toLowerCase(), args: splitTop(layer.slice(start, j - 1), ',') };
    });
  }

  const SIDE_DEG = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 };
  const isConfigArg = (s) => /^(to\s|-?[\d.]+(deg|grad|rad|turn)\b|circle|ellipse|closest|farthest|at\s|from\s)/i.test(s.trim());
  const isPos = (s) => /^-?[\d.]+(%|px|rem|em)?$/.test(s);

  /** A gradient's colour stops: [{ color, positions[] }] (colour hints skipped). */
  function gradientStops(args) {
    return args.filter((a) => !isConfigArg(a)).map((a) => {
      const segs = parts(a);
      const color = segs.find((s) => !isPos(s)) || null;
      return { color, positions: segs.filter(isPos) };
    }).filter((s) => s.color);
  }

  /** Background-image gradients with token provenance: the COMPUTED value gives the
   * resolved colours and positions, the authored source text (rawRulesOf) gives each
   * stop's token, kept only when it resolves to that same colour. */
  function gradientFacts(el, cs) {
    const computed = gradientLayers(cs.backgroundImage);
    if (!computed.some(Boolean)) return null;
    const authoredText = authoredBackground(el);
    const authored = authoredText ? gradientLayers(authoredText) : [];
    const sizes = splitTop(cs.backgroundSize || '', ',');
    const out = [];
    computed.forEach((g, i) => {
      if (!g) return;
      const fact = { type: g.type };
      if (computed.length > 1) fact.layer = i;
      const first = g.args[0] && isConfigArg(g.args[0]) ? g.args[0].trim() : null;
      if (g.type.indexOf('linear') !== -1) {
        let deg = 180;
        if (first) {
          const m = first.match(/^(-?[\d.]+)(deg|grad|rad|turn)$/);
          if (m) deg = m[2] === 'deg' ? +m[1] : m[2] === 'turn' ? m[1] * 360 : m[2] === 'rad' ? m[1] * 180 / Math.PI : m[1] * 0.9;
          else if (SIDE_DEG[first] !== undefined) deg = SIDE_DEG[first];
          else fact.direction = first; // a corner keyword: its angle depends on the box
        }
        if (!fact.direction) fact.angle = Math.round((((deg % 360) + 360) % 360) * 100) / 100;
      } else if (first) fact.shape = first;
      const a = authored[i] || (authored.length === 1 ? authored[0] : null);
      // Resolve each authored argument's var() first: a direction can be a hook
      // (`var(--rtlGradientToRight, to right)`) that is a config arg, not a stop.
      const aStops = a && a.type === g.type ? gradientStops(a.args.map((x) => unwrapVar(el, x))) : [];
      const cStops = gradientStops(g.args);
      fact.stops = cStops.map((s, k) => {
        const stop = { color: s.color };
        const p = s.positions[0];
        if (p && /%$/.test(p)) stop.pos = Math.round(parseFloat(p) * 100) / 10000;
        else if (p) stop.posCss = p;
        const as = aStops.length === cStops.length ? aStops[k] : null;
        if (as) {
          const resolved = unwrapVar(el, as.color);
          const t = tokenOf(resolved);
          const m = resolved.match(/var\(\s*(--[a-z0-9-]+)/i);
          if (t && m && sameValue(el, getComputedStyle(el).getPropertyValue(m[1]).trim(), s.color)) stop.token = t;
        }
        return stop;
      });
      const size = sizes[i] || sizes[0];
      if (size && size !== 'auto' && size !== 'auto auto') fact.size = size;
      out.push(fact);
    });
    return out.length ? out : null;
  }

  /* ---------- MARGINS (2026-11-29, margin-rule) ---------------------------------
   * CSS margins were never measured, so they never reached Figma: al-alert's status
   * icon abutted its message (alert.scss .al-c-alert__icon margin-inline-end:
   * var(--al-theme-space), 16px in the browser) and al-stat's change line sat 12px
   * tight under its label (stat.scss margin-block-start: var(--al-theme-space-sm)).
   * The x/y geometry let emit-contracts DERIVE the space (layout.insetStart /
   * insetBlockStart), but only as a literal number with no token, and only on the
   * leading edge of one axis.
   *
   * This records the margin itself, on every box that has one:
   *   node.computed.margin      [top, right, bottom, left] USED px (getComputedStyle
   *                             resolves margins to used values), null when all four
   *                             are 0 (the null-at-initial discipline of wrap/grow).
   *   node.tokens['margin-*']   the token per PHYSICAL side, read from the authored
   *                             declaration: physical longhands, the LOGICAL
   *                             longhands (margin-block-start/-end, margin-inline-
   *                             start/-end) and shorthands (margin-block,
   *                             margin-inline, margin), folded LTR + horizontal-tb
   *                             like logical padding (expand()). A token is kept ONLY
   *                             when the side's winning declaration is a single
   *                             var() that resolves to the used px, so a negated
   *                             `calc(var(--x) * -1)` or an `auto` never binds a token.
   *   node.computed.marginAuto  the sides whose declaration is `auto` (their used px is
   *                             absorbed free space, not a spacing value).
   * Margins do not apply to display:contents or table-internal boxes, and vertical
   * margins do not move a non-replaced inline box, so those are not recorded. A
   * nested component's node (boundary()) carries its HOST's margin, the box that
   * takes part in the parent's layout, from the outer rules and the host's own :host
   * rules; a synthetic slotted-text node carries none (it borrows its slot parent's
   * describe()). Rules are matched UNREWRITTEN and every side is arbitrated against
   * the used value, in every state: a margin is a default-state fact here, so it never
   * creates a spurious stateOverrides delta. */
  const MARGIN_SIDES = ['top', 'right', 'bottom', 'left'];
  const MARGIN_NAMES = ['margin', 'margin-block', 'margin-inline', 'margin-block-start', 'margin-block-end',
    'margin-inline-start', 'margin-inline-end', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left'];
  const REPLACED_TAGS = new Set(['IMG', 'SVG', 'svg', 'VIDEO', 'CANVAS', 'IFRAME', 'INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'OBJECT', 'EMBED']);

  /** One declaration block's margin text per physical side: [{ side, value, prop, rank }],
   * rank preferring the more specific name inside the same block (physical longhand
   * 3 > logical longhand 2 > logical shorthand 1 > `margin` 0). Every name is offered
   * as a candidate; the used value arbitrates, as pick() does. */
  function marginTextsOf(style) {
    const out = [];
    const get = (p) => (style && style.getPropertyValue ? style.getPropertyValue(p).trim() : '');
    const push = (side, value, prop, rank) => { if (value) out.push({ side, value, prop, rank }); };
    const m = get('margin');
    if (m) { const [t, r, b, l] = box(parts(m)); push('top', t, 'margin', 0); push('right', r, 'margin', 0); push('bottom', b, 'margin', 0); push('left', l, 'margin', 0); }
    const mb = get('margin-block');
    if (mb) { const p = parts(mb); push('top', p[0], 'margin-block', 1); push('bottom', p[1] || p[0], 'margin-block', 1); }
    const mi = get('margin-inline');
    if (mi) { const p = parts(mi); push('left', p[0], 'margin-inline', 1); push('right', p[1] || p[0], 'margin-inline', 1); }
    push('top', get('margin-block-start'), 'margin-block-start', 2);
    push('bottom', get('margin-block-end'), 'margin-block-end', 2);
    push('left', get('margin-inline-start'), 'margin-inline-start', 2);
    push('right', get('margin-inline-end'), 'margin-inline-end', 2);
    for (const side of MARGIN_SIDES) push(side, get('margin-' + side), 'margin-' + side, 3);
    return out;
  }

  /** The rules a box's margin can come from, highest tier first: its inline style,
   * the rules of its own tree scope (rulesFor), ::slotted() rules of the slot it is
   * assigned to, and, for a component HOST, its shadow root's :host rules (the outer
   * context wins over :host for normal declarations, the inner one for !important). */
  function marginCandidates(el, textsOf) {
    const cands = [];
    const add = (style, tier, score) => {
      for (const c of (textsOf || marginTextsOf)(style)) {
        const important = !!(style.getPropertyPriority && style.getPropertyPriority(c.prop) === 'important');
        cands.push({ side: c.side, value: unwrapVar(el, c.value), score: (important ? 1e15 + (4 - tier) * 1e13 : tier * 1e13) + score * 10 + c.rank });
      }
    };
    if (el.style) add(el.style, 4, 0);
    const scan = (list, tier, selOf) => {
      for (const r of list) {
        const sel = selOf(r);
        if (!sel) continue;
        let ok = false;
        try { ok = el.matches(sel); } catch (e) { continue; }
        if (ok) add(r.style, tier, spec(sel) * 100000 + r.order);
      }
    };
    scan(rulesFor(el), 3, (r) => r.sel);
    if (el.assignedSlot) {
      const slotted = (sel) => {
        const keep = [];
        for (const part of splitTop(sel, ',')) {
          const m = part.match(/::slotted\((.+)\)\s*$/);
          if (m) keep.push(m[1]);
        }
        return keep.length ? keep.join(', ') : null;
      };
      scan(rulesFor(el.assignedSlot), 2, (r) => slotted(r.sel));
    }
    if (el.shadowRoot) scan(rulesOf(el.shadowRoot), 1, (r) => hostSelector(r.sel));
    cands.sort((a, b) => b.score - a.score);
    return cands;
  }

  /** Margin facts of a rendered box (see the block comment above), or null. */
  function marginFacts(el, cs) {
    const d = cs.display;
    if (!d || d === 'none' || d === 'contents' || (d.indexOf('table-') === 0 && d !== 'table-caption')) return null;
    const used = [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].map((v) => r2(parseFloat(v) || 0));
    if (d === 'inline' && !REPLACED_TAGS.has(el.tagName)) { used[0] = 0; used[2] = 0; }
    if (!used.some((v) => Math.abs(v) >= 0.01)) return null;
    const cands = marginCandidates(el);
    const tokens = {};
    const auto = [];
    MARGIN_SIDES.forEach((side, i) => {
      if (Math.abs(used[i]) < 0.01) return;
      const mine = cands.filter((c) => c.side === side);
      if (mine.length && /^auto$/i.test(mine[0].value)) { auto.push(side); return; }
      for (const c of mine) {
        const m = String(c.value).match(/^var\(\s*(--al-[a-z0-9-]+)\s*\)$/i);
        if (!m) continue;
        const resolved = getComputedStyle(el).getPropertyValue(m[1]).trim();
        const rp = asPx(resolved, el);
        if (rp !== null && Math.abs(rp - used[i]) < 0.5) { tokens['margin-' + side] = tokenOf(c.value); break; }
      }
    });
    return { px: used, tokens, auto };
  }

  /** Attach margin facts to a measured node (or clear them: m null): px on
   * `computed`, tokens beside the node's other authored tokens. A node with no
   * margin gets NO key, so its serialization is exactly what it was before margins
   * were measured. `withTokens` is false for a spacer (it records no tokens). */
  function applyMargin(node, m, withTokens) {
    if (node.computed) { delete node.computed.margin; delete node.computed.marginAuto; }
    if (node.tokens) for (const side of MARGIN_SIDES) delete node.tokens['margin-' + side];
    if (!m) return;
    if (!node.computed) node.computed = {};
    node.computed.margin = m.px;
    if (m.auto.length) node.computed.marginAuto = m.auto;
    if (withTokens) {
      if (!node.tokens) node.tokens = {};
      Object.assign(node.tokens, m.tokens);
    }
  }

  /* ---------- INSET ANCHORS (2026-11-29, repair-al-toast) -----------------------
   * An absolutely positioned box is placed against the edges its insets ANCHOR, and
   * stays there when its containing block resizes: al-toast's close button is
   * `position: absolute; inset-inline-end: var(--al-theme-space-xxs);
   * inset-block-start: var(--al-theme-space-xxs)` (toast.scss
   * .al-c-toast__close-button), so it holds the toast's top-right corner however wide
   * the toast grows. The used x/y cannot say which edges those are, and neither can
   * getComputedStyle: for a positioned box the resolved value of an `auto` inset is
   * its USED px (CSSOM), so every side reads as a number. The authored declarations
   * decide, read exactly like margins (marginCandidates: inline style, the box's own
   * tree scope, ::slotted() rules, a host's :host rules; inside one block a physical
   * longhand outranks a logical longhand, which outranks inset-block / inset-inline,
   * which outranks `inset`), folded LTR + horizontal-tb.
   *   node.computed.inset   the physical sides whose winning declaration is not
   *                         `auto` (or an unresolvable var(), which computes to auto),
   *                         on a position:absolute|fixed box only; no key when none
   *                         is anchored (the box keeps its static position, at the
   *                         start edges).
   * A nested component's node carries its HOST's position and anchors instead
   * (boundary(): hostPos / hostInset): the host is the box a composite positions,
   * while the inner root measured for it stays in flow inside the host (al-toast's
   * close al-button measured its inner <button> as position:relative, and the
   * absolute host was never recorded, so the X built in flow and every dismissible
   * toast came out 72px tall instead of 44/56). */
  function insetTextsOf(style) {
    const out = [];
    const get = (p) => (style && style.getPropertyValue ? style.getPropertyValue(p).trim() : '');
    const push = (side, value, prop, rank) => { if (value) out.push({ side, value, prop, rank }); };
    const all = get('inset');
    if (all) { const [t, r, b, l] = box(parts(all)); push('top', t, 'inset', 0); push('right', r, 'inset', 0); push('bottom', b, 'inset', 0); push('left', l, 'inset', 0); }
    const ib = get('inset-block');
    if (ib) { const p = parts(ib); push('top', p[0], 'inset-block', 1); push('bottom', p[1] || p[0], 'inset-block', 1); }
    const ii = get('inset-inline');
    if (ii) { const p = parts(ii); push('left', p[0], 'inset-inline', 1); push('right', p[1] || p[0], 'inset-inline', 1); }
    push('top', get('inset-block-start'), 'inset-block-start', 2);
    push('bottom', get('inset-block-end'), 'inset-block-end', 2);
    push('left', get('inset-inline-start'), 'inset-inline-start', 2);
    push('right', get('inset-inline-end'), 'inset-inline-end', 2);
    for (const side of MARGIN_SIDES) push(side, get(side), side, 3);
    return out;
  }

  /** The anchored sides of a position:absolute|fixed box (see the block comment
   * above), or null: not positioned out of flow, or no side anchored. */
  function insetSides(el, cs) {
    if (!cs || (cs.position !== 'absolute' && cs.position !== 'fixed')) return null;
    const cands = marginCandidates(el, insetTextsOf);
    const sides = MARGIN_SIDES.filter((side) => {
      const mine = cands.filter((c) => c.side === side);
      const v = mine.length ? String(mine[0].value).trim() : '';
      return v !== '' && !/^auto$/i.test(v);
    });
    return sides.length ? sides : null;
  }

  /** Does anything inside a hidden node opt back in with visibility:visible? */
  function visibleInside(el) {
    const scan = (root) => {
      for (const c of root.querySelectorAll('*')) {
        const ccs = getComputedStyle(c);
        if (ccs.visibility === 'visible' && ccs.display !== 'none') return true;
        if (c.shadowRoot && scan(c.shadowRoot)) return true;
      }
      return false;
    };
    return scan(el) || (el.shadowRoot ? scan(el.shadowRoot) : false);
  }

  function tree(el, rootBox, rules, depth, arbitrate) {
    if (depth > MAX_DEPTH) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return null;
    // visibility:hidden paints nothing but, IN FLOW, still takes its box (the last
    // stepper item's connector: opacity 0 + visibility hidden, 136px of row). Such a
    // node becomes a SPACER: its box and layout facts, no tokens, no text, so a
    // builder reserves the space without painting. A hidden ROOT renders nothing, and
    // an out-of-flow (absolute/fixed) hidden node keeps no space: both are dropped, as
    // before. Descendants are walked only if one opts back in with visibility:visible.
    const hidden = cs.visibility === 'hidden' || cs.visibility === 'collapse';
    if (hidden && (depth === 0 || cs.position === 'absolute' || cs.position === 'fixed')) return null;
    const node = describe(el, rootBox, rules, arbitrate);
    node.kids = [];
    if (hidden) {
      node.authored = {};
      node.tokens = {};
      node.unmatched = [];
      node.spacer = true;
    }
    // A spacer's margin takes part in layout too; it just records no token.
    applyMargin(node, marginFacts(el, cs), !hidden);
    // The edges an absolute/fixed box's insets anchor (see insetSides).
    const anchors = insetSides(el, cs);
    if (anchors) node.computed.inset = anchors;
    if (hidden && !visibleInside(el)) return node;
    if (arbitrate && !hidden) {
      const gradients = gradientFacts(el, cs);
      if (gradients) node.gradients = gradients;
      if (cs.boxShadow && cs.boxShadow !== 'none') {
        const shadow = shadowLayers(cs.boxShadow);
        if (shadow) node.shadow = shadow;
      }
      if (el.namespaceURI === SVG_NS && el.tagName.toLowerCase() === 'svg') node.svg = svgFact(el);
    }
    node.pseudo = pseudoBoxes(el, cs);
    // A <canvas> is PAINTED BY JS and has no CSS to read — the hero's sparse glyph field
    // (+ o > -) is one, so a CSS-only walk sees an empty box. Export its pixels instead.
    if (el.tagName === 'CANVAS') {
      try { node.canvasPng = el.toDataURL('image/png'); } catch (e) { /* tainted */ }
    }
    // <img>/<svg> are REPLACED elements: no CSS paints them, so a style-only walk sees an
    // empty box (the logo wall is nothing but images). Drawing them to a canvas here is
    // unreliable — an SVG <img> may report naturalWidth 0, and it would also miss the CSS
    // `filter` the logo wall depends on (brightness(0) invert(1) is what makes the marks
    // white). Tag them instead and let the DRIVER screenshot the real painted element.
    if (el.tagName === 'IMG' || el.tagName === 'SVG' || el.tagName === 'svg'
      // A childless element painted ONLY by background-image (the hero's
      // grid-texture lattice is CSS gradients on an empty div) — no token
      // and no child will ever express it; screenshot the painted element
      // like the other replaced elements (hero round 4). Children present →
      // skip: rasterising a container would bake its text into pixels.
      || (el.children.length === 0 && cs.backgroundImage && cs.backgroundImage !== 'none')) {
      const id = 'r' + (window.__rasterSeq = (window.__rasterSeq || 0) + 1);
      try { el.setAttribute('data-fig-raster', id); node.rasterId = id; } catch (e) { /* ignore */ }
    }
    // A wrapped INLINE element's getBoundingClientRect is the union of its line boxes,
    // so its x/y describe no box that exists. In a preformatted block every child is
    // such an element; take the whole run as one text node instead.
    if (/^pre/.test(cs.whiteSpace)) {
      const t = (el.textContent || '').replace(/\s+$/, '');
      if (t) {
        // Flattening to one text node fixed the overlap but threw away the syntax
        // colouring (green ticks, red prompt, blue agent). Keep the RUNS -- offset,
        // length and colour -- so the builder can restore them as text ranges.
        const runs = [];
        let off = 0;
        (function walkRuns(parent, inherited) {
          for (const cn of parent.childNodes) {
            if (cn.nodeType === 3) {
              const len = cn.textContent.length;
              if (len) runs.push({ start: off, end: off + len, color: inherited });
              off += len;
            } else if (cn.nodeType === 1) {
              walkRuns(cn, getComputedStyle(cn).color);
            }
          }
        })(el, cs.color);
        node.text = t;
        node.pre = true;
        node.runs = runs.filter((r) => r.start < t.length).map((r) => ({ ...r, end: Math.min(r.end, t.length) }));
        return node;
      }
    }
    // A HOST at the walk ROOT (a web-component section like al-footer): its
    // rendered content is the SHADOW tree — the SLOT branch below re-expands
    // slotted light content at its slot position. Walking el.children took
    // the light DOM only, so every shadow-TEMPLATED node (the footer's
    // quote, divider, copyright — attribute-driven template output) vanished
    // (footer round 2). Nested hosts never reach here: the boundary() branch
    // intercepts them before recursion.
    for (const child of (el.shadowRoot ? el.shadowRoot.children : el.children)) {
      if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT') continue;
      if (child.tagName === 'SLOT') {
        for (const a of child.assignedNodes({ flatten: true })) {
          if (a.nodeType === 3) {
            const t = a.textContent.trim();
            if (t) {
              // Typography comes from the slot's parent (trap 6 — that is what slotted
              // text actually inherits from), but the BOX must be the text's own extent.
              // Borrowing the parent's box made a chip's label start at the chip's left
              // edge and run underneath the dot beside it. A Range gives the real one.
              const n = describe(child.parentElement || el, rootBox, rules, arbitrate);
              n.text = t; n.kids = []; n.slotted = true;
              try {
                const rg = document.createRange();
                rg.selectNodeContents(a);
                const rb = rg.getBoundingClientRect();
                if (rb.width > 0.5 && rb.height > 0.5) {
                  n.x = +(rb.left - rootBox.left).toFixed(2);
                  n.y = +(rb.top - rootBox.top).toFixed(2);
                  n.w = +rb.width.toFixed(2);
                  n.h = +rb.height.toFixed(2);
                }
              } catch (e) { /* keep the parent box */ }
              node.kids.push(n);
            }
          } else if (a.nodeType === 1) {
            // A slotted al-* component is an instance boundary, exactly like one the
            // molecule renders itself — this is how most molecules compose.
            const sub = a.shadowRoot
              ? boundary(a, rootBox, depth, arbitrate)
              : tree(a, rootBox, rules, depth + 1, arbitrate);
            if (sub) { sub.slotted = true; node.kids.push(sub); }
          }
        }
        continue;
      }
      if (child.shadowRoot) {
        const sub = boundary(child, rootBox, depth, arbitrate);
        if (sub) node.kids.push(sub);
        continue;
      }
      const sub = tree(child, rootBox, rules, depth + 1, arbitrate);
      if (sub) node.kids.push(sub);
    }
    if (!node.kids.length) {
      const t = (el.textContent || '').trim();
      if (t) node.text = t;
      else {
        // An empty input paints its PLACEHOLDER, in its ::placeholder colour. Without
        // this the box measured as an empty leaf and al-command-palette's search row
        // drew only its magnifier (2026-11-30). valueColor/valueToken keep the typed
        // text's own colour.
        const ph = placeholderFact(el);
        if (ph) {
          node.placeholder = { valueColor: node.computed.fc, valueToken: (node.tokens && node.tokens.color) || null };
          node.text = ph.text;
          if (ph.color) node.computed.fc = ph.color;
          if (node.tokens) {
            if (ph.token) node.tokens.color = ph.token;
            else delete node.tokens.color;
          }
          if (node.authored && ph.token) node.authored.color = 'var(--al-' + ph.token + ')';
        }
      }
    } else {
      // MIXED CONTENT. `.sl-token-chip` is `<span class="__dot"></span>--sl-color-red-500: ...`
      // -- an element child followed by a bare text node. Keying text off "has no kids"
      // dropped that label and the chip rendered as an empty box with a dot in it.
      let own = '';
      for (const cn of el.childNodes) if (cn.nodeType === 3) own += cn.textContent;
      own = own.trim();
      if (own) node.ownText = own;
    }
    return node;
  }

  /** An empty <input>/<textarea>'s placeholder: { text, color, token }, or null. The
   * colour is the ::placeholder computed colour; the token is the winning authored
   * `color` of a `<sel>::placeholder` rule whose <sel> matches the element. */
  function placeholderFact(el) {
    if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return null;
    if (el.value) return null;
    const text = (el.getAttribute('placeholder') || '').trim();
    if (!text) return null;
    let color = null;
    try { color = getComputedStyle(el, '::placeholder').color || null; } catch (e) { /* unsupported */ }
    let token = null, best = -1;
    for (const r of rulesFor(el)) {
      if (r.sel.indexOf('::placeholder') < 0) continue;
      const v = r.style.getPropertyValue('color').trim();
      if (!v) continue;
      for (const part of splitTop(r.sel, ',')) {
        const m = part.match(/^(.*)::placeholder\s*$/);
        if (!m) continue;
        const base = m[1].trim() || '*';
        let ok = false;
        try { ok = el.matches(base); } catch (e) { continue; }
        if (!ok) continue;
        const score = (r.style.getPropertyPriority('color') === 'important' ? 1e12 : 0) + spec(base) * 100000 + r.order;
        if (score >= best) { best = score; token = tokenOf(unwrapVar(el, v)); }
      }
    }
    return { text, color, token };
  }

  window.__debug = { expand, classifyBorder, parts, box, unwrapVar, tokenOf, spec, authored, rulesOf,
    svgFact, paintOf, varChain, gradientFacts, shadowLayers, authoredBackground, resetFactCaches };

  /**
   * Rules visible to LIGHT DOM. `rulesOf` reads adoptedStyleSheets, which is right for a
   * component's shadow root and empty for the document. A real page section is light DOM
   * styled by linked stylesheets, so its rules come from document.styleSheets.
   */
  function docRules() {
    const out = [];
    let order = 0;
    const visit = (rule) => {
      if (rule.cssRules && !rule.selectorText) {
        if (rule.media && !window.matchMedia(rule.media.mediaText).matches) return;
        for (const r of rule.cssRules) visit(r);
        return;
      }
      if (!rule.selectorText) return;
      out.push({ sel: rule.selectorText, style: rule.style, order: order++ });
    };
    for (const sheet of document.styleSheets) {
      let top;
      try { top = sheet.cssRules; } catch (e) { continue; }   // cross-origin
      for (const r of top) visit(r);
    }
    for (const sheet of document.adoptedStyleSheets || []) {
      let top;
      try { top = sheet.cssRules; } catch (e) { continue; }
      for (const r of top) visit(r);
    }
    return out;
  }

  /**
   * Measure a REAL PAGE SECTION, not a synthetic harness case.
   *
   * `__spec` walks `section[data-atom] .case` and requires a shadow root on each host —
   * it only ever sees isolated components rendered from plan.mjs. That is how a Figma
   * "Hero" got built from a component nobody puts on the page: the pipeline could not
   * look at the page at all. This walks any selector on a live route instead, so the
   * measured thing is what a visitor actually sees, with real copy.
   */
  window.__section = function (selector, maxDepth) {
    const out = [];
    const prev = MAX_DEPTH;
    MAX_DEPTH = Number(maxDepth) || 14;
    resetFactCaches();
    const rules = docRules();
    for (const el of document.querySelectorAll(selector)) {
      const rb = el.getBoundingClientRect();
      if (rb.width < 1 || rb.height < 1) continue;
      out.push({
        selector,
        id: el.dataset.sectionId || el.id || el.className || selector,
        box: { x: rb.x, y: rb.y, w: rb.width, h: rb.height },
        root: tree(el, rb, rules, 0, true),
      });
    }
    MAX_DEPTH = prev;
    return out;
  };

  window.__spec = function (state) {
    state = state || 'default';
    const pseudos = STATE_PSEUDO[state];
    if (!pseudos) throw new Error('unknown state ' + state);
    resetFactCaches();

    // Add the marker class so pseudo-rewritten selectors can match. We never inject
    // styles — matching is all we need, the values come from the authored rules.
    if (pseudos.length) {
      for (const host of hosts()) {
        host.classList.add(FORCE);
        for (const sr of shadowRoots(host)) for (const el of sr.querySelectorAll('*')) el.classList.add(FORCE);
      }
    }

    const rewrite = (rules) =>
      rules.map((r) => {
        let sel = r.sel;
        for (const p of pseudos) sel = sel.split(p).join('.' + FORCE);
        return { ...r, sel };
      });

    const out = [];
    for (const section of document.querySelectorAll('section[data-atom]')) {
      for (const wrap of section.querySelectorAll('.case')) {
        const host = wrap.firstElementChild;
        if (!host || !host.shadowRoot) continue;
        const rootEl = wrap.dataset.measureRoot
          ? host.shadowRoot.querySelector(wrap.dataset.measureRoot)
          : [...host.shadowRoot.children].find((n) => n.tagName !== 'STYLE');
        if (!rootEl && wrap.dataset.measureRoot) throw new Error(`Missing measurement root ${wrap.dataset.measureRoot}: ${section.dataset.atom}/${wrap.dataset.case}`);
        if (!rootEl) continue;
        const rules = rewrite(rulesOf(host.shadowRoot));
        const rb = rootEl.getBoundingClientRect();
        // Per-case depth (plan.mjs atom() `maxDepth`, served as data-max-depth):
        // an ORGANISM is a composition of slotted layouts, as deep as a page
        // section — the base footer's link copy sits at depth 10 (footer >
        // layout > layout > column > list > list-item > its link/body/text
        // wrappers > al-link > text), far below the component default of 6,
        // so it was never measured. A case without the attribute walks
        // exactly as before.
        const depthBefore = MAX_DEPTH;
        if (wrap.dataset.maxDepth) MAX_DEPTH = Number(wrap.dataset.maxDepth) || depthBefore;
        try {
          out.push({ tag: section.dataset.atom, case: wrap.dataset.case, state, root: tree(rootEl, rb, rules, 0, pseudos.length === 0) });
        } finally {
          MAX_DEPTH = depthBefore;
        }
      }
    }

    if (pseudos.length) {
      for (const host of hosts()) {
        host.classList.remove(FORCE);
        for (const sr of shadowRoots(host)) for (const el of sr.querySelectorAll('*')) el.classList.remove(FORCE);
      }
    }
    return out;
  };
})();
