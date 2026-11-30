# The canvas: prompt a full-page UI into existence

A chromeless, full-bleed render surface for large compositions (dashboards, app shells), with
live reload. It is the story fixture's dev server: every story and pattern renders alone on the
page, at whatever viewport you give the browser.

```bash
pnpm canvas        # http://localhost:6018
```

| Open | URL |
|---|---|
| Stock trader dashboard | `http://localhost:6018/iframe.html?id=patterns-trader-dashboard--Default` |
| Product inventory dashboard | `http://localhost:6018/iframe.html?id=patterns-inventory-dashboard--Default` |
| Any component story | `http://localhost:6018/iframe.html?id=<slug>--<Story>` (e.g. `button--Primary`) |
| A component's whole story set | `http://localhost:6018/iframe.html?id=<slug>` |

## Prompting a new composition

A composition is one file, `libs/al-web-components/patterns/<name>.stories.ts`. The canvas
picks it up as soon as it exists (`import.meta.glob`), and every save reloads the page. A
prompt that works:

> Using the Altitude design system (read `llms.txt`, the CEM and the two existing files in
> `libs/al-web-components/patterns/` as the model), build a **<what>** as
> `libs/al-web-components/patterns/<name>.stories.ts` with title `Patterns/<Title>` and one
> `Default` story. Only `al-*` components, every arrangement through `al-layout` (grid with
> `col:N@bp` item utilities), tokens only (no literal colours or px), realistic data in a
> sibling `<name>.data.ts`. Validate it with
> `node libs/al-web-components/cli/validate.mjs <file>`, then open
> `http://localhost:6018/iframe.html?id=patterns-<name>--Default` at 1440 wide and check it by
> eye in light and dark.

The same file also appears on the docs site's Patterns pages after the next docs build, so
delete it afterwards if it was only a demo.

## Notes

- Light or dark: add `&mode=light` (or `&mode=dark`, the default) to the URL; the fixture
  writes it to `<html data-al-mode>` the way a real page does.
- The dev server rewrites the two page stylesheets to `/@fs/` paths (`serveParentStylesheets`
  in `story-fixture/vite.config.mjs`); the production build that the accessibility report uses
  is unchanged.
