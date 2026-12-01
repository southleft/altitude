'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALTab as ALWebTab } from '@southleft/al-web-components/components/tab';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebTab.el, ALWebTab],
  suffix: PackageJson.version
});

/**
 * `onTabSelect`: this tab was clicked. `value` is the tab element and `index` its
 * position. Prefer `onTabsChange` on the parent `ALTabs`, which owns selection.
 */
export type ALTabSelectEvent = CustomEvent<{ value: ALWebTab; index: number }>;

export const ALTab = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTab.el),
  elementClass: ALWebTab,
  events: {
    onTabSelect: 'onTabSelect' as EventName<ALTabSelectEvent>
  }
});
