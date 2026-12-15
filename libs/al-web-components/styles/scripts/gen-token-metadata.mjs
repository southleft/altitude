#!/usr/bin/env node
/**
 * gen-token-metadata.mjs — R7/R8/R9 of
 * 2026-08-22-token-debt-and-machine-readable-metadata.
 *
 * MUTATES `libs/al-web-components/styles/tokens/**.json` (the hand-authored
 * DTCG source of truth) in place, adding one `$extensions` block per token leaf:
 *
 *   $extensions["org.altitude.token"].cssType   AUTHORED — see below
 *   $extensions["org.primer.llm"].usage        R7 — usage rule, FAMILY-level
 *   $extensions["com.salesforce.styling"].cssProperties  R7 — derived allow-list
 *   $extensions["com.atlassian.token"].{state,introduced,replacement,reason}  R8
 *   $extensions["com.adobe.id"].uuid            R9 — assigned once, never regenerated
 *
 * Style Dictionary v5 (`usesDtcg: true`) never reads `$extensions` in any
 * custom format registered in token-build.mjs (all three cherry-pick
 * `$value`/`$type`/`original` explicitly), so emission is unaffected — see the
 * spec's byte-identical verification.
 *
 * IDENTITY vs DERIVED — the distinction this script turns on:
 *   - `uuid` is IDENTITY. Read back from the token's own current `$extensions`
 *     and reused verbatim; only a token with no uuid yet gets
 *     `crypto.randomUUID()`. Re-running never changes an existing uuid.
 *   - `cssType` is IDENTITY. It cannot be re-derived, because DTCG `$type` is
 *     deliberately coarser than the CSS surface a token is authored for (see
 *     the comment at its assignment below). A token with no `cssType` gets NO
 *     `cssProperties` and is reported at the end of the run — that is a real
 *     authoring gap, not something to paper over with a guess.
 *   - `cssProperties`, `introduced`, and the FAMILY usage rule are DERIVED, so
 *     redriving them every run is correct (a rule can be improved, `introduced`
 *     reflects whatever git history exists at run time).
 *
 * Usage: node libs/al-web-components/styles/scripts/gen-token-metadata.mjs [--dry-run]
 */
'use strict';

import { canonicalPath } from '../tokens/scripts/model-brand.mjs';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FAMILY_USAGE_RULES,
  SUBTREE_USAGE_RULES,
  KNOWN_LIFECYCLE,
  TYPE_CSS_PROPERTIES,
  otherTypeCssProperties,
} from '../../../../scripts/lib/token-metadata-rules.mjs';

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const TOKENS_DIR = join(REPO, 'libs/al-web-components/styles/tokens');
const DRY_RUN = process.argv.includes('--dry-run');

function isTokenLeaf(node) {
  return node !== null && typeof node === 'object' && '$value' in node;
}

function walkJsonFiles(dir, top = true) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (top && !name.startsWith('tier-')) continue; // the package's own files (package.json, scripts/) are not tokens
    if (name.startsWith('$')) continue; // defensive: no $-prefixed files in the DTCG tree
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walkJsonFiles(p, false));
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

// ---------------------------------------------------------------- git history

/**
 * For one tokens file, walk its OWN commit history oldest -> newest and
 * record the first revision at which each dot-path exists as a token leaf.
 * Real git history, not a per-token invented date; a path with no history
 * hit (e.g. git unavailable, or genuinely new/uncommitted) is simply absent
 * from the returned map, and the caller omits `introduced` rather than
 * guessing.
 *
 * KNOWN LIMITATION, disclosed rather than silently accepted: this walks
 * `git log` on the CURRENT file path only (no `--follow`). Verified example —
 * `tier-1/spacing.json` reports 2024-03-05 here, but `git log --follow`
 * traces its content through a rename+cross-package copy chain back to
 * `libs/sl-web-components/tokens/sl/tier-1/spacing.json` at 2024-01-18 (the
 * pre-T1.1 token layout). `--follow`'s copy/rename detection is heuristic and
 * tracking the historical path per revision correctly (a file can be
 * renamed AND have unrelated siblings touched in the same commit) is
 * meaningfully harder to get right than this simple version — so `introduced`
 * here is a LOWER BOUND on a token's true age (the date it arrived at its
 * CURRENT path), not necessarily its original authoring date. That is
 * disclosed, not fabricated: every date returned is still a real commit that
 * really does contain that token at that path.
 */
