'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALCommandPalette as ALWebCommandPalette } from '@southleft/al-web-components/components/command-palette';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCommandPalette.el, ALWebCommandPalette],
  suffix: PackageJson.version
});

/** One entry of `actions`, as reported in `onCommandPaletteAction`. */
export interface ALCommandPaletteAction {
  id: string;
  label: string;
  group?: string;
  keywords?: string[];
  icon?: string;
}
/** `onCommandPaletteOpen` / `onCommandPaletteClose`: the palette opened (`active: true`) or closed (`false`). */
export type ALCommandPaletteToggleEvent = CustomEvent<{ active: boolean }>;
/** `onCommandPaletteAction`: the user chose an action; run it in your handler. */
export type ALCommandPaletteActionEvent = CustomEvent<{ action: ALCommandPaletteAction }>;

export const ALCommandPalette = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCommandPalette.el),
  elementClass: ALWebCommandPalette,
  events: {
    onCommandPaletteOpen: 'onCommandPaletteOpen' as EventName<ALCommandPaletteToggleEvent>,
    onCommandPaletteClose: 'onCommandPaletteClose' as EventName<ALCommandPaletteToggleEvent>,
    onCommandPaletteAction: 'onCommandPaletteAction' as EventName<ALCommandPaletteActionEvent>
  }
});
