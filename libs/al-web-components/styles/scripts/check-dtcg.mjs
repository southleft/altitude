#!/usr/bin/env node
/**
 * check-dtcg — the token source and the generated resolvers conform to the
 * DTCG 2025.10 modules (lore decision/dtcg-resolver-is-generated).
 *
 * Validates, against the official schemas vendored in `scripts/schemas/`:
 *   1. every v3 source file (`tier-01-primitive/`, `tier-02-semantic/`,
 *      `tier-03-recipe/`) against the Format schema;
 *   2. each `styles/resolver/<project>.resolver.json` against the
 *      Resolver schema;
 *   3. every source file a resolver references against the Format schema.
 *
 * ONE DOCUMENTED EXCEPTION, CLOSED (as Mortar's ADR 0007 §6). The Format has no
 * type for a font style or a text decoration, so those primitives are
 * `$type: "string"`, allowed only in VENDOR_FAMILIES. They sit inline in their
 * family's file (typography.json, effects.json), in the source and in the
 * generated resolver sources alike, and are stripped before validation and
 * counted. A vendor-typed token outside the closed list fails, so a new family
 * is a decision, not a drift.
 *
 * The source is the three v3 tiers; there is no other root (the v2 roots were
 * deleted 2026-12-07). Needs `build:tokens` for 2 and 3.
 *
 *   node libs/al-web-components/styles/scripts/check-dtcg.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const DTCG = join(ROOT, 'libs/al-web-components/styles/tokens');
const RESOLVER_DIR = join(ROOT, 'libs/al-web-components/styles/resolver');
const V3_ROOTS = ['tier-01-primitive', 'tier-02-semantic', 'tier-03-recipe'];
const VENDOR_TYPES = new Set(['string']);
const VENDOR_FAMILIES = [
  'primitive.typography.font-style',
  'primitive.typography.text-decoration',
  // CSS gradient keywords (Mortar's $type string): the type names the function, shape and extent a radial's geometry.
  ...['type', 'shape', 'extent'].flatMap((k) => [`primitive.effect.gradient.${k}`, `semantic.effect.gradient.${k}`, `recipe.surface.background.gradient.${k}`]),
];

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const walkFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walkFiles(join(dir, e.name)) : e.name.endsWith('.json') ? [join(dir, e.name)] : []);
const rel = (file) => relative(ROOT, file);

// draft-07 schemas; `format` keywords are annotations here (no ajv-formats).
const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: false });
const formatSchema = readJson(join(ROOT, 'scripts/schemas/dtcg-2025.10-format.json'));
const resolverSchema = readJson(join(ROOT, 'scripts/schemas/dtcg-2025.10-resolver.json'));
const validateFormat = ajv.compile(formatSchema);
const validateResolver = new Ajv({ allErrors: true, strict: false, validateFormats: false }).compile(resolverSchema);

const failures = [];
const fail = (file, msg) => failures.push(`${rel(file)}: ${msg}`);
const explain = (errors) => errors.slice(0, 3).map((e) => `${e.instancePath || '/'} ${e.message}`).join('; ');

/** Remove vendor-typed tokens (in place), failing any outside VENDOR_FAMILIES. Returns the count removed. */
function stripVendor(node, file, segs = [], inherited) {
  let n = 0;
  const type = node.$type ?? inherited;
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith('$') || !v || typeof v !== 'object') continue;
    const at = [...segs, k];
    const childType = v.$type ?? type;
    if ('$value' in v && VENDOR_TYPES.has(childType)) {
      const p = at.join('.');
      if (!VENDOR_FAMILIES.some((f) => p === f || p.startsWith(`${f}.`))) fail(file, `${p}: vendor $type "${childType}" outside the closed list (${VENDOR_FAMILIES.join(', ')})`);
      delete node[k];
      n += 1;
    } else if (!('$value' in v)) n += stripVendor(v, file, at, childType);
  }
  return n;
}

// 1. the source
let sourceFiles = 0;
let vendorTokens = 0;
for (const root of V3_ROOTS) {
  for (const file of walkFiles(join(DTCG, root))) {
    const doc = readJson(file);
    vendorTokens += stripVendor(doc, file);
    sourceFiles += 1;
    if (!validateFormat(doc)) fail(file, explain(validateFormat.errors));
  }
}

// 2 + 3. the generated resolvers and every source they reference
let resolvers = 0;
let referenced = 0;
if (!existsSync(RESOLVER_DIR)) {
  failures.push(`${rel(RESOLVER_DIR)} is missing; run pnpm --filter @southleft/al-web-components build:tokens`);
} else {
  for (const docFile of readdirSync(RESOLVER_DIR).filter((f) => f.endsWith('.resolver.json')).map((f) => join(RESOLVER_DIR, f))) {
    resolvers += 1;
    const doc = readJson(docFile);
    if (!validateResolver(doc)) fail(docFile, explain(validateResolver.errors));
    const refs = new Set();
    const collect = (sources) => { for (const s of sources ?? []) if (s.$ref) refs.add(s.$ref); };
    for (const set of Object.values(doc.sets ?? {})) collect(set.sources);
    for (const mod of Object.values(doc.modifiers ?? {})) for (const c of Object.values(mod.contexts ?? {})) collect(c);
    for (const ref of refs) {
      const file = join(dirname(docFile), ref);
      if (!existsSync(file)) { fail(docFile, `$ref ${ref} does not exist`); continue; }
      referenced += 1;
      const src = readJson(file);
      stripVendor(src, file);
      if (!validateFormat(src)) fail(file, explain(validateFormat.errors));
    }
  }
}

console.log(`check:dtcg: ${sourceFiles} source file(s), ${vendorTokens} vendor-typed token(s) in the closed list; ${resolvers} resolver(s), ${referenced} referenced source(s)`);
if (failures.length) {
  console.error(`check:dtcg: FAIL — ${failures.length} problem(s)`);
  for (const f of failures.slice(0, 40)) console.error(`  ${f}`);
  process.exit(1);
}
console.log('check:dtcg: PASS — the source and the resolvers are DTCG 2025.10-valid');
