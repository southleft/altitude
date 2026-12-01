'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALInputStepper as ALWebInputStepper } from '@southleft/al-web-components/components/input-stepper';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/** `event.detail` of `onInputStepperChange`, fired only when the value really changes. */
export interface InputStepperChangeDetail {
  /** The new value, already clamped to `min` / `max`. */
  value: number;
}

const elementMap = register({
  elements: [ALWebInputStepper.el, ALWebInputStepper],
  suffix: PackageJson.version
});

export const ALInputStepper = createComponent({
  react: React,
  tagName: elementMap.get(ALWebInputStepper.el),
  elementClass: ALWebInputStepper,
  events: {
    onInputStepperChange: 'onInputStepperChange' as EventName<CustomEvent<InputStepperChangeDetail>>
  }
});
