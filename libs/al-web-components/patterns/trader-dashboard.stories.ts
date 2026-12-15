import { html } from 'lit';
import '../components/alert/alert';
import '../components/avatar/avatar';
import '../components/badge/badge';
import '../components/bar-chart/bar-chart';
import '../components/button/button';
import '../components/candlestick-chart/candlestick-chart';
import '../components/card/card';
import '../components/command-palette/command-palette';
import '../components/delta/delta';
import '../components/dialog/dialog';
import '../components/divider/divider';
import '../components/empty-state/empty-state';
import '../components/footer/footer';
import '../components/header/header';
import '../components/heading/heading';
import '../components/icon/icon';
import '../components/input/input';
import '../components/input-stepper/input-stepper';
import '../components/layout/layout';
import '../components/link/link';
import '../components/list/list';
import '../components/list-item/list-item';
import '../components/logo/logo';
import '../components/menu/menu';
import '../components/menu-item/menu-item';
import '../components/meter/meter';
import '../components/popover/popover';
import '../components/radio/radio';
import '../components/radio-group/radio-group';
import '../components/segmented-bar/segmented-bar';
import '../components/select/select';
import '../components/side-nav/side-nav';
import '../components/side-nav-item/side-nav-item';
import '../components/sparkline/sparkline';
import '../components/stat/stat';
import '../components/tab/tab';
import '../components/tab-panel/tab-panel';
import '../components/table/table';
import '../components/tabs/tabs';
import '../components/text-block/text-block';
import '../components/theme/theme';
import '../components/toast/toast';
import {
  arrowsLeftRight,
  bellRinging,
  chartLineUp,
  clockCounterClockwise,
  fileText,
  gear,
  listBullets,
  magnifyingGlass,
  plus,
  question,
  squaresFour,
  wallet
} from '../components/icon/glyphs';
import { registerIcons } from '../components/icon/registry';
import {
  ACCOUNT,
  PRICE_TRIGGERS,
  ALLOCATION_BY_POSITION,
  ALLOCATION_BY_SECTOR,
  COMMANDS,
  COUNTS,
  INDICES,
  NEWS,
  OPEN_ORDER_COLUMNS,
  OPEN_ORDERS,
  POSITION_COLUMNS,
  POSITIONS,
  QUOTE,
  SESSION,
  TICKET,
  UNREALIZED_PL,
  UNREALIZED_PL_SERIES,
  WATCHLIST_COLUMNS,
  WATCHLIST
} from './trader-dashboard.data';

// Explicit registration, the production pattern for <al-icon name="…">: only these glyphs ship.
registerIcons({
  'arrows-left-right': arrowsLeftRight,
  'bell-ringing': bellRinging,
  'chart-line-up': chartLineUp,
  'clock-counter-clockwise': clockCounterClockwise,
  'file-text': fileText,
  gear,
  'list-bullets': listBullets,
  'magnifying-glass': magnifyingGlass,
  plus,
  question,
  'squares-four': squaresFour,
  wallet
});

/*
 * Every array or object an element takes is written as a JSON attribute
 * (`data=${json(…)}`), never as a `.data=${…}` property: the docs site serialises this story to
 * the static markup readers copy, and only attribute bindings survive that. Both forms set the
 * same property.
 */
const json = (value: unknown) => JSON.stringify(value);

const meta = {
  title: 'Patterns/Stock Trader Dashboard',
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'A stock trader’s dashboard on the `al-side-nav` app shell, in compact density: index moves as `al-delta`, one hero ' +
          '`al-stat` with a sparkline and a margin `al-meter`, an `al-candlestick-chart` with its volume pane beside an order ticket, ' +
          'positions, orders and a watchlist in `al-table` with delta and sparkline cells, an `al-segmented-bar` allocation, a signed ' +
          '`al-bar-chart` of P/L, and news. Every arrangement is `al-layout`, every span an `al-u-grid__item col:N@bp` class, every ' +
          'colour and space a token.'
      }
    }
  }
};

export default meta;

/**
 * The whole page. Landmarks: `al-side-nav` (navigation "Primary"), `al-header` outside `main`
 * (banner), `main`, `al-footer` (contentinfo); one `h1`, then an `h2` per section.
 */
