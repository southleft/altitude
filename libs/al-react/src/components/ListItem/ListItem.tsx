'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALListItem as ALWebListItem } from '@southleft/al-web-components/components/list-item';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebListItem.el, ALWebListItem],
  suffix: PackageJson.version
});

/** `select` carries the row's `value` itself as its detail (a string, or an object with label and value). */
export type ALListItemSelectEvent = CustomEvent<string | { label: string; value: unknown; [key: string]: unknown }>;

/*
 * The DOM event is the bare name `select`. It is mapped to `onListItemSelect` because React's own
 * `onSelect` prop is a different event (text selection).
 */
export const ALListItem = createComponent({
  react: React,
  tagName: elementMap.get(ALWebListItem.el),
  elementClass: ALWebListItem,
  events: {
    onListItemSelect: 'select' as EventName<ALListItemSelectEvent>
  }
});
