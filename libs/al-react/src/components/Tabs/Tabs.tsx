'use client';

import { createComponent, type EventName } from '@lit/react';
import type { ALTab as ALWebTab } from '@southleft/al-web-components/components/tab';
import { ALTabs as ALWebTabs } from '@southleft/al-web-components/components/tabs';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebTabs.el, ALWebTabs],
  suffix: PackageJson.version
});

/**
 * `onTabsChange`: the USER selected a tab (click, arrow keys or a scroll button).
 * `value` is the selected tab element and `activeTabIdx` its index. Not fired when
 * `activeIndex` is set programmatically.
 */
export type ALTabsChangeEvent = CustomEvent<{ value: ALWebTab; activeTabIdx: number }>;

export const ALTabs = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTabs.el),
  elementClass: ALWebTabs,
  events: {
    onTabsChange: 'onTabsChange' as EventName<ALTabsChangeEvent>
  }
});
