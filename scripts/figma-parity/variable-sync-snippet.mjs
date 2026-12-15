/**
 * variable-sync-snippet.mjs — render the figma_execute code that APPLIES a
 * variable sync plan (scripts/figma-parity/build-variable-sync-plan.mjs), and
 * the read-only inventory snippet that dumps the live state the plan is
 * diffed against.
 *
 * The apply snippet is ONE async function body for `figma_execute` (top-level
 * `await` and `return` are allowed there). It is idempotent: a second run
 * after a write reports zero changes, which is how an apply is verified. It
 * deletes nothing — not a style, not a mode, not a variable — with ONE
 * opt-in exception: a write with OPTS.deleteFigmaOnly deletes a Figma-only
 * variable on the plan's reviewed allowlist once a full scan proves nothing
 * binds it (step 6).
 *
 *   1. GUARD — positive: the open file must BE the plan's file key AND name.
 *      Throws otherwise, in dry-run too (a diff against the wrong file is a
 *      confident wrong answer).
 *   2. COLLECTIONS — positive too: every collection the snippet places, writes,
 *      verifies or deletes a variable in must be exactly ONE local collection.
 *      A name is only a label (Figma lets two local collections carry one), so
 *      each planned name is resolved ONCE to a collection id, and every later
 *      step matches variables by variableCollectionId, never by name. A planned
 *      name that no local collection carries, or that two or more carry, THROWS
 *      (REFUSING … NOT APPLIED) before a variable is read — in a dry run too.
 *      A resolved collection must have exactly the plan's mode names, or
 *      nothing is created in it. Every planned variable is resolved IN ITS
 *      PLANNED COLLECTION ID: a same-named variable elsewhere is a named
 *      placement-mismatch and is never written.
 *   2b. RENAME — a planned variable missing under its name but present under
 *      a `renameFrom` name in its planned collection is renamed in place (same
 *      id, bindings kept). Never onto an existing name or across collections.
 *   3. CREATE — a planned variable that is missing and `createIfMissing` is
 *      created in its planned collection, but only when the live file agrees
 *      about placement: the live variable sharing the longest name prefix
 *      must sit in that same collection. A disagreement is a named miss.
 *   4. VALUES — set on every variable the run created (literals, then aliases
 *      resolved BY NAME, so aliases between new variables work). For existing
 *      variables the value is only COMPARED (valueDrift) unless fixValues.
 *   5. METADATA — codeSyntax.WEB, scopes (including the empty list: hidden
 *      from every picker), description, hiddenFromPublishing.
 *   6. STYLES — effect styles renamed from their legacy name to the planned
 *      one (never onto an existing name), text styles with no CSS renamed to
 *      their `_`-prefixed hidden name, descriptions set.
 *   7. FIGMA-ONLY — every allowlisted variable with no code token is reported
 *      with what binds it (aliases and styles always; every node with
 *      OPTS.scanNodes) and its nearest planned variable. With
 *      OPTS.deleteFigmaOnly on a write: rebind, record, re-scan, delete only
 *      when unbound. Live-only variables NOT on the allowlist are a named miss.
 *   8. VERIFY — after a write, the file is RE-READ: every planned collection
 *      must still be the one local collection id it resolved to, and every
 *      planned variable is found afresh by name in that collection id and must
 *      be the very variable this run wrote (its id), with every property it
 *      wrote; every Figma-only deletion is checked by variable id.
 *
 * Changing this file changes what lands in Figma: run
 * `node scripts/__tests__/variable-sync-plan.test.mjs`, which executes the
 * rendered snippet against a fake Plugin API (dry run, write, idempotent
 * re-run, wrong-file refusal, duplicate/missing collection refusal).
 */

/**
 * FNV-1a 32-bit over UTF-16 code units — the SAME function runs inside the
 * plugin sandbox (no crypto there), so a description can be compared by hash
 * without shipping every description back out of Figma.
 */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Source of fnv1a for embedding in a snippet (kept textually identical to the export above). */
const FNV_SOURCE = `function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}`;

/**
 * The plan, packed for embedding. Strings that repeat are stored once in an
 * index table (collections C, scope sets S, description texts D) and each
 * variable is a positional tuple:
 *   v: [name, C index, resolvedType, web, S index, D index, values, flags, note]
 *        web     string = set codeSyntax.WEB; null = remove it
 *        values  { <Figma mode name>: literal | { alias: <target Figma name> } } or 0 (value not synced)
 *        flags   1 = create if missing, 2 = hiddenFromPublishing
 *        note    the description's code line when it is not "CSS: <web>" (Sass / not emitted), else 0
 *   x: { <alias target this pack does not plan>: C index of its planned collection }
 *   e: [name, [legacyNames], D index, code line]
 *   t: [name, 'd' | 'h', hiddenName | 0, D index, code line | 0]
 * `only` limits a PART to some collections: live-only variables are then
 * reported for those collections alone, so parts can be applied one by one.
 *
 * @param {object} plan
 * @param {{ collections?: string[]|null, includeStyles?: boolean, fullDescription: Function }} opts
 */
