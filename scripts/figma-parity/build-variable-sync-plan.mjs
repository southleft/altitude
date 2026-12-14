#!/usr/bin/env node
/**
 * build-variable-sync-plan.mjs — the code -> Figma VARIABLE sync, as a
 * deterministic plan plus everything needed to apply it in one step.
 *
 * WHAT IT DECIDES, for every Figma variable path the DTCG tokens define:
 *   - its Figma name (scripts/lib/figma-variable-names.mjs — the tier-1
 *     typography primitives live under `typography/` in the file);
 *   - codeSyntax.WEB: `var(--al-…)`, derived with the token build's own naming
 *     rule (Style Dictionary `name/kebab`, `@` dropped) and VERIFIED against the
 *     built CSS; `$al-breakpoint-*` for breakpoints (Sass only); removed for the
 *     two tokens the build never emits (`-italic` / `-underline` names);
 *   - its collection and modes, from the LIVE file's layout (LIVE_LAYOUT below,
 *     verified against a live inventory whenever one is supplied);
 *   - its value in every mode, in Figma units (scripts/lib/figma-token-values.mjs:
 *     opacity as a percentage, durations in ms, one font family, hex colours,
 *     aliases by Figma name);
 *   - its scopes, from the role the token's family is authored for (SCOPE_RULES);
 *   - a durable description: the token's own $description/usage text plus the
 *     CSS name, linted for session-log phrasing;
 *   - whether it is created when missing (new tokens are; code-only, legacy and
 *     brand-only tokens are not — NOT_CREATED_IN_FIGMA in scripts/lib/token-variables.mjs).
 * And for styles: effect styles renamed `box-shadow/*` -> `theme/box-shadow/*`
 * (what every contract and the generator use), and the 20 italic/underline
 * text styles — which no CSS is emitted for — hidden from publishing with a
 * `_` prefix. Nothing is deleted, except the Figma-only variables on the
 * reviewed FIGMA_ONLY allowlist, and only on an explicit
 * `--exec --write --delete-figma-only` after a full scan proves them unbound
 * (bindings are moved to the nearest token first, every one recorded).
 *
 * OUTPUTS
 *   .altitude/token-sync/variable-sync-plan.json   TRACKED. A pure function of
 *       the token tree and the rules in this file: no clock, no live state, no
 *       build output, so --check is meaningful on a clone and in CI.
 *   <out-dir>/ (default .altitude/token-sync/out/, gitignored)
 *       apply.dry-run.js / apply.write.js / apply.write+fix-values.js
 *           ONE figma_execute body each (~120 KB): guarded, idempotent, reports
 *           a diff, reads its writes back. Run the dry run first.
 *       parts/<n>-<collection>.{dry-run,write}.js
 *           the same, split per collection (35-65 KB) for a client that must
 *           paste the code itself; apply in numeric order (alias targets first)
 *       inventory.js                    read-only live dump for --live (description hashes)
 *       inventory.descriptions.js       the same with description TEXT (parity scoreboard variables.json)
 *       import/tokens.config.json + import/altitude-variables.tokens.json
 *       figma_import_tokens.args.json   { configPath, dryRun } — the server reads
 *           the DTCG payload (values + codeSyntax + non-empty scopes) from disk
 *       figma_batch_create_variables.args.json   creates, as templates with
 *           {{collection:…}} / {{mode:…}} / {{variable:…}} placeholders,
 *           resolved to real ids when --live is a full inventory
 *       figma_batch_update_variables.args.json   literal value fixes (needs --live)
 *       live-diff.json                  with --live: exactly what would change
 *
 * THE MCP TOOLS CANNOT CARRY EVERYTHING — which is why the snippet exists:
 *   figma_import_tokens        sets values, codeSyntax and scopes, but treats an
 *                              EMPTY scope list as ALL_SCOPES (figma-console-mcp
 *                              2.4.1 normalizeScopesForComparison / buildUpdatePayloads),
 *                              so a tier-1 primitive's `[]` would be widened to
 *                              every picker. Those tokens carry NO scopes in the
 *                              payload. It never writes descriptions.
 *   figma_batch_create_variables  values and description only — no scopes, no codeSyntax.
 *   figma_batch_update_variables  literal values only — no aliases, no metadata.
 *   figma_export_tokens        cannot tell scopes [] from ALL_SCOPES either, so a
 *                              round-trip export cannot verify them; the snippet's
 *                              read-back does.
 *
 * USAGE
 *   node scripts/figma-parity/build-variable-sync-plan.mjs            write plan + apply artifacts
 *   node scripts/figma-parity/build-variable-sync-plan.mjs --dry-run  summary only, writes nothing
 *   node scripts/figma-parity/build-variable-sync-plan.mjs --check    regenerate-and-diff gate
 *     --live <file>   diff against a live inventory: inventory.js output, a
 *                     figma_export_tokens DTCG export, or a figma-lint details dump.
 *                     Every planned collection name must be exactly ONE live
 *                     collection (none, or two or more, fails the run), and each
 *                     variable is matched in its planned collection by id.
 *     --out-dir <dir> where apply artifacts go
 *     --json          (with --dry-run) print the summary as JSON
 *   node scripts/figma-parity/build-variable-sync-plan.mjs --exec [--write] [--fix-values] [--port 9401]
 *     run the apply snippet through the figma-console shim (scripts/figma-atoms/mcp-shim.mjs):
 *     figma_navigate(lock) -> positive target check -> figma_execute. DRY RUN unless --write.
 *     REFUSES (exit 1, before the shim is touched) when any check of this run
 *     failed or the tracked plan is stale: what lands in Figma is the reviewed plan.
 *     Exits 1 (NOT APPLIED) when the snippet itself refuses before its first
 *     write: the open file is not the plan's, or a planned collection name is
 *     carried by no local collection or by more than one.
 *     --scan-figma-only    also scan every node for bindings to the Figma-only variables
 *     --delete-figma-only  (with --write) rebind them to the nearest token, then delete
 *                          the ones nothing binds any more — FIGMA_ONLY allowlist only
 *
 * APPLY IN MINUTES (final sync)
 *   1. node scripts/figma-parity/build-variable-sync-plan.mjs
 *   2. node scripts/figma-parity/build-variable-sync-plan.mjs --exec            (dry run: read the diff)
 *   3. node scripts/figma-parity/build-variable-sync-plan.mjs --exec --write    (apply; verify block must be empty)
 *   4. node scripts/figma-parity/build-variable-sync-plan.mjs --exec            (expect counts.changes = 0)
 *   5. node scripts/figma-parity/build-variable-sync-plan.mjs --exec --scan-figma-only   (who binds the
 *      Figma-only variables, and their nearest token), then --exec --write --delete-figma-only,
 *      then --exec --scan-figma-only again (every one `absent`)
 *   6. figma_export_tokens -> pnpm run parity:tokens-drift -- <export.json>     (value drift)
 *   Without the shim: figma_execute out/apply.dry-run.js, then out/apply.write.js
 *   (or out/parts/* in order). Values that drifted are only REPORTED unless the
 *   write runs with --fix-values (code wins: the owner's rule for token values).
 *
 * Exit: 0 ok; 1 a check, verification or lint failed; 2 usage / unsupported project.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { resolveProject } from '../../libs/altitude-mcp/src/lib/ds-project.mjs';
import { argOf, hasFlag } from '../lib/argv.mjs';
import { figmaTokenDescription } from '../lib/figma-token-description.mjs';
import {
  declaredNames,
  effectStyleNamesForPath,
  emittedNameForPath,
  figmaNameForPath,
  pathForFigmaName,
  textStyleNameForPath,
} from '../lib/figma-variable-names.mjs';
import { aliasTarget, figmaSpecFor, isStyleToken, loadTokenIndex, notCreatedReason, primaryLeaf } from '../lib/token-variables.mjs';
import { axisOfFile, schemeOfFile, themeOfFile } from '../../libs/al-web-components/styles/tokens/scripts/model-layout.mjs';
import { fnv1a, renderApplySnippet, renderInventorySnippet } from './variable-sync-snippet.mjs';

const GENERATOR = 'scripts/figma-parity/build-variable-sync-plan.mjs';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TOKENS_DIR = join(ROOT, 'libs/al-web-components/styles/tokens');
const PLAN_REL = '.altitude/token-sync/variable-sync-plan.json';
const OUT_REL = '.altitude/token-sync/out';

// ── the live file's layout ───────────────────────────────────────────────
//
// Figma matches a collection BY NAME, so placement is not a free choice: a
// variable created in a collection the file does not have is created in a NEW
// collection beside the real one (scripts/build-figma-payload.mjs documents the
// duplicate-collection incident). This is the layout READ from the live file on
// 2026-11-29 (figma-lint inventory, 408 variables: Tier 1 | Primitive 133,
// Tier 1 | Colors 126, Tier 2 | Theme 149) — not the token tree's tiering:
// the tier-2 spacing/size/layout/border/icon/opacity semantics live in
// "Tier 1 | Primitive", and the tier-3 header/body/focus-ring colours in
// "Tier 2 | Theme". `--live` re-verifies every rule against the file; a
// variable that sits elsewhere fails the run rather than placing new siblings
// in the wrong collection. First matching prefix wins.
export const LIVE_LAYOUT = Object.freeze({
  altitude: Object.freeze({
    collections: Object.freeze([
      Object.freeze({ name: 'Tier 1 | Primitive', modes: Object.freeze(['Default']), defaultMode: 'Default' }),
      Object.freeze({ name: 'Tier 1 | Colors', modes: Object.freeze(['Default']), defaultMode: 'Default' }),
      Object.freeze({ name: 'Tier 2 | Theme', modes: Object.freeze(['Dark', 'Light']), defaultMode: 'Dark' }),
    ]),
    placement: Object.freeze([
      Object.freeze({ prefix: 'theme/color/', collection: 'Tier 2 | Theme' }),
      Object.freeze({ prefix: 'theme/animation/', collection: 'Tier 2 | Theme' }),
      Object.freeze({ prefix: 'color/', collection: 'Tier 1 | Colors' }),
      Object.freeze({ prefix: '', collection: 'Tier 1 | Primitive' }),
    ]),
    pathPlacement: Object.freeze([
      Object.freeze({ prefix: 'semantic.color.', collection: 'Tier 2 | Theme' }),
      Object.freeze({ prefix: 'semantic.animation.', collection: 'Tier 2 | Theme' }),
    ]),
    /** Code mode -> Figma mode. A single-valued token takes every mode of its collection. */
    modes: Object.freeze({ light: 'Light', dark: 'Dark' }),
  }),
});

