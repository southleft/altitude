/**
 * DATA for the Stock Trader Dashboard pattern (`trader-dashboard.stories.ts`).
 *
 * One trading session, as a brokerage API would describe it: Tuesday 24 November 2026 at
 * 2:45 PM Eastern, with the market open. Sample data, not market data.
 *
 * Every figure on the dashboard is DERIVED below from a handful of facts: each holding's
 * quantity, average cost, previous close and last price; the margin line; the index levels; the
 * AAPL bars. So the account value, the day's P/L, the allocation and the P/L chart agree with the
 * positions table to the cent, and a change to one fact moves every widget that shows it.
 *
 * The split is the library's own rule (AGENTS.md "Display numerics"):
 *
 * - DISPLAY text is formatted here, in en-US dollars, never by a component: `al-stat` `value` /
 *   `delta`, `al-delta` `value`, the table's `text` and `numeric` cells, `al-meter` `valueText`.
 *   Signed text uses U+2212 for minus, the way the library's stories do.
 * - RAW numbers feed what draws: `al-meter` `value` and thresholds, `al-sparkline` `values`, the
 *   charts' `data`, which format their own axes, readouts and tables through `valueFormat`.
 *
 * Plain data on purpose: no DOM, no side effects and no imports but types (erased). The docs site
 * evaluates this module in Node to serialise the pattern to static markup, and every value below
 * ends up as an attribute, most of them JSON. Strings avoid the ASCII apostrophe (U+2019 instead)
 * so a JSON attribute can stay single-quoted in the copyable markup.
 */
import type { ALChartSeries } from '../components/chart/chart.model';
import type { ALCommandAction } from '../components/command-palette/command-palette.model';
import type { ALTableColumn } from '../components/table/table.model';

/** A flat record, as `al-table` rows and chart `data` take them (Row and Row are this type). */
type Row = Record<string, unknown>;

/* ------------------------------------------------------------------ formatting */

const MINUS = '−';
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const count = new Intl.NumberFormat('en-US');
const level = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });

/** Round to cents, so a float like 277.19999999999993 is 277.2 and a residue of 1e-13 is 0. */
const cents = (n: number) => Math.round(n * 100) / 100;
const sum = (values: number[]) => cents(values.reduce((total, n) => total + n, 0));

type Trend = 'up' | 'down' | 'none';
const trendOf = (n: number): Trend => (cents(n) > 0 ? 'up' : cents(n) < 0 ? 'down' : 'none');
const signed = (n: number, text: string) => (cents(n) > 0 ? `+${text}` : cents(n) < 0 ? `${MINUS}${text}` : text);
const signedUsd = (n: number) => signed(n, usd.format(Math.abs(cents(n))));
const signedPct = (n: number, digits = 2) => signed(n, `${Math.abs(n).toFixed(digits)}%`);
const percentChange = (now: number, before: number) => ((now - before) / before) * 100;

/* ------------------------------------------------------------------ the session */

/** When the dashboard was drawn, and the state of the market at that moment. */
export const SESSION = {
  date: 'Tuesday, November 24, 2026',
  asOf: '2:45 PM ET',
  status: 'Market open',
  closes: 'Closes 4:00 PM ET'
};

/** Index levels, from the last value and the previous close. */
const INDEX_FACTS = [
  { name: 'S&P 500', last: 5912.17, previousClose: 5887.44 },
  { name: 'Nasdaq', last: 19003.65, previousClose: 18888.43 },
  { name: 'Dow Jones', last: 44736.57, previousClose: 44772.39 },
  { name: 'Russell 2000', last: 2402.33, previousClose: 2411.25 }
];

export const INDICES = INDEX_FACTS.map(({ name, last, previousClose }) => {
  const change = percentChange(last, previousClose);
  return { name, value: level.format(last), change: signedPct(change), trend: trendOf(change) };
});

/* ------------------------------------------------------------------ holdings */

interface Holding {
  symbol: string;
  name: string;
  sector: string;
  qty: number;
  avgCost: number;
  previousClose: number;
  last: number;
  /** Closing prices over the last 30 days, oldest first, ending at `last`. */
  closes: number[];
}

