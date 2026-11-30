'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALThemeSwitcher as ALWebThemeSwitcher } from '@southleft/al-web-components/components/theme-switcher';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

/** The switcher's fixed entries. `southleft` only switches to dark mode (the brand axis is gone). */
export type ThemeSwitcherKey = 'dark' | 'light' | 'southleft';
/** `onThemeSwitcherChange` — `scoped` is false when the deprecated global token swap was used. */
export type ThemeSwitcherChangeEvent = CustomEvent<{
  currentTheme: ThemeSwitcherKey;
  currentLogo: string | undefined;
  scoped: boolean;
}>;

const elementMap = register({
  elements: [ALWebThemeSwitcher.el, ALWebThemeSwitcher],
  suffix: PackageJson.version
});

export const ALThemeSwitcher = createComponent({
  react: React,
  tagName: elementMap.get(ALWebThemeSwitcher.el),
  elementClass: ALWebThemeSwitcher,
  events: {
    onThemeSwitcherChange: 'onThemeSwitcherChange' as EventName<ThemeSwitcherChangeEvent>
  }
});
