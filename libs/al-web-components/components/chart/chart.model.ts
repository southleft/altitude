/**
 * Data shapes shared by the chart family: every element built on `ALChartElement`
 * (`al-line-chart`, `al-bar-chart`, `al-candlestick-chart`) reads its rows and series in these
 * shapes, and `al-segmented-bar` its parts. `al-sparkline` takes a plain array of numbers instead.
 */

/**
 * One row of a chart's `data`: the x value under the chart's `xKey`, and one value per series
 * under that series' `key`, for example `{ "week": "2026-11-03", "inbound": 1875, "outbound": 2231 }`.
 *
 * Series values are numbers. A numeric string ("2140") is read as a number; `null`, a missing key
 * or anything else is a gap in that series, never a zero.
 */
export type ALChartRow = Record<string, unknown>;

/**
 * How a chart reads and spaces the x values of its rows.
 * - **category** labels in data order, evenly spaced ("Q1", "North", "Electronics")
 * - **time** dates or instants, spaced by elapsed time: an ISO string or epoch milliseconds
 * - **linear** numbers, spaced proportionally (a price, a size, an age)
 */
export type ALChartXType = 'category' | 'time' | 'linear';

/**
 * One part of the whole an `al-segmented-bar` splits: its name and its amount. Parts are drawn
 * in the order given, each as wide as its share of the sum of all the values.
 */
export interface ALSegmentedBarPart {
  /** The part's name, in the legend, the readout and the table view. */
  label: string;
  /** The part's amount: zero or more. Zero draws nothing; it stays in the legend and the table. */
  value: number;
  /** Pins the part to categorical colour slot 1–8, so it keeps its colour when others are left out. */
  colorSlot?: number;
  /** Draws the part in the muted colour: the "Other" that the smallest parts are folded into. */
  isMuted?: boolean;
}

/**
 * One series of a chart: the values read from `key` on every row, named `label` in the legend,
 * the readout and the table view.
 */
export interface ALChartSeries {
  /** The property read off each row of `data`. */
  key: string;
  /** The series name people read, in the legend, the readout and the table header. */
  label: string;
  /**
   * Pins the series to categorical colour slot 1–8, so it keeps its colour when other series
   * are filtered out. Unpinned series take the free slots in order.
   */
  colorSlot?: number;
  /** Draws the series in the muted colour: a comparison ("Last year"), a target or "Other". */
  isMuted?: boolean;
  /**
   * Colours the series by sign around zero: the positive colour above zero, the negative colour
   * below it. For a measure that can be a gain or a loss (P/L, net flow, variance).
   */
  isSigned?: boolean;
}