function introducedDatesForFile(absFile) {
  const relFile = relative(REPO, absFile).replace(/\\/g, '/');
  const map = new Map(); // dot-path -> YYYY-MM-DD
  let revs;
  try {
    const raw = execFileSync(
      'git',
      ['log', '--format=%H,%ad', '--date=short', '--reverse', '--', relFile],
      { cwd: REPO, encoding: 'utf8' }
    );
    revs = raw
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const idx = l.indexOf(',');
        return { hash: l.slice(0, idx), date: l.slice(idx + 1) };
      });
  } catch {
    return map; // git unavailable — every token in this file omits `introduced`
  }

  const seen = new Set();
  for (const { hash, date } of revs) {
    let text;
    try {
      text = execFileSync('git', ['show', `${hash}:${relFile}`], { cwd: REPO, encoding: 'utf8' });
    } catch {
      continue; // file didn't exist at this path in this revision (rename/creation boundary)
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      continue;
    }
    collectPaths(parsed, []).forEach((p) => {
      if (!seen.has(p)) {
        seen.add(p);
        map.set(p, date);
      }
    });
  }
  return map;
}

function collectPaths(node, segs, out = []) {
  if (Array.isArray(node) || node === null || typeof node !== 'object') return out;
  if (isTokenLeaf(node)) {
    out.push(segs.join('.'));
    return out;
  }
  for (const [k, v] of Object.entries(node)) collectPaths(v, [...segs, k], out);
  return out;
}

// ---------------------------------------------------------------- cssProperties

function cssPropertiesFor(type, pathStr) {
  if (type === 'other') return otherTypeCssProperties(pathStr);
  return TYPE_CSS_PROPERTIES[type] ?? [];
}

/** The longest ruled prefix of `family`, as its key (the dead-rule report needs the key, not the text). */
function prefixRuleKey(family) {
  const segs = family.split('.');
  for (let i = segs.length - 1; i > 1; i -= 1) {
    const key = segs.slice(0, i).join('.');
    if (FAMILY_USAGE_RULES[key]) return key;
  }
  return undefined;
}

// ---------------------------------------------------------------- main walk