// ── the target layout (#113) ───────────────────────────────────────────────
//
// What the file's collections WILL be once the live dry run (#113) moves it to
// Mortar's layout: read from every source file's $extensions
// ["com.figma.collection"] / ["com.figma.modeName"] (check:token-tiers
// figma-collection holds them to .altitude/token-grammar.json). One collection
// per folder, one mode per file: Tier 2 | Color Scheme (Light, Dark), one per
// axis (Density, Contrast, Motion, Shape, Text Size), Tier 3 | Recipe and
// Tier 3 | Appearance (seven modes). The apply snippet still writes the LIVE
// layout above: it refuses to create collections, so the move is the dry run's.
// Each planned variable records `targetCollection`; recipe slots and axis
// tokens, which the live layout cannot hold, are counted here per collection.
export function targetLayout(tokensDir) {
  const walk = (dir) => readdirSync(dir).sort().flatMap((n) => {
    const full = join(dir, n);
    return statSync(full).isDirectory() ? walk(full) : n.endsWith('.json') && n !== 'package.json' ? [full] : [];
  });
  const collections = new Map();
  const pathCollection = new Map();
  const pathRank = new Map();
  const errors = [];
  // A path lives in ONE collection. A collection with modes holds it over a
  // single-mode one (a scheme or axis restates a semantic path per mode); a
  // theme only decides a path no base file defines.
  const RANK = (rel) => (schemeOfFile(rel) || axisOfFile(rel) ? 0 : themeOfFile(rel) ? 2 : 1);
  for (const file of walk(tokensDir)) {
    const rel = relative(tokensDir, file).split(sep).join('/');
    const json = JSON.parse(readFileSync(file, 'utf8'));
    const name = json.$extensions?.['com.figma.collection'];
    const mode = json.$extensions?.['com.figma.modeName'];
    if (!name || !mode) {
      errors.push(`${rel}: no com.figma.collection / com.figma.modeName`);
      continue;
    }
    if (!collections.has(name)) collections.set(name, { name, modes: [], files: 0, tokens: new Set() });
    const c = collections.get(name);
    c.files += 1;
    if (!c.modes.includes(mode)) c.modes.push(mode);
    const leaves = (node, segs) => {
      for (const [k, v] of Object.entries(node ?? {})) {
        if (k.startsWith('$') || !v || typeof v !== 'object') continue;
        if ('$value' in v) {
          const p = [...segs, k].join('.');
          c.tokens.add(p);
          const rank = RANK(rel);
          if (!pathCollection.has(p) || rank < pathRank.get(p)) {
            pathCollection.set(p, name);
            pathRank.set(p, rank);
          }
        } else leaves(v, [...segs, k]);
      }
    };
    leaves(json, []);
  }
  const DEFAULT_FIRST = (modes) => [...modes.filter((m) => m === 'Default'), ...modes.filter((m) => m !== 'Default')];
  return {
    collections: [...collections.values()].map((c) => ({ name: c.name, modes: DEFAULT_FIRST(c.modes), files: c.files, tokens: c.tokens.size })),
    pathCollection,
    errors,
  };
}

// ── Figma-only variables ─────────────────────────────────────────────────
//
// Live variables with NO code token. Code is the source of truth for tokens,
// and a Figma-only variable misleads AI composition into binding a value code
// cannot express, so each is DELETED when nothing binds it; when something
// does, it is first rebound to the NEAREST real token (same collection, same
// family, closest live value — a tie is never broken by guessing) and every
// rebind is recorded (decision 2026-11-29, triage "Sync-prep decisions").
//
// This list is an ALLOWLIST, the positive guard on a destructive step: the
// apply snippet only ever deletes a variable named here, in its collection.
// Any other live-only variable is reported as unreviewed and left alone.
// Read from the live file on 2026-11-29 (figma-lint inventory, 408 variables:
// exactly these three have no token). `--live` re-derives the live-only set
// and names any difference.
export const FIGMA_ONLY = Object.freeze({
  altitude: Object.freeze([
    Object.freeze({ name: 'border/radius/3', collection: 'Tier 1 | Primitive', family: 'border/radius/' }),
    Object.freeze({ name: 'typography/line-height/116', collection: 'Tier 1 | Primitive', family: 'typography/line-height/' }),
    Object.freeze({ name: 'typography/line-height/76', collection: 'Tier 1 | Primitive', family: 'typography/line-height/' }),
  ]),
});

// ── scopes ───────────────────────────────────────────────────────────────
//
// Scopes decide which Figma pickers offer a variable. They do not limit what
// the Plugin API can bind, so the generator's bindings are unaffected; they
// steer designers and AI composition toward the token AUTHORED for a surface.
// Each rule quotes the family's own "Legal CSS surface" from its usage text.
// Tier-1 primitives are offered nowhere ([]): they are consumed through tier-2
// aliases, which is the live file's convention for 8 of its 9 colour ramps and
// every sampled primitive. A variable family with NO rule fails the build — a
// new family must be given a surface, never a silent ALL_SCOPES.
export const SCOPE_RULES = Object.freeze([
  { tier: 1, scopes: [], why: 'tier-1 primitive: consumed through a tier-2 alias, never bound directly' },
  // v3 semantic colour (.altitude/TOKEN-ARCHITECTURE.md § Colour). Same surfaces as v2.
  { prefix: 'semantic.color.background', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'Legal CSS surface: background-color, background' },
  { prefix: 'semantic.color.layer', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'Mortar layers are surface fills: background-color, background' },
  { prefix: 'semantic.color.content', scopes: ['TEXT_FILL', 'SHAPE_FILL', 'STROKE_COLOR'], why: 'Legal CSS surface: color, fill, stroke (text and icon glyphs)' },
  { prefix: 'semantic.color.border', scopes: ['STROKE_COLOR'], why: 'Legal CSS surface: border-color, border, outline-color (focus-ring included)' },
  { prefix: 'semantic.color.shadow', scopes: ['EFFECT_COLOR'], why: 'shadow tints the box-shadow composites embed' },
  { prefix: 'semantic.color.transparent', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'translucent fills: washes and the modal backdrop' },
  { prefix: 'semantic.color.interaction', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'hover / pressed films laid over a fill' },
  { prefix: 'semantic.color.data-viz', scopes: ['FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR'], why: 'chart mark colour only (bars, areas, lines, points); labels use content tokens' },
  { prefix: 'theme.color.background', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'Legal CSS surface: background-color, background' },
  { prefix: 'theme.color.header', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'an app-header surface background (tier-3 alias of a background role)' },
  { prefix: 'theme.color.body', scopes: ['FRAME_FILL', 'SHAPE_FILL'], why: 'the page canvas background (tier-3 alias of a background role)' },
  { prefix: 'theme.color.content', scopes: ['TEXT_FILL', 'SHAPE_FILL', 'STROKE_COLOR'], why: 'Legal CSS surface: color, fill, stroke (text and icon glyphs)' },
  { prefix: 'theme.color.border', scopes: ['STROKE_COLOR'], why: 'Legal CSS surface: border-color, border, outline-color' },
  { prefix: 'theme.color.focus-ring', scopes: ['STROKE_COLOR'], why: 'Legal CSS surface: outline, outline-color, border-color' },
  { prefix: 'theme.color.inverse', scopes: ['TEXT_FILL', 'FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR'], why: 'Legal CSS surface: color, background-color, border-color' },
  { prefix: 'theme.color.shadow', scopes: ['EFFECT_COLOR'], why: 'shadow tints the box-shadow composites embed' },
  { prefix: 'theme.color.dataviz', scopes: ['FRAME_FILL', 'SHAPE_FILL', 'STROKE_COLOR'], why: 'chart mark colour only (bars, areas, lines, points); labels use content tokens' },
  { prefix: 'semantic.space', scopes: ['GAP'], why: 'Legal CSS surface: margin, padding, gap' },
  { prefix: 'semantic.size', scopes: ['WIDTH_HEIGHT'], why: 'control and icon heights, max-widths, chart plot heights: width, height' },
  { prefix: 'semantic.border.radius', scopes: ['CORNER_RADIUS'], why: 'Legal CSS surface: border-radius' },
  { prefix: 'semantic.border.width', scopes: ['STROKE_FLOAT'], why: 'Legal CSS surface: border-width, outline-width' },
  { prefix: 'semantic.border.style', scopes: [], why: 'border / outline style: no Figma property binds a variable to stroke style' },
  { prefix: 'semantic.opacity', scopes: ['OPACITY'], why: 'Legal CSS surface: opacity' },
  { prefix: 'semantic.animation', scopes: [], why: 'durations and easings: no Figma property can bind a variable to a transition' },
  { prefix: 'semantic.z-index', scopes: [], why: 'stacking order: code-only, never created in Figma (NOT_CREATED_IN_FIGMA)' },
  { prefix: 'semantic.effect.background.blur', scopes: ['EFFECT_FLOAT'], why: 'backdrop blur radius: a background-blur effect\'s radius' },
  { prefix: 'semantic.effect.gradient', scopes: [], why: 'gradient angle, stop position and keywords: no Figma property binds a variable to a gradient paint' },
  { prefix: 'semantic.transform', scopes: [], why: 'scale, translate, rotate, skew: no Figma property binds a variable to a transform' },
  { prefix: 'semantic.typography.font-family', scopes: ['FONT_FAMILY'], why: 'Legal CSS surface: font-family' },
  { prefix: 'semantic.typography.letter-spacing', scopes: ['LETTER_SPACING'], why: 'Legal CSS surface: letter-spacing' },
  { prefix: 'semantic.typography.body', byLeaf: { 'font-family': ['FONT_FAMILY'], 'font-size': ['FONT_SIZE'], 'line-height': ['LINE_HEIGHT'] }, why: 'the body type scale: family, size and line-height of each size' },
  { prefix: 'semantic.typography.heading', byLeaf: { 'font-family': ['FONT_FAMILY'], 'font-size': ['FONT_SIZE'], 'line-height': ['LINE_HEIGHT'] }, why: 'the heading type scale: family, size and line-height of each size' },
  { prefix: 'semantic.typography.overline', byLeaf: { 'font-family': ['FONT_FAMILY'], 'font-size': ['FONT_SIZE'], 'line-height': ['LINE_HEIGHT'] }, why: 'the overline (metadata) role: family, size and line-height' },
  { prefix: 'semantic.typography.display', byLeaf: { 'font-family': ['FONT_FAMILY'], 'font-size': ['FONT_SIZE'], 'line-height': ['LINE_HEIGHT'] }, why: 'the display type scale: family, size and line-height of each size' },
  { prefix: 'semantic.typography.font-size', scopes: ['FONT_SIZE'], why: 'Legal CSS surface: font-size' },
  { prefix: 'semantic.typography.line-height', scopes: ['LINE_HEIGHT'], why: 'Legal CSS surface: line-height' },
  { prefix: 'semantic.typography.font-weight', scopes: ['FONT_STYLE'], why: 'Legal CSS surface: font-weight (Figma holds the style name, e.g. "Bold")' },
  // Tier 3 recipes (.altitude/RECIPES.md): a slot binds where its CSS property does.
  { prefix: 'recipe.focus-ring.color', scopes: ['STROKE_COLOR'], why: 'outline-color' },
  { prefix: 'recipe.focus-ring.style', scopes: [], why: 'outline-style: no Figma property binds a variable to stroke style' },
  { prefix: 'recipe.focus-ring', scopes: ['STROKE_FLOAT'], why: 'outline-width, outline-offset' },
  { prefix: 'recipe', scopes: [], why: 'not created yet (#113); scopes follow each slot property when the collection lands' },
  { prefix: 'theme.space', scopes: ['GAP'], why: 'Legal CSS surface: margin, padding, gap' },
  { prefix: 'theme.size', scopes: ['WIDTH_HEIGHT'], why: 'control heights: width, height' },
  { prefix: 'theme.layout', scopes: ['WIDTH_HEIGHT'], why: 'Legal CSS surface: max-width (and chart plot heights)' },
  { prefix: 'theme.icon', scopes: ['WIDTH_HEIGHT'], why: 'Legal CSS surface: width, height (set together on <al-icon>)' },
  { prefix: 'theme.border.radius', scopes: ['CORNER_RADIUS'], why: 'Legal CSS surface: border-radius' },
  { prefix: 'theme.border.width', scopes: ['STROKE_FLOAT'], why: 'Legal CSS surface: border-width, outline-width' },
  { prefix: 'theme.opacity', scopes: ['OPACITY'], why: 'Legal CSS surface: opacity' },
  { prefix: 'theme.animation', scopes: [], why: 'durations and easings: no Figma property can bind a variable to a transition' },
]);

