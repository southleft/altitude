'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALPagination as ALWebPagination } from '@southleft/al-web-components/components/pagination';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

const elementMap = register({
  elements: [ALWebPagination.el, ALWebPagination],
  suffix: PackageJson.version
});

export type ALPaginationChangeEvent = CustomEvent<{ pageNumber: number; pageSize: number; totalRecordSize: number }>;

export const ALPagination = createComponent({
  react: React,
  tagName: elementMap.get(ALWebPagination.el),
  elementClass: ALWebPagination,
  events: {
    onPaginationChange: 'onPaginationChange' as EventName<ALPaginationChangeEvent>
  }
});
