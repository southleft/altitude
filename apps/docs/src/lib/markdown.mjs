/**
 * Markdown renderings of the generated pages.
 *
 * Every renderer takes a design-system CONTEXT (`context.mjs` — one project,
 * its scoped registry, its site copy and its href builder) and defaults to the
 * site at the root, so Southleft's Markdown describes Southleft's 21 components
 * under Southleft's name without a second set of renderers existing.
 *
 * Every docs page is also served as Markdown at the same URL plus `.md`
 * (`/docs/components/button` → `/docs/components/button.md`), and the same
 * renderers feed the machine artifacts in `artifacts.mjs` (`llms-full.txt` and
 * `llms-components.txt`). Both read the registry, so the Markdown an
 * agent fetches and the HTML a human reads are the same facts rendered twice —
 * there is no second copy of the content to drift.
 */
import { brandOverrides, breakpointScale } from './tokens.mjs';
import {
  aliasText,
  axisText,
  componentTokensFor,
  groupPath,
  legacyHookSuccessors,
  primitiveTiers,
  recipeTiers,
  renameOf,
  semanticTiers,
  tierSummary,
  typeRoles,
} from './token-tiers.mjs';
import {
  CHOREOGRAPHY_COUNT,
  MOTION_TOKEN_COUNT,
  PRESET_COUNT,
  choreographyTokens,
  durationScale,
  easingCurves,
  motionAxis,
  presetShapes,
  travelDistances,
} from './motion.mjs';
import {
  ICONS,
  ICON_CATEGORIES,
  ICON_COUNT,
  LEGACY_COUNT,
  LEGACY_ELEMENTS,
  categoryCounts,
} from './icons.mjs';
import {
  breakpoints,
  gapClasses,
  gapModifiers,
  gridAlignmentClasses,
  gridPatterns,
  numericClasses,
  typographyClasses,
  utilityCount,
  visibilityClasses,
} from './utilities.mjs';
import {
  MANIFEST_PATH,
  MIGRATION_CAPABILITIES,
  MIGRATION_MANIFEST,
  MIGRATION_STATES,
  SCHEMA_PATH,
  maturityRows,
  maturitySummary,
} from './maturity.mjs';
import { MIGRATION, migrationSource } from './migration.mjs';
import { DEFAULT_CONTEXT } from './context.mjs';
import { DEFAULT_PROJECT } from './projects.mjs';
import { guidanceFor, guidanceMarkdown } from './guidance.mjs';
import { exampleFor } from './examples.mjs';
import { figmaMappingFor, codeConnectFor } from './contracts.mjs';
import {
  DRIFT_BASIS,
  PARITY_AVAILABLE,
  PARITY_FAILURES,
  figmaLinkFor,
  parityDisplay,
  parityForProject,
  propertyComparison,
  untrackedNoteFor,
} from './parity.mjs';
import { A11Y_REPORT, a11yFor } from './a11y.mjs';
import { REACT_PACKAGE, REGISTRATION, quickStart, registrationSource } from './registration.mjs';
import { patternsFor } from './patterns.mjs';
import { unreleasedSentence } from './packages.mjs';

const table = (headers, rows) =>
  rows.length
    ? [
        `| ${headers.join(' | ')} |`,
        `| ${headers.map(() => '---').join(' | ')} |`,
        ...rows.map((cells) => `| ${cells.map((c) => String(c).replace(/\|/g, '\\|')).join(' | ')} |`),
      ].join('\n')
    : '_None declared in the manifest._';

/**
 * One component, as Markdown — the page's whole content, not only its API.
 *
 * Section order mirrors the HTML page: summary → guidance → install → API →
 * Figma → accessibility → example. The last three used to exist on the HTML
 * page only (parity panel, checks panel, playground), so an agent reading the
 * `.md` twin, `llms-components.txt` or `llms-full.txt` got the props and never
 * learned whether Figma agrees, what was measured, or what the component looks
 * like in markup. Each is read from the same module the HTML panel renders, so
 * the two surfaces cannot disagree.
 *
 * `guidanceEntries` is the loaded `guidance` content collection, threaded in by
 * the caller because `getCollection()` is only reachable from an Astro route
 * (see `guidance.mjs`). It defaults to empty so a caller that has no collection
 * to hand — a Node script, a test — still renders every other section; the
 * guidance block then states that none is authored rather than vanishing.
 *
 * ASYNC because the example is the component's own story, evaluated
 * (`examples.mjs`).
 */
export async function componentMarkdown(component, context = DEFAULT_CONTEXT, guidanceEntries = []) {
  const { project, site } = context;
  const guidance = guidanceFor(guidanceEntries, component, project);
  const example = await exampleFor(component);
  const figma = figmaMappingFor(project.id, component.tag);
  const figmaLink = figmaLinkFor(component.tag, project);
  const summary = component.summary || guidance?.purpose || '';

  const lines = [
    `# ${component.name}`,
    '',
    `In ${site.fullName}, rendered under \`project/${project.id}.css\`.`,
    '',
    `\`<${component.tag}>\`${component.react ? ` · React: \`<${component.react}>\`` : ''}${
      component.status ? ` · status: ${component.status}` : ''
    } · tier: ${component.tier}${figmaLink ? ` · Figma: [${figmaLink.setName}](${figmaLink.href})` : ''}`,
    '',
    summary ||
      `Generated from the custom elements manifest: ${component.props.length} properties, ${component.slots.length} slots, ${component.events.length} events. No description has been written for this component.`,
    '',
    ...(component.deprecationNote ? [`**Deprecated.** ${component.deprecationNote}`, ''] : []),
    // Guidance sits ahead of the API, mirroring the HTML page order. The
    // judgement about whether to use a component belongs before its attribute
    // table, for an agent as much as for a reader.
    ...guidanceMarkdown(guidance),
    ...installMarkdown(component, context),
    `## Properties (${component.props.length})`,
    '',
    'Attributes, settable in markup. Names are case-insensitive in HTML (`isDisabled` is the `isdisabled` attribute).' +
      (figma ? ' The Figma column is the property this maps to in the Figma set, from the component contract.' : ''),
    '',
    table(
      ['Prop', 'Type', 'Default', ...(figma ? ['Figma'] : []), 'Description'],
      component.props.map((p) => [
        `\`${p.name}\`${p.deprecated ? ' (deprecated)' : ''}`,
        `\`${p.type}\``,
        `\`${p.default}\``,
        ...(figma ? [figma.get(p.name)?.label ?? 'not in the contract'] : []),
        `${p.deprecated ? `**Deprecated** — ${p.deprecated} ` : ''}${p.description.replace(/\n+/g, ' ')}`.trim() || '—',
      ]),
    ),
    '',
  ];

  if (component.jsProps.length || component.elementReferences.length) {
    lines.push(
      `## Properties (JS only) (${component.jsProps.length})`,
      '',
      ...(component.jsProps.length
        ? [
            'Public fields with NO attribute: set or read them from JavaScript (`el.selectedRowKeys = […]`), never in markup.',
            '',
            table(
              ['Property', 'Type', 'Access', 'Description'],
              component.jsProps.map((p) => [
                `\`${p.name}\`${p.deprecated ? ' (deprecated)' : ''}`,
                `\`${p.type}\``,
                p.readonly ? 'read-only' : 'read / write',
                `${p.deprecated ? `**Deprecated** — ${p.deprecated} ` : ''}${p.description}`.trim() || '—',
              ]),
            ),
          ]
        : ['None: every public property of this component has an attribute (above).']),
      '',
      ...(component.elementReferences.length
        ? [
            `Also public in the manifest, and NOT API: ${component.elementReferences
              .map((name) => `\`${name}\``)
              .join(', ')} — element references the component keeps on its own render tree. Do not set them.`,
            '',
          ]
        : []),
    );
  }

  lines.push(
    '## Slots',
    '',
    table(
      ['Slot', 'Description'],
      component.slots.map((s) => [`\`${s.name}\``, s.description || '—']),
    ),
    '',
    '## Events',
    '',
    table(
      ['Event', 'Type', 'Description'],
      component.events.map((e) => [`\`${e.name}\``, `\`${e.type}\``, e.description || '—']),
    ),
  );

  if (component.cssParts.length) {
    lines.push(
      '',
      '## CSS parts',
      '',
      table(
        ['Part', 'Description'],
        component.cssParts.map((p) => [`\`${p.name}\``, p.description || '—']),
      ),
    );
  }
  lines.push('', ...componentTokensMarkdown(component, context));
  const authoredProperties = component.cssProperties.filter((p) => !p.name.startsWith('--al-component-'));
  if (authoredProperties.length) {
    const successors = legacyHookSuccessors(component);
    lines.push(
      '',
      '## CSS custom properties',
      '',
      ...(successors.size
        ? ['Hand-written v2 hooks. Each still works through v3, inside the generated component token named in the last column; prefer setting that token.', '']
        : []),
      table(
        ['Property', 'Default', 'Description', ...(successors.size ? ['Inside'] : [])],
        authoredProperties.map((p) => [
          `\`${p.name}\``,
          `\`${p.default}\``,
          p.description || '—',
          ...(successors.size ? [(successors.get(p.name) ?? []).map((n) => `\`${n}\``).join(', ') || '—'] : []),
        ]),
      ),
    );
  }
  if (component.methods.length) {
    lines.push(
      '',
      '## Public methods',
      '',
      table(
        ['Method', 'Description'],
        component.methods.map((m) => [
          `\`${m.name}()\`${m.deprecated ? ' (deprecated)' : ''}`,
          `${m.deprecated ? `**Deprecated** — ${m.deprecated} ` : ''}${m.description}`.trim() || '—',
        ]),
      ),
    );
  }

  lines.push('', ...figmaMarkdown(component, context), ...accessibilityMarkdown(component), ...exampleMarkdown(component, example));
  lines.push(`Source: \`${component.libraryRootRelative}/${component.modulePath}\``, '');
  return lines.join('\n');
}

