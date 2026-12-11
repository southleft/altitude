#!/usr/bin/env node
/**
 * Self-test for the v3 tier support in
 * libs/al-web-components/styles/tokens-config.v5.mjs (TOK-04, #91).
 *
 * Builds a COPY of the real token tree, plus one fixture token in each v3
 * tier root, into a temp dir (AL_TOKENS_DTCG / AL_TOKENS_OUT /
 * AL_TOKENS_RENAME_MAP), then reads the emitted files. Asserts the rules in
 * .altitude/TOKEN-ARCHITECTURE.md as the build actually applies them:
 *
 *   - a v3 token's name follows its path (`semantic.fixture.gap.@` ->
 *     --al-semantic-fixture-gap) in every output;
 *   - primitives are emitted as `--al-primitive-*` and a semantic token is a
 *     var() chain to one (emitted, never read: the tier lint guards readers);
 *   - semantic references stay var() chains; recipe slots are never declared
 *     (the generated mixins read them with a semantic fallback);
 *   - the colour scheme file of each build is the one that applies, and the
 *     project bundle's mode block restates what differs;
 *   - a brand restating a primitive changes that brand's bundle only;
 *   - COMPOSE_COLOR emits the base at its alpha;
 *   - legacy names from the rename map are emitted beside their successor with
 *     the same value, and are skipped while their v2 token still exists.
 *
 * Needs `pnpm install` (style-dictionary). About 15 s.
 *
 * Run: node scripts/__tests__/token-pipeline-tiers.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STYLES = join(ROOT, 'libs/al-web-components/styles');

let PASS = 0;
let FAIL = 0;
function ok(cond, label) {
  if (cond) PASS += 1;
  else FAIL += 1;
  console.log(`  ${cond ? 'ok' : 'NOT OK'} - ${label}`);
}

const tmp = mkdtempSync(join(tmpdir(), 'al-token-tiers-'));
const dtcg = join(tmp, 'tokens-dtcg');
const out = join(tmp, 'out');
cpSync(join(STYLES, 'tokens-dtcg'), dtcg, { recursive: true });

const ext = (cssType) => ({ 'org.altitude.token': { cssType } });
const color = (v, extra = {}) => ({ $value: v, $type: 'color', $extensions: { ...ext('color'), ...extra } });
/** Deep-merge a fixture into the copied file, so real tokens in it survive. */
const merge = (into, from) => {
  for (const [k, v] of Object.entries(from)) {
    if (v && typeof v === 'object' && !('$value' in v) && into[k] && typeof into[k] === 'object') merge(into[k], v);
    else into[k] = v;
  }
  return into;
};
const write = (rel, json) => {
  const file = join(dtcg, rel);
  mkdirSync(dirname(file), { recursive: true });
  const base = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  writeFileSync(file, JSON.stringify(merge(base, json), null, 2));
};

write('tier-01-primitive/fixture.json', {
  primitive: {
    fixture: {
      space: { 12: { $value: '12px', $type: 'dimension', $extensions: ext('spacing') } },
      color: { 100: color('#eeeeee'), 500: color('#123456'), 900: color('#000000') },
    },
  },
});
write('tier-02-semantic/fixture.json', {
  semantic: { fixture: { gap: { '@': { $value: '{primitive.fixture.space.12}', $type: 'dimension', $extensions: ext('spacing') } } } },
});
const film = (base) => color(base, { 'com.figma.expression': { function: 'COMPOSE_COLOR', alpha: 8 } });
for (const [scheme, ink] of [['light', 500], ['dark', 100]]) {
  write(`tier-02-semantic/color-scheme/color-scheme.${scheme}.json`, {
    semantic: {
      fixture: {
        ink: { '@': color(`{primitive.fixture.color.${ink}}`) },
        film: film('{primitive.fixture.color.900}'),
        tint: color('{semantic.fixture.ink.@}', { 'com.figma.expression': { function: 'COMPOSE_COLOR', alpha: 50 } }),
      },
    },
  });
}
// A shadow composite naming a composed colour: the case that lost its alpha
// before color/compose was transitive (semantic.effect.box-shadow.* do this).
// DTCG 2025.10 shape (offsetX/offsetY, dimension objects, inset).
const px = (value) => ({ value, unit: 'px' });
write('tier-02-semantic/fixture-effect.json', {
  semantic: {
    effect: {
      'box-shadow': {
        fixture: {
          $value: { offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(0), color: '{semantic.fixture.film}', inset: false },
          $type: 'shadow',
          $extensions: ext('boxShadow'),
        },
      },
    },
  },
});
write('tier-03-recipe/fixture.json', {
  recipe: { fixture: { slot: { $value: '{semantic.fixture.gap.@}', $type: 'dimension', $extensions: ext('spacing') } } },
});
write('tier-01-primitive/theme/theme.southleft.json', { // merged into the one brand file
  primitive: { fixture: { color: { 100: color('#fafafa'), 500: color('#abcdef'), 900: color('#111111') } } },
});

const map = JSON.parse(readFileSync(join(ROOT, '.altitude/token-rename-map.json'), 'utf8'));
map.entries['--al-theme-fixture-gap'] = { status: 'renamed', new: '--al-semantic-fixture-gap' };
map.entries['--al-fixture-color-500'] = { status: 'private', path: 'primitive.fixture.color.500', new: null };
// A v2 name whose v2 token still exists: must NOT be emitted twice.
map.entries['--al-theme-space'] = { status: 'renamed', new: '--al-semantic-fixture-gap' };
const mapFile = join(tmp, 'rename-map.json');
writeFileSync(mapFile, JSON.stringify(map));

