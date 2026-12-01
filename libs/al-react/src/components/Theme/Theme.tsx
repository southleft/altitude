'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALTheme as ALWebTheme } from '@southleft/al-web-components/components/theme';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebTheme.el, ALWebTheme],
  suffix: PackageJson.version
});

const ALThemeBase = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTheme.el) as string,
  elementClass: ALWebTheme,
  events: {}
});

/**
 * The axes `<al-theme>` exposes: `mode` plus the four token axes. There is no
 * `brand` axis (removed 2026-09-10): a design system is its stylesheet,
 * `@southleft/al-web-components/project/<id>.css`, imported once by the app.
 * The generated `styles/dist-v5/scss/host/axis/*.scss` partials select on the
 * four token axes with ATTRIBUTE selectors (`:host([density='compact'])` and
 * so on), which is why they are mirrored below. `mode` reaches the stylesheet
 * through the element's own `data-al-mode` mirror; it is listed here so the
 * attribute and the property never disagree.
 */
const AXES = ['mode', 'density', 'contrast', 'motion', 'shape'] as const;

export type ALThemeProps = React.ComponentPropsWithoutRef<typeof ALThemeBase>;

/**
 * React wrapper for `<al-theme>`.
 *
 * WHY THIS IS NOT THE BARE `createComponent` CALL EVERY OTHER WRAPPER IS
 * (measured, not assumed — spec 2026-07-28-react-storybook-preset-switcher):
 *
 * `@lit/react`'s `createComponent` routes any prop whose name is `in
 * elementClass.prototype` through `setProperty`, which does `node[name] =
 * value` (`@lit/react/development/create-component.js`). All five axes are
 * `@property accessor`s on `ALTheme.prototype`, and none declares
 * `reflect: true` — deliberately, because reflecting would stamp every bare
 * `<al-theme>` with its declared defaults and stop a nested host from
 * inheriting. So a React prop set the property and produced no attribute, and
 * the `:host([...])` rules that actually carry the axis tokens matched nothing.
 *
 * Measured (2026-07-28, in the since-retired React Storybook) against the
 * plop-generated wrapper: the element's properties held the requested axes
 * while its attributes held none, so no `:host([…])` axis rule matched and the
 * subtree rendered with the defaults.
 *
 * So the axes are mirrored to attributes here, in a layout effect that runs
 * after `createComponent`'s own (child effects flush before parent effects).
 * Writing an attribute calls back into Lit's `attributeChangedCallback`, which
 * re-sets the property to the value it already holds — `hasChanged` is false,
 * so there is no second render and no loop.
 *
 * Only axes the caller actually passed are written; `undefined` REMOVES the
 * attribute. That preserves the preset model's "density/contrast are optional,
 * an absent attribute means this preset takes no position" semantics, and is
 * the reason this cannot simply be `reflect: true` on the element.
 */
export const ALTheme = React.forwardRef<ALWebTheme, ALThemeProps>(function ALTheme(props, forwardedRef) {
  const innerRef = React.useRef<ALWebTheme | null>(null);

  // No dependency array — same shape as `createComponent`'s own effect, so an
  // axis that changes on any re-render (a Storybook toolbar switch, say) is
  // always mirrored.
  React.useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    for (const axis of AXES) {
      const value = (props as Record<string, unknown>)[axis];
      if (value === undefined || value === null || value === '') el.removeAttribute(axis);
      else el.setAttribute(axis, String(value));
    }
  });

  return React.createElement(ALThemeBase, {
    ...props,
    ref: (node: ALWebTheme | null) => {
      innerRef.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) (forwardedRef as React.MutableRefObject<ALWebTheme | null>).current = node;
    }
  });
});
