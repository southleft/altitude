'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALThemeSwitcher as ALWebThemeSwitcher } from '@southleft/al-web-components/components/theme-switcher';
import type { ThemeSwitcherAxis, ThemeSwitcherSettings } from '@southleft/al-web-components/components/theme-switcher';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

export type { ThemeSwitcherAxis, ThemeSwitcherSettings };

/** The v2 entry keys `setTheme` still accepts. `southleft` sets the dark colour scheme. */
export type ThemeSwitcherKey = 'dark' | 'light' | 'southleft';

/**
 * `onThemeSwitcherChange` — `axis` is the axis changed (`null` after a reset), `value` its
 * new value (`null` when removed), `settings` every axis's value, `scoped` whether an
 * `<al-theme>` (rather than `<html>`) was set. `currentTheme` is the colour scheme, kept for v2.
 */
export type ThemeSwitcherChangeEvent = CustomEvent<{
  axis: ThemeSwitcherAxis | null;
  value: string | null;
  settings: ThemeSwitcherSettings;
  scoped: boolean;
  currentTheme: 'light' | 'dark' | null;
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
