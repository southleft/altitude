/**
 * RUNTIME contract for the whole React layer.
 *
 * Until this file existed, `@lit/react`'s `createComponent` prop-to-listener
 * binding had no runtime assertion anywhere in the repo: the only thing
 * checking the wrappers was scripts/check-react-wrapper-contract.js, a STATIC
 * source parser. Static checking is why two mappings could sit dead in the tree
 * (Calendar mapped an event the component never fires; CheckboxGroup mapped one
 * that did not exist at all) — a parser can compare two strings, it cannot
 * prove a callback runs.
 *
 * WHICH WRAPPERS: exactly the ones the package SHIPS. That is every
 * `export * from './components/<Name>/index.js'` line in `src/index.ts`, the
 * file tsc compiles from (`tsconfig.json` `include`) and the one plop's
 * `append` action extends for every new wrapper. So a generated wrapper is
 * covered the moment it lands, and nothing here is a hand-maintained list.
 *
 * It used to be `import.meta.glob('./*\/*.tsx', { eager: true })`, i.e. every
 * module ON DISK. That swept in an untracked pre-v2 work-in-progress directory
 * whose imports do not resolve, with two effects (2026-11-29):
 *   - one unloadable module failed the import of this WHOLE file, so 0 of ~118
 *     tests ran and only the min-count reporter noticed;
 *   - Vite's dependency scanner follows a module glob, so the same file crashed
 *     the scan ("Failed to run dependency scan. Skipping dependency
 *     pre-bundling"). Every dependency was then discovered mid-run, Vite
 *     reloaded the page ("optimized dependencies changed. reloading"), and on a
 *     cold cache the Calendar and CheckboxGroup suites failed with it. That was
 *     the "flaky Calendar test".
 * The wrappers are now imported through the package entry, which is what a
 * consumer imports. Their SOURCES are read with `?raw`: never resolved, and
 * externalized by the scanner, so a module nothing ships is never crawled.
 * Do not reintroduce a module glob here.
 *
 * The icon glyph wrappers (`Icons/<Glyph>/`) are a generated set with no
 * events. They are out of scope here, as they always were.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ComponentType } from 'react';
import { cleanup, flush, render } from '../__harness__/render';
import * as shipped from '../index';

const entrySource = Object.values(
  import.meta.glob('../index.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
)[0];
const sources = import.meta.glob('./*/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** `export * from './components/Accordion/index.js';` gives `Accordion`. One level only: see the header. */
const SHIPPED_DIRS = [...(entrySource ?? '').matchAll(/^export \* from '\.\/components\/([A-Za-z0-9]+)\/index\.js';?\s*$/gm)].map(
  (m) => m[1]
);

/**
 * `// …` comments removed first: Calendar and CheckboxGroup explain their old
 * dead mapping in a comment inside the block. Same rule as
 * scripts/check-react-wrapper-contract.js `stripLineComments`.
 */
const stripLineComments = (src: string) => src.replace(/(^|[^:])\/\/.*$/gm, '$1');

/**
 * The body of `events: { … }` with every NESTED `{ … }` blanked out, so only
 * the map's own keys remain. Found by brace depth, not by a lazy regex:
 * `events: {}` must read as empty (a lazy `\{([\s\S]*?)\n\s*\}` runs on to
 * the `});` that closes createComponent), and the `value:` inside an inline
 * `CustomEvent<{ value: string }>` cast is not a mapping.
 */