/**
 * The install section — the three registration paths, not one import line.
 *
 * A bare side-effect import defines NOTHING unless `window.alAutoRegistry` was
 * set inline in `<head>` first (`.altitude/REGISTRATION.md`, Path 1), and no
 * component works without its design system's stylesheet. The old section was
 * one import line and therefore not runnable; this is the shortest complete
 * statement, with the full model on the Get started page.
 */
function installMarkdown(component, context) {
  const { project, site } = context;
  const pkg = project.npmPackage;
  const layer = project.brandLayer && component.libraryWorkspace === project.brandLayer.workspace ? project.brandLayer : null;
  return [
    '## Install',
    '',
    ...(component.unreleased ? [`> **${unreleasedSentence(component.unreleased)}**`, ''] : []),
    `Load \`${pkg}/css/main.css\` and then \`${pkg}/project/${project.id}.css\` once per page, then register by ONE ` +
      `of these paths (never two in one document). The full model: [Get started](${site.url}/get-started).`,
    '',
    '```html',
    '<!-- Plain HTML / Astro / Svelte / Angular: the flag goes inline in <head>, BEFORE any module script -->',
    '<script>window.alAutoRegistry = true;</script>',
    `<script type="module">import '${component.importPath}';</script>`,
    '```',
    '',
    ...(component.react && REACT_PACKAGE
      ? [
          '```jsx',
          '// React: the wrapper registers a version-suffixed element itself; set no flag',
          `import { ${component.react} } from '${REACT_PACKAGE}';`,
          '```',
          '',
        ]
      : []),
    '```js',
    '// Micro-frontend: own the tag namespace; a suffix AND the elements are required',
    `import { registerAltitude } from '${pkg}/directives/register';`,
    `import { ${component.className} } from '${component.importPath}';`,
    `registerAltitude({ mode: 'versioned', suffix: '1-0-0' }, [[${component.className}.el, ${component.className}]]);`,
    '```',
    '',
    ...(layer
      ? [
          `This component ships in ${site.fullName}'s brand layer (\`${layer.workspace}\`${layer.isPrivate ? ', a private workspace package' : ''}).` +
            (Object.keys(layer.supersedes ?? {}).includes(component.tag)
              ? ` It REPLACES the base \`<${component.tag}>\` under the same tag: import this module, never the base one as well, and evaluate it before any base module that defines \`<${component.tag}>\` — \`customElements.define\` is first-come.`
              : ''),
          '',
        ]
      : []),
  ];
}

/** The Figma section — the parity panel, the contract mapping and Code Connect, as text. */
function figmaMarkdown(component, context) {
  const { project } = context;
  const rows = parityForProject(component.tag, project);
  const codeConnect = codeConnectFor(project.id, component.tag);
  const lines = ['## Figma', ''];
  if (!PARITY_AVAILABLE) {
    lines.push(`Parity could not be computed for this build: ${PARITY_FAILURES.map((f) => f.reason).join('; ')}`, '');
  } else if (rows.length === 0) {
    lines.push(untrackedNoteFor(component, project).text, '');
  }
  for (const row of rows) {
    const display = parityDisplay(row);
    const comparison = propertyComparison(row);
    const link = figmaLinkFor(component.tag, project);
    lines.push(
      `- Figma file: ${row.figmaFileName ? `“${row.figmaFileName}”` : 'this project’s file'}${
        row.figmaFileName && row.figmaFileName !== row.projectName ? ` (${row.projectName})` : ''
      }`,
      `- Set: ${row.figmaSetName ? `“${row.figmaSetName}”${row.figmaSetAbsent ? ' — NOT FOUND in the file at the last read' : ''}` : 'none mapped'}` +
        `${link ? ` · [open in Figma](${link.href}) · node \`${row.figmaNodeId}\`` : ''}`,
      `- Status: **${display.label}** (engine: \`${row.status}\`) — ${display.blurb}`,
      `- Decided by: ${DRIFT_BASIS[row.driftBasis]?.label ?? row.driftBasis}; last confirmed sync: ${row.lastSyncDate ? row.lastSyncDate.slice(0, 10) : 'never'}; Figma side: ${
        row.figmaSetAbsent ? 'set not found' : row.figmaObserved ? 'observed' : row.observationProvenance === 'stale-file' ? 'stale (read from a different file)' : 'never observed'
      }`,
      `- Property comparison: ${
        comparison.state === 'none'
          ? 'not available (no canvas facts for this set)'
          : comparison.state === 'not-compared'
            ? 'ran over zero facts — NOT a 1:1 result'
            : comparison.count === 0
              ? `1:1 on every compared property${row.disagreementSource === 'projection' ? ' (from the tracked canvas projection)' : ''}`
              : `${comparison.count} disagreement${comparison.count === 1 ? '' : 's'}${row.disagreementSource === 'projection' ? ' (from the tracked canvas projection)' : ''}`
      }`,
      `- Code Connect: ${codeConnect.state === 'generated' ? `generated for ${codeConnect.surfaces.join(' and ')} (${codeConnect.files.map((f) => `\`${f}\``).join(', ')}). ${codeConnect.reason}` : codeConnect.reason}`,
      '',
    );
    if (row.contractDiff?.mismatches?.length) {
      lines.push(
        table(
          ['Property', 'Difference', 'Code options / Figma options'],
          row.contractDiff.mismatches.map((m) => [
            `\`${m.property}\``,
            m.kind === 'option-count' ? 'different number of variant values' : m.kind,
            `${m.codeOptions} / ${m.figmaOptions}`,
          ]),
        ),
        '',
      );
    }
    if (comparison.state === 'compared' && comparison.count > 0) {
      lines.push(
        table(
          ['Property', 'Dimension', 'Disagreement', 'Code', 'Figma canvas'],
          row.disagreements.map((d) => [
            `\`${d.key}\``,
            d.dimension,
            d.kind,
            Array.isArray(d.code) ? d.code.join(', ') : d.code ?? '—',
            Array.isArray(d.canvas) ? d.canvas.join(', ') : d.canvas ?? '—',
          ]),
        ),
        '',
      );
    }
    if (row.note) lines.push(row.note, '');
  }
  if (!rows.length) {
    lines.push(`Code Connect: ${codeConnect.state === 'generated' ? `generated (${codeConnect.files.join(', ')})` : codeConnect.reason}`, '');
  }
  return lines;
}

