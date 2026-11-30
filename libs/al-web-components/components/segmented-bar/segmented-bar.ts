import { nothing, svg, SVGTemplateResult, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import {
  ALChartFrame,
  ALChartGeometry,
  ALChartTableModel,
  ALLegendItem,
  ALPointChangeDetail,
  ALReadoutRow
} from '../chart/chart-element';
import {
  colorBytes,
  contrastRatio,
  invalidJson,
  jsonAttribute,
  numberFormat,
  readNumber,
  reportInvalidJson,
  warnOnce
} from '../chart/chart-format';
import { segmentPath, SLOT_COUNT } from '../chart/chart-scale';
import type { ALChartRow, ALSegmentedBarPart } from '../chart/chart.model';
import styles from './segmented-bar.scss';

export type { ALSegmentedBarPart } from '../chart/chart.model';

/** The most parts a segmented bar reads well with. Past this, the console suggests folding the tail. */
const MAX_PARTS = 6;

/**
 * The contrast a share printed inside its segment must reach against the segment: WCAG 2 AA,
 * 3:1 for large text (24px, or 18.66px bold) and 4.5:1 below that. The label's size and weight
 * are measured, not assumed.
 */
const MIN_CONTRAST_LARGE = 3;
const MIN_CONTRAST = 4.5;

/** A part as the bar draws it. */
interface ALPart {
  label: string;
  value: number;
  tone: string;
  /** Its value over the sum of every value: 0 to 1. */
  share: number;
}

interface ALSegment {
  /** The part this segment draws. */
  index: number;
  x: number;
  width: number;
  path: string;
  /** The share printed inside the segment, in the ink that contrasts with it, or null when it does not fit. */
  label: { x: number; text: string; ink: 'neutral' | 'inverse' } | null;
}

interface ALSegmentedBarGeometry extends ALChartGeometry {
  /** Top and thickness of the bar inside the plot. */
  y: number;
  thickness: number;
  segments: ALSegment[];
  /** Per part, its segment's position in `segments`, or -1 for a part at zero. */
  segmentOf: number[];
}

/**
 * A segmented bar: one whole split into its parts, laid end to end in a single bar, each part
 * as wide as its share. Use it to show at a glance how a whole divides: a portfolio's
 * allocation by sector, stock value by warehouse, orders by channel.
 *
 * Give it `data`, the parts in the order to draw them, as a JSON attribute or a JS array of
 * `{ label, value }`. Each part's share is its value over the sum of all the values, so the bar
 * is always the whole; values may be amounts (written with `valueFormat`) or shares already
 * (`valueFormat='{"style":"percent"}'` with values that add up to 1). Parts take the
 * categorical colour slots in order; `isMuted` draws the "Other" that the smallest parts are
 * folded into, and `colorSlot` pins a part to its colour.
 *
 * Two forms. The default is thin: an 8px bar with rounded ends and no text, whose legend gives
 * each part's name and share. `isTall` is a 28px bar of separate blocks with each share printed
 * inside its block, where it fits and contrasts; the legend then gives the names, and the share
 * of any block too narrow to print it. Every part's value and share are in the readout and the
 * "View as table" toggle's `al-table`.
 *
 * When not to use it:
 * - Comparing the parts with each other, ranking them, or more than six parts: use a horizontal
 *   `al-bar-chart`, one bar per part, largest first.
 * - How the split changes over time, or several wholes side by side: use `al-bar-chart` with
 *   `isStacked`.
 * - One amount against a limit or a capacity: use `al-meter`.
 *
 * Accessibility: the bar is a `<figure>` named by `heading` and described by `description`,
 * both shown in its caption. The plot is a focusable `role="slider"` over the parts: the arrow
 * keys, Home and End move between them, and its `aria-valuetext` reads the part's name, value
 * and share ("Electronics: $942,000, 38%") as it moves. Colour is never the only cue: the
 * legend names every part in bar order, with its share for assistive technology even where the
 * block prints it. A share is printed inside a block, in large type, only in an ink that reaches
 * the WCAG AA contrast for its size against that block in the current theme, measured, not
 * assumed; otherwise the legend shows it. The column headers of the table view are
 * `partLabel`, `valueLabel` and the English word "Share".
 *
 * @summary Part-to-whole bar, thin or tall: parts in colour slots, shares in the legend or the blocks, keyboard readout and a table view.
 *
 * @event onSegmentedBarPartChange - Fired when the highlight moves to another part, by pointer
 *   or keyboard, and when it hides. Detail: `{ index, row }`, the part's position in `data`'s
 *   order (counting only the parts that could be read) and its entry of `data`, or `-1` and
 *   `null` once it hides.
 */
export class ALSegmentedBar extends ALChartFrame {
  static el = 'al-segmented-bar';

  static get styles() {
    return [...super.styles, unsafeCSS(styles.toString())];
  }

  /**
   * The parts of the whole, in the order they are drawn, as a JSON attribute or a JS array:
   * `[{"label":"Technology","value":0.48},{"label":"Health care","value":0.18}]`.
   *
   * Each entry is `{ label, value, colorSlot?, isMuted? }`. `value` is a number of zero or
   * more (a numeric string is read as one); a part at zero draws nothing but stays in the legend
   * and the table, and an entry with a negative or unreadable value is left out with a warning.
   * Six parts at most read well: fold the rest into one "Other" part with `isMuted`.
   */
  @property({ type: Array, converter: jsonAttribute('data') })
  accessor data: Array<ALSegmentedBarPart>;

  /**
   * Draws the tall form: a 28px bar of separate blocks with each part's share printed inside
   * its block, where it fits. Without it the bar is thin (8px, rounded ends, no text) and the
   * legend carries the shares.
   */
  @property({ type: Boolean })
  accessor isTall: boolean = false;

  /**
   * What the parts are, such as "Sector" or "Warehouse". It heads the first column of the table
   * view. Defaults to "Part".
   */
  @property()
  accessor partLabel: string;

  /**
   * What the values measure, such as "Weight" or "Stock value". It heads the value column of
   * the table view. Defaults to "Value".
   */
  @property()
  accessor valueLabel: string;

  /** The parts as the bar draws them. */
  private parts: ALPart[] = [];

  /** The sum of every part's value: the whole. */
  private total = 0;

  /** @internal */
  protected dispatchPointChange(detail: ALPointChangeDetail): void {
    this.dispatch({ eventName: 'onSegmentedBarPartChange', detailObj: detail });
  }

  /** @internal */
  protected dataPropertyNames(): string[] {
    return [...super.dataPropertyNames(), 'data'];
  }

  /** @internal The legend follows the bar, naming the parts in the order they are drawn. */
  protected get isLegendAfterPlot(): boolean {
    return true;
  }

  /** @internal */
  protected chartClassNames(): Record<string, boolean> {
    return {
      'al-c-segmented-bar': true,
      'al-c-segmented-bar--tall': this.isTall === true,
      'al-c-chart--swatch-keys': true
    };
  }

  /** True when the whole is more than zero. */
  protected get hasPlottableData(): boolean {
    return this.total > 0;
  }

  /** The accessible name: the heading, else the description, else the part names. */
  protected get accessibleName(): string {
    return super.accessibleName || this.parts.map((p) => p.label).join(', ');
  }

  /** @internal */
  protected prepare(): void {
    reportInvalidJson(this, this.data);
    reportInvalidJson(this, this.valueFormat);
    if (this.data !== undefined && this.data !== null && !Array.isArray(this.data) && !invalidJson(this.data)) {
      warnOnce(this, 'data must be an array of { label, value } objects.');
    }
    const entries: unknown[] = Array.isArray(this.data) ? this.data : [];

    let unreadable = 0;
    let negative = 0;
    let unlabelled = 0;
    const read: Array<{ entry: ALSegmentedBarPart; value: number; label: string }> = [];
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') {
        unreadable += 1;
        continue;
      }
      const part = entry as ALSegmentedBarPart;
      const value = readNumber(part.value);
      if (value === null) {
        unreadable += 1;
        continue;
      }
      if (value < 0) {
        negative += 1;
        continue;
      }
      const hasLabel = typeof part.label === 'string' && part.label !== '';
      if (!hasLabel) unlabelled += 1;
      read.push({ entry: part, value, label: hasLabel ? part.label : String(read.length + 1) });
    }
    if (unreadable) warnOnce(this, `${unreadable} entries of data have no number under "value" and were left out.`);
    if (negative) warnOnce(this, `${negative} parts have a negative value, which cannot be part of a whole, and were left out.`);
    if (unlabelled) warnOnce(this, `${unlabelled} parts have no label, so their position is shown in the legend, readout and table.`);
    if (read.length > MAX_PARTS) {
      warnOnce(this, `${read.length} parts are hard to tell apart in one bar; fold the smallest into one "Other" part with isMuted, or use al-bar-chart.`);
    }

    const tones = this.assignTones(read.map((r) => r.entry));
    this.total = read.reduce((sum, r) => sum + r.value, 0);
    this.parts = read.map((r, i) => ({ label: r.label, value: r.value, tone: tones[i], share: this.total > 0 ? r.value / this.total : 0 }));
    this.points = read.map((r, i) => ({ row: r.entry as unknown as ALChartRow, x: i, label: r.label }));

    const options = this.valueFormat && typeof this.valueFormat === 'object' && !invalidJson(this.valueFormat) ? this.valueFormat : {};
    if (options.style === 'percent' && read.length && Math.abs(this.total - 1) > 0.005) {
      const sum = numberFormat(this, this.resolvedLocale, { style: 'percent', maximumFractionDigits: 1 }, 'valueFormat').format(this.total);
      warnOnce(
        this,
        `valueFormat is a percent but the values add up to ${sum}; each part's share is of that total. Add the missing part, or an "Other", so the bar is the whole.`
      );
    }
  }

  /** Colour slots in order, pinned slots kept, muted for isMuted and for a part past the eighth slot. */
  private assignTones(entries: ALSegmentedBarPart[]): string[] {
    const isSlot = (slot: unknown): slot is number => Number.isInteger(slot) && (slot as number) >= 1 && (slot as number) <= SLOT_COUNT;
    const pinned = new Set<number>();
    for (const entry of entries) {
      if (entry.colorSlot === undefined || entry.isMuted) continue;
      if (isSlot(entry.colorSlot)) {
        if (pinned.has(entry.colorSlot)) warnOnce(this, `Two parts are pinned to colorSlot ${entry.colorSlot}.`);
        pinned.add(entry.colorSlot);
      } else {
        warnOnce(this, `colorSlot must be a whole number from 1 to ${SLOT_COUNT}; ${String(entry.colorSlot)} was ignored.`);
      }
    }
    let next = 1;
    return entries.map((entry) => {
      if (entry.isMuted) return 'muted';
      if (isSlot(entry.colorSlot)) return `slot-${entry.colorSlot}`;
      while (pinned.has(next)) next += 1;
      if (next > SLOT_COUNT) {
        warnOnce(this, `More than ${SLOT_COUNT} parts need a colour; the extra parts are drawn muted. Fold them into "Other".`);
        return 'muted';
      }
      pinned.add(next);
      return `slot-${next}`;
    });
  }

  /** A share as a whole percentage ("38%"), with one decimal below 1% so a small part never reads 0%. */
  private formatShare(share: number): string {
    const digits = share > 0 && share < 0.01 ? 1 : 0;
    return numberFormat(this, this.resolvedLocale, { style: 'percent', maximumFractionDigits: digits }, 'valueFormat').format(share);
  }

  /** The value and, when it says something the value does not, the share. */
  private partTexts(index: number): { value: string; share: string | null } {
    const part = this.parts[index];
    const value = this.formatValue(part.value);
    const share = this.formatShare(part.share);
    return { value, share: share === value ? null : share };
  }

  /** @internal */
  protected readoutRows(index: number): ALReadoutRow[] {
    const part = this.parts[index];
    if (!part) return [];
    const { value, share } = this.partTexts(index);
    return [{ tone: part.tone, label: share ?? '', value }];
  }

  /** What the plot slider says for a part: "Electronics: $942,000, 38%". */
  protected valueText(index: number): string {
    const part = this.parts[index];
    if (!part) return '';
    const { value, share } = this.partTexts(index);
    return `${part.label}: ${value}${share ? `, ${share}` : ''}`;
  }

  /** @internal */
  protected tableModel(): ALChartTableModel {
    const hasShare = this.parts.some((_, i) => this.partTexts(i).share !== null);
    return {
      columns: [
        { key: '__x', label: this.partLabel || 'Part' },
        { key: '__v', label: this.valueLabel || 'Value', align: 'end' },
        ...(hasShare ? [{ key: '__share', label: 'Share', align: 'end' as const }] : [])
      ],
      rows: this.parts.map((part, r) => ({
        __row: String(r),
        __x: part.label,
        __v: this.formatValue(part.value),
        __share: this.formatShare(part.share)
      }))
    };
  }

  /** @internal */
  protected legendItems(): ALLegendItem[] {
    const g = this.geometry as ALSegmentedBarGeometry | null;
    return this.parts.map((part, i) => {
      const segment = g && g.segmentOf[i] >= 0 ? g.segments[g.segmentOf[i]] : null;
      return { tone: part.tone, label: part.label, detail: this.formatShare(part.share), isDetailHidden: !!segment?.label };
    });
  }

  /** The contrast a printed share needs, from the size and weight its class computes to. */
  private labelContrastNeeded(): number {
    const probe = this.renderRoot.querySelector('.al-c-chart__probe text') as SVGTextElement | null;
    if (!probe) return MIN_CONTRAST;
    probe.setAttribute('class', 'al-c-segmented-bar__share');
    const style = getComputedStyle(probe);
    const size = parseFloat(style.fontSize);
    const weight = parseFloat(style.fontWeight) || 400;
    return size >= 24 || (size >= 18.66 && weight >= 700) ? MIN_CONTRAST_LARGE : MIN_CONTRAST;
  }

  /** The colour a tone paints, read from the tokens in the current theme. */
  private toneColor(tone: string): [number, number, number] | null {
    const probe = this.renderRoot.querySelector('.al-c-chart__measure') as HTMLElement | null;
    if (!probe) return null;
    const toneClass = `al-c-chart__series--${tone}`;
    probe.classList.add(toneClass);
    const color = getComputedStyle(probe).getPropertyValue('--al-chart-series-color');
    probe.classList.remove(toneClass);
    return colorBytes(color);
  }

  /** @internal */
  protected layout(width: number, height: number): ALSegmentedBarGeometry {
    const m = this.metrics;
    const isTall = this.isTall === true;
    const thickness = Math.min(height, m.barSize);
    const y = (height - thickness) / 2;
    const drawn = this.parts.map((p, i) => (p.value > 0 ? i : -1)).filter((i) => i >= 0);
    const available = Math.max(0, width - Math.max(0, drawn.length - 1) * m.ring);

    // The two inks a share may be printed in: one light, one dark, whichever the mode.
    const figure = this.renderRoot.querySelector('.al-c-chart') as HTMLElement | null;
    const style = figure ? getComputedStyle(figure) : null;
    const inks = style
      ? {
          neutral: colorBytes(style.getPropertyValue('--al-theme-color-content-neutral-default')),
          inverse: colorBytes(style.getPropertyValue('--al-theme-color-content-inverse-default'))
        }
      : { neutral: null, inverse: null };
    const toneColors = new Map<string, [number, number, number] | null>();
    const contrastNeeded = isTall ? this.labelContrastNeeded() : MIN_CONTRAST;

    const segments: ALSegment[] = [];
    const segmentOf = this.parts.map(() => -1);
    const positions: number[] = [];
    let x = 0;
    this.parts.forEach((part, i) => {
      if (part.value <= 0) {
        // A part at zero draws nothing; the keys still reach it, at the seam where it would be.
        positions.push(Math.max(0, Math.min(width, x - m.ring / 2)));
        return;
      }
      const w = Math.max(1, part.share * available);
      // Thin: one rounded bar split by gaps. Tall: separate blocks, every corner rounded.
      const round = thickness / 2;
      const startRadius = isTall ? m.radius : i === drawn[0] ? round : 0;
      const endRadius = isTall ? m.radius : i === drawn[drawn.length - 1] ? round : 0;
      let label: ALSegment['label'] = null;
      if (isTall) {
        const text = this.formatShare(part.share);
        if (this.measureLabel(text, 'al-c-segmented-bar__share') + m.gap * 2 <= w) {
          if (!toneColors.has(part.tone)) toneColors.set(part.tone, this.toneColor(part.tone));
          const fill = toneColors.get(part.tone);
          const neutral = fill && inks.neutral ? contrastRatio(fill, inks.neutral) : 0;
          const inverse = fill && inks.inverse ? contrastRatio(fill, inks.inverse) : 0;
          if (Math.max(neutral, inverse) >= contrastNeeded) {
            label = { x: x + m.gap, text, ink: neutral >= inverse ? 'neutral' : 'inverse' };
          }
        }
      }
      segmentOf[i] = segments.length;
      segments.push({ index: i, x, width: w, path: segmentPath(x, y, w, thickness, startRadius, endRadius), label });
      positions.push(x + w / 2);
      x += w + m.ring;
    });

    return { positions, top: y, right: width, bottom: y + thickness, left: 0, y, thickness, segments, segmentOf };
  }

  /** @internal The part whose segment the pointer is over, else the nearest drawn part. */
  protected indexAt(x: number): number {
    const g = this.geometry as ALSegmentedBarGeometry | null;
    if (!g || !g.segments.length) return -1;
    const half = this.metrics.ring / 2;
    const hit = g.segments.find((s) => x >= s.x - half && x <= s.x + s.width + half);
    if (hit) return hit.index;
    return g.segments.reduce((best, s) => (Math.abs(s.x + s.width / 2 - x) < Math.abs(best.x + best.width / 2 - x) ? s : best)).index;
  }

  /** @internal Beside the part's middle; the stylesheet stands it above the bar. */
  protected readoutAnchor(geometry: ALChartGeometry, index: number): { x: number; y: number; isEnd: boolean } | null {
    const x = geometry.positions[index];
    if (x === undefined) return null;
    return { x, y: 0, isEnd: x > this.chartWidth / 2 };
  }

  /** @internal */
  protected renderMarks(geometry: ALChartGeometry): SVGTemplateResult {
    const g = geometry as ALSegmentedBarGeometry;
    return svg`
      <g class="al-c-segmented-bar__segments">
        ${g.segments.map((s) => {
          const part = this.parts[s.index];
          return svg`
            <path class="al-c-segmented-bar__segment al-c-chart__series--${part.tone}" d=${s.path}></path>
            ${s.label
              ? svg`<text class="al-c-segmented-bar__share al-c-segmented-bar__share--${s.label.ink}" x=${s.label.x} y=${g.y + g.thickness / 2} dy="0.35em">${s.label.text}</text>`
              : nothing}
          `;
        })}
      </g>
    `;
  }

  /** @internal The part under the pointer or the keys is outlined in text ink. */
  protected renderIndicator(geometry: ALChartGeometry, index: number): SVGTemplateResult {
    const g = geometry as ALSegmentedBarGeometry;
    const segment = g.segments[g.segmentOf[index]];
    return segment ? svg`<path class="al-c-segmented-bar__outline" d=${segment.path}></path>` : svg``;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALSegmentedBar.el) === undefined) {
  customElements.define(ALSegmentedBar.el, ALSegmentedBar);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-segmented-bar': ALSegmentedBar;
  }
}