/** Scopes Figma accepts per resolvedType (Plugin API VariableScope). */
const VALID_SCOPES = Object.freeze({
  COLOR: new Set(['ALL_SCOPES', 'ALL_FILLS', 'FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'EFFECT_COLOR']),
  FLOAT: new Set(['ALL_SCOPES', 'TEXT_CONTENT', 'CORNER_RADIUS', 'WIDTH_HEIGHT', 'GAP', 'STROKE_FLOAT', 'EFFECT_FLOAT', 'OPACITY', 'FONT_WEIGHT', 'FONT_SIZE', 'LINE_HEIGHT', 'LETTER_SPACING', 'PARAGRAPH_SPACING', 'PARAGRAPH_INDENT']),
  STRING: new Set(['ALL_SCOPES', 'TEXT_CONTENT', 'FONT_FAMILY', 'FONT_STYLE']),
  BOOLEAN: new Set(['ALL_SCOPES']),
});

// What is never CREATED (still described if the file already has it):
// NOT_CREATED_IN_FIGMA in scripts/lib/token-variables.mjs, shared with the
// drift check so those tokens are not reported missing-in-figma either.

/** Values a Figma FLOAT cannot carry honestly (scripts/build-figma-payload.mjs WRONG_AS_FLOAT). */
const NO_VALUE_SYNC = Object.freeze({
  'border.radius.round': '50% is a pill; as a bare Figma FLOAT it would read as a 50px radius',
  'primitive.border.radius.round': '50% is a pill; as a bare Figma FLOAT it would read as a 50px radius',
});

/**
 * Description lint: published variable descriptions are read by designers and
 * by AI tools long after the session that wrote them. FigmaLint R22
 * (2026-11-29) found "this session" and audit ids in live descriptions. Fix
 * the TOKEN text (tokens / scripts/lib/token-metadata-rules.mjs), never
 * the plan.
 */
const SESSION_LOG_PATTERNS = Object.freeze([
  [/\bthis (?:session|pass|run|sprint)\b/i, 'session-relative phrase'],
  [/\b(?:today|yesterday|tomorrow|just now)\b/i, 'date-relative phrase'],
  [/\b(?:TODO|FIXME|XXX|WIP)\b/, 'work-in-progress marker'],
  [/\bR\d{1,2}\b/, 'audit finding id'],
]);

const under = (path, prefix) => path === prefix || path.startsWith(prefix + '.');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const descId = (text) => sha(text).slice(0, 12);
const rel = (p) => {
  const r = relative(ROOT, p).split(sep).join('/');
  return r.startsWith('..') ? p : r;
};

// ── plan ────────────────────────────────────────────────────────────────

function scopeRuleFor(entry) {
  if (entry.tier === 1) return SCOPE_RULES[0];
  const rule = SCOPE_RULES.find((r) => r.prefix && under(entry.path, r.prefix)) ?? null;
  // A rule over a scale whose leaves differ in kind (the type roles) scopes by leaf.
  if (rule?.byLeaf) return { ...rule, scopes: rule.byLeaf[entry.path.split('.').at(-1)] ?? [] };
  return rule;
}

function collectionFor(layout, name, path) {
  // v3 semantic colour shares the `color/` folder name with the primitives, so
  // it is placed by CODE path first (per-scheme values need the Light/Dark collection).
  const byPath = (layout.pathPlacement ?? []).find((p) => path.startsWith(p.prefix));
  if (byPath) return byPath.collection;
  return layout.placement.find((p) => name.startsWith(p.prefix)).collection;
}

/** The non-CSS code line of a description (a CSS one is derived from codeSyntax.WEB). */
function codeNote(emitted) {
  if (emitted.kind === 'scss') return `Sass: ${emitted.syntax} (no CSS custom property: ${emitted.reason}).`;
  if (emitted.kind === 'none') return `No CSS name: ${emitted.reason}.`;
  return null;
}

/**
 * The full description Figma should hold for a plan item: the token's own
 * text (stored once per distinct text in `plan.descriptions`) plus its code
 * line. `kind` is 'variable' | 'effect' | 'text'.
 */
export function fullDescription(plan, item, kind = 'variable') {
  const base = item.description ? plan.descriptions[item.description] : null;
  let code = null;
  if (kind === 'variable') code = item.codeNote ?? (item.codeSyntax?.WEB ? `CSS: ${item.codeSyntax.WEB}` : null);
  else if (kind === 'effect') code = item.css ? `CSS: ${item.css}` : null;
  else if (kind === 'text') code = item.css ? `CSS: font: ${item.css.font}; letter-spacing: ${item.css.letterSpacing}` : null;
  const text = [base, code].filter(Boolean).join('\n');
  return text || null;
}

/**
 * Build the plan. Pure: reads only the token tree and this file's rules.
 * @returns {{ plan: object, errors: string[], warnings: string[] }}
 */
/**
 * RENAMES (TOK-25, #113). A token the v3 restructure moved keeps its live
 * Figma variable: `renameFrom` lists the name the file holds today, found by
 * joining .altitude/token-rename-map.json (v2 CSS name -> successor) with the
 * frozen .altitude/token-sync/v2-variable-names.json (v2 CSS name -> live
 * Figma name). The apply snippet renames that variable in place (same id, so
 * every binding survives) before it would create anything.
 */
function renameIndex(projectId) {
  const read = (rel) => (existsSync(join(ROOT, rel)) ? JSON.parse(readFileSync(join(ROOT, rel), 'utf8')) : null);
  const map = read('.altitude/token-rename-map.json');
  const v2 = read('.altitude/token-sync/v2-variable-names.json');
  const byPath = new Map();
  const byCss = new Map();
  if (!map || !v2 || v2.project !== projectId) return { byPath, byCss };
  const add = (m, key, oldCss) => {
    const figma = v2.names[oldCss];
    if (!figma) return;
    if (!m.has(key)) m.set(key, new Set());
    m.get(key).add(figma);
  };
  for (const [oldCss, e] of Object.entries(map.entries)) {
    if (e.status === 'private' && e.path) add(byPath, e.path, oldCss);
    if (e.status === 'renamed' && e.new) add(byCss, e.new, oldCss);
  }
  // Live variables that never had a CSS name, keyed by v3 path.
  for (const [path, figma] of Object.entries(v2.byPath ?? {})) {
    if (!byPath.has(path)) byPath.set(path, new Set());
    byPath.get(path).add(figma);
  }
  return { byPath, byCss };
}

export function buildPlan({ project = resolveProject('altitude'), tokensDir = TOKENS_DIR } = {}) {
  const renames = renameIndex(project.id);
  const layout = LIVE_LAYOUT[project.id];
  if (!layout) throw Object.assign(new Error(`no LIVE_LAYOUT for project "${project.id}" — the plan only knows the Altitude file's collections`), { code: 2 });
  const errors = [];
  const warnings = [];
  const { byPath, axis, brandFiles, errors: loadErrors } = loadTokenIndex({ tokensDir });
  errors.push(...loadErrors);

  const collByName = new Map(layout.collections.map((c) => [c.name, c]));
  const target = targetLayout(tokensDir);
  errors.push(...target.errors);
  const descriptions = {};
  const addDesc = (text) => {
    if (!text) return null;
    const id = descId(text);
    descriptions[id] = text;
    return id;
  };

  const variables = [];
  const notInFigma = { styleTokens: [], axisRoleTokens: [], brandOverrideFiles: brandFiles.slice().sort(), notCreated: [] };
  const styles = { effect: [], text: [] };

  // Every variable-typed path, so alias targets can be judged before they are visited.
  const variablePaths = new Set();
  for (const entry of byPath.values()) if (!isStyleToken(entry) && figmaSpecFor(entry).resolvedType) variablePaths.add(entry.path);

  for (const entry of [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path))) {
    const leaf = primaryLeaf(entry);
    const emitted = emittedNameForPath(entry.path, { cssType: entry.cssType });

    if (isStyleToken(entry)) {
      // Tier-2 composites are the file's styles; tier-1 composites are what they alias.
      if (entry.tier === 2 && entry.cssType === 'boxShadow' && (under(entry.path, 'theme.box-shadow') || under(entry.path, 'semantic.effect.box-shadow'))) {
        const { name, legacy } = effectStyleNamesForPath(entry.path);
        const description = addDesc(figmaTokenDescription(entry.path, leaf));
        styles.effect.push({ name, path: entry.path, renameFrom: legacy, css: emitted.syntax, description });
      } else if (entry.tier === 2 && entry.cssType === 'typography' && under(entry.path, 'theme.typography')) {
        const name = textStyleNameForPath(entry.path);
        if (emitted.kind === 'css') {
          const letterSpacing = `var(${emitted.name}-letter-spacing)`;
          const description = addDesc(figmaTokenDescription(entry.path, leaf));
          styles.text.push({ name, path: entry.path, action: 'describe', css: { font: emitted.syntax, letterSpacing }, description });
        } else {
          styles.text.push({ name, path: entry.path, action: 'hide', hiddenName: `_${name}`, why: emitted.reason });
        }
      } else {
        notInFigma.styleTokens.push(entry.path);
      }
      continue;
    }

    const spec = figmaSpecFor(entry);
    warnings.push(...spec.warnings);
    if (!spec.resolvedType) {
      errors.push(`${entry.path}: authored type "${entry.cssType}" has no Figma variable type and no exclusion`);
      continue;
    }

    const name = figmaNameForPath(entry.path);
    const collection = collectionFor(layout, name, entry.path);
    const coll = collByName.get(collection);

    // Values per FIGMA mode, in Figma units; aliases by Figma name.
    let valueSync = true;
    const values = {};
    if (NO_VALUE_SYNC[entry.path]) valueSync = NO_VALUE_SYNC[entry.path];
    for (const [codeMode, raw] of Object.entries(spec.values)) {
      let v = raw;
      const target = aliasTarget(raw);
      if (target) {
        if (!variablePaths.has(target)) {
          valueSync = `alias target ${target} is not a Figma variable`;
          continue;
        }
        // An alias carries no number, so aliasing a NO_VALUE_SYNC target is fine.
        v = { alias: figmaNameForPath(target) };
        // COMPOSE_COLOR (the Workiva convention): the alias plus an opacity, as
        // Figma holds it ({ color, opacity }). An alphaReference to an opacity
        // variable is carried as an alias, else the 0-100 number.
        const expression = entry.leaves[codeMode]?.$extensions?.['com.figma.expression'];
        if (expression?.function === 'COMPOSE_COLOR') {
          const alphaRef = aliasTarget(expression.alphaReference);
          v = {
            compose: {
              color: v,
              opacity: alphaRef && variablePaths.has(alphaRef) ? { alias: figmaNameForPath(alphaRef) } : expression.alpha,
            },
          };
        }
      }
      const figmaModes = codeMode === 'default' ? coll.modes : [layout.modes[codeMode]];
      if (!figmaModes.every((m) => coll.modes.includes(m))) {
        errors.push(`${entry.path}: authored per mode (${Object.keys(spec.values).join('/')}) but placed in single-mode "${collection}"`);
        valueSync = 'per-mode token in a single-mode collection';
        break;
      }
      for (const m of figmaModes) values[m] = v;
    }
    if (valueSync === true && coll.modes.some((m) => !(m in values))) {
      valueSync = `no value for mode ${coll.modes.filter((m) => !(m in values)).join(', ')}`;
    }

    const rule = scopeRuleFor(entry);
    if (!rule) {
      errors.push(`${entry.path}: no SCOPE_RULES entry covers this tier-${entry.tier} family — give it a surface`);
      continue;
    }
    const bad = rule.scopes.filter((s) => !VALID_SCOPES[spec.resolvedType]?.has(s));
    if (bad.length) errors.push(`${entry.path}: scopes ${bad.join(', ')} are not valid on a ${spec.resolvedType} variable`);

    const notCreated = notCreatedReason(entry.path);
    const createIfMissing = !notCreated && valueSync === true;
    if (notCreated) notInFigma.notCreated.push({ path: entry.path, name, why: notCreated });

    const v = {
      name,
      path: entry.path,
      collection,
      targetCollection: target.pathCollection.get(entry.path) ?? null,
      resolvedType: spec.resolvedType,
      codeSyntax: { WEB: emitted.syntax },
      scopes: [...rule.scopes],
      description: addDesc(figmaTokenDescription(entry.path, leaf)),
      values: valueSync === true ? values : null,
      valueSync,
      createIfMissing,
      source: entry.files.slice().sort().join(', '),
    };
    // Placed by CODE path (pathPlacement): the plan, not the live neighbours,
    // decides the collection, because v3 reuses folder names across tiers.
    if ((layout.pathPlacement ?? []).some((p) => entry.path.startsWith(p.prefix))) v.placedByPath = true;
    // The rename map keys a successor by its CSS name; a Sass-only token
    // (a breakpoint, emitted as $al-breakpoint-*) is found by that name too.
    const cssOfPath = `--al-${entry.path.split('.').filter((seg) => seg !== '@').join('-')}`;
    const from = new Set([
      ...(renames.byPath.get(entry.path) ?? []),
      ...(emitted.name ? renames.byCss.get(emitted.name) ?? [] : []),
      ...(renames.byCss.get(cssOfPath) ?? []),
    ]);
    from.delete(name);
    if (from.size) v.renameFrom = [...from].sort();
    const note = codeNote(emitted);
    if (note) v.codeNote = note;
    if (emitted.kind === 'none') v.hiddenFromPublishing = true;
    variables.push(v);
  }

  for (const [path, at] of [...axis.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (byPath.has(path)) continue; // restates a :root token per axis mode — the :root value is what Figma holds
    notInFigma.axisRoleTokens.push({ path, axes: [...new Set(at.map((x) => x.axis))].sort() });
  }
  notInFigma.styleTokens.sort();
  variables.sort((a, b) => a.name.localeCompare(b.name));
  styles.effect.sort((a, b) => a.name.localeCompare(b.name));
  styles.text.sort((a, b) => a.name.localeCompare(b.name));

  // Description lint.
  const lint = [];
  for (const [id, text] of Object.entries(descriptions)) {
    for (const [re, what] of SESSION_LOG_PATTERNS) {
      const m = text.match(re);
      if (m) {
        const owners = [...variables, ...styles.effect, ...styles.text].filter((x) => x.description === id).map((x) => x.path);
        lint.push({ what, match: m[0], tokens: owners.slice(0, 5), more: Math.max(0, owners.length - 5) });
      }
    }
  }
  for (const l of lint) errors.push(`description lint: ${l.what} "${l.match}" in ${l.tokens.join(', ')}${l.more ? ` (+${l.more})` : ''}`);

  // Figma-only variables: delete-if-unbound, rebind to the nearest token first.
  const plannedByName = new Map(variables.map((v) => [v.name, v]));
  const figmaOnly = (FIGMA_ONLY[project.id] ?? []).map((f) => {
    if (plannedByName.has(f.name)) errors.push(`FIGMA_ONLY lists ${f.name}, but a token now defines it — drop it from the list`);
    if (!layout.collections.some((c) => c.name === f.collection)) errors.push(`FIGMA_ONLY ${f.name}: no collection "${f.collection}" in the layout`);
    const candidates = variables.filter(
      (v) => v.collection === f.collection && v.name.startsWith(f.family) && v.valueSync === true && v.resolvedType === 'FLOAT'
    );
    if (!candidates.length) errors.push(`FIGMA_ONLY ${f.name}: no synced FLOAT variable in family "${f.family}" to rebind to`);
    return { name: f.name, collection: f.collection, family: f.family, rebindCandidates: candidates.length };
  });

  const sortedDescriptions = Object.fromEntries(Object.keys(descriptions).sort().map((k) => [k, descriptions[k]]));
  const count = (pred) => variables.filter(pred).length;
  const byCollection = Object.fromEntries(layout.collections.map((c) => [c.name, count((v) => v.collection === c.name)]));
  const plan = {
    $comment:
      `Generated by ${GENERATOR}; regenerate-and-diff gated by its --check. The desired Figma state for every ` +
      'variable-typed DTCG token and every tier-2 style: name, collection, values per mode in Figma units, ' +
      'codeSyntax.WEB, scopes, description. Apply with the generated figma_execute snippet (see the script header).',
    generator: GENERATOR,
    project: project.id,
    figma: { fileKey: project.figma.fileKey, fileName: project.figma.fileName },
    targetLayout: {
      $comment: 'Mortar\'s collections, read from every source file\'s com.figma.collection / com.figma.modeName: where #113\'s live dry run moves the file. Each variable\'s targetCollection names its place; the apply snippet still writes `layout` (the live file) and creates no collection.',
      collections: target.collections,
    },
    layout: {
      collections: layout.collections.map((c) => ({ name: c.name, modes: [...c.modes], defaultMode: c.defaultMode })),
      placement: layout.placement.map((p) => ({ ...p })),
      modes: { ...layout.modes },
    },
    scopeRules: SCOPE_RULES.map((r) => ({ ...(r.tier ? { tier: r.tier } : { prefix: r.prefix }), ...(r.byLeaf ? { byLeaf: r.byLeaf } : { scopes: [...r.scopes] }), why: r.why })),
    summary: {
      variables: variables.length,
      byCollection,
      codeSyntax: {
        css: count((v) => v.codeSyntax.WEB?.startsWith('var(')),
        scss: count((v) => v.codeSyntax.WEB?.startsWith('$')),
        none: count((v) => v.codeSyntax.WEB === null),
      },
      createIfMissing: count((v) => v.createIfMissing),
      notCreated: notInFigma.notCreated.length,
      valueSyncOff: count((v) => v.valueSync !== true),
      hiddenFromPublishing: count((v) => v.hiddenFromPublishing === true),
      effectStyles: styles.effect.length,
      textStyles: { describe: styles.text.filter((s) => s.action === 'describe').length, hide: styles.text.filter((s) => s.action === 'hide').length },
      notInFigma: {
        styleTokens: notInFigma.styleTokens.length,
        axisRoleTokens: notInFigma.axisRoleTokens.length,
        brandOverrideFiles: notInFigma.brandOverrideFiles.length,
      },
      descriptions: Object.keys(sortedDescriptions).length,
      figmaOnly: figmaOnly.length,
    },
    variables,
    styles,
    notInFigma,
    figmaOnly: {
      action: 'delete-if-unbound',
      rule:
        'Live variables with no code token. The apply snippet reports what binds each one (variable aliases and ' +
        'styles always; every node with --scan-figma-only). With --exec --write --delete-figma-only it rebinds each ' +
        'binding to the nearest planned variable of the same family and collection by live value (a tie is a named ' +
        'miss, never a guess), records every rebind, and deletes the variable only when a full re-scan finds nothing ' +
        'bound to it. Only the variables listed here are ever deleted.',
      source: 'triage decision 2026-11-29 (Sync-prep decisions: Figma-only variables with no code token)',
      variables: figmaOnly,
    },
    descriptions: sortedDescriptions,
  };
  return { plan, errors, warnings: [...new Set(warnings)] };
}

// ── verification against the built CSS, the generator map and the contracts ─

function* filesUnder(dir, exts) {
  if (!existsSync(dir)) return;
  for (const e of readdirSync(dir).sort()) {
    const full = join(dir, e);
    if (statSync(full).isDirectory()) yield* filesUnder(full, exts);
    else if (exts.some((x) => e.endsWith(x))) yield full;
  }
}

/** Every name the token build DECLARES, from dist and core/variables.scss (+ the library bundle when present). */
export function builtNames(root = ROOT) {
  const lib = join(root, 'libs/al-web-components');
  const built = [
    ...filesUnder(join(lib, 'styles/dist/css'), ['.css']),
    ...filesUnder(join(lib, 'styles/dist/scss'), ['.scss']),
    ...filesUnder(join(lib, 'dist/css'), ['.css']),
  ];
  // The breakpoint Sass variables: the token build writes this tracked file in
  // place, so it exists in a fresh checkout. It joins a build, never stands in
  // for one: alone it would fail every other name instead of SKIPPING.
  const sources = built.length ? [...built, ...[join(lib, 'styles/core/variables.scss')].filter(existsSync)] : [];
  const names = new Set();
  for (const f of sources) for (const n of declaredNames(readFileSync(f, 'utf8'))) names.add(n);
  // Recipe slots are never declared (.altitude/RECIPES.md): a slot exists when
  // the generated mixins read it.
  const recipes = join(lib, 'styles/core/mixins/_recipes.scss');
  if (existsSync(recipes)) for (const m of readFileSync(recipes, 'utf8').matchAll(/var\((--al-recipe-[a-z0-9-]+)/g)) names.add(m[1]);
  return { names, sources: sources.map(rel) };
}

/** Plan names the build does not declare. SKIPPED (null) when there is no build on disk. */
export function verifyAgainstBuild(plan, built) {
  if (!built.sources.length) return null;
  const missing = [];
  for (const v of plan.variables) {
    const s = v.codeSyntax.WEB;
    if (!s) continue;
    const name = s.startsWith('var(') ? s.slice(4, -1) : s;
    if (!built.names.has(name)) missing.push(`${v.name} -> ${s}`);
  }
  for (const s of plan.styles.effect) if (s.css && !built.names.has(s.css.slice(4, -1))) missing.push(`effect ${s.name} -> ${s.css}`);
  for (const s of plan.styles.text) {
    if (s.action !== 'describe') continue;
    for (const c of [s.css.font, s.css.letterSpacing]) if (!built.names.has(c.slice(4, -1))) missing.push(`text ${s.name} -> ${c}`);
  }
  return { checked: built.sources.length, missing };
}

/** Agreement with the generator's binding map (scripts/figma-atoms/token-map.mjs). */
export async function crossCheckTokenMap(plan) {
  let mod;
  try {
    mod = await import(pathToFileURL(join(ROOT, 'scripts/figma-atoms/token-map.mjs')).href);
  } catch (err) {
    return { skipped: `could not load token-map.mjs: ${err.message}` };
  }
  const figmaByPath = new Map(Object.values(mod.CSS_TO_TOKEN ?? {}).map((t) => [t.code, t.figma]));
  const disagree = [];
  for (const v of plan.variables) {
    const theirs = figmaByPath.get(v.path);
    if (theirs && theirs !== v.name) disagree.push(`${v.path}: plan ${v.name}, token-map ${theirs}`);
  }
  return { compared: figmaByPath.size, disagree };
}

/** Every contract {code, figma} pair must agree with the plan's codeSyntax / style CSS. */
export function crossCheckContracts(plan, root = ROOT) {
  const dir = join(root, '.altitude/contracts', plan.project);
  if (!existsSync(dir)) return { skipped: `no ${rel(dir)}` };
  const want = new Map();
  for (const v of plan.variables) if (v.codeSyntax.WEB?.startsWith('var(')) want.set(v.name, v.codeSyntax.WEB.slice(4, -1));
  for (const s of plan.styles.effect) want.set(s.name, s.css?.slice(4, -1));
  const pairs = new Map();
  const walk = (o) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== 'object') return;
    if (typeof o.code === 'string' && o.code.startsWith('--al-') && typeof o.figma === 'string') pairs.set(`${o.code}=>${o.figma}`, o);
    for (const x of Object.values(o)) walk(x);
  };
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.contract.json')).sort()) {
    walk(JSON.parse(readFileSync(join(dir, f), 'utf8')));
  }
  // A contract written before a token moved names the v2 CSS name; the rename
  // map says which v3 name that is (the token is still emitted under both).
  const mapFile = join(root, '.altitude/token-rename-map.json');
  const successor = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')).entries : {};
  const cssOfPath = (p) => `--al-${p.split('.').filter((s) => s !== '@').join('-')}`;
  const sameToken = (contractCss, planCss) => {
    const e = successor[contractCss];
    return contractCss === planCss || e?.new === planCss || (e?.status === 'private' && !!e.path && cssOfPath(e.path) === planCss);
  };
  const disagree = [];
  const unknown = [];
  for (const { code, figma } of pairs.values()) {
    if (!want.has(figma)) {
      unknown.push(`${code} => ${figma}`);
      continue;
    }
    if (!sameToken(code, want.get(figma))) disagree.push(`${figma}: contract ${code}, plan ${want.get(figma)}`);
  }
  return { compared: pairs.size, disagree: disagree.sort(), unknownFigmaNames: unknown.sort() };
}

