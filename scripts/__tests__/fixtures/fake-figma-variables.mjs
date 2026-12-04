/**
 * fake-figma-variables.mjs — a fake Figma Plugin API for the variables and
 * styles surface, used to EXECUTE the variable sync snippets offline
 * (scripts/__tests__/variable-sync-plan.test.mjs).
 *
 * It validates writes the way Figma does: a scope that is wrong for the
 * variable's type throws, a value for a mode of another collection throws, a
 * value of the wrong kind throws, a duplicate name in a collection throws,
 * createVariable() needs the collection OBJECT. Every write is counted, so a
 * dry run can be proven write-free.
 *
 * seedLive(plan) builds the live file as it stood on 2026-11-29 from the plan
 * itself: every creatable variable except the data-viz ones added that day,
 * the breakpoints and the 50% radius it carries, old descriptions, no
 * codeSyntax, ALL_SCOPES on the tertiary ramp and the motion tokens, effect
 * styles under their legacy box-shadow/* names, every text style visible —
 * plus seeded value drift (opacity/40 = 50; neutral-weak Dark -> neutral/800)
 * and one Figma-only variable (border/radius/3).
 */
import { hexToFigmaRgba } from '../../lib/figma-token-values.mjs';

export const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// ── fake Plugin API ──────────────────────────────────────────────────────
const VALID = {
  COLOR: ['ALL_SCOPES', 'ALL_FILLS', 'FRAME_FILL', 'SHAPE_FILL', 'TEXT_FILL', 'STROKE_COLOR', 'EFFECT_COLOR'],
  FLOAT: ['ALL_SCOPES', 'TEXT_CONTENT', 'CORNER_RADIUS', 'WIDTH_HEIGHT', 'GAP', 'STROKE_FLOAT', 'EFFECT_FLOAT', 'OPACITY', 'FONT_WEIGHT', 'FONT_SIZE', 'LINE_HEIGHT', 'LETTER_SPACING', 'PARAGRAPH_SPACING', 'PARAGRAPH_INDENT'],
  STRING: ['ALL_SCOPES', 'TEXT_CONTENT', 'FONT_FAMILY', 'FONT_STYLE'],
};