export function packPlan(plan, { collections = null, includeStyles = true, fullDescription }) {
  const table = () => {
    const list = [];
    const at = new Map();
    return {
      list,
      id(x) {
        const k = JSON.stringify(x);
        if (!at.has(k)) {
          at.set(k, list.length);
          list.push(x);
        }
        return at.get(k);
      },
    };
  };
  const C = table();
  const S = table();
  const D = table();
  const keep = (v) => !collections || collections.includes(v.collection);
  const v = plan.variables.filter(keep).map((x) => {
    const base = x.description ? plan.descriptions[x.description] : null;
    return [
      x.name,
      C.id(x.collection),
      x.resolvedType,
      x.codeSyntax.WEB,
      S.id(x.scopes),
      base ? D.id(base) : -1,
      x.valueSync === true ? x.values : 0,
      (x.createIfMissing ? 1 : 0) | (x.hiddenFromPublishing === true ? 2 : 0) | (x.placedByPath ? 4 : 0),
      x.codeNote ?? 0,
      x.renameFrom?.length ? x.renameFrom : 0,
    ];
  });
  // Alias targets this pack does not plan itself (a Theme part aliases the
  // primitives an earlier part planned): name -> C index of their planned
  // collection, so the snippet resolves each one by name IN THAT COLLECTION'S
  // ID, never by name alone. Empty for the whole plan (every target is in v).
  const inPack = new Set(v.map((row) => row[0]));
  const collOfPlanned = new Map(plan.variables.map((pv) => [pv.name, pv.collection]));
  const x = {};
  for (const pv of plan.variables.filter(keep)) {
    if (pv.valueSync !== true) continue;
    for (const val of Object.values(pv.values)) {
      if (val && typeof val === 'object' && 'alias' in val && !inPack.has(val.alias) && collOfPlanned.has(val.alias)) x[val.alias] = C.id(collOfPlanned.get(val.alias));
    }
  }
  const baseOf = (s) => (s.description ? D.id(plan.descriptions[s.description]) : -1);
  const codeOf = (s, kind) => {
    const full = fullDescription(plan, s, kind) ?? '';
    const base = s.description ? plan.descriptions[s.description] : '';
    return full.startsWith(base) ? full.slice(base.length).replace(/^\n/, '') : full;
  };
  const e = includeStyles ? plan.styles.effect.map((s) => [s.name, s.renameFrom, baseOf(s), codeOf(s, 'effect')]) : [];
  const t = includeStyles
    ? plan.styles.text.map((s) => (s.action === 'hide' ? [s.name, 'h', s.hiddenName, -1, 0] : [s.name, 'd', 0, baseOf(s), codeOf(s, 'text')]))
    : [];
  // Figma-only allowlist entries for the collections this snippet covers:
  // [name, C index, family prefix].
  const fo = (plan.figmaOnly?.variables ?? []).filter((f) => !collections || collections.includes(f.collection)).map((f) => [f.name, C.id(f.collection), f.family]);
  const used = new Set(C.list);
  const colls = Object.fromEntries(plan.layout.collections.filter((c) => used.has(c.name)).map((c) => [c.name, c.modes]));
  const xs = Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]]));
  return { key: plan.figma.fileKey, name: plan.figma.fileName, only: collections, colls, C: C.list, S: S.list, D: D.list, v, x: xs, e, t, fo };
}

/**
 * @param {object} plan the full plan from buildPlan()
 * @param {{ dryRun?: boolean, fixValues?: boolean, collections?: string[]|null, includeStyles?: boolean, fullDescription: Function }} opts
 */
export function renderApplySnippet(plan, {
  dryRun = true,
  fixValues = false,
  scanNodes = false,
  deleteFigmaOnly = false,
  collections = null,
  includeStyles = true,
  fullDescription,
}) {
  const packed = packPlan(plan, { collections, includeStyles, fullDescription });
  const part = collections ? ` (part: ${collections.join(', ')}${includeStyles ? ' + styles' : ''})` : '';
  return `// Generated by scripts/figma-parity/build-variable-sync-plan.mjs — do not edit.
// figma_execute body: applies the Altitude variable sync plan idempotently${part}.
const OPTS = ${JSON.stringify({ dryRun, fixValues, scanNodes, deleteFigmaOnly })};
const P = ${JSON.stringify(packed)};
${FNV_SOURCE}
${APPLY_BODY}`;
}

/** Read-only dump of the live variables and styles the plan diffs against. */
export function renderInventorySnippet(plan, { includeDescriptions = false } = {}) {
  return `// Generated by scripts/figma-parity/build-variable-sync-plan.mjs — do not edit.
// figma_execute body: READ-ONLY inventory of variables, collections and styles.
const P = ${JSON.stringify({ key: plan.figma.fileKey, name: plan.figma.fileName })};
const INCLUDE_DESCRIPTIONS = ${JSON.stringify(includeDescriptions)};
${FNV_SOURCE}
${INVENTORY_BODY}`;
}

const GUARD = String.raw`
if (figma.fileKey !== P.key || figma.root.name !== P.name) {
  throw new Error('REFUSING: the variable sync plan targets "' + P.name + '" (' + P.key + ') but the Desktop Bridge is on "' +
    figma.root.name + '" (' + figma.fileKey + '). Pin the target with figma_navigate({ url, lock: true }) and re-run.');
}`;

const INVENTORY_BODY = String.raw`${GUARD}
const colls = await figma.variables.getLocalVariableCollectionsAsync();
const vars = await figma.variables.getLocalVariablesAsync();
const pack = (s) => ({ id: s.id, name: s.name, descriptionHash: fnv1a(s.description || ''), ...(INCLUDE_DESCRIPTIONS ? { description: s.description || '' } : {}) });
return {
  format: 'altitude-variable-inventory@1',
  fileKey: figma.fileKey,
  fileName: figma.root.name,
  collections: colls.map((c) => ({ id: c.id, name: c.name, modes: c.modes.map((m) => ({ modeId: m.modeId, name: m.name })), defaultModeId: c.defaultModeId, hiddenFromPublishing: !!c.hiddenFromPublishing })),
  variables: vars.map((v) => ({
    id: v.id, name: v.name, variableCollectionId: v.variableCollectionId, resolvedType: v.resolvedType,
    valuesByMode: v.valuesByMode, scopes: v.scopes, codeSyntax: v.codeSyntax || {}, hiddenFromPublishing: !!v.hiddenFromPublishing,
    descriptionHash: fnv1a(v.description || ''), ...(INCLUDE_DESCRIPTIONS ? { description: v.description || '' } : {}),
  })),
  textStyles: (await figma.getLocalTextStylesAsync()).map(pack),
  effectStyles: (await figma.getLocalEffectStylesAsync()).map(pack),
};`;

