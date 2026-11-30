import { html } from 'lit';
import '../button/button';
import './command-palette';

const actions = [
  { id: 'go-dashboard', label: 'Go to Dashboard', group: 'Navigate', keywords: ['home', 'overview'] },
  { id: 'go-products', label: 'Go to Products', group: 'Navigate', keywords: ['catalog', 'inventory'] },
  { id: 'go-orders', label: 'Go to Orders', group: 'Navigate', keywords: ['sales', 'purchases'] },
  { id: 'go-warehouses', label: 'Go to Warehouses', group: 'Navigate', keywords: ['locations', 'stock'] },
  { id: 'add-product', label: 'Add a product…', group: 'Inventory', keywords: ['create', 'new', 'sku'] },
  { id: 'import-products', label: 'Import products from CSV…', group: 'Inventory', keywords: ['upload', 'bulk'] },
  { id: 'export-inventory', label: 'Export inventory', group: 'Inventory', keywords: ['download', 'csv', 'report'] },
  { id: 'theme-dark', label: 'Switch to dark theme', group: 'Preferences', keywords: ['appearance', 'mode'] },
  { id: 'invite-user', label: 'Invite a teammate…', group: 'Team', keywords: ['add person', 'share'] }
];

const meta = {
  title: 'Molecules/Navigation/Command Palette',
  component: 'al-command-palette',
  tags: ['autodocs'],
  parameters: {
    status: { type: 'beta' },
    actions: { handles: ['onCommandPaletteOpen', 'onCommandPaletteClose', 'onCommandPaletteAction'] }
  }
};

export default meta;

/**
 * A control in the `trigger` slot opens the palette; no script is needed. Handle
 * `onCommandPaletteAction` to run the chosen action.
 */
export const Default = {
  render: () => html`
    <al-command-palette actions=${JSON.stringify(actions)} dialogLabel="Inventory commands">
      <al-button slot="trigger" variant="secondary">Search commands…</al-button>
    </al-command-palette>
  `
};

/** `enableShortcut` adds a document-level Cmd/Ctrl+K that toggles the palette. */
export const KeyboardShortcut = {
  render: () => html`
    <p>Press <kbd>Cmd/Ctrl</kbd> + <kbd>K</kbd> to open.</p>
    <al-command-palette actions=${JSON.stringify(actions)} enableShortcut></al-command-palette>
  `
};

export const Empty = {
  render: () => html` <al-command-palette actions="[]" isActive emptyText="No commands registered."></al-command-palette> `
};

export const NoGroups = {
  render: () =>
    html`
      <al-command-palette
        .actions=${actions.map(({ id, label, keywords }) => ({ id, label, keywords }))}
        isActive
      ></al-command-palette>
    `
};
