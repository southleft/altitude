/**
 * GET STARTED — what a consumer must do before any component works, per
 * design system: install, load the stylesheets, register the elements by the
 * right path, wrap the app in a theme host.
 *
 * Two halves, the same split `migration.mjs` makes for the migration guide:
 *
 *   QUICK START  generated here, per context, from facts the repo already
 *                records — package names from each package.json, the export
 *                map's subpaths, this system's stylesheet id, its brand layer
 *                and whether that layer is installable. Nothing is typed per
 *                brand, so a third design system gets a correct page.
 *   THE MODEL    `.altitude/REGISTRATION.md`, the repo's single authoritative
 *                explanation of how elements get into `customElements`,
 *                rendered VERBATIM (HTML through a content collection in
 *                `content.config.ts`, Markdown through `registrationSource()`).
 *                A paraphrase of a registration rule is a broken page — the
 *                flag-timing rule in particular fails silently.
 *
 * WHY THIS PAGE EXISTS. Every component page's install line was a bare
 * side-effect import, which defines NOTHING unless `window.alAutoRegistry` was
 * set first (REGISTRATION.md, Path 1), and no page said which stylesheet to
 * load. An agent following the site produced pages of inert unknown elements.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './repo-root.mjs';
import { publishedName } from './packages.mjs';

const REPO_ROOT = repoRoot();

/** Repo-relative, forward slashes — the path the page cites to the reader. */
export const REGISTRATION_PATH = '.altitude/REGISTRATION.md';
/** The collection loader's base and pattern (see `content.config.ts`). */
export const REGISTRATION_DIR = '.altitude';
export const REGISTRATION_FILE = 'REGISTRATION.md';

const readPackageName = (root) => {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ...root.split('/'), 'package.json'), 'utf8')).name ?? null;
  } catch {
    return null;
  }
};

/** The React wrapper package a consumer installs: its workspace name, mapped to the published one. */
export const REACT_PACKAGE = publishedName(readPackageName('libs/al-react'));