const HOLDINGS: Holding[] = [
  {
    symbol: 'AAPL',
    name: 'Apple Inc.',
    sector: 'Technology',
    qty: 120,
    avgCost: 151.2,
    previousClose: 187.11,
    last: 189.42,
    closes: [181.2, 182.9, 182.1, 184.6, 185.3, 186.8, 186.1, 187.4, 187.11, 189.42]
  },
  {
    symbol: 'MSFT',
    name: 'Microsoft Corp.',
    sector: 'Technology',
    qty: 60,
    avgCost: 322.15,
    previousClose: 412.19,
    last: 411.07,
    closes: [398.2, 401.5, 399.8, 404.1, 406.3, 405.2, 408.9, 410.4, 412.19, 411.07]
  },
  {
    symbol: 'NVDA',
    name: 'NVIDIA Corp.',
    sector: 'Technology',
    qty: 90,
    avgCost: 98.4,
    previousClose: 138.13,
    last: 141.18,
    closes: [128.4, 130.2, 129.6, 133.1, 135.7, 134.2, 137.9, 139.4, 138.13, 141.18]
  },
  {
    symbol: 'JNJ',
    name: 'Johnson & Johnson',
    sector: 'Health care',
    qty: 150,
    avgCost: 158.9,
    previousClose: 152.77,
    last: 152.33,
    closes: [158.9, 157.6, 157.9, 156.4, 155.8, 154.9, 155.1, 153.7, 152.77, 152.33]
  },
  {
    symbol: 'AMZN',
    name: 'Amazon.com Inc.',
    sector: 'Consumer discretionary',
    qty: 80,
    avgCost: 142.6,
    previousClose: 184.81,
    last: 186.51,
    closes: [176.3, 178.9, 177.5, 180.2, 182.6, 181.4, 183.9, 185.0, 184.81, 186.51]
  },
  {
    symbol: 'JPM',
    name: 'JPMorgan Chase & Co.',
    sector: 'Financials',
    qty: 70,
    avgCost: 168.3,
    previousClose: 220.1,
    last: 221.45,
    closes: [212.4, 214.0, 213.1, 215.8, 217.2, 216.5, 218.9, 219.6, 220.1, 221.45]
  },
  {
    symbol: 'XOM',
    name: 'Exxon Mobil Corp.',
    sector: 'Energy',
    qty: 100,
    avgCost: 104.75,
    previousClose: 119.4,
    last: 118.62,
    closes: [121.8, 120.9, 121.4, 120.2, 119.5, 120.1, 119.0, 119.6, 119.4, 118.62]
  }
];

const marketValueOf = (h: Holding) => cents(h.qty * h.last);
const dayPlOf = (h: Holding) => cents(h.qty * (h.last - h.previousClose));
const totalPlOf = (h: Holding) => cents(h.qty * (h.last - h.avgCost));

/* ------------------------------------------------------------------ the account */

/** A margin line: how much may be borrowed, how much is, and where the house starts to worry. */
const MARGIN = { limit: 25000, used: 6400, high: 18000 };

const positionsValue = sum(HOLDINGS.map(marketValueOf));
const accountValue = cents(positionsValue - MARGIN.used);
const dayPl = sum(HOLDINGS.map(dayPlOf));
const previousAccountValue = cents(accountValue - dayPl);
const unrealizedPl = sum(HOLDINGS.map(totalPlOf));
const costBasis = cents(positionsValue - unrealizedPl);
const buyingPower = cents(MARGIN.limit - MARGIN.used);

/**
 * The account value through the session, every 30 minutes from the open, ending now. The moves
 * are the day's swings around the previous close; the last point is today's P/L exactly.
 */
const ACCOUNT_SWINGS = [-40, 95, 210, 140, 60, 180, 310, 270, 405, 620, 515, dayPl];

