import { test } from 'node:test';
import assert from 'node:assert/strict';
import { glyphFiles, rewriteGlyphImports } from '../src/lib/glyph-imports.mjs';

const BARREL = `import { default as default2 } from "../../icon-glyphs/gear-AAA.js";
import { default as default3 } from "../../icon-glyphs/package-BBB.js";
export {
  default2 as gear,
  default3 as packageIcon
};`;

test('the glyph map is read from the built barrel', () => {
  assert.deepEqual([...glyphFiles(BARREL)], [['gear', 'gear-AAA.js'], ['packageIcon', 'package-BBB.js']]);
});

test('a barrel import becomes one direct import per glyph, aliases kept', () => {
  const out = rewriteGlyphImports(
    "import { gear, packageIcon as box } from '@southleft/al-web-components/components/icon/glyphs';",
    glyphFiles(BARREL)
  );
  assert.equal(
    out,
    "import gear from '@southleft/al-web-components/icon-glyphs/gear-AAA.js';\nimport box from '@southleft/al-web-components/icon-glyphs/package-BBB.js';"
  );
});

test('an unknown glyph keeps the original import and is reported', () => {
  const warnings = [];
  const out = rewriteGlyphImports(
    "import { gear, nope } from '@southleft/al-web-components/components/icon/glyphs';",
    glyphFiles(BARREL),
    (w) => warnings.push(w)
  );
  assert.equal(out, null);
  assert.match(warnings[0], /nope/);
});
