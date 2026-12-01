'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALBarChart as ALWebBarChart } from '@southleft/al-web-components/components/bar-chart';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebBarChart.el, ALWebBarChart],
  suffix: PackageJson.version
});

/**
 * `onBarChartPointChange`: the highlight moved to another row, by pointer or keyboard, or hid.
 * `index` is the row's position in the drawn order and `row` its entry of `data`; once the
 * highlight hides they are `-1` and `null`.
 */
export type ALBarChartPointChangeEvent = CustomEvent<{ index: number; row: Record<string, unknown> | null }>;

// `data` and `series` are passed as JS arrays and `valueFormat` / `xFormat` as objects: React
// sets them as properties, so they need no JSON. The table view's al-table and toggle al-button
// are registered by the element itself, under the same version suffix.
export const ALBarChart = createComponent({
  react: React,
  tagName: elementMap.get(ALWebBarChart.el),
  elementClass: ALWebBarChart,
  events: {
    onBarChartPointChange: 'onBarChartPointChange' as EventName<ALBarChartPointChangeEvent>
  }
});
