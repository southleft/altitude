#!/usr/bin/env node
/**
 * Self-test for scripts/figma-parity/build-variable-sync-plan.mjs and the
 * figma_execute snippet it renders (scripts/figma-parity/variable-sync-snippet.mjs).
 *
 * Zero-dependency and offline: the snippet is EXECUTED against a fake Figma
 * Plugin API (variables, collections, modes, scopes, codeSyntax, styles) that
 * validates every write the way Figma does — a scope that is wrong for the
 * variable's type throws, a mode from another collection throws, a duplicate
 * name throws — and counts mutations. The live state is seeded from the plan
 * itself as the file stood on 2026-11-29: every planned variable except the
 * data-viz ones, old descriptions, no codeSyntax, ALL_SCOPES on the tertiary
 * ramp and the motion tokens, effect styles under their legacy box-shadow/*
 * names, every text style visible, plus seeded value drift and one
 * Figma-only variable. Sections 12-14 add a second local collection carrying
 * a planned collection's NAME (re-review 2026-11-29): the snippet, the --live
 * gate and --exec must all refuse it, and match variables by collection id.
 *
 * Run: node scripts/__tests__/variable-sync-plan.test.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildPlan,
  diffAgainstLive,
  fullDescription,
  importTokensPayload,
  normalizeLive,
  planJson,
  snippetParts,
} from '../figma-parity/build-variable-sync-plan.mjs';
import { renderApplySnippet, renderInventorySnippet } from '../figma-parity/variable-sync-snippet.mjs';
import { cssKebab, emittedNameForPath, figmaNameForPath, pathForFigmaName } from '../lib/figma-variable-names.mjs';
import { NEW, makeFigma, run, seedLive } from './fixtures/fake-figma-variables.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const SCRIPT = join(ROOT, 'scripts/figma-parity/build-variable-sync-plan.mjs');

let PASS = 0;
let FAIL = 0;
function assert(desc, cond, detail = '') {
  if (cond) {
    console.log(`  ok - ${desc}`);
    PASS++;
  } else {
    console.log(`  NOT OK - ${desc}${detail ? `\n         ${detail}` : ''}`);
    FAIL++;
  }
}


// ── tests ────────────────────────────────────────────────────────────────
console.log('== build-variable-sync-plan self-test ==');
const { plan, errors } = buildPlan();

console.log('\n1. The plan');
{
  assert('builds with no errors', errors.length === 0, errors.slice(0, 5).join('; '));
  assert('is deterministic (two builds serialize identically)', planJson(buildPlan().plan) === planJson(plan));
  assert('planJson parses back to the plan', JSON.stringify(JSON.parse(planJson(plan))) === JSON.stringify(plan));
  const byName = new Map(plan.variables.map((v) => [v.name, v]));
  const dv = byName.get('theme/color/data-viz/categorical/3');
  assert('data-viz categorical slot is a Tier 2 | Theme variable', dv?.collection === 'Tier 2 | Theme');
  assert('…aliasing the per-mode tier-1 primitives', dv?.values?.Light?.alias === 'color/data-viz/aqua/300' && dv?.values?.Dark?.alias === 'color/data-viz/aqua/400');
  assert('data-viz primitives live in Tier 1 | Colors', byName.get('color/data-viz/blue/50')?.collection === 'Tier 1 | Colors' && byName.get('color/data-viz/blue/50').values.Default === '#9EC5F4');
  assert('chart heights live in Tier 1 | Primitive, aliasing the px size primitive', byName.get('theme/size/height/chart-md')?.collection === 'Tier 1 | Primitive' && byName.get('theme/size/height/chart-md').values.Default?.alias === 'size/240' && byName.get('size/240')?.values.Default === 240);
  assert('codeSyntax drops the @ segment', byName.get('theme/space/@')?.codeSyntax.WEB === 'var(--al-semantic-space)');
  assert('typography primitives keep the typography/ folder and their --al-primitive-* name', byName.get('typography/font-size/14')?.codeSyntax.WEB === 'var(--al-primitive-typography-font-size-14)' && byName.get('typography/font-size/14').values.Default === 14);
  assert('breakpoints carry their Sass name', byName.get('theme/size/breakpoint/md')?.codeSyntax.WEB === '$al-breakpoint-md');
  assert('…and rename the live v2 variable in place', byName.get('theme/size/breakpoint/2xl')?.renameFrom?.includes('breakpoint/xxl'));
  const italic = byName.get('typography/font-style/italic');
  assert('a token the build never emits gets no codeSyntax and is hidden from publishing', italic?.codeSyntax.WEB === null && italic.hiddenFromPublishing === true);
  assert('…and a live variable with no CSS name still renames in place (frozen byPath)', italic?.renameFrom?.join() === 'typography/font-weight/italic');
  assert('opacity primitives are percentages, durations ms, font families one family', byName.get('opacity/40').values.Default === 40 && byName.get('animation/duration/200').values.Default === 200 && byName.get('typography/font-family/mono').values.Default === 'IBM Plex Mono');
  assert('tier-1 primitives are offered in no picker', plan.variables.filter((v) => !['theme', 'semantic', 'recipe'].includes(v.path.split('.')[0])).every((v) => v.scopes.length === 0));
  assert('backgrounds scope to fills, content to text/icon paints', byName.get('theme/color/background/weak').scopes.join() === 'FRAME_FILL,SHAPE_FILL' && byName.get('theme/color/content/@').scopes.join() === 'TEXT_FILL,SHAPE_FILL,STROKE_COLOR');
  assert('code-only / brand-only tokens are never created', ['z-index/100', 'typography/font-family/plex', 'theme/size/breakpoint/md'].every((n) => byName.get(n)?.createIfMissing === false));
  assert('a v3 primitive carries its --al-primitive-* name and stays out of every picker', byName.get('color/brand/primary/500')?.codeSyntax.WEB === 'var(--al-primitive-color-brand-primary-500)' && byName.get('color/brand/primary/500')?.scopes.length === 0);
  assert('a moved primitive renames its live variable (v2 name from the frozen index)', byName.get('color/brand/primary/500')?.renameFrom?.join() === 'color/primary/500' && byName.get('color/neutral/light/950')?.renameFrom?.join() === 'color/neutral/900');
  assert('a ramp the v2 file never had is created, not renamed', byName.get('color/neutral/dark/950')?.createIfMissing === true && !byName.get('color/neutral/dark/950')?.renameFrom);
  assert('the 50% radius is described but its value is not carried', byName.get('border/radius/round')?.valueSync !== true && byName.get('border/radius/round').codeSyntax.WEB === 'var(--al-primitive-border-radius-round)');
  assert('every description ends with the code line', plan.variables.every((v) => /\n?(CSS: var\(--al-|Sass: \$al-|No CSS name: )/.test(fullDescription(plan, v) ?? '')));
  // #113's target: Mortar's collections, one per folder and one mode per file.
  const tc = (n) => plan.targetLayout.collections.find((c) => c.name === n);
  assert('the target layout lists Mortar\'s collections from the source metadata', ['Tier 1 | Primitive', 'Tier 2 | Semantic', 'Tier 2 | Color Scheme', 'Tier 2 | Density', 'Tier 2 | Text Size', 'Tier 3 | Recipe'].every(tc) && tc('Tier 3 | Appearance')?.modes.join() === 'Default,Elevated,Outlined,Surface' && tc('Tier 2 | Color Scheme')?.modes.join() === 'Dark,Light');
  assert('a variable records its target collection: a scheme colour in Color Scheme, and every variable has one', plan.variables.find((v) => v.path === 'semantic.color.background.@')?.targetCollection === 'Tier 2 | Color Scheme' && plan.variables.every((v) => v.targetCollection));
  // The six v2 elevation styles are renamed; phase 5b added none and the inset ladder (no v2 name to rename from).
  const V2_EFFECTS = ['xs', 'sm', '@', 'md', 'lg', 'xl'].map((r) => `theme/box-shadow/${r}`);
  assert('effect styles are planned under theme/box-shadow/*, the v2 six renamed from box-shadow/*', plan.styles.effect.length === 11 && plan.styles.effect.every((s) => s.name.startsWith('theme/box-shadow/')) && V2_EFFECTS.every((n) => plan.styles.effect.find((s) => s.name === n)?.renameFrom[0] === n.slice(6)));
  const hide = plan.styles.text.filter((s) => s.action === 'hide');
  assert('the 20 italic/underline text styles are hidden with a _ prefix', hide.length === 20 && hide.every((s) => s.hiddenName === `_${s.name}` && /\/(italic|underline)$/.test(s.name)));
  assert('every planned Figma name maps back to its code path', plan.variables.every((v) => pathForFigmaName(v.name, new Set(plan.variables.map((x) => x.path))) === v.path && figmaNameForPath(v.path) === v.name));
}

console.log('\n2. CSS naming (Style Dictionary name/kebab + the tokens format filters)');
{
  assert('kebab drops @', cssKebab(['theme', 'border', 'width', '@']) === 'al-theme-border-width');
  assert('kebab keeps hyphenated numeric segments', cssKebab(['color', 'primary', 'alpha', '100-10']) === 'al-color-primary-alpha-100-10');
  assert('kebab splits camelCase like change-case', cssKebab(['fontSize']) === 'al-font-size');
  assert('-italic names are not emitted', emittedNameForPath('font-weight.italic').kind === 'none');
  assert('typography composites drop -regular', emittedNameForPath('theme.typography.body.md.regular', { cssType: 'typography' }).name === '--al-theme-typography-body-md');
  assert('…but a font-weight token keeps it', emittedNameForPath('font-weight.regular', { cssType: 'fontWeights' }).name === '--al-font-weight-regular');
}

console.log('\n3. figma_import_tokens payload');
{
  const { payload, omittedEmptyScopes } = importTokensPayload(plan);
  const text = JSON.stringify(payload);
  assert('never sends an empty scope list (the tool reads [] as ALL_SCOPES)', !text.includes('"scopes":[]'));
  assert('lists the variables whose [] scopes it had to leave out', omittedEmptyScopes.length === plan.variables.filter((v) => v.valueSync === true && v.createIfMissing && v.scopes.length === 0).length);
  assert('never carries a token the plan does not create (the import would create it)', !payload['tier-1-primitive']?.['z-index'] && !payload['tier-1-colors']?.color?.['neutral-light'] && !payload['tier-1-primitive']?.theme?.size?.breakpoint);
  // The import fallback cannot rename, so it carries a code-only variable only under the name the file
  // already has; renaming breakpoint/md to its v3 name is the apply snippet's job (renameFrom).
  const withLive = importTokensPayload(plan, { liveNames: new Set(['theme/size/breakpoint/md']) }).payload;
  const bp = withLive['tier-1-primitive']?.theme?.size?.breakpoint;
  assert('…unless the live file already has it (breakpoints get codeSyntax, never a create)', bp?.md?.$value === '{tier-1-primitive.size.768}' && bp?.md?.$extensions?.['figma-console-mcp']?.codeSyntax?.WEB === '$al-breakpoint-md' && !bp?.sm);
  const theme = payload['tier-2-theme']?.theme?.color?.background?.weak;
  assert('Theme variables stash Light under the Dark primary mode', theme?.$extensions['figma-console-mcp'].primaryMode === 'Dark' && typeof theme.$extensions['figma-console-mcp'].modes?.Light === 'string');
  assert('aliases are set-qualified like an export', theme?.$value === '{tier-1-colors.color.neutral.dark.950}');
  assert('sets carry the live collection names', payload['tier-1-primitive']?.$extensions['figma-console-mcp'].originalName === 'Tier 1 | Primitive');
}

console.log('\n4. The apply snippet against a fake Figma file');
{
  const nNew = plan.variables.filter((v) => NEW(v.name) && v.createIfMissing).length;
  const fake = makeFigma(seedLive(plan));
  const before = fake.snapshot();
  const dry = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('dry run writes nothing', fake.mutations() === 0 && fake.snapshot() === before);
  assert(`dry run plans the ${nNew} new data-viz variables`, dry.counts.create === nNew, JSON.stringify(dry.counts));
  assert('dry run plans codeSyntax on every existing variable that has a CSS/Sass name', dry.counts.codeSyntax === plan.variables.filter((v) => !NEW(v.name) && v.codeSyntax.WEB && (v.createIfMissing || v.name.startsWith('breakpoint/') || v.name === 'border/radius/round')).length);
  assert('dry run narrows the ALL_SCOPES variables', dry.scopes.length >= 28 && dry.scopes.every((s) => s.from.includes('ALL_SCOPES')));
  assert('dry run reports the seeded value drift (literal and alias)', dry.valueDrift.some((d) => d.name === 'opacity/40' && d.live === 50 && d.want === 40) && dry.valueDrift.some((d) => d.name === 'theme/color/background/weak' && d.mode === 'Dark' && d.live === '{color/neutral/dark/800}'));
  // The fake seeds every planned effect style under its renameFrom name.
  assert(`dry run renames ${plan.styles.effect.length} effect styles and hides 20 text styles`, dry.counts.effectRename === plan.styles.effect.length && dry.counts.textHide === 20);
  assert('dry run names the Figma-only variable', dry.liveOnly.some((v) => v.name === 'border/radius/3'));
  assert('dry run has no misses', dry.misses.length === 0, JSON.stringify(dry.misses.slice(0, 3)));

  const wrote = await run(fake, renderApplySnippet(plan, { dryRun: false, fullDescription }));
  assert('write verifies every property it wrote', wrote.verify && wrote.verify.failed.length === 0 && wrote.verify.checked > 400, JSON.stringify(wrote.verify?.failed?.slice(0, 5)));
  const v = new Map(fake.vars.map((x) => [x.name, x]));
  const c2 = v.get('theme/color/data-viz/categorical/2');
  assert('created a Tier 2 | Theme variable with per-mode aliases to variables created in the same run', c2 && c2.variableCollectionId === 'C:2' && Object.values(c2.valuesByMode).every((x) => x.type === 'VARIABLE_ALIAS') && c2.codeSyntax.WEB === 'var(--al-semantic-color-data-viz-categorical-2)');
  const blue = v.get('color/data-viz/blue/50');
  assert('created a primitive with the right colour and no picker scopes', blue && Math.abs(blue.valuesByMode['1:0'].r - 0x9e / 255) < 1e-9 && blue.scopes.length === 0);
  assert('left the drifted value alone without --fix-values', v.get('opacity/40').valuesByMode['0:0'] === 50);
  assert('never touched the Figma-only variable', v.get('border/radius/3').description === '' && Object.keys(v.get('border/radius/3').codeSyntax).length === 0);

  const again = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('IDEMPOTENT: a second dry run plans zero changes', again.counts.changes === 0, JSON.stringify(again.counts));
  const fixed = await run(fake, renderApplySnippet(plan, { dryRun: false, fixValues: true, fullDescription }));
  assert('--fix-values writes code values (code wins)', fixed.valuesSet.length === 2 && v.get('opacity/40').valuesByMode['0:0'] === 40);
  const clean = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('…after which nothing drifts', clean.counts.valueDrift === 0 && clean.counts.changes === 0);

  // The inventory snippet + --live diff predicts the same work as the snippet's own dry run.
  const fresh = makeFigma(seedLive(plan));
  const inv = await run(fresh, renderInventorySnippet(plan));
  const d = diffAgainstLive(plan, normalizeLive(inv, 'inventory'));
  assert('inventory snippet is read-only', fresh.mutations() === 0);
  assert('--live diff agrees with the snippet dry run', d.counts.create === dry.counts.create && d.counts.codeSyntax === dry.counts.codeSyntax && d.counts.scopes === dry.counts.scopes && d.counts.description === dry.counts.description && d.counts.valueDrift === dry.counts.valueDrift && d.counts.effectRename === plan.styles.effect.length,
    JSON.stringify({ live: d.counts, snippet: dry.counts }));
}

console.log('\n4b. Renames: a moved token keeps its live variable (TOK-25)');
{
  const seed = seedLive(plan);
  const renamed = plan.variables.filter((v) => v.renameFrom && seed.variables.some((x) => x.name === v.name));
  for (const v of renamed) seed.variables.find((x) => x.name === v.name).name = v.renameFrom[0];
  const ids = new Map(renamed.map((v) => [v.name, seed.variables.find((x) => x.name === v.renameFrom[0]).id]));
  const fake = makeFigma(seed);
  const dry = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert(`dry run renames the ${renamed.length} moved variables and creates none of them`,
    renamed.length > 0 && dry.counts.rename === renamed.length && !dry.create.some((c) => ids.has(c.name)), JSON.stringify(dry.counts));
  assert('…does not list the old names as live-only', !dry.liveOnly.some((v) => renamed.some((r) => r.renameFrom.includes(v.name))));
  assert('…writes nothing', fake.mutations() === 0);
  const wrote = await run(fake, renderApplySnippet(plan, { dryRun: false, fullDescription }));
  assert('write renames each in place: the same variable id', renamed.every((v) => fake.vars.find((x) => x.name === v.name)?.id === ids.get(v.name)));
  assert('…and the read-back verify passes', wrote.verify && wrote.verify.failed.length === 0, JSON.stringify(wrote.verify?.failed?.slice(0, 3)));
  const again = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('a second run has nothing to rename', again.counts.rename === 0);

  const seed2 = seedLive(plan);
  const v0 = renamed[0];
  const lv = seed2.variables.find((x) => x.name === v0.name);
  lv.name = v0.renameFrom[0];
  lv.variableCollectionId = seed2.collections.find((c) => c.name !== v0.collection).id;
  const fake2 = makeFigma(seed2);
  const blocked = await run(fake2, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('an old name in another collection is never renamed across: a named miss', blocked.misses.some((m) => m.kind === 'rename-blocked-placement' && m.name === v0.name));
}

console.log('\n5. Parts applied in order equal the single snippet');
{
  const single = makeFigma(seedLive(plan));
  await run(single, renderApplySnippet(plan, { dryRun: false, fullDescription }));
  const parted = makeFigma(seedLive(plan));
  for (const part of snippetParts(plan)) await run(parted, renderApplySnippet(plan, { dryRun: false, fullDescription, ...part }));
  assert('same final file state (aliases compared by target name; ids follow creation order)', parted.snapshotByName() === single.snapshotByName());
}

console.log('\n6. File guard');
{
  const wrong = makeFigma(seedLive(plan, { fileKey: 'NGpu9IJj2pRhNru1QTGmuF', fileName: 'Altitude DS' }));
  let threw = null;
  try {
    await run(wrong, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  } catch (err) {
    threw = err.message;
  }
  assert('refuses a different file, even for a dry run', /REFUSING/.test(threw ?? '') && wrong.mutations() === 0);
}

console.log('\n7. CLI');
{
  const res = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8', cwd: ROOT });
  assert('--check passes against the tracked plan', res.status === 0, (res.stderr || res.stdout).split('\n').slice(-6).join(' | '));
  const dryRun = spawnSync(process.execPath, [SCRIPT, '--dry-run', '--json'], { encoding: 'utf8', cwd: ROOT });
  let parsed = null;
  try {
    parsed = JSON.parse(dryRun.stdout);
  } catch {}
  assert('--dry-run --json prints a parseable summary', dryRun.status === 0 && parsed?.summary?.variables === plan.variables.length);
}

console.log('\n8. --exec through a MOCK figma-console shim (ephemeral port, never the real bridge)');
{
  const fake = makeFigma(seedLive(plan));
  let activeKey = fake.figma.fileKey;
  const calls = [];
  const server = createServer(async (req, res) => {
    // Buffers joined, then decoded once: decoding chunk by chunk splits a
    // multi-byte character (the em dash in the font-weight descriptions) at a
    // chunk boundary into two U+FFFD, which made the post-write dry run flaky.
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString('utf8');
    const { name, arguments: args } = JSON.parse(body);
    calls.push(name);
    let text = JSON.stringify({ success: true });
    if (name === 'figma_get_status') text = JSON.stringify({ activeFileKey: activeKey, currentFileName: fake.figma.root.name });
    if (name === 'figma_execute') {
      try {
        text = JSON.stringify({ success: true, result: await run(fake, args.code) });
      } catch (err) {
        res.end(JSON.stringify({ isError: true, text: err.message }));
        return;
      }
    }
    res.end(JSON.stringify({ text }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = String(server.address().port);
  const outDir = mkdtempSync(join(tmpdir(), 'variable-sync-exec-'));
  const exec = (args) =>
    new Promise((r) => {
      const child = spawn(process.execPath, [SCRIPT, '--exec', '--port', port, '--out-dir', outDir, ...args], { cwd: ROOT });
      let out = '';
      child.stdout.setEncoding('utf8');
      child.stderr?.setEncoding('utf8');
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (out += d));
      child.on('close', (code) => r({ code, out }));
    });
  const report = (name) => JSON.parse(readFileSync(join(outDir, name), 'utf8'));

  const dry = await exec([]);
  assert('dry run: pins the file, checks the active file, then executes', dry.code === 0 && calls.join() === 'figma_navigate,figma_get_status,figma_execute', dry.out.slice(-300));
  assert('dry run writes nothing and saves its report', fake.mutations() === 0 && report('exec-dry-run.json').counts.create > 0);
  const wrote = await exec(['--write']);
  assert('--write applies and its read-back verify is clean', wrote.code === 0 && fake.mutations() > 0 && report('exec-write.json').verify.failed.length === 0, wrote.out.slice(-300));
  const again = await exec([]);
  const againCounts = report('exec-dry-run.json').counts;
  assert('a dry run after the write plans zero changes', again.code === 0 && againCounts.changes === 0,
    `exit ${again.code}, counts ${JSON.stringify(againCounts)} :: ${again.out.slice(-400)}`);
  activeKey = 'NGpu9IJj2pRhNru1QTGmuF';
  calls.length = 0;
  const refused = await exec(['--write']);
  assert('refuses when the bridge reports another active file — before any figma_execute', refused.code === 1 && /REFUSING/.test(refused.out) && !calls.includes('figma_execute'));
  server.close();
  rmSync(outDir, { recursive: true, force: true });
}

console.log('\n9. Placement: a planned variable resolves in its PLANNED collection only (review 2026-11-29 §2.2)');
{
  // Probe 1: a stray "Legacy" collection listed FIRST holds a same-named variable.
  const seed = seedLive(plan);
  seed.collections.unshift({ id: 'C:L', name: 'Legacy', modes: [{ modeId: 'L:0', name: 'Default' }], defaultModeId: 'L:0' });
  seed.variables.unshift({ id: 'VariableID:8:1', name: 'theme/space/md', resolvedType: 'FLOAT', variableCollectionId: 'C:L', valuesByMode: { 'L:0': 16 }, scopes: [], description: 'stray', codeSyntax: {} });
  const fake = makeFigma(seed);
  const dry = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('the stray twin is a named placement-mismatch', dry.misses.some((m) => m.kind === 'placement-mismatch' && m.name === 'theme/space/md' && /Legacy/.test(m.detail)), JSON.stringify(dry.misses));
  const wrote = await run(fake, renderApplySnippet(plan, { dryRun: false, fullDescription }));
  const stray = fake.vars.find((x) => x.id === 'VariableID:8:1');
  const real = fake.vars.find((x) => x.name === 'theme/space/md' && x.variableCollectionId !== 'C:L');
  assert('the stray twin receives none of the plan\'s writes', stray.description === 'stray' && Object.keys(stray.codeSyntax).length === 0);
  assert('the real one in its planned collection does', real.codeSyntax.WEB === 'var(--al-semantic-space-md)');
  assert('the read-back verify is clean (it read the RIGHT object back)', wrote.verify.failed.length === 0, JSON.stringify(wrote.verify.failed.slice(0, 3)));

  // Probe 2: an existing planned variable moved by hand into the wrong collection.
  const moved = seedLive(plan);
  moved.collections.push({ id: 'C:L', name: 'Legacy', modes: [{ modeId: 'L:0', name: 'Default' }], defaultModeId: 'L:0' });
  const lg = moved.variables.find((x) => x.name === 'theme/space/lg');
  lg.variableCollectionId = 'C:L';
  lg.valuesByMode = { 'L:0': 24 };
  const fake2 = makeFigma(moved);
  const dry2 = await run(fake2, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  assert('a moved variable is a placement-mismatch, not a mode-missing', dry2.misses.some((m) => m.kind === 'placement-mismatch' && m.name === 'theme/space/lg') && !dry2.misses.some((m) => m.kind === 'mode-missing'), JSON.stringify(dry2.misses));
  assert('…and no twin is created beside it', !dry2.create.some((c) => c.name === 'theme/space/lg'));
  await run(fake2, renderApplySnippet(plan, { dryRun: false, fullDescription }));
  const lgAfter = fake2.vars.find((x) => x.id === lg.id);
  assert('…and it is written nothing', Object.keys(lgAfter.codeSyntax).length === 0 && lgAfter.description === 'old description' && fake2.vars.filter((x) => x.name === 'theme/space/lg').length === 1);
}

console.log('\n10. Figma-only variables: listed, reported, rebound to the nearest token, deleted only when unbound');
{
  assert('the plan lists the three Figma-only variables for delete-if-unbound',
    plan.figmaOnly?.action === 'delete-if-unbound' && plan.figmaOnly.variables.map((f) => f.name).join() === 'border/radius/3,typography/line-height/116,typography/line-height/76' && plan.summary.figmaOnly === 3);
  assert('none of them is a planned variable', plan.figmaOnly.variables.every((f) => !plan.variables.some((v) => v.name === f.name)));

  // An UNBOUND Figma-only variable (the seed's border/radius/3).
  const fake = makeFigma(seedLive(plan));
  const plain = await run(fake, renderApplySnippet(plan, { dryRun: true, fullDescription }));
  const r3 = plain.figmaOnly.find((f) => f.name === 'border/radius/3');
  assert('every run reports it, with alias/style refs and node usage NOT scanned', r3?.status === 'unscanned' && r3.refs.nodes === null && r3.refs.aliases.length === 0);
  assert('a variable listed but not in the file is reported absent', plain.figmaOnly.some((f) => f.name === 'typography/line-height/76' && f.status === 'absent'));
  const scanned = await run(fake, renderApplySnippet(plan, { dryRun: true, scanNodes: true, fullDescription }));
  assert('with the node scan it is reported unbound', scanned.figmaOnly.find((f) => f.name === 'border/radius/3')?.status === 'unbound');
  assert('a scan writes nothing', fake.mutations() === 0);
  const noScan = await run(fake, renderApplySnippet(plan, { dryRun: false, deleteFigmaOnly: true, fullDescription }));
  assert('delete WITHOUT a node scan refuses (named), deletes nothing', fake.vars.some((v) => v.name === 'border/radius/3') && noScan.misses.some((m) => m.kind === 'figma-only-unscanned'));
  const del = await run(fake, renderApplySnippet(plan, { dryRun: false, scanNodes: true, deleteFigmaOnly: true, fullDescription }));
  assert('scan + delete removes it and verifies the removal', !fake.vars.some((v) => v.name === 'border/radius/3') && del.counts.figmaOnlyDeleted === 1 && del.verify.failed.length === 0, JSON.stringify(del.verify?.failed));
  const after = await run(fake, renderApplySnippet(plan, { dryRun: true, scanNodes: true, deleteFigmaOnly: true, fullDescription }));
  assert('IDEMPOTENT: the next run reports it absent and plans zero changes', after.figmaOnly.find((f) => f.name === 'border/radius/3')?.status === 'absent' && after.counts.changes === 0, JSON.stringify(after.counts));

  // BOUND ones: line-height/76 (bound by a node, a text style and a variable) has ONE nearest token (72);
  // border/radius/3 bound by a node sits exactly between 2 and 4 — a tie is never broken by guessing.
  const seed = seedLive(plan);
  const prim = seed.collections.find((c) => c.name === 'Tier 1 | Primitive');
  const lh72 = seed.variables.find((v) => v.name === 'typography/line-height/72');
  seed.variables.push({ id: 'VariableID:7:76', name: 'typography/line-height/76', resolvedType: 'FLOAT', variableCollectionId: prim.id, valuesByMode: { [prim.defaultModeId]: 76 }, scopes: [], description: '' });
  seed.variables.push({ id: 'VariableID:7:99', name: 'local/hero-line', resolvedType: 'FLOAT', variableCollectionId: prim.id, valuesByMode: { [prim.defaultModeId]: { type: 'VARIABLE_ALIAS', id: 'VariableID:7:76' } }, scopes: [], description: '' });
  seed.textStyles[0].boundVariables = { lineHeight: { type: 'VARIABLE_ALIAS', id: 'VariableID:7:76' } };
  seed.nodes = [
    { id: '1:1', name: 'Hero title', type: 'FRAME', boundVariables: { lineHeight: { type: 'VARIABLE_ALIAS', id: 'VariableID:7:76' } } },
    { id: '1:2', name: 'Card', type: 'FRAME', boundVariables: { topLeftRadius: { type: 'VARIABLE_ALIAS', id: 'VariableID:7:1' } } },
  ];
  const bound = makeFigma(seed);
  const preview = await run(bound, renderApplySnippet(plan, { dryRun: true, scanNodes: true, fullDescription }));
  const lh = preview.figmaOnly.find((f) => f.name === 'typography/line-height/76');
  assert('a bound one is reported with every binding and its nearest token', lh?.status === 'bound' && lh.nearest === 'typography/line-height/72' && lh.refs.aliases.length === 1 && lh.refs.styles.length === 1 && lh.refs.nodes.length === 1, JSON.stringify(lh));
  assert('a tie names both candidates and keeps the variable', preview.misses.some((m) => m.kind === 'figma-only-no-nearest' && m.name === 'border/radius/3' && /border\/radius\/2 and border\/radius\/4|border\/radius\/4 and border\/radius\/2/.test(m.detail)));
  assert('the unreviewed live-only variable is a named miss', preview.misses.some((m) => m.kind === 'figma-only-unreviewed' && m.name === 'local/hero-line'));
  const applied = await run(bound, renderApplySnippet(plan, { dryRun: false, scanNodes: true, deleteFigmaOnly: true, fullDescription }));
  const lhDone = applied.figmaOnly.find((f) => f.name === 'typography/line-height/76');
  assert('every binding is moved to the nearest token, and recorded', lhDone?.status === 'deleted' && lhDone.rebound.length === 3 &&
    bound.nodes.find((n) => n.id === '1:1').boundVariables.lineHeight.id === lh72.id &&
    bound.textStyles[0].boundVariables.lineHeight.id === lh72.id &&
    Object.values(bound.vars.find((v) => v.id === 'VariableID:7:99').valuesByMode)[0].id === lh72.id, JSON.stringify(lhDone));
  assert('…then the variable is deleted', !bound.vars.some((v) => v.id === 'VariableID:7:76'));
  assert('the tied one is kept, still bound', bound.vars.some((v) => v.id === 'VariableID:7:1') && applied.figmaOnly.find((f) => f.name === 'border/radius/3')?.status === 'kept');
  assert('an unreviewed live-only variable is never deleted', bound.vars.some((v) => v.id === 'VariableID:7:99'));
  assert('the write verifies clean', applied.verify.failed.length === 0, JSON.stringify(applied.verify.failed));
}

console.log('\n11. --exec REFUSES when any check of the run failed — before the shim is touched (review §2.1)');
{
  // A --live inventory read from ANOTHER file is a failure of this run.
  const fake = makeFigma(seedLive(plan));
  const inv = await run(fake, renderInventorySnippet(plan));
  inv.fileKey = 'NGpu9IJj2pRhNru1QTGmuF';
  const dir = mkdtempSync(join(tmpdir(), 'variable-sync-refuse-'));
  const livePath = join(dir, 'inventory.json');
  writeFileSync(livePath, JSON.stringify(inv));
  const calls = [];
  const server = createServer(async (req, res) => {
    // Buffers joined, then decoded once: decoding chunk by chunk splits a
    // multi-byte character (the em dash in the font-weight descriptions) at a
    // chunk boundary into two U+FFFD, which made the post-write dry run flaky.
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString('utf8');
    calls.push(JSON.parse(body).name);
    res.end(JSON.stringify({ text: JSON.stringify({ success: true }) }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = String(server.address().port);
  const res = await new Promise((r) => {
    const child = spawn(process.execPath, [SCRIPT, '--exec', '--write', '--live', livePath, '--port', port, '--out-dir', dir], { cwd: ROOT });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('close', (code) => r({ code, out }));
  });
  assert('exits 1 with NOT APPLIED naming the failure', res.code === 1 && /NOT APPLIED/.test(res.out) && /--live inventory is from file NGpu9IJj2pRhNru1QTGmuF/.test(res.out), res.out.slice(-400));
  assert('no shim call at all — no navigate, no status, no figma_execute', calls.length === 0, calls.join());
  server.close();
  rmSync(dir, { recursive: true, force: true });
}

// A second local collection carrying a planned collection's NAME. Before the
// fix it counted as "the planned collection": its twin got the plan's writes,
// new variables were created in it, the --live gate passed with failures [],
// and --delete-figma-only removed the twin while reporting the real, bound
// variable as deleted, all with verify.failed 0 (re-review 2026-11-29 probes
// vsp-dupcoll-probe.mjs and vsp-dupcoll-delete.mjs, mirrored below).
const withDuplicate = (seed, collName, { first = true, twin = null } = {}) => {
  const rc = seed.collections.find((c) => c.name === collName);
  const dup = { id: 'C:dup', name: rc.name, modes: rc.modes.map((m, i) => ({ modeId: `D:${i}`, name: m.name })), defaultModeId: 'D:0' };
  const tv = twin ? { variableCollectionId: dup.id, valuesByMode: Object.fromEntries(dup.modes.map((m) => [m.modeId, twin.value])), ...twin.variable } : null;
  if (first) {
    seed.collections.unshift(dup);
    if (tv) seed.variables.unshift(tv);
  } else {
    seed.collections.push(dup);
    if (tv) seed.variables.push(tv);
  }
  return { seed, realId: rc.id };
};
const spaceTwin = { value: 4, variable: { id: 'VariableID:dup:1', name: 'theme/space/md', resolvedType: 'FLOAT', scopes: ['ALL_SCOPES'], description: 'twin' } };
const attempt = async (fake, opts) => {
  try {
    return { report: await run(fake, renderApplySnippet(plan, { fullDescription, ...opts })) };
  } catch (err) {
    return { refused: err.message };
  }
};

console.log('\n12. A planned collection is exactly ONE local collection; variables match by its id (re-review 2026-11-29)');
{
  for (const first of [true, false]) {
    const where = first ? 'listed first' : 'listed last';
    const { seed, realId } = withDuplicate(seedLive(plan), 'Tier 1 | Primitive', { first, twin: spaceTwin });
    const real = seed.variables.find((v) => v.name === 'theme/space/md' && v.variableCollectionId === realId);
    const fake = makeFigma(seed);
    const before = fake.snapshot();
    const dry = await attempt(fake, { dryRun: true });
    assert(`duplicate "Tier 1 | Primitive" (${where}): the dry run REFUSES, naming both collection ids`,
      /^REFUSING \(NOT APPLIED/.test(dry.refused ?? '') && /"Tier 1 \| Primitive" is the name of 2 local collections/.test(dry.refused) &&
        dry.refused.includes('C:dup (1 variable)') && dry.refused.includes(`${realId} (`),
      dry.refused ?? `no refusal: ${JSON.stringify(dry.report?.counts)}`);
    const wrote = await attempt(fake, { dryRun: false });
    const twin = fake.vars.find((v) => v.id === 'VariableID:dup:1');
    const realAfter = fake.vars.find((v) => v.id === real.id);
    assert(`…and the write refuses with ZERO mutations: no twin written, nothing created anywhere (${where})`,
      /^REFUSING/.test(wrote.refused ?? '') && fake.mutations() === 0 && fake.snapshot() === before && fake.vars.length === seed.variables.length &&
        twin.description === 'twin' && Object.keys(twin.codeSyntax).length === 0 && Object.keys(realAfter.codeSyntax).length === 0,
      wrote.refused ?? JSON.stringify({ counts: wrote.report?.counts, mutations: fake.mutations() }));
  }

  // The delete path: a twin of the Figma-only border/radius/3 in the duplicate, listed first; the real one is node-bound.
  {
    const seed0 = seedLive(plan);
    const real = seed0.variables.find((v) => v.name === 'border/radius/3');
    const { seed } = withDuplicate(seed0, 'Tier 1 | Primitive', {
      twin: { value: 3, variable: { id: 'VariableID:dup:3', name: 'border/radius/3', resolvedType: 'FLOAT', scopes: [], description: 'twin' } },
    });
    seed.nodes = [{ id: '1:1', name: 'Card', type: 'FRAME', boundVariables: { topLeftRadius: { type: 'VARIABLE_ALIAS', id: real.id } } }];
    const fake = makeFigma(seed);
    const res = await attempt(fake, { dryRun: false, scanNodes: true, deleteFigmaOnly: true });
    assert('--delete-figma-only beside a duplicate collection REFUSES before any rebind or delete (zero mutations)',
      /^REFUSING/.test(res.refused ?? '') && fake.mutations() === 0, res.refused ?? JSON.stringify(res.report?.figmaOnlyDeleted));
    assert('…the bound real variable and the twin are both still there, and the node is still bound to the real one',
      fake.vars.some((v) => v.id === real.id) && fake.vars.some((v) => v.id === 'VariableID:dup:3') && fake.nodes[0].boundVariables.topLeftRadius.id === real.id);
  }

  // None is as ambiguous as two.
  {
    const seed = seedLive(plan);
    const colors = seed.collections.find((c) => c.name === 'Tier 1 | Colors');
    seed.collections = seed.collections.filter((c) => c !== colors);
    seed.variables = seed.variables.filter((v) => v.variableCollectionId !== colors.id);
    const fake = makeFigma(seed);
    const res = await attempt(fake, { dryRun: false });
    assert('a planned collection that NO local collection carries refuses too (zero mutations)',
      /^REFUSING/.test(res.refused ?? '') && /"Tier 1 \| Colors" is the name of no local collection/.test(res.refused) && fake.mutations() === 0, res.refused);
  }

  // Parts: a part also resolves the alias targets it reads from an earlier part's collection, by that collection's id.
  {
    const themePart = snippetParts(plan).find((p) => p.collections.join() === 'Tier 2 | Theme');
    const { seed } = withDuplicate(seedLive(plan), 'Tier 1 | Colors');
    const fake = makeFigma(seed);
    const theme = await attempt(fake, { dryRun: false, ...themePart });
    assert('the Theme part refuses when a collection it only ALIASES INTO is duplicated',
      /^REFUSING/.test(theme.refused ?? '') && /"Tier 1 \| Colors" is the name of 2 local collections/.test(theme.refused) && fake.mutations() === 0,
      theme.refused ?? JSON.stringify(theme.report?.counts));

    const seed2 = seedLive(plan);
    const target = seed2.variables.find((v) => v.name === 'color/neutral/dark/950');
    seed2.collections.unshift({ id: 'C:L', name: 'Legacy', modes: [{ modeId: 'L:0', name: 'Default' }], defaultModeId: 'L:0' });
    seed2.variables.unshift({ id: 'VariableID:8:900', name: 'color/neutral/dark/950', resolvedType: 'COLOR', variableCollectionId: 'C:L', valuesByMode: { 'L:0': { r: 0, g: 0, b: 0, a: 1 } }, scopes: [], description: 'stray' });
    const fake2 = makeFigma(seed2);
    const fixed = await attempt(fake2, { dryRun: false, fixValues: true, ...themePart });
    const nw = fake2.vars.find((v) => v.name === 'theme/color/background/weak');
    const dark = seed2.collections.find((c) => c.name === 'Tier 2 | Theme').modes.find((m) => m.name === 'Dark').modeId;
    assert('a part fixes an alias to a target planned in another part IN THAT COLLECTION, never a same-named stray listed first',
      !fixed.refused && !!target && nw.valuesByMode[dark]?.id === target.id &&
        fixed.report.misses.some((m) => m.kind === 'placement-mismatch' && m.name === 'color/neutral/dark/950' && /is an alias target/.test(m.detail)),
      fixed.refused ?? JSON.stringify({ dark: nw.valuesByMode[dark], misses: fixed.report.misses.filter((m) => m.name === 'color/neutral/dark/950') }));
  }

  // The read-back VERIFY re-reads the file and checks identity BY ID. Here a
  // concurrent import creates a second "Tier 1 | Primitive" between the writes
  // and the verify, and the written theme/space/md now reads back from it.
  {
    const fake = makeFigma(seedLive(plan));
    const api = fake.figma.variables;
    const readColls = api.getLocalVariableCollectionsAsync.bind(api);
    const readVars = api.getLocalVariablesAsync.bind(api);
    let collReads = 0;
    api.getLocalVariableCollectionsAsync = async () => {
      const list = await readColls();
      if (++collReads < 2) return list; // the first read is the guard's; the second is the verify's
      const prim = list.find((c) => c.name === 'Tier 1 | Primitive');
      return [...list, { id: 'C:ghost', name: prim.name, modes: prim.modes, defaultModeId: prim.defaultModeId }];
    };
    api.getLocalVariablesAsync = async () => {
      const list = await readVars();
      if (collReads < 2) return list;
      return list.map((v) => (v.name === 'theme/space/md' ? Object.assign(Object.create(Object.getPrototypeOf(v)), v, { variableCollectionId: 'C:ghost' }) : v));
    };
    const wrote = await attempt(fake, { dryRun: false });
    const failed = wrote.report?.verify?.failed ?? [];
    assert('VERIFY re-reads the collections: a second same-named one after the write is a named failure',
      failed.includes('collection Tier 1 | Primitive: C:0, C:ghost on re-read, this run resolved C:0'), wrote.refused ?? JSON.stringify(failed.slice(0, 4)));
    assert('…and finds each written variable afresh IN ITS PLANNED COLLECTION ID: one that now reads back elsewhere fails',
      failed.some((f) => f.startsWith('theme/space/md: re-read finds no variable by this name in Tier 1 | Primitive (C:0), this run resolved VariableID:')),
      JSON.stringify(failed.slice(0, 4)));
  }

  // A Figma-only name two variables carry in ONE collection: the destructive step never picks one.
  {
    const seed = seedLive(plan);
    const real = seed.variables.find((v) => v.name === 'border/radius/3');
    seed.variables.push({ ...real, id: 'VariableID:7:2', description: 'second' });
    const fake = makeFigma(seed);
    const res = await attempt(fake, { dryRun: false, scanNodes: true, deleteFigmaOnly: true });
    const entry = res.report?.figmaOnly.find((f) => f.name === 'border/radius/3');
    assert('two variables named border/radius/3 in its collection: neither is rebound or deleted, and it is named',
      entry?.status === 'kept' && res.report.misses.some((m) => m.kind === 'figma-only-ambiguous' && m.name === 'border/radius/3') &&
        fake.vars.filter((v) => v.name === 'border/radius/3').length === 2 && res.report.figmaOnlyDeleted.length === 0,
      res.refused ?? JSON.stringify(entry));
  }
}

console.log('\n13. The --live gate: a planned collection is exactly ONE live collection; variables matched by id');
{
  for (const first of [true, false]) {
    const where = first ? 'listed first' : 'listed last';
    const { seed, realId } = withDuplicate(seedLive(plan), 'Tier 1 | Primitive', { first, twin: spaceTwin });
    const live = normalizeLive(await run(makeFigma(seed), renderInventorySnippet(plan)), 'inventory');
    const d = diffAgainstLive(plan, live);
    const prim = plan.variables.filter((v) => v.collection === 'Tier 1 | Primitive').map((v) => v.name);
    const ids = first ? `C:dup, ${realId}` : `${realId}, C:dup`;
    assert(`a duplicate planned collection (${where}) is a collection problem naming both ids`,
      d.collectionProblems.some((p) => p.startsWith(`Tier 1 | Primitive: 2 live collections carry this name (${ids})`)), JSON.stringify(d.collectionProblems));
    const notDiffed = d.inUnresolvedCollection ?? [];
    assert(`…none of its planned variables is diffed or counted as a create (${where})`,
      notDiffed.length === prim.length && prim.every((n) => notDiffed.includes(n)) &&
        !d.create.some((n) => prim.includes(n)) && !d.codeSyntax.some((c) => prim.includes(c.name)),
      JSON.stringify(d.counts));
    assert(`…and nothing can resolve the shared name by name (${where})`,
      !live.collections.has('Tier 1 | Primitive') && live.collectionsSharingName?.get('Tier 1 | Primitive')?.length === 2);
  }
  for (const first of [true, false]) {
    const seed = seedLive(plan);
    const legacy = { id: 'C:L', name: 'Legacy', modes: [{ modeId: 'L:0', name: 'Default' }], defaultModeId: 'L:0' };
    const twin = { id: 'VariableID:8:1', name: 'theme/space/md', resolvedType: 'FLOAT', variableCollectionId: 'C:L', valuesByMode: { 'L:0': 16 }, scopes: [], description: 'stray', codeSyntax: {} };
    if (first) {
      seed.collections.unshift(legacy);
      seed.variables.unshift(twin);
    } else {
      seed.collections.push(legacy);
      seed.variables.push(twin);
    }
    const d = diffAgainstLive(plan, normalizeLive(await run(makeFigma(seed), renderInventorySnippet(plan)), 'inventory'));
    assert(`a same-named variable in another collection is a placementMismatch, whichever order it is listed in (${first ? 'first' : 'last'})`,
      d.collectionProblems.length === 0 && d.placementMismatch.some((m) => m.startsWith('theme/space/md: live Legacy (C:L), plan Tier 1 | Primitive (C:0)')) &&
        !d.create.includes('theme/space/md'),
      JSON.stringify(d.placementMismatch));
  }
}

console.log('\n14. CLI: a duplicate collection fails --live, and a snippet refusal exits 1 NOT APPLIED (figma-console-mcp 2.4.1 result shape)');
{
  const dir = mkdtempSync(join(tmpdir(), 'variable-sync-dupcoll-'));
  const { seed } = withDuplicate(seedLive(plan), 'Tier 1 | Primitive', { twin: spaceTwin });
  const livePath = join(dir, 'inventory.dup-coll.json');
  writeFileSync(livePath, JSON.stringify(await run(makeFigma(seed), renderInventorySnippet(plan))));
  const dryRun = spawnSync(process.execPath, [SCRIPT, '--dry-run', '--json', '--live', livePath], { encoding: 'utf8', cwd: ROOT });
  let parsed = null;
  try {
    parsed = JSON.parse(dryRun.stdout);
  } catch {}
  assert('--dry-run --live with a duplicate planned collection exits 1 and names it in failures',
    dryRun.status === 1 && !!parsed?.failures?.some((f) => f.startsWith('live collection: Tier 1 | Primitive: 2 live collections carry this name (C:dup, C:0)')),
    (dryRun.stderr || dryRun.stdout).slice(-400));

  const fake = makeFigma(seed);
  const calls = [];
  let shape = 'success-false';
  const server = createServer(async (req, res) => {
    // Buffers joined, then decoded once: decoding chunk by chunk splits a
    // multi-byte character (the em dash in the font-weight descriptions) at a
    // chunk boundary into two U+FFFD, which made the post-write dry run flaky.
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString('utf8');
    const { name, arguments: args } = JSON.parse(body);
    calls.push(name);
    let text = JSON.stringify({ success: true });
    if (name === 'figma_get_status') text = JSON.stringify({ activeFileKey: fake.figma.fileKey, currentFileName: fake.figma.root.name });
    if (name === 'figma_execute') {
      try {
        text = JSON.stringify({ success: true, result: await run(fake, args.code) });
      } catch (err) {
        // figma-console-mcp 2.4.1 dist/core/write-tools.js: a script that THROWS comes back as an ORDINARY
        // result, { success: false, error } — not isError (dist/core/bridge-result.js exempts EXECUTE_CODE).
        if (shape === 'success-false') text = JSON.stringify({ success: false, error: `Error: ${err.message}`, timestamp: 0 });
        else {
          res.end(JSON.stringify({ isError: true, text: err.message }));
          return;
        }
      }
    }
    res.end(JSON.stringify({ text }));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = String(server.address().port);
  const exec = (args) =>
    new Promise((r) => {
      const child = spawn(process.execPath, [SCRIPT, '--exec', '--port', port, '--out-dir', dir, ...args], { cwd: ROOT });
      let out = '';
      child.stdout.setEncoding('utf8');
      child.stderr?.setEncoding('utf8');
      child.stdout.on('data', (d) => (out += d));
      child.stderr.on('data', (d) => (out += d));
      child.on('close', (code) => r({ code, out }));
    });

  const gated = await exec(['--write', '--live', livePath]);
  assert('--exec --write --live <duplicate> refuses NOT APPLIED before the shim is touched',
    gated.code === 1 && /NOT APPLIED/.test(gated.out) && /Tier 1 \| Primitive: 2 live collections carry this name/.test(gated.out) && calls.length === 0,
    gated.out.slice(-400));

  const refused = await exec(['--write']);
  assert('--exec --write without --live: the snippet refuses inside figma_execute, and its { success: false } result exits 1 NOT APPLIED',
    refused.code === 1 && calls.includes('figma_execute') && /NOT APPLIED — the apply snippet refused before any change/.test(refused.out) &&
      /"Tier 1 \| Primitive" is the name of 2 local collections/.test(refused.out),
    refused.out.slice(-500));
  assert('…with zero mutations, and no apply report written as if it had run', fake.mutations() === 0 && !existsSync(join(dir, 'exec-write.json')));

  shape = 'isError';
  calls.length = 0;
  const refused2 = await exec([]);
  assert('…the same refusal through an isError tool result also exits 1 NOT APPLIED',
    refused2.code === 1 && calls.includes('figma_execute') && /NOT APPLIED/.test(refused2.out) && fake.mutations() === 0 && !existsSync(join(dir, 'exec-dry-run.json')),
    refused2.out.slice(-400));
  server.close();
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exitCode = FAIL ? 1 : 0;
