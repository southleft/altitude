'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALCandlestickChart as ALWebCandlestickChart } from '@southleft/al-web-components/components/candlestick-chart';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebCandlestickChart.el, ALWebCandlestickChart],
  suffix: PackageJson.version
});

/**
 * `onCandlestickChartPointChange`: the highlight moved to another period, by pointer or
 * keyboard, or hid. `index` is the period's position in time order and `row` its entry of
 * `data`; once the highlight hides they are `-1` and `null`.
 */
export type ALCandlestickChartPointChangeEvent = CustomEvent<{ index: number; row: Record<string, unknown> | null }>;

// `data` and `series` are passed as JS arrays and `valueFormat` / `volumeFormat` / `xFormat` as
// objects: React sets them as properties, so they need no JSON. The table view's al-table and
// toggle al-button are registered by the element itself, under the same version suffix.
export const ALCandlestickChart = createComponent({
  react: React,
  tagName: elementMap.get(ALWebCandlestickChart.el),
  elementClass: ALWebCandlestickChart,
  events: {
    onCandlestickChartPointChange: 'onCandlestickChartPointChange' as EventName<ALCandlestickChartPointChangeEvent>
  }
});
