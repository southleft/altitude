---
title: Docs navigation follows atomic design
status: draft
summary: The docs sidebar is three sections, DOCS, COMPONENTS (foundations, atoms, molecules, organisms, templates nested) and UPDATES; Patterns became Templates at /templates; a Changelog page renders the package changelogs and pending changesets.
supersedes: []
depends_on: []
related: [decision/kicker-is-mortars-name]
code: [apps/docs/src/lib/nav.mjs, apps/docs/src/components/Sidebar.astro, apps/docs/src/components/SidebarSection.astro, apps/docs/src/lib/changelog.mjs, apps/docs/src/components/pages/ChangelogPage.astro, apps/docs/src/lib/registry.mjs, pages-root/_redirects]
verified: 2026-12-14T15:19
---

# Docs navigation follows atomic design

## Context
The sidebar had grown to an INDEX of ten mixed pages, the component tiers, a LIFECYCLE filter list and a DESIGN SYSTEMS switcher, each with a count. The owner wanted it as plain and intuitive as Nord's docs (shallow, a few short sections, a "Latest Updates" group).

## Decision
**Chose** (owner, 2026-12-14):
- **DOCS**: Overview, Get started, Tokens, Utilities, Motion.
- **COMPONENTS**: nested groups FOUNDATIONS, ATOMS, MOLECULES, ORGANISMS and TEMPLATES (each template). There are no component or template index pages (removed the same day, owner): `/components`, `/templates` and their `.md` twins 301 to the Overview; breadcrumbs are plain text; Overview tier cards open each tier's first component; Maturity's lifecycle cards filter its table in place. FOUNDATIONS is a real tier (`registry.mjs`): stories titled `Foundations/…` (Icon, retitled from `Atoms/Icon`, plus Layout and Theme, which used to fall back into Organisms).
- **UPDATES**: Changelog (new), Maturity, Migration.
- Patterns are called Templates (atomic design) in everything a reader sees, at `/templates`; `/patterns` URLs 301 to them (`pages-root/_redirects`). Internal names (`patterns.mjs`, the library's `patterns/` folder, `Patterns/` story titles) are unchanged.
- The icon catalog (`/icons`) has no sidebar entry; the Icon component page links to it.
- LIFECYCLE left the sidebar (the Maturity page links each phase); DESIGN SYSTEMS left it (the settings drawer switches system). No group shows a count; labels stay uppercase.
- Changelog: each package's CHANGELOG.md (written by `changeset version`) plus the pending `.changeset/` notes as Upcoming. The root CHANGELOG.md (pre-changesets) is not shown.

## Consequences
- Page eyebrows read `<SECTION> / 0N` from `nav.mjs`.
- A group heading is a row like its items (owner): the rows' padding and text column, the caret at the far end as on `<al-accordion>`; nested groups indent one text inset with a hairline guide (`docs.css`, measured from `--sidebar-row-inline`).
- That alignment needed `al-list` to stop writing a literal 8px on top-level rows (it now writes nothing there and `calc(var(--al-semantic-space) * depth)` below), so lists follow density ([[decision/component-literals-snap-to-tokens]]).
- A pending changeset is published on the docs site, so it must not name internal repo paths (the docs-panels leak scan fails it).
