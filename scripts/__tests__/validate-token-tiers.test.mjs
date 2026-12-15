#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/styles/scripts/lib/validate-tiers.mjs (TOK-02, #89) and
 * libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs (TOK-01, #88).
 *
 * Plain node, no framework. Each check gets one fixture that must PASS and one
 * seeded defect that must FAIL with that check's name: a gate that cannot fail
 * is not a gate. Fixtures are in-memory v3-shaped trees, so the test does not
 * move when the real tree does.
 *
 * Two cases read the real repo on purpose: the shipped grammar must parse and
 * drive the validator without throwing, and the rename map must be current.
 *
 * Run: node scripts/__tests__/validate-token-tiers.test.mjs
 */
import { composedColor } from '../../libs/al-web-components/cli/lib/token-value.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, CHECKS, tierOfFile, modeOfFile, brandOfFile } from '../../libs/al-web-components/styles/scripts/lib/validate-tiers.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const grammar = JSON.parse(readFileSync(join(ROOT, '.altitude/token-grammar.json'), 'utf8'));

let PASS = 0;
let FAIL = 0;
function ok(cond, label) {
  if (cond) PASS += 1;
  else FAIL += 1;
  console.log(`  ${cond ? 'ok' : 'NOT OK'} - ${label}`);
}

const ext = (cssType) => ({ 'org.altitude.token': { cssType } });
const color = (value, extra = {}) => ({ $value: value, $type: 'color', $extensions: { ...ext('color'), ...extra } });
const dim = (value, cssType = 'spacing') => ({ $value: value, $type: 'dimension', $extensions: ext(cssType) });
const num = (value) => ({ $value: value, $type: 'number', $extensions: ext('opacity') });

// A small grammar so fixtures stay small; same shape as the shipped one.
const g = structuredClone(grammar);
g.primitive.ramps = {
  'color.neutral': { required: [0, 500, 1000], brandOwned: true },
  space: { valueKeyed: true, required: [0, 8, 16] },
};

/** Each file's Figma collection and mode, as the grammar maps its place. */
function stamp(files) {
  const C = grammar.figma.collections;
  for (const [file, json] of Object.entries(files)) {
    const scheme = /color-scheme\.([a-z]+)\.json$/.exec(file)?.[1];
    const coll = file.startsWith('tier-01') ? C.primitive : file.startsWith('tier-03') ? C.recipe : scheme ? C['semantic.color-scheme'] : C.semantic;
    json.$extensions = { 'com.figma.collection': coll, 'com.figma.modeName': scheme ? scheme[0].toUpperCase() + scheme.slice(1) : 'Default' };
  }
  return files;
}

/** A tree that satisfies every check. Each case clones it and breaks one thing. */
function good() {
  return stamp({
    'tier-01-primitive/color.json': {
      primitive: { color: { neutral: { 0: color('#ffffff'), 500: color('#808080'), 1000: color('#000000') } } },
    },
    'tier-01-primitive/space.json': { primitive: { space: { 0: dim('0px'), 8: dim('8px'), 16: dim('16px') } } },
    'tier-01-primitive/opacity.json': { primitive: { opacity: { 8: num(8) } } },
    'tier-02-semantic/opacity.json': { semantic: { opacity: { hover: { ...num('{primitive.opacity.8}') } } } },
    'tier-02-semantic/space.json': { semantic: { space: { md: dim('{primitive.space.16}') } } },
    'tier-02-semantic/color-scheme/color-scheme.light.json': {
      semantic: {
        color: {
          background: { '@': color('{primitive.color.neutral.0}'), danger: { '@': color('{primitive.color.neutral.500}') } },
          content: { on: { danger: { '@': color('{primitive.color.neutral.0}') } } },
          interaction: {
            // A composed colour, DTCG 2025.10 Format §7.3: components by $ref, literal alpha.
            hover: { '@': color(composedColor('primitive.color.neutral.1000', 0.08)) },
          },
        },
      },
    },
    'tier-02-semantic/color-scheme/color-scheme.dark.json': {
      semantic: {
        color: {
          background: { '@': color('{primitive.color.neutral.1000}'), danger: { '@': color('{primitive.color.neutral.500}') } },
          content: { on: { danger: { '@': color('{primitive.color.neutral.1000}') } } },
          interaction: {
            // A composed colour, DTCG 2025.10 Format §7.3: components by $ref, literal alpha.
            hover: { '@': color(composedColor('primitive.color.neutral.0', 0.08)) },
          },
        },
      },
    },
    'tier-03-recipe/form-control.json': {
      recipe: { 'form-control': { 'background-color': color('{semantic.color.background.@}') } },
    },
  });
}

function run(mutate) {
  const files = good();
  if (mutate) mutate(files);
  return validate({ files, grammar: g });
}
const hit = (r, check, re) => r.findings.some((f) => f.check === check && (!re || re.test(`${f.path} ${f.message}`)));

console.log('\nbaseline fixture');
{
  const r = run();
  ok(r.findings.length === 0, `the good tree has no findings (${r.findings.map((f) => `${f.check}:${f.path}`).join(' | ') || 'none'})`);
  ok(Object.keys(r.notRun).length === 0, 'every check ran on the good tree');
}

console.log('\nfigma-collection and name-collision (rebaseline phase 5)');
{
  ok(hit(run((f) => delete f['tier-02-semantic/space.json'].$extensions), 'figma-collection', /space|semantic/), 'a file with no collection is a finding');
  ok(hit(run((f) => { f['tier-01-primitive/space.json'].$extensions['com.figma.collection'] = 'Tier 2 | Semantic'; }), 'figma-collection', /Tier 1 \| Primitive/), 'a file in the wrong collection is a finding');
  ok(hit(run((f) => { f['tier-02-semantic/color-scheme/color-scheme.dark.json'].$extensions['com.figma.modeName'] = 'Light'; }), 'figma-collection', /also/), 'two mode files with one modeName is a finding');
  ok(hit(run((f) => { f['tier-01-primitive/space.json'].primitive.space['-8'] = dim('-8px'); }), 'name-collision', /space-8/), 'a negative key and its positive twin emit one CSS name (the build drops the minus)');
}

console.log('\nfile classification');
ok(tierOfFile('tier-01-primitive/colors.json') === 'primitive' && tierOfFile('tier-02-semantic/x.json') === 'semantic' && tierOfFile('tier-03-recipe/x.json') === 'recipe', 'the v3 folder names resolve to a tier');
ok(tierOfFile('tier-1/colors.json') === null, 'a v2 folder name no longer resolves (the v2 roots are gone)');
ok(tierOfFile('misc/x.json') === null, 'a file outside every tier folder has no tier');
ok(modeOfFile('tier-02-semantic/density/density.compact.json')?.group === 'axis:density', 'axis mode file is recognised');
ok(modeOfFile('tier-02-semantic/color-scheme/color-scheme.dark.json')?.mode === 'dark', 'colour-scheme file is recognised');
ok(brandOfFile('tier-01-primitive/theme/theme.southleft.json') === 'southleft', 'a theme file is a brand');
ok(brandOfFile('tier-01-primitive/theme/theme.default.json') === null, 'the default theme is the foundation, not a brand');

console.log('\ntier-root');
{
  const r = run((f) => {
    f['tier-02-semantic/space.json'] = { theme: { space: { md: dim('{primitive.space.16}') } } };
  });
  ok(hit(r, 'tier-root', /root key "theme"/), 'a semantic file rooted at "theme" fails');
  const r2 = run((f) => {
    f['misc/stray.json'] = { primitive: { space: { 4: dim('4px') } } };
  });
  ok(hit(r2, 'tier-root', /outside every tier folder/), 'a file outside the tier folders fails');
}

console.log('\ntier-boundary');
{
  let r = run((f) => {
    f['tier-02-semantic/space.json'].semantic.space.md = dim('16px');
  });
  ok(hit(r, 'tier-boundary', /raw value/), 'a raw value in tier 2 fails');
  r = run((f) => {
    f['tier-01-primitive/space.json'].primitive.space[16] = dim('{primitive.space.8}');
  });
  ok(hit(r, 'tier-boundary', /primitives hold raw values/), 'a primitive that aliases fails');
  r = run((f) => {
    f['tier-02-semantic/space.json'].semantic.space.lg = dim('{semantic.space.md}');
  });
  ok(hit(r, 'tier-boundary', /tier 2 references \{semantic\.space\.md\}/), 'semantic -> semantic fails');
  r = run((f) => {
    f['tier-03-recipe/form-control.json'].recipe['form-control']['background-color'] = color('{primitive.color.neutral.0}');
  });
  ok(hit(r, 'tier-boundary', /tier 3 references/), 'recipe -> primitive fails');
  r = run((f) => {
    f['tier-02-semantic/space.json'].semantic.space.md = dim('{primitive.space.99}');
  });
  ok(hit(r, 'tier-boundary', /dangling reference/), 'a dangling reference fails');
}

console.log('\nramp-completeness');
{
  let r = run((f) => {
    delete f['tier-01-primitive/color.json'].primitive.color.neutral[500];
    f['tier-02-semantic/color-scheme/color-scheme.light.json'].semantic.color.background.danger['@'] = color('{primitive.color.neutral.0}');
    f['tier-02-semantic/color-scheme/color-scheme.dark.json'].semantic.color.background.danger['@'] = color('{primitive.color.neutral.0}');
  });
  ok(hit(r, 'ramp-completeness', /missing rung\(s\): 500/), 'a missing rung fails (the gap Workiva\'s validator does not catch)');
  r = run((f) => {
    f['tier-01-primitive/color.json'].primitive.color.neutral[850] = color('#181818');
  });
  ok(hit(r, 'ramp-completeness', /off-grid rung\(s\): 850/), 'an off-grid colour rung fails');
  r = run((f) => {
    f['tier-01-primitive/space.json'].primitive.space[8] = dim('10px');
  });
  ok(hit(r, 'ramp-completeness', /key 8 does not equal its value 10/), 'a value-keyed rung whose key is not its value fails');
  r = run((f) => {
    delete f['tier-01-primitive/space.json'].primitive.space;
    f['tier-02-semantic/space.json'].semantic.space.md = dim('{primitive.color.neutral.0}');
  });
  ok(hit(r, 'ramp-completeness', /ramp does not exist/), 'a required ramp that is absent fails');
  r = run((f) => {
    f['tier-01-primitive/color.json'].primitive.color.neutral.alpha = { '500-10': color('#8080801a') };
  });
  ok(hit(r, 'ramp-completeness', /forbidden primitive/), 'an alpha primitive fails');
}

console.log('\nbrand-completeness');
{
  const r = run((f) => {
    f['tier-01-primitive/theme/theme.acme.json'] = { primitive: { color: { neutral: { 0: color('#fffaf0'), 1000: color('#100800') } } } };
  });
  ok(hit(r, 'brand-completeness', /without rung\(s\): 500/), 'a brand that restates half a ramp fails');
  const r2 = run((f) => {
    f['tier-01-primitive/theme/theme.acme.json'] = { primitive: { color: { neutral: { 0: color('#fffaf0'), 500: color('#807060'), 1000: color('#100800') } } } };
  });
  ok(!hit(r2, 'brand-completeness'), 'a brand that restates the whole ramp passes');
  const r3 = run((f) => {
    f['tier-01-primitive/theme/theme.acme.json'] = { primitive: { space: { 8: dim('8px') } } };
  });
  ok(hit(r3, 'brand-completeness', /outside the brand-owned units/), 'a brand primitive outside the owned units fails');
}

console.log('\nbrand-rebind');
{
  const why = { 'org.altitude.brand': { reason: 'acme surfaces are darker' } };
  const rebind = (light, dark, extra = why) => (f) => {
    // One brand file (Mortar's theme file): per-scheme overlays under semantic.color-scheme.<scheme>.
    f['tier-01-primitive/theme/theme.acme.json'] = {
      semantic: { 'color-scheme': {
        light: { color: { background: { '@': color(light, extra) } } },
        dark: { color: { background: { '@': color(dark, extra) } } },
      } },
    };
  };
  let r = run(rebind('{primitive.color.neutral.500}', '{primitive.color.neutral.1000}'));
  ok(!hit(r, 'brand-rebind'), 'a reasoned rebind that changes one scheme passes');
  r = run(rebind('{primitive.color.neutral.500}', '{primitive.color.neutral.1000}', {}));
  ok(hit(r, 'brand-rebind', /carries .*reason/), 'a rebind without a reason fails');
  r = run(rebind('{primitive.color.neutral.0}', '{primitive.color.neutral.1000}'));
  ok(hit(r, 'brand-rebind', /inert/), 'a rebind equal to the base in every scheme fails');
  r = run((f) => {
    f['tier-01-primitive/theme/theme.acme.json'] = { semantic: { space: { xl: { ...dim('{primitive.space.16}'), $extensions: { ...ext('spacing'), ...why } } } } };
  });
  ok(hit(r, 'brand-rebind', /does not define/), 'a rebind of a path the base lacks fails');
}

console.log('\nnaming-grammar');
{
  let r = run((f) => {
    f['tier-02-semantic/space.json'].semantic.space.xxl = dim('{primitive.space.16}');
  });
  ok(hit(r, 'naming-grammar', /"xxl" is not allowed/), 'a forbidden ladder member fails');
  for (const [role, re] of [['error', /Use `danger`/], ['inverse', /opposite colour scheme/], ['tertiary', /no reader/]]) {
    r = run((f) => {
      for (const m of ['light', 'dark']) f[`tier-02-semantic/color-scheme/color-scheme.${m}.json`].semantic.color.background[role] = { '@': color('{primitive.color.neutral.500}') };
    });
    ok(hit(r, 'naming-grammar', re), `role "${role}" fails with its reason`);
  }
  r = run((f) => {
    for (const m of ['light', 'dark']) f[`tier-02-semantic/color-scheme/color-scheme.${m}.json`].semantic.color.background.bold = color('{primitive.color.neutral.500}');
  });
  ok(hit(r, 'naming-grammar', /variant "bold"/), 'a variant outside the emphasis ladder fails');
  r = run((f) => {
    for (const m of ['light', 'dark']) f[`tier-02-semantic/color-scheme/color-scheme.${m}.json`].semantic.color.fill = { '@': color('{primitive.color.neutral.500}') };
  });
  ok(hit(r, 'naming-grammar', /colour property "fill"/), 'an unknown colour property fails');
  r = run((f) => {
    for (const m of ['light', 'dark']) f[`tier-02-semantic/color-scheme/color-scheme.${m}.json`].semantic.color.background['danger-strong'] = color('{primitive.color.neutral.500}');
  });
  ok(hit(r, 'naming-grammar', /joins role and emphasis/), 'the v2 <role>-<emphasis> spelling fails');
}

console.log('\nmode-parity');
{
  const r = run((f) => {
    delete f['tier-02-semantic/color-scheme/color-scheme.dark.json'].semantic.color.background.danger;
  });
  ok(hit(r, 'mode-parity', /mode "dark" lacks 1 path/), 'a scheme missing a path its sibling carries fails');
}

console.log('\ntype-consistency');
{
  let r = run((f) => {
    f['tier-02-semantic/space.json'].semantic.space.md = { ...dim('{primitive.space.16}'), $type: 'number' };
  });
  ok(hit(r, 'type-consistency', /aliases \{primitive\.space\.16\} of \$type "dimension"/), 'an alias typed unlike its target fails');
  r = run((f) => {
    delete f['tier-02-semantic/space.json'].semantic.space.md.$extensions;
  });
  ok(hit(r, 'type-consistency', /no cssType/), 'a token without cssType fails');
}

console.log('\nname-collision');
{
  const r = run((f) => {
    f['tier-02-semantic/space.json'].semantic['space-md'] = dim('{primitive.space.8}');
  });
  ok(hit(r, 'name-collision', /emits the same name/), 'two paths that emit one custom property fail');
}

console.log('\ncomposed-color');
{
  const set = (f, value, ext) => {
    const t = f['tier-02-semantic/color-scheme/color-scheme.light.json'].semantic.color.interaction.hover['@'];
    t.$value = value;
    if (ext) t.$extensions = { ...t.$extensions, ...ext };
  };
  let r = run((f) => set(f, composedColor('primitive.color.neutral.1000', 1.4)));
  ok(hit(r, 'composed-color', /alpha must be 0-1/), 'alpha out of range fails');
  r = run((f) => set(f, composedColor('primitive.color.neutral.nope', 0.08)));
  ok(hit(r, 'composed-color', /does not resolve/), 'a dangling base fails');
  r = run((f) => set(f, composedColor('semantic.opacity.hover', 0.08)));
  ok(hit(r, 'composed-color', /is not a colour/), 'a base that is not a colour fails');
  r = run((f) => set(f, '{primitive.color.neutral.1000}', { 'com.figma.expression': { function: 'COMPOSE_COLOR', alpha: 8 } }));
  ok(hit(r, 'composed-color', /retired from the source/), 'the retired COMPOSE_COLOR extension fails');
}

console.log('\nrecipe-integrity');
{
  let r = run((f) => {
    delete f['tier-03-recipe/form-control.json'];
  });
  ok(r.notRun['recipe-integrity'] !== undefined && r.counts['recipe-integrity'] === 0, 'with no recipes the check reports NOT RUN, not a pass');
  r = run((f) => {
    f['tier-03-recipe/typography.json'] = { recipe: { typography: { body: { md: { 'font-size': dim('{semantic.space.md}', 'fontSizes') } } } } };
  });
  ok(hit(r, 'recipe-integrity', /recipe\.typography\.body\.md lacks font-family, line-height/), 'a typography scale missing properties fails');
  r = run((f) => {
    const s = (p) => dim(`{semantic.space.${p}}`, 'fontSizes');
    f['tier-03-recipe/typography.json'] = { recipe: { typography: { body: { md: { 'font-family': s('md'), 'font-size': s('md'), 'line-height': s('md'), bold: { 'font-weight': s('md') } } } } } };
  });
  ok(hit(r, 'recipe-integrity', /recipe\.typography\.body\.md\.bold lacks letter-spacing/), 'a weight variant missing its tracking fails');
}

console.log('\nreal repo');
{
  const cli = join(ROOT, 'libs/al-web-components/styles/scripts/validate-token-tiers.mjs');
  const rep = spawnSync(process.execPath, [cli, '--report'], { encoding: 'utf8' });
  ok(rep.status === 0 && CHECKS.every((c) => rep.stdout.includes(c)), '--report exits 0 and names every check');
  const reg = spawnSync(process.execPath, [cli, '--no-regress'], { encoding: 'utf8' });
  ok(reg.status === 0, `--no-regress passes against the committed baseline${reg.status === 0 ? '' : `\n${reg.stdout}${reg.stderr}`}`);
  const bad = spawnSync(process.execPath, [cli, '--check', 'nope'], { encoding: 'utf8' });
  ok(bad.status === 2, 'an unknown --check is a usage error (exit 2)');
  const map = spawnSync(process.execPath, [join(ROOT, 'libs/al-web-components/styles/scripts/migrate-v3/build-rename-map.mjs'), '--check'], { encoding: 'utf8' });
  ok(map.status === 0, `the rename map is current${map.status === 0 ? '' : `\n${map.stderr}`}`);
  const m = JSON.parse(readFileSync(join(ROOT, '.altitude/token-rename-map.json'), 'utf8'));
  const s = m.summary;
  ok(s.total === Object.keys(m.entries).length && s.total === s.renamed + s.private + s.removed + s.restructured, 'every old name has exactly one status');
  ok(Object.values(m.entries).every((e) => e.status !== 'removed' || e.reason), 'every removal carries a reason');
  ok(Object.values(m.entries).every((e) => e.status !== 'renamed' || /^--al-semantic-/.test(e.new)), 'every rename lands on a public semantic name');
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL === 0 ? 0 : 1);
