'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALDateTimePicker as ALWebDateTimePicker } from '@southleft/al-web-components/components/date-time-picker';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDateTimePicker.el, ALWebDateTimePicker],
  suffix: PackageJson.version
});

/** `onDateTimePickerOpen` / `onDateTimePickerClose`: the popup opened (`activeCalendar: true`) or closed (`false`). */
export type ALDateTimePickerToggleEvent = CustomEvent<{ activeCalendar: boolean }>;
/** `onDateTimePickerDateChange` / `onDateTimePickerTimeChange`: the user picked a day or a time; `value` is the field's new text. */
export type ALDateTimePickerChangeEvent = CustomEvent<{ value: string }>;

export const ALDateTimePicker = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDateTimePicker.el),
  elementClass: ALWebDateTimePicker,
  events: {
    onDateTimePickerClose: 'onDateTimePickerClose' as EventName<ALDateTimePickerToggleEvent>,
    onDateTimePickerDateChange: 'onDateTimePickerDateChange' as EventName<ALDateTimePickerChangeEvent>,
    onDateTimePickerOpen: 'onDateTimePickerOpen' as EventName<ALDateTimePickerToggleEvent>,
    onDateTimePickerTimeChange: 'onDateTimePickerTimeChange' as EventName<ALDateTimePickerChangeEvent>
  }
});
