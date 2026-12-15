'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALDescriptionItem as ALWebDescriptionItem } from '@southleft/al-web-components/components/description-item';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDescriptionItem.el, ALWebDescriptionItem],
  suffix: PackageJson.version
});

export const ALDescriptionItem = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDescriptionItem.el),
  elementClass: ALWebDescriptionItem,
  events: {}
});
