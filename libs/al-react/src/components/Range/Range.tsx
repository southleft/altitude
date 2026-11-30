'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALRange as ALWebRange } from '@southleft/al-web-components/components/range';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebRange.el, ALWebRange],
  suffix: PackageJson.version
});

/** Single mode sends `{ value }`; dual mode (`behavior="range"`) sends `{ minValue, maxValue, minSelected, maxSelected }`. */
export type ALRangeDragEvent = CustomEvent<{ value?: number; minValue?: number; maxValue?: number; minSelected?: number; maxSelected?: number }>;
export type ALRangeOutputValueChangeEvent = CustomEvent<{ value: number }>;

export const ALRange = createComponent({
  react: React,
  tagName: elementMap.get(ALWebRange.el),
  elementClass: ALWebRange,
  events: {
    onRangeDrag: 'onRangeDrag' as EventName<ALRangeDragEvent>,
    onRangeOutputValueChange: 'onRangeOutputValueChange' as EventName<ALRangeOutputValueChangeEvent>
  }
});
