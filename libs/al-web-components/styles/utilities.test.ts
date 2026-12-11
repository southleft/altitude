import { afterEach, describe, expect, it } from 'vitest';
// Compiled to a CSS string (the rewrite-scss-imports plugin adds `?inline`):
// the exact stylesheet that ships as css/main.css, utilities included.
import mainCss from './main.scss';

/**
 * Render `body` into a fresh, fixed-size iframe styled only by main.css (plus
 * `extraCss`). The runner's own document is not a clean page and its viewport
 * is narrow, so measured layout is only honest in a frame of a known width.
 */
const frames: HTMLIFrameElement[] = [];
async function pageWith(body: string, { width = 1280, extraCss = '' } = {}) {
  const frame = document.createElement('iframe');
  frames.push(frame);
  frame.style.cssText = `width: ${width}px; height: 800px; border: 0;`;
  frame.srcdoc = `<!doctype html><html><head><style>${mainCss.toString()}</style><style>${extraCss}</style></head><body>${body}</body></html>`;
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
  document.body.append(frame);
  await loaded;
  return frame.contentDocument!;
}

afterEach(() => {
  frames.splice(0).forEach((f) => f.remove());
});

const box = (doc: Document, id: string) => doc.getElementById(id)!.getBoundingClientRect();
const tracks = (doc: Document, id: string) =>
  getComputedStyle(doc.getElementById(id)!).gridTemplateColumns.split(' ').filter(Boolean);

/**
 * A cell holding a block whose content is far wider than the cell — the shape
 * of `<section class="al-u-grid__item"><al-layout><al-table>`: a plain block
 * (so it has a min-content floor) around a scroller around 2000px of table.
 */
const WIDE_CELL = `
  <div id="grid" class="al-u-grid">
    <section id="cell" class="al-u-grid__item col:8">
      <div id="content">
        <div id="scroller" style="overflow-x: auto"><div style="inline-size: 2000px; block-size: 20px"></div></div>
      </div>
    </section>
    <div id="right" class="al-u-grid__item col:4">neighbour</div>
  </div>`;

describe('grid utilities: a wide child cannot blow out its cell', () => {
  it('an auto inner track lets the content overflow onto the neighbour (control)', async () => {
    // What `.al-u-grid__item` did before `grid-auto-columns: minmax(0, auto)`.
    const doc = await pageWith(WIDE_CELL, { extraCss: '.al-u-grid__item { grid-auto-columns: auto; }' });
    expect(box(doc, 'content').width).toBeGreaterThanOrEqual(2000);
    expect(box(doc, 'content').right).toBeGreaterThan(box(doc, 'right').left);
  });

  it('keeps the content inside the cell and scrolls it there', async () => {
    const doc = await pageWith(WIDE_CELL);
    const cell = box(doc, 'cell');
    const content = box(doc, 'content');
    expect(content.width).toBeCloseTo(cell.width, 0);
    expect(content.right).toBeLessThanOrEqual(box(doc, 'right').left);
    const scroller = doc.getElementById('scroller')!;
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
  });

  it('keeps implicit-column tracks equal when one child is wide', async () => {
    const doc = await pageWith(`
      <div id="grid" class="al-u-grid cols:6@md">
        <div id="a"><div style="inline-size: 2000px; block-size: 20px"></div></div>
        <div id="b">b</div>
      </div>`);
    const [first, second] = tracks(doc, 'grid');
    expect(first).toBe(second);
    expect(box(doc, 'a').right).toBeLessThanOrEqual(box(doc, 'b').left);
  });

  it('gives a consumer-declared template on a cell precedence over the guard', async () => {
    // The guard is `grid-auto-columns`, so it never competes with a cell's own
    // `grid-template-columns`.
    const doc = await pageWith('<div class="al-u-grid"><div id="cell" class="al-u-grid__item col:12 split"><i></i><i></i></div></div>', {
      extraCss: '.split { grid-template-columns: 1fr 3fr; }',
    });
    expect(tracks(doc, 'cell')).toHaveLength(2);
  });
});