const run = spawnSync(process.execPath, [join(STYLES, 'tokens-config.v5.mjs')], {
  encoding: 'utf8',
  env: { ...process.env, AL_TOKENS_DTCG: dtcg, AL_TOKENS_OUT: out, AL_TOKENS_RENAME_MAP: mapFile },
});
console.log('\nbuild');
ok(run.status === 0, `the build succeeds${run.status === 0 ? '' : `\n${run.stdout}\n${run.stderr}`}`);
if (run.status !== 0) process.exit(1);

const read = (rel) => readFileSync(join(out, rel), 'utf8');
const decl = (css, name) => {
  const all = [...css.matchAll(new RegExp(`^\\s*${name.replace(/[-]/g, '\\-')}:\\s*(.*);\\s*$`, 'gm'))].map((m) => m[1]);
  return all;
};

const dark = read('css/theme/tokens-dark.css');
const light = read('css/theme/tokens-light.css');
const json = JSON.parse(read('tokens.json'));
const altitude = read('css/project/altitude.css');
const southleft = read('css/project/southleft.css');

console.log('\nnames follow the path, `@` dropped');
ok(decl(dark, '--al-semantic-fixture-gap')[0] === 'var(--al-primitive-fixture-space-12)', '--al-semantic-fixture-gap is a var() chain to its primitive');
ok(json['al-semantic-fixture-gap'] === 'var(--al-primitive-fixture-space-12)', 'and is in tokens.json');
ok(decl(dark, '--al-recipe-fixture-slot').length === 0 && !('al-recipe-fixture-slot' in json), 'a recipe slot is never declared (it re-resolves at the wearer; RECIPES.md)');

console.log('\nprimitives are emitted');
ok(decl(dark, '--al-primitive-fixture-space-12')[0] === '0.75rem' && json['al-primitive-fixture-space-12'] === '12px', 'a primitive is emitted under --al-primitive-* (space in rem in CSS, px in tokens.json, as v2 did)');

console.log('\ncolour schemes');
ok(decl(light, '--al-semantic-fixture-ink')[0] === 'var(--al-primitive-fixture-color-500)' && decl(dark, '--al-semantic-fixture-ink')[0] === 'var(--al-primitive-fixture-color-100)', 'each theme build reads its own colour-scheme file');
ok(/\[data-al-color-scheme='light'\], \[data-al-mode='light'\] \{[^}]*--al-semantic-fixture-ink: var\(--al-primitive-fixture-color-500\);/.test(altitude), 'the project bundle restates the scheme delta under [data-al-color-scheme=light], and its v2 name');

console.log('\nbrands restate primitives');
ok(/:root, \[data-al-theme='southleft'\], \[data-al-project='southleft'\] \{[^}]*--al-primitive-fixture-color-100: #fafafa;/.test(southleft), 'southleft restates its own ramp (dark rung)');
ok(/:root, \[data-al-theme='southleft'\], \[data-al-project='southleft'\] \{[^}]*--al-primitive-fixture-color-500: #abcdef;/.test(southleft), 'southleft restates its own ramp (light rung)');
ok(/:root, \[data-al-theme='altitude'\], \[data-al-project='altitude'\] \{[^}]*--al-primitive-fixture-color-500: #123456;/.test(altitude), 'altitude keeps the base ramp');
ok(!altitude.includes('#abcdef') && !dark.includes('#abcdef'), 'the brand ramp does not leak into altitude or the base build');

console.log('\nCOMPOSE_COLOR');
ok(decl(dark, '--al-semantic-fixture-film')[0] === 'rgba(0, 0, 0, 0.08)', 'a primitive base emits rgba() at the alpha');
ok(decl(dark, '--al-semantic-effect-box-shadow-fixture')[0] === '0px 2px 4px 0px rgba(0, 0, 0, 0.08)', 'a composite referencing a composed colour keeps the alpha');
ok(decl(dark, '--al-semantic-fixture-tint')[0] === 'color-mix(in srgb, var(--al-semantic-fixture-ink) 50%, transparent)', 'a semantic base emits color-mix over the variable');

console.log('\nlegacy names');
ok(decl(dark, '--al-theme-fixture-gap')[0] === 'var(--al-primitive-fixture-space-12)', 'a renamed v2 name is emitted with its successor\'s value');
ok(decl(dark, '--al-fixture-color-500').length === 1 && decl(light, '--al-fixture-color-500')[0] === '#123456', 'a private v2 primitive keeps its name with the literal');
ok(/:root, \[data-al-theme='southleft'\], \[data-al-project='southleft'\] \{[^}]*--al-fixture-color-500: #abcdef;/.test(southleft), 'and resolves per brand');
ok(decl(dark, '--al-theme-space').length === 1, 'a legacy name is not emitted again while its v2 token exists');
ok(json['al-theme-fixture-gap'] === 'var(--al-primitive-fixture-space-12)', 'legacy names are in tokens.json');

rmSync(tmp, { recursive: true, force: true });
console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL === 0 ? 0 : 1);