/** The accessibility section — the checks panel, as text. */
function accessibilityMarkdown(component) {
  const checks = a11yFor(component);
  const lines = ['## Accessibility', ''];
  if (!A11Y_REPORT.available) {
    return [...lines, `NOT MEASURED — ${A11Y_REPORT.reason} Regenerate with \`${A11Y_REPORT.command}\`.`, ''];
  }
  if (!checks.measured) return [...lines, `NOT MEASURED — ${checks.reason}`, ''];
  lines.push(
    `Measured ${A11Y_REPORT.generated.slice(0, 10)} with axe ${A11Y_REPORT.source.axeVersion} (${A11Y_REPORT.source.axeTags.join(', ')}) ` +
      `on ${checks.storyCount} ${checks.storyCount === 1 ? 'story' : 'stories'}${checks.surfaceNote ? ` — ${checks.surfaceNote.replace(/\.$/, '')}` : ''}. ` +
      'A missing result is not a pass, and this is not a certification.',
    '',
    table(
      ['Check', 'State', 'Evidence', 'Detail'],
      checks.rows.map((row) => [row.label, row.state.toUpperCase(), row.evidence, row.detail ?? '—']),
    ),
    '',
  );
  const violations = [...checks.violations, ...checks.contrastViolations];
  lines.push(
    violations.length
      ? `Open violations: ${violations.map((v) => `\`${v.id}\` (${v.nodes} node${v.nodes === 1 ? '' : 's'})`).join(', ')}.`
      : 'No open violations, contrast included.',
    '',
  );
  if (checks.errored.length) {
    lines.push(`Unmeasured stories (result unknown, not clean): ${checks.errored.map((e) => e.id).join(', ')}.`, '');
  }
  return lines;
}

/** The example section — the playground's markup, from the component's own story. */
function exampleMarkdown(component, example) {
  if (!example?.ok) {
    return ['## Example', '', `No static example: ${example?.reason ?? 'the story could not be read'}.`, ''];
  }
  return [
    '## Example',
    '',
    `The \`${example.story}\` story of \`${component.libraryRootRelative}/components/${component.slug}/${component.slug}.stories.ts\` — the markup this component's preview renders${
      example.styles ? ' (the story also ships fixture styles for its slotted content, omitted here)' : ''
    }:`,
    '',
    '```html',
    example.html,
    '```',
    '',
  ];
}

/** The Overview page, as Markdown. */
export function overviewMarkdown(context = DEFAULT_CONTEXT) {
  const { site, registry, project } = context;
  return [
    `# ${site.title}`,
    '',
    site.description,
    '',
    '## By the numbers',
    '',
    `- Components documented: ${registry.count}${
      registry.scope.scoped
        ? " (this design system's declared scope; the shared library declares more)"
        : ''
    }`,
    `- Icon glyphs: ${registry.stats.icons}`,
    `- Custom elements in the manifest: ${registry.stats.cemTags}`,
    `- Documented properties: ${registry.stats.documentedProps} of ${registry.stats.totalProps}`,
    `- Components with a React wrapper: ${registry.stats.withReact}`,
    `- Design tokens: ${tierSummary(context).map((t) => `${t.count} ${t.label.toLowerCase()}`).join(', ')} (tiers 1–4)`,
    `- Design system stylesheet: \`project/${project.id}.css\``,
    `- Install: \`pnpm add ${project.npmPackage}\` — then [Get started](${site.url}/get-started) (stylesheets, registration, theme host)`,
    '',
    '## Taxonomy',
    '',
    ...registry.tiers.map((tier) => `- ${tier.label}: ${tier.count}`),
    '',
  ].join('\n');
}

/** The Components index, as Markdown. */
export function componentsIndexMarkdown(context = DEFAULT_CONTEXT) {
  const { site, registry } = context;
  return [
    `# Components (${registry.count})`,
    '',
    'Generated from `libs/al-web-components/custom-elements.json`' +
      (registry.scope.scoped
        ? ", scoped to this design system's `library.components` allowlist in `.altitude/ds-projects.json`."
        : '.'),
    '',
    ...registry.tiers.flatMap((tier) => [
      `## ${tier.label} (${tier.count})`,
      '',
      table(
        ['Component', 'Tag', 'React', 'Props', 'Slots', 'Events'],
        tier.components.map((c) => [
          `[${c.name}](${site.url}/components/${c.slug})`,
          `\`<${c.tag}>\``,
          c.react ? `\`<${c.react}>\`` : '—',
          c.props.length,
          c.slots.length,
          c.events.length,
        ])
      ),
      '',
    ]),
  ].join('\n');
}

/**
 * One component's Tier 4 hooks, as Markdown — the "Component tokens" section
 * of the component page (`.altitude/component-tokens.json`).
 */