export function makeFigma({ fileKey, fileName, collections, variables, effectStyles, textStyles, nodes = [] }) {
  let mutations = 0;
  let nextId = 5000;
  const colls = collections.map((c) => ({ ...c, modes: c.modes.map((m) => ({ ...m })) }));
  const collById = new Map(colls.map((c) => [c.id, c]));
  const vars = [];
  const aliasTo = (variable) => {
    if (!variable || !vars.includes(variable)) throw new Error('bind needs a live variable object');
    return { type: 'VARIABLE_ALIAS', id: variable.id };
  };
  let pagesLoaded = false;
  class Variable {
    constructor(v) {
      this.id = v.id;
      this._name = v.name;
      this.resolvedType = v.resolvedType;
      this.variableCollectionId = v.variableCollectionId;
      this.valuesByMode = { ...v.valuesByMode };
      this._scopes = [...(v.scopes ?? ['ALL_SCOPES'])];
      this._cs = { ...(v.codeSyntax ?? {}) };
      this._d = v.description ?? '';
      this._hidden = !!v.hiddenFromPublishing;
    }
    get name() { return this._name; }
    set name(n) { this._name = n; mutations++; }
    get scopes() { return [...this._scopes]; }
    set scopes(s) {
      for (const x of s) if (!VALID[this.resolvedType].includes(x)) throw new Error(`invalid scope ${x} for ${this.resolvedType}`);
      this._scopes = [...s];
      mutations++;
    }
    get codeSyntax() { return { ...this._cs }; }
    setVariableCodeSyntax(p, v) {
      if (!['WEB', 'ANDROID', 'iOS'].includes(p)) throw new Error(`bad platform ${p}`);
      this._cs[p] = v;
      mutations++;
    }
    removeVariableCodeSyntax(p) { delete this._cs[p]; mutations++; }
    get description() { return this._d; }
    set description(d) { this._d = d; mutations++; }
    get hiddenFromPublishing() { return this._hidden; }
    set hiddenFromPublishing(h) { this._hidden = h; mutations++; }
    setValueForMode(modeId, value) {
      const c = collById.get(this.variableCollectionId);
      if (!c.modes.some((m) => m.modeId === modeId)) throw new Error(`mode ${modeId} not in ${c.name}`);
      if (value && value.type === 'VARIABLE_ALIAS') {
        if (!vars.some((v) => v.id === value.id)) throw new Error('alias to unknown variable');
      } else if (this.resolvedType === 'COLOR' && value && typeof value === 'object' && 'color' in value && 'opacity' in value) {
        // A composed colour (Figma's alias-with-opacity, read back by unify-tokens-next as
        // { color, opacity }): the colour is an alias or rgba, the opacity 0-100 or an alias.
        const okColor = value.color?.type === 'VARIABLE_ALIAS' || typeof value.color?.r === 'number';
        const okOpacity = value.opacity?.type === 'VARIABLE_ALIAS' || (typeof value.opacity === 'number' && value.opacity >= 0 && value.opacity <= 100);
        if (!okColor || !okOpacity) throw new Error('composed COLOR needs { color: alias|rgba, opacity: 0-100|alias }');
      } else if (this.resolvedType === 'COLOR' && !(value && typeof value.r === 'number')) throw new Error('COLOR needs rgba');
      else if (this.resolvedType === 'FLOAT' && typeof value !== 'number') throw new Error('FLOAT needs a number');
      else if (this.resolvedType === 'STRING' && typeof value !== 'string') throw new Error('STRING needs a string');
      this.valuesByMode[modeId] = value;
      mutations++;
    }
    remove() {
      const i = vars.indexOf(this);
      if (i < 0) throw new Error('variable already removed');
      vars.splice(i, 1);
      mutations++;
    }
  }
  for (const v of variables) vars.push(new Variable(v));
  const style = (s) => ({
    id: s.id, _n: s.name, _d: s.description ?? '', _bv: { ...(s.boundVariables ?? {}) },
    get name() { return this._n; }, set name(n) { this._n = n; mutations++; },
    get description() { return this._d; }, set description(d) { this._d = d; mutations++; },
    get boundVariables() { return { ...this._bv }; },
    setBoundVariable(field, variable) { this._bv[field] = aliasTo(variable); mutations++; },
  });
  const effects = effectStyles.map(style);
  const texts = textStyles.map(style);
  // Scene nodes with scalar variable bindings (cornerRadius, lineHeight, …).
  // findAll() refuses to run before loadAllPagesAsync(), like dynamic-page mode.
  const scene = nodes.map((n) => ({
    id: n.id, name: n.name, type: n.type ?? 'FRAME', _bv: { ...(n.boundVariables ?? {}) },
    get boundVariables() { return { ...this._bv }; },
    setBoundVariable(field, variable) { this._bv[field] = aliasTo(variable); mutations++; },
  }));
  const figma = {
    fileKey,
    root: {
      name: fileName,
      findAll(pred) {
        if (!pagesLoaded) throw new Error('call figma.loadAllPagesAsync() before findAll in dynamic-page mode');
        return scene.filter(pred);
      },
    },
    async loadAllPagesAsync() { pagesLoaded = true; },
    async getNodeByIdAsync(id) { return scene.find((n) => n.id === id) ?? null; },
    async getLocalPaintStylesAsync() { return []; },
    variables: {
      async getLocalVariableCollectionsAsync() { return colls; },
      async getLocalVariablesAsync() { return [...vars]; },
      createVariable(name, coll, type) {
        if (!coll || typeof coll !== 'object') throw new Error('createVariable needs the collection object');
        if (vars.some((v) => v.name === name && v.variableCollectionId === coll.id)) throw new Error(`duplicate ${name}`);
        const v = new Variable({ id: `VariableID:9:${nextId++}`, name, resolvedType: type, variableCollectionId: coll.id, valuesByMode: {} });
        vars.push(v);
        mutations++;
        return v;
      },
      createVariableAlias(v) { return { type: 'VARIABLE_ALIAS', id: v.id }; },
    },
    async getLocalEffectStylesAsync() { return effects; },
    async getLocalTextStylesAsync() { return texts; },
  };
  const snapshot = () => JSON.stringify({
    vars: vars.map((v) => [v.name, collById.get(v.variableCollectionId).name, v.resolvedType, v.valuesByMode, [...v._scopes].sort(), v._cs, v._d, v._hidden]).sort((a, b) => a[0].localeCompare(b[0])),
    effects: effects.map((s) => [s.name, s.description]).sort(),
    texts: texts.map((s) => [s.name, s.description]).sort(),
  });
  // The same state with every alias written as its TARGET NAME, not its id:
  // ids depend on creation order, which differs between one snippet and parts
  // once two collections share a folder name (v3 `color/`).
  const nameOf = (id) => vars.find((x) => x.id === id)?.name ?? id;
  const byName = (x) => (x && typeof x === 'object' ? (x.type === 'VARIABLE_ALIAS' ? { alias: nameOf(x.id) } : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, byName(v)]))) : x);
  const snapshotByName = () => JSON.stringify({
    vars: vars.map((v) => [v.name, collById.get(v.variableCollectionId).name, v.resolvedType, byName(v.valuesByMode), [...v._scopes].sort(), v._cs, v._d, v._hidden]).sort((a, b) => a[0].localeCompare(b[0])),
    effects: effects.map((s) => [s.name, s.description]).sort(),
    texts: texts.map((s) => [s.name, s.description]).sort(),
  });
  return { figma, mutations: () => mutations, snapshot, snapshotByName, vars, nodes: scene, textStyles: texts };
}