// ── live inventory (optional) ───────────────────────────────────────────

/**
 * Normalize any of the three live sources to one shape.
 *
 * Records are kept as LISTS (`collectionList`, `variableList`), never keyed by
 * name alone: a name is only a label. Figma lets two local collections carry
 * one name, and one variable name sit in two collections, and a Map keyed by
 * name silently keeps one record and drops the rest (re-review 2026-11-29: an
 * inventory with two "Tier 1 | Primitive" collections passed the --live gate
 * with no failure). The name-keyed views are derived from the lists:
 *   collections             name -> the ONE live collection with that name.
 *                           A name two or more collections carry is NOT here
 *                           (so nothing resolves it by name) but in
 *   collectionsSharingName  name -> every collection carrying it.
 *   variables               name -> the first record carrying it. Unambiguous
 *                           for every planned name once diffAgainstLive passes:
 *                           it fails on a planned name found outside its
 *                           planned collection.
 * Each variable record carries `collectionId` when the source has ids (the
 * inventory and a figma_export_tokens export do; a figma-lint dump does not).
 */
export function normalizeLive(raw, file) {
  const out = {
    source: { file, format: null }, fileKey: null, fileName: null,
    collectionList: [], variableList: [],
    collections: new Map(), collectionsSharingName: new Map(), variables: new Map(),
    effectStyles: null, textStyles: null,
  };
  if (raw?.format === 'altitude-variable-inventory@1') {
    out.source.format = raw.format;
    out.fileKey = raw.fileKey;
    out.fileName = raw.fileName;
    const collById = new Map();
    for (const c of raw.collections) {
      const modes = c.modes.map((m) => ({ name: m.name, id: m.modeId }));
      const rec = { name: c.name, id: c.id, modes, defaultMode: modes.find((m) => m.id === c.defaultModeId)?.name ?? null };
      out.collectionList.push(rec);
      collById.set(c.id, rec);
    }
    const nameById = new Map(raw.variables.map((v) => [v.id, v.name]));
    for (const v of raw.variables) {
      const coll = collById.get(v.variableCollectionId);
      const valuesByMode = {};
      for (const m of coll?.modes ?? []) {
        const val = v.valuesByMode?.[m.id];
        const one = (x) => (x && x.type === 'VARIABLE_ALIAS' ? { alias: nameById.get(x.id) ?? x.id } : x);
        // A composed colour ({ color, opacity }) normalises both halves the same way.
        valuesByMode[m.name] = val && typeof val === 'object' && 'color' in val && 'opacity' in val ? { compose: { color: one(val.color), opacity: one(val.opacity) } } : one(val);
      }
      out.variableList.push({
        name: v.name, id: v.id, collection: coll?.name ?? null, collectionId: v.variableCollectionId ?? null, resolvedType: v.resolvedType, scopes: v.scopes,
        codeSyntax: v.codeSyntax ?? {}, descriptionHash: v.descriptionHash, hiddenFromPublishing: v.hiddenFromPublishing, valuesByMode,
      });
    }
    out.textStyles = new Map(raw.textStyles.map((s) => [s.name, s]));
    out.effectStyles = new Map(raw.effectStyles.map((s) => [s.name, s]));
    return indexLive(out);
  }
  if (raw?.vars?.byName) {
    // figma-lint details dump: names, collections, modes, and which use ALL_SCOPES.
    // No ids: a variable is placed by its collection NAME, which is only safe
    // because diffAgainstLive refuses a planned name two collections carry.
    out.source.format = 'figma-lint-details';
    out.fileKey = raw.k ?? null;
    out.fileName = raw.n ?? null;
    for (const c of raw.vars.collHidden ?? []) out.collectionList.push({ name: c.n, id: null, modes: c.modes.map((m) => ({ name: m })), defaultMode: c.defaultMode });
    const allScopes = new Set((raw.vars.allScopes ?? []).map((s) => s.split(' :: ')[1]?.replace(/ \([A-Z]+\)$/, '')));
    for (const [name, collection] of Object.entries(raw.vars.byName)) {
      out.variableList.push({ name, collection, collectionId: null, scopes: allScopes.has(name) ? ['ALL_SCOPES'] : undefined, codeSyntax: raw.vars.codeSyntaxAny === 0 ? {} : undefined });
    }
    if (Array.isArray(raw.notes?.effects)) out.effectStyles = new Map(raw.notes.effects.map((e) => [e.n, { name: e.n, descriptionHash: fnv1a(e.d ?? '') }]));
    return indexLive(out);
  }
  if (raw && typeof raw === 'object' && Object.values(raw).some((s) => s?.$extensions?.['figma-console-mcp'])) {
    // figma_export_tokens DTCG (one file, all modes). Scopes [] and ALL_SCOPES both export as absent.
    out.source.format = 'figma_export_tokens';
    out.fileKey = raw.$extensions?.['figma-console-mcp']?.figmaFileKey ?? null;
    for (const [key, set] of Object.entries(raw)) {
      if (key.startsWith('$') || !set || typeof set !== 'object') continue;
      const name = set.$extensions?.['figma-console-mcp']?.originalName ?? key;
      const collId = set.$extensions?.['figma-console-mcp']?.figmaCollectionId ?? null;
      const modes = new Set();
      const walk = (node, segs) => {
        for (const [k, child] of Object.entries(node)) {
          if (k.startsWith('$') || !child || typeof child !== 'object') continue;
          if ('$value' in child) {
            const ext = child.$extensions?.['figma-console-mcp'] ?? {};
            const path = ext.leafRemap && k === '@' ? segs : [...segs, k];
            const vname = path.join('/');
            const primary = ext.primaryMode ?? 'Default';
            const vals = { [primary]: child.$value, ...(ext.modes ?? {}) };
            for (const m of Object.keys(vals)) modes.add(m);
            out.variableList.push({
              name: vname, id: ext.variableId, collection: name, collectionId: collId, resolvedType: ext.figmaResolvedType,
              scopes: ext.scopes, codeSyntax: ext.codeSyntax ?? {},
              descriptionHash: fnv1a(child.$description ?? ''),
              valuesByMode: Object.fromEntries(Object.entries(vals).map(([m, x]) => [m, exportValue(x)])),
            });
          } else walk(child, [...segs, k]);
        }
      };
      walk(set, []);
      out.collectionList.push({ name, id: collId, modes: [...modes].sort().map((m) => ({ name: m })) });
    }
    return indexLive(out);
  }
  throw new Error(`${file}: not a recognised live inventory (inventory.js output, figma_export_tokens DTCG, or figma-lint details)`);
}