function componentTokensMarkdown(component, context = DEFAULT_CONTEXT) {
  const hooks = componentTokensFor(component);
  if (!hooks.length) {
    return [
      '## Component tokens',
      '',
      component.libraryWorkspace === '@southleft/al-web-components'
        ? 'None: no declaration in this component reads a token, so the build generated no hook.'
        : 'None yet: the brand layer has no generated component tokens; it rolls out separately.',
    ];
  }
  return [
    `## Component tokens (${hooks.length})`,
    '',
    'Tier 4: generated from this component\'s stylesheet, never authored, and unset by every stylesheet, so an unset ' +
      'hook renders the fallback exactly. Set one on `:root`, an ancestor or the element to override this component ' +
      `only; to restyle every component sharing a role, change the semantic token or assign a [recipe](${context.site.url}/recipes) slot. ` +
      'A name not listed here does nothing.',
    '',
    table(
      ['Hook', 'Part', 'Variants', 'States', 'Property', 'Fallback'],
      hooks.map((hook) => [
        `\`${hook.name}\``,
        hook.part ?? '—',
        hook.variants.join(', ') || '—',
        hook.states.join(', ') || 'rest',
        `\`${hook.property}\``,
        hook.fallbacks.map((f) => `\`${f}\``).join(' or ') +
          (hook.legacyHooks.length ? ` (wraps the v2 hook ${hook.legacyHooks.map((h) => `\`${h}\``).join(', ')})` : ''),
      ]),
    ),
  ];
}

/** The Foundations page, as Markdown — the token layer by tier, v3 names only. */
export function foundationsMarkdown(context = DEFAULT_CONTEXT) {
  const { project, site } = context;
  const tiers = tierSummary(context);
  const overrides = brandOverrides(project, DEFAULT_PROJECT);
  const primitives = primitiveTiers(project);
  const semantics = semanticTiers(project);
  const recipes = recipeTiers(project);
  const breakpoints = breakpointScale();
  return [
    '# Foundations',
    '',
    `The ${site.fullName} token layer in four tiers, read at build time from the DTCG sources ` +
      `(\`tokens-dtcg/\`) and this design system's stylesheet, \`project/${project.id}.css\`. Read primitives never; ` +
      'read semantic tokens always; assign a recipe slot to restyle every component that wears it; set a component ' +
      `token to override one component. Every value per mode is also in [llms-tokens.txt](${site.url}/llms-tokens.txt).`,
    '',
    table(
      ['Tier', 'CSS name', 'Tokens', 'Rule'],
      tiers.map((t) => [`${t.tier} · ${t.label}`, `\`${t.prefix}\``, t.count, t.rule]),
    ),
    '',
    `## Brand — \`${project.brand}\``,
    '',
    overrides.available
      ? overrides.properties.length
        ? `\`${overrides.file}\` resolves ${overrides.properties.length} of ${overrides.compared} tier 1 and tier 2 tokens to a ` +
          `different value from the reference system (${overrides.reference.name}), in light, dark or both. Every other token ` +
          'resolves to the same value. Only the differing rows are listed.'
        : overrides.reason
      : overrides.reason,
    '',
    ...(overrides.properties.length
      ? [
          table(
            ['Property', 'Differs in', 'This system (light / dark)', 'Reference (light / dark)'],
            overrides.properties.map((p) => [
              `\`${p.name}\``,
              p.modes.join(' + '),
              p.light === p.dark ? p.light : `${p.light} / ${p.dark}`,
              p.referenceLight === p.referenceDark ? p.referenceLight ?? '—' : `${p.referenceLight} / ${p.referenceDark}`,
            ]),
          ),
          '',
        ]
      : []),
    `## Tier 1 — primitives (${tiers[0].count}) — never read`,
    '',
    'Raw values in complete ramps, emitted as `--al-primitive-*` so the runtime theme engine can re-theme a page by ' +
      'writing them. **Never read one**: no component or app stylesheet may write `var(--al-primitive-…)` ' +
      '(`altitude/primitive-ref` fails it). Read the semantic token that aliases it. A dimension ramp is keyed by its ' +
      'value (`primitive.space.16` is 16px); a colour ramp by its step.',
    '',
    ...primitives.flatMap((family) => [
      `### primitive.${family.family} (${family.count})`,
      '',
      table(
        ['Ramp', 'Steps (step value)'],
        family.ramps.map((ramp) => [
          `\`${ramp.prefix}\``,
          ramp.steps.map((step) => `${step.step} ${step.value ?? '(not emitted)'}`).join(' · '),
        ]),
      ),
      '',
    ]),
    `## Tier 2 — semantic (${tiers[1].count})`,
    '',
    'Roles, not values: the public variable API. Each ladder\'s default is the unnamed `@` member, dropped from the ' +
      'CSS name (`semantic.space.@` is `--al-semantic-space`). Colour is ' +
      '`semantic.color.<property>[.<role>].<variant>`, variants `weakest · weaker · weak · @ · strong · stronger · ' +
      'strongest`; hover and pressed are the `interaction` films laid over any fill. "Aliases" is the primitive each ' +
      'token points at (per scheme for colour). A token an axis of `<al-theme>` owns lists its value per mode.',
    '',
    ...semantics.flatMap((family) => [
      `### semantic.${family.family} (${family.count})`,
      '',
      ...family.groups.flatMap((group) => [
        `#### \`${groupPath(family.family, group.group)}\` (${group.tokens.length})`,
        '',
        table(
          ['Token', 'CSS name', 'Light', 'Dark', 'Aliases'],
          group.tokens.map((token) => [
            `\`${token.path}\``,
            `\`${token.cssVar}\``,
            token.light ?? (token.axisOnly ? `no \`:root\` value — ${axisText(token)}` : '—'),
            token.byScheme ? token.dark : token.light ? '= light' : '—',
            aliasText(token) + (token.axes.length && !token.axisOnly ? `; retuned by ${axisText(token)}` : ''),
          ]),
        ),
        '',
      ]),
    ]),
    ...(typeRoles(project).length
      ? [
          '### The type scale by role',
          '',
          table(
            ['Role · size', 'Family', 'Size', 'Line height'],
            typeRoles(project).map((row) => [
              `\`${row.path}\``,
              row.values['font-family'] ?? '—',
              row.values['font-size'] ?? '—',
              row.values['line-height'] ?? '—',
            ]),
          ),
          '',
        ]
      : []),
    ...(breakpoints.length
      ? [
          '### Breakpoints (values only)',
          '',
          'Not CSS custom properties: a custom property cannot be read in a media query, so no stylesheet emits one. ' +
            'Use the value in the query itself.',
          '',
          table(
            ['Step', 'Value'],
            breakpoints.map((row) => [`\`${renameOf(row.key)?.path ?? row.name}\``, row.value]),
          ),
          '',
        ]
      : []),
    `## Tier 3 — recipes (${recipes.length} recipes, ${tiers[2].count} slots)`,
    '',
    'A recipe names the semantic roles several components wear together. Components wear it through a generated SCSS ' +
      'mixin; a page assigns a slot (`.my-form { --al-recipe-form-control-border-radius: 0; }`) and every wearer in that ' +
      `subtree follows. Never read a slot, never declare one. Every slot: [Recipes](${site.url}/recipes).`,
    '',
    table(
      ['Recipe', 'Mixins', 'Slots'],
      recipes.map((r) => [`[\`recipe.${r.name}\`](${site.url}/recipes#recipe-${r.name})`, r.mixins.length, r.slotCount]),
    ),
    '',
    `## Tier 4 — component tokens (${tiers[3].count})`,
    '',
    'Generated, never authored: `--al-component-<component>[-<variant>][-<part>]-<property>[-<state>]`, named from the ' +
      'BEM selector of each declaration that reads a token. No stylesheet sets one, so unset it renders the authored ' +
      'value exactly. Set one on `:root`, an ancestor or the element to override that one component. Each component ' +
      'page lists every hook it has ("Component tokens"); a name not listed there does nothing.',
    '',
  ].join('\n');
}

/** The Recipes page (token tier 3), as Markdown. */
export function recipesMarkdown(context = DEFAULT_CONTEXT) {
  const { project, site, registry } = context;
  const recipes = recipeTiers(project);
  const inScope = new Set(registry.components.map((c) => c.slug));
  const value = (t) => (t.light === null ? null : t.light === t.dark ? t.light : `${t.light} / ${t.dark}`);
  return [
    '# Recipes',
    '',
    `Tier 3 of the ${site.fullName} token layer ([Foundations](${site.url}/foundations) has all four). A recipe names ` +
      'the semantic roles several components wear together. Values are this design system\'s, from ' +
      `\`project/${project.id}.css\`.`,
    '',
    '- **Wear:** component SCSS includes the generated mixin (`@include al-recipe-focus-ring;`). Each declaration reads ' +
      '`var(--al-recipe-<slot>, var(--al-semantic-…))`, so the default resolves at the wearer and follows a nested scheme or axis.',
    '- **Assign:** a page or app sets a slot on `:root` or a subtree and every wearer there follows ' +
      '(`.my-form { --al-recipe-form-control-border-radius: 0; }`). Assign a colour slot inside the scheme it is for.',
    '- **Never read, never declare:** no stylesheet writes `var(--al-recipe-…)` by hand (`altitude/recipe-ref` fails it); ' +
      'a declared `var()` slot would resolve on `:root` and keep the outer scheme\'s colour inside a nested one.',
    '- **Who changes them:** pages and apps. Brands and themes change primitives, and the recipes follow. To override ' +
      'one component only, set its component token.',
    '',
    ...recipes.flatMap((recipe) => {
      const wearers = recipe.wearers.filter((slug) => inScope.has(slug));
      return [
        `## recipe.${recipe.name}`,
        '',
        ...(recipe.usage ? [recipe.usage, ''] : []),
        `Source: \`tokens-dtcg/${recipe.file}\`. ${recipe.mixins.length} mixins, ${recipe.slotCount} slots. Worn in this ` +
          `system by ${wearers.length ? wearers.map((slug) => `[${slug}](${site.url}/components/${slug})`).join(', ') : 'no component stylesheet directly'}.`,
        '',
        ...recipe.mixins.flatMap((mixin) => [
          `### \`@include ${mixin.mixin};\`${mixin.generated === false ? ' (NOT generated — run `pnpm tokens:recipes`)' : ''}`,
          '',
          table(
            ['Slot (assign)', 'Sets', 'Falls back to', 'Value (light / dark)'],
            mixin.slots.map((slot) => [
              `\`${slot.cssVar}\``,
              `\`${slot.property}\`${slot.negate ? ' (negated)' : ''}`,
              slot.targets.map((t) => `\`${t.path}\` (\`${t.cssVar}\`)`).join(', then '),
              slot.targets.map(value).find(Boolean) ?? 'set by an axis',
            ]),
          ),
          '',
        ]),
      ];
    }),
  ].join('\n');
}

/**
 * The Motion page, as Markdown.
 *
 * Same three sources as the HTML page (`lib/motion.mjs`): the built token layer
 * for tier 1, the generated axis manifest (`dist/css/axes.json`) for the axis matrix, and the
 * published motion runtime for the choreography tokens and keyframe presets.
 * The two renderings cannot drift because neither holds any motion data of its
 * own.
 */
export function motionMarkdown(context = DEFAULT_CONTEXT) {
  const axis = motionAxis();
  const tokens = choreographyTokens();
  const presets = presetShapes();
  const columns = axis.values.map((value) => value.label);

  return [
    '# Motion',
    '',
    `How ${context.site.fullName} moves, under \`project/${context.project.id}.css\`. ` +
      `${MOTION_TOKEN_COUNT} motion tokens, ${CHOREOGRAPHY_COUNT} choreography tokens, ` +
      `${PRESET_COUNT} keyframe presets — read from the token layer, the theme stylesheet and the ` +
      'published runtime, never transcribed.',
    '',
    '## The three tiers',
    '',
    '- **Tier 1** — `:root` values: `--al-semantic-animation-{duration,easing,distance}-*`. Pure CSS.',
    '- **Tier 2** — theme roles: `--al-semantic-animation-{duration,easing}-{fast,base,slow,standard,emphasized}`, repointed by the',
    '  `<al-theme motion>` axis. This is the layer a component reads. Pure CSS.',
    '- **Tier 3** — choreography: multi-element, multi-phase sequences run from JS',
    '  (`altitude-web-components/motion`). Use it only when more than one element has to move',
    '  in a coordinated way.',
    '',
    '## Tier 1 — duration',
    '',
    table(
      ['Step', 'Value', 'Token'],
      durationScale().map((step) => [step.name, step.value, `\`--${step.key}\``])
    ),
    '',
    '## Tier 1 — easing',
    '',
    table(
      ['Curve', 'Value', 'Token'],
      easingCurves().map((curve) => [
        curve.name + (curve.overshoots ? ' (overshoots)' : ''),
        curve.value,
        `\`--${curve.key}\``,
      ])
    ),
    '',
    '## Tier 1 — travel distance',
    '',
    table(
      ['Step', 'Value', 'Token'],
      travelDistances().map((step) => [step.name, step.value, `\`--${step.key}\``])
    ),
    '',
    '## Tier 2 — the `motion` axis',
    '',
    'Set `motion` on `<al-theme>`: `full`, `reduced` or `expressive`. Unset means "no opinion" —',
    'the only state that lets `prefers-reduced-motion` decide, which is why it is the default.',
    '',
    '`default` below is the unset axis. The role tokens have NO `:root` default by design, so they',
    'are genuinely absent there and a component’s `var(--role, var(--legacy))` takes its fallback.',
    '`initial` means the same thing: it computes to the guaranteed-invalid value, so the fallback wins.',
    '',
    axis.available
      ? table(
          ['Property', 'default', ...columns],
          axis.properties.map((property) => [
            `\`${property.name}\``,
            property.base ?? '_absent — fallback wins_',
            ...property.cells.map((cell) => (cell ? cell.value : '—')),
          ])
        )
      : `_${axis.reason}_`,
    '',
    "`OS reduce` is the media-query rule `@media (prefers-reduced-motion: reduce) { :host(:not([motion='full'])) }`,",
    'not a value you can set. It is declared last so it beats `expressive` at equal specificity: a',
    'decorative choice never overrides the OS preference, and only an explicit `motion="full"` opts back in.',
    '',
    '## Tier 2 — in CSS',
    '',
    'Simple state transitions never need the runtime.',
    '',
    '```scss',
    // In-repo path, deliberately. The SCSS sources are not packed (`files`
    // ships `dist`, and the build copies only `styles/dist` -> `dist/css`), so
    // the package specifier this used to print resolves to nothing for a
    // consumer — `check:exports` fails on it, correctly. The CSS block below is
    // the consumer-facing form.
    '// Inside the library — the mixins are not published.',
    "@use '../../styles/core/mixins/motion' as motion;",
    '',
    '.al-c-thing { @include motion.al-motion-transition(background-color border-color, fast); }',
    '.al-c-panel { @include motion.al-motion-transition(height, slow, emphasized); }',
    '```',
    '',
    'It is a mixin and not a `--al-semantic-animation-use-*` token on purpose: a custom property’s',
    '`var()` chain resolves ONCE, at the element that declares it. A use-case token declared on',
    '`:root` would bake in `:root`’s durations and go blind to every `<al-theme motion>` below it.',
    'A mixin expands at the call site, where the governing theme’s values are in scope.',
    '',
    `## Tier 3 — choreography (${CHOREOGRAPHY_COUNT} tokens)`,
    '',
    'Entrances end `-enter`, exits `-exit`; discrete list sequences use `-reveal` / `-dismiss`.',
    '',
    table(
      ['Token', 'Pattern', 'Keyframes', 'Offset', 'Direction', 'Max'],
      tokens.map((token) => [
        `\`${token.name}\``,
        token.pattern,
        token.keyframes
          ? `\`${token.keyframes}\``
          : token.tracks
            ? token.tracks.map((track) => `\`${track.keyframes}\``).join(' + ')
            : '—',
        token.offset ?? '—',
        token.direction ?? '—',
        token.max ?? '—',
      ])
    ),
    '',
    '```js',
    "import { run, animatePreset } from 'altitude-web-components/motion';",
    '',
    "await run('modal-exit', dialogEl);   // never rejects; no-ops on the server",
    "await animatePreset(cardEl, 'blur-up', { delay: '80ms' });",
    '```',
    '',
    'From a Lit component prefer the reactive controller — it scopes to your host, owns its',
    '`IntersectionObserver` and disconnects it in `hostDisconnected()`:',
    '',
    '```ts',
    "import { MotionController } from 'altitude-web-components/controllers/motion';",
    '',
    'protected motion = new MotionController(this);',
    "this.motion.reveal(this.renderRoot.querySelector('.grid'), 'grid-reveal');",
    '```',
    '',
    `## Tier 3 — keyframe presets (${PRESET_COUNT})`,
    '',
    'Named shapes, independent of timing — the vocabulary the choreography tokens compose.',
    '',
    table(
      ['Preset', 'Animates', 'Frames'],
      presets.map((preset) => [
        `\`${preset.name}\``,
        preset.properties.map((property) => `\`${property}\``).join(', '),
        preset.multiFrame ? `${preset.frames} (overshoot)` : '2',
      ])
    ),
    '',
    '## Reduced motion',
    '',
    'There are two authorities and they do not always agree: the `<al-theme motion>` axis, and the',
    'OS `prefers-reduced-motion` query. The axis only zeroes tokens on `:host`, so content that is',
    'not wrapped in an `<al-theme>` gets no treatment from the token layer at all; deciding from the',
    'OS query alone would ignore an explicit `motion="full"` opt-in.',
    '',
    '`isReducedMotion(el, cache)` therefore reads the TOKENS at the element first — which encodes',
    'the whole `<al-theme>` axis cascade without duplicating a selector in JS — and falls back to the raw',
    'OS query only for content no theme governs. A zeroed token is authoritative; a non-zero token is',
    'not read as "motion is fine", because an unthemed element resolves to the un-zeroed `:root`',
    'default whatever the reader asked their OS for.',
    '',
    '```js',
    "import { createCache, isReducedMotion } from 'altitude-web-components/motion';",
    '',
    'if (isReducedMotion(el, createCache())) {',
    '  el.replaceChildren(nextView);   // jump straight to the end state',
    '} else {',
    "  await run('list-reveal', el);",
    '}',
    '```',
    '',
  ].join('\n');
}

/**
 * The Maturity matrix, as Markdown.
 *
 * The join `lib/maturity.mjs` describes — the registry's lifecycle phase, the
 * v2 migration manifest, and the axe position — flattened into one table. The
 * capability columns are generated from the manifest SCHEMA's boolean
 * properties, so this table widens by itself when a fourth flag is tracked.
 *
 * The three-value cells are `yes` / `no` / `—`, and the third is not a typo for
 * the second: a component the manifest does not track has no answer, and
 * printing `no` for it would invent a measurement.
 */
export function maturityMarkdown(context = DEFAULT_CONTEXT) {
  const rows = maturityRows(context);
  const summary = maturitySummary(context);
  const cell = (value) => (value === null ? '—' : value ? 'yes' : 'no');

  return [
    '# Maturity',
    '',
    `Where every component ${context.site.fullName} documents actually stands, on the four axes ` +
      'this repo already measures: its lifecycle phase, its v2 migration state, the capabilities ' +
      'that migration tracks, and whether accessibility has been measured at all. Nothing here is ' +
      `restated — the phases come from the registry, the migration columns from \`${MANIFEST_PATH}\` ` +
      `with their vocabulary from \`${SCHEMA_PATH}\`, and the accessibility column from the same ` +
      'axe report the component pages read.',
    '',
    '## Totals',
    '',
    `- Components documented: ${summary.total}`,
    `- Tracked by the migration manifest: ${summary.tracked}`,
    ...(summary.layered
      ? [`- In a brand layer, so outside the v1→v2 migration: ${summary.layered}`]
      : []),
    ...(summary.untracked ? [`- Documented but absent from the manifest: ${summary.untracked}`] : []),
    ...summary.states.map((state) => `- Migration state \`${state.id}\`: ${state.count}`),
    ...summary.capabilities.map(
      (capability) => `- \`${capability.id}\`: ${capability.count} of ${capability.of} tracked`,
    ),
    `- Accessibility measured: ${summary.a11y.measured} of ${summary.total}; clean: ${summary.a11y.clean}; open violations: ${summary.a11y.open}`,
    ...(summary.deprecateAliasesBy
      ? [`- Legacy aliases may be removed in: ${summary.deprecateAliasesBy}`]
      : []),
    '',
    '## The vocabulary',
    '',
    MIGRATION_MANIFEST.available
      ? table(
          ['State', 'Means'],
          MIGRATION_STATES.map((state) => [`\`${state.id}\``, state.note ?? '—']),
        )
      : `_${MIGRATION_MANIFEST.reason}_`,
    '',
    ...(MIGRATION_CAPABILITIES.length
      ? [
          table(
            ['Capability', 'True when'],
            MIGRATION_CAPABILITIES.map((capability) => [`\`${capability.id}\``, capability.note ?? '—']),
          ),
          '',
        ]
      : []),
    '## Every component',
    '',
    'A `—` means the row has no answer, not a negative one. Lifecycle `undeclared` means the',
    "component's story declares no `status` parameter — which is the honest label for it, and the",
    'one that makes the gap countable.',
    '',
    table(
      [
        'Component',
        'Tier',
        'Lifecycle',
        'Migration',
        ...MIGRATION_CAPABILITIES.map((capability) => capability.id),
        'Accessibility',
      ],
      rows.map((row) => [
        `[${row.name}](${context.site.url}/components/${row.slug})`,
        row.tier,
        row.status ?? 'undeclared',
        row.state ?? '—',
        ...MIGRATION_CAPABILITIES.map((capability) => cell(row.capabilities[capability.id])),
        row.a11y.measured
          ? row.a11y.open
            ? `${row.a11y.open} open`
            : `clean${row.a11y.unrecorded ? `, ${row.a11y.unrecorded} unrecorded` : ''}`
          : 'not measured',
      ]),
    ),
    '',
    ...(summary.untracked || summary.layered
      ? [
          '## Rows with no migration answer',
          '',
          table(
            ['Component', 'Why'],
            rows
              .filter((row) => !row.tracked)
              .map((row) => [`\`<${row.tag}>\``, row.untrackedReason]),
          ),
          '',
        ]
      : []),
    ...(summary.manifestOnly.length
      ? [
          `The manifest also tracks ${summary.manifestOnly.length} component(s) this design system ` +
            'does not document. For a system that ships a declared subset of the shared library that ' +
            'is the normal case, not a gap.',
          '',
        ]
      : []),
  ].join('\n');
}

/**
 * The migration guide, as Markdown — the repo's own file, verbatim.
 *
 * Every other renderer in this module BUILDS its Markdown from generated data.
 * This one does not, and must not: `/migration.md` is what an agent fetches
 * when it is about to rewrite a consumer's imports, and a paraphrase of a
 * migration instruction is a broken build. One provenance line is added on top
 * so a reader who arrived here from `llms-full.txt` knows which file this is
 * and which brand the examples resolve under; the guide keeps its own `<h1>`.
 */
export function migrationMarkdown(context = DEFAULT_CONTEXT) {
  const { site, project } = context;
  return [
    `_The v1 → v2 migration guide for the component library behind ${site.fullName}, served` +
      ` verbatim from \`${MIGRATION.path}\` in the repository. Rendered examples resolve under` +
      ` \`project/${project.id}.css\`._`,
    '',
    migrationSource(),
  ].join('\n');
}

/**
 * The Icons page, as Markdown.
 *
 * The HTML page's whole point is the ARTWORK, which Markdown cannot carry — so
 * this is not a transcription of that page. It is the same data answering the
 * question a reader of Markdown is actually asking: which names exist. That
 * matters most for the machine artifacts, where an invented icon name is a
 * silent failure — `<al-icon>` renders an empty box for an unknown name rather
 * than throwing — so the CLOSED SET is listed in full, grouped by category.
 *
 * Tags are deliberately omitted: they are 75 KB of synonyms whose only job is
 * fuzzy lookup, which the MCP's `altitude_search_icons` already does better
 * than a flat list in a text file can.
 */
export function iconsMarkdown(context = DEFAULT_CONTEXT) {
  const byCategory = categoryCounts();
  const uncategorised = ICONS.filter((icon) => icon.categories.length === 0);

  return [
    '# Icons',
    '',
    `The ${ICON_COUNT} Phosphor glyphs ${context.site.fullName} ships, at regular weight, MIT ` +
      'licensed. They are the PAYLOAD of `<al-icon>` — not components, and not in the custom ' +
      'elements manifest.',
    '',
    'You must only use a name from the list below. An unknown name is not an error: `<al-icon>`',
    'renders an empty box for it, so an invented name produces a page that looks broken rather than',
    'one that fails. The set is closed, and is read at build time from',
    '`libs/al-web-components/components/icon/catalog.ts`.',
    '',
    '## Registering a glyph',
    '',
    'Registration is explicit and per-glyph — which is why a set this large costs nothing: the',
    'glyphs you never name are never bundled.',
    '',
    '```js',
    "import { caretDown, magnifyingGlass } from 'altitude-web-components/components/icon/glyphs';",
    "import { registerIcons } from 'altitude-web-components/components/icon/registry';",
    '',
    "registerIcons({ 'caret-down': caretDown, 'magnifying-glass': magnifyingGlass });",
    '```',
    '',
    '```html',
    '<al-icon name="caret-down" size="sm"></al-icon>',
    '<al-icon name="magnifying-glass" iconTitle="Search"></al-icon>',
    '```',
    '',
    '`iconTitle` becomes the accessible name. Set it when the icon carries meaning ALONE; leave it',
    'off beside visible text and the glyph is correctly hidden from assistive technology instead of',
    'being read twice.',
    '',
    'If icon names come from data you do not control, opt into the loader once — it costs ~13 KB',
    'gzipped plus one request per glyph, and it cannot render server-side:',
    '',
    '```js',
    "import 'altitude-web-components/components/icon/lazy';",
    '```',
    '',
    `## Deprecated elements (${LEGACY_COUNT})`,
    '',
    'The original `<al-icon-*>` elements still work and render Phosphor artwork, but they are',
    'deprecated. The alias table is consulted only after a lookup against the catalog MISSES, so a',
    'legacy name can never shadow a real Phosphor icon.',
    '',
    table(
      ['Deprecated element', 'Replacement', 'Note'],
      LEGACY_ELEMENTS.map((row) => [
        `\`<${row.element}>\``,
        `\`<al-icon name="${row.replacement}">\``,
        row.shadowed ? `\`name="${row.legacy}"\` is a DIFFERENT Phosphor icon` : '—',
      ])
    ),
    '',
    `## Every name (${ICON_COUNT})`,
    '',
    'Grouped by category; an icon in two categories is listed twice. Search by tag with the',
    "design system's MCP server (`altitude_search_icons`) — the tags are not reproduced here.",
    '',
    ...byCategory.flatMap(({ category, count }) => [
      `### ${category} (${count})`,
      '',
      ICONS.filter((icon) => icon.categories.includes(category))
        .map((icon) => `\`${icon.name}\``)
        .join(', '),
      '',
    ]),
    ...(uncategorised.length
      ? [
          `### uncategorised (${uncategorised.length})`,
          '',
          uncategorised.map((icon) => `\`${icon.name}\``).join(', '),
          '',
        ]
      : []),
    `The category vocabulary is ${ICON_CATEGORIES.length} values: ` +
      `${ICON_CATEGORIES.map((c) => `\`${c}\``).join(', ')}.`,
    '',
  ].join('\n');
}

/**
 * The Utilities page, as Markdown.
 *
 * Same source as the HTML page (`lib/utilities.mjs`): the stylesheets in
 * `styles/core/utilities/` plus the breakpoint variables, parsed rather than
 * restated. The generated grid classes are described by their RULE and not
 * enumerated — 12 spans × 7 breakpoints × 4 families is 336 rows of the same
 * fact, and a reader who knows the rule can build any of them.
 */
export function utilitiesMarkdown(context = DEFAULT_CONTEXT) {
  const bps = breakpoints();
  const gaps = gapClasses();
  const mods = gapModifiers();
  const grid = gridPatterns();
  const alignment = gridAlignmentClasses();
  const typography = typographyClasses();
  const visibility = visibilityClasses();
  const numeric = numericClasses();
  const flat = (row) => row.declarations.map((d) => `${d.property}: ${d.value}`).join('; ');

  return [
    '# Utilities',
    '',
    `The ${utilityCount()} CSS utility classes ${context.site.fullName} publishes, shipped in ` +
      '`css/main.css`. They style and arrange LIGHT-DOM markup; they are not components, and they ' +
      'have no entry in the custom elements manifest.',
    '',
    'Use them on page markup and on children you are spanning inside a grid. Arranging sibling',
    "COMPONENTS is `<al-layout>`'s job — do not hand-roll flex or grid on a wrapper of your own, and",
    'do not invent a `*-group` wrapper for it.',
    '',
    `## Breakpoints (${bps.length})`,
    '',
    'Every `@suffix` on a grid class means one of these and nothing else.',
    '',
    table(
      ['Suffix', 'Applies from'],
      bps.map((bp) => [`\`@${bp.id}\``, `\`min-width: ${bp.value}\``])
    ),
    '',
    `## Grid — ${grid.columns} tracks`,
    '',
    'Put `al-u-grid` on the container. The alignment classes go with it:',
    '',
    table(
      ['Class', 'Declares'],
      alignment.map((row) => [`\`.${row.className}\``, `\`${flat(row)}\``])
    ),
    '',
    '### Generated classes',
    '',
    `Four families, each emitted once bare and once inside every breakpoint, for N = 1…${grid.columns}` +
      ` and suffixes ${grid.suffixes.map((s) => `\`@${s}\``).join(', ')}. So \`col:8\` and \`col:8@md\`` +
      ' are both real classes; breakpoints stack, and the widest matching one wins.',
    '',
    table(
      ['Pattern', 'Goes on', 'Emits', 'What it does'],
      grid.families.map((family) => [
        `\`${family.pattern}\``,
        `\`${family.on}\``,
        `\`${family.emits}\``,
        family.summary,
      ])
    ),
    '',
    '```html',
    '<div class="al-u-grid cols:6@md cols:3@lg al-u-gap-lg">',
    '  <div>1</div><div>2</div><div>3</div><div>4</div>',
    '</div>',
    '',
    '<div class="al-u-grid">',
    '  <div class="al-u-grid__item col:8@md">1</div>',
    '  <div class="al-u-grid__item col:4@md row:2@md">2</div>',
    '  <div class="al-u-grid__item col:7@md offset:2@md">3</div>',
    '</div>',
    '```',
    '',
    '`al-u-grid__item` is deliberately NOT scoped under `.al-u-grid` in the source: the container may',
    'be an `<al-layout variant="grid">` shadow root, where no `.al-u-grid` ancestor exists in the',
    'light DOM for the span classes to match against.',
    '',
    `## Spacing (${gaps.length} gap classes)`,
    '',
    'A gap class goes on the PARENT. It makes that element a flex column and spaces the children, so',
    'a bare wrapper needs nothing else. Values are resolved through the same token layer Foundations',
    'reads, so they are what this brand renders rather than what the SCSS literally says.',
    '',
    table(
      ['Class', 'Token', 'Value', 'Note'],
      gaps.map((row) => [
        `\`.${row.className}\``,
        row.token ? `\`--${row.token}\`` : `\`${row.declared}\``,
        row.value,
        row.mismatch
          ? `the name implies \`--${row.mismatch}\`, which exists; this class reads \`--${row.token}\``
          : '—',
      ])
    ),
    '',
    ...(mods.length
      ? [
          table(
            ['Modifier', 'Declares'],
            mods.map((row) => [`\`.${row.className}\``, `\`${flat(row)}\``])
          ),
          '',
        ]
      : []),
    `## Typography (${typography.length} classes)`,
    '',
    'Two tiers. A tier-2 class names a ROLE, which a brand, a density or a contrast setting is',
    'allowed to repoint; a tier-1 class pins a literal step of the ramp and follows nothing. Prefer',
    'tier 2 unless you have a reason not to.',
    '',
    table(
      ['Class', 'Tier', 'Token', 'Resolves to'],
      typography.map((row) => [
        `\`.${row.className}\``,
        row.tier,
        row.token ? `\`${row.token}\`` : '—',
        row.value ?? '—',
      ])
    ),
    '',
    `## Numeric (${numeric.length})`,
    '',
    table(
      ['Class', 'Declares', 'Via'],
      numeric.map((row) => [
        `\`.${row.className}\``,
        `\`${flat(row)}\``,
        row.via ? `\`${row.via}\`` : '—',
      ])
    ),
    '',
    'Tabular figures: every digit gets the same width, so a column of prices or a ticking counter',
    'lines up on its decimal places. Put the class on the element that holds the digits, next to its',
    'type class (`al-u-theme-typography-body-sm al-u-tabular-nums`). The type classes set the `font`',
    'shorthand, which resets this, so a descendant with its own type class goes back to proportional',
    'figures. Leave a lone hero figure proportional. Component styles use the mixin.',
    '',
    `## Visibility (${visibility.length})`,
    '',
    table(
      ['Class', 'Declares', 'Via'],
      visibility.map((row) => [
        `\`.${row.className}\``,
        `\`${flat(row)}\``,
        row.via ? `\`${row.via}\`` : '—',
      ])
    ),
    '',
    '`.al-u-is-vishidden` keeps content in the accessibility tree while removing it visually — for a',
    'label a screen reader needs and a sighted reader does not. It is not a way to hide content; use',
    '`hidden` for that. It hides `al-*` components too, whatever display their host declares.',
    '',
  ].join('\n');
}