export const NEW = (name) => /dataviz|data-viz|\/chart\//.test(name);
const ALL_SCOPES_LIVE = (name) => /^color\/utility\/info\/\d+$/.test(name) || /^(theme\/)?animation\/(duration|timing|easing)\//.test(name);

export function seedLive(plan, { fileKey = plan.figma.fileKey, fileName = plan.figma.fileName } = {}) {
  const collections = plan.layout.collections.map((c, i) => ({ id: `C:${i}`, name: c.name, modes: c.modes.map((m, j) => ({ modeId: `${i}:${j}`, name: m })), defaultModeId: `${i}:0` }));
  const collByName = new Map(collections.map((c) => [c.name, c]));
  const live = plan.variables.filter((v) => (!NEW(v.name) && v.createIfMissing) || v.name.startsWith('breakpoint/') || v.name === 'border/radius/round');
  const idOf = new Map(live.map((v, i) => [v.name, `VariableID:1:${i}`]));
  const native = (v, x) => {
    if (x && typeof x === 'object' && 'compose' in x) {
      const c = x.compose;
      return { color: native(v, c.color), opacity: c.opacity && typeof c.opacity === 'object' ? { type: 'VARIABLE_ALIAS', id: idOf.get(c.opacity.alias) } : c.opacity };
    }
    return x && typeof x === 'object' ? { type: 'VARIABLE_ALIAS', id: idOf.get(x.alias) } : v.resolvedType === 'COLOR' ? hexToFigmaRgba(x) : x;
  };
  const variables = live.map((v) => {
    const c = collByName.get(v.collection);
    const values = v.values ?? Object.fromEntries(c.modes.map((m) => [m.name, 9999]));
    return {
      id: idOf.get(v.name), name: v.name, resolvedType: v.resolvedType, variableCollectionId: c.id,
      valuesByMode: Object.fromEntries(c.modes.map((m) => [m.modeId, native(v, values[m.name])])),
      scopes: ALL_SCOPES_LIVE(v.name) ? ['ALL_SCOPES'] : v.scopes, description: 'old description', codeSyntax: {},
    };
  });
  const byName = new Map(variables.map((v) => [v.name, v]));
  byName.get('opacity/40').valuesByMode['0:0'] = 50; // literal drift
  byName.get('theme/color/background/weak').valuesByMode[`${collections.findIndex((c) => c.name === 'Tier 2 | Theme')}:0`] = { type: 'VARIABLE_ALIAS', id: idOf.get('color/neutral/dark/800') }; // Dark alias drift
  variables.push({ id: 'VariableID:7:1', name: 'border/radius/3', resolvedType: 'FLOAT', variableCollectionId: collByName.get('Tier 1 | Primitive').id, valuesByMode: { '0:0': 3 }, scopes: [], description: '' });
  return {
    fileKey, fileName, collections, variables,
    effectStyles: plan.styles.effect.map((s, i) => ({ id: `S:e${i}`, name: s.renameFrom[0], description: 'old' })),
    textStyles: plan.styles.text.map((s, i) => ({ id: `S:t${i}`, name: s.name, description: 'old' })),
  };
}

export const run = async (fake, code) => new AsyncFunction('figma', code)(fake.figma);
