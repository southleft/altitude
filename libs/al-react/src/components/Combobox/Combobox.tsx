'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALCombobox as ALWebCombobox } from '@southleft/al-web-components/components/combobox';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCombobox.el, ALWebCombobox],
  suffix: PackageJson.version
});

/** One option of `items`, as reported in `onComboboxChange`. */
export interface ALComboboxOption {
  label: string;
  value?: string;
  disabled?: boolean;
}
/** `onComboboxFilter`: the text changed (before filtering). */
export type ALComboboxFilterEvent = CustomEvent<{ query: string }>;
/** `onComboboxChange`: the user picked an option. `value` falls back to the option's label. */
export type ALComboboxChangeEvent = CustomEvent<{ value: string; label: string; item: ALComboboxOption }>;
/** `onComboboxOpen` / `onComboboxClose`: the listbox opened (`active: true`) or closed (`false`). */
export type ALComboboxToggleEvent = CustomEvent<{ active: boolean }>;

export const ALCombobox = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCombobox.el),
  elementClass: ALWebCombobox,
  events: {
    onComboboxFilter: 'onComboboxFilter' as EventName<ALComboboxFilterEvent>,
    onComboboxChange: 'onComboboxChange' as EventName<ALComboboxChangeEvent>,
    onComboboxOpen: 'onComboboxOpen' as EventName<ALComboboxToggleEvent>,
    onComboboxClose: 'onComboboxClose' as EventName<ALComboboxToggleEvent>
  }
});
