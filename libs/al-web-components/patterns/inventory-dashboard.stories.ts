import { html } from 'lit';
import '../components/alert/alert';
import '../components/avatar/avatar';
import '../components/badge/badge';
import '../components/bar-chart/bar-chart';
import '../components/breadcrumbs/breadcrumbs';
import '../components/breadcrumbs-item/breadcrumbs-item';
import '../components/button/button';
import '../components/card/card';
import '../components/chip/chip';
import '../components/drawer/drawer';
import '../components/empty-state/empty-state';
import '../components/file-upload/file-upload';
import '../components/footer/footer';
import '../components/header/header';
import '../components/heading/heading';
import '../components/icon/icon';
import '../components/input/input';
import '../components/input-stepper/input-stepper';
import '../components/layout/layout';
import '../components/line-chart/line-chart';
import '../components/link/link';
import '../components/list/list';
import '../components/list-item/list-item';
import '../components/logo/logo';
import '../components/menu/menu';
import '../components/menu-item/menu-item';
import '../components/meter/meter';
import '../components/pagination/pagination';
import '../components/popover/popover';
import '../components/select/select';
import '../components/side-nav/side-nav';
import '../components/side-nav-item/side-nav-item';
import '../components/sparkline/sparkline';
import '../components/stat/stat';
import '../components/table/table';
import {
  bell,
  chartBar,
  cloudArrowUp,
  currencyDollar,
  downloadSimple,
  funnel,
  gear,
  magnifyingGlass,
  packageIcon,
  plus,
  question,
  squaresFour,
  storefront,
  truck,
  warehouse,
  warningCircle,
  xCircle
} from '../components/icon/glyphs';
import { registerIcons } from '../components/icon/registry';
import {
  CAPACITY_THRESHOLDS,
  CATEGORIES,
  CATEGORY_SERIES,
  CATEGORY_VALUE,
  KPIS,
  MOVEMENT,
  MOVEMENT_RANGES,
  MOVEMENT_SERIES,
  PURCHASE_ORDERS,
  STOCK_COLUMNS,
  STOCK_ROWS,
  STOCK_STATUSES,
  STOCK_TOTAL,
  WAREHOUSE_OPTIONS,
  WAREHOUSES
} from './inventory-dashboard.data';

// Explicit registration, the production pattern for <al-icon name="…">: only these glyphs ship.
registerIcons({
  bell,
  'chart-bar': chartBar,
  'cloud-arrow-up': cloudArrowUp,
  'currency-dollar': currencyDollar,
  'download-simple': downloadSimple,
  funnel,
  gear,
  'magnifying-glass': magnifyingGlass,
  package: packageIcon,
  plus,
  question,
  'squares-four': squaresFour,
  storefront,
  truck,
  warehouse,
  'warning-circle': warningCircle,
  'x-circle': xCircle
});

/*
 * Every array or object an element takes is written as a JSON attribute
 * (`data=${JSON.stringify(…)}`), never as a `.data=${…}` property: the docs site serialises this
 * story to the static markup readers copy, and only attribute bindings survive that. Both forms
 * set the same property.
 */
const json = (value: unknown) => JSON.stringify(value);

const meta = {
  title: 'Patterns/Product Inventory Dashboard',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A product inventory dashboard on the `al-side-nav` app shell: a banner `al-header`, KPI tiles with sparklines, ' +
          'a stock-movement line chart, warehouse-capacity meters, stock value by category, open purchase orders, and a ' +
          'filterable, selectable stock table whose meter and badge cells come from JSON alone. Every arrangement is ' +
          '`al-layout`, every span an `al-u-grid__item col:N@bp` class, every colour and space a token.'
      }
    }
  }
};

export default meta;

/**
 * The whole page. Landmarks: `al-side-nav` (navigation "Primary"), `al-header` outside `main`
 * (banner), `main`, `al-footer` (contentinfo); one `h1`, then `h2` per section.
 */