/** Derive normalizeLive's name-keyed views from its record lists (see normalizeLive). */
function indexLive(out) {
  const named = new Map();
  for (const c of out.collectionList) {
    if (!named.has(c.name)) named.set(c.name, []);
    named.get(c.name).push(c);
  }
  for (const [name, list] of named) {
    if (list.length === 1) out.collections.set(name, list[0]);
    else out.collectionsSharingName.set(name, list);
  }
  for (const v of out.variableList) if (!out.variables.has(v.name)) out.variables.set(v.name, v);
  return out;
}

/** A figma_export_tokens literal -> the plan's value vocabulary. */
function exportValue(x) {
  if (typeof x === 'string' && /^\{[^{}]+\}$/.test(x)) {
    // `{<set-slug>.a.b.c}`: drop the set slug, the rest is the Figma name dotted.
    const parts = x.slice(1, -1).split('.');
    return { alias: (/^tier-\d/.test(parts[0]) ? parts.slice(1) : parts).join('/') };
  }
  return x;
}

/**
 * Offline diff: what the apply snippet would do against this live state.
 *
 * POSITIVE, like the snippet's collection guard: every planned collection name
 * must be exactly ONE live collection. None, or two or more (re-review
 * 2026-11-29: a second "Tier 1 | Primitive" passed this gate with
 * `failures: []`), is a collectionProblem, which fails the run (--exec
 * refuses before the shim is touched; nothing is written). The planned
 * variables of such a collection are not diffed at all, since there is no one
 * collection to diff them in: they are listed in `inUnresolvedCollection`,
 * never as creates. Every other planned variable is resolved IN its planned
 * collection, by collection id when the source carries ids, and a same-named
 * live variable in any other collection is a placementMismatch (a failure)
 * whichever order the source lists them in.
 */
