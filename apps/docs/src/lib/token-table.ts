/**
 * The shapes <TokenTable> takes (src/components/TokenTable.astro), shared with
 * the pages that build its rows.
 */
export interface Text {
  value: string;
  alias?: string | null;
}

export interface Cell extends Text {
  /** The CSS the example draws, e.g. `var(--al-semantic-color-background, #f1f0ea)`. Defaults to `value`. */
  live?: string;
  /** The value text per page scheme, when the column is not the scheme (contrast). */
  schemes?: { light: Text; dark: Text };
}

export interface Column {
  key: string;
  label: string;
  /** `mode` (the colour scheme) or a theme axis; the column's examples carry `data-al-<axis>="<mode>"`. */
  axis?: string;
  mode?: string;
}

export interface Row {
  name: string;
  path?: string | null;
  /** One cell per column key… */
  cells?: Record<string, Cell>;
  /** …or one cell spanning every column. */
  all?: Cell;
  notes?: string[];
  kind?: string | null;
  /** A composed specimen (a type role) drawn in place of the kind's example. */
  style?: string;
  sampleText?: string;
}
