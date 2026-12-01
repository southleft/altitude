'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALCheckbox as ALWebCheckbox } from '@southleft/al-web-components/components/checkbox';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCheckbox.el, ALWebCheckbox],
  suffix: PackageJson.version
});

/** `onCheckboxChange`: the user toggled the checkbox. Mirrors the `@fires` type on `al-checkbox`. */
export type ALCheckboxChangeEvent = CustomEvent<{ checked: boolean; indeterminate: boolean; value: string }>;

export const ALCheckbox = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCheckbox.el),
  elementClass: ALWebCheckbox,
  events: {
    onCheckboxChange: 'onCheckboxChange' as EventName<ALCheckboxChangeEvent>
  }
});