export const Default = {
  name: 'Dashboard',
  parameters: {
    docs: {
      description: {
        story:
          'Page shell: `<html lang="en" data-al-color-scheme="dark">` (or `"light"`), `css/main.css` then the design system\'s own bundle, `project/<id>.css`, ' +
          '`<script>window.alAutoRegistry = true;</script>` inline in `<head>`, one import per element used, and `registerIcons()` for ' +
          'the glyphs. The mode is set once, on `<html>`: the `<al-theme>` here sets only `density="compact"` and inherits the mode, ' +
          'so the body (painted from the root), the theme host and every component agree in dark and in light. The shell grid’s tracks ' +
          'follow the nav, which docks at 1024px: from there the first track is `auto`, as wide as the nav (256px, or the 64px rail), ' +
          'and the second is `minmax(0, 1fr)`, so wide tables scroll inside `main`; below 1024px the nav is a menu bar above a ' +
          'full-width page, so the shell is one column. A page stylesheet sets `--al-layout-template` from a `min-width: 1024px` media ' +
          'query on the shell’s class to do that. Your script owns what markup cannot: swap the chart’s `data` ' +
          'and move `isPressed` when a range is chosen, act on `onCommandPaletteAction`, send the order from **Place buy order** and ' +
          'then `open()` the toast, and refresh quotes by setting `data`, `value` and `values` again. Format every figure yourself: ' +
          'the table, the tiles and `al-delta` never do.'
      }
    }
  },
  render: () => html`
    <!--
      APP SHELL TRACKS follow the nav's dock breakpoint (lg, 1024px), not the grid's own collapse (md):
      below lg al-side-nav is only its menu bar, so an "auto" column there would be an empty strip
      down the page. One column below lg, nav column (auto) + content column (minmax(0, 1fr)) from it.
    -->
    <style>
      .app-shell {
        --al-layout-template: minmax(0, 1fr);
      }
      @media (min-width: 1024px) {
        .app-shell {
          --al-layout-template: auto minmax(0, 1fr);
        }
      }
    </style>
    <!-- DENSITY ONLY: the mode comes from <html data-al-color-scheme>, so this host inherits it -->
    <al-theme density="compact">
      <al-layout variant="grid" columns="1" gap="none" class="app-shell">
        <al-side-nav label="Primary" hasCollapseButton>
          <al-logo slot="header" href="/" label="Altitude home"></al-logo>
          <al-side-nav-item href="/" isCurrent><al-icon slot="before" name="squares-four"></al-icon>Dashboard</al-side-nav-item>
          <al-side-nav-item href="/portfolio"><al-icon slot="before" name="wallet"></al-icon>Portfolio</al-side-nav-item>
          <al-side-nav-item href="/markets"><al-icon slot="before" name="chart-line-up"></al-icon>Markets</al-side-nav-item>
          <al-side-nav-item href="/orders">
            <al-icon slot="before" name="list-bullets"></al-icon>Orders<al-badge slot="after">${COUNTS.openOrders}</al-badge>
          </al-side-nav-item>
          <al-side-nav-item href="/alerts">
            <al-icon slot="before" name="bell-ringing"></al-icon>Alerts<al-badge slot="after" variant="danger">${COUNTS.alerts}</al-badge>
          </al-side-nav-item>
          <al-side-nav-item slot="footer" href="/settings"><al-icon slot="before" name="gear"></al-icon>Settings</al-side-nav-item>
          <al-side-nav-item slot="footer" href="/help"><al-icon slot="before" name="question"></al-icon>Help</al-side-nav-item>
        </al-side-nav>

        <al-layout gap="md">
          <!-- BANNER: outside main, so it is the page's banner landmark -->
          <al-header sticky>
            <al-layout direction="row" justify="between" align="center" wrap gap="sm">
              <al-layout direction="row" align="center" gap="sm">
                <al-badge variant="success">${SESSION.status}</al-badge>
                <span class="al-u-recipe-typography-body-xs">${SESSION.closes}</span>
              </al-layout>
              <al-layout direction="row" align="center" gap="xs">
                <!-- Cmd/Ctrl+K or the trigger opens it; the page acts on onCommandPaletteAction -->
                <al-command-palette
                  enableShortcut
                  dialogLabel="Search symbols and actions"
                  searchLabel="Search symbols and actions"
                  placeholder="Search a symbol or an action"
                  emptyText="No symbol or action matches"
                  actions=${json(COMMANDS)}
                >
                  <al-button slot="trigger" variant="tertiary" size="sm"><al-icon slot="before" name="magnifying-glass"></al-icon>Search symbols</al-button>
                </al-command-palette>
                <!-- bottom-left: the panel's right edge meets the trigger's, so a trigger at the right edge opens inward.
                     isDismissible: up to 480px the panel is a full-screen sheet, and its close button is the only touch exit -->
                <al-popover heading="Price alerts" position="bottom-left" isDismissible>
                  <al-button slot="trigger" variant="bare" hideText label=${`Price alerts, ${COUNTS.alerts} triggered today`}>
                    <al-icon slot="before" name="bell-ringing"></al-icon>
                  </al-button>
                  <al-layout gap="md" role="list" aria-label="Triggered today">
                    ${PRICE_TRIGGERS.map(
                      (alert) => html`
                        <al-layout gap="xs" role="listitem">
                          <al-link href=${alert.href} variant="sm">${alert.text}</al-link>
                          <span class="al-u-recipe-typography-body-xs">${alert.at}</span>
                        </al-layout>
                      `
                    )}
                  </al-layout>
                  <al-link slot="footer" href="/alerts" variant="sm">Manage alerts</al-link>
                </al-popover>
                <al-popover variant="menu" position="bottom-left" isDismissible>
                  <al-button slot="trigger" variant="bare" hideText label="Account menu"><al-avatar slot="before" variant="sm">JD</al-avatar></al-button>
                  <al-menu label="Account">
                    <al-menu-item href="/account">Profile and settings</al-menu-item>
                    <al-menu-item href="/statements">Statements</al-menu-item>
                    <al-menu-item href="/sign-out">Sign out</al-menu-item>
                  </al-menu>
                </al-popover>
              </al-layout>
            </al-layout>
          </al-header>

          <main>
            <!-- gutter="sm" is 16px in every density, the same as the md gaps between cards -->
            <al-layout variant="constrained" size="full" gutter="sm" gap="md">
              <!-- PAGE TITLE + INDEX MOVES -->
              <al-layout direction="row" justify="between" align="end" wrap gap="md">
                <al-layout gap="xs">
                  <al-heading tagName="h1" variant="md">Dashboard</al-heading>
                  <span class="al-u-recipe-typography-body-sm">${SESSION.date} · Quotes as of ${SESSION.asOf}</span>
                </al-layout>
                <al-layout direction="row" align="center" wrap gap="md" role="group" aria-label="Market indices">
                  ${INDICES.map(
                    (index) => html`
                      <al-layout direction="row" align="center" gap="xs">
                        <span class="al-u-recipe-typography-body-sm-bold">${index.name}</span>
                        <span class="al-u-recipe-typography-body-sm al-u-tabular-nums">${index.value}</span>
                        <al-delta size="sm" value=${index.change} trend=${index.trend}></al-delta>
                      </al-layout>
                    `
                  )}
                </al-layout>
              </al-layout>

              <!-- ACCOUNT: one hero figure (size="lg") and two supporting tiles -->
              <al-heading tagName="h2" class="al-u-is-vishidden">Account summary</al-heading>
              <al-layout variant="grid" columns="12" gap="md">
                <al-stat
                  class="al-u-grid__item col:12 col:6@xl"
                  size="lg"
                  label=${ACCOUNT.value.label}
                  value=${ACCOUNT.value.value}
                  trend=${ACCOUNT.value.trend}
                  delta=${ACCOUNT.value.delta}
                  description=${ACCOUNT.value.description}
                >
                  <al-sparkline
                    slot="chart"
                    size="md"
                    hasArea
                    trend=${ACCOUNT.value.trend}
                    values=${json(ACCOUNT.value.history)}
                    label=${ACCOUNT.value.historyLabel}
                    summary=${ACCOUNT.value.historySummary}
                  ></al-sparkline>
                </al-stat>
                <al-stat
                  class="al-u-grid__item col:12 col:6@md col:3@xl"
                  label=${ACCOUNT.unrealized.label}
                  value=${ACCOUNT.unrealized.value}
                  trend=${ACCOUNT.unrealized.trend}
                  delta=${ACCOUNT.unrealized.delta}
                  description=${ACCOUNT.unrealized.description}
                ></al-stat>
                <al-stat
                  class="al-u-grid__item col:12 col:6@md col:3@xl"
                  label=${ACCOUNT.buyingPower.label}
                  value=${ACCOUNT.buyingPower.value}
                  description=${ACCOUNT.buyingPower.description}
                >
                  <al-meter
                    slot="chart"
                    size="sm"
                    label="Margin used"
                    isLabelHidden
                    value=${ACCOUNT.buyingPower.margin.value}
                    max=${ACCOUNT.buyingPower.margin.max}
                    high=${ACCOUNT.buyingPower.margin.high}
                    optimum="0"
                    valueText=${ACCOUNT.buyingPower.margin.valueText}
                  ></al-meter>
                </al-stat>
              </al-layout>

              <!-- PRICE CHART (8) + ORDER TICKET (4); fill gives both cards the row's height -->
              <al-layout variant="grid" columns="12" gap="md">
                <al-card fill class="al-u-grid__item col:12 col:8@xl">
                  <al-layout slot="header" direction="row" justify="between" align="center" wrap gap="sm" grow>
                    <al-heading tagName="h2" variant="sm">${QUOTE.title}</al-heading>
                    <al-layout direction="row" align="center" gap="sm">
                      <span class="al-u-recipe-typography-heading-sm-bold al-u-tabular-nums">${QUOTE.last}</span>
                      <al-delta value=${QUOTE.change} trend=${QUOTE.trend}></al-delta>
                    </al-layout>
                  </al-layout>
                  <al-layout gap="md">
                    <al-candlestick-chart
                      description=${QUOTE.description}
                      size="lg"
                      hasVolume
                      xKey="t"
                      xLabel="Time"
                      openKey="o"
                      highKey="h"
                      lowKey="l"
                      closeKey="c"
                      volumeKey="v"
                      xFormat=${json(QUOTE.xFormat)}
                      valueFormat=${json(QUOTE.valueFormat)}
                      volumeFormat=${json(QUOTE.volumeFormat)}
                      data=${json(QUOTE.bars)}
                    >
                      <!-- The page swaps data and moves isPressed when a range is chosen -->
                      <al-layout slot="actions" direction="row" gap="xs" role="group" aria-label="Chart range">
                        ${QUOTE.ranges.map(
                          (range) =>
                            html`<al-button size="sm" variant="tertiary" isPressed=${range.isPressed ? 'true' : 'false'}>${range.label}</al-button>`
                        )}
                      </al-layout>
                    </al-candlestick-chart>
                    <!-- SESSION SO FAR: label above figure, wrapping on narrow screens -->
                    <al-layout direction="row" wrap gap="md">
                      ${QUOTE.details.map(
                        (detail) => html`
                          <al-layout gap="xs">
                            <span class="al-u-recipe-typography-body-xs">${detail.label}</span>
                            <span class="al-u-recipe-typography-body-sm-bold al-u-tabular-nums">${detail.value}</span>
                          </al-layout>
                        `
                      )}
                    </al-layout>
                  </al-layout>
                </al-card>

                <al-card fill class="al-u-grid__item col:12 col:4@xl">
                  <al-heading slot="header" tagName="h2" variant="sm">${TICKET.heading}</al-heading>
                  <!-- One field per row: a field is never narrower than its own content, so a 4-column card holds one -->
                  <al-layout gap="md">
                    <al-radio-group label="Side" direction="row">
                      <al-radio name="side" value="buy" isChecked>Buy</al-radio>
                      <al-radio name="side" value="sell">Sell</al-radio>
                    </al-radio-group>
                    <al-select label="Order type" value=${TICKET.orderType}>
                      <al-list>
                        ${TICKET.orderTypes.map((option) => html`<al-list-item value=${option.value}>${option.label}</al-list-item>`)}
                      </al-list>
                    </al-select>
                    <!-- Both steppers share a value width wide enough for a six-character price (the default fits four) -->
                    <al-input-stepper label="Quantity" value=${TICKET.qty} min="1" step="1" style="--al-input-stepper-value-width: calc(5 * var(--al-theme-space))"></al-input-stepper>
                    <!-- A price steps in cents: al-input-stepper carries step="0.01", so a price with cents is a valid value -->
                    <al-input-stepper
                      label="Limit price (USD)"
                      value=${TICKET.limit}
                      min="0"
                      step="0.01"
                      style="--al-input-stepper-value-width: calc(5 * var(--al-theme-space))"
                    ></al-input-stepper>
                    <al-radio-group label="Time in force" direction="row">
                      ${TICKET.timesInForce.map(
                        (option) => html`<al-radio name="time-in-force" value=${option.value} ?isChecked=${option.isChecked}>${option.label}</al-radio>`
                      )}
                    </al-radio-group>
                    <al-divider></al-divider>
                    <al-layout gap="xs">
                      ${TICKET.summary.map(
                        (row) => html`
                          <al-layout direction="row" justify="between" gap="sm">
                            <span class="al-u-recipe-typography-body-sm">${row.label}</span>
                            <span class="al-u-recipe-typography-body-sm-bold al-u-tabular-nums">${row.value}</span>
                          </al-layout>
                        `
                      )}
                    </al-layout>
                    <al-dialog heading="Review buy order">
                      <al-button slot="trigger">Review buy order</al-button>
                      <al-text-block><p>${TICKET.confirmation}</p></al-text-block>
                      <al-layout slot="footer" direction="row" justify="end" gap="sm" grow>
                        <al-button>Place buy order</al-button>
                      </al-layout>
                    </al-dialog>
                  </al-layout>
                </al-card>
              </al-layout>

              <!-- PORTFOLIO (8) + WATCHLIST (4) from 1440px, where both tables fit; stacked full width below. Every cell renders from the JSON rows alone -->
              <al-layout variant="grid" columns="12" gap="md">
                <al-card fill class="al-u-grid__item col:12 col:8@xxl">
                  <al-layout slot="header" direction="row" justify="between" align="center" gap="sm" grow>
                    <al-heading tagName="h2" variant="sm">Portfolio</al-heading>
                    <al-link href="/portfolio" variant="sm">View portfolio</al-link>
                  </al-layout>
                  <al-tabs>
                    <al-tab>Positions<al-badge>${COUNTS.positions}</al-badge></al-tab>
                    <al-tab>Open orders<al-badge variant="info">${COUNTS.openOrders}</al-badge></al-tab>
                    <al-tab>History</al-tab>
                    <al-tab-panel slot="panel">
                      <al-table
                        caption="Positions"
                        isCaptionHidden
                        rowKey="symbol"
                        rowLabelKey="symbol"
                        columns=${json(POSITION_COLUMNS)}
                        data=${json(POSITIONS)}
                      ></al-table>
                    </al-tab-panel>
                    <al-tab-panel slot="panel">
                      <al-table
                        caption="Open orders"
                        isCaptionHidden
                        rowKey="orderId"
                        rowLabelKey="orderId"
                        columns=${json(OPEN_ORDER_COLUMNS)}
                        data=${json(OPEN_ORDERS)}
                      ></al-table>
                    </al-tab-panel>
                    <al-tab-panel slot="panel">
                      <al-empty-state heading="No trades today" description="Orders that fill today appear here.">
                        <al-icon slot="icon" name="clock-counter-clockwise"></al-icon>
                        <al-link slot="actions" href="/orders/history" variant="sm">See earlier trades</al-link>
                      </al-empty-state>
                    </al-tab-panel>
                  </al-tabs>
                </al-card>

                <al-card fill class="al-u-grid__item col:12 col:4@xxl">
                  <al-layout slot="header" direction="row" justify="between" align="center" gap="sm" grow>
                    <al-heading tagName="h2" variant="sm">Watchlist</al-heading>
                    <al-link href="/watchlist" variant="sm">Edit watchlist</al-link>
                  </al-layout>
                  <al-table
                    caption="Watchlist"
                    isCaptionHidden
                    rowKey="symbol"
                    rowLabelKey="symbol"
                    columns=${json(WATCHLIST_COLUMNS)}
                    data=${json(WATCHLIST)}
                  ></al-table>
                </al-card>
              </al-layout>

              <!-- ALLOCATION (4) + UNREALIZED P/L (4) + NEWS (4); each chart's caption heading is an h3 under its card's h2 -->
              <al-layout variant="grid" columns="12" gap="md">
                <al-card fill class="al-u-grid__item col:12 col:6@md col:4@xl">
                  <al-heading slot="header" tagName="h2" variant="sm">Allocation</al-heading>
                  <al-layout gap="md">
                    <al-segmented-bar
                      heading="By sector"
                      headingTagName="h3"
                      description="Share of market value"
                      partLabel="Sector"
                      valueLabel="Market value"
                      isTall
                      valueFormat=${json({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
                      data=${json(ALLOCATION_BY_SECTOR)}
                    ></al-segmented-bar>
                    <al-segmented-bar
                      heading="Largest positions"
                      headingTagName="h3"
                      description="Top five, the rest as Other"
                      partLabel="Symbol"
                      valueLabel="Market value"
                      valueFormat=${json({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
                      data=${json(ALLOCATION_BY_POSITION)}
                    ></al-segmented-bar>
                  </al-layout>
                </al-card>

                <al-card fill class="al-u-grid__item col:12 col:6@md col:4@xl">
                  <al-heading slot="header" tagName="h2" variant="sm">Unrealized P/L</al-heading>
                  <al-bar-chart
                    heading="By position"
                    headingTagName="h3"
                    description="At the last price"
                    orientation="horizontal"
                    xKey="symbol"
                    xLabel="Symbol"
                    hasValueLabels
                    valueFormat=${json({ style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
                    series=${json(UNREALIZED_PL_SERIES)}
                    data=${json(UNREALIZED_PL)}
                  ></al-bar-chart>
                </al-card>

                <al-card fill class="al-u-grid__item col:12 col:4@xl">
                  <al-layout slot="header" direction="row" justify="between" align="center" gap="sm" grow>
                    <al-heading tagName="h2" variant="sm">News and alerts</al-heading>
                    <al-link href="/news" variant="sm">All news</al-link>
                  </al-layout>
                  <al-layout gap="sm">
                    <al-alert variant="warning" heading=${PRICE_TRIGGERS[0].heading} isDismissible>
                      Triggered at ${PRICE_TRIGGERS[0].at}.
                      <al-link slot="action" href=${PRICE_TRIGGERS[0].href} variant="sm">View ${PRICE_TRIGGERS[0].symbol}</al-link>
                    </al-alert>
                    <!-- Headlines wrap: al-list-item rows are one line (they end in an ellipsis), so a feed is a list of links -->
                    <al-layout gap="md" role="list" aria-label="Headlines">
                      ${NEWS.map(
                        (item) => html`
                          <al-layout gap="xs" role="listitem">
                            <al-link href=${item.href} variant="sm">${item.headline}</al-link>
                            <al-layout direction="row" align="center" gap="sm">
                              <al-badge>${item.symbol}</al-badge>
                              <time class="al-u-recipe-typography-body-xs" datetime=${item.datetime}>${item.ago}</time>
                            </al-layout>
                          </al-layout>
                        `
                      )}
                    </al-layout>
                  </al-layout>
                </al-card>
              </al-layout>
            </al-layout>
          </main>

          <al-footer>
            <al-layout variant="constrained" size="full" gutter="sm">
              <al-layout direction="row" justify="between" align="center" wrap gap="sm">
                <span class="al-u-recipe-typography-body-xs">Sample data for a design-system pattern, not market data or investment advice.</span>
                <al-layout direction="row" align="center" wrap gap="md">
                  <al-link href="/disclosures" variant="xs">Disclosures</al-link>
                  <al-link href="/market-data" variant="xs">Market data terms</al-link>
                </al-layout>
              </al-layout>
            </al-layout>
          </al-footer>
        </al-layout>
      </al-layout>

      <!-- Hidden until the page calls open() after the order is accepted -->
      <al-toast variant="success" description=${TICKET.placed} isDismissible>Order placed</al-toast>
    </al-theme>
  `
};
