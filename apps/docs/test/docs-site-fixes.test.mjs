/**
 * Regression tests for seven docs-site defects confirmed in the 2026-11-30
 * review of the 2026-11-29 parity sweep. Each block fails on the code before
 * its fix and passes after.
 *
 * Offline, no build, no browser: it imports the site's build-time modules the
 * way Astro does. Run from anywhere inside the repo, on Node 22 (repoRoot()
 * walks up from the working directory):
 *
 *   pnpm --filter al-app-docs test
 *   node --test apps/docs/test/docs-site-fixes.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '..');
const REPO = path.resolve(APP, '..', '..');
process.chdir(APP);

const { COMPONENTS, isPublicMember } = await import('../src/lib/registry.mjs');
const { CONTEXTS } = await import('../src/lib/context.mjs');
const { parityFor, publicNote } = await import('../src/lib/parity.mjs');
const { patternsFor, patternsFrom, stageMarkup, forProject } = await import('../src/lib/patterns.mjs');
const { patternLine, patternMarkdown } = await import('../src/lib/markdown.mjs');
const { A11Y_REPORT, documentedTotals } = await import('../src/lib/a11y.mjs');
const stageGlyphs = await import('../src/lib/stage-glyphs.mjs');
const { exampleFor } = await import('../src/lib/examples.mjs');

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(REPO, rel), 'utf8'));
const DS_PROJECTS = readJson('.altitude/ds-projects.json');
const SKILL_NAMES = Object.values(DS_PROJECTS.projects)
  .map((project) => project?.prompts?.skillName)
  .filter(Boolean);
const altitude = CONTEXTS.find((context) => context.project.isDefault) ?? CONTEXTS[0];

/* --------------------------------------------- parity-note-skill-name-leak */

test('publicNote drops a parenthetical that names an internal skill', () => {
  const names = ['altitude-figma-sync'];
  assert.equal(
    publicNote('Known missing in Figma (altitude-figma-sync MISSING_IN_FIGMA) — needs a bespoke build.', names),
    'Known missing in Figma — needs a bespoke build.',
  );
  assert.equal(
    publicNote('Owns no pixels; a set would duplicate three components (altitude-figma-sync: NOT_COMPONENTS).', names),
    'Owns no pixels; a set would duplicate three components.',
  );
  assert.equal(publicNote('Mapped by hand (see the set).', names), 'Mapped by hand (see the set).');
  assert.equal(publicNote(null, names), null);
});

test('no published parity row carries a skill name in its note', () => {
  assert.ok(SKILL_NAMES.length > 0, 'ds-projects.json names at least one skill');
  const leaks = [];
  for (const component of COMPONENTS) {
    for (const row of parityFor(component.tag)) {
      for (const name of SKILL_NAMES) {
        if (String(row.note ?? '').includes(name)) leaks.push(`${row.project}/${component.tag}: ${row.note}`);
      }
    }
  }
  assert.deepEqual(leaks, []);
});

/* ------------------------------------------- docs-stage-icons-unregistered */

/** The glyph names the package root bundle registers: a static walk of components/bundle.ts. */
function rootBundleGlyphs() {
  const lib = path.join(REPO, 'libs', 'al-web-components');
  const seen = new Set();
  const names = new Set();
  const resolve = (from, spec) => {
    if (!spec.startsWith('.')) return null;
    const base = path.resolve(path.dirname(from), spec);
    for (const candidate of [base, `${base}.ts`, path.join(base, 'index.ts')]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile() && candidate.endsWith('.ts')) return candidate;
    }
    return null;
  };
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(/(?:import|export)\s+(?:[\s\S]*?\sfrom\s*)?['"]([^'"]+)['"]/g)) {
      if (/^\s*(?:import|export)\s+type\s/.test(match[0])) continue;
      const next = resolve(file, match[1]);
      if (next) walk(next);
    }
    for (const match of source.matchAll(/registerIcons\s*\(\s*\{([\s\S]*?)\}\s*\)/g)) {
      for (const part of match[1].split(',')) {
        const text = part.trim();
        const key = text.match(/^['"]([^'"]+)['"]\s*:/)?.[1] ?? text.match(/^([A-Za-z_$][\w$]*)\s*(?::|$)/)?.[1];
        if (key) names.add(key);
      }
    }
  };
  walk(path.join(lib, 'components', 'bundle.ts'));
  return names;
}

test('glyph import parsing reads export names and maps them to kebab names', () => {
  const map = stageGlyphs.glyphExportMap(
    "export { default as bell } from './phosphor/bell';\nexport { default as packageIcon } from './phosphor/package';\n",
  );
  assert.equal(map.get('bell'), 'bell');
  assert.equal(map.get('packageIcon'), 'package');
  assert.deepEqual(
    stageGlyphs.glyphImportsIn("import { bell, packageIcon as pkg } from '../components/icon/glyphs';\nimport { x } from './other';"),
    ['bell', 'packageIcon'],
  );
});

