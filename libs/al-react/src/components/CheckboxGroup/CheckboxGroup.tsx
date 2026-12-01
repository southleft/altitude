'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALCheckboxGroup as ALWebCheckboxGroup } from '@southleft/al-web-components/components/checkbox-group';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCheckboxGroup.el, ALWebCheckboxGroup],
  suffix: PackageJson.version
});

/**
 * `onCheckboxGroupChange`: a checkbox in the group was toggled. `checkedValues` is the whole
 * group's selection. Mirrors the `@fires` type on `al-checkbox-group`.
 */
export type ALCheckboxGroupChangeEvent = CustomEvent<{
  checked: boolean;
  value: string;
  checkedValues: string[];
  originalEvent: CustomEvent;
}>;

export const ALCheckboxGroup = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCheckboxGroup.el),
  elementClass: ALWebCheckboxGroup,
  events: {
    // Was `onChange: 'change'` — al-checkbox-group dispatched no events at all,
    // so the React prop was dead. checkbox-group.ts now re-emits a group-level
    // 'onCheckboxGroupChange' from the bubbling per-checkbox 'onCheckboxChange'.
    onCheckboxGroupChange: 'onCheckboxGroupChange' as EventName<ALCheckboxGroupChangeEvent>
  }
});
