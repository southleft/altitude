#!/usr/bin/env node
/**
 * Self-test for libs/al-web-components/styles/scripts/migrate-v3/legacy.mjs (TOK-05, #92): the legacy
 * coverage verdict behind check:token-legacy and the rewrite behind
 * codemod-token-rename. Plain node, no dependencies.
 *
 * Run: node scripts/__tests__/token-legacy.test.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coverage, declaredNames, rewriteText } from '../../libs/al-web-components/styles/scripts/migrate-v3/legacy.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
let PASS = 0;
let FAIL = 0;
function ok(cond, label) {
  if (cond) PASS += 1;
  else FAIL += 1;
  console.log(`  ${cond ? 'ok' : 'NOT OK'} - ${label}`);
}

const map = {
  entries: {
    '--al-theme-space': { status: 'renamed', new: '--al-semantic-space' },
    '--al-theme-space-md': { status: 'renamed', new: '--al-semantic-space-md' },
    '--al-color-primary-500': { status: 'private', path: 'primitive.color.brand.primary.500' },
    '--al-theme-typography-body-md': { status: 'restructured', use: '@include al-recipe-typography-body-md;' },
    '--al-theme-color-inverse-100': { status: 'removed', reason: 'no readers' },
    '--al-theme-border-radius-role-action': { status: 'renamed', new: '--al-semantic-border-radius-action' },
  },
};
const css = (...names) => `:root {\n${names.map((n) => `  ${n}: 1px;`).join('\n')}\n}`;
const axes = { axes: { shape: { rules: [{ declarations: { '--al-theme-border-radius-role-action': 'x' } }], tokens: {} } } };

console.log('\ncoverage');
{
  const all = ['--al-theme-space', '--al-theme-space-md', '--al-color-primary-500', '--al-theme-typography-body-md'];
  let r = coverage({ renameMap: map, declared: declaredNames({ projectCss: { a: css(...all), b: css(...all) }, axes }) });
  ok(r.missing.length === 0 && r.kept === 5 && r.gone === 1, 'every kept name declared in every project, removed name gone');
  r = coverage({ renameMap: map, declared: declaredNames({ projectCss: { a: css(...all), b: css(...all.slice(1)) }, axes }) });
  ok(r.missing.length === 1 && r.missing[0].name === '--al-theme-space' && r.missing[0].declaredIn[0] === 'a', 'a name lost from one project is missing, and says where it survives');
  r = coverage({ renameMap: map, declared: declaredNames({ projectCss: { a: css(...all, '--al-theme-color-inverse-100'), b: css(...all) }, axes }) });
  ok(r.pending.includes('--al-theme-color-inverse-100') && r.missing.length === 0, 'a removal still declared is pending, not a failure');
  r = coverage({ renameMap: map, declared: declaredNames({ projectCss: { a: css(...all), b: css(...all) }, axes: { axes: {} } }) });
  ok(r.missing.some((m) => m.name === '--al-theme-border-radius-role-action'), 'an axis role token that no axis rule declares any more is missing');
}

console.log('\nrewrite');
{
  const src = `.a { gap: var(--al-theme-space-md); margin: var(--al-theme-space); color: var(--al-color-primary-500); }\n.b { font: var(--al-theme-typography-body-md); }`;
  const r = rewriteText(src, map);
  ok(r.text.includes('var(--al-semantic-space-md)') && r.text.includes('var(--al-semantic-space)'), 'renamed names are rewritten');
  ok(!r.text.includes('--al-semantic-space-md-md') && !/--al-semantic-space\)-md/.test(r.text), 'a shorter name never rewrites a longer one');
  ok(r.text.includes('var(--al-color-primary-500)'), 'a private primitive is left alone');
  ok(r.manual.map((m) => m.status).sort().join() === 'private,restructured', 'private and restructured names are reported for a human');
  const twice = rewriteText(r.text, map);
  ok(twice.replaced.length === 0, 'the rewrite is idempotent');
}

console.log('\ncodemod CLI');
{
  const dir = mkdtempSync(join(tmpdir(), 'al-codemod-'));
  const file = join(dir, 'x.scss');
  writeFileSync(file, '.x { padding: var(--al-theme-space-md); }\n');
  const cli = join(ROOT, 'libs/al-web-components/styles/scripts/migrate-v3/codemod-token-rename.mjs');
  const dry = spawnSync(process.execPath, [cli, '--root', dir], { encoding: 'utf8' });
  ok(dry.status === 0 && readFileSync(file, 'utf8').includes('--al-theme-space-md'), 'a dry run changes nothing');
  const wet = spawnSync(process.execPath, [cli, '--root', dir, '--write'], { encoding: 'utf8' });
  ok(wet.status === 0 && readFileSync(file, 'utf8').includes('var(--al-semantic-space-md)'), '--write applies the rename');
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${PASS} passed, ${FAIL} failed`);
process.exit(FAIL === 0 ? 0 : 1);