/** The guide, or a stated reason there is none — same shape as `MIGRATION`. */
export const REGISTRATION = (() => {
  let source;
  try {
    source = fs.readFileSync(path.join(REPO_ROOT, ...REGISTRATION_PATH.split('/')), 'utf8');
  } catch (error) {
    return {
      available: false,
      reason: `No registration guide at ${REGISTRATION_PATH} in this checkout (${error.code ?? 'read failed'}).`,
      path: REGISTRATION_PATH,
      source: '',
      title: null,
    };
  }
  return {
    available: true,
    reason: null,
    path: REGISTRATION_PATH,
    source,
    title: source.match(/^#\s+(.+?)\s*$/m)?.[1] ?? null,
  };
})();

/** The guide as Markdown, verbatim. */
export function registrationSource() {
  return REGISTRATION.available ? REGISTRATION.source : `_${REGISTRATION.reason}_\n`;
}

/**
 * The quick start for ONE design system, as data both renderers share.
 *
 * Example components are taken from the context's registry (the first
 * documented component with a React wrapper, and `al-theme`), never typed, so
 * the snippet cannot name an element this system does not have.
 *
 * @returns {{ steps: { id: string, title: string, body: string[], code: { label: string, lang: string, text: string }[] }[],
 *   page: { lang: string, label: string, text: string } }}
 */
export function quickStart(context) {
  const { project, registry } = context;
  const pkg = project.npmPackage;
  const layer = project.brandLayer;
  const sheet = `${pkg}/project/${project.id}.css`;
  const main = `${pkg}/css/main.css`;
  const theme = registry.components.find((component) => component.tag === 'al-theme') ?? null;
  const sample =
    registry.components.find((component) => component.tag === 'al-button') ??
    registry.components.find((component) => component.react && component.tag !== 'al-theme') ??
    registry.components[0];
  const sampleTag = sample?.tag ?? 'al-button';
  const sampleImport = sample?.importPath ?? `${pkg}/components/button`;
  const themeImport = theme?.importPath ?? `${pkg}/components/theme`;
  const sampleClass = sample?.className ?? 'ALButton';
  const react = sample?.react ?? null;
  const superseded = Object.keys(layer?.supersedes ?? {});

  const steps = [
    {
      id: 'install',
      title: 'Install the package',
      body: [
        `The components ship in \`${pkg}\`${REACT_PACKAGE ? `; the React wrappers in \`${REACT_PACKAGE}\`` : ''}.`,
        ...(layer
          ? [
              layer.isPrivate
                ? `This system's brand layer, \`${layer.workspace}\`, is a PRIVATE workspace package (\`"private": true\`): it is consumed inside this repository and cannot be installed from a registry.`
                : `This system's brand layer ships in \`${layer.workspace}\`; install it beside the base package.`,
            ]
          : []),
      ],
      code: [
        { label: 'Web components', lang: 'sh', text: `pnpm add ${pkg}` },
        ...(REACT_PACKAGE ? [{ label: 'React', lang: 'sh', text: `pnpm add ${pkg} ${REACT_PACKAGE}` }] : []),
        ...(layer && !layer.isPrivate ? [{ label: 'Brand layer', lang: 'sh', text: `pnpm add ${layer.workspace}` }] : []),
      ],
    },
    {
      id: 'stylesheets',
      title: 'Load two stylesheets, once per page',
      body: [
        `\`css/main.css\` is the reset, the cascade layers, the base element styles and the utility classes. \`project/${project.id}.css\` is ${project.name}: every token, a light block and a dark block. Load main.css first. Without the system stylesheet every component renders under the base bundle, and there is no attribute that fixes it afterwards — \`<al-theme>\` has no \`brand\` attribute.`,
        'Package specifiers (`@…/css/main.css`) resolve through a bundler: Vite and Astro resolve them in a JS entry and in a Vite-processed `index.html`. Without a bundler, link the files inside the package — the export map serves `css/main.css` from `dist/css/main.css` and `project/*` from `dist/css/css/project/*` — and give the module imports an import map.',
      ],
      code: [
        { label: 'With a bundler (JS entry)', lang: 'js', text: `import '${main}';\nimport '${sheet}';` },
        {
          label: 'With a bundler (index.html, as Vite serves it)',
          lang: 'html',
          text: `<link rel="stylesheet" href="${main}" />\n<link rel="stylesheet" href="${sheet}" />`,
        },
        {
          label: 'Without a bundler (files in the package)',
          lang: 'html',
          text:
            `<link rel="stylesheet" href="/node_modules/${pkg}/dist/css/main.css" />\n` +
            `<link rel="stylesheet" href="/node_modules/${pkg}/dist/css/css/project/${project.id}.css" />`,
        },
      ],
    },
    {
      id: 'register',
      title: 'Register the elements — one path per document',
      body: [
        'Pick the path that matches what you are building, and do not mix two in one document (the full model is below).',
        '**Plain HTML, Astro, Svelte, Angular.** Set `window.alAutoRegistry = true` in an inline `<script>` in `<head>`, BEFORE any module script, then import each component you use. ESM imports are hoisted, so setting the flag from application code is too late: the imports then define nothing.',
        `**React.** Import the wrappers from \`${REACT_PACKAGE ?? 'the React package'}\` and set no flag: each wrapper registers its own element under a version-suffixed tag.`,
        `**Micro-frontends.** Skip the flag and call \`registerAltitude\` with a suffix AND the elements to define. Without a suffix it throws in development and defines nothing in production.`,
        ...(superseded.length
          ? [
              `**Brand-layer order.** ${project.shortName} replaces ${superseded.map((tag) => `\`<${tag}>\``).join(', ')} with its own implementation under the SAME tag. \`customElements.define\` is first-come and cannot be undone, so the brand layer's modules must evaluate before any base module that defines those tags — import \`${layer.workspace}/components/<name>\` for them, never the base module as well.`,
            ]
          : []),
      ],
      code: [
        {
          label: 'Plain HTML / Astro / Svelte / Angular',
          lang: 'html',
          text:
            `<script>window.alAutoRegistry = true;</script>\n` +
            `<script type="module">\n  import '${themeImport}';\n  import '${sampleImport}';\n</script>`,
        },
        ...(REACT_PACKAGE && react
          ? [
              {
                label: 'React',
                lang: 'jsx',
                text:
                  `import '${main}';\nimport '${sheet}';\n` +
                  `import { ALTheme, ${react} } from '${REACT_PACKAGE}';\n\n` +
                  `export const App = () => (\n  <ALTheme colorScheme="light">\n    <${react}>Save</${react}>\n  </ALTheme>\n);`,
              },
            ]
          : []),
        {
          label: 'Micro-frontend',
          lang: 'js',
          text:
            `import { registerAltitude } from '${pkg}/directives/register';\n` +
            `import { ${sampleClass} } from '${sampleImport}';\n\n` +
            `// Defines <${sampleTag}-1-0-0>; returns Map<'${sampleTag}', '${sampleTag}-1-0-0'>.\n` +
            `registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [[${sampleClass}.el, ${sampleClass}]]);`,
        },
      ],
    },
    {
      id: 'theme',
      title: 'Wrap the app in one theme host',
      body: [
        '`<al-theme>` sets the colour mode and the density, contrast, motion and shape axes for everything inside it. It renders no box of its own. Wrap the app once at the root; nest another host only to change an axis for one region.',
        `With no mode set anywhere, \`<al-theme>\` renders \`light\`. The stylesheet's own \`:root\` block carries the dark values, so a page with no theme host at all renders dark tokens. Set \`data-al-color-scheme\` on \`<html>\` as well if the page background must follow the mode.`,
      ],
      code: [{ label: 'HTML', lang: 'html', text: `<al-theme color-scheme="light">\n  <${sampleTag}>Save</${sampleTag}>\n</al-theme>` }],
    },
  ];

  // The whole thing as one `index.html` served by Vite — the shape of the
  // repo's own plain-HTML fixture (`apps/web-components/index.html`), which CI
  // builds, so this is a page known to work rather than one assembled here.
  const page = {
    lang: 'html',
    label: 'index.html, served by Vite',
    text: [
      '<!doctype html>',
      '<html lang="en" data-al-color-scheme="light">',
      '  <head>',
      '    <meta charset="utf-8" />',
      `    <link rel="stylesheet" href="${main}" />`,
      `    <link rel="stylesheet" href="${sheet}" />`,
      '    <script>window.alAutoRegistry = true;</script>',
      '    <script type="module">',
      `      import '${themeImport}';`,
      `      import '${sampleImport}';`,
      '    </script>',
      '  </head>',
      '  <body>',
      '    <al-theme color-scheme="light">',
      `      <${sampleTag}>Save</${sampleTag}>`,
      '    </al-theme>',
      '  </body>',
      '</html>',
    ].join('\n'),
  };

  return { steps, page };
}
