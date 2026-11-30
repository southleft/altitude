---
'@southleft/al-web-components': minor
'@southleft/al-react': minor
---

New `al-side-nav` and `al-side-nav-item` (React: `ALSideNav`, `ALSideNavItem`): the app shell's primary navigation, so a dashboard no longer needs page CSS, a media query or a hand-built drawer for it.

- **`al-side-nav`** is a `nav` landmark (named by `label`, default "Primary") that is a sticky, viewport-tall column at the lg breakpoint (1024px) and up. Put it first in an app grid whose first track it sizes: `<al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">`. Slots: the destinations (default), a brand (`header`), secondary destinations (`footer`) and an optional custom menu button (`trigger`).
- **Icon rail.** `isCollapsed` draws the nav as a 64px rail of icons at lg and up; each label stays the item's accessible name and shows as a chip on hover and keyboard focus. `hasCollapseButton` adds a control that toggles it; `onSideNavCollapse` / `onSideNavExpand` report the change.
- **Off-canvas below lg.** The nav shrinks to a menu button (built in, or the `trigger` slot) that opens it as a modal panel: `role="dialog"` with `aria-modal`, focus moved to the current item and trapped with `al-focus-trap`, the page inert and its scroll locked. Escape, the close button, an outside press, choosing an item or reaching lg close it and return focus to the button. `isActive`, `open()`, `close()`, `toggleActive()`, `onSideNavOpen` and `onSideNavClose` follow `al-drawer`'s shape.
- **`al-side-nav-item`** is a link (`href`) or a button with a `before` icon, a label and an `after` slot (a count). `isCurrent` sets `aria-current="page"`; `onSideNavItemSelect` (with `value`, `href` and the originating click) bubbles to the nav for client-side routing.
- Override hooks: `--al-side-nav-width`, `--al-side-nav-rail-width`, `--al-side-nav-inset-block-start`, `--al-side-nav-background`, `--al-side-nav-border-inline-end`.
