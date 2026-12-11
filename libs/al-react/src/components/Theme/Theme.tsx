'use client';

import { createComponent } from '@lit/react';
import { ALTheme as ALWebTheme } from '@southleft/al-web-components/components/theme';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebTheme.el, ALWebTheme],
  suffix: PackageJson.version
});

/**
 * React wrapper for `<al-theme>`. A plain `createComponent` call since #117:
 * the element mirrors every axis prop (`colorScheme`, `density`, `textSize`,
 * `contrast`, `motion`, `shape`) onto itself as `data-al-<axis>` (the colour
 * scheme as `data-al-color-scheme`, plus its v2 name `data-al-mode` through
 * v3; the deprecated `mode` prop still works), which is what the
 * design system's stylesheet selects on, so setting the PROPERTIES (what
 * `@lit/react` does) is enough. Until then density, motion and shape were
 * `:host([density='…'])` rules that needed the plain attribute, and this
 * wrapper copied each prop onto it in a layout effect.
 */
export const ALTheme = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTheme.el) as string,
  elementClass: ALWebTheme,
  events: {}
});

export type ALThemeProps = React.ComponentPropsWithoutRef<typeof ALTheme>;
