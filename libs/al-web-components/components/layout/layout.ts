import { html, unsafeCSS } from 'lit';
import { property } from 'lit/decorators.js';
import { ALElement } from '../ALElement';
import styles from './layout.scss';

/**
 * The single arrangement primitive: every "where do these boxes sit"
 * decision (direction, gap, alignment, distribution, wrapping, the page
 * measure, grid columns) is made with `al-layout` and nowhere else. It has no
 * semantics, no role and no visual chrome of its own.
 *
 * Four jobs, selected by `variant`:
 * - **flow** (unset, the default): a column, or a row with
 *   `direction="row"`, arranged with `gap`, `align`, `justify`, `wrap`,
 *   `grow` and `responsive`.
 * - **constrained**: the page measure. Children sit in a centred content
 *   column capped at `size`, with gutter tracks either side (`gutter`); a
 *   child carrying the `bleed` attribute breaks out edge-to-edge.
 * - **grid**: an N-column grid (`columns`, default 12). Children span with
 *   the shared `.al-u-grid__item` plus `col:N` / `col:N@md` classes; there is
 *   no second span system. Below 768px it collapses to one column unless
 *   `noCollapse` is set. `--al-layout-template` replaces the track list
 *   entirely (a fixed sidebar, an asymmetric split).
 * - **bento**: a 12-column grid with auto rows (at least 256px tall by
 *   default) for asymmetric tiles; tiles span with the same `col:N` classes
 *   and own their responsive spans, so it never collapses.
 *
 * Recipes:
 * - a dashboard KPI band is `variant="grid"` with tiles classed
 *   `al-u-grid__item col:12 col:6@md col:3@xl`;
 * - a row of form fields is a `grid`, not a wrapping row: a wrapped flex row
 *   puts every field on its own full-width line;
 * - a right-aligned action row in a dialog, card or popover footer is
 *   `direction="row" justify="end"` plus `grow` (the footer is itself flex);
 * - a page shell is `variant="constrained"` with `size="xxl"` (1440px) for a
 *   wide dashboard or `size="full"` to fill the viewport between the gutters.
 *
 * The host is `display: contents`, so the layout's inner box takes part
 * directly in a parent flex or grid, and margin, padding or width set on
 * `al-layout` from outside is dropped: use `--al-layout-padding` and the
 * props. Every `--al-layout-*` hook applies to the layout it is set on and is
 * reset for layouts nested inside it.
 *
 * Do not use it for something with meaning: a bounded surface is `al-card`,
 * grouped form controls are `al-checkbox-group` / `al-radio-group`, a divider
 * is `al-divider`. Semantic components must not re-implement arrangement: a
 * component that groups things for MEANING (a fieldset, roving keyboard
 * selection) keeps only that meaning and nests its slotted content in an
 * `al-layout`. Do not wrap a layout in a `div` that only adds spacing, and do
 * not build a new `*-group` component for arrangement. See "Arrangement vs.
 * semantics" in AGENTS.md.
 *
 * @summary The single arrangement primitive: flow (row/column), constrained page measure, N-column grid, and bento grid.
 *
 * @slot - The layout content. Under `variant="constrained"`, a child carrying the `bleed` attribute breaks out of the content column; under `grid` and `bento`, children span with `.al-u-grid__item` plus `col:N` classes.
 * @cssproperty --al-layout-gap - Gap between children, for a value the `gap` prop's scale cannot name. An explicit `gap` prop still wins over it. Prefer the prop. Also the bento gap when neither `--al-layout-bento-gap` nor `gap` is set.
 * @cssproperty --al-layout-padding - The layout's own inset. Defaults to `0`. Needed because `:host` is `display: contents`, so padding set from outside is dropped. Under `variant="constrained"` use it for block padding only — inline insets there are the gutter tracks.
 * @cssproperty --al-layout-gutter - Gutter track width under `variant="constrained"`. Defaults to a fluid 20px–60px clamp; the `gutter` prop sets it from the scale.
 * @cssproperty --al-layout-measure - Content column width under `variant="constrained"`. Set via `size`; any length works, and the column never exceeds the space between the gutters.
 * @cssproperty --al-layout-columns - Column count under `variant="grid"`. Set via `columns`.
 * @cssproperty --al-layout-template - Replaces the whole track list under `variant="grid"` (a `grid-template-columns` value, e.g. `240px minmax(0, 1fr)` for a sidebar shell). Pair it with `noCollapse` when the template must also hold on small screens; set it from a media query to make it responsive.
 * @cssproperty --al-layout-bento-gap - Gap between tiles under `variant="bento"`. Defaults to `--al-layout-gap`, else `--al-semantic-space` (16px); a `gap` prop wins over it. Replaces the deprecated `--al-bento-grid-gap`, which is still read as a fallback.
 * @cssproperty --al-layout-bento-row-height - Minimum row height under `variant="bento"`. Defaults to 16 space units (256px); rows grow to fit their tallest tile. Replaces the deprecated `--al-bento-grid-row-height`, which is still read as a fallback.
 * @cssproperty --al-layout-min-height - Height floor when `fullHeight` is set. Defaults to 100vh.
 */
