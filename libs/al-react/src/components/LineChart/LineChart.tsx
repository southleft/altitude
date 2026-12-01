'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALLineChart as ALWebLineChart } from '@southleft/al-web-components/components/line-chart';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebLineChart.el, ALWebLineChart],
  suffix: PackageJson.version
});

// `data` and `series` are passed as JS arrays and `valueFormat` / `xFormat` as objects: React
// sets them as properties, so they need no JSON. The table view's al-table and toggle al-button
// are registered by the element itself, under the same version suffix.
export const ALLineChart = createComponent({
  react: React,
  tagName: elementMap.get(ALWebLineChart.el),
  elementClass: ALWebLineChart,
  events: {
    onLineChartPointChange: 'onLineChartPointChange'
  }
});