/** The three KPI tiles: one hero figure (`size="lg"`) and two supporting ones. */
export const ACCOUNT = {
  value: {
    label: 'Account value',
    value: usd.format(accountValue),
    trend: trendOf(dayPl),
    delta: `${signedUsd(dayPl)} (${signedPct(percentChange(accountValue, previousAccountValue))}) today`,
    description: `As of ${SESSION.asOf}`,
    history: ACCOUNT_SWINGS.map((swing) => cents(previousAccountValue + swing)),
    historyLabel: 'Account value today, every 30 minutes',
    historySummary: `${percentChange(accountValue, previousAccountValue) >= 0 ? 'up' : 'down'} ${Math.abs(
      percentChange(accountValue, previousAccountValue)
    ).toFixed(2)}% since the previous close`
  },
  unrealized: {
    label: 'Unrealized P/L',
    value: signedUsd(unrealizedPl),
    trend: trendOf(unrealizedPl),
    delta: `${signedPct(percentChange(positionsValue, costBasis), 1)} on cost`,
    description: `Cost basis ${usd.format(costBasis)}`
  },
  buyingPower: {
    label: 'Buying power',
    value: usd.format(buyingPower),
    description: `Margin ${usd.format(MARGIN.used)} used of ${usd.format(MARGIN.limit)}`,
    margin: {
      value: MARGIN.used,
      max: MARGIN.limit,
      high: MARGIN.high,
      valueText: `${usd.format(MARGIN.used)} of ${usd.format(MARGIN.limit)} margin used`
    }
  }
};

/* ------------------------------------------------------------------ the price chart */

const AAPL = HOLDINGS.find((h) => h.symbol === 'AAPL') as Holding;

/**
 * AAPL in 30-minute bars from the open (9:30 AM ET = 14:30Z in November) to now; the last bar is
 * still forming. Keys are short because they travel as JSON: time, open, high, low, close, volume.
 */
const INTRADAY: Row[] = (
  [
    ['14:30', 187.6, 188.05, 187.02, 187.84, 6120000],
    ['15:00', 187.84, 188.75, 187.51, 188.6, 4310000],
    ['15:30', 188.6, 189.1, 188.2, 188.41, 3880000],
    ['16:00', 188.41, 188.66, 187.73, 187.95, 3050000],
    ['16:30', 187.95, 188.32, 187.61, 188.18, 2640000],
    ['17:00', 188.18, 188.9, 188.02, 188.77, 2210000],
    ['17:30', 188.77, 189.04, 188.49, 188.62, 1980000],
    ['18:00', 188.62, 189.31, 188.55, 189.2, 2450000],
    ['18:30', 189.2, 189.66, 189.02, 189.48, 2870000],
    ['19:00', 189.48, 189.59, 189.05, 189.17, 2330000],
    ['19:30', 189.17, 189.51, 189.1, 189.42, 1410000]
  ] as const
).map(([time, o, h, l, c, v]) => ({ t: `2026-11-24T${time}:00Z`, o, h, l, c, v }));

const dayChange = AAPL.last - AAPL.previousClose;