function eventsBlock(src: string): string | null {
  const code = stripLineComments(src);
  const at = code.search(/events:\s*\{/);
  if (at === -1) return null;
  let depth = 0;
  let body = '';
  for (let i = code.indexOf('{', at); i < code.length; i += 1) {
    const ch = code[i];
    if (ch === '{') {
      depth += 1;
      if (depth > 1) body += ' ';
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return body;
      body += ' ';
    } else {
      body += depth === 1 ? ch : ' ';
    }
  }
  return null;
}

/** `reactProp: 'domEvent'` (any quote style, as in the static check). */
const MAPPING = /(?:^|[\s,])([A-Za-z0-9_]+)\s*:\s*(['"`])([^'"`]+)\2/g;
/** Every key of the map, whatever its value. */
const KEY = /(?:^|[\s,])([A-Za-z0-9_]+)\s*:/g;

/** Pull `events: { reactProp: 'domEvent', ... }` out of a wrapper's source. */
function parseEvents(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, prop, , domEvent] of (eventsBlock(src) ?? '').matchAll(MAPPING)) out[prop] = domEvent;
  return out;
}

/** Keys of the events map that `parseEvents` did not read as a string mapping. */
function unreadKeys(src: string): string[] {
  const parsed = parseEvents(src);
  return [...(eventsBlock(src) ?? '').matchAll(KEY)].map((m) => m[1]).filter((key) => !(key in parsed));
}

interface Wrapper {
  name: string;
  file: string;
  src: string;
  /** Undefined only when discovery is broken; the first test below names it. */
  Component: ComponentType<any>;
  events: Record<string, string>;
}

const wrappers: Wrapper[] = SHIPPED_DIRS.map((dir) => {
  const file = `./${dir}/${dir}.tsx`;
  const src = sources[file] ?? '';
  const name = src.match(/export const (AL[A-Za-z0-9]+)\s*=\s*createComponent\b/)?.[1] ?? `AL${dir}`;
  const Component = (shipped as Record<string, unknown>)[name] as ComponentType<any>;
  return { name, file, src, Component, events: parseEvents(src) };
});

afterEach(cleanup);

describe('@southleft/al-react wrapper runtime contract', () => {
  it('discovers every wrapper the package entry exports', () => {
    // A guard against this whole suite silently covering nothing: the exact
    // failure mode the spec's Findings section is about.
    expect(wrappers.length).toBeGreaterThanOrEqual(60);
    const unresolved = wrappers
      .filter((w) => !w.src || typeof w.Component === 'undefined')
      .map((w) => `${w.file}${w.src ? ` does not export ${w.name} from src/index.ts` : ' is missing'}`);
    expect(unresolved, 'src/index.ts exports a wrapper directory this suite cannot bind').toEqual([]);
  });

  it.each(wrappers.map((w) => [w.name, w] as const))(
    '%s renders an UPGRADED custom element (its tag is really registered)',
    async (_name, wrapper) => {
      const { element } = await render(<wrapper.Component />);
      expect(element, `${wrapper.name} rendered nothing`).toBeTruthy();
      // `localName`, NOT `tagName`: <al-heading> declares
      // `@property() accessor tagName` (heading.ts:39), which SHADOWS
      // Element.prototype.tagName, so `element.tagName` on that one wrapper
      // returns 'h2'. Reported separately; `localName` cannot be shadowed.
      const tag = element.localName;
      const ctor = customElements.get(tag);
      expect(ctor, `${tag} was never defined — register() failed silently`).toBeTruthy();
      // An unregistered tag yields HTMLUnknownElement/HTMLElement, not an
      // instance of the element class. This is what caught the MFE double-
      // registration bug in tests/mfe.spec.ts.
      expect(element instanceof (ctor as CustomElementConstructor)).toBe(true);
    }
  );

  const withEvents = wrappers.filter((w) => Object.keys(w.events).length > 0);

  it('reads every key of every events map (the parser misses nothing)', () => {
    // This used to pin `36 wrappers / 63 mappings`, numbers copied from
    // scripts/check-react-wrapper-contract.js. That was right for one tree and
    // wrong for the next PR that legitimately added an event. What it guarded
    // against is a parser that silently stops matching, which would shrink the
    // per-wrapper suite below to nothing and leave it green. This asserts that
    // directly, per wrapper, with no number to maintain: every key of an
    // `events: { … }` map must have been read as a `prop: 'domEvent'` mapping.
    const misses = wrappers.flatMap((w) => unreadKeys(w.src).map((key) => `${w.file}: ${key}`));
    expect(misses, 'events-map keys the parser could not read').toEqual([]);
    // ...and the per-wrapper suite below is not vacuous.
    expect(withEvents.length).toBeGreaterThanOrEqual(30);
  });

  it.each(withEvents.map((w) => [w.name, w] as const))(
    '%s delivers each mapped DOM event to its React prop',
    async (_name, wrapper) => {
      for (const [prop, domEvent] of Object.entries(wrapper.events)) {
        const spy = vi.fn();
        const { element } = await render(<wrapper.Component {...{ [prop]: spy }} />);

        await flush(async () => {
          element.dispatchEvent(new CustomEvent(domEvent, { detail: { probe: true }, bubbles: true, composed: true }));
        });

        expect(spy, `${wrapper.name}: prop \`${prop}\` never fired for '${domEvent}'`).toHaveBeenCalledTimes(1);
        expect((spy.mock.calls[0][0] as CustomEvent).type).toBe(domEvent);
        expect((spy.mock.calls[0][0] as CustomEvent).detail.probe).toBe(true);
        await cleanup();
      }
    }
  );

  it('does not fire a mapped prop for a DIFFERENT event name', async () => {
    // Without this, a wrapper that listened to everything would pass the test
    // above.
    const wrapper = withEvents[0];
    const [prop, domEvent] = Object.entries(wrapper.events)[0];
    const spy = vi.fn();
    const { element } = await render(<wrapper.Component {...{ [prop]: spy }} />);
    await flush(async () => {
      element.dispatchEvent(new CustomEvent(`${domEvent}-not-really`, { bubbles: true, composed: true }));
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
