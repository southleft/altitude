/**
 * equivalence.mjs — the comparison behind check:token-equivalence (TOK-03,
 * southleft/altitude#90). Pure, so the self-test seeds defects directly.
 *
 * A CAPTURE is what libs/al-web-components/styles/scripts/migrate-v3/capture-computed-tokens.mjs measures in
 * Chromium: for every context (project x colour scheme x nesting x axis mode)
 * the computed value of every `--al-*` custom property.
 *
 *   { contexts: [key…], base: { <project>: { <name>: value } },
 *     delta: { <contextKey>: { <name>: value } } }
 *
 * `base` is the project's first context in full; `delta` holds only what
 * differs from it, which keeps the tracked file reviewable.
 *
 * TWO QUESTIONS, both per context:
 *   1. DRIFT        does an old name still compute to what the baseline recorded?
 *   2. EQUIVALENCE  does each renamed pair (old -> new) compute to the same value?
 * An intended difference is declared, never tolerated silently: either the
 * rename-map entry carries `intendedChange`, or the allowlist names the token
 * and context with a reason.
 */

export const norm = (v) => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

export function valueIn(capture, key, name) {
  const project = key.split('|')[0];
  const d = capture.delta[key];
  if (d && name in d) return d[name];
  return capture.base[project]?.[name];
}

/** `key` is "project|scheme|nest|axis=mode". */
export function parseKey(key) {
  const [project, scheme, nest, axis] = key.split('|');
  const [axisName, axisMode] = axis === '-' ? [null, null] : axis.split('=');
  return { project, scheme, nest, axis: axisName, mode: axisMode };
}

function allowed(allow, name, key) {
  const ctx = parseKey(key);
  return (allow ?? []).find(
    (a) =>
      a.name === name &&
      (!a.project || a.project === ctx.project) &&
      (!a.scheme || a.scheme === ctx.scheme) &&
      (!a.nest || a.nest === ctx.nest) &&
      (!a.axis || (a.axis === ctx.axis && (!a.mode || a.mode === ctx.mode))),
  );
}

/**
 * @returns {{ drift: object[], mismatch: object[], compared: number, notComparable: number, unusedAllow: object[] }}
 */
export function compare({ baseline, current, renameMap, allow = [] }) {
  const drift = [];
  const mismatch = [];
  const used = new Set();
  let compared = 0;
  let notComparable = 0;

  const pairs = Object.entries(renameMap.entries).filter(([, e]) => e.status === 'renamed');

  for (const key of baseline.contexts) {
    if (!current.contexts.includes(key)) {
      // A context whose axis mode was removed on purpose is declared as
      // { name: '(context)', axis, mode, reason }, like any intended change.
      const a = allowed(allow, '(context)', key);
      if (a) used.add(a);
      else drift.push({ key, name: '(context)', was: 'captured', now: 'missing' });
      continue;
    }
    const ctx = parseKey(key);
    const names = new Set([...Object.keys(baseline.base[ctx.project] ?? {}), ...Object.keys(baseline.delta[key] ?? {})]);
    for (const name of names) {
      const was = norm(valueIn(baseline, key, name));
      const now = norm(valueIn(current, key, name));
      if (was === now) continue;
      // Empty where there was a value is drift too (a var() to a name nothing
      // declares computes to nothing), unless the rename map removed the name
      // on purpose: check:token-legacy owns that list.
      if (now === '' && renameMap.entries[name]?.status === 'removed') continue;
      const a = allowed(allow, name, key);
      if (a) used.add(a);
      else drift.push({ key, name, was, now });
    }
    for (const [oldName, e] of pairs) {
      const now = norm(valueIn(current, key, e.new));
      if (now === '') {
        notComparable += 1;
        continue;
      }
      compared += 1;
      const was = norm(valueIn(baseline, key, oldName));
      if (was === now) continue;
      // Scoped to the motion axis because that is the only intendedChange today;
      // a new kind of intended change needs its own scoping here.
      if (e.intendedChange && ctx.axis === 'motion' && ctx.mode === 'expressive') continue;
      const a = allowed(allow, oldName, key);
      if (a) used.add(a);
      else mismatch.push({ key, old: oldName, new: e.new, was, now });
    }
  }
  return { drift, mismatch, compared, notComparable, unusedAllow: allow.filter((a) => !used.has(a)) };
}