/**
 * Get started, as Markdown — the generated quick start for this design system,
 * then `.altitude/REGISTRATION.md` verbatim (same rule as `/migration.md`: a
 * paraphrase of a registration rule is a broken build).
 */
export function getStartedMarkdown(context = DEFAULT_CONTEXT) {
  const { site } = context;
  const start = quickStart(context);
  return [
    '# Get started',
    '',
    `Four things, in this order, before any ${site.fullName} component renders in your app. Package names and paths ` +
      `are read from the repository at build time; the registration model is \`${REGISTRATION.path}\`, reproduced in full below.`,
    '',
    ...start.steps.flatMap((step, i) => [
      `## ${i + 1}. ${step.title}`,
      '',
      ...step.body.flatMap((line) => [line, '']),
      ...step.code.flatMap((block) => [`${block.label}:`, '', `\`\`\`${block.lang}`, block.text, '```', '']),
    ]),
    `## The whole page — ${start.page.label}`,
    '',
    `\`\`\`${start.page.lang}`,
    start.page.text,
    '```',
    '',
    '---',
    '',
    `_The registration model, served verbatim from \`${REGISTRATION.path}\` in the repository._`,
    '',
    registrationSource(),
  ].join('\n');
}

/** A pattern's one-line entry, shared by the index and llms.txt. */
export function patternLine(pattern, context = DEFAULT_CONTEXT) {
  return (
    `[${pattern.name}](${context.site.url}/patterns/${pattern.slug}) — ` +
    `${pattern.stories.length} ${pattern.stories.length === 1 ? 'variant' : 'variants'}, ` +
    `${pattern.components.map((c) => `\`<${c.tag}>\``).join(', ')}` +
    `${pattern.description ? `. ${pattern.description}` : ''}` +
    `${pattern.reason ? `${pattern.components.length || pattern.description ? ' ' : ''}**Not rendered:** ${pattern.reason}.` : ''}`
  );
}

/** The Patterns index, as Markdown. Async: patterns are rendered stories. */
export async function patternsIndexMarkdown(context = DEFAULT_CONTEXT) {
  const { patterns, skipped } = await patternsFor(context);
  return [
    `# Patterns (${patterns.length})`,
    '',
    `Compositions of ${context.site.fullName} components, each rendered from a \`Patterns/…\` story the library ` +
      'authors beside its components, and checked against the custom elements manifest at build time. Copy the ' +
      'markup as written: it uses only elements and attributes the manifest declares, arranges with `<al-layout>`, ' +
      'and styles with tokens.',
    '',
    ...(patterns.length
      ? patterns.map((pattern) => `- ${pattern.group ? `${pattern.group} / ` : ''}${patternLine(pattern, context)}`)
      : [
          '_No patterns have been authored yet._ A pattern is a `patterns/<name>.stories.ts` file in a component ' +
            'library, whose default export\'s `title` starts with `Patterns/`.',
        ]),
    '',
    ...(skipped.length ? [`Not listed: ${skipped.map((item) => `\`${item.file}\` (${item.reason})`).join('; ')}.`, ''] : []),
  ].join('\n');
}

/** One pattern, as Markdown: every story's markup and its manifest check. */
export function patternMarkdown(pattern, context = DEFAULT_CONTEXT) {
  return [
    `# ${pattern.name}`,
    '',
    `Pattern${pattern.group ? ` (${pattern.group})` : ''} in ${context.site.fullName}, rendered under \`project/${context.project.id}.css\` ` +
      `from \`${pattern.source}\` (title \`${pattern.title}\`).`,
    '',
    ...(pattern.description ? [pattern.description, ''] : []),
    ...(pattern.reason ? [`**Not rendered:** ${pattern.reason}. There is no markup to copy on this page.`, ''] : []),
    `Uses: ${pattern.components
      .map((c) => (c.slug ? `[\`<${c.tag}>\`](${context.site.url}/components/${c.slug})` : `\`<${c.tag}>\``))
      .join(', ')}.`,
    '',
    ...pattern.stories.flatMap((story) => [
      `## ${story.name}`,
      '',
      ...(story.description ? [story.description, ''] : []),
      ...(story.ok
        ? [
            story.errors.length
              ? `**${story.errors.length} manifest error${story.errors.length === 1 ? '' : 's'}** — do not copy as is: ${story.errors.join('; ')}.`
              : 'Checked against the custom elements manifest: every element and attribute exists.',
            ...(story.warnings.length ? [`Warnings: ${story.warnings.join('; ')}.`] : []),
            '',
            '```html',
            story.html,
            '```',
            '',
          ]
        : [`Not rendered: ${story.reason}.`, '']),
    ]),
  ].join('\n');
}
