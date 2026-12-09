/**
 * altitude-tiers.mjs — the token-tier rules of the v3 architecture as stylelint
 * rules (TOK-12, #99; .altitude/TOKEN-ARCHITECTURE.md).
 *
 *   altitude/primitive-ref      a var() read of --al-primitive-*. Primitives are
 *                               emitted so a theme can write them, never read
 *                               by component or app CSS: alias a semantic token.
 *   altitude/recipe-ref         a var() read of --al-recipe-* outside the
 *                               generated recipe mixins. Recipes are assignable,
 *                               never readable: wear one with its mixin.
 *   altitude/legacy-token       a v2 name (.altitude/token-rename-map.json), read
 *                               OR written. Components read v3 names, so writing
 *                               a v2 name no longer reaches them either.
 *   altitude/unknown-component-hook  a --al-component-* name, read or set, that
 *                               the build does not generate
 *                               (.altitude/component-tokens.json): a typo or a
 *                               hook that was renamed does nothing at all.
 *   altitude/legacy-typography  the `restructured` v2 names (typography
 *                               shorthands). Split out so it can stay a warning
 *                               until the typography recipe (#106) gives every
 *                               reader somewhere to go.
 *
 * The escape hatch is stylelint's own, with a reason:
 *   /* stylelint-disable-next-line altitude/primitive-ref -- <why> *\/
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import stylelint from 'stylelint';

const {
  createPlugin,
  utils: { report, ruleMessages },
} = stylelint;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NAME = /--al-[a-z0-9-]+/g;
const READ = /var\(\s*(--al-[a-z0-9-]+)/g;

let hooks;
function generatedHooks() {
  if (hooks) return hooks;
  const file = path.join(ROOT, '.altitude/component-tokens.json');
  hooks = new Set();
  if (fs.existsSync(file)) {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    // The base library's hooks and every brand layer's (same tags, own parts).
    for (const set of [m.components, ...Object.values(m.brandLayers ?? {}).map((b) => b.components)]) {
      for (const c of Object.values(set)) for (const h of c.hooks) hooks.add(h.name);
    }
  }
  return hooks;
}

let legacy;
function legacyNames() {
  if (legacy) return legacy;
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, '.altitude/token-rename-map.json'), 'utf8'));
  legacy = new Map(Object.entries(map.entries));
  return legacy;
}

const css = (p) => `--al-${p.split('.').filter((s) => s !== '@').join('-')}`;
function hint(entry) {
  if (entry.new) return `use ${entry.new}`;
  if (entry.status === 'private' && entry.path) return `${css(entry.path)} is a primitive; read the semantic token for its role`;
  if (entry.use) return `use ${entry.use}`;
  return entry.reason ?? entry.status;
}

/** Every custom property a declaration reads (in its value) or writes (as its property). */
function* names(decl, { reads }) {
  if (!reads && decl.prop.startsWith('--al-')) yield { name: decl.prop, index: 0, endIndex: decl.prop.length };
  const re = reads ? READ : NAME;
  re.lastIndex = 0;
  const offset = decl.prop.length + (decl.raws.between?.length ?? 1);
  for (const m of decl.value.matchAll(re)) {
    const name = m[1] ?? m[0];
    const index = offset + m.index + m[0].indexOf(name);
    yield { name, index, endIndex: index + name.length };
  }
}

function rule(ruleName, messages, check, { reads }) {
  const fn = (primary, options = {}) => (root, result) => {
    if (!primary) return;
    const file = root.source?.input.file ?? '';
    if ((options.allowFiles ?? []).some((p) => new RegExp(p).test(file))) return;
    root.walkDecls((decl) => {
      for (const n of names(decl, { reads })) {
        const message = check(n.name);
        if (message) report({ ruleName, result, node: decl, index: n.index, endIndex: n.endIndex, message: messages.rejected(n.name, message) });
      }
    });
  };
  fn.ruleName = ruleName;
  fn.messages = messages;
  return createPlugin(ruleName, fn);
}

const msg = (ruleName) => ruleMessages(ruleName, { rejected: (name, why) => `${name}: ${why}` });

export default [
  rule('altitude/primitive-ref', msg('altitude/primitive-ref'), (n) => (n.startsWith('--al-primitive-') ? 'primitives are never read; alias a semantic token' : null), { reads: true }),
  rule('altitude/recipe-ref', msg('altitude/recipe-ref'), (n) => (n.startsWith('--al-recipe-') ? 'recipes are assignable, never readable; @include the recipe mixin' : null), { reads: true }),
  rule(
    'altitude/legacy-token',
    msg('altitude/legacy-token'),
    (n) => {
      const e = legacyNames().get(n);
      return e && e.status !== 'restructured' ? `v2 name (${e.status}); ${hint(e)}` : null;
    },
    { reads: false },
  ),
  rule(
    'altitude/unknown-component-hook',
    msg('altitude/unknown-component-hook'),
    (n) => (n.startsWith('--al-component-') && !generatedHooks().has(n) ? 'no component generates this hook (.altitude/component-tokens.json); check the name' : null),
    { reads: false },
  ),
  rule(
    'altitude/legacy-typography',
    msg('altitude/legacy-typography'),
    (n) => {
      const e = legacyNames().get(n);
      return e?.status === 'restructured' ? `v2 typography shorthand; ${hint(e)}` : null;
    },
    { reads: false },
  ),
];