export const QUOTE = {
  symbol: AAPL.symbol,
  title: `${AAPL.symbol} · ${AAPL.name}`,
  last: usd.format(AAPL.last),
  change: `${signedUsd(dayChange)} (${signedPct(percentChange(AAPL.last, AAPL.previousClose))})`,
  trend: trendOf(dayChange),
  /** The session so far, read off the bars: label and display value. */
  details: [
    { label: 'Open', value: usd.format(Number(INTRADAY[0].o)) },
    { label: 'High', value: usd.format(Math.max(...INTRADAY.map((bar) => Number(bar.h)))) },
    { label: 'Low', value: usd.format(Math.min(...INTRADAY.map((bar) => Number(bar.l)))) },
    { label: 'Previous close', value: usd.format(AAPL.previousClose) },
    { label: 'Volume', value: compact.format(INTRADAY.reduce((total, bar) => total + Number(bar.v), 0)) }
  ],
  bid: 189.41,
  ask: 189.43,
  description: '30-minute bars today, Eastern Time',
  bars: INTRADAY,
  /** The chart's own options, as JSON attributes. Times are drawn in New York time wherever the reader is. */
  xFormat: { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' },
  valueFormat: { style: 'currency', currency: 'USD' },
  volumeFormat: { notation: 'compact', maximumFractionDigits: 2 },
  /** The range picker: the page swaps `data` (and moves `isPressed`) when one is chosen. */
  ranges: [
    { label: '1D', isPressed: true },
    { label: '1W', isPressed: false },
    { label: '1M', isPressed: false },
    { label: '1Y', isPressed: false }
  ]
};

/* ------------------------------------------------------------------ the order ticket */

/* A limit between the bid (189.41) and the ask (189.43), in cents */
const ORDER = { qty: 10, limit: 189.42 };
const estimatedCost = cents(ORDER.qty * ORDER.limit);

export const TICKET = {
  heading: `Trade ${AAPL.symbol}`,
  qty: ORDER.qty,
  limit: ORDER.limit.toFixed(2),
  orderTypes: [
    { value: 'market', label: 'Market' },
    { value: 'limit', label: 'Limit' },
    { value: 'stop', label: 'Stop' },
    { value: 'stop-limit', label: 'Stop limit' }
  ],
  orderType: 'limit',
  timesInForce: [
    { value: 'day', label: 'Day', isChecked: true },
    { value: 'gtc', label: 'Good till canceled', isChecked: false }
  ],
  summary: [
    { label: 'Bid / Ask', value: `${usd.format(QUOTE.bid)} / ${usd.format(QUOTE.ask)}` },
    { label: 'Estimated cost', value: usd.format(estimatedCost) },
    { label: 'Buying power after', value: usd.format(cents(buyingPower - estimatedCost)) }
  ],
  confirmation: `Buy ${ORDER.qty} shares of ${AAPL.symbol} at a limit of ${usd.format(ORDER.limit)}, good for the day. Estimated cost ${usd.format(
    estimatedCost
  )}.`,
  placed: `Buy ${ORDER.qty} ${AAPL.symbol} at ${usd.format(ORDER.limit)} limit, good for the day.`
};

/* ------------------------------------------------------------------ positions */

/* Most important first, so a narrow screen's first view (it scrolls the rest) carries price and P/L */
export const POSITION_COLUMNS: ALTableColumn[] = [
  { key: 'symbol', label: 'Symbol', cellType: 'link', hrefKey: 'url' },
  { key: 'last', label: 'Last', cellType: 'numeric' },
  { key: 'dayPl', label: 'Day P/L', cellType: 'delta', trendKey: 'dayTrend' },
  { key: 'totalPl', label: 'Total P/L', cellType: 'delta', trendKey: 'totalTrend' },
  { key: 'marketValue', label: 'Market value', cellType: 'numeric' },
  { key: 'qty', label: 'Qty', cellType: 'numeric' },
  { key: 'avgCost', label: 'Avg cost', cellType: 'numeric' },
  { key: 'closes', label: '30 days', cellType: 'sparkline', trendKey: 'monthTrend', width: '6rem' }
];

/** Largest position first: the order the rows arrive in. */
export const POSITIONS: Row[] = [...HOLDINGS]
  .sort((a, b) => marketValueOf(b) - marketValueOf(a))
  .map((h) => ({
    symbol: h.symbol,
    url: `/symbols/${h.symbol}`,
    qty: count.format(h.qty),
    avgCost: usd.format(h.avgCost),
    last: usd.format(h.last),
    marketValue: usd.format(marketValueOf(h)),
    dayPl: signedUsd(dayPlOf(h)),
    dayTrend: trendOf(dayPlOf(h)),
    totalPl: signedUsd(totalPlOf(h)),
    totalTrend: trendOf(totalPlOf(h)),
    closes: h.closes,
    monthTrend: trendOf(h.last - h.closes[0])
  }));

/* ------------------------------------------------------------------ open orders */

export const OPEN_ORDER_COLUMNS: ALTableColumn[] = [
  { key: 'orderId', label: 'Order', cellType: 'link', hrefKey: 'url' },
  { key: 'symbol', label: 'Symbol' },
  { key: 'side', label: 'Side' },
  { key: 'type', label: 'Type' },
  { key: 'qty', label: 'Qty', cellType: 'numeric' },
  { key: 'price', label: 'Price', cellType: 'numeric' },
  { key: 'tif', label: 'Time in force' },
  { key: 'statusText', label: 'Status', cellType: 'badge', statusKey: 'status' }
];

export const OPEN_ORDERS: Row[] = [
  { orderId: 'O-5521', url: '/orders/O-5521', symbol: 'MSFT', side: 'Sell', type: 'Limit', qty: '20', price: usd.format(415), tif: 'Day', statusText: 'Working', status: 'info' },
  { orderId: 'O-5522', url: '/orders/O-5522', symbol: 'XOM', side: 'Buy', type: 'Limit', qty: '50', price: usd.format(116), tif: 'Good till canceled', statusText: 'Partly filled, 20 of 50', status: 'warning' },
  { orderId: 'O-5523', url: '/orders/O-5523', symbol: 'NVDA', side: 'Sell', type: 'Stop', qty: '15', price: usd.format(136.5), tif: 'Good till canceled', statusText: 'Waiting for stop', status: 'neutral' }
];

/* ------------------------------------------------------------------ watchlist */

/** Symbols watched but not held. `today` is the price every hour from the previous close to now. */
const WATCH_FACTS = [
  { symbol: 'TSLA', name: 'Tesla Inc.', last: 241.05, previousClose: 245.57, today: [245.57, 244.1, 242.9, 243.8, 242.2, 241.4, 240.7, 241.05] },
  { symbol: 'META', name: 'Meta Platforms Inc.', last: 562.3, previousClose: 554.7, today: [554.7, 556.9, 558.2, 557.4, 559.8, 561.5, 560.9, 562.3] },
  { symbol: 'AMD', name: 'Advanced Micro Devices Inc.', last: 138.64, previousClose: 135.72, today: [135.72, 136.4, 137.0, 136.8, 137.9, 138.3, 138.1, 138.64] },
  { symbol: 'GOOGL', name: 'Alphabet Inc.', last: 168.22, previousClose: 168.22, today: [168.22, 168.9, 169.1, 168.5, 167.9, 168.0, 168.4, 168.22] },
  { symbol: 'NFLX', name: 'Netflix Inc.', last: 702.18, previousClose: 705.85, today: [705.85, 704.2, 703.5, 704.8, 703.1, 701.9, 702.6, 702.18] },
  { symbol: 'COST', name: 'Costco Wholesale Corp.', last: 912.4, previousClose: 909.58, today: [909.58, 910.2, 911.8, 910.9, 912.6, 913.1, 912.0, 912.4] },
  { symbol: 'V', name: 'Visa Inc.', last: 311.76, previousClose: 309.9, today: [309.9, 310.4, 310.1, 311.0, 311.5, 310.9, 311.4, 311.76] },
  { symbol: 'DIS', name: 'The Walt Disney Co.', last: 112.05, previousClose: 113.11, today: [113.11, 112.8, 112.95, 112.4, 112.6, 112.1, 112.3, 112.05] }
];

export const WATCHLIST_COLUMNS: ALTableColumn[] = [
  { key: 'symbol', label: 'Symbol', cellType: 'link', hrefKey: 'url' },
  { key: 'last', label: 'Last', cellType: 'numeric' },
  { key: 'change', label: 'Change', cellType: 'delta', trendKey: 'trend' },
  { key: 'today', label: 'Today', cellType: 'sparkline', trendKey: 'trend', width: '5rem' }
];

export const WATCHLIST: Row[] = WATCH_FACTS.map(({ symbol, last, previousClose, today }) => {
  const change = percentChange(last, previousClose);
  return { symbol, url: `/symbols/${symbol}`, last: usd.format(last), change: signedPct(change), trend: trendOf(change), today };
});

/* ------------------------------------------------------------------ allocation and P/L */

/** Market value by sector, largest first: amounts, so the segmented bar computes the shares. */
export const ALLOCATION_BY_SECTOR = Object.entries(
  HOLDINGS.reduce<Record<string, number>>((bySector, h) => {
    bySector[h.sector] = cents((bySector[h.sector] ?? 0) + marketValueOf(h));
    return bySector;
  }, {})
)
  .map(([label, value]) => ({ label, value }))
  .sort((a, b) => b.value - a.value);

/**
 * Market value of the five largest holdings, then the rest folded into one muted "Other" part:
 * how concentrated the account is. A segmented bar reads up to six parts.
 */
const byValue = [...HOLDINGS].sort((a, b) => marketValueOf(b) - marketValueOf(a));
export const ALLOCATION_BY_POSITION = [
  ...byValue.slice(0, 5).map((h) => ({ label: h.symbol, value: marketValueOf(h) })),
  { label: 'Other', value: sum(byValue.slice(5).map(marketValueOf)), isMuted: true }
];

/** Unrealized P/L per holding, gains first: one signed series. */
export const UNREALIZED_PL: Row[] = HOLDINGS.map((h) => ({ symbol: h.symbol, pl: totalPlOf(h) })).sort(
  (a, b) => Number(b.pl) - Number(a.pl)
);

export const UNREALIZED_PL_SERIES: ALChartSeries[] = [{ key: 'pl', label: 'Unrealized P/L', isSigned: true }];

/* ------------------------------------------------------------------ news and alerts */

/** Price alerts that fired today, newest first. `heading` is the sentence the in-page alert leads with. */
export const PRICE_TRIGGERS = [
  { symbol: 'NVDA', text: 'NVDA rose above $140.00', heading: 'NVDA rose above your $140.00 alert', at: '2:41 PM ET', href: '/symbols/NVDA' },
  { symbol: 'TSLA', text: 'TSLA fell below $242.00', heading: 'TSLA fell below your $242.00 alert', at: '1:18 PM ET', href: '/symbols/TSLA' }
];

/** Headlines on held symbols, newest first. `datetime` is the instant; `ago` is what people read. */
export const NEWS = [
  { symbol: 'AAPL', headline: 'Apple expands its share buyback by $20 billion', href: '/news/apple-buyback', datetime: '2026-11-24T19:33:00Z', ago: '12 min ago' },
  { symbol: 'MSFT', headline: 'Azure growth tops estimates for a third straight quarter', href: '/news/azure-growth', datetime: '2026-11-24T18:40:00Z', ago: '1 hr ago' },
  { symbol: 'NVDA', headline: 'NVIDIA supplier raises its 2027 capacity guidance', href: '/news/nvidia-supplier', datetime: '2026-11-24T16:52:00Z', ago: '3 hr ago' },
  { symbol: 'JPM', headline: 'JPMorgan lifts its net interest income forecast', href: '/news/jpmorgan-nii', datetime: '2026-11-24T14:05:00Z', ago: '5 hr ago' }
];

/* ------------------------------------------------------------------ symbol search */

/** What the command palette searches: symbols first, then actions. `icon` names a registered glyph. */
export const COMMANDS: ALCommandAction[] = [
  ...HOLDINGS.map((h) => ({ id: `symbol-${h.symbol.toLowerCase()}`, label: `${h.symbol} · ${h.name}`, group: 'Your positions', keywords: [h.sector] })),
  ...WATCH_FACTS.map(({ symbol, name }) => ({ id: `symbol-${symbol.toLowerCase()}`, label: `${symbol} · ${name}`, group: 'Watchlist' })),
  { id: 'new-order', label: 'New order', group: 'Actions', icon: 'plus', keywords: ['buy', 'sell', 'trade'] },
  { id: 'new-alert', label: 'Create a price alert', group: 'Actions', icon: 'bell-ringing' },
  { id: 'transfer', label: 'Transfer funds', group: 'Actions', icon: 'arrows-left-right', keywords: ['deposit', 'withdraw'] },
  { id: 'statements', label: 'Statements and tax documents', group: 'Actions', icon: 'file-text' }
];

/** Counts the shell shows as badges. */
export const COUNTS = {
  positions: HOLDINGS.length,
  openOrders: OPEN_ORDERS.length,
  alerts: PRICE_TRIGGERS.length
};