export class ALLayout extends ALElement {
  static el = 'al-layout';

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * Which arrangement job the layout does.
   * Unset is the flow layout (a column, or a row with `direction="row"`); there
   * is no literal `default` or `flow` value.
   * - **constrained** a centred content column capped at `size`, with gutter
   *   tracks either side; children marked `bleed` break out edge-to-edge
   * - **grid** an N-column grid, sized by `columns` (default 12); collapses to
   *   one column below 768px unless `noCollapse` is set
   * - **bento** a 12-column auto-row grid for asymmetric feature tiles
   */
  @property()
  accessor variant: 'constrained' | 'grid' | 'bento';

  /**
   * The flow direction of the children.
   * Applies to the flow layout (unset `variant`).
   * - **column** (default) stacks children vertically and stretches them to
   *   the full width
   * - **row** places children side by side, centred on the cross axis
   */
  @property()
  accessor direction: 'row' | 'column';

  /**
   * Space between children, from the spacing scale.
   * Unset is 16px (or `--al-layout-gap` when set). Works in every variant;
   * under `constrained` it is the vertical gap only, because the gutters are
   * tracks.
   * - **none** 0
   * - **xs** 4px
   * - **sm** 8px
   * - **md** 16px (same as unset)
   * - **lg** 24px
   * - **xl** 32px
   */
  @property()
  accessor gap: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

  /**
   * How children sit on the cross axis (`align-items`).
   * Unset is `stretch` for a column (children fill the width) and `center` for
   * a row.
   */
  @property()
  accessor align: 'start' | 'center' | 'end' | 'stretch';

  /**
   * How children are distributed along the main axis (`justify-content`).
   * Unset is `start`. `between` pushes the first and last child to the edges,
   * e.g. a title on the left and an action on the right.
   */
  @property()
  accessor justify: 'start' | 'center' | 'end' | 'between';

  /**
   * The width of the centred content column under `variant="constrained"`.
   * Unset is the theme's container width (`--al-semantic-size-max-width`,
   * 1260px in the Altitude project). The column never exceeds the space
   * between the gutters. Pixel values are the Altitude project's.
   * - **sm** `--al-semantic-size-max-width-sm` (600px)
   * - **md** `--al-semantic-size-max-width-md` (800px)
   * - **lg** `--al-semantic-size-max-width-lg` (1000px)
   * - **xl** `--al-semantic-size-max-width` (1260px, the same as unset)
   * - **xxl** `--al-semantic-size-max-width-2xl` (1440px)
   * - **full** no cap: the column fills the space between the gutters
   */
  @property()
  accessor size: 'sm' | 'md' | 'lg' | 'xl' | 'xxl' | 'full';

  /**
   * The width of the tracks either side of the content column under `variant="constrained"`.
   * Unset is a fluid 20px–60px clamp (5vw).
   * - **none** 0
   * - **sm** 16px
   * - **md** 24px
   * - **lg** 32px
   */
  @property()
  accessor gutter: 'none' | 'sm' | 'md' | 'lg';

