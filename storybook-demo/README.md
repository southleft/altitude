# Storybook

Shows the components and patterns in `libs/al-web-components`.

```bash
npm install
npm run storybook
```

Pages saved into `libs/al-web-components/patterns/scratch/` (by AR-DS, for example) appear
under "Live demos" on your machine only. Git ignores that folder.

Build the design tokens once first: `pnpm --filter @southleft/al-web-components build:tokens`.
