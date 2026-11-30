---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

Every component now documents itself truthfully (a purpose / when-to-use / when-not description and an `@summary` in place of the `Component: al-x` stub, one-sentence first lines, typed `@fires` payloads, real `@cssproperty` defaults, plumbing marked `@internal`), and the behaviour behind the false documentation was fixed. Renamed members keep their old names as deprecated aliases that still work. Consumer-visible changes:

**Overlays**
- `al-popover`, `al-select`, `al-combobox`, `al-search`, `al-date-picker` and `al-tooltip` open their panels in the top layer (Popover API, anchored to the trigger; a measured fallback where CSS anchor positioning is missing), so an `al-card`, a table cell or any `overflow: hidden` ancestor no longer clips them. Placement is unchanged. A closed `al-popover` panel is `display: none`, so it no longer widens the page; `--al-popover-offset` and `--al-popover-shift` set on the host now take effect. `al-date-time-picker` is not converted yet.
- `al-popover` and `al-dialog` paint their own foreground colour; `al-popover` `variant` accepts `default`.

**Forms**
- `al-checkbox`, `al-toggle`, `al-textarea`, `al-select`, `al-date-picker`, `al-date-time-picker` and `al-input-stepper` are form-associated; `al-input`'s initial and programmatic `value` now reach `FormData`, and a disabled field submits nothing.
- `al-select`'s `value` is the chosen option's value (its text when it has none); `selectedLabel`, `selectedOption`, `searchLabel` and `onSelectChange` are new, `hasSearch` filters, and focus returns to the field after a pick or Escape. Its own `title` property, which shadowed `HTMLElement.title` and was never rendered, is gone, so the native `title` works again.
- `al-search` gains `onSearchSubmit` and `onSearchSelect`; a chosen result writes its value and closes the panel; the keyboard highlight is visible; the default "Find asset" placeholder is gone.
- `al-input-stepper` renders and submits `value` (`count` is a deprecated alias), clamps to `min`/`max`, forwards `step`, and disables its buttons at a bound or while read-only.
- `al-input`, `al-input-stepper`: `isError` sets `aria-invalid`; late field and error notes are referenced. `al-input` `autoComplete` accepts any WCAG 1.3.5 token.
- `al-file-upload`: `accept` matches `.ext`, MIME types and `type/*`; event entries carry `file`; remove buttons are named "Remove <file>"; a keyboard focus ring is drawn on the drop zone.
- `al-checkbox` / `al-radio` keep the danger edge when checked in error; `al-checkbox-group` finds checkboxes nested in an `al-layout`. Standalone `al-radio`s sharing a `name` form one group; `al-radio-group` has one tab stop and fires `onRadioGroupChange` on click.
- A disabled text field's edge is `border-neutral-strong` (was the text colour), still dimmed; `al-input`'s inset label starts where the value starts; `al-range` readouts are 12px at every density and a disabled range dims once.

**Attributes that said "false"**
- Boolean attributes of `al-tooltip`, `al-toast`, `al-toggle`, `al-toggle-button`, `al-textarea`, `al-time-selector-list` and `al-alert` read `="false"` as false. `al-button` `isPressed` accepts `true`/`false`/`mixed` and renders a pressed treatment.
- An unset `al-alert` `isActive` now shows the alert (it rendered nothing); `isActive="false"` hides it. `heading` replaces `title` (deprecated), `variant="info"` and `closeLabel` are new.

**Navigation and structure**
- `al-tabs`: exactly one panel shows after a programmatic `activeIndex` change; tabs added later are wired; keys typed inside a panel are no longer swallowed.
- `al-pagination`: `pageSizeOptions` is a JSON attribute, the initial `currentItem` is kept, pages are `ceil(total / pageSize)`, and `aria-current="page"` marks the current page.
- `al-breadcrumbs` truncation keeps the current page; `overflowLabel` names the overflow menu. The current item without `href` is a `<span aria-current="page">`.
- `al-divider` `orientation` replaces `variant` (deprecated) and a vertical divider is now drawn in a row; `al-drawer` `position` replaces `alignment`; `al-combobox` `position` replaces `align`; `al-command-palette` `dialogLabel` replaces `ariaLabel` and gains a `trigger` slot.
- `al-dialog`, `al-drawer` and `al-command-palette` run their full open/close contract when `isActive` is set; `al-drawer` honours `disableBackdropClick`.
- `al-theme` with no `mode` inherits the nearest ancestor's mode (the outermost host still renders light).
- `al-layout` `size="full"` keeps its gutters and a bento honours `gap`; `al-header` no longer widens past a narrow grid cell.
- `al-card` `variant` and `layout` accept `default`; a stretched card's regions pack at the top. `al-progress`'s label is body-sm; `al-list-item` error rows meet WCAG 1.4.3.
- `al-side-nav`: the fading backdrop no longer swallows presses for the length of its fade after the panel closes.
- Also fixed: `al-chip` dismisses on Delete and Backspace and never prints "false"; `al-calendar` implements `disabled` and highlights a preselected `selectedDate`; `al-accordion` `expandOneOnly` closes siblings through `close()` (events fire); `al-badge` dot no longer widens the page; `al-link` `isDisabled` drops `href`; `al-list-item` `onClick` is a deprecated property and `select` is typed; `al-menu` reflects `id`; `al-spinner` gains `label`; `al-skeleton` `width`/`height` apply on every change; `al-stepper` renumbers added steps; `al-toast` starts its countdown when shown; `al-tooltip` opens on keyboard focus of a slotted trigger.

**Tokens**
- New `--al-theme-layout-height-sparkline-sm` / `-md` (24px / 40px) and `--al-theme-opacity-dataviz-area` (0.1, backed by the new tier-1 `--al-opacity-10`). `al-sparkline` and `al-line-chart` read them instead of icon-size stand-ins and a literal opacity; they render the same.

**Validator (`npx altitude-validate`)**
- No longer reports Lit arrow-function bindings as unknown attributes. New findings: non-JSON values for array/object attributes, `="false"` on a boolean that reads it as true, deprecated elements and attributes, a page whose root mode is missing, and a page that loads no design-system stylesheet.
