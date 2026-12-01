'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALSegmentedBar as ALWebSegmentedBar } from '@southleft/al-web-components/components/segmented-bar';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebSegmentedBar.el, ALWebSegmentedBar],
  suffix: PackageJson.version
});

/**
 * `onSegmentedBarPartChange`: the highlight moved to another part, by pointer or keyboard, or
 * hid. `index` is the part's position among the parts drawn and `row` its entry of `data`; once
 * the highlight hides they are `-1` and `null`.
 */
export type ALSegmentedBarPartChangeEvent = CustomEvent<{ index: number; row: { label: string; value: number } | null }>;

// `data` is passed as a JS array and `valueFormat` as an object: React sets them as
// properties, so they need no JSON. The table view's al-table and toggle al-button are
// registered by the element itself, under the same version suffix.
export const ALSegmentedBar = createComponent({
  react: React,
  tagName: elementMap.get(ALWebSegmentedBar.el),
  elementClass: ALWebSegmentedBar,
  events: {
    onSegmentedBarPartChange: 'onSegmentedBarPartChange' as EventName<ALSegmentedBarPartChangeEvent>
  }
});