  /**
   * The column count under `variant="grid"`, an integer from 1 to 12.
   * Unset, or any other value, gives 12 columns.
   */
  @property({ type: Number })
  accessor columns: number;

  /**
   * Keeps a `variant="grid"` at its column count at every width.
   * By default the grid collapses to a single column below 768px so tiles never
   * become unreadably narrow.
   */
  @property({ type: Boolean })
  accessor noCollapse: boolean;

  /**
   * Lets the children of a row wrap onto more lines instead of shrinking.
   * Use it for chip and button rows and for header or footer clusters that must
   * reflow on small screens. For a row of form fields, use a grid instead.
   */
  @property({ type: Boolean })
  accessor wrap: boolean;

  /**
   * Makes the layout absorb the free space of the flex row it sits in (`flex: 1`).
   * Needed when the layout is slotted into a flex container (a dialog, card or
   * popover footer, or another row) and `justify` needs room to act on.
   */
  @property({ type: Boolean })
  accessor grow: boolean;

  /**
   * Turns a row into a full-width column at viewports 480px wide and narrower.
   * Every child, `al-button` included, stretches to 100% width.
   */
  @property({ type: Boolean })
  accessor responsive: boolean;

  /**
   * Makes the layout at least as tall as the viewport (100vh).
   * Opt in for page shells; change the floor with `--al-layout-min-height`.
   */
  @property({ type: Boolean })
  accessor fullHeight: boolean;

  render() {
    const columns = this.columns >= 1 && this.columns <= 12 ? Math.floor(this.columns) : null;

    const componentClassName = this.componentClassNames('al-c-layout', {
      'al-c-layout--constrained': this.variant === 'constrained',
      'al-c-layout--grid': this.variant === 'grid',
      'al-c-layout--bento': this.variant === 'bento',
      'al-c-layout--row': this.direction === 'row',
      'al-c-layout--gap-none': this.gap === 'none',
      'al-c-layout--gap-xs': this.gap === 'xs',
      'al-c-layout--gap-sm': this.gap === 'sm',
      'al-c-layout--gap-md': this.gap === 'md',
      'al-c-layout--gap-lg': this.gap === 'lg',
      'al-c-layout--gap-xl': this.gap === 'xl',
      'al-c-layout--align-start': this.align === 'start',
      'al-c-layout--align-center': this.align === 'center',
      'al-c-layout--align-end': this.align === 'end',
      'al-c-layout--align-stretch': this.align === 'stretch',
      'al-c-layout--justify-start': this.justify === 'start',
      'al-c-layout--justify-center': this.justify === 'center',
      'al-c-layout--justify-end': this.justify === 'end',
      'al-c-layout--justify-between': this.justify === 'between',
      'al-c-layout--size-sm': this.size === 'sm',
      'al-c-layout--size-md': this.size === 'md',
      'al-c-layout--size-lg': this.size === 'lg',
      'al-c-layout--size-xl': this.size === 'xl',
      'al-c-layout--size-xxl': this.size === 'xxl',
      'al-c-layout--size-full': this.size === 'full',
      'al-c-layout--gutter-none': this.gutter === 'none',
      'al-c-layout--gutter-sm': this.gutter === 'sm',
      'al-c-layout--gutter-md': this.gutter === 'md',
      'al-c-layout--gutter-lg': this.gutter === 'lg',
      [`al-c-layout--cols-${columns}`]: columns !== null,
      'al-c-layout--no-collapse': this.noCollapse === true,
      'al-c-layout--wrap': this.wrap === true,
      'al-c-layout--grow': this.grow === true,
      'al-c-layout--responsive': this.responsive === true,
      'al-c-layout--full-height': this.fullHeight === true
    });

    return html`
      <div class="${componentClassName}">
        <slot></slot>
      </div>
    `;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALLayout.el) === undefined) {
  customElements.define(ALLayout.el, ALLayout);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-layout': ALLayout;
  }
}