export function diffAgainstLive(plan, live) {
  const d = {
    source: live.source, fileOk: null,
    placementMismatch: [], collectionProblems: [], inUnresolvedCollection: [], create: [], notInFigma: [], liveOnly: [],
    codeSyntax: [], scopes: [], scopesUnknown: 0, description: [], descriptionUnknown: 0, valueDrift: [], valuesUnknown: 0,
    effectRename: [], effectMissing: [],
  };
  if (live.fileKey) d.fileOk = live.fileKey === plan.figma.fileKey;
  const resolved = new Map(); // planned collection name -> its ONE live collection
  for (const c of plan.layout.collections) {
    const hits = live.collectionList.filter((x) => x.name === c.name);
    if (hits.length > 1) {
      d.collectionProblems.push(
        `${c.name}: ${hits.length} live collections carry this name (${hits.map((x) => x.id ?? 'no id').join(', ')}) — ` +
          'nothing is applied while the planned collection is ambiguous; rename or remove the extra one'
      );
      continue;
    }
    if (!hits.length) {
      d.collectionProblems.push(`${c.name}: missing in the live file`);
      continue;
    }
    const lc = hits[0];
    if (lc.modes.map((m) => m.name).sort().join('|') !== [...c.modes].sort().join('|')) {
      d.collectionProblems.push(`${c.name}: live modes ${lc.modes.map((m) => m.name).join(', ')} vs plan ${c.modes.join(', ')}`);
    }
    resolved.set(c.name, lc);
  }
  const where = (lv) => `${lv.collection ?? 'an unknown collection'}${lv.collectionId != null ? ` (${lv.collectionId})` : ''}`;
  // IN a resolved live collection: by id when both sides carry one; by name only
  // for a source with no ids, where a shared name was refused above.
  const inColl = (lv, lc) => (lc.id != null && lv.collectionId != null ? lv.collectionId === lc.id : lv.collection === lc.name);
  const planned = new Map(plan.variables.map((v) => [v.name, v]));
  const liveNamed = new Map();
  for (const lv of live.variableList) {
    if (!liveNamed.has(lv.name)) liveNamed.set(lv.name, []);
    liveNamed.get(lv.name).push(lv);
    const pv = planned.get(lv.name);
    if (!pv) {
      d.liveOnly.push({ name: lv.name, collection: lv.collection, ...(lv.collectionId != null ? { collectionId: lv.collectionId } : {}), codePath: pathForFigmaName(lv.name) });
      continue;
    }
    const lc = resolved.get(pv.collection);
    if (lc && !inColl(lv, lc)) d.placementMismatch.push(`${lv.name}: live ${where(lv)}, plan ${pv.collection}${lc.id != null ? ` (${lc.id})` : ''}`);
  }
  for (const pv of plan.variables) {
    const lc = resolved.get(pv.collection);
    if (!lc) {
      d.inUnresolvedCollection.push(pv.name);
      continue;
    }
    const named = liveNamed.get(pv.name) ?? [];
    const hits = named.filter((x) => inColl(x, lc));
    if (hits.length > 1) {
      d.placementMismatch.push(`${pv.name}: ${hits.length} live variables carry this name in ${pv.collection}`);
      continue;
    }
    const lv = hits[0];
    if (!lv) {
      // Live only in another collection: a placementMismatch above and, as in
      // the snippet, never created beside it.
      if (!named.length) (pv.createIfMissing ? d.create : d.notInFigma).push(pv.name);
      continue;
    }
    if (lv.codeSyntax !== undefined && (lv.codeSyntax.WEB ?? null) !== pv.codeSyntax.WEB) {
      d.codeSyntax.push({ name: pv.name, from: lv.codeSyntax.WEB ?? null, to: pv.codeSyntax.WEB });
    }
    if (lv.scopes === undefined) d.scopesUnknown++;
    else if (JSON.stringify([...lv.scopes].sort()) !== JSON.stringify([...pv.scopes].sort())) d.scopes.push({ name: pv.name, from: lv.scopes, to: pv.scopes });
    if (lv.descriptionHash === undefined) d.descriptionUnknown++;
    else if (lv.descriptionHash !== fnv1a(fullDescription(plan, pv) ?? '')) d.description.push(pv.name);
    if (!lv.valuesByMode || pv.valueSync !== true) d.valuesUnknown++;
    else {
      for (const [mode, want] of Object.entries(pv.values)) {
        const got = lv.valuesByMode[mode];
        if (!sameLiveValue(pv.resolvedType, got, want)) d.valueDrift.push({ name: pv.name, mode, live: got, want });
      }
    }
  }
  if (live.effectStyles) {
    for (const s of plan.styles.effect) {
      if (live.effectStyles.has(s.name)) continue;
      const from = s.renameFrom.find((n) => live.effectStyles.has(n));
      if (from) d.effectRename.push({ from, to: s.name });
      else d.effectMissing.push(s.name);
    }
  }
  // Figma-only reconciliation against the plan's reviewed allowlist: listed
  // means listed for the collection it sits in (by id when the source has ids).
  const listed = new Map((plan.figmaOnly?.variables ?? []).map((f) => [f.name, f]));
  const isListed = (x) => {
    const lc = resolved.get(listed.get(x.name)?.collection);
    return !!lc && inColl(x, lc);
  };
  d.figmaOnlyListed = d.liveOnly.filter(isListed).map((x) => x.name);
  d.figmaOnlyUnreviewed = d.liveOnly.filter((x) => !isListed(x)).map((x) => `${x.name} (${x.collection})`);
  // Only a listed collection that resolved can say a listed variable is gone.
  d.figmaOnlyGone = [...listed.values()].filter((f) => resolved.has(f.collection) && !d.liveOnly.some((x) => x.name === f.name && isListed(x))).map((f) => f.name);
  d.counts = Object.fromEntries(Object.entries(d).filter(([, x]) => Array.isArray(x)).map(([k, x]) => [k, x.length]));
  return d;
}

function sameLiveValue(type, got, want) {
  if (want && typeof want === 'object' && 'compose' in want) {
    const g = got && typeof got === 'object' ? got.compose : null;
    return !!g && sameLiveValue('COLOR', g.color, want.compose.color) && sameLiveValue('FLOAT', g.opacity, want.compose.opacity);
  }
  if (got && typeof got === 'object' && 'compose' in got) return false;
  // Aliases are `{ alias }` on both sides; an RGBA object has its own `a` (alpha) key.
  if (want && typeof want === 'object' && 'alias' in want) return !!got && typeof got === 'object' && got.alias === want.alias;
  if (got && typeof got === 'object' && 'alias' in got) return false;
  if (type === 'COLOR') {
    const hex = typeof got === 'string' ? got : got && typeof got === 'object' && 'r' in got ? rgbaHex(got) : null;
    return !!hex && normHex8(hex) === normHex8(want);
  }
  if (type === 'FLOAT') return typeof got === 'number' && Math.abs(got - want) <= 1e-3 * Math.max(1, Math.abs(want));
  return got === want;
}
const rgbaHex = (c) => '#' + [c.r, c.g, c.b].map((n) => Math.round(n * 255).toString(16).padStart(2, '0')).join('') + (c.a !== undefined && c.a < 1 ? Math.round(c.a * 255).toString(16).padStart(2, '0') : '');
const normHex8 = (h) => {
  let s = String(h).replace('#', '').toUpperCase();
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (s.length === 8 && s.endsWith('FF')) s = s.slice(0, 6);
  return s;
};

// ── MCP tool payloads ───────────────────────────────────────────────────

const slug = (s) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * figma_import_tokens DTCG payload, shaped like a figma_export_tokens export
 * of this file (set slugs + originalName, primary mode + $extensions modes,
 * set-qualified alias references) so a clean round trip diffs as unchanged —
 * verified against figma-console-mcp 2.4.1's own parseDtcg + computeDiffPlan.
 *
 * The import CREATES every token in the payload that the file lacks, so a
 * token the plan never creates (z-index, the legacy ramps, plex) is only
 * included when `liveNames` proves the file already has it (breakpoints).
 */
export function importTokensPayload(plan, { liveNames = null } = {}) {
  const sets = {};
  const setOf = new Map(plan.variables.map((v) => [v.name, v.collection]));
  const primaryOf = Object.fromEntries(plan.layout.collections.map((c) => [c.name, c.modes[0]]));
  for (const c of plan.layout.collections) {
    sets[slug(c.name)] = { $extensions: { 'figma-console-mcp': { originalName: c.name } } };
  }
  const omittedEmptyScopes = [];
  for (const v of plan.variables) {
    if (v.valueSync !== true) continue;
    if (!v.createIfMissing && !liveNames?.has(v.name)) continue;
    const enc = (x) => (x && typeof x === 'object' && 'alias' in x ? `{${slug(setOf.get(x.alias))}.${x.alias.split('/').join('.')}}` : x);
    const primary = primaryOf[v.collection];
    const modes = Object.fromEntries(Object.entries(v.values).filter(([m]) => m !== primary).map(([m, x]) => [m, enc(x)]));
    const ext = { figmaResolvedType: v.resolvedType };
    if (v.codeSyntax.WEB) ext.codeSyntax = { WEB: v.codeSyntax.WEB };
    if (v.scopes.length) ext.scopes = [...v.scopes];
    else omittedEmptyScopes.push(v.name);
    if (primary !== 'Default') ext.primaryMode = primary;
    if (Object.keys(modes).length) ext.modes = modes;
    const leaf = {
      $value: enc(v.values[primary]),
      $type: v.resolvedType === 'COLOR' ? 'color' : v.resolvedType === 'STRING' ? (v.name.includes('font-family') ? 'fontFamily' : 'string') : v.name.includes('opacity') ? 'number' : 'dimension',
      $extensions: { 'figma-console-mcp': ext },
    };
    let node = sets[slug(v.collection)];
    const segs = v.name.split('/');
    for (const s of segs.slice(0, -1)) node = node[s] ??= {};
    node[segs[segs.length - 1]] = leaf;
  }
  return { payload: { $extensions: { 'figma-console-mcp': { figmaFileKey: plan.figma.fileKey } }, ...sets }, omittedEmptyScopes };
}

/** figma_batch_create_variables calls (≤100 each) for the variables to create. */
export function batchCreateCalls(plan, names) {
  const want = new Set(names);
  const byColl = new Map();
  for (const v of plan.variables) {
    if (!want.has(v.name) || v.valueSync !== true) continue;
    if (!byColl.has(v.collection)) byColl.set(v.collection, []);
    byColl.get(v.collection).push({
      name: v.name,
      resolvedType: v.resolvedType,
      description: fullDescription(plan, v) ?? undefined,
      valuesByMode: Object.fromEntries(
        Object.entries(v.values).map(([m, x]) => [`{{mode:${v.collection}/${m}}}`, x && typeof x === 'object' ? `{{variable:${x.alias}}}` : x]),
      ),
    });
  }
  // Alias TARGETS first: the primitives' collections, then Theme.
  const order = (c) => ['Tier 1 | Colors', 'Tier 1 | Primitive', 'Tier 2 | Theme'].indexOf(c);
  const calls = [];
  for (const [coll, vars] of [...byColl].sort(([a], [b]) => order(a) - order(b))) {
    for (let i = 0; i < vars.length; i += 100) {
      calls.push({ tool: 'figma_batch_create_variables', arguments: { collectionId: `{{collection:${coll}}}`, variables: vars.slice(i, i + 100) } });
    }
  }
  return calls;
}

