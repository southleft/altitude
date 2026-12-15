'use client';

import React from 'react';
import { createComponent } from '@lit/react';
import { ALDescriptionList as ALWebDescriptionList } from '@southleft/al-web-components/components/description-list';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebDescriptionList.el, ALWebDescriptionList],
  suffix: PackageJson.version
});

export const ALDescriptionList = createComponent({
  react: React,
  tagName: elementMap.get(ALWebDescriptionList.el),
  elementClass: ALWebDescriptionList,
  events: {}
});
