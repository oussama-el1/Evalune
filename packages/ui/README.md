# @evalune/ui

Owner: Member 4

Shared React components (buttons, inputs, cards, tables, modals, badges, toasts), based on the
Evalune design tokens (`src/styles.css`). No API calls and no business logic here.

## Use

```css
/* apps/<app>/src/styles/index.css */
@import "tailwindcss";
@import "@evalune/ui/styles.css";
@source "<relative path to>/packages/ui/src";
```

```tsx
import { Button, Icon, EvaluneLogo, cx } from '@evalune/ui'
```

Components here never import the router or call the API. Fonts are self-hosted (`@fontsource`),
so no visitor IP address is sent to Google Fonts.
