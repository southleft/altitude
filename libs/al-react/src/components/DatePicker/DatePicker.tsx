'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALDatePicker as ALWebDatePicker } from '@southleft/al-web-components/components/date-picker';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDatePicker.el, ALWebDatePicker],
  suffix: PackageJson.version
});

/** `onDatePickerOpen` / `onDatePickerClose`: the calendar popup opened (`activeCalendar: true`) or closed (`false`). */
export type ALDatePickerToggleEvent = CustomEvent<{ activeCalendar: boolean }>;
/** `onDatePickerChange`: the user picked a day; `value` is formatted with `dateFormat`. */
export type ALDatePickerChangeEvent = CustomEvent<{ value: string }>;

export const ALDatePicker = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDatePicker.el),
  elementClass: ALWebDatePicker,
  events: {
    onDatePickerChange: 'onDatePickerChange' as EventName<ALDatePickerChangeEvent>,
    onDatePickerClose: 'onDatePickerClose' as EventName<ALDatePickerToggleEvent>,
    onDatePickerOpen: 'onDatePickerOpen' as EventName<ALDatePickerToggleEvent>
  }
});
