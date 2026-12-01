'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALTimeSelectorList as ALWebTimeSelectorList } from '@southleft/al-web-components/components/time-selector-list';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `onTimeSelectorListChange` — the picked slot, formatted with the list's display format. */
export type TimeSelectorListChangeEvent = CustomEvent<{ value: string }>;

const elementMap = register({
  elements: [ALWebTimeSelectorList.el, ALWebTimeSelectorList],
  suffix: PackageJson.version
});

export const ALTimeSelectorList = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTimeSelectorList.el),
  elementClass: ALWebTimeSelectorList,
  events: {
    onTimeSelectorListChange: 'onTimeSelectorListChange' as EventName<TimeSelectorListChangeEvent>
  }
});
