'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALDek as ALWebDek } from '@southleft/al-web-components/components/dek';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDek.el, ALWebDek],
  suffix: PackageJson.version
});

export const ALDek = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDek.el),
  elementClass: ALWebDek,
  events: {}
});