/**
 * Substitute {{collection:…}} / {{mode:…}} / {{variable:…}} from a full inventory. Unresolved names are listed.
 * A collection name two live collections carry is never resolved (normalizeLive
 * leaves it out of `collections`), and this only runs after diffAgainstLive passed.
 */
export function resolvePlaceholders(obj, live) {
  const unresolved = new Set();
  const lookup = (kind, key) => {
    if (kind === 'collection') return live.collections.get(key)?.id;
    if (kind === 'mode') {
      const i = key.lastIndexOf('/');
      return live.collections.get(key.slice(0, i))?.modes.find((m) => m.name === key.slice(i + 1))?.id;
    }
    if (kind === 'variable') return live.variables.get(key)?.id;
    return undefined;
  };
  const sub = (s) =>
    s.replace(/\{\{(collection|mode|variable):([^}]+)\}\}/g, (all, kind, key) => {
      const id = lookup(kind, key);
      if (!id) {
        unresolved.add(all);
        return all;
      }
      return id;
    });
  const walk = (x) => {
    if (typeof x === 'string') return sub(x);
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [sub(k), walk(v)]));
    return x;
  };
  return { value: walk(obj), unresolved: [...unresolved].sort() };
}

// ── CLI ─────────────────────────────────────────────────────────────────

function stableJson(x) {
  return JSON.stringify(x, null, 2) + '\n';
}

/**
 * The tracked plan, ONE LINE PER VARIABLE / STYLE / EXCLUSION so a token
 * change reads in review as exactly the Figma variables it moves. Everything
 * else is ordinary 2-space JSON. Parses to the same object as stableJson().
 */
export function planJson(plan) {
  const pad = (text, indent) => text.split('\n').join('\n' + indent);
  const rows = (arr, indent) =>
    arr.length ? '[\n' + arr.map((x) => `${indent}  ${JSON.stringify(x)}`).join(',\n') + `\n${indent}]` : '[]';
  const ROWS = new Set(['variables']);
  const NESTED_ROWS = new Set(['styles', 'notInFigma', 'figmaOnly']);
  const parts = Object.entries(plan).map(([k, v]) => {
    let body;
    if (ROWS.has(k)) body = rows(v, '  ');
    else if (NESTED_ROWS.has(k)) {
      body = '{\n' + Object.entries(v).map(([k2, v2]) => `    ${JSON.stringify(k2)}: ${Array.isArray(v2) ? rows(v2, '    ') : JSON.stringify(v2)}`).join(',\n') + '\n  }';
    } else body = pad(JSON.stringify(v, null, 2), '  ');
    return `  ${JSON.stringify(k)}: ${body}`;
  });
  return '{\n' + parts.join(',\n') + '\n}\n';
}

function printSummary(plan, extra) {
  const s = plan.summary;
  console.log(`[variable-sync-plan] ${plan.project}: ${s.variables} variables for "${plan.figma.fileName}" (${plan.figma.fileKey})`);
  for (const [c, n] of Object.entries(s.byCollection)) console.log(`  ${c.padEnd(20)} ${n}`);
  console.log(`  codeSyntax.WEB      ${s.codeSyntax.css} var(--al-…), ${s.codeSyntax.scss} $al-… (Sass), ${s.codeSyntax.none} none (not emitted)`);
  console.log(`  created if missing  ${s.createIfMissing}   never created: ${s.notCreated}   value not synced: ${s.valueSyncOff}`);
  console.log(`  hidden from publish ${s.hiddenFromPublishing} variable(s)`);
  console.log(`  effect styles       ${s.effectStyles} (renamed from box-shadow/* where needed)`);
  console.log(`  text styles         ${s.textStyles.describe} described, ${s.textStyles.hide} hidden (_ prefix; no CSS emitted)`);
  console.log(`  not variables       ${s.notInFigma.styleTokens} tier-1 style composites, ${s.notInFigma.axisRoleTokens} axis-only role tokens, ${s.notInFigma.brandOverrideFiles} brand override files`);
  console.log(`  Figma-only          ${s.figmaOnly} listed for delete-if-unbound (${plan.figmaOnly.variables.map((f) => f.name).join(', ') || 'none'})`);
  for (const line of extra) console.log(line);
}

async function main() {
  const argv = process.argv;
  const check = hasFlag('--check', argv);
  const dry = hasFlag('--dry-run', argv);
  const exec = hasFlag('--exec', argv);
  const json = hasFlag('--json', argv);
  const livePath = argOf('--live', argv);
  const outDir = resolve(ROOT, argOf('--out-dir', argv) ?? OUT_REL);

  const project = resolveProject();
  if (!LIVE_LAYOUT[project.id]) {
    console.error(`[variable-sync-plan] project "${project.id}" is not supported: LIVE_LAYOUT only describes the Altitude file.`);
    process.exitCode = 2;
    return;
  }

  const { plan, errors, warnings } = buildPlan({ project });
  const failures = [...errors];

  // Verification: built CSS, generator binding map, contracts.
  const built = builtNames();
  const css = verifyAgainstBuild(plan, built);
  const tokenMap = await crossCheckTokenMap(plan);
  const contracts = crossCheckContracts(plan);
  const lines = [];
  if (css === null) lines.push('  built CSS           SKIPPED (no styles/dist on disk — run build:tokens to verify names)');
  else {
    lines.push(`  built CSS           ${css.missing.length ? `FAIL: ${css.missing.length} name(s) not declared` : 'ok: every codeSyntax / style CSS name is declared'} (${css.checked} files)`);
    for (const m of css.missing) failures.push(`not in the built CSS: ${m}`);
  }
  if (tokenMap.skipped) lines.push(`  token-map.mjs       SKIPPED (${tokenMap.skipped})`);
  else {
    lines.push(`  token-map.mjs       ${tokenMap.disagree.length ? `FAIL: ${tokenMap.disagree.length} Figma name(s) disagree` : 'ok: generator binding map agrees on every Figma name'}`);
    for (const m of tokenMap.disagree) failures.push(`token-map.mjs disagrees: ${m}`);
  }
  if (contracts.skipped) lines.push(`  contracts           SKIPPED (${contracts.skipped})`);
  else {
    lines.push(`  contracts           ${contracts.disagree.length ? `FAIL: ${contracts.disagree.length} pair(s) disagree` : 'ok'} — ${contracts.compared} code/figma pairs; ${contracts.unknownFigmaNames.length} name no planned variable or style (reported, not fatal)`);
    for (const m of contracts.disagree) failures.push(`contract disagrees: ${m}`);
  }

  // Optional live diff.
  let live = null;
  let liveDiff = null;
  if (livePath) {
    live = normalizeLive(JSON.parse(readFileSync(resolve(livePath), 'utf8')), livePath);
    liveDiff = diffAgainstLive(plan, live);
    lines.push(`  live (${live.source.format}) ${liveDiff.fileOk === false ? 'WRONG FILE' : 'file ok'}: create ${liveDiff.counts.create}, codeSyntax ${liveDiff.counts.codeSyntax}, scopes ${liveDiff.counts.scopes} (+${liveDiff.scopesUnknown} unknown), description ${liveDiff.counts.description} (+${liveDiff.descriptionUnknown} unknown), valueDrift ${liveDiff.counts.valueDrift} (+${liveDiff.valuesUnknown} unknown), effect renames ${liveDiff.counts.effectRename}, live-only ${liveDiff.counts.liveOnly}${liveDiff.counts.inUnresolvedCollection ? `, NOT DIFFED ${liveDiff.counts.inUnresolvedCollection} (planned collection not exactly one live collection)` : ''}`);
    lines.push(
      `  figma-only          ${liveDiff.figmaOnlyListed.length} listed (delete-if-unbound), ${liveDiff.figmaOnlyGone.length} listed but already gone, ` +
        `${liveDiff.figmaOnlyUnreviewed.length} unreviewed${liveDiff.figmaOnlyUnreviewed.length ? `: ${liveDiff.figmaOnlyUnreviewed.join(', ')}` : ''}`
    );
    for (const name of liveDiff.figmaOnlyUnreviewed) {
      warnings.push(`live variable with no code token, not on the FIGMA_ONLY allowlist (never deleted): ${name} — add a token or list it`);
    }
    if (liveDiff.fileOk === false) failures.push(`--live inventory is from file ${live.fileKey}, the plan targets ${plan.figma.fileKey}`);
    for (const m of liveDiff.placementMismatch) failures.push(`placement rule disagrees with the live file: ${m}`);
    for (const m of liveDiff.collectionProblems) failures.push(`live collection: ${m}`);
  }

  if (dry) {
    if (json) console.log(JSON.stringify({ summary: plan.summary, verification: { css, tokenMap, contracts }, live: liveDiff, failures, warnings }, null, 2));
    else {
      printSummary(plan, lines);
      if (liveDiff?.create?.length) console.log(`  would create        ${liveDiff.create.join(', ')}`);
      if (failures.length) console.log(`\nFAILURES (${failures.length}):\n  ${failures.join('\n  ')}`);
      console.log('\n(dry run — nothing written)');
    }
    process.exitCode = failures.length ? 1 : 0;
    return;
  }

  const planFile = join(ROOT, PLAN_REL);
  const planText = planJson(plan);
  if (check) {
    printSummary(plan, lines);
    if (!existsSync(planFile)) failures.push(`${PLAN_REL} is missing — run node ${GENERATOR}`);
    else if (readFileSync(planFile, 'utf8') !== planText) failures.push(`${PLAN_REL} is stale — the token tree or this script's rules changed; run node ${GENERATOR}`);
    if (failures.length) {
      console.error(`\n[variable-sync-plan] --check FAILED:\n  ${failures.join('\n  ')}`);
      process.exitCode = 1;
    } else console.log(`\n[variable-sync-plan] --check OK: ${PLAN_REL} matches the tokens.`);
    return;
  }

  // --exec applies to the live file, so it answers to the same gate as a
  // write: description lint, built-CSS names, token-map and contract
  // agreement, a --live inventory from the right file — and the TRACKED plan,
  // because what lands in Figma must be the plan that was reviewed. Any
  // failure stops it before the shim is touched (review 2026-11-29 §2.1:
  // --exec --write used to run ahead of the NOT WRITTEN gate below).
  if (exec) {
    if (!existsSync(planFile)) failures.push(`${PLAN_REL} is missing — run node ${GENERATOR} first, review it, then --exec`);
    else if (readFileSync(planFile, 'utf8') !== planText) {
      failures.push(`${PLAN_REL} is stale — run node ${GENERATOR} first so what is applied is the plan that was reviewed`);
    }
    if (failures.length) {
      printSummary(plan, lines);
      console.error(`\n[variable-sync-plan] NOT APPLIED — ${failures.length} failure(s):\n  ${failures.join('\n  ')}`);
      process.exitCode = 1;
      return;
    }
    await execViaShim(plan, project, outDir, {
      write: hasFlag('--write', argv),
      fixValues: hasFlag('--fix-values', argv),
      scanNodes: hasFlag('--scan-figma-only', argv) || hasFlag('--delete-figma-only', argv),
      deleteFigmaOnly: hasFlag('--delete-figma-only', argv),
    });
    return;
  }

  // Write the tracked plan and the apply artifacts.
  if (failures.length) {
    printSummary(plan, lines);
    console.error(`\n[variable-sync-plan] NOT WRITTEN — ${failures.length} failure(s):\n  ${failures.join('\n  ')}`);
    process.exitCode = 1;
    return;
  }
  mkdirSync(dirname(planFile), { recursive: true });
  writeFileSync(planFile, planText);
  writeArtifacts(plan, outDir, live, liveDiff);
  printSummary(plan, lines);
  console.log(`\nwrote ${PLAN_REL}`);
  console.log(`wrote ${rel(outDir)}/ (apply.dry-run.js, apply.write.js, apply.write+fix-values.js, inventory.js, inventory.descriptions.js, figma_*.args.json${liveDiff ? ', live-diff.json' : ''})`);
  if (warnings.length) console.log(`\nwarnings (${warnings.length}):\n  ${warnings.join('\n  ')}`);
}

