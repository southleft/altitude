import { html } from 'lit';
import '../../libs/al-web-components/components/layout/layout';
import '../../libs/al-web-components/components/heading/heading';
import '../../libs/al-web-components/components/text-block/text-block';
import '../../libs/al-web-components/components/badge/badge';
import '../../libs/al-web-components/components/logo/logo';
import '../../libs/al-web-components/components/divider/divider';
import tokens from '../../libs/al-web-components/styles/dist/tokens.json';
import cem from '../../libs/al-web-components/custom-elements.json';

/*
 * Intro page for this Storybook. Every swatch, scale and sample below is
 * drawn from Altitude's own tokens (styles/dist/tokens.json names, rendered through their
 * --al-* custom properties), so the Mode toolbar flips the whole page between light and dark.
 */

const names = Object.keys(tokens as Record<string, unknown>);
const pick = (re: RegExp) => names.filter((n) => re.test(n));
const v = (n: string) => `var(--${n})`;

const TAGS = new Set<string>();
for (const m of (cem as any).modules) for (const d of m.declarations ?? []) if (d.tagName && !/^al-icon-/.test(d.tagName)) TAGS.add(d.tagName);

const ROLES = ['neutral', 'primary', 'secondary', 'tertiary', 'info', 'success', 'warning', 'danger'];
const STEPS = ['faint', 'weak', 'default', 'strong', 'bold'];
const SPACE = pick(/^al-theme-space(-[a-z]+)?$/);
const RADIUS = pick(/^al-theme-border-radius(-[a-z]+)?$/);
const SHADOW = pick(/^al-theme-box-shadow(-[a-z]+)?$/);
const TYPE = ['display-lg', 'display-md', 'display-sm', 'heading-lg', 'heading-md', 'heading-sm', 'body-lg', 'body-md', 'body-sm', 'body-xs'];
const RAMPS = ['primary', 'neutral'].map((r) => ({ r, steps: pick(new RegExp(`^al-color-${r}-[0-9]+$`)) }));
const muted = `color: ${v('al-theme-color-content-neutral-weak')}`;
const label = (t: string) => html`<span class="al-u-theme-typography-body-xs" style=${muted}>${t}</span>`;

const swatch = (n: string, h = '48px') => html`
  <div style="display:grid;gap:${v('al-theme-space-xxs')}">
    <div style="height:${h};border-radius:${v('al-theme-border-radius-sm')};background:${v(n)};border:1px solid ${v('al-theme-color-border-neutral-weak')}"></div>
    ${label(n.replace(/^al-(theme-color-background-|color-)/, ''))}
  </div>
`;

const section = (title: string, intro: string, body: unknown) => html`
  <al-layout direction="column" gap="md">
    <al-layout direction="column" gap="xs">
      <al-heading tagName="h2" variant="md">${title}</al-heading>
      <span class="al-u-theme-typography-body-sm" style=${muted}>${intro}</span>
    </al-layout>
    ${body}
  </al-layout>
`;

const grid = (min: string, items: unknown) =>
  html`<div style="display:grid;gap:${v('al-theme-space-sm')};grid-template-columns:repeat(auto-fill,minmax(${min},1fr))">${items}</div>`;

const Welcome = () => html`
  <al-layout variant="constrained" size="xl">
    <al-layout direction="column" gap="xl" style="padding-block:${v('al-theme-space-xl')}">
      <al-layout direction="column" gap="md">
        <al-logo></al-logo>
        <al-heading tagName="h1" variant="display-md">The Altitude design system</al-heading>
        <span class="al-u-theme-typography-body-lg" style=${muted}>
          Everything here renders the library's real components and tokens; use the
          Mode toolbar to switch light and dark.
        </span>
        <al-layout direction="row" gap="sm" wrap>
          <al-badge variant="info">${TAGS.size} components</al-badge>
          <al-badge variant="info">${names.length} tokens</al-badge>
          <al-badge variant="neutral">Light + dark</al-badge>
        </al-layout>
      </al-layout>

      <al-divider></al-divider>

      ${section('Colour roles', 'Semantic background tokens: one ramp per role, faint to bold. Content and border follow the same names.', html`
        <al-layout direction="column" gap="sm">
          ${ROLES.map((r) => html`
            <div style="display:grid;gap:${v('al-theme-space-sm')};grid-template-columns:120px repeat(5,1fr);align-items:start">
              <span class="al-u-theme-typography-body-sm"><strong>${r}</strong></span>
              ${STEPS.map((s) => {
                const n = `al-theme-color-background-${r}-${s}`;
                return names.includes(n) ? swatch(n, '40px') : html`<span></span>`;
              })}
            </div>`)}
        </al-layout>`)}

      ${section('Primitive ramps', 'Tier-1 colours the semantic roles alias. Components never read these directly.', html`
        <al-layout direction="column" gap="md">
          ${RAMPS.map(({ r, steps }) => grid('90px', steps.map((n) => swatch(n, '56px'))))}
        </al-layout>`)}

      ${section('Typography', 'The type scale, each line set in its own token.', html`
        <al-layout direction="column" gap="sm">
          ${TYPE.map((t) => html`
            <div style="display:grid;grid-template-columns:140px 1fr;gap:${v('al-theme-space-sm')};align-items:baseline">
              ${label(t)}
              <span style="font:${v(`al-theme-typography-${t}`)}">Start anywhere, land in the same place.</span>
            </div>`)}
        </al-layout>`)}

      ${section('Spacing', 'The spacing scale used for gaps and padding.', html`
        <al-layout direction="column" gap="xs">
          ${SPACE.map((n) => html`
            <div style="display:grid;grid-template-columns:140px 1fr;gap:${v('al-theme-space-sm')};align-items:center">
              ${label(n.replace('al-theme-', ''))}
              <div style="height:12px;width:${v(n)};background:${v('al-theme-color-background-primary-default')};border-radius:${v('al-theme-border-radius-xs')}"></div>
            </div>`)}
        </al-layout>`)}

      ${section('Radius and elevation', 'Corner radii and shadows, as tokens.', html`
        <al-layout direction="column" gap="lg">
          ${grid('120px', RADIUS.map((n) => html`
            <div style="display:grid;gap:${v('al-theme-space-xxs')}">
              <div style="height:72px;background:${v('al-theme-color-background-primary-weak')};border:1px solid ${v('al-theme-color-border-primary-default')};border-radius:${v(n)}"></div>
              ${label(n.replace('al-theme-', ''))}
            </div>`))}
          ${grid('140px', SHADOW.map((n) => html`
            <div style="display:grid;gap:${v('al-theme-space-sm')}">
              <div style="height:80px;background:${v('al-theme-color-background-neutral-default')};border-radius:${v('al-theme-border-radius-md')};box-shadow:${v(n)}"></div>
              ${label(n.replace('al-theme-', ''))}
            </div>`))}
        </al-layout>`)}
    </al-layout>
  </al-layout>
`;

export default { title: 'Welcome', parameters: { layout: 'fullscreen' } };

export const Altitude = { render: Welcome };