function annotate(node, segs, ctx) {
  if (Array.isArray(node) || node === null || typeof node !== 'object') return;
  if (isTokenLeaf(node)) {
    // A brand file's per-scheme overlay (`semantic.color-scheme.<scheme>.…`)
    // re-binds the canonical path, whose family rule applies (model-brand.mjs).
    const canon = canonicalPath(segs);
    const pathStr = canon.join('.');
    const family = canon.slice(0, -1).join('.');

    const existing = node.$extensions ?? {};
    const uuid = existing['com.adobe.id']?.uuid ?? crypto.randomUUID();

    const ext = {};

    // AUTHORED INTENT — identity data, not derived. Read back like `uuid` and
    // never recomputed once present.
    //
    // DTCG's `$type` vocabulary is deliberately coarse: `sizing`, `spacing`,
    // `borderRadius`, `borderWidth`, `fontSizes` and `lineHeights` ALL collapse
    // to `dimension`, so a `dimension` token could legally be a width, a
    // padding, a radius, a font-size or a border width. `cssType` carries the
    // finer semantic that `cssPropertiesFor()` needs — without it, 163 of 555
    // tokens lose their `cssProperties` allow-list entirely (measured, not
    // estimated). Seeded once from the legacy Tokens Studio `type` field
    // during the tokens/ -> tokens/ flip; authored by hand thereafter.
    // Vocabulary: the keys of TYPE_CSS_PROPERTIES in lib/token-metadata-rules.mjs.
    const cssType = existing['org.altitude.token']?.cssType;
    // `cssUnit` is authored too: the CSS unit of a `number` the DTCG 2025.10
    // Format has no unit for (`%` tracking and radius; lore
    // decision/percent-tracking-is-a-number). Dropping it would emit `1` for `1%`.
    const cssUnit = existing['org.altitude.token']?.cssUnit;
    if (cssType) ext['org.altitude.token'] = { cssType, ...(cssUnit ? { cssUnit } : {}) };

    // AXIS EMISSION INTENT — identity data too, carried verbatim. Only tokens
    // under `tier-02-semantic/<axis>/<axis>.<mode>.json` carry it: `{ "css": "initial" }`
    // or `{ "css": "omit" }` tells the axis emitter in token-build.mjs to
    // write the guaranteed-invalid value, or nothing, instead of `$value`
    // (`.altitude/AXES.md` §2). It cannot be derived from anything else, so a
    // regenerate that dropped it would silently change the emitted CSS.
    const axis = existing['org.altitude.axis'];
    if (axis) ext['org.altitude.axis'] = axis;

    // AUTHORED tier-1 / tier-2 intent from the v3 token architecture
    // (.altitude/TOKEN-ARCHITECTURE.md), carried verbatim for the same reason:
    //   org.altitude.ramp     { generated: true } marks a ramp rung whose value
    //                         libs/al-web-components/styles/scripts/gen-color-ramps.mjs derives
    //   org.altitude.brand    { reason } on a brand's tier-2 rebind; required
    //                         by check:token-tiers (brand-rebind)
    //   org.altitude.recipe   { property, fallback, negate } on a Tier 3 slot;
    //                         the generated mixins change if it is dropped
    for (const key of ['org.altitude.ramp', 'org.altitude.brand', 'org.altitude.recipe']) {
      if (existing[key]) ext[key] = existing[key];
    }

    // Exact family first. A recipe (which nests parts and states) and the type
    // scale (semantic.typography.<role>.<size>) are covered by one rule on
    // their root, the longest ruled prefix.
    const ruleKey = FAMILY_USAGE_RULES[family]
      ? family
      : /^(recipe|semantic\.typography)\./.test(family) || SUBTREE_USAGE_RULES.some((r) => family.startsWith(`${r}.`))
        ? prefixRuleKey(family)
        : undefined;
    const usage = ruleKey && FAMILY_USAGE_RULES[ruleKey];
    // A family with no rule gets NO usage string and used to be dropped without
    // a word. That silence is what let the 2026-08 token rename leave 19
    // families / 184 tokens undocumented for a week. Collected here, failed on
    // in main().
    if (usage) {
      ext['org.primer.llm'] = { usage };
      ctx.matchedFamilies.add(ruleKey);
    } else {
      ctx.unmatchedFamilies.set(family, (ctx.unmatchedFamilies.get(family) ?? 0) + 1);
    }

    const cssProperties = cssPropertiesFor(cssType, pathStr);
    if (cssProperties.length) ext['com.salesforce.styling'] = { cssProperties };

    const atlassian = {};
    // `introduced` is IDENTITY once established, DERIVED only as a fallback.
    // The date a token first appeared is a historical fact that must not change
    // when the file it lives in is renamed or moved — and `introducedDatesForFile`
    // walks the CURRENT path only (no `--follow`, see its header), so a tree move
    // silently resets every date to "no history". Reading back what is already
    // recorded makes the value survive exactly the event that would corrupt it.
    // The tokens/ -> tokens/ flip is precisely that event.
    const introduced =
      existing['com.atlassian.token']?.introduced ?? ctx.introducedDates.get(pathStr);
    if (introduced) atlassian.introduced = introduced;
    const lifecycle = ctx.lifecycleByKey.get(`${ctx.relFile}::${pathStr}`);
    if (lifecycle) {
      atlassian.state = 'deprecated';
      atlassian.replacement = lifecycle.replacement;
      atlassian.reason = lifecycle.reason;
    }
    if (Object.keys(atlassian).length) ext['com.atlassian.token'] = atlassian;

    ext['com.adobe.id'] = { uuid };

    node.$extensions = ext;
    ctx.stats.tokens++;
    if (usage) ctx.stats.withUsage++;
    if (cssProperties.length) ctx.stats.withCssProperties++;
    else ctx.stats.noCssProperties.push(pathStr);
    if (introduced) ctx.stats.withIntroduced++;
    if (lifecycle) ctx.stats.deprecated++;
    return;
  }
  for (const [k, v] of Object.entries(node)) annotate(v, [...segs, k], ctx);
}

