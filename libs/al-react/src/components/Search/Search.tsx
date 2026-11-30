'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALSearch as ALWebSearch } from '@southleft/al-web-components/components/search';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebSearch.el, ALWebSearch],
  suffix: PackageJson.version
});

/** `onSearchChange`: the query as typed; `null` when the clear button empties the field. */
export type ALSearchChangeEvent = CustomEvent<{ value: string | null }>;

/** `onSearchSubmit`: the Search button or Enter (with no result highlighted) submitted the query. */
export type ALSearchSubmitEvent = CustomEvent<{ value: string }>;

/** `onSearchSelect`: the user chose a result; `value` is its value (or text), `label` its text. */
export type ALSearchSelectEvent = CustomEvent<{ value: string; label: string }>;

export const ALSearch = createComponent({
  react: React,
  tagName: elementMap.get(ALWebSearch.el),
  elementClass: ALWebSearch,
  events: {
    onSearchChange: 'onSearchChange' as EventName<ALSearchChangeEvent>,
    onSearchSelect: 'onSearchSelect' as EventName<ALSearchSelectEvent>,
    onSearchSubmit: 'onSearchSubmit' as EventName<ALSearchSubmitEvent>
  }
});