/**
 * PARTS: the same snippet split by collection (styles ride with the last
 * part), for a client that must paste the code into figma_execute itself.
 * Applied IN ORDER, primitives first, so every alias target exists before
 * the Theme part needs it. Each part is idempotent on its own.
 */
export function snippetParts(plan) {
  const order = ['Tier 1 | Colors', 'Tier 1 | Primitive', 'Tier 2 | Theme'].filter((c) => plan.layout.collections.some((x) => x.name === c));
  return order.map((c, i) => ({ file: `${i + 1}-${slug(c)}`, collections: [c], includeStyles: i === order.length - 1 }));
}

function writeArtifacts(plan, outDir, live, liveDiff) {
  mkdirSync(outDir, { recursive: true });
  const w = (name, text) => {
    mkdirSync(dirname(join(outDir, name)), { recursive: true });
    writeFileSync(join(outDir, name), text);
  };
  w('apply.dry-run.js', renderApplySnippet(plan, { dryRun: true, fullDescription }));
  w('apply.write.js', renderApplySnippet(plan, { dryRun: false, fullDescription }));
  w('apply.write+fix-values.js', renderApplySnippet(plan, { dryRun: false, fixValues: true, fullDescription }));
  for (const part of snippetParts(plan)) {
    w(`parts/${part.file}.dry-run.js`, renderApplySnippet(plan, { dryRun: true, fullDescription, ...part }));
    w(`parts/${part.file}.write.js`, renderApplySnippet(plan, { dryRun: false, fullDescription, ...part }));
  }
  w('inventory.js', renderInventorySnippet(plan));
  // With full description text: the shape the parity scoreboard's variables.json
  // needs (a hash cannot say whether a description is empty).
  w('inventory.descriptions.js', renderInventorySnippet(plan, { includeDescriptions: true }));

  // figma_import_tokens reads the payload FROM DISK through a tokens.config.json
  // (Local Mode), so a 150 KB DTCG document never has to pass through a tool
  // argument. `figmaFile` pins the import to the plan's file: the server
  // refuses when that file is not the one open.
  const { payload, omittedEmptyScopes } = importTokensPayload(plan, { liveNames: live ? new Set(live.variables.keys()) : null });
  w('import/altitude-variables.tokens.json', stableJson(payload));
  w('import/tokens.config.json', stableJson({ figmaFile: plan.figma.fileKey, source: { dir: '.', pattern: '*.tokens.json', canonical: 'dtcg' }, conflictResolution: 'ask' }));
  w('figma_import_tokens.args.json', stableJson({
    $comment:
      'Pass `arguments` to figma_import_tokens. DRY RUN FIRST (dryRun: true), then strategy "merge" (never "replace": ' +
      'the payload carries only planned variables, so replace would delete the live-only ones). Sets values, codeSyntax and ' +
      `non-empty scopes. ${omittedEmptyScopes.length} variables whose planned scopes are [] carry NO scopes: figma-console-mcp 2.4.1 ` +
      'treats an empty list as ALL_SCOPES. It never writes descriptions. The apply snippet does all of it.',
    tool: 'figma_import_tokens',
    arguments: { configPath: join(outDir, 'import/tokens.config.json'), dryRun: true },
    omittedEmptyScopes,
  }));

  const toCreate = liveDiff ? liveDiff.create : plan.variables.filter((v) => v.createIfMissing).map((v) => v.name);
  const createCalls = batchCreateCalls(plan, toCreate);
  const createDoc = {
    $comment: liveDiff
      ? `Creates the ${toCreate.length} planned variables missing from ${liveDiff.source.file}. Run in order (aliases point at earlier calls' variables). These calls set values and descriptions only: run the apply snippet afterwards for codeSyntax and scopes.`
      : `NO --live INVENTORY: these are ALL ${toCreate.length} creatable variables, most of which already exist. Re-run with --live <inventory.json> to narrow to the missing ones and resolve the placeholders.`,
    calls: createCalls,
  };
  if (live?.source.format === 'altitude-variable-inventory@1') {
    const { value, unresolved } = resolvePlaceholders(createCalls, live);
    createDoc.resolved = value;
    createDoc.unresolved = unresolved;
    createDoc.$comment += ' `resolved` has real ids; an alias to a variable created by an EARLIER call stays a {{variable:…}} placeholder until that call has run (listed in `unresolved`).';
  }
  w('figma_batch_create_variables.args.json', stableJson(createDoc));

  const updateDoc = { $comment: 'Literal value fixes (code wins). figma_batch_update_variables cannot write aliases or metadata; alias drift is listed under `aliasDrift` for the apply snippet (--fix-values).', calls: [], aliasDrift: [] };
  if (liveDiff && live?.source.format === 'altitude-variable-inventory@1') {
    const updates = [];
    for (const d of liveDiff.valueDrift) {
      if (d.want && typeof d.want === 'object') {
        updateDoc.aliasDrift.push(d);
        continue;
      }
      // This runs only once diffAgainstLive passed, so a planned name is carried
      // by ONE live variable, in its planned collection; its modes are found by id.
      const lv = live.variables.get(d.name);
      const modeId = live.collectionList.find((c) => c.id === lv.collectionId)?.modes.find((m) => m.name === d.mode)?.id;
      updates.push({ variableId: lv.id, modeId, value: d.want });
    }
    for (let i = 0; i < updates.length; i += 100) updateDoc.calls.push({ tool: 'figma_batch_update_variables', arguments: { updates: updates.slice(i, i + 100) } });
  } else {
    updateDoc.$comment += ' NO full --live inventory: value drift is unknown, so there are no calls. Run inventory.js and re-run with --live.';
  }
  w('figma_batch_update_variables.args.json', stableJson(updateDoc));
  if (liveDiff) w('live-diff.json', stableJson(liveDiff));
  // A diff from an EARLIER --live run would describe a file state this run did
  // not read: never leave it beside fresh artifacts.
  else if (existsSync(join(outDir, 'live-diff.json'))) unlinkSync(join(outDir, 'live-diff.json'));
}

async function execViaShim(plan, project, outDir, { write, fixValues, scanNodes = false, deleteFigmaOnly = false }) {
  const { call, parsePayload, assertTargetFile, shimPortFromArgv } = await import('../lib/figma-shim.mjs');
  const port = shimPortFromArgv();
  const url = project.figma.urlBase.replace('{fileKey}', project.figma.fileKey);
  await call('figma_navigate', { url, lock: true }, { port, fileName: project.figma.fileName });
  const status = await call('figma_get_status', {}, { port, fileName: project.figma.fileName });
  const target = assertTargetFile(project, status);
  if (!target.ok) {
    console.error(`[variable-sync-plan] REFUSING: ${target.reason}`);
    process.exitCode = 1;
    return;
  }
  const code = renderApplySnippet(plan, { dryRun: !write, fixValues, scanNodes, deleteFigmaOnly, fullDescription });
  // `fileKey` is a second POSITIVE route (Local Mode runs the code in the open
  // file with that key, never the merely-active one); the snippet's own guard
  // is the third. 120 s: the node scan behind --scan-figma-only walks every page.
  let report;
  try {
    report = parsePayload(
      await call('figma_execute', { code, timeout: 120000, fileKey: project.figma.fileKey }, { port, fileName: project.figma.fileName })
    );
  } catch (err) {
    if (err?.code === 'ERR_SHIM_UNREACHABLE') throw err;
    report = { success: false, error: err.message };
  }
  // A snippet that THROWS does not come back as a tool error: figma-console-mcp
  // 2.4.1's figma_execute returns it as an ordinary result, { success: false,
  // error } (dist/core/write-tools.js; bridge-result.js exempts EXECUTE_CODE from
  // its failure check), which used to fall through here to exit 0. A payload
  // without the report's `counts` is a failed run, never a clean one. The
  // snippet's own guards (the file; every planned collection exactly ONE local
  // collection) throw REFUSING before their first write.
  if (!report || typeof report !== 'object' || !report.counts) {
    const why = String(report?.error ?? JSON.stringify(report)).slice(0, 2000);
    if (/REFUSING/.test(why)) console.error(`[variable-sync-plan] NOT APPLIED — the apply snippet refused before any change:\n  ${why}`);
    else {
      console.error(
        `[variable-sync-plan] figma_execute did not return the apply report${write ? ' (a write may have stopped part-way: re-run the dry run to see what landed)' : ''}:\n  ${why}`
      );
    }
    process.exitCode = 1;
    return;
  }
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, `exec-${write ? (fixValues ? 'write+fix-values' : 'write') : 'dry-run'}.json`);
  writeFileSync(file, stableJson(report));
  console.log(JSON.stringify(report.counts ?? report, null, 2));
  if (report.figmaOnly?.length) {
    console.log(
      `figma-only (no code token):\n  ${report.figmaOnly
        .map((f) => `${f.name}: ${f.action}${f.nearest ? ` (nearest ${f.nearest})` : ''}${f.rebound?.length ? `; rebound ${f.rebound.length}` : ''}`)
        .join('\n  ')}`
    );
  }
  if (report.misses?.length) console.log(`misses:\n  ${report.misses.map((m) => `${m.kind} ${m.name}: ${m.detail}`).join('\n  ')}`);
  if (report.verify?.failed?.length) console.log(`VERIFY FAILED:\n  ${report.verify.failed.join('\n  ')}`);
  console.log(`report: ${rel(file)}`);
  process.exitCode = report.verify?.failed?.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(`[variable-sync-plan] ${err.stack ?? err.message}`);
    process.exitCode = err.code === 2 ? 2 : 1;
  });
}