test('every <al-icon name> on a pattern or component stage is registered by the docs runtime', async () => {
  const { code, names } = await stageGlyphs.buildStageGlyphs();
  const registered = new Set([...rootBundleGlyphs(), ...names]);
  // The glyphs the review found blank, named explicitly.
  for (const name of ['bell', 'squares-four', 'truck', 'warehouse', 'wallet', 'house', 'cloud-arrow-up', 'package', 'clock-counter-clockwise', 'credit-card']) {
    assert.ok(registered.has(name), `${name} is registered`);
  }
  const { patterns } = await patternsFor(altitude);
  const blank = new Set();
  for (const pattern of patterns) {
    for (const story of pattern.stories) {
      for (const match of String(story.html).matchAll(/<al-icon\b[^>]*\bname="([^"]+)"/g)) {
        if (!registered.has(match[1])) blank.add(`${pattern.slug}: ${match[1]}`);
      }
    }
  }
  for (const component of altitude.registry.components) {
    const example = await exampleFor(component);
    if (!example?.ok) continue;
    for (const match of String(example.html).matchAll(/<al-icon\b[^>]*\bname="([^"]+)"/g)) {
      if (!registered.has(match[1])) blank.add(`${component.tag}: ${match[1]}`);
    }
  }
  assert.deepEqual([...blank], []);
  assert.match(code, /registerIcons\(/);
});

test('LiveRuntime imports the stage-glyph module that astro.config serves', () => {
  const runtime = fs.readFileSync(path.join(APP, 'src', 'components', 'LiveRuntime.astro'), 'utf8');
  const config = fs.readFileSync(path.join(APP, 'astro.config.mjs'), 'utf8');
  assert.ok(runtime.includes(`import '${stageGlyphs.STAGE_GLYPHS_ID}'`), 'LiveRuntime imports the module');
  assert.match(config, /plugins:\s*\[[^\]]*\bstageGlyphs\(\)/);
});

/* ------------------------------------------ pattern-eval-failure-swallowed */