function main() {
  if (!existsSync(TOKENS_DIR)) {
    console.error(`[token-metadata] ${TOKENS_DIR} does not exist`);
    process.exit(1);
  }

  const lifecycleByKey = new Map(KNOWN_LIFECYCLE.map((e) => [`${e.file}::${e.path}`, e]));
  const stats = { tokens: 0, withUsage: 0, withCssProperties: 0, noCssProperties: [], withIntroduced: 0, deprecated: 0, files: 0 };
  /** family dot-path -> token count, for families FAMILY_USAGE_RULES does not cover. */
  const unmatchedFamilies = new Map();
  /** families a rule actually matched, so a rule matching nothing can be reported. */
  const matchedFamilies = new Set();

  for (const absFile of walkJsonFiles(TOKENS_DIR)) {
    const relFile = relative(TOKENS_DIR, absFile).replace(/\\/g, '/');
    const raw = JSON.parse(readFileSync(absFile, 'utf8'));
    const introducedDates = introducedDatesForFile(absFile);
    annotate(raw, [], { relFile, introducedDates, lifecycleByKey, stats, unmatchedFamilies, matchedFamilies });
    stats.files++;
    if (!DRY_RUN) writeFileSync(absFile, JSON.stringify(raw, null, 2) + '\n');
  }

  console.log(`[token-metadata] ${DRY_RUN ? '(dry run) ' : ''}annotated ${stats.tokens} tokens across ${stats.files} files`);
  console.log(`  org.primer.llm usage rule:        ${stats.withUsage}/${stats.tokens}`);
  console.log(`  com.salesforce.styling cssProperties: ${stats.withCssProperties}/${stats.tokens}`);
  console.log(`  com.atlassian.token introduced:   ${stats.withIntroduced}/${stats.tokens}`);
  console.log(`  com.atlassian.token state=deprecated: ${stats.deprecated}`);
  if (stats.noCssProperties.length) {
    console.log(`  no cssProperties derivable (${stats.noCssProperties.length}):`);
    for (const p of stats.noCssProperties) console.log(`    ${p}`);
  }

  // A rule that matches nothing is dead documentation — worth saying out loud,
  // but not worth failing over: it produces no wrong output.
  const deadRules = Object.keys(FAMILY_USAGE_RULES).filter((f) => !matchedFamilies.has(f)).sort();
  if (deadRules.length) {
    console.warn(
      `[token-metadata] WARNING: ${deadRules.length} FAMILY_USAGE_RULES key(s) matched no token ` +
        `in the tree (stale after a rename?):`
    );
    for (const f of deadRules) console.warn(`    ${f}`);
  }

  // A family with NO rule is the reverse, and it IS worth failing over: those
  // tokens ship with no org.primer.llm.usage, the field every agent reads to
  // decide what a token is for. Before this check, the 2026-08 role rename left
  // 19 families / 184 tokens silently undocumented and the run still exited 0.
  // Silence is the one forbidden failure mode here — see .claude/CLAUDE.md.
  if (unmatchedFamilies.size) {
    const total = [...unmatchedFamilies.values()].reduce((a, b) => a + b, 0);
    console.error(
      `[token-metadata] FAILED: ${unmatchedFamilies.size} token famil(ies) — ${total} token(s) — ` +
        `have no FAMILY_USAGE_RULES entry, so they were annotated with NO usage rule. ` +
        `Add a rule for each in scripts/lib/token-metadata-rules.mjs:`
    );
    for (const [f, n] of [...unmatchedFamilies.entries()].sort((a, b) => b[1] - a[1])) {
      console.error(`    ${f}  (${n} token${n === 1 ? '' : 's'})`);
    }
    process.exit(1);
  }
}

main();
