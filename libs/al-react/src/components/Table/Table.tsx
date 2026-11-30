'use client';

import { createComponent, type EventName } from '@lit/react';
import { ALTable as ALWebTable } from '@southleft/al-web-components/components/table';
import type {
  ALTableRowSelectDetail,
  ALTableSelectAllDetail,
  ALTableSortDetail
} from '@southleft/al-web-components/components/table';
import register from '@southleft/al-web-components/directives/register';
import React from 'react';
import PackageJson from '../../../package.json' with { type: 'json' };

/**
 * The table's data model, re-exported so a React consumer can type its `columns` and `data`
 * (`const columns: ALTableColumn[] = [...]`) without importing from the web-components package.
 */
export type {
  ALTableBadgeStatus,
  ALTableCellType,
  ALTableColumn,
  ALTableMeterStatus,
  ALTableRow,
  ALTableRowSelectDetail,
  ALTableSelectAllDetail,
  ALTableSortDetail,
  ALTableSortDirection,
  ALTableTrend
} from '@southleft/al-web-components/components/table';

const elementMap = register({
  elements: [ALWebTable.el, ALWebTable],
  suffix: PackageJson.version
});

export const ALTable = createComponent({
  react: React,
  tagName: elementMap.get(ALWebTable.el),
  elementClass: ALWebTable,
  events: {
    onTableSort: 'onTableSort' as EventName<CustomEvent<ALTableSortDetail>>,
    onTableRowSelect: 'onTableRowSelect' as EventName<CustomEvent<ALTableRowSelectDetail>>,
    onTableSelectAll: 'onTableSelectAll' as EventName<CustomEvent<ALTableSelectAllDetail>>
  }
});