const APPLY_BODY = String.raw`${GUARD}
const write = !OPTS.dryRun;
const R = {
  file: { key: figma.fileKey, name: figma.root.name },
  dryRun: OPTS.dryRun, fixValues: OPTS.fixValues,
  counts: {},
  rename: [], create: [], codeSyntax: [], scopes: [], description: [], hidden: [], valueDrift: [], valuesSet: [],
  effectRename: [], effectDescription: [], textHide: [], textDescription: [],
  notInFigma: [], liveOnly: [], misses: [], verify: null,
};
const miss = (kind, name, detail) => R.misses.push({ kind, name, detail });

// COLLECTIONS — POSITIVE, like the file guard. A collection name is only a
// label: Figma lets two local collections carry one (a re-run import, a
// duplicated collection), and a lookup by name silently keeps one of them, so
// the plan's writes, creates, verify and deletes followed whichever twin the
// lookup kept (re-review 2026-11-29). Every collection this snippet touches is
// resolved HERE, once, to exactly ONE local collection, and every later step
// matches a variable by its variableCollectionId. A planned name that no local
// collection carries, or that two or more carry, refuses the run before
// anything is written — in a dry run too (a diff against a guessed collection
// is a confident wrong answer).
const colls = await figma.variables.getLocalVariableCollectionsAsync();
const collById = new Map(colls.map((c) => [c.id, c]));
const collLabel = (id) => ((collById.get(id) || {}).name || 'an unknown collection') + ' (' + id + ')';
const wantColls = [];
for (const cn of Object.keys(P.colls).concat(P.C, P.only || [])) if (wantColls.indexOf(cn) < 0) wantColls.push(cn);
const plannedColl = new Map();
const unresolved = [];
for (const cn of wantColls) {
  const hits = colls.filter((c) => c.name === cn);
  if (hits.length === 1) plannedColl.set(cn, hits[0]);
  else unresolved.push([cn, hits]);
}
if (unresolved.length) {
  const all = await figma.variables.getLocalVariablesAsync();
  const held = (c) => {
    const n = all.filter((v) => v.variableCollectionId === c.id).length;
    return c.id + ' (' + n + (n === 1 ? ' variable)' : ' variables)');
  };
  throw new Error('REFUSING (NOT APPLIED, nothing was written): every planned collection must be exactly ONE local collection in "' +
    figma.root.name + '", but ' + unresolved.map(([cn, hits]) => '"' + cn + '" ' + (hits.length
      ? 'is the name of ' + hits.length + ' local collections: ' + hits.map(held).join(', ')
      : 'is the name of no local collection')).join('; ') +
    '. Rename or remove the extra collection (or restore the missing one), then re-run.');
}
const plannedId = (cn) => plannedColl.get(cn).id;
const okColl = new Set();
for (const [cn, modes] of Object.entries(P.colls)) {
  const c = plannedColl.get(cn);
  const live = c.modes.map((m) => m.name).sort().join('|');
  if (live !== modes.slice().sort().join('|')) { miss('collection-modes-differ', cn, 'live ' + c.modes.map((m) => m.name).join(', ') + ' vs plan ' + modes.join(', ')); continue; }
  okColl.add(cn);
}
const modeId = (c, name) => (c.modes.find((m) => m.name === name) || {}).modeId;

const vars = await figma.variables.getLocalVariablesAsync();
// A planned variable resolves IN ITS PLANNED COLLECTION — by the collection id
// resolved above, never by a name: a same-named variable in any other
// collection (a stray "Legacy" collection listed first, or a variable moved by
// hand) must not receive this plan's writes, and must not satisfy the
// read-back verify by being read back from the same wrong object. It is a
// named placement-mismatch, written nothing, and never the reason a planned
// variable is created beside it. An alias target this snippet does not plan
// itself (P.x: a part's targets in an earlier part) resolves the same way.
const plannedIn = new Map(P.v.map((x) => [x[0], P.C[x[1]]]));
for (const t of Object.keys(P.x)) plannedIn.set(t, P.C[P.x[t]]);
const planned = new Set(P.v.map((x) => x[0]));
const byName = new Map();
const elsewhere = new Map();
for (const v of vars) {
  const want = plannedIn.get(v.name);
  if (want !== undefined && v.variableCollectionId !== plannedId(want)) {
    if (!elsewhere.has(v.name)) elsewhere.set(v.name, []);
    elsewhere.get(v.name).push(collLabel(v.variableCollectionId));
    continue;
  }
  if (byName.has(v.name)) miss('duplicate-variable-name', v.name, 'more than one local variable has this name' + (want ? ' in ' + collLabel(plannedId(want)) : '') + '; resolved to the first');
  else byName.set(v.name, v);
}
for (const [name, where] of elsewhere) {
  const home = collLabel(plannedId(plannedIn.get(name)));
  const ours = planned.has(name); // written by this snippet, or only an alias target here
  miss('placement-mismatch', name, 'planned in ' + home + ', found in ' + where.join(', ') +
    (byName.has(name)
      ? '; only the one in ' + home + (ours ? ' is written' : ' is an alias target')
      : (ours ? '; nothing is written to it and nothing is created' : '; no alias resolves to it')));
}
// 0. RENAME (TOK-25, #113). A planned variable that is missing under its name
// but present under one of its renameFrom names IN ITS PLANNED COLLECTION (by
// id) is renamed in place: the same variable id, so every binding, alias and
// style that points at it survives. Never onto an existing name, never from a
// name the plan still wants, never across collections: each is a named miss.
const renamedIds = new Set();
for (const x of P.v) {
  const name = x[0];
  const from = x[9];
  if (!from || byName.has(name)) continue;
  const cid = plannedId(P.C[x[1]]);
  const named = vars.filter((v) => from.indexOf(v.name) >= 0 && !renamedIds.has(v.id));
  const hits = named.filter((v) => v.variableCollectionId === cid);
  if (!hits.length) {
    if (named.length) miss('rename-blocked-placement', name, 'renameFrom ' + named.map((v) => v.name + ' in ' + collLabel(v.variableCollectionId)).join(', '));
    continue;
  }
  if (hits.length > 1) { miss('rename-ambiguous', name, 'more than one live variable to rename from: ' + hits.map((v) => v.name).join(', ')); continue; }
  const v = hits[0];
  if (planned.has(v.name)) { miss('rename-blocked-planned', name, v.name + ' is itself a planned variable'); continue; }
  R.rename.push({ from: v.name, to: name, id: v.id });
  renamedIds.add(v.id);
  if (byName.get(v.name) === v) byName.delete(v.name);
  byName.set(name, v);
  if (write) v.name = name;
}

const byId = new Map(vars.map((v) => [v.id, v]));
const onlyIds = P.only ? P.only.map(plannedId) : null;
for (const v of vars) {
  if (planned.has(v.name) || renamedIds.has(v.id)) continue;
  if (onlyIds && onlyIds.indexOf(v.variableCollectionId) < 0) continue;
  R.liveOnly.push({ name: v.name, collection: (collById.get(v.variableCollectionId) || {}).name || null, collectionId: v.variableCollectionId });
}
// A variable's description: its token text (D) plus its code line.
const descOf = (x) => [x[5] >= 0 ? P.D[x[5]] : null, x[8] || (typeof x[3] === 'string' && x[3].startsWith('var(') ? 'CSS: ' + x[3] : null)].filter(Boolean).join('\n') || null;

// Placement agreement for a new variable: the live variables sharing the
// longest name prefix must include one in the planned collection (by id).
function inferredCollectionIds(name) {
  const segs = name.split('/');
  for (let n = segs.length - 1; n >= 1; n--) {
    const pre = segs.slice(0, n).join('/') + '/';
    const hits = [];
    for (const v of vars) if (v.name.startsWith(pre) && hits.indexOf(v.variableCollectionId) < 0) hits.push(v.variableCollectionId);
    if (hits.length) return hits;
  }
  return [];
}

// 1. CREATE (pass 1: the variables; values follow once every target exists)
const created = [];
for (const x of P.v) {
  const [name, ci, type, , , , values, flags] = x;
  const cn = P.C[ci];
  if (byName.has(name)) continue;
  if (elsewhere.has(name)) continue; // a named placement-mismatch: never created beside it
  if (!(flags & 1)) { R.notInFigma.push(name); continue; }
  if (!okColl.has(cn)) { miss('create-blocked-collection', name, cn); continue; }
  // flag 4: the plan placed it by code path, so live neighbours do not vote.
  const inferred = flags & 4 ? [] : inferredCollectionIds(name);
  if (inferred.length && inferred.indexOf(plannedId(cn)) < 0) { miss('create-blocked-placement', name, 'plan ' + collLabel(plannedId(cn)) + ', live neighbours in ' + inferred.map(collLabel).join(', ')); continue; }
  if (values === 0) { miss('create-blocked-no-value', name, 'value is not carried to Figma'); continue; }
  R.create.push({ name, collection: cn, type });
  if (write) {
    const v = figma.variables.createVariable(name, plannedColl.get(cn), type);
    byName.set(name, v); byId.set(v.id, v); created.push(x);
  }
}

// Figma-native value for a planned literal / alias.
function hexRgba(h) {
  let s = String(h).replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = (i) => parseInt(s.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: s.length === 8 ? n(6) : 1 };
}
// A COMPOSED colour (COMPOSE_COLOR, the Workiva convention): Figma holds
// { color: <alias or rgba>, opacity: <0-100 or alias> } — the shape
// unify-tokens-next's figma-sync-check reads back. The plan writes
// { compose: { color: { alias } | '#hex', opacity: n | { alias } } }.
function composeParts(c) {
  const part = (x, isColor) => {
    if (x && typeof x === 'object' && 'alias' in x) {
      const t = byName.get(x.alias);
      return t ? { value: figma.variables.createVariableAlias(t) } : { error: 'alias target missing: ' + x.alias };
    }
    return { value: isColor ? hexRgba(x) : x };
  };
  const color = part(c.color, true);
  const opacity = part(c.opacity, false);
  return color.error || opacity.error ? { error: color.error || opacity.error } : { value: { color: color.value, opacity: opacity.value } };
}
function nativeValue(type, want) {
  if (want && typeof want === 'object' && 'compose' in want) return composeParts(want.compose);
  if (want && typeof want === 'object' && 'alias' in want) {
    const t = byName.get(want.alias);
    if (!t) return { error: 'alias target missing: ' + want.alias };
    return { value: figma.variables.createVariableAlias(t) };
  }
  if (type === 'COLOR') return { value: hexRgba(want) };
  return { value: want };
}
function sameValue(type, live, want) {
  if (want && typeof want === 'object' && 'compose' in want) {
    if (!live || typeof live !== 'object' || !('color' in live) || !('opacity' in live)) return false;
    const c = want.compose;
    const op = c.opacity && typeof c.opacity === 'object' ? sameValue('FLOAT', live.opacity, c.opacity) : typeof live.opacity === 'number' && Math.abs(live.opacity - c.opacity) <= 1e-3;
    return sameValue('COLOR', live.color, c.color) && op;
  }
  if (want && typeof want === 'object' && 'alias' in want) {
    // The SAME variable the plan resolves the target to (its planned
    // collection) — not merely one carrying that name.
    const t = byName.get(want.alias);
    return !!live && live.type === 'VARIABLE_ALIAS' && !!t && live.id === t.id;
  }
  if (live && live.type === 'VARIABLE_ALIAS') return false;
  if (type === 'COLOR') {
    const w = hexRgba(want);
    const la = live && live.a !== undefined ? live.a : 1;
    return !!live && ['r', 'g', 'b'].every((k) => Math.abs(live[k] - w[k]) <= 0.5 / 255) && Math.abs(la - w.a) <= 0.5 / 255;
  }
  if (type === 'FLOAT') return typeof live === 'number' && Math.abs(live - want) <= 1e-3 * Math.max(1, Math.abs(want));
  return live === want;
}
const shown = (type, live) => {
  if (live && typeof live === 'object' && 'color' in live && 'opacity' in live) return 'compose(' + shown('COLOR', live.color) + ',' + shown('FLOAT', live.opacity) + ')';
  if (live && live.type === 'VARIABLE_ALIAS') return '{' + ((byId.get(live.id) || {}).name || live.id) + '}';
  if (type === 'COLOR' && live && typeof live === 'object') {
    const h = (n) => Math.round(n * 255).toString(16).padStart(2, '0').toUpperCase();
    return '#' + h(live.r) + h(live.g) + h(live.b) + (live.a !== undefined && live.a < 1 ? h(live.a) : '');
  }
  return live;
};
const wantShown = (want) => {
  if (want && typeof want === 'object' && 'compose' in want) return 'compose(' + wantShown(want.compose.color) + ',' + wantShown(want.compose.opacity) + ')';
  return want && typeof want === 'object' && 'alias' in want ? '{' + want.alias + '}' : want;
};

// 2. VALUES — created variables get every mode; existing ones are compared.
const createdNames = new Set(created.map((x) => x[0]));
for (const pass of ['literal', 'alias']) {
  for (const x of P.v) {
    const [name, ci, type, , , , values] = x;
    if (values === 0) continue;
    const v = byName.get(name);
    if (!v) continue;
    const c = plannedColl.get(P.C[ci]); // byName holds only variables in this very collection (by id)
    for (const [mode, want] of Object.entries(values)) {
      // A composed colour names an alias too, so it waits for the alias pass.
      const isAlias = want && typeof want === 'object' && ('alias' in want || 'compose' in want);
      if ((pass === 'alias') !== isAlias) continue;
      const mid = modeId(c, mode);
      if (!mid) { miss('mode-missing', name, mode + ' in ' + c.name); continue; }
      const isNew = createdNames.has(name);
      const live = isNew ? undefined : v.valuesByMode[mid];
      if (!isNew && sameValue(type, live, want)) continue;
      if (!isNew) R.valueDrift.push({ name, mode, live: shown(type, live), want: wantShown(want) });
      if (write && (isNew || OPTS.fixValues)) {
        const nv = nativeValue(type, want);
        if (nv.error) { miss('value-unresolved', name, nv.error); continue; }
        v.setValueForMode(mid, nv.value);
        R.valuesSet.push({ name, mode });
      }
    }
  }
}

// 3. METADATA
const sortJ = (a) => JSON.stringify((a || []).slice().sort());
for (const x of P.v) {
  const [name, , , web, si, , , flags] = x;
  const scopes = P.S[si];
  const desc = descOf(x);
  const v = byName.get(name);
  if (!v) continue;
  const liveWeb = (v.codeSyntax || {}).WEB;
  if (web === null && liveWeb !== undefined) {
    R.codeSyntax.push({ name, from: liveWeb, to: null });
    if (write) v.removeVariableCodeSyntax('WEB');
  } else if (typeof web === 'string' && liveWeb !== web) {
    R.codeSyntax.push({ name, from: liveWeb === undefined ? null : liveWeb, to: web });
    if (write) v.setVariableCodeSyntax('WEB', web);
  }
  if (Array.isArray(scopes) && sortJ(v.scopes) !== sortJ(scopes)) {
    R.scopes.push({ name, from: v.scopes, to: scopes });
    if (write) v.scopes = scopes;
  }
  if (desc !== null && (v.description || '') !== desc) {
    R.description.push({ name, fromHash: fnv1a(v.description || ''), toHash: fnv1a(desc) });
    if (write) v.description = desc;
  }
  if ((flags & 2) && v.hiddenFromPublishing !== true) {
    R.hidden.push(name);
    if (write) v.hiddenFromPublishing = true;
  }
}

// 4. STYLES
const effects = await figma.getLocalEffectStylesAsync();
const effectByName = new Map(effects.map((s) => [s.name, s]));
const styleDesc = (di, code) => [di >= 0 ? P.D[di] : null, code || null].filter(Boolean).join('\n') || null;
for (const [name, legacy, edi, ecode] of P.e) {
  const desc = styleDesc(edi, ecode);
  let s = effectByName.get(name);
  if (!s) {
    const from = legacy.find((l) => effectByName.has(l));
    if (!from) { miss('effect-style-missing', name, 'none of ' + [name].concat(legacy).join(', ') + ' exists'); continue; }
    s = effectByName.get(from);
    R.effectRename.push({ from, to: name });
    if (write) { s.name = name; effectByName.delete(from); effectByName.set(name, s); }
  } else {
    for (const l of legacy) if (effectByName.has(l)) miss('effect-style-duplicate', l, 'both ' + l + ' and ' + name + ' exist; left both untouched');
  }
  if (desc && (s.description || '') !== desc) {
    R.effectDescription.push(name);
    if (write) s.description = desc;
  }
}
const texts = await figma.getLocalTextStylesAsync();
const textByName = new Map(texts.map((s) => [s.name, s]));
for (const [name, action, hiddenName, tdi, tcode] of P.t) {
  const desc = action === 'h' ? null : styleDesc(tdi, tcode);
  if (action === 'h') {
    const s = textByName.get(name);
    if (!s) { if (!textByName.has(hiddenName)) miss('text-style-missing', name, 'neither ' + name + ' nor ' + hiddenName + ' exists'); continue; }
    if (textByName.has(hiddenName)) { miss('text-style-hide-collision', name, hiddenName + ' already exists; left untouched'); continue; }
    R.textHide.push({ from: name, to: hiddenName });
    if (write) { s.name = hiddenName; textByName.delete(name); textByName.set(hiddenName, s); }
    continue;
  }
  const s = textByName.get(name);
  if (!s) { miss('text-style-missing', name, 'no local text style has this name'); continue; }
  if (desc && (s.description || '') !== desc) {
    R.textDescription.push(name);
    if (write) s.description = desc;
  }
}

// 5. FIGMA-ONLY — live variables with no code token. Only the plan's reviewed
//    allowlist (P.fo) is ever touched: any other live-only variable is a named
//    miss. Each listed one is reported with what binds it (variable aliases and
//    styles always; every node when OPTS.scanNodes) and its nearest planned
//    variable (same collection and family, closest live value; a tie is a
//    miss, never a guess). Only a WRITE with OPTS.deleteFigmaOnly changes
//    anything: it rebinds each binding to that nearest variable, records every
//    rebind, re-scans, and deletes the variable only when nothing binds it.
R.figmaOnly = [];
const foKey = (name, collId) => name + ' @@ ' + collId;
const foListed = new Set(P.fo.map((f) => foKey(f[0], plannedId(P.C[f[1]]))));
for (const lo of R.liveOnly) {
  if (!foListed.has(foKey(lo.name, lo.collectionId))) {
    miss('figma-only-unreviewed', lo.name, 'no code token, and not on the plan FIGMA_ONLY allowlist for ' + collLabel(lo.collectionId) + ': reported, never deleted');
  }
}
const quotedId = (id) => '"' + id + '"';
const mentions = (o, id) => {
  try { return JSON.stringify(o === undefined ? null : o).indexOf(quotedId(id)) >= 0; } catch (e) { return false; }
};
async function refsTo(target) {
  const refs = { aliases: [], styles: [], nodes: null };
  for (const v of await figma.variables.getLocalVariablesAsync()) {
    for (const mid of Object.keys(v.valuesByMode)) {
      const val = v.valuesByMode[mid];
      if (val && val.type === 'VARIABLE_ALIAS' && val.id === target.id) refs.aliases.push({ id: v.id, name: v.name, modeId: mid });
    }
  }
  const lists = [
    ['text', await figma.getLocalTextStylesAsync()],
    ['effect', await figma.getLocalEffectStylesAsync()],
    ['paint', figma.getLocalPaintStylesAsync ? await figma.getLocalPaintStylesAsync() : []],
    ['grid', figma.getLocalGridStylesAsync ? await figma.getLocalGridStylesAsync() : []],
  ];
  for (const [kind, list] of lists) {
    for (const s of list) {
      const bv = s.boundVariables || {};
      const fields = Object.keys(bv).filter((k) => mentions(bv[k], target.id));
      const nested = mentions({ p: s.paints, e: s.effects, g: s.layoutGrids }, target.id);
      if (fields.length || nested) refs.styles.push({ id: s.id, name: s.name, kind, fields, nested });
    }
  }
  if (OPTS.scanNodes) {
    if (figma.loadAllPagesAsync) await figma.loadAllPagesAsync();
    refs.nodes = [];
    const hits = figma.root.findAll((n) => {
      try { return !!n.boundVariables && mentions(n.boundVariables, target.id); } catch (e) { return false; }
    });
    for (const n of hits) {
      const bv = n.boundVariables;
      refs.nodes.push({ id: n.id, name: n.name, type: n.type, fields: Object.keys(bv).filter((k) => mentions(bv[k], target.id)) });
    }
  }
  return refs;
}
const refCount = (r) => r.aliases.length + r.styles.length + (r.nodes ? r.nodes.length : 0);
function nearestTo(fo, target) {
  const c = collById.get(target.variableCollectionId);
  const value = c ? target.valuesByMode[c.defaultModeId] : undefined;
  if (typeof value !== 'number') return { error: 'live value is ' + JSON.stringify(value) + ', not a number' };
  let best = null;
  let tied = [];
  for (const x of P.v) {
    if (P.C[x[1]] !== P.C[fo[1]] || x[0].indexOf(fo[2]) !== 0 || x[0] === fo[0]) continue;
    const v = byName.get(x[0]);
    if (!v || v.resolvedType !== target.resolvedType) continue;
    const lv = v.valuesByMode[c.defaultModeId];
    if (typeof lv !== 'number') continue;
    const d = Math.abs(lv - value);
    if (!best || d < best.d) { best = { v, d }; tied = []; } else if (d === best.d) tied.push(v.name);
  }
  if (!best) return { value, error: 'no planned ' + fo[2] + '* variable with a number value in ' + P.C[fo[1]] };
  if (tied.length) return { value, error: 'no nearest token: ' + [best.v.name].concat(tied).join(' and ') + ' are equally near ' + value };
  return { value, v: best.v };
}
async function rebind(refs, target, to) {
  const done = [];
  const failed = [];
  const alias = figma.variables.createVariableAlias(to);
  for (const a of refs.aliases) {
    const v = (await figma.variables.getLocalVariablesAsync()).find((x) => x.id === a.id);
    try { v.setValueForMode(a.modeId, alias); done.push('variable ' + a.name + ' [' + a.modeId + ']'); } catch (e) { failed.push('variable ' + a.name + ': ' + e.message); }
  }
  for (const s of refs.styles) {
    if (s.nested || s.kind !== 'text') { failed.push(s.kind + ' style ' + s.name + ': a binding inside paints/effects/grids is not rebound automatically'); continue; }
    const style = (await figma.getLocalTextStylesAsync()).find((x) => x.id === s.id);
    for (const f of s.fields) {
      try { style.setBoundVariable(f, to); done.push('text style ' + s.name + ' ' + f); } catch (e) { failed.push('text style ' + s.name + ' ' + f + ': ' + e.message); }
    }
  }
  for (const n of refs.nodes || []) {
    const node = await figma.getNodeByIdAsync(n.id);
    if (!node) { failed.push('node ' + n.id + ' is gone'); continue; }
    for (const f of n.fields) {
      const b = node.boundVariables[f];
      if (b && !Array.isArray(b) && b.type === 'VARIABLE_ALIAS') {
        try { node.setBoundVariable(f, to); done.push('node ' + n.id + ' ' + n.name + ' ' + f); } catch (e) { failed.push('node ' + n.id + ' ' + f + ': ' + e.message); }
      } else if (Array.isArray(b) && node.type === 'TEXT' && typeof node.setRangeBoundVariable === 'function') {
        for (const seg of node.getStyledTextSegments(['boundVariables', 'fontName'])) {
          const sb = (seg.boundVariables || {})[f];
          if (!sb || sb.id !== target.id) continue;
          try {
            await figma.loadFontAsync(seg.fontName);
            node.setRangeBoundVariable(seg.start, seg.end, f, to);
            done.push('text ' + n.id + ' ' + n.name + ' ' + f + ' [' + seg.start + '-' + seg.end + ']');
          } catch (e) { failed.push('text ' + n.id + ' ' + f + ': ' + e.message); }
        }
      } else {
        failed.push('node ' + n.id + ' ' + n.name + ' ' + f + ': a list binding (paints/effects/grids/properties) is not rebound automatically');
      }
    }
  }
  return { done, failed };
}
R.figmaOnlyDeleted = [];
for (const fo of P.fo) {
  const cn = P.C[fo[1]];
  const cid = plannedId(cn);
  // The ONE variable with this name in the listed collection's id: a same-named
  // variable in any other collection is never a deletion target, and a name
  // that two variables carry in this collection is never resolved by picking one.
  const found = vars.filter((v) => v.name === fo[0] && v.variableCollectionId === cid);
  if (!found.length) { R.figmaOnly.push({ name: fo[0], collection: cn, collectionId: cid, status: 'absent', action: 'absent: already deleted, or never in this file', rebound: [] }); continue; }
  if (found.length > 1) {
    miss('figma-only-ambiguous', fo[0], found.length + ' local variables carry this name in ' + collLabel(cid) + ' (' + found.map((v) => v.id).join(', ') + '): none is rebound or deleted');
    R.figmaOnly.push({ name: fo[0], collection: cn, collectionId: cid, status: 'kept', action: 'kept: ' + found.length + ' variables carry this name in ' + cn + ', so none is touched', rebound: [] });
    continue;
  }
  const target = found[0];
  const refs = await refsTo(target);
  const near = nearestTo(fo, target);
  const entry = {
    name: fo[0], collection: cn, collectionId: cid, id: target.id, value: near.value === undefined ? null : near.value,
    refs: { aliases: refs.aliases.map((a) => a.name + ' [' + a.modeId + ']'), styles: refs.styles.map((s) => s.kind + ' ' + s.name), nodes: refs.nodes === null ? null : refs.nodes.map((n) => n.id + ' ' + n.name + ' ' + n.fields.join('+')) },
    nearest: near.v ? near.v.name : null, status: '', action: '', rebound: [],
  };
  const bound = refCount(refs) > 0;
  if (bound && near.error) miss('figma-only-no-nearest', fo[0], near.error + '; bound by ' + refCount(refs) + ', so it is kept');
  if (refs.nodes === null) {
    entry.status = 'unscanned';
    entry.action = bound ? 'bound by ' + refCount(refs) + ' alias/style; node usage not scanned (--scan-figma-only)' : 'delete-if-unbound: node usage not scanned (--scan-figma-only)';
    if (write && OPTS.deleteFigmaOnly) miss('figma-only-unscanned', fo[0], 'not deleted: the run did not scan node usage');
  } else if (!(write && OPTS.deleteFigmaOnly)) {
    entry.status = bound ? 'bound' : 'unbound';
    entry.action = bound ? (near.v ? 'rebind ' + refCount(refs) + ' binding(s) to ' + near.v.name + ', then delete' : 'kept: ' + near.error) : 'delete (nothing binds it)';
  } else {
    if (bound && near.v) {
      const rb = await rebind(refs, target, near.v);
      entry.rebound = rb.done;
      for (const f of rb.failed) miss('figma-only-rebind-failed', fo[0], f);
    }
    const after = bound ? await refsTo(target) : refs;
    if (refCount(after) > 0) {
      entry.status = 'kept';
      entry.action = 'kept: still bound by ' + refCount(after) + (near.v ? ' after rebinding' : ' (' + near.error + ')');
    } else {
      target.remove();
      entry.status = 'deleted';
      entry.action = 'deleted' + (entry.rebound.length ? ' after rebinding ' + entry.rebound.length + ' binding(s) to ' + near.v.name : ' (nothing bound it)');
      R.figmaOnlyDeleted.push({ name: fo[0], id: target.id });
    }
  }
  R.figmaOnly.push(entry);
}

// 6. VERIFY — RE-READ the file and check every property this run wrote, on the
//    right object. Each planned collection must still be the ONE local
//    collection id it resolved to, and each planned variable is found afresh
//    BY NAME IN THAT COLLECTION ID and must be the very variable this run
//    resolved and wrote (its id): a twin carrying the same name in another
//    collection can neither take its place nor pass for it.
if (write) {
  const bad = [];
  let checked = 0;
  const collsNow = await figma.variables.getLocalVariableCollectionsAsync();
  for (const [cn, c] of plannedColl) {
    const now = collsNow.filter((x) => x.name === cn).map((x) => x.id);
    if (now.length !== 1 || now[0] !== c.id) bad.push('collection ' + cn + ': ' + (now.join(', ') || 'no local collection') + ' on re-read, this run resolved ' + c.id);
  }
  const varsNow = await figma.variables.getLocalVariablesAsync();
  const at = new Map();
  for (const y of varsNow) {
    const k = y.variableCollectionId + ' @@ ' + y.name;
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(y);
  }
  for (const x of P.v) {
    const [name, ci, , web, si, , , flags] = x;
    const scopes = P.S[si];
    const desc = descOf(x);
    const w = byName.get(name);
    if (!w) continue;
    checked++;
    const cid = plannedId(P.C[ci]);
    if (w.variableCollectionId !== cid) bad.push(name + ': collection ' + collLabel(w.variableCollectionId) + ', planned ' + collLabel(cid));
    const again = at.get(cid + ' @@ ' + name) || [];
    if (again.length !== 1 || again[0].id !== w.id) {
      bad.push(name + ': re-read finds ' + (again.map((y) => y.id).join(', ') || 'no variable') + ' by this name in ' + collLabel(cid) + ', this run resolved ' + w.id);
      continue;
    }
    const v = again[0];
    if (typeof web === 'string' && (v.codeSyntax || {}).WEB !== web) bad.push(name + ': codeSyntax.WEB');
    if (web === null && (v.codeSyntax || {}).WEB !== undefined) bad.push(name + ': codeSyntax.WEB not removed');
    if (Array.isArray(scopes) && sortJ(v.scopes) !== sortJ(scopes)) bad.push(name + ': scopes ' + JSON.stringify(v.scopes));
    if (desc !== null && (v.description || '') !== desc) bad.push(name + ': description');
    if ((flags & 2) && v.hiddenFromPublishing !== true) bad.push(name + ': hiddenFromPublishing');
  }
  for (const r of R.effectRename) if (!effectByName.has(r.to) || effectByName.get(r.to).name !== r.to) bad.push('effect style ' + r.to);
  for (const r of R.textHide) if (!textByName.has(r.to) || textByName.get(r.to).name !== r.to) bad.push('text style ' + r.to);
  if (R.figmaOnlyDeleted.length) {
    const left = new Set(varsNow.map((v) => v.id)); // read after step 5's deletions
    for (const d of R.figmaOnlyDeleted) if (left.has(d.id)) bad.push('figma-only ' + d.name + ': still present after delete');
  }
  R.verify = { checked, failed: bad };
}

R.counts = {
  planned: P.v.length,
  live: vars.length,
  rename: R.rename.length,
  create: R.create.length,
  codeSyntax: R.codeSyntax.length,
  scopes: R.scopes.length,
  description: R.description.length,
  hidden: R.hidden.length,
  valueDrift: R.valueDrift.length,
  valuesSet: R.valuesSet.length,
  effectRename: R.effectRename.length,
  effectDescription: R.effectDescription.length,
  textHide: R.textHide.length,
  textDescription: R.textDescription.length,
  notInFigma: R.notInFigma.length,
  liveOnly: R.liveOnly.length,
  figmaOnly: R.figmaOnly.length,
  figmaOnlyDeleted: R.figmaOnlyDeleted.length,
  figmaOnlyRebound: R.figmaOnly.reduce((n, f) => n + f.rebound.length, 0),
  misses: R.misses.length,
};
// A Figma-only deletion is a change only for a run that would make it: one
// that scanned node usage and was asked to delete (a dry run of
// --delete-figma-only counts what its write would do).
const foPending = OPTS.deleteFigmaOnly
  ? R.figmaOnly.filter((f) => f.status === 'unbound' || f.status === 'deleted' || (f.status === 'bound' && f.nearest)).length
  : 0;
R.counts.changes = R.counts.rename + R.counts.create + R.counts.codeSyntax + R.counts.scopes + R.counts.description + R.counts.hidden +
  R.counts.effectRename + R.counts.effectDescription + R.counts.textHide + R.counts.textDescription +
  (OPTS.fixValues ? R.counts.valueDrift : 0) + foPending;
return R;`;
