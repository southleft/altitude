---
'@southleft/al-web-components': minor
---

Body copy gets more generous leading, about 1.625 as on southleft.com (and v2's docs):
body-xs 12/20, body-sm 14/22, body-md 16/26, body-lg 20/32 at the default text size (small
10/16, 12/20, 14/22, 16/26; large 14/22, 16/26, 20/32, 24/40). New primitives
`typography.line-height.22` and `.26`. The Southleft system no longer overrides body-xs and
body-md line heights (its body-md was 16/20), so both systems share the scale.
