import { afterEach, describe, expect, it } from 'vitest';
// Compiled to a CSS string (the rewrite-scss-imports plugin adds `?inline`):
// the exact stylesheet that ships as css/main.css.
import mainCss from './main.scss';

/**
 * Render the global stylesheet into a fresh iframe. The test runner's own
 * document is not a clean page (the runner styles its body), so a UA-default
 * page is the only honest place to observe what main.css does to <body>.
 */
const frames: HTMLIFrameElement[] = [];
async function pageWith(css: string, extraCss = '') {
  const frame = document.createElement('iframe');
  frames.push(frame);
  frame.srcdoc = `<!doctype html><html><head><style>${css}</style><style>${extraCss}</style></head><body><p>x</p></body></html>`;
  const loaded = new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }));
  document.body.append(frame);
  await loaded;
  return frame.contentDocument!;
}

afterEach(() => {
  frames.splice(0).forEach((f) => f.remove());
});

describe('global base styles (css/main.css)', () => {
  it('a bare page has the UA 8px body margin (control)', async () => {
    const doc = await pageWith('');
    expect(getComputedStyle(doc.body).marginTop).toBe('8px');
  });

  it("resets the browser's default body margin", async () => {
    // Without it the UA's 8px body margin inset full-width bars such as
    // al-header and al-footer from the viewport edges.
    const doc = await pageWith(mainCss.toString());
    const cs = getComputedStyle(doc.body);
    expect(cs.marginTop).toBe('0px');
    expect(cs.marginRight).toBe('0px');
    expect(cs.marginBottom).toBe('0px');
    expect(cs.marginLeft).toBe('0px');
  });

  it('keeps the reset overridable by unlayered consumer CSS', async () => {
    // The reset lives in the `al.reset` layer, so any unlayered author rule
    // wins without !important.
    const doc = await pageWith(mainCss.toString(), 'body { margin: 3px; }');
    expect(getComputedStyle(doc.body).marginTop).toBe('3px');
  });
});

describe('the hidden attribute (css/main.css)', () => {
  /** A page whose body holds `markup`, styled by main.css plus `extraCss`. */
  async function hiddenPage(css: string, markup: string, extraCss = '') {
    const doc = await pageWith(css, extraCss);
    doc.body.innerHTML = markup;
    return doc;
  }
  const display = (doc: Document, id: string) => getComputedStyle(doc.getElementById(id)!).display;

  it('a bare page lets any author display beat [hidden] (control)', async () => {
    // The bug this rule exists for: the UA's `[hidden] { display: none }` loses
    // to every author `display`, so a hidden element with one keeps rendering.
    const doc = await hiddenPage('', '<div id="h" hidden></div>', '#h { display: flex; }');
    expect(display(doc, 'h')).toBe('flex');
  });

  it('hides elements whose classes set a display — including the grid utilities', async () => {
    // `.al-u-grid` declares `display: grid !important` and `.al-u-grid__item`
    // `display: grid`; neither may un-hide an element.
    const doc = await hiddenPage(
      mainCss.toString(),
      `<div id="grid" class="al-u-grid" hidden></div>
       <div id="item" class="al-u-grid__item col:6" hidden></div>
       <div id="gap" class="al-u-gap-lg" hidden></div>
       <div id="inline" style="display: flex" hidden></div>`,
    );
    for (const id of ['grid', 'item', 'gap', 'inline']) expect(display(doc, id)).toBe('none');
  });

  it('beats consumer CSS, layered or not, even with !important', async () => {
    // Important declarations in the FIRST layer outrank every later layer and
    // all unlayered importants, so no stylesheet can un-hide by accident.
    const doc = await hiddenPage(
      mainCss.toString(),
      '<div id="a" class="card" hidden></div><div id="b" class="tile" hidden></div>',
      '.card { display: block !important; } @layer app { .tile { display: grid !important; } }',
    );
    expect(display(doc, 'a')).toBe('none');
    expect(display(doc, 'b')).toBe('none');
  });

  it('leaves hidden="until-found" its box so find-in-page can reveal it', async () => {
    const doc = await hiddenPage(
      mainCss.toString(),
      '<div id="found" class="panel" hidden="until-found">Searchable</div>',
      '.panel { display: flex; }',
    );
    expect(display(doc, 'found')).toBe('flex');
  });

  it('does not touch elements without the attribute', async () => {
    const doc = await hiddenPage(mainCss.toString(), '<div id="shown" class="al-u-grid"></div>');
    expect(display(doc, 'shown')).toBe('grid');
  });
});
