---
title: Altitude mcp
status: draft
summary: The Altitude MCP server (libs/altitude-mcp): tools, resources and prompts over the CEM, tokens, contracts and parity, plus its capability matrix.
aliases: []
code: [libs/altitude-mcp/]
depends_on: []
related: []
verified: 2026-12-11T11:24
---

# Altitude MCP server

## Purpose
`@southleft/altitude-mcp` (`libs/altitude-mcp/`) serves Altitude to agents over MCP: component facts from the CEM, tokens read straight from the DTCG source, contracts and Figma parity. `pnpm --filter @southleft/al-web-components start` runs it on port 6017 (streamable HTTP; `/mcp`, `/parity.json`, `/healthz`).

## How it works
- Tokens are read from `libs/al-web-components/styles/tokens/` (`src/lib/tokens.mjs`, `token-detail.mjs`): only the tier folders count. The recursive walker skips `package.json`, which the token package added on 2026-12-11.
- `scripts/build-capability-matrix.mjs` writes `CAPABILITY-MATRIX.md`; `test/smoke.mjs` asserts the tool list.

## Gotchas
- `@hono/node-server` is forced to 2.x by a root override (security); only `getRequestListener` is used.
