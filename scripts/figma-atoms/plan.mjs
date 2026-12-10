/**
 * plan.mjs — which Altitude atoms become Figma components, and with which variants.
 *
 * CURATED ON PURPOSE. A mechanical dump of every `@property accessor` produces a
 * matrix a designer would throw away, for three reasons:
 *
 *   1. Behavioural props have no pixels. `type` (button/submit/reset), `target`
 *      (_blank/_self/...), `href`, `name`, `value` — identical rendering.
 *   2. Semantic props have no pixels. `tagName` (h1..h6) on al-heading: the visual
 *      scale is `variant`; the tag is an a11y concern. `dateFormat` is content.
 *   3. Booleans multiply. al-menu-item declares 7 → 128 combinations. Only states a
 *      designer actually places on a canvas earn a variant axis.
 *
 * Each entry: `axes` are the Figma variant properties; `cases` is the explicit
 * cross-product rendered, measured, and turned into one Figma variant each.
 */

/** Props that never become a variant axis, on any component. */
export const BEHAVIOURAL = new Set([
  'type', 'target', 'href', 'name', 'value', 'label', 'tagName', 'dateFormat',
  'ariaControls', 'id', 'for', 'src', 'alt', 'placeholder', 'autoClose',
  'isDynamic', 'isInteractive', 'resetDates', 'resetTime', 'is24HourFormat',
  'isDayShortHand', 'startOnMonday', 'showMonthPopup', 'isTruncated',
]);

const text = (t) => () => [{ html: t }];

/**
 * @param {string} tag
 * @param {string} figmaName
 * @param {object} axes  Figma variant property -> values. `_attrs` maps a value to attrs.
 */
function atom(tag, figmaName, axes, opts = {}) {
  const keys = Object.keys(axes);
  const key = opts.key || tag; // unique per PLAN entry — two entries may share a tag (Button / Button (Icon))
  let rows = [{}];
  for (const k of keys) {
    const next = [];
    for (const row of rows) for (const v of axes[k].values) next.push({ ...row, [k]: v });
    rows = next;
  }
  rows = rows.filter((r) => !(opts.omit || []).some((f) => f(r)));

  let cases = rows.map((r) => {
    const attrs = {};
    for (const k of keys) {
      const got = axes[k].attrs ? axes[k].attrs(r[k], r) : (r[k] === 'default' ? {} : { [k.toLowerCase()]: r[k] });
      Object.assign(attrs, got || {});
    }
    return {
      id: keys.map((k) => `${k}=${r[k]}`).join(','),
      axisValues: r,
      attrs: { ...attrs, ...(opts.always || {}) },
      slots: opts.slots ? opts.slots(r) : undefined,
      // JS properties (arrays/objects) — attributes cannot carry them. See harness.
      props: opts.props ? opts.props(r) : undefined,
      fill: opts.fill ? opts.fill(r) : false,
      // How wide to render a filling case. The harness defaults to 320px, which is a
      // MOBILE width: a page section measured there reports its stacked mobile layout
      // (the hero came out 1371px tall). Page sections declare a desktop width.
      // May be a function of the row, so one entry can measure an organism at each of
      // its breakpoints (see ORGANISM_BREAKPOINTS).
      fillWidth: (typeof opts.fillWidth === 'function' ? opts.fillWidth(r) : opts.fillWidth) || undefined,
      // The browser VIEWPORT this case must be measured in (a number, or a function of
      // the row). fillWidth alone only sizes the case's own box: every viewport @media
      // rule — al-heading's responsive typography (heading-sm drops to body-lg at
      // <=768px), al-layout `responsive` and grid collapse, the pickers' small-screen
      // popup — still resolves against the harness's 1440px viewport, so a "350px" case
      // measured that way is desktop CSS squeezed into a narrow box, not the mobile
      // rendering. measure-components.mjs loads each distinct viewport as its own page
      // at exactly that width; a case that names none stays on the ordinary 1440 page.
      viewport: (typeof opts.viewport === 'function' ? opts.viewport(r) : opts.viewport) || undefined,
      // How deep the measurement walk descends for this case (measure-lib.js
      // MAX_DEPTH, default 6 — right for one component's own shadow tree). An
      // organism composes slotted layouts as deep as a page section, whose walk
      // (__section) already runs at 14; without it the base footer's link copy
      // (depth 10) was cut from the measured tree.
      maxDepth: opts.maxDepth || undefined,
      measureRoot: opts.measureRoot,
    };
  });

  // stateCases — attribute-driven interaction states, per the library's own Toggle
  // convention (`Checked=Off, State=Disabled`): the DS models Disabled/Error/etc. as
  // values of the interaction State AXIS, while the code drives them via attributes
  // (`isdisabled`, `iserror`), not pseudo-classes. Each named state re-renders every
  // base case with the extra attrs; its DEFAULT-pseudo measurement replaces the
  // pseudo-rewritten one for that State value.
  const stateCases = opts.stateCases || {};
  const extra = [];
  for (const [stName, stAttrs] of Object.entries(stateCases)) {
    for (const c of cases) {
      extra.push({
        ...c,
        id: c.id ? `${c.id}, State=${stName}` : `State=${stName}`,
        attrs: { ...c.attrs, ...stAttrs },
        stateOf: stName,
      });
    }
  }
  cases = cases.concat(extra);

  return {
    tag, key, figmaName, axisNames: keys, cases, note: opts.note,
    // Rendered/measured only when false. Used to park a component that needs a bespoke
    // build rather than silently emitting a broken one.
    skip: opts.skip || undefined,
    stateCases: Object.keys(stateCases),
    // Figma variant-value spellings that differ from the code's. The library calls
    // Button's implicit default variant "Primary", not "Default".
    valueNames: opts.valueNames || {},
    // Which State variants (Default/Hover/Active/Focus/Disabled) the Figma set carries.
    // Omit -> build-component-ops emits all five and flags which ones actually differ.
    states: opts.states,
    // Belongs to a BRAND layer package, not the shared library. A project without
    // that brand must not build it: the tag may not even exist there, and where it
    // does (card/header/footer) the brand API is a different component.
    brandOnly: opts.brandOnly || undefined,
    baseOnly: opts.baseOnly || undefined,
  };
}

/** Shorthand: a boolean state axis rendered as off/on. */
const boolAxis = (prop, offLabel = 'default', onLabel = 'on') => ({
  values: [offLabel, onLabel],
  attrs: (v) => (v === onLabel ? { [prop.toLowerCase()]: true } : {}),
});

/** Shorthand: an enum axis where `default` means "attribute omitted". */
const enumAxis = (prop, values) => ({
  values: ['default', ...values],
  attrs: (v) => (v === 'default' ? {} : { [prop.toLowerCase()]: v }),
});

/**
 * The owner's organism widths (.altitude/FIGMA-CLEANLINESS.md rules 9-10): an
 * organism is drawn at 1440 desktop, 768 tablet and 350 mobile, with a variant
 * per breakpoint. A Breakpoint case renders the SAME composition at each width,
 * full-bleed (fill) AND in a browser viewport of exactly that width (`viewport`),
 * so the media queries its content carries resolve the way they do on a real
 * page of that size.
 *
 * The dimension maps to no code prop — a breakpoint is where the component is
 * rendered, not something it is told — so the measured VIEWPORT is its backing
 * fact: measure-components.mjs stamps it on each row, the contract keeps it per
 * case (anatomy.cases[].viewport), and derive-ops.mjs fans a dimension whose
 * every value carries its own viewport out as the Breakpoint variant axis
 * (viewportsOf), widest first. An organism also walks deeper than an atom
 * (`maxDepth`, see atom()): it is a composition of slotted layouts.
 */
const ORGANISM_MAX_DEPTH = 14;
const ORGANISM_BREAKPOINTS = { Desktop: 1440, Tablet: 768, Mobile: 350 };
const breakpointAxis = { values: Object.keys(ORGANISM_BREAKPOINTS), attrs: () => ({}) };
const atBreakpoint = (r) => ORGANISM_BREAKPOINTS[r.Breakpoint];

/**
 * T25 (spec 2026-08-25-contract-backed-figma-parity-and-generation) — the
 * generated `<al-icon-*>` elements (ALIconBase, see icon-base.ts's own doc
 * comment) share ONE render body and expose no variant-worthy props: `size`
 * is a dimension, not a token-bearing structural fork, and `iconTitle` only
 * changes an ARIA attribute, never the DOM shape. A single default-case
 * `atom()` per tag is therefore not a "mechanical dump" in the sense this
 * file's own header warns against — there is genuinely nothing else to
 * cross-product — it is the SAME "single default variant" shape `al-calendar`
 * already uses above, applied to components with even less internal
 * structure.
 *
 * ONLY THESE 15 OF THE 37 GENERATED ICON TAGS ARE LISTED — verified live, not
 * assumed. Every `<al-icon-*>` element is `@deprecated` (see icon-base.ts /
 * icons/<name>.ts: "Use `<al-icon name=\"x\">`... will be removed in the next
 * major version") and bundle.ts does NOT import `./icon/icons/*` at all — a
 * deprecated tag's wrapper CLASS only ends up in the harness's esbuild output
 * (and therefore only upgrades to a real shadow root `__spec()` can measure)
 * when some OTHER already-rendered component still imports that specific
 * icon internally for its own use (alert/chip/dialog/drawer/file-upload/
 * popover/search/toast do, for exactly these 15 names — confirmed by grepping
 * `libs/al-web-components/components/**\/*.ts` for each import, then
 * confirming a real `spec-light.json` entry for the tag after a live
 * `measure-components.mjs` run). The other 22 (attachment, bell, bookmark,
 * check, chevron-up, clock, copy, dots-vertical, emoji, filter, help, home,
 * layout-masonry, list, menu, pin, send, sign-in, sign-out, star, support,
 * user) are used by NO currently-rendered component, so their custom element
 * never upgrades in this harness; `__spec()` skips a host with no
 * `shadowRoot` rather than recording anything — listing them here would add
 * PLAN entries that deterministically measure NOTHING, not broaden coverage.
 * Making all 37 reliably measurable would mean importing every
 * `icon/icons/*.ts` from the harness bundle directly — a real source change
 * to a deprecated code path, out of scope for a contracts-data task; left as
 * documented follow-up rather than attempted here.
 */