test('a pattern whose module does not evaluate is reported, not published empty', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-pattern-fixture-'));
  try {
    fs.mkdirSync(path.join(root, 'patterns'));
    const head = "import { html } from 'lit';\nimport { bell, gear } from '../components/icon/glyphs';\nimport { registerIcons } from '../components/icon/registry';\n";
    const body = (title) =>
      `const meta = {\n  title: 'Patterns/${title}',\n};\nexport default meta;\nexport const Default = {\n  render: () => html\`<al-layout gap="md"><al-icon name="bell"></al-icon></al-layout>\`,\n};\n`;
    fs.writeFileSync(path.join(root, 'patterns', 'healthy.stories.ts'), `${head}registerIcons({ bell, gear });\n${body('Fixture Healthy')}`);
    fs.writeFileSync(path.join(root, 'patterns', 'glyph-map.stories.ts'), `${head}const GLYPHS = { bell, gear };\nregisterIcons(GLYPHS);\n${body('Fixture Glyph Map')}`);
    fs.writeFileSync(path.join(root, 'patterns', 'no-story.stories.ts'), "const meta = {\n  title: 'Patterns/Fixture No Story',\n};\nexport default meta;\n");

    const { patterns } = await patternsFrom([root], altitude);
    const bySlug = Object.fromEntries(patterns.map((pattern) => [pattern.slug, pattern]));

    assert.equal(bySlug.healthy.ok, true);
    assert.equal(bySlug.healthy.reason, null);

    for (const slug of ['glyph-map', 'no-story']) {
      const pattern = bySlug[slug];
      assert.equal(pattern.ok, false, `${slug} is not ok`);
      assert.ok(pattern.reason, `${slug} carries a reason`);
      assert.ok(patternLine(pattern, altitude).includes(pattern.reason), `${slug}: llms/index line names the reason`);
      assert.ok(patternMarkdown(pattern, altitude).includes(pattern.reason), `${slug}: .md twin names the reason`);
    }
    assert.match(bySlug['glyph-map'].reason, /bell is not defined/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('the coverage gate fails on a pattern-level reason', () => {
  const gate = fs.readFileSync(path.join(APP, 'scripts', 'check-docs-coverage.mjs'), 'utf8');
  assert.match(gate, /if \(pattern\.reason\)[\s\S]{0,200}failures\.push/);
});

/* --------------------------------------- southleft-pattern-instructs-altitude-css */

test("a pattern's page shell names the bundle of the site it is published on", async () => {
  assert.equal(forProject('then `project/<id>.css`', { project: { id: 'southleft' } }), 'then `project/southleft.css`');
  for (const context of CONTEXTS) {
    const { patterns } = await patternsFor(context);
    for (const pattern of patterns) {
      const text = [pattern.description, ...pattern.stories.map((story) => story.description)].join('\n');
      const md = patternMarkdown(pattern, context);
      for (const other of CONTEXTS.filter((c) => c.project.id !== context.project.id)) {
        const wrong = `project/${other.project.id}.css`;
        assert.ok(!text.includes(wrong), `${context.project.id}/${pattern.slug} names ${wrong}`);
        assert.ok(!md.includes(wrong), `${context.project.id}/${pattern.slug}.md names ${wrong}`);
      }
      assert.ok(!text.includes('project/<id>.css'), `${context.project.id}/${pattern.slug}: placeholder resolved`);
    }
  }
});

/* ------------------------------------------------- pattern-stage-nested-main */

test('the live stage carries no <main> or h1; the copyable markup is unchanged', async () => {
  assert.equal(
    stageMarkup('<main class="x"><al-heading tagName="h1" variant="lg">T</al-heading><h1>U</h1></main><main-ish></main-ish>'),
    '<div data-pattern-main class="x"><al-heading tagName="h2" variant="lg">T</al-heading><h2>U</h2></div><main-ish></main-ish>',
  );
  const { patterns } = await patternsFor(altitude);
  const withMain = patterns.flatMap((pattern) => pattern.stories).filter((story) => story.ok && /<main[\s>]/.test(story.html));
  assert.ok(withMain.length > 0, 'at least one pattern renders a page with <main>');
  for (const story of withMain) {
    assert.ok(!/<main[\s>]/.test(story.stageHtml), `${story.name}: stage has no <main>`);
    assert.ok(!/tagName="h1"|<h1[\s>]/.test(story.stageHtml), `${story.name}: stage has no h1`);
  }
  const page = fs.readFileSync(path.join(APP, 'src', 'components', 'pages', 'PatternDetailPage.astro'), 'utf8');
  assert.match(page, /set:html=\{story\.stageHtml/);
  assert.match(page, /<pre data-al-color-scheme="dark" class="code">\{story\.html\}<\/pre>/);
});

/* --------------------------------------- a11y-totals-include-wip-announcement */

test('documentedTotals counts only documented components', () => {
  const components = {
    a: { storyCount: 3, errored: [], clean: true, violations: [], contrastViolations: [] },
    b: { storyCount: 2, errored: ['x'], clean: false, violations: [{}], contrastViolations: [{}, {}] },
    wip: { storyCount: 8, errored: [], clean: true, violations: [], contrastViolations: [] },
  };
  const { totals, undocumented } = documentedTotals(components, new Set(['a', 'b']), { unattributedStories: 1 });
  assert.deepEqual(totals, {
    stories: 5,
    storiesErrored: 1,
    componentsMeasured: 2,
    componentsClean: 1,
    structuralViolations: 1,
    contrastViolations: 2,
    unattributedStories: 1,
  });
  assert.deepEqual(undocumented, ['wip']);
});

test('the published a11y totals never count a component this site does not document', () => {
  if (!A11Y_REPORT.available) return;
  const report = readJson('.altitude/a11y/report.json');
  const documented = new Set(COMPONENTS.map((component) => component.slug));
  const measuredDocumented = Object.keys(report.components).filter((slug) => documented.has(slug));
  assert.equal(A11Y_REPORT.totals.componentsMeasured, measuredDocumented.length);
  assert.ok(A11Y_REPORT.undocumented.every((slug) => !documented.has(slug)));
});

/* --------------------------------------- public-methods-hidden-by-privacy-filter */

test('methods the CEM marks privacy "public" are documented', () => {
  assert.equal(isPublicMember({ privacy: 'public' }), true);
  assert.equal(isPublicMember({}), true);
  assert.equal(isPublicMember({ privacy: 'private' }), false);
  assert.equal(isPublicMember({ privacy: 'protected' }), false);

  const cem = readJson('libs/al-web-components/custom-elements.json');
  const missing = [];
  for (const module of cem.modules) {
    for (const declaration of module.declarations ?? []) {
      if (!declaration.tagName) continue;
      const component = COMPONENTS.find((c) => c.tag === declaration.tagName);
      if (!component) continue;
      for (const member of declaration.members ?? []) {
        if (member.kind !== 'method' || member.privacy !== 'public' || member.static) continue;
        if (!component.methods.some((m) => m.name === member.name)) missing.push(`${declaration.tagName}.${member.name}()`);
      }
    }
  }
  assert.deepEqual(missing, []);
  const dialog = COMPONENTS.find((c) => c.tag === 'al-dialog');
  assert.deepEqual(dialog.methods.map((m) => m.name).sort(), ['close', 'open']);
});
