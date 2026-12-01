'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALRadio as ALWebRadio } from '@southleft/al-web-components/components/radio';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebRadio.el, ALWebRadio],
  suffix: PackageJson.version
});

export type ALRadioChangeEvent = CustomEvent<{ checked: boolean; name: string; value: string }>;

export const ALRadio = createComponent({
  react: React,
  tagName: elementMap.get(ALWebRadio.el),
  elementClass: ALWebRadio,
  events: {
    onRadioChange: 'onRadioChange' as EventName<ALRadioChangeEvent>
  }
});