const ICON_TAGS = [
  'add', 'calendar', 'chevron-down', 'chevron-left', 'chevron-right', 'close', 'document',
  'dots-horizontal', 'info', 'minus', 'search', 'settings', 'success', 'warning-circle',
  'warning-triangle',
];

const ICON_ATOMS = ICON_TAGS.map((name) => {
  const figmaName = `Icon ${name.split('-').map((s) => s[0].toUpperCase() + s.slice(1)).join(' ')}`;
  return atom(`al-icon-${name}`, figmaName, { Default: { values: ['default'], attrs: () => ({}) } },
    { note: 'Generated icon element (ALIconBase) — one render body, no variant-worthy props; see plan.mjs ICON_TAGS comment.' });
});

export const PLAN = [
  atom('al-button', 'Button',
    {
      Variant: enumAxis('variant', ['secondary', 'tertiary', 'bare', 'danger']),
      // v2 control scale. `size` drives min-height off theme/size/control-sm|@|-lg
      // (32/40/48) and the font off font-size/13|14|15 — button.scss:135-145, and the
      // rule's own comment is explicit that height comes from the control scale rather
      // than padding + line-height. `enumAxis` puts `default` first (attribute omitted),
      // which is the 40px/14px row, so this yields Default | Sm | Lg and matches the
      // Figma set's Size axis value-for-value.
      //
      // Without this the probe could not see the axis at all: check-parity.mjs builds
      // its expected variant list from THIS plan, so against the repaired 60-variant set
      // it reported all 20 of its own names "missing" and all 60 real ones "extra" —
      // a failure that looks like a broken canvas and is actually a stale probe.
      Size: enumAxis('size', ['sm', 'lg']),
      // `isPill` is a BOOLEAN in code but cannot be a Figma BOOLEAN property: those
      // toggle layer visibility or swap an instance and cannot change a corner radius.
      // So it is a variant axis on both sides — same shape as al-badge's Shape axis
      // below. One token flips (border-radius -> theme/border/radius/pill, 999px,
      // against the default action radius; button.scss:151-153) but it flips for every
      // Variant x State x Size, so it is a real axis, not trap 11's phantom fan-out.
      //
      // Until now the probe never rendered a pill button, so the delta was never
      // measured and `isPill` was missing from the contract's conditionalBindings
      // entirely — the same stale-probe gap that hid `size`.
      Shape: { values: ['default', 'pill'], attrs: (v) => (v === 'pill' ? { ispill: true } : {}) },
      Width: { values: ['hug', 'fill'], attrs: (v) => (v === 'fill' ? { fullwidth: true } : {}) },
    },
    {
      slots: text('Button'),
      fill: (r) => r.Width === 'fill',
      valueNames: { Variant: { default: 'Primary' } },
      // No Disabled axis: al-button never renders the native `disabled` attribute,
      // so its :disabled SCSS cannot match and a Disabled variant would be pixel-
      // identical to Default. See .mm/issues/al-button-disabled-state-is-unreachable*.
      note: 'Disabled axis withheld pending the al-button disabled bug.',
    }),

  // Icon-only is a SEPARATE Figma set (`Button (Icon)`, State-only), not an axis on Button.
  atom('al-button', 'Button (Icon)',
    { Variant: enumAxis('variant', ['secondary', 'tertiary', 'bare', 'danger']) },
    {
      key: 'al-button--icon',
      always: { hidetext: true, label: 'Icon button' },
      slots: () => [{ name: 'before', el: 'al-icon-add', html: '' }],
      valueNames: { Variant: { default: 'Primary' } },
      note: 'The existing Figma set is State-only (5 variants); Variant rows beyond Primary are reference data.',
    }),

  // Molecule, but a REPAIR TARGET: the Figma `🛠 Banner` page predates this pipeline.
  // Figma's axes are Expanded x Variant; the token truth per variant comes from here.
  // al-banner carries NO tone variant (2026-08-28). A banner is one structural
  // shape whose only behavioural prop is isDismissible; its leading glyph and
  // that glyph's colour are slot/custom-property overrides, not axes, and the
  // message + CTA are content. So Dismissible is the whole matrix.
  atom('al-banner', 'Banner',
    {
      Dismissible: boolAxis('isDismissible', 'no', 'yes'),
    },
    {
      // Measured FULL-BLEED at the reference frame's own width. al-banner is
      // `inline-size: 100%` — a page-level bar, not a hugging card — so a
      // default (hug) measurement reported a ~245px stub that looked nothing
      // like "Banner example" (600px, message left, CTA hard right). fill +
      // fillWidth is the same mechanism the brand page sections use.
      fill: () => true,
      fillWidth: 600,
      // The reference frame's own copy and trailing CTA. The link slot is what
      // makes the inner layout's space-between visible at all; measuring with
      // a bare message could never produce the design's two-part body.
      slots: () => [
        { html: "We're rolling out a new theming engine this week — some screens may look slightly different." },
        { name: 'link', el: 'al-link', html: 'Learn more' },
      ],
    }),

  atom('al-badge', 'Badge',
    {
      Variant: enumAxis('variant', ['info', 'success', 'warning', 'danger']),
      Shape: { values: ['label', 'dot'], attrs: (v) => (v === 'dot' ? { isdot: true } : {}) },
    },
    { slots: (r) => (r.Shape === 'dot' ? [] : [{ html: '8' }]) }),

  atom('al-chip', 'Chip',
    {
      Variant: enumAxis('variant', ['secondary', 'info', 'success', 'warning', 'danger']),
      Shape: enumAxis('type', ['squared']),
      Dismissible: boolAxis('isDismissible', 'no', 'yes'),
    },
    { slots: text('Chip') }),

  // Measured FULL-WIDTH like al-banner: .al-c-alert is a block-level flex row
  // and its body is width:100% (alert.scss), so on a page the close X sits at
  // the far right; shrink-wrapped it sat right after the text. Heading is the
  // Default story's ('Heads up.'): it adds the title row and moves the icon
  // and actions to the top / bottom (.al-has-title).
  atom('al-alert', 'Alert',
    {
      Variant: enumAxis('variant', ['success', 'warning', 'danger']),
      Dismissible: boolAxis('isDismissible', 'no', 'yes'),
      Heading: { values: ['no', 'yes'], attrs: (v) => (v === 'yes' ? { heading: 'Heads up.' } : {}) },
      // Action (2026-11-30, regen-al-alert): the action slot was never measured,
      // so the set could not draw the small button at the end of the alert.
      // Slot-only dimension (no attribute); copy and button props follow
      // alert.stories.ts TemplateWithAction (tertiary, sm, 'View changes').
      Action: { values: ['no', 'yes'], attrs: () => ({}) },
    },
    {
      always: { isactive: true },
      slots: (r) => (r.Action === 'yes'
        ? [
          { html: 'Alert message' },
          { html: '<al-button slot="action" variant="tertiary" size="sm">View changes</al-button>' },
        ]
        : [{ html: 'Alert message' }]),
      fill: () => true,
      fillWidth: 600,
    }),

  // Content (2026-11-30, regen-al-toast): the set drew only Variant x
  // Dismissible, so the description line, the slotted actions and the
  // auto-close progress bar were never measured and Figma could not draw them.
  // One compound dimension, one region per value, so the set stays 40 variants
  // rather than a 2x2x2 fan-out of 80. Copy follows toast.stories.ts (title kept
  // 'Toast message' in every case so one Text property reaches all): the
  // stories' default description; WithActions' Undo (sm tertiary) and View
  // archive (sm) buttons. Progress mirrors WithAutoCloseWithProgress: it renders
  // only with autoClose + showProgress (toast.ts render()); autoclosedelay 6000
  // keeps the toast open, and its countdown bar near full, while it is measured.
  atom('al-toast', 'Toast',
    {
      Variant: enumAxis('variant', ['info', 'success', 'warning', 'danger']),
      Dismissible: boolAxis('isDismissible', 'no', 'yes'),
      Content: {
        values: ['title', 'description', 'actions', 'progress'],
        attrs: (v) => (v === 'description'
          ? { description: 'The spring catalog is live on the storefront.' }
          : v === 'progress' ? { autoclose: true, autoclosedelay: 6000, showprogress: true } : {}),
      },
    },
    {
      always: { isactive: true },
      slots: (r) => (r.Content === 'actions'
        ? [
          { html: 'Toast message' },
          { html: '<al-button slot="actions" size="sm" variant="tertiary">Undo</al-button>' },
          { html: '<al-button slot="actions" size="sm">View archive</al-button>' },
        ]
        : [{ html: 'Toast message' }]),
    }),

  atom('al-heading', 'Heading',
    {
      Variant: enumAxis('variant', ['display-lg', 'display-md', 'display-sm', 'lg', 'md', 'sm']),
      Weight: boolAxis('isBold', 'regular', 'bold'),
    },
    { slots: text('Heading') }),

  atom('al-link', 'Link',
    { Size: enumAxis('variant', ['xs', 'sm', 'lg']) },
    {
      stateCases: { Disabled: { isdisabled: true } },
      always: { href: '#' }, slots: text('Link text'),
    }),

  // `State` is the INTERACTION axis everywhere (the library's own Toggle set is
  // `Checked=Off|On, State=Default|Hover|Focus|Disabled`). Semantic conditions get
  // their own axis; attribute-driven disabled/error become State values via stateCases.
  atom('al-checkbox', 'Checkbox',
    {
      Checked: {
        values: ['Off', 'On', 'Indeterminate'],
        attrs: (v) => ({ Off: {}, On: { ischecked: true }, Indeterminate: { isindeterminate: true } }[v]),
      },
      Label: boolAxis('hideLabel', 'shown', 'hidden'),
    },
    {
      stateCases: { Disabled: { isdisabled: true }, Error: { iserror: true } },
      slots: text('Checkbox label'),
      note: 'Error modelled as a State value alongside Disabled — revisit if the DS wants a separate Error axis.',
    }),

  atom('al-radio', 'Radio',
    {
      Checked: { values: ['Off', 'On'], attrs: (v) => (v === 'On' ? { ischecked: true } : {}) },
      Label: boolAxis('hideLabel', 'shown', 'hidden'),
    },
    {
      stateCases: { Disabled: { isdisabled: true }, Error: { iserror: true } },
      slots: text('Radio label'),
    }),

  atom('al-toggle', 'Toggle',
    { Checked: { values: ['Off', 'On'], attrs: (v) => (v === 'On' ? { ischecked: true } : {}) } },
    {
      stateCases: { Disabled: { isdisabled: true } },
      slots: text('Toggle label'),
    }),

  atom('al-toggle-button', 'Toggle Button',
    {
      Variant: enumAxis('variant', ['background']),
      Selected: boolAxis('isSelected', 'no', 'yes'),
      Size: { values: ['default', 'small'], attrs: (v) => (v === 'small' ? { issmall: true } : {}) },
    },
    { slots: text('Toggle') }),

  atom('al-tab', 'Tab',
    { Active: boolAxis('isActive', 'No', 'Yes') },
    {
      stateCases: { Disabled: { isdisabled: true } },
      slots: text('Tab label'),
    }),

  atom('al-avatar', 'Avatar',
    {
      Size: enumAxis('variant', ['sm']),
      Badge: {
        values: ['none', 'success', 'warning', 'danger'],
        attrs: (v) => (v === 'none' ? {} : { hasbadge: true, badgevariant: v }),
      },
    },
    { slots: text('AE') }),

  atom('al-divider', 'Divider',
    { Orientation: enumAxis('variant', ['vertical']) },
    {
      // A horizontal divider is width:100%, so in the harness's shrink-to-fit
      // `.case` it measured ZERO WIDE and its contract recorded a 0x1 root —
      // the repair skill's trap 12. Generating from that produced a bare
      // node, which is how the 2026-08-29 sweep degraded the Divider set.
      // The vertical one takes its width intrinsically and its HEIGHT from a
      // parent, which this mechanism cannot give it; that case is still
      // unmeasured and is deliberately not faked.
      fill: (r) => r.Orientation !== 'vertical',
    }),

  // `width` is a number of PIXELS (skeleton.ts writes it to --al-skeleton-width).
  // Without one the bar is width:100% of a shrink-to-fit `.case`, so Default measured
  // its own 32x16 PADDING box and Circle/Square 32x32 — the Divider trap-12 pattern,
  // and a "placeholder" a generator could only draw as a pill. The widths are the
  // stories' own args (skeleton.stories.ts: Bar width 200; Circle and Square width
  // 100, height following through aspect-ratio 1/1), so every case measures a real
  // placeholder. Case ids are unchanged (the width rides on the Shape attrs).
  atom('al-skeleton', 'Skeleton',
    {
      Shape: {
        values: ['default', 'circle', 'square'],
        attrs: (v) => (v === 'default' ? { width: '200' } : { variant: v, width: '100' }),
      },
    }),

  // `small` (spinner.ts) is the one other prop with pixels: --al-theme-icon instead
  // of --al-theme-icon-lg. It was never measured, so no case, no property and no
  // degradation expressed it (2026-11-29 build prep).
  atom('al-spinner', 'Spinner',
    {
      Tone: boolAxis('inverted', 'default', 'inverted'),
      Size: boolAxis('small', 'default', 'small'),
    }),

  atom('al-progress', 'Progress',
    {
      Shape: { values: ['bar', 'circle'], attrs: (v) => (v === 'circle' ? { iscircle: true } : {}) },
      Size: enumAxis('circleSize', ['md', 'lg', 'xl']),
      Label: boolAxis('showLabel', 'hidden', 'shown'),
    },
    {
      always: { value: '60', max: '100' },
      omit: [(r) => r.Shape === 'bar' && r.Size !== 'default'],
      // The BAR is width:100% and measured zero wide in the shrink-to-fit
      // `.case`, so al-progress generated an EMPTY 100x100 frame in Figma
      // (trap 12, and the clearest casualty of the 2026-08-29 sweep). The
      // circle is intrinsically sized and must NOT be stretched, hence the
      // per-row predicate rather than a blanket fill.
      fill: (r) => r.Shape === 'bar',
    }),

  // A gauge (role="meter"). Status is the axis a designer places: low / high /
  // optimum only ever choose one of these four fills (meter.ts regionOf), so
  // they are behavioural inputs, not axes. An omitted status with no
  // thresholds IS the info fill, hence `default` -> Info.
  atom('al-meter', 'Meter',
    {
      Status: enumAxis('status', ['success', 'warning', 'danger']),
      Size: enumAxis('size', ['sm']),
      Label: boolAxis('isLabelHidden', 'shown', 'hidden'),
    },
    {
      always: { label: 'Storage used', value: '64', max: '100', valuetext: '64 GB of 100 GB' },
      // inline-size: 100%, like the progress bar: measured shrink-to-fit it is
      // zero wide (trap 12), so every case fills.
      fill: () => true,
      valueNames: { Status: { default: 'Info' }, Size: { default: 'Md' } },
      states: ['Default'],
      note: 'Display-only. Label=hidden keeps the label and valueText for assistive technology (visually hidden row).',
    }),

  atom('al-field-note', 'Field Note',
    {},
    {
      stateCases: { Error: { iserror: true }, Disabled: { isdisabled: true } },
      slots: text('Helper text'),
    }),

  atom('al-tooltip', 'Tooltip',
    {
      Position: enumAxis('position', ['top', 'bottom', 'left', 'right']),
      Arrow: boolAxis('hasArrow', 'no', 'yes'),
    },
    {
      always: { isactive: true },
      measureRoot: '.al-c-tooltip__container',
      // al-tooltip positions its bubble against a TRIGGER. With only
      // default-slot text it rendered a childless inline-flex and measured
      // 0x0 — the last remaining "measured but got nothing" contract, and a
      // different cause from the width:100% cases (no sized parent would have
      // helped). Slots mirror the docs' own example, which is the acceptance
      // reference: a trigger, a prefix, and the tooltip text.
      slots: () => [
        { name: 'trigger', html: 'Hover me' },
        { name: 'prefix', html: '⌘ + C' },
        { html: 'Tooltip Text' },
      ],
    }),

  atom('al-text-block', 'Text Block',
    { Width: enumAxis('maxWidth', ['sm']) },
    { slots: text('<p>A passage of body copy used to verify measure and rhythm.</p>') }),

  atom('al-list-item', 'List Item',
    {
      Variant: enumAxis('variant', ['static']),
      Current: boolAxis('isCurrent', 'No', 'Yes'),
    },
    {
      stateCases: {
        Active: { isactive: true }, Disabled: { isdisabled: true }, Error: { iserror: true },
      },
      slots: text('List item'),
      note: 'Code `isactive` maps to State=Active — the attribute IS the pressed state.',
    }),

  atom('al-menu-item', 'Menu Item',
    {
      Selected: boolAxis('isSelected', 'No', 'Yes'),
      Role: {
        values: ['item', 'header', 'expandable'],
        attrs: (v) => ({
          item: {}, header: { isheader: true },
          expandable: { isexpandableheader: true, isexpanded: true },
        }[v]),
      },
    },
    {
      stateCases: { Focus: { isfocused: true }, Disabled: { isdisabled: true } },
      slots: text('Menu item'),
      note: 'Code `isfocused` maps to State=Focus — the attribute drives the focus styling.',
    }),

  atom('al-pagination-item', 'Pagination Item',
    {
      Selected: boolAxis('isSelected', 'No', 'Yes'),
      Kind: boolAxis('isExpandable', 'number', 'expandable'),
    },
    {
      stateCases: { Disabled: { isdisabled: true } },
      slots: text('3'),
    }),

  atom('al-breadcrumbs-item', 'Breadcrumbs Item',
    {
      Current: boolAxis('isCurrent', 'No', 'Yes'),
      Separator: boolAxis('hasSeparator', 'no', 'yes'),
    },
    { always: { href: '#' }, slots: text('Crumb') }),

  atom('al-stepper-item', 'Stepper Item',
    {
      Orientation: enumAxis('variant', ['vertical']),
      Status: {
        values: ['Default', 'Active', 'Complete'],
        attrs: (v) => ({ Default: {}, Active: { isactive: true }, Complete: { iscomplete: true } }[v]),
      },
      Position: boolAxis('isLast', 'middle', 'last'),
      // The item renders an icon slot and a description slot, each only when
      // filled (stepper-item.ts render: slotNotEmpty('icon' | 'description')), and
      // a label-only measurement left the set with neither layer while al-stepper's
      // measured items show "Supporting text". The DESCRIPTION is in every story and
      // in every al-stepper item, so every case carries it. The ICON is optional
      // content a designer places (the stories' Template; never al-stepper's
      // Default), so it is a slot dimension, the Dialog Footer pattern: the
      // `__icon` attr backs no prop and figma.gen.json pairs the dimension with
      // the `icon` slot. The sample glyph is 'check-circle' ON PURPOSE: it is the
      // Complete counter's own glyph (al-icon-success), and figma.gen.json's
      // nestedIconGlyphs can name only ONE glyph for every al-icon in a variant (it
      // has no per-occurrence-per-case form), so any other glyph here would be
      // swapped to check-circle silently. A designer swaps the instance's glyph.
      Icon: boolAxis('__icon', 'no', 'yes'),
    },
    {
      slots: (r) => [
        // Raw markup: the harness slot form puts no attributes on its element.
        ...(r.Icon === 'yes' ? [{ html: '<al-icon slot="icon" name="check-circle"></al-icon>' }] : []),
        { html: 'Step' },
        { name: 'description', html: 'Supporting text' },
      ],
    }),

  atom('al-accordion-panel', 'Accordion Panel',
    {
      Expanded: boolAxis('isActive', 'No', 'Yes'),
      Position: boolAxis('isLast', 'middle', 'last'),
    },
    {
      stateCases: { Disabled: { isdisabled: true } },
      slots: () => [{ name: 'header', html: 'Panel header' }, { html: 'Panel body content' }],
      // width:100% (accordion-panel.scss): shrink-wrapped it measured its copy (175px).
      fill: () => true,
      fillWidth: 400,
    }),

  // Header / Footer are OPTIONAL CONTENT: the header and footer rows render only
  // when their slot has content (dropdown-panel.ts render, slotNotEmpty). Setting
  // the flags over an empty slot measured four pixel-identical cases (2026-11-29
  // build prep), so a "yes" case fills the slot. The flag stays set as well: in the
  // measured dist it is what squares the body's corners under a header / over a
  // footer (.al-has-header / .al-has-footer), and the working tree derives the same
  // treatment from the slot, so both renderings agree. figma.gen.json pairs each
  // dimension with its SLOT (caseAxes slot form), never with the deprecated flag.
  atom('al-dropdown-panel', 'Dropdown Panel',
    {
      Header: boolAxis('hasHeader', 'no', 'yes'),
      Footer: boolAxis('hasFooter', 'no', 'yes'),
    },
    {
      slots: (r) => [
        ...(r.Header === 'yes' ? [{ name: 'header', html: 'Header' }] : []),
        { html: 'Dropdown content' },
        ...(r.Footer === 'yes' ? [{ name: 'footer', html: 'Footer' }] : []),
      ],
    }),

  atom('al-tab-panel', 'Tab Panel',
    { Active: boolAxis('isActive', 'No', 'Yes') },
    {
      slots: text('Tab panel content'),
      note: 'Active=No is display:none in the browser — it measures as missing, by design.',
    }),

  // The default slot is the TAGLINE (logo.ts: a small line under the wordmark,
  // inside the link). With nothing slotted it measured 0x0, so no case showed it and
  // the set's Text property wired to nothing. Tagline=yes slots the Default story's
  // own copy (logo.stories.ts: 'By Southleft'); no is the code default, the bare
  // wordmark al-header / al-footer nest. figma.gen.json pairs Tagline with the
  // default slot (caseAxes `slot: ""`).
  atom('al-logo', 'Logo',
    {
      Brand: enumAxis('variant', ['southleft']),
      Tagline: { values: ['no', 'yes'], attrs: () => ({}) },
    },
    {
      slots: (r) => (r.Tagline === 'yes' ? [{ html: 'By Southleft' }] : []),
      note: 'The southleft value is a LOGO ASSET, not the pruned Southleft brand theme.',
    }),

  // Selected: a highlighted day (setActiveDate, the clock-pinned June 2026 grid;
  // .al-is-active = background primary-default). The month/year view
  // (showMonthPopup, @internal) is an absolute overlay and is not measured.
  atom('al-calendar', 'Calendar',
    { Selected: { values: ['no', 'yes'], attrs: (v) => (v === 'yes' ? { setactivedate: '2026-06-18' } : {}) } },
    { note: 'A full date grid; Selected=yes highlights June 18.' }),

  // Direction is the real prop (`direction="row"` sets --row); a row is a strip of
  // 48 slots, so it is measured full-bleed at a representative width. Selected
  // highlights the 1:00 AM slot (activeTime, 24h HH:mm), inside the visible window.
  atom('al-time-selector-list', 'Time Selector List',
    {
      Direction: enumAxis('direction', ['row']),
      Selected: { values: ['no', 'yes'], attrs: (v) => (v === 'yes' ? { activetime: '01:00' } : {}) },
    },
    { fill: (r) => r.Direction === 'row', fillWidth: 480 }),

  /* ======================= MOLECULES =======================================
   * Composites. The nested al-* children below are NOT re-drawn — measure-lib marks
   * each one as an instance boundary and the builder places a real Figma INSTANCE of
   * that atom's component set (see instance-map.mjs).
   *
   * Curation rule is unchanged from the atoms: an axis has to be something a designer
   * would place on a canvas. Molecule prop surfaces are 2-3x the atoms' (Input 23,
   * Range 20), so most props are deliberately fixed via `always` instead of multiplied
   * into variants.
   * ========================================================================= */

  // Deps: al-checkbox, al-field-note. Error/Disabled are CLASS hooks (.al-is-error /
  // .al-is-disabled), not pseudo-classes, so they are attribute-driven State values.
  atom('al-checkbox-group', 'Checkbox Group',
    {
      // `direction` forwards to the group's own nested <al-layout> (2026-08-28).
      // It used to measure `variant="horizontal"`, a prop that does not exist —
      // so both Orientation cases rendered identically and the axis was dropped
      // as un-backed, while the design library's "Horizontal" column kept
      // showing it. Now it is a real prop and a real axis.
      Orientation: { values: ['default', 'horizontal'], attrs: (v) => (v === 'horizontal' ? { direction: 'row' } : {}) },
      Legend: boolAxis('hideLegend', 'shown', 'hidden'),
    },
    {
      always: { label: 'Checkbox group legend label', fieldnote: 'This is a field note.' },
      stateCases: { Error: { iserror: true, errornote: 'This is an error note.' }, Disabled: { isdisabled: true } },
      slots: () => [{ html: '<al-checkbox>Checkbox 1</al-checkbox><al-checkbox>Checkbox 2</al-checkbox><al-checkbox>Checkbox 3</al-checkbox>' }],
    }),

  // Deps: al-radio, al-field-note. Identical prop surface and SCSS to Checkbox Group.
  atom('al-radio-group', 'Radio Group',
    {
      // `direction` forwards to the group's own nested <al-layout> (2026-08-28).
      // It used to measure `variant="horizontal"`, a prop that does not exist —
      // so both Orientation cases rendered identically and the axis was dropped
      // as un-backed, while the design library's "Horizontal" column kept
      // showing it. Now it is a real prop and a real axis.
      Orientation: { values: ['default', 'horizontal'], attrs: (v) => (v === 'horizontal' ? { direction: 'row' } : {}) },
      Legend: boolAxis('hideLegend', 'shown', 'hidden'),
    },
    {
      always: { label: 'Radio group legend label', fieldnote: 'This is a field note.' },
      stateCases: { Error: { iserror: true, errornote: 'This is an error note.' }, Disabled: { isdisabled: true } },
      slots: () => [{ html: '<al-radio>Radio 1</al-radio><al-radio>Radio 2</al-radio><al-radio>Radio 3</al-radio>' }],
    }),

  // Deps: al-breadcrumbs-item. isTruncated is WITHHELD: truncation renders al-popover +
  // al-menu, neither of which exists in Figma yet, so those children could only be
  // flattened — which would silently misrepresent the library as non-composing.
  atom('al-breadcrumbs', 'Breadcrumbs',
    {},
    {
      slots: () => [{ html: '<al-breadcrumbs-item href="#">Page One</al-breadcrumbs-item><al-breadcrumbs-item href="#">Page Two</al-breadcrumbs-item><al-breadcrumbs-item href="#">Page Three</al-breadcrumbs-item>' }],
      states: ['Default'],
      note: 'Truncated variant deferred to Wave B — needs Popover + Menu in Figma first.',
    }),

  // Deps: al-menu-item. All interaction state lives in the item, none in the menu.
  atom('al-menu', 'Menu',
    { Variant: enumAxis('variant', ['simple']) },
    {
      slots: () => [{ html: '<al-menu-item isheader>Header</al-menu-item><al-menu-item>Menu Item</al-menu-item><al-menu-item>Menu Item</al-menu-item><al-menu-item isdisabled>Menu Item</al-menu-item>' }],
      states: ['Default'],
    }),

  // Deps: al-tab, al-tab-panel, al-badge. States live in al-tab.
  atom('al-tabs', 'Tabs',
    { Variant: enumAxis('variant', ['stretch']) },
    {
      slots: () => [{ html: '<al-tab>Tab One</al-tab><al-tab>Tab Two<al-badge variant="danger">2</al-badge></al-tab><al-tab isdisabled>Tab Three</al-tab><al-tab-panel slot="panel">Tab panel content</al-tab-panel>' }],
      states: ['Default'],
    }),

  // Deps: al-field-note. Real pseudo states via the shared al-input mixin
  // (hover / focus-visible / disabled / read-only), so States are genuine here.
  atom('al-input', 'Input',
    {
      Label: boolAxis('hideLabel', 'shown', 'hidden'),
      // v2 (spec 2026-08-30): the inset-label variant. Both values are rendered
      // EXPLICITLY rather than through enumAxis's "default means attribute
      // omitted" shorthand, because the generated Figma axis spells its options
      // Top/Inset — a case id of `Label Position=default` would normalise to
      // `labelposition=default` and never join to `labelposition=top`, leaving
      // every variant size-unverified.
      'Label Position': { values: ['top', 'inset'], attrs: (v) => ({ labelposition: v }) },
    },
    {
      always: { label: 'Label', placeholder: 'Placeholder', fieldnote: 'This is a field note.' },
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
        Readonly: { isreadonly: true },
      },
    }),

  // Deps: al-accordion-panel. A container component: it measures its stacked
  // panels, so the slotted panels ARE the component. `<f-po>` in the docs
  // example is a docs-only placeholder element and is replaced with plain
  // content here — the harness serves the library bundle, not the docs.
  atom('al-accordion', 'Accordion',
    { Expanded: boolAxis('expandAll', 'collapsed', 'expanded') },
    {
      slots: () => [{ html: ['Label', 'Label', 'Label'].map((l) => `<al-accordion-panel><div slot="header">${l}</div><div>Accordion Panel</div></al-accordion-panel>`).join('') }],
      fill: () => true, // width:100% (accordion.scss), as al-accordion-panel
      fillWidth: 400,
    }),

  // Deps: al-button. An overlay: `isactive` holds it open, which is the only
  // state with a measurable box — closed it renders nothing.
  atom('al-dialog', 'Dialog',
    { Footer: boolAxis('__footer', 'no', 'yes') },
    {
      always: { isactive: true, heading: 'Dialog heading' },
      measureRoot: '.al-c-dialog__container',
      slots: (r) => [
        { name: 'trigger', html: '<al-button>Open Dialog</al-button>' },
        { html: 'Dialog content' },
        ...(r.Footer === 'yes' ? [{ name: 'footer', html: '<al-button variant="bare">Close</al-button>' }] : []),
      ],
    }),

  // Deps: al-button. Overlay like Dialog; `alignment` is the axis a Figma set
  // actually needs, since each edge is a different layout.
  atom('al-drawer', 'Drawer',
    { Alignment: enumAxis('alignment', ['right']) },
    {
      always: { isactive: true },
      measureRoot: '.al-c-drawer__container',
      slots: () => [
        { name: 'trigger', html: '<al-button variant="bare">Toggle Drawer</al-button>' },
        { html: 'Drawer content' },
      ],
    }),

  // Deps: al-stepper-item. Like Accordion, the slotted items ARE the component.
  atom('al-stepper', 'Stepper',
    { Variant: enumAxis('variant', ['vertical']) },
    {
      slots: () => [{ html: '<al-stepper-item iscomplete>Label<div slot="description">Supporting text</div></al-stepper-item><al-stepper-item isactive>Label<div slot="description">Supporting text</div></al-stepper-item><al-stepper-item>Label<div slot="description">Supporting text</div></al-stepper-item>' }],
    }),

  // Deps: al-field-note, al-list, al-list-item. Same field mixin as Input, plus a
  // slotted option list — without it the control renders its trigger only. Slots
  // mirror the docs' own example, which is the acceptance reference.
  atom('al-select', 'Select',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'Label', placeholder: 'Placeholder', fieldnote: 'This is a field note.' },
      slots: () => [{ html: '<al-list><al-list-item value="List item 1">List item 1</al-list-item><al-list-item value="List item 2">List item 2</al-list-item><al-list-item value="List item 3">List item 3</al-list-item></al-list>' }],
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
        Readonly: { isreadonly: true },
      },
    }),

  // Deps: al-field-note, al-list, al-list-item. Same shape as Select; the search
  // control adds its own clear/submit affordances inside the field.
  atom('al-search', 'Search',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'Label', placeholder: 'Placeholder', fieldnote: 'This is a field note.' },
      slots: () => [{ html: '<al-list><al-list-item value="List item 1">List item 1</al-list-item><al-list-item value="List item 2">List item 2</al-list-item><al-list-item value="List item 3">List item 3</al-list-item></al-list>' }],
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
      },
    }),

  // Deps: al-button. Like al-tooltip, this positions against a TRIGGER — with no
  // trigger slot it renders nothing measurable. `isactive` holds it open, which is
  // the only state worth measuring for a Figma set.
  // Variant and Dismissible (2026-11-30, regen-al-popover): the set drew only
  // Position, so neither the header close button (isDismissible) nor the flush
  // menu panel (variant="menu", padding 0) existed in Figma. The menu case
  // mirrors the story's kebab menu (popover.stories.ts TemplateWithMenu): an
  // al-menu and no heading; the default case keeps the titled content panel.
  atom('al-popover', 'Popover',
    {
      Position: enumAxis('position', ['bottom-center', 'left', 'right']),
      Variant: {
        values: ['default', 'menu'],
        attrs: (v) => (v === 'menu' ? { variant: 'menu' } : { heading: 'Popover heading' }),
      },
      Dismissible: boolAxis('isDismissible', 'no', 'yes'),
    },
    {
      always: { isactive: true },
      measureRoot: '.al-c-popover__container',
      slots: (r) => [
        { name: 'trigger', html: '<al-button>Open Popover</al-button>' },
        r.Variant === 'menu'
          ? { html: '<al-menu label="Row actions"><al-menu-item value="edit">Edit product</al-menu-item><al-menu-item value="duplicate">Duplicate</al-menu-item><al-menu-item value="archive">Archive</al-menu-item></al-menu>' }
          : { html: 'Popover content' },
      ],
    }),

  // Deps: al-field-note. Same mixin as Input; `rows` sets the box height.
  atom('al-textarea', 'Textarea',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'Label', placeholder: 'Placeholder', fieldnote: 'This is a field note.', rows: '3' },
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
        Readonly: { isreadonly: true },
      },
    }),

  // Deps: al-button (x2, bare + icon), al-field-note.
  atom('al-input-stepper', 'Input Stepper',
    {
      Label: boolAxis('hideLabel', 'shown', 'hidden'),
      // v2 (spec 2026-08-30): the trailing-controls variant. Explicit values for
      // the same reason as al-input's Label Position above.
      Variant: { values: ['segmented', 'trailing'], attrs: (v) => ({ variant: v }) },
    },
    {
      always: { label: 'Label', fieldnote: 'This is a field note.', count: '1', min: '0', max: '5' },
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
      },
    }),

  // Deps: al-field-note. Real pseudo states on the native thumb
  // (::-webkit-slider-thumb :hover/:active/:focus-visible/:disabled).
  atom('al-range', 'Range',
    {
      Behavior: enumAxis('behavior', ['range']),
      Output: boolAxis('hasOutput', 'no', 'yes'),
    },
    {
      always: { label: 'Label', fieldnote: 'This is a field note.', value: '50' },
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
      },
    }),

  // Deps: al-icon (slotted), al-button (slotted). No states of its own.
  atom('al-empty-state', 'Empty State',
    {},
    {
      always: { heading: 'No results found', description: 'Try adjusting your filters or search terms.' },
      slots: () => [
        { name: 'icon', el: 'al-icon-search', html: '' },
        { name: 'actions', el: 'al-button', html: 'Clear filters' },
      ],
      states: ['Default'],
      note: 'The icon and actions slots are conditionally rendered — they must be filled to appear.',
    }),

  // Deps: al-button, al-field-note, al-icon. al-progress only appears mid-upload
  // (uploadFiles), which is a runtime state, not a design variant — so it is not built.
  atom('al-file-upload', 'File Upload',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'File upload', fieldnote: 'Supported format: .xml' },
      stateCases: { Disabled: { isdisabled: true }, Error: { iserror: true, errornote: 'Upload failed.' } },
      slots: () => [{ html: '<al-icon-document size="xxl"></al-icon-document>Drag and Drop files here or <al-button variant="tertiary">Browse</al-button>' }],
      note: 'Dropzone hover is :hover:not(:active,.al-is-disabled); drag state is JS-driven.',
    }),

  // Deps: al-checkbox, al-icon. columns AND data are JS PROPERTIES — without both the
  // component renders a bare <slot> and measures as nothing. Hence `props`.
  atom('al-table', 'Table',
    {
      Selectable: boolAxis('isSelectable', 'no', 'yes'),
      Sort: {
        values: ['none', 'ascending'],
        attrs: (v) => (v === 'ascending' ? { sortkey: 'name', sortdirection: 'ascending' } : {}),
      },
    },
    {
      always: { caption: 'Team roster' },
      props: () => ({
        columns: [
          { key: 'name', label: 'Name', isSortable: true },
          { key: 'role', label: 'Role', isSortable: true },
          { key: 'team', label: 'Team' },
          { key: 'status', label: 'Status', align: 'end' },
        ],
        data: [
          { id: 1, name: 'Ada Lovelace', role: 'Engineer', team: 'Platform', status: 'Active' },
          { id: 2, name: 'Grace Hopper', role: 'Architect', team: 'Compiler', status: 'Active' },
          { id: 3, name: 'Margaret Hamilton', role: 'Lead', team: 'Flight', status: 'Invited' },
        ],
      }),
      states: ['Default'],
      note: 'Row hover and sort-button hover/focus-visible exist but are per-row, not a set-level State.',
    }),

  // Deps: al-button (the "View as table" toggle); al-table only in the table view, which is a
  // runtime toggle, not a variant. data and series are JSON, passed as `props` like al-table's.
  // The plot is drawn after a ResizeObserver measures the figure, so every case fills a real
  // width (trap 12: shrink-to-fit measures zero wide and draws an empty plot). Series is the
  // anatomy axis: one series has no legend and a value label at the line end; two have a
  // legend and name labels at the ends. The crosshair and readout only exist on hover/focus.
  atom('al-line-chart', 'Line Chart',
    {
      Series: { values: ['single', 'multiple'], attrs: () => ({}) },
      Area: boolAxis('hasArea', 'no', 'yes'),
      Size: enumAxis('size', ['sm', 'lg']),
    },
    {
      always: {
        heading: 'Stock movement',
        description: 'Units per week, all warehouses',
        xkey: 'week',
        xtype: 'time',
        xformat: '{"month":"short","day":"numeric"}',
        locale: 'en-US',
      },
      props: (r) => ({
        series: r.Series === 'single'
          ? [{ key: 'outbound', label: 'Shipped' }]
          : [{ key: 'inbound', label: 'Received' }, { key: 'outbound', label: 'Shipped' }],
        data: [
          { week: '2026-10-26', inbound: 1960, outbound: 2305 },
          { week: '2026-11-02', inbound: 2210, outbound: 2088 },
          { week: '2026-11-09', inbound: 2050, outbound: 2174 },
          { week: '2026-11-16', inbound: 2330, outbound: 1996 },
        ],
      }),
      fill: () => true,
      fillWidth: 640,
      valueNames: { Series: { single: 'Single', multiple: 'Multiple' }, Size: { default: 'Md' } },
      states: ['Default'],
      note: 'Plot height = theme/layout/height/chart/{sm,md,lg}; lines 2px in theme/color/dataviz/categorical/{1,2}; gridlines border/neutral/weak; axis text body-xs content/neutral/weak, tabular figures. Crosshair, readout and table view are interaction states, not variants.',
    }),

  // Same base and furniture as Line Chart (caption, legend for 2+ series, al-button "View as
  // table" toggle), so the same fill rule (trap 12). Series is the anatomy axis: one series
  // has no legend; Grouped sets two bars side by side per row with a 2px surface gap; Stacked
  // stacks three, only the outermost segment rounded, the gaps in the surface colour; Signed is
  // one series either side of the zero line in the positive / negative colours. Orientation
  // moves the category names from under the columns to down the left side. Value labels
  // (hasValueLabels) are content, not a variant; the band highlight and readout are states.
  atom('al-bar-chart', 'Bar Chart',
    {
      Orientation: enumAxis('orientation', ['horizontal']),
      Series: { values: ['single', 'grouped', 'stacked', 'signed'], attrs: (v) => (v === 'stacked' ? { isstacked: true } : {}) },
      Size: enumAxis('size', ['sm', 'lg']),
    },
    {
      always: { heading: 'Stock by warehouse', description: 'Units, November', xkey: 'name', locale: 'en-US' },
      props: (r) => ({
        series:
          r.Series === 'single' ? [{ key: 'shipped', label: 'Shipped' }]
          : r.Series === 'signed' ? [{ key: 'net', label: 'Net change', isSigned: true }]
          : r.Series === 'grouped' ? [{ key: 'received', label: 'Received' }, { key: 'shipped', label: 'Shipped' }]
          : [{ key: 'new', label: 'New' }, { key: 'openBox', label: 'Open box' }, { key: 'refurbished', label: 'Refurbished' }],
        data: [
          { name: 'Austin', received: 2140, shipped: 2382, net: -242, new: 1620, openBox: 410, refurbished: 352 },
          { name: 'Reno', received: 1875, shipped: 1631, net: 244, new: 1104, openBox: 318, refurbished: 209 },
          { name: 'Columbus', received: 1402, shipped: 1518, net: -116, new: 1012, openBox: 296, refurbished: 210 },
          { name: 'Savannah', received: 1160, shipped: 905, net: 255, new: 640, openBox: 154, refurbished: 111 },
        ],
      }),
      fill: () => true,
      fillWidth: 640,
      valueNames: {
        Orientation: { default: 'Vertical', horizontal: 'Horizontal' },
        Series: { single: 'Single', grouped: 'Grouped', stacked: 'Stacked', signed: 'Signed' },
        Size: { default: 'Md' },
      },
      states: ['Default'],
      note: 'Plot height = theme/layout/height/chart/{sm,md,lg}, axes included. Bars at most 24px thick (icon/lg stand-in), 4px rounded data end (border/radius/xs), square base on the zero line (border/neutral/strong); 2px gaps between touching bars and stacked segments. Fills theme/color/dataviz/categorical/{1..3}, signed = dataviz/positive / negative. Gridlines border/neutral/weak; tick text body-xs content/neutral/weak, tabular figures; value labels body-xs content/neutral/default. Legend keys are 12px swatches.',
    }),

  // OHLC per period in equal bands, the volume pane below on its own axis (never a second axis
  // on the prices). Up periods hollow (surface fill, positive outline), down periods filled in
  // the negative colour; wicks 1px in the same colour. Volume adds a pane and a legend entry,
  // so it is an anatomy axis. The price axis is fitted to the data, not rounded out from zero.
  atom('al-candlestick-chart', 'Candlestick Chart',
    {
      Volume: boolAxis('hasVolume', 'no', 'yes'),
      Size: enumAxis('size', ['sm', 'lg']),
    },
    {
      always: {
        heading: 'AAPL · Apple Inc.',
        description: '30-minute bars, Eastern Time',
        locale: 'en-US',
        xformat: '{"hour":"numeric","minute":"2-digit","timeZone":"America/New_York"}',
        valueformat: '{"style":"currency","currency":"USD"}',
        volumeformat: '{"notation":"compact"}',
      },
      props: () => ({
        data: [
          { time: '2026-11-30T14:30:00Z', open: 187.11, high: 187.16, low: 186.48, close: 186.83, volume: 6100000 },
          { time: '2026-11-30T15:00:00Z', open: 186.83, high: 187.06, low: 186.49, close: 186.51, volume: 2763000 },
          { time: '2026-11-30T15:30:00Z', open: 186.51, high: 187.03, low: 185.45, close: 186.05, volume: 3818000 },
          { time: '2026-11-30T16:00:00Z', open: 186.05, high: 186.51, low: 185.53, close: 186.12, volume: 3151000 },
          { time: '2026-11-30T16:30:00Z', open: 186.12, high: 186.2, low: 185.05, close: 185.62, volume: 4004000 },
          { time: '2026-11-30T17:00:00Z', open: 185.62, high: 186.57, low: 185.51, close: 186.24, volume: 3030000 },
          { time: '2026-11-30T17:30:00Z', open: 186.24, high: 186.81, low: 185.48, close: 185.97, volume: 2004000 },
          { time: '2026-11-30T18:00:00Z', open: 185.97, high: 186.78, low: 185.93, close: 186.5, volume: 1658000 },
        ],
      }),
      fill: () => true,
      fillWidth: 640,
      valueNames: { Volume: { no: 'No', yes: 'Yes' }, Size: { default: 'Md' } },
      states: ['Default'],
      note: 'Plot height = theme/layout/height/chart/{sm,md,lg} including the volume pane (a quarter of it) and the time labels. Candle bodies at most 24px; up = fill background/neutral/default (the surface) + 1px stroke dataviz/positive, down = fill dataviz/negative; wicks 1px (border/width). Volume bars dataviz/muted with 4px rounded tops. Gridlines border/neutral/weak; volume baseline border/neutral/strong; tick text body-xs content/neutral/weak, tabular figures.',
    }),

  // Deps: al-pagination-item (in Figma). ALSO renders al-select / al-list / al-popover,
  // which are molecules not yet in Figma — the builder logs those as instance gaps
  // rather than pretending they composed.
  atom('al-pagination', 'Pagination',
    { Variant: enumAxis('variant', ['small']) },
    {
      always: { totalrecords: '200', pagesize: '20', currentitem: '1' },
      states: ['Default'],
      note: 'Ellipsis popover is closed until clicked, so its menu is not measured.',
    }),

  // Deps: al-icon (the search glyph), al-focus-trap (behavioural, paints nothing).
  // actions[] is a JS PROPERTY. A position:fixed overlay that only renders with isActive
  // set: its OUTER element measured 0x0 in flow (2026-08-21), which is what parked it.
  // Same cure as Dialog / Drawer / Popover / Tooltip: measure the PANEL itself
  // (`measureRoot`), whose box is real — 560px (--al-command-palette-width) at
  // inset-block-start 15vh. The dimmed backdrop is a ::after on the outer element,
  // outside the panel, so it is not part of the component — as with Dialog.
  //
  // Actions are the docs story's own list (command-palette.stories.ts), cut to its
  // first two groups: the full nine options plus four group headings run ~630px, past
  // the panel's max-height (60vh = 540px in the harness's 900px viewport), so the list
  // would scroll and the measured tree would carry rows the panel clips. Six rows show
  // the same anatomy (group heading, option, no icon — the story's actions carry none)
  // without measuring hidden content. Empty is the story's `Empty` case verbatim.
  atom('al-command-palette', 'Command Palette',
    {
      Content: {
        values: ['populated', 'empty'],
        attrs: (v) => (v === 'empty' ? { emptytext: 'No commands registered.' } : {}),
      },
    },
    {
      always: { isactive: true },
      measureRoot: '.al-c-command-palette__container',
      props: (r) => (r.Content === 'empty' ? { actions: [] } : {
        actions: [
          { id: 'new-file', label: 'New file', group: 'File', keywords: ['create', 'add'] },
          { id: 'open-file', label: 'Open file…', group: 'File', keywords: ['load'] },
          { id: 'save-file', label: 'Save file', group: 'File', keywords: ['persist'] },
          { id: 'theme-light', label: 'Switch to light theme', group: 'Theme', keywords: ['appearance', 'mode'] },
          { id: 'theme-dark', label: 'Switch to dark theme', group: 'Theme', keywords: ['appearance', 'mode'] },
          { id: 'brand-default', label: 'Switch brand: Default', group: 'Theme', keywords: ['brand'] },
        ],
      }),
      states: ['Default'],
      note: 'Measured as the open PANEL (measureRoot), like Dialog; the backdrop is not part of the set. '
        + 'Desktop presentation only: below $al-breakpoint-sm the panel goes full-screen (100vw x 100vh, '
        + 'no radius), a viewport rule this 1440px measurement does not exercise.',
    }),

  // Deps: al-input (a MOLECULE, instanced by name), al-icon, al-field-note.
  // Measured CLOSED: the open panel needs al-dropdown-panel + al-list, neither of which
  // is in Figma. Closed is a complete, real rendering — label, field, caret, field note.
  atom('al-combobox', 'Combobox',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'Fruit', placeholder: 'Search fruits', fieldnote: 'Type to filter.' },
      stateCases: {
        Error: { iserror: true, errornote: 'Pick a fruit.' },
        Disabled: { isdisabled: true },
      },
      note: 'Closed state only — the open dropdown needs al-dropdown-panel + al-list in Figma.',
    }),

  // Deps: al-input (MOLECULE, rendered readonly), al-icon-calendar (before),
  // al-icon-chevron-down (after), al-field-note; al-calendar inside the popup.
  // Same shape as al-combobox and measured the same way: CLOSED, which is a complete,
  // real rendering — label, readonly field, both glyphs, field note. The open popup is
  // position:absolute (out of flow, z-index 1) and only exists while the internal
  // `isActiveCalendar` state is set, so it is not measured here: its content is
  // al-calendar, which has its own measured set. Copy = the stories' args
  // (date-picker.stories.ts: label 'Select a Date', fieldNote, placeholder; Error's
  // errorNote).
  atom('al-date-picker', 'Date Picker',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'Select a Date', placeholder: 'Placeholder', fieldnote: 'This is a field note.' },
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
      },
      note: 'Closed state only — the open popup is an out-of-flow al-calendar panel (Calendar has its own set).',
    }),

  // Deps: as al-date-picker, plus al-time-selector-list, al-layout and two al-buttons —
  // all inside the popup. Closed it renders the same field as the date picker; the
  // label/copy come from date-time-picker.stories.ts.
  atom('al-date-time-picker', 'Date Time Picker',
    { Label: boolAxis('hideLabel', 'shown', 'hidden') },
    {
      always: { label: 'Select a Date & Time', placeholder: 'Placeholder', fieldnote: 'This is a field note.' },
      stateCases: {
        Error: { iserror: true, errornote: 'This is an error note.' },
        Disabled: { isdisabled: true },
      },
      note: 'Closed state only — the open popup (al-calendar + al-time-selector-list + Cancel/Submit) is out of flow.',
    }),


  /* --- southleft scope: base components tiered but never planned --- */

  atom('al-list', 'List',
    { Direction: enumAxis('direction', ['row']) },
    {
      slots: () => [{ html: '<al-list-item>First item</al-list-item><al-list-item>Second item</al-list-item><al-list-item>Third item</al-list-item>' }],
      states: ['Default'],
      note: 'Deps: al-list-item. The list itself paints nothing; it owns direction and overflow only.',
    }),

  // Trend, Size and Polarity as on al-delta; Polarity swaps only the ink. The
  // full matrix is measured on purpose (no al-delta omit row): a combination
  // with no measured case builds from the BASE tree (derive-ops), so an omitted
  // Trend=default x inverted row would draw Size=lg at md. The icon slot is
  // optional content, the stepper-item Icon pattern (__icon backs no prop;
  // figma.gen.json pairs the dimension with the slot). The glyph is the KPIBand
  // story's warning-circle: the harness bundle registers only the glyphs the
  // components themselves import, so a story-only glyph (currency-dollar,
  // package) measures as an EMPTY 24px svg.
  atom('al-stat', 'Stat',
    {
      Trend: enumAxis('trend', ['up', 'down']),
      Size: enumAxis('size', ['lg']),
      Polarity: boolAxis('isPolarityInverted', 'default', 'inverted'),
      Icon: boolAxis('__icon', 'no', 'yes'),
    },
    {
      // description (2026-11-30, regen-al-stat): the footnote line (stat.ts render(),
      // p.al-c-stat__description, rendered last) was never measured, so the set could
      // not draw it. Shown in every case, like label and delta (both optional too);
      // copy follows stat.stories.ts Hero ('As of 3:59:58 PM ET'), shortened.
      always: { value: '128', label: 'Deployments', delta: '12%', description: 'As of 3:59 PM ET' },
      slots: (r) => (r.Icon === 'yes' ? [{ html: '<al-icon slot="icon" name="warning-circle"></al-icon>' }] : []),
      states: ['Default'],
      note: 'trend=none is the implicit default. The change line renders whenever delta is set (stat.ts render).',
    }),

  // Inline signed change. The Trend axis sets the content with it, so a Down
  // variant never shows a "+" value. Polarity swaps ONLY the ink (success <->
  // danger) for every Trend x Size, so it is a real axis; it changes nothing
  // when there is no trend, so that row is omitted.
  atom('al-delta', 'Delta',
    {
      Trend: {
        values: ['default', 'up', 'down'],
        attrs: (v) =>
          v === 'up' ? { trend: 'up', value: '+0.42%' } : v === 'down' ? { trend: 'down', value: '−0.18%' } : { value: '0.00%' },
      },
      Size: enumAxis('size', ['sm', 'lg']),
      Polarity: boolAxis('isPolarityInverted', 'default', 'inverted'),
    },
    {
      omit: [(r) => r.Trend === 'default' && r.Polarity === 'inverted'],
      valueNames: { Trend: { default: 'None' }, Size: { default: 'Md' } },
      states: ['Default'],
      note: 'Display-only. value is consumer-formatted content; the visually hidden direction word is not drawn.',
    }),

  // Word-sized trend line. Trend and Polarity pick the ink exactly as al-delta's do: None is the
  // muted line with the latest point in categorical 1, Up the positive colour, Down the
  // negative one, and Polarity swaps only the colour (and changes nothing without a trend, so
  // that row is omitted). One fixed 12-point sample, so every variant draws the same shape.
  // The line fills its container's width, so every case fills (trap 12).
  atom('al-sparkline', 'Sparkline',
    {
      Trend: enumAxis('trend', ['up', 'down']),
      Polarity: boolAxis('isPolarityInverted', 'default', 'inverted'),
      Size: enumAxis('size', ['md']),
      Area: boolAxis('hasArea', 'no', 'yes'),
    },
    {
      always: {
        label: 'Inventory value, last 12 weeks',
        values: '[2.31,2.35,2.33,2.38,2.41,2.37,2.44,2.46,2.43,2.47,2.45,2.48]',
      },
      omit: [(r) => r.Trend === 'default' && r.Polarity === 'inverted'],
      fill: () => true,
      fillWidth: 240,
      valueNames: { Trend: { default: 'None' }, Size: { default: 'Sm' } },
      states: ['Default'],
      note: 'Display-only, role="img". Height Sm 24px / Md 40px; stroke 2px non-scaling; latest point 6px (Sm) / 8px (Md). The accessible name (label + computed summary) is not drawn.',
    }),

  // One whole split into parts, end to end, each as wide as its share. Height picks the form:
  // Thin is an 8px bar (rounded ends, no text) in a 24px target with the shares in the legend;
  // Tall is a 28px bar of separate blocks (4px corners) with each share printed inside in large
  // type (body-lg-bold), in whichever ink, content/neutral/default or content/inverse/default,
  // measures the higher contrast against that block. Parts 2-6 is the count the form is made
  // for; each count is a prefix of one fixed list, so every variant draws the same proportions.
  atom('al-segmented-bar', 'Segmented Bar',
    {
      Height: boolAxis('isTall', 'thin', 'tall'),
      Parts: { values: ['2', '3', '4', '5', '6'], attrs: () => ({}) },
    },
    {
      always: { heading: 'Allocation by sector', locale: 'en-US', valueformat: '{"style":"percent"}' },
      props: (r) => {
        const parts = [
          { label: 'Technology', value: 0.34 },
          { label: 'Health care', value: 0.22 },
          { label: 'Financials', value: 0.16 },
          { label: 'Energy', value: 0.12 },
          { label: 'Industrials', value: 0.09 },
          { label: 'Cash and other', value: 0.07 },
        ].slice(0, Number(r.Parts));
        const sum = parts.reduce((total, p) => total + p.value, 0);
        // Rescaled so the shown parts are the whole, as the component expects of percent values.
        return { data: parts.map((p) => ({ ...p, value: Math.round((p.value / sum) * 1000) / 1000 })) };
      },
      fill: () => true,
      fillWidth: 560,
      valueNames: { Height: { thin: 'Thin', tall: 'Tall' } },
      states: ['Default'],
      note: 'Thin: bar 8px (space/xs) centred in a 24px target (icon/lg), 2px surface gaps, rounded outer ends; legend body-xs with each share in content/neutral/default, tabular figures. Tall: bar 28px (space/xl), blocks with 4px corners (border/radius/xs), shares body-lg-bold where they fit with 3:1 contrast; the legend then gives names only (shares it cannot print move there). Fills dataviz/categorical/{1..6}; Other = dataviz/muted. Legend keys 12px swatches. The readout and table view are interaction states.',
    }),

  atom('al-testimonial', 'Testimonial',
    {},
    {
      always: { attribution: 'Jane Cooper', 'attribution-role': 'Design Lead', company: 'Northwind' },
      slots: () => [{ html: 'Altitude let us ship a coherent product surface in a quarter, not a year.' }],
      states: ['Default'],
    }),

  // al-layout owns ARRANGEMENT for everything else (AGENTS.md, 'Arrangement vs.
  // semantics'), so it has no paint of its own. Only the variants that change the
  // TRACK MODEL are worth a Figma variant; gap/align/justify are props on an instance.
  atom('al-layout', 'Layout',
    {
      Variant: enumAxis('variant', ['constrained', 'grid', 'bento']),
      Direction: enumAxis('direction', ['column']),
    },
    {
      always: { gap: 'md' },
      slots: () => [{ html: '<al-card>One</al-card><al-card>Two</al-card><al-card>Three</al-card>' }],
      states: ['Default'],
      note: 'Layout paints nothing. Variants exist for the track model only.',
    }),

  /* --- BASE-library organisms (al-web-components header/footer) -------------------
   * The base al-header / al-footer are CHROME, not compositions: one default slot each,
   * `:host { display: contents }`, and the arrangement lives in slotted <al-layout>s
   * (header.ts / footer.ts doc comments). So the measured content is each component's
   * own Default story, verbatim (header.stories.ts / footer.stories.ts), and the cases
   * are the owner's organism breakpoints (ORGANISM_BREAKPOINTS above), full-bleed.
   *
   * `baseOnly` for the same reason as the base al-card: the Southleft brand layer
   * SUPERSEDES both tags with different components (slots brand/nav/actions,
   * columns/legal), whose brandOnly entries follow below. Before these entries the
   * altitude project never measured its own header/footer at all — their contracts
   * carried no anatomy and could not be generated. */

  // Elevated is the one prop with pixels (`box-shadow: --al-theme-box-shadow-md`,
  // header.scss `.al-is-elevated`); `sticky` is position:sticky + z-index — behaviour
  // with nothing to see in a static frame, so not an axis. The dimension is named
  // Elevated so derive-ops pairs it with the `elevated` prop by name.
  atom('al-header', 'Header',
    {
      Breakpoint: breakpointAxis,
      Elevated: boolAxis('elevated', 'no', 'yes'),
    },
    {
      baseOnly: true,
      fill: () => true,
      fillWidth: atBreakpoint,
      viewport: atBreakpoint,
      maxDepth: ORGANISM_MAX_DEPTH,
      slots: () => [{
        html: '<al-layout direction="row" align="center" justify="between">'
          + '<al-logo></al-logo>'
          + '<al-layout direction="row" gap="md" align="center">'
          + '<al-link href="#">Components</al-link><al-link href="#">Tokens</al-link><al-link href="#">Patterns</al-link>'
          + '</al-layout>'
          + '<al-avatar variant="sm">MK</al-avatar>'
          + '</al-layout>',
      }],
      states: ['Default'],
      note: 'Base implementation (header.stories.ts Default). Breakpoint fans out from the measured viewport — see ORGANISM_BREAKPOINTS. '
        + 'The story composition has no small-screen arrangement: at 350px its row cannot wrap, so the logo flex-shrinks to ~28px wide — the real rendering of this markup, not a measurement fault.',
    }),

  // No props at all — Breakpoint is the whole matrix. Note the footer deliberately has
  // NO inline padding (footer.scss: "the page measure belongs to <al-layout
  // variant=constrained>"), so full-bleed its content runs edge to edge; that is the
  // component's real rendering, not a measurement artefact.
  atom('al-footer', 'Footer',
    { Breakpoint: breakpointAxis },
    {
      baseOnly: true,
      fill: () => true,
      fillWidth: atBreakpoint,
      viewport: atBreakpoint,
      maxDepth: ORGANISM_MAX_DEPTH,
      slots: () => {
        const column = (heading, links) => '<al-layout direction="column" gap="sm">'
          + `<al-heading tagname="h3" variant="sm" isbold>${heading}</al-heading>`
          + `<al-list>${links.map((l) => `<al-list-item><al-link href="#">${l}</al-link></al-list-item>`).join('')}</al-list>`
          + '</al-layout>';
        return [{
          // The DEFAULT (Altitude) wordmark, deliberately not the story's
          // variant="southleft": this is the base Altitude Footer, and a Southleft
          // mark on Altitude's Figma set would tell an AI reader the wrong brand.
          html: '<al-layout direction="row" justify="between" wrap gap="xl">'
            + '<al-logo></al-logo>'
            + '<al-layout direction="row" align="start" wrap gap="xl">'
            + column('Product', ['Features', 'Pricing', 'Changelog'])
            + column('Company', ['About', 'Careers', 'Contact'])
            + column('Resources', ['Docs', 'Support'])
            + '</al-layout>'
            + '</al-layout>'
            + '<al-divider></al-divider>'
            + '<al-layout direction="row" justify="between" align="center" wrap gap="sm">'
            + '<al-layout direction="row" align="center" wrap gap="sm">'
            + '<span>&copy; 2026 Altitude. All rights reserved.</span>'
            + '<al-link href="#">Privacy</al-link><al-link href="#">Terms</al-link>'
            + '</al-layout>'
            + '<al-layout direction="row" align="center" gap="sm">'
            + '<al-link href="#" label="X (Twitter)">X</al-link><al-link href="#" label="LinkedIn">LinkedIn</al-link>'
            + '</al-layout>'
            + '</al-layout>',
        }];
      },
      states: ['Default'],
      note: 'Base implementation (footer.stories.ts Default). Breakpoint fans out from the measured viewport — see ORGANISM_BREAKPOINTS.',
    }),

  /* --- side navigation (al-side-nav-item, al-side-nav) ----------------------------
   * The item is measured on its own at the width it has inside the docked nav (256px
   * nav minus 12px of body padding each side). `isCurrent` is its one prop with pixels;
   * hover and focus are real pseudo-states. Its icon-only drawing in the rail is NOT an
   * item prop (`isIconOnly` is internal, set by the nav), so it is captured by the nav's
   * Collapsed axis, never as an item axis.
   *
   * Icons: the harness bundle registers only the glyphs library components import
   * themselves, so `<al-icon name="package">` etc. measure as an empty 20px box. The
   * box is the real size; the glyph is an instance swap on the Figma side. */
  atom('al-side-nav-item', 'Side Nav Item',
    { Current: boolAxis('isCurrent', 'No', 'Yes') },
    {
      always: { href: '#' },
      fill: () => true,
      fillWidth: 232,
      slots: () => [{ html: '<al-icon slot="before" name="package"></al-icon>Products' }],
    }),

  // An organism: the owner's three breakpoints. At Desktop (lg and up) it is the docked,
  // viewport-tall column; Collapsed is the 64px icon rail, which exists only there (the
  // omit). At Tablet and Mobile (below lg) the host's whole box is the bar holding the
  // menu button; the off-canvas panel is NOT measured, because opening it makes the rest
  // of the harness page inert and locks its scroll (it is a modal), which would corrupt
  // every other case on the page. (Its content is the Desktop column's, in a fixed box.)
  atom('al-side-nav', 'Side Nav',
    {
      Breakpoint: breakpointAxis,
      Collapsed: boolAxis('isCollapsed', 'No', 'Yes'),
    },
    {
      omit: [(r) => r.Collapsed === 'Yes' && r.Breakpoint !== 'Desktop'],
      always: { hascollapsebutton: true },
      fill: () => true,
      fillWidth: atBreakpoint,
      viewport: atBreakpoint,
      maxDepth: ORGANISM_MAX_DEPTH,
      slots: () => [{
        html: '<al-logo slot="header" href="#"></al-logo>'
          + '<al-side-nav-item href="#"><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>'
          + '<al-side-nav-item href="#" iscurrent><al-icon slot="before" name="package"></al-icon>Products</al-side-nav-item>'
          + '<al-side-nav-item href="#"><al-icon slot="before" name="warehouse"></al-icon>Warehouses</al-side-nav-item>'
          + '<al-side-nav-item href="#"><al-icon slot="before" name="truck"></al-icon>Purchase orders<al-badge slot="after">4</al-badge></al-side-nav-item>'
          + '<al-side-nav-item href="#"><al-icon slot="before" name="chart-bar"></al-icon>Reports</al-side-nav-item>'
          + '<al-side-nav-item slot="footer" href="#"><al-icon slot="before" name="gear"></al-icon>Settings</al-side-nav-item>'
          + '<al-side-nav-item slot="footer" href="#"><al-icon slot="before" name="question"></al-icon>Help</al-side-nav-item>',
      }],
      states: ['Default'],
      note: 'side-nav.stories.ts Default. Deps: al-side-nav-item, al-logo, al-badge, al-button (menu and close buttons). '
        + 'Desktop height is the harness viewport height (the nav is 100dvh, sticky). The rail exists only at lg and up; below lg the box is the menu-button bar.',
    }),

  /* --- southleft BRAND layer (@southleft/sl-web-components) --- */

  // Layout is a measured case dimension (layout="inline" moves the regions into a
  // wrapping row, card.scss .al-c-card--inline), so derive-ops pairs it with the
  // `layout` prop by name. The three action slots are filled in every case because
  // each renders its own region (card.ts render(): the header row's action-right,
  // the actions row's -start/-end groups); unfilled they were never measured and
  // the set could not draw them. Content follows the repo's real usages
  // (apps/*: an "Apply" button at actions-start, a timestamp at actions-end); the
  // header control is a slotted al-link (the slot's kebab al-button is icon-only,
  // which has no generated counterpart: altitude-figma-generate trap 14).
  atom('al-card', 'Card',
    { Variant: enumAxis('variant', ['bare']), Layout: enumAxis('layout', ['inline']) },
    {
      // Inline is measured wider: at 360 its row wraps every region onto its own
      // line and reads as a broken stack, not "regions side by side".
      baseOnly: true, fill: () => true, fillWidth: (r) => (r.Layout === 'inline' ? 640 : 360),
      slots: () => [
        { name: 'header', html: 'Card heading' },
        { name: 'action-right', el: 'al-link', html: 'Edit' },
        { html: 'Supporting content for the card.' },
        { name: 'actions-start', el: 'al-button', html: 'Apply' },
        { name: 'actions-end', html: '2 hours ago' },
        { name: 'footer', html: 'Additional information' },
      ],
    }),

  atom('al-card', 'Card',
    { Variant: enumAxis('variant', ['bare', 'service', 'tool', 'article', 'work']) },
    {
      brandOnly: true,
      slots: () => [
        { name: 'header', html: 'Design systems' },
        { html: 'A single source of truth for product surface, shipped as code.' },
        { name: 'footer', html: 'Read more' },
      ],
      states: ['Default', 'Hover', 'Focus'],
      note: 'Brand implementation — supersedes the base al-card for this project.',
    }),

  atom('al-section-header', 'Section Header',
    { Link: { values: ['default', 'with-link'], attrs: (v) => (v === 'with-link' ? { 'link-href': '/insights', 'link-label': 'All insights' } : {}) } },
    {
      brandOnly: true,
      always: { index: '01', label: 'Insights', heading: 'What we have been thinking about', dek: 'Notes from the studio on design systems, tooling and craft.' },
      states: ['Default'],
      note: 'The rule is a ::before/::after background using a BORDER token at full strength.',
    }),

  atom('al-cta-band', 'CTA Band',
    {},
    {
      brandOnly: true,
      always: { kicker: '<cta>', heading: 'Ready to build a system your team will actually use?', dek: 'Tell us what you are working on.' },
      slots: () => [{ html: '<al-button>Start a project</al-button>' }],
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
      note: 'Transparent — its only surface is the sl-grid-texture 72px lattice + radial mask.',
    }),

  atom('al-page-hero', 'Page Hero',
    {},
    {
      brandOnly: true,
      always: { label: 'Work', heading: 'Selected work', dek: 'A few of the systems we have designed, built and handed over.' },
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
    }),

  atom('al-hero', 'Hero',
    {},
    {
      brandOnly: true,
      always: { kicker: 'Southleft', heading: 'Design systems that ship', lead: 'We design, build and hand over the system your product team builds on.' },
      slots: () => [
        { name: 'actions', el: 'al-button', html: 'Start a project' },
        { name: 'chips', html: '<al-chip>Design systems</al-chip><al-chip>Tooling</al-chip>' },
      ],
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
      note: 'Transparent; texture is the grid mixin. The __murmur canvas is JS-painted and has no CSS paint.',
    }),

  atom('al-marquee', 'Marquee',
    { Paused: boolAxis('paused', 'running', 'paused') },
    {
      brandOnly: true,
      slots: () => [{ html: '<span>Design systems</span><span data-variant="solid">/</span><span>Tooling</span><span data-variant="mono">est. 2011</span>' }],
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
      note: 'Items are read off slotted elements; the belt renders two copies for the seamless loop.',
    }),

  atom('al-logo-wall', 'Logo Wall',
    { Vivid: boolAxis('vivid', 'default', 'vivid') },
    {
      brandOnly: true,
      slots: () => [{ html: ['a', 'b', 'c', 'd'].map(() => `<img src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='28'><rect width='120' height='28' fill='%23888'/></svg>" alt="Client">`).join('') }],
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
      note: 'filter: brightness(0) invert(1) hardcodes a DARK context — no light-mode branch exists.',
    }),

  atom('al-header', 'Header',
    { Menu: boolAxis('menuOpen', 'closed', 'open') },
    {
      brandOnly: true,
      slots: () => [
        { name: 'brand', html: '<al-logo></al-logo>' },
        { name: 'nav', html: '<a href="/work" aria-current="page">Work</a><a href="/insights">Insights</a><a href="/about">About</a>' },
        { name: 'actions', el: 'al-button', html: 'Contact' },
      ],
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
      note: 'Brand implementation. Translucent bar (85% color-mix) + backdrop-filter; active nav pill is an [aria-current] rule.',
    }),

  atom('al-footer', 'Footer',
    {},
    {
      brandOnly: true,
      always: { quote: 'Build the system once. Ship on it for years.', cite: 'Southleft', copyright: '(c) 2026 Southleft, LLC' },
      slots: () => [
        { name: 'brand', html: '<al-logo></al-logo>' },
        { name: 'columns', html: '<a href="/work">Work</a><a href="/insights">Insights</a><a href="/about">About</a>' },
        { name: 'legal', html: '<a href="/privacy">Privacy</a>' },
      ],
      states: ['Default'],
      fill: () => true,
      fillWidth: 1280,
      note: 'Brand implementation. Three hairlines, all $sl-border-faint (55% of border-default-weak).',
    }),

  ...ICON_ATOMS,

];

/** Atoms deliberately NOT built as Figma components, with the reason. */
export const NOT_COMPONENTS = {
  'al-focus-trap': 'Behavioural wrapper — renders no visual surface of its own.',
  'al-icon': 'An icon LIBRARY (hundreds of glyphs), not one component. Needs its own icon-set pass.',
  'al-toggle-button-group': 'Draws nothing of its own: a block carrying role="group" around Toggle Button '
    + 'segments arranged by Layout. Its substance is behavioural (one selection, roving focus); '
    + 'document it as a composition of Toggle Button instead.',
  'al-theme-switcher': 'An EMPTY stylesheet (.al-c-theme-switcher {}): everything visible about it '
    + 'is an al-button + al-drawer + al-select composition, and its substance is behavioural (walk '
    + 'to <al-theme>, set the colour scheme and axes, dispatch). A Figma set would duplicate existing '
    + 'components and own no pixels. Document it as a composition example instead.',

};