export const Default = {
  parameters: {
    docs: {
      description: {
        story:
          'Page shell: `<html lang="en" data-al-color-scheme="light">` (the stylesheet\'s `:root` is dark, and `<al-theme>` paints no box, ' +
          'so the mode on `<html>` is what paints the page), `css/main.css` then the design system\'s own bundle, `project/<id>.css`, ' +
          '`<script>window.alAutoRegistry = true;</script>` inline in `<head>`, one import per element used, `registerIcons()` for ' +
          'the glyphs, and `<al-theme color-scheme="light">` around this markup. The shell grid\'s first track is `auto`, so it is as wide as ' +
          'the nav (256px, or the 64px rail); the second is `minmax(0, 1fr)`, so the wide table scrolls inside `main`. ' +
          'Your script owns what markup cannot: re-sort `data` on `onTableSort` (lowest stock first is the initial order), enable the ' +
          'bulk actions and update the live count from `onTableRowSelect` / `onTableSelectAll` (`selectedRowKeys`), re-query on ' +
          '`onSelectChange`, `onInputChange`, `onChipClose` and `onPaginationChange`, and swap the table for the `hidden` empty state ' +
          'when nothing matches. "Add product" opens a modal drawer; save from its footer.'
      }
    }
  },
  render: () => html`
    <!-- APP SHELL: nav column (auto) + content column (minmax(0, 1fr)); one column below 768px -->
    <al-layout variant="grid" gap="none" style="--al-layout-template: auto minmax(0, 1fr)">
      <al-side-nav label="Primary" hasCollapseButton>
        <al-logo slot="header" href="#overview" label="Altitude, inventory home"></al-logo>
        <al-side-nav-item href="#overview" value="overview"><al-icon slot="before" name="squares-four"></al-icon>Overview</al-side-nav-item>
        <al-side-nav-item href="#inventory" value="inventory" isCurrent><al-icon slot="before" name="package"></al-icon>Inventory</al-side-nav-item>
        <al-side-nav-item href="#purchase-orders" value="purchase-orders"><al-icon slot="before" name="truck"></al-icon>Purchase orders<al-badge slot="after">${PURCHASE_ORDERS.length}</al-badge></al-side-nav-item>
        <al-side-nav-item href="#suppliers" value="suppliers"><al-icon slot="before" name="storefront"></al-icon>Suppliers</al-side-nav-item>
        <al-side-nav-item href="#warehouses" value="warehouses"><al-icon slot="before" name="warehouse"></al-icon>Warehouses</al-side-nav-item>
        <al-side-nav-item href="#reports" value="reports"><al-icon slot="before" name="chart-bar"></al-icon>Reports</al-side-nav-item>
        <al-side-nav-item slot="footer" href="#settings" value="settings"><al-icon slot="before" name="gear"></al-icon>Settings</al-side-nav-item>
        <al-side-nav-item slot="footer" href="#help" value="help"><al-icon slot="before" name="question"></al-icon>Help</al-side-nav-item>
      </al-side-nav>

      <al-layout gap="lg">
        <!-- BANNER: outside main, so it is the page's banner landmark. Not sticky: below lg the nav's menu button scrolls
             with the page, so a pinned header would leave the primary navigation behind. -->
        <al-header>
          <al-layout direction="row" justify="between" align="center" gap="md">
            <al-breadcrumbs label="Breadcrumb">
              <al-breadcrumbs-item href="#overview">Home</al-breadcrumbs-item>
              <al-breadcrumbs-item>Inventory</al-breadcrumbs-item>
            </al-breadcrumbs>
            <al-layout direction="row" align="center" gap="xs">
              <al-button variant="bare" hideText label="Notifications"><al-icon slot="before" name="bell"></al-icon></al-button>
              <al-popover variant="menu" position="bottom-left">
                <al-button slot="trigger" variant="bare" hideText label="Account menu"><al-avatar slot="before" variant="sm">JL</al-avatar></al-button>
                <al-menu label="Account">
                  <al-menu-item href="#profile">Profile</al-menu-item>
                  <al-menu-item href="#account-settings">Account settings</al-menu-item>
                  <al-menu-item href="#sign-out">Sign out</al-menu-item>
                </al-menu>
              </al-popover>
            </al-layout>
          </al-layout>
        </al-header>

        <main>
          <al-layout variant="constrained" size="full" gutter="md" gap="lg">
            <!-- PAGE HEADER: title block, page actions -->
            <al-layout direction="row" justify="between" align="end" wrap gap="md">
              <al-layout gap="xs">
                <al-heading tagName="h1" variant="lg">Inventory overview</al-heading>
                <span class="al-u-recipe-typography-body-sm">All warehouses · Synced 2 minutes ago</span>
              </al-layout>
              <al-layout direction="row" align="center" wrap gap="sm">
                <al-button variant="tertiary"><al-icon slot="before" name="download-simple"></al-icon>Export CSV</al-button>
                <al-drawer position="right" hasBackdrop>
                  <al-button slot="trigger"><al-icon slot="before" name="plus"></al-icon>Add product</al-button>
                  <al-heading slot="header" tagName="h2" variant="sm">Add product</al-heading>
                  <al-layout gap="md">
                    <al-input label="Product name" isRequired></al-input>
                    <al-input label="SKU" isRequired fieldNote="Such as EL-2318"></al-input>
                    <al-select label="Category" placeholder="Choose a category" isRequired>
                      <al-list>${CATEGORIES.map(
                        (option) => html`
                        <al-list-item value=${option.value}>${option.label}</al-list-item>`
                      )}
                      </al-list>
                    </al-select>
                    <al-select label="Warehouse" placeholder="Choose a warehouse" isRequired>
                      <al-list>${WAREHOUSE_OPTIONS.slice(1).map(
                        (option) => html`
                        <al-list-item value=${option.value}>${option.label}</al-list-item>`
                      )}
                      </al-list>
                    </al-select>
                    <al-layout variant="grid" columns="2" gap="md" noCollapse>
                      <al-input-stepper label="Opening stock" value="0" min="0"></al-input-stepper>
                      <al-input-stepper label="Reorder point" value="20" min="0" step="5"></al-input-stepper>
                    </al-layout>
                    <al-input type="number" label="Unit cost" min="0" placeholder="0.00"><al-icon slot="before" name="currency-dollar"></al-icon></al-input>
                    <al-file-upload label="Product image" accept="image/png, image/jpeg" fieldNote="PNG or JPEG, up to 10 MB" fileSizeLimit="10">
                      <al-icon name="cloud-arrow-up" size="xxl"></al-icon>
                      <span class="al-u-recipe-typography-body-sm">Drag an image here or click to browse</span>
                    </al-file-upload>
                  </al-layout>
                  <al-layout slot="footer" direction="row" justify="end" gap="sm" grow>
                    <al-button variant="tertiary">Cancel</al-button>
                    <al-button>Save product</al-button>
                  </al-layout>
                </al-drawer>
              </al-layout>
            </al-layout>

            <!-- EXCEPTION: shown by default; isDismissible adds the close button -->
            <al-alert variant="warning" heading="8 products will run out before their next delivery" isDismissible>
              USB-C docks and Bluetooth speakers are short in Austin and Newark, and 6 more products are close behind.
              <al-button slot="action" variant="secondary" size="sm">Review low stock</al-button>
            </al-alert>

            <!-- KPI BAND: full width below md, two up at md, four up at xl -->
            <al-layout variant="grid" columns="12" gap="md">${KPIS.map(
              (kpi) => html`
              <al-stat class="al-u-grid__item col:12 col:6@md col:3@xl" label=${kpi.label} value=${kpi.value} trend=${kpi.trend} delta=${kpi.delta} ?isPolarityInverted=${kpi.isPolarityInverted}>
                <al-icon slot="icon" name=${kpi.icon}></al-icon>
                <al-sparkline slot="chart" size="md" label=${kpi.historyLabel} trend=${kpi.trend} values=${json(kpi.history)} valueFormat=${json(kpi.historyFormat)} ?isPolarityInverted=${kpi.isPolarityInverted}></al-sparkline>
              </al-stat>`
            )}
            </al-layout>

            <!-- INSIGHTS: 8 + 4, then 6 + 6 at xl; two up at md; stacked below md -->
            <al-layout variant="grid" columns="12" gap="md">
              <al-card class="al-u-grid__item col:12 col:8@xl">
                <al-line-chart
                  heading="Stock movement"
                  headingTagName="h2"
                  description="Units received and shipped per week, all warehouses"
                  xKey="week"
                  xType="time"
                  xLabel="Week of"
                  xFormat=${json({ month: 'short', day: 'numeric' })}
                  valueFormat=${json({ maximumFractionDigits: 0 })}
                  series=${json(MOVEMENT_SERIES)}
                  data=${json(MOVEMENT)}
                >
                  <al-layout slot="actions" direction="row" wrap gap="xs" role="group" aria-label="Range">${MOVEMENT_RANGES.map(
                    (range) => html`
                    <al-button size="sm" variant="tertiary" isPressed=${String(range.isPressed)}>${range.label}</al-button>`
                  )}
                  </al-layout>
                </al-line-chart>
              </al-card>

              <al-card class="al-u-grid__item col:12 col:6@md col:4@xl">
                <al-heading slot="header" tagName="h2" variant="sm">Warehouse capacity</al-heading>
                <al-layout gap="md">${WAREHOUSES.map(
                  (site) => html`
                  <al-meter label=${site.name} value=${site.used} max=${CAPACITY_THRESHOLDS.max} low=${CAPACITY_THRESHOLDS.low} high=${CAPACITY_THRESHOLDS.high} optimum=${CAPACITY_THRESHOLDS.optimum} valueText=${site.valueText}></al-meter>`
                )}
                </al-layout>
                <al-link slot="footer" href="#warehouses" variant="sm">Manage warehouses</al-link>
              </al-card>

              <al-card class="al-u-grid__item col:12 col:6@md col:6@xl">
                <al-bar-chart
                  heading="Stock value by category"
                  headingTagName="h2"
                  description="At cost, all warehouses"
                  orientation="horizontal"
                  xKey="category"
                  xLabel="Category"
                  hasValueLabels
                  valueFormat=${json({ style: 'currency', currency: 'USD', notation: 'compact' })}
                  series=${json(CATEGORY_SERIES)}
                  data=${json(CATEGORY_VALUE)}
                ></al-bar-chart>
              </al-card>

              <al-card class="al-u-grid__item col:12 col:6@xl">
                <al-layout slot="header" direction="row" justify="between" align="center" gap="sm" grow>
                  <al-heading tagName="h2" variant="sm">Open purchase orders</al-heading>
                  <al-badge variant="info">${PURCHASE_ORDERS.length} open</al-badge>
                </al-layout>
                <al-list>${PURCHASE_ORDERS.map(
                  (order) => html`
                  <al-list-item href=${`#purchase-orders/${order.id}`}>${order.id} · ${order.supplier}<al-badge slot="after" variant=${order.variant}>${order.status}</al-badge></al-list-item>`
                )}
                </al-list>
                <al-link slot="footer" href="#purchase-orders" variant="sm">View all purchase orders</al-link>
              </al-card>
            </al-layout>

            <!-- STOCK LEVELS: a full row, so the table has the page's width to scroll in -->
            <section aria-labelledby="stock-levels-heading">
              <al-layout gap="md">
                <al-layout direction="row" justify="between" align="center" wrap gap="sm">
                  <al-heading tagName="h2" variant="md" id="stock-levels-heading">Stock levels</al-heading>
                  <al-link href="#products" variant="sm">View all products</al-link>
                </al-layout>

                <!-- FILTERS: a grid, never a wrapping row (every field is full width) -->
                <al-layout variant="grid" columns="12" gap="sm">
                  <al-input class="al-u-grid__item col:12 col:6@md col:3@xl" label="Filter products" hideLabel placeholder="Name or SKU"><al-icon slot="before" name="magnifying-glass"></al-icon></al-input>
                  <al-select class="al-u-grid__item col:12 col:6@md col:3@xl" label="Category" hideLabel value="electronics">
                    <al-list>${CATEGORIES.map(
                      (option) => html`
                      <al-list-item value=${option.value}>${option.label}</al-list-item>`
                    )}
                    </al-list>
                  </al-select>
                  <al-select class="al-u-grid__item col:12 col:6@md col:3@xl" label="Stock status" hideLabel placeholder="Any stock status">
                    <al-list>${STOCK_STATUSES.map(
                      (option) => html`
                      <al-list-item value=${option.value}>${option.label}</al-list-item>`
                    )}
                    </al-list>
                  </al-select>
                  <al-select class="al-u-grid__item col:12 col:6@md col:3@xl" label="Warehouse" hideLabel value="all">
                    <al-list>${WAREHOUSE_OPTIONS.map(
                      (option) => html`
                      <al-list-item value=${option.value}>${option.label}</al-list-item>`
                    )}
                    </al-list>
                  </al-select>
                </al-layout>

                <!-- APPLIED FILTERS + BULK ACTIONS (your script enables them while rows are selected) -->
                <al-layout direction="row" justify="between" align="center" wrap gap="sm">
                  <al-layout direction="row" align="center" wrap gap="xs">
                    <al-chip isDismissible>Category: Electronics</al-chip>
                    <al-button variant="bare" size="sm">Clear filters</al-button>
                  </al-layout>
                  <al-layout direction="row" align="center" wrap gap="xs">
                    <span class="al-u-recipe-typography-body-sm" aria-live="polite">No products selected</span>
                    <al-button variant="secondary" size="sm" isDisabled>Create purchase order</al-button>
                    <al-button variant="tertiary" size="sm" isDisabled>Export selected</al-button>
                  </al-layout>
                </al-layout>

                <al-table
                  caption="Stock levels, Electronics, lowest stock first"
                  isCaptionHidden
                  isSelectable
                  rowKey="sku"
                  rowLabelKey="product"
                  sortKey="onHandText"
                  sortDirection="ascending"
                  columns=${json(STOCK_COLUMNS)}
                  data=${json(STOCK_ROWS)}
                ></al-table>

                <!-- NO MATCHES: your script swaps this in for the table and the pager -->
                <al-empty-state hidden heading="No products match these filters" description="Remove a filter or search by SKU instead.">
                  <al-icon slot="icon" name="funnel"></al-icon>
                  <al-button slot="actions" variant="tertiary">Clear filters</al-button>
                </al-empty-state>

                <al-pagination totalRecords=${STOCK_TOTAL} pageSize="10" pageSizeOptions=${json([10, 25, 50])} ariaLabel="Stock levels pages"></al-pagination>
              </al-layout>
            </section>
          </al-layout>
        </main>

        <al-footer>
          <al-layout variant="constrained" size="full" gutter="md">
            <al-layout direction="row" justify="between" align="center" wrap gap="sm">
              <span class="al-u-recipe-typography-body-xs">Stock figures refresh every 5 minutes.</span>
              <al-layout direction="row" align="center" wrap gap="md">
                <al-link href="#status" variant="xs">System status</al-link>
                <al-link href="#help" variant="xs">Help and support</al-link>
              </al-layout>
            </al-layout>
          </al-layout>
        </al-footer>
      </al-layout>
    </al-layout>
  `
};
