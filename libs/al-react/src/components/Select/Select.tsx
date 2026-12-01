'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALSelect as ALWebSelect } from '@southleft/al-web-components/components/select';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebSelect.el, ALWebSelect],
  suffix: PackageJson.version
});

/** `onSelectChange`: the user picked a different option. Mirrors the `@fires` type on `al-select`. */
export type ALSelectChangeEvent = CustomEvent<{ value: string; label: string }>;

/** `onSelectOpen` / `onSelectClose`: the option panel opened (`active: true`) or closed (`active: false`). */
export type ALSelectToggleEvent = CustomEvent<{ active: boolean }>;

export const ALSelect = createComponent({
  react: React,
  tagName: elementMap.get(ALWebSelect.el),
  elementClass: ALWebSelect,
  events: {
    onSelectChange: 'onSelectChange' as EventName<ALSelectChangeEvent>,
    onSelectClose: 'onSelectClose' as EventName<ALSelectToggleEvent>,
    onSelectOpen: 'onSelectOpen' as EventName<ALSelectToggleEvent>
  }
});