describe('grid utilities: content-sized implicit tracks survive the 0 floor', () => {
  // The floor guards (`grid-auto-columns: minmax(0, auto)` on the bare grid and
  // on a cell) must not turn implicit tracks into `fr` tracks: an `fr` track
  // swallows the free space, so `justify-content` / `place-content` have
  // nothing left to distribute and a consumer's lower-precedence template loses.
  it('`--justify-center` centres the content of a bare grid', async () => {
    const doc = await pageWith('<div id="grid" class="al-u-grid al-u-grid--justify-center"><div id="item">Item</div></div>');
    const item = box(doc, 'item');
    expect(item.width).toBeLessThan(200);
    const grid = box(doc, 'grid');
    expect(item.left + item.width / 2).toBeCloseTo(grid.left + grid.width / 2, 0);
  });

  it('`--justify-end` packs the content of a bare grid to the end', async () => {
    const doc = await pageWith('<div id="grid" class="al-u-grid al-u-grid--justify-end"><div id="item">Item</div></div>');
    const item = box(doc, 'item');
    expect(item.width).toBeLessThan(200);
    expect(item.right).toBeCloseTo(box(doc, 'grid').right, 0);
  });

  it('a bare grid with `grid-auto-flow: column` keeps content-sized, evenly stretched tracks', async () => {
    const doc = await pageWith('<div id="grid" class="al-u-grid" style="grid-auto-flow: column"><div>a</div><div>bb</div><div>ccc</div></div>');
    const sizes = tracks(doc, 'grid').map(parseFloat);
    expect(sizes).toHaveLength(3);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(50);
  });

  it('a layered consumer template on a bare grid still applies (Tailwind `@layer utilities`)', async () => {
    const doc = await pageWith('<div id="grid" class="al-u-grid cols-3"><div></div><div></div><div></div></div>', {
      extraCss: '@layer utilities { .cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); } }',
    });
    expect(tracks(doc, 'grid')).toHaveLength(3);
  });

  it('still holds a wide child of a bare grid to the container width', async () => {
    const doc = await pageWith('<div id="grid" class="al-u-grid"><div id="item"><div style="inline-size: 2000px; block-size: 20px"></div></div></div>');
    expect(box(doc, 'item').width).toBeCloseTo(box(doc, 'grid').width, 0);
  });

  it('a cell with `place-content: center` centres its content', async () => {
    const doc = await pageWith('<div class="al-u-grid"><div id="cell" class="al-u-grid__item col:4 tile"><span id="value">42</span></div></div>', {
      extraCss: '.tile { place-content: center; }',
    });
    const cell = box(doc, 'cell');
    const value = box(doc, 'value');
    expect(value.width).toBeLessThan(cell.width / 2);
    expect(value.left + value.width / 2).toBeCloseTo(cell.left + cell.width / 2, 0);
  });

  it('a cell laid out as an icon + label row keeps content-sized columns', async () => {
    const doc = await pageWith(
      '<div class="al-u-grid"><div id="cell" class="al-u-grid__item col:12 row"><i style="display:block;inline-size:24px;block-size:24px"></i><span id="label">Label</span></div></div>',
      { extraCss: '.row { grid-auto-flow: column; justify-content: start; }' },
    );
    const [icon] = tracks(doc, 'cell').map(parseFloat);
    expect(icon).toBeCloseTo(24, 0);
    expect(box(doc, 'label').left).toBeLessThan(200);
  });
});

describe('grid utilities: the bare class spellings', () => {
  it('`cols:N` without a breakpoint is a real class', async () => {
    // With a null suffix the generator only ever emitted `cols:N@`, so the
    // documented `cols:6` matched nothing and the grid stayed one column.
    const doc = await pageWith('<div id="grid" class="al-u-grid cols:6"><div></div><div></div><div></div><div></div></div>');
    expect(tracks(doc, 'grid')).toHaveLength(2);
  });

  it('a breakpoint class still overrides the bare one', async () => {
    const doc = await pageWith('<div id="grid" class="al-u-grid cols:12 cols:3@md"><div></div><div></div></div>');
    expect(tracks(doc, 'grid')).toHaveLength(4);
  });

  it('`offset:N` without a breakpoint is a real class', async () => {
    const doc = await pageWith('<div class="al-u-grid"><div id="item" class="al-u-grid__item col:3 offset:4"></div></div>');
    expect(getComputedStyle(doc.getElementById('item')!).gridColumnStart).toBe('4');
  });

  it('only emits `cols:N` where N divides the 12 tracks', async () => {
    // `cols:5` would be `repeat(2.4, ...)` — invalid CSS — so it is not emitted.
    const css = mainCss.toString();
    expect(css).not.toMatch(/repeat\(\d+\.\d+/);
    expect(css).not.toMatch(/cols\\:5/);
  });
});

describe('.al-u-tabular-nums', () => {
  const numeric = (doc: Document, id: string) => getComputedStyle(doc.getElementById(id)!).fontVariantNumeric;

  it('turns on tabular figures', async () => {
    const doc = await pageWith('<span id="n" class="al-u-tabular-nums">1,234.50</span>');
    expect(numeric(doc, 'n')).toBe('tabular-nums');
  });

  it('composes with a type class on the same element (whose `font` shorthand resets it)', async () => {
    const doc = await pageWith(`
      <span id="paired" class="al-u-tabular-nums al-u-recipe-typography-body-sm">1,234.50</span>
      <span id="control" class="al-u-recipe-typography-body-sm">1,234.50</span>`);
    expect(numeric(doc, 'paired')).toBe('tabular-nums');
    expect(numeric(doc, 'control')).toBe('normal');
  });

  it('inherits to plain descendants', async () => {
    const doc = await pageWith('<div class="al-u-tabular-nums"><p><strong id="n">42</strong></p></div>');
    expect(numeric(doc, 'n')).toBe('tabular-nums');
  });
});
