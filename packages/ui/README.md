# @webecke/ui

The shared webecke.dev look, used by every app and by account.webecke.dev. It lives in
one place, so a change here reaches every app on the next deploy.

- **`styles.css`**: Tailwind v4 with shadcn/ui's design tokens. Sizes, corners, spacing
  and type are fixed here; colors come from four app colors (below). Dark mode follows
  the device.
- **`fonts.css`**: Space Grotesk (headings) and Inter (text), served from the app's own
  site, Latin and Latin Extended. SIL Open Font License (`fonts/LICENSE-*.txt`).
- **Components** (shadcn/ui, new-york style, plain elements that also render on the
  server): `Button`, `ButtonLink`, `Card` and its parts, `Input`, `Textarea`,
  `NativeSelect`, `Label`, `Checkbox`, `Badge`, `Alert`, `Avatar`, `Table` and its
  parts, `Container`, and `cn()` for class names.
- **`Sherryl`**: Sherryl B Goat, the family mascot. Optional: for apps that want
  something playful.

## Using it

The template does all of this already:

```css
/* src/styles.css */
@import "tailwindcss";
@import "@webecke/ui/styles.css";
@import "@webecke/ui/fonts.css";
@source "../src";

:root {
  --brand: #9f1d2d;        /* header, main buttons, links; white text must read on it */
  --brand-accent: #f5b700; /* one bright highlight; dark text must read on it */
}
```

```tsx
import { Button, Card, CardContent, Input } from '@webecke/ui';
```

Leave the colors out for webecke.dev's navy and cyan. If the defaults for text on them
don't read well, also set `--brand-foreground` and `--brand-accent-foreground`. Use the
color tokens (`bg-primary`, `bg-secondary`, `text-muted-foreground`, `bg-highlight`,
`border-border`, `bg-header`…) rather than raw colors, so the app's colors and dark mode
apply everywhere.

## Phones first

Sizes are set for phones and for people of every age: 16px text (iOS zooms into smaller
fields), 44px buttons and fields (`sm` is 36px, `lg` 52px), 20px checkboxes, cards that
tighten their padding on small screens, and tables that scroll sideways in their own
box. Keep it that way when changing anything here.

## Changing it

- Every app and Account change with it. Look at an app and Account at phone width, in
  light and dark mode, before merging.
- Components every app would want go here; one-off components stay in the app.
- `npm test -w @webecke/ui` checks the sizes, the color tokens, and that the stylesheet
  builds the way apps use it.
