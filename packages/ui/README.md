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
- **`Dialog`**: a modal on the browser's own `<dialog>` (focus stays inside, the page
  behind is inert and doesn't scroll, Escape and a tap outside close it). A bottom sheet
  on phones, a centered card from `sm` up. Apps control it from React; pages with no
  JavaScript (Account's) give it an `id` and open it with `dialogCommand()`. See below.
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

## Dialogs

```tsx
import { Button, Dialog } from '@webecke/ui';

const [open, setOpen] = useState(false);

<Button onClick={() => setOpen(true)} aria-haspopup="dialog">Rename</Button>
<Dialog
  open={open}
  onClose={() => setOpen(false)}   // Escape, a tap outside, or the close button
  title="Rename the couch"
  description="Everyone on it sees the new name."
  footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button>Save</Button></>}
>
  …fields…
</Dialog>
```

- The caller owns `open`; `onClose` asks to close, and the Dialog closes when `open`
  goes false. Focus starts on the dialog and goes back to whatever opened it.
- The body scrolls on its own when it's long; the title and footer stay put.
- A modal sits in the browser's top layer, above everything else on the page,
  `position: fixed` toasts included. Show toasts as a `popover` (call `showPopover()`
  each time) so they appear above an open Dialog.

### Without JavaScript

Pages rendered on the server with no scripts (account.webecke.dev) give the Dialog an
`id` and no `open`. The browser then opens and closes it by itself, with HTML invoker
commands (`command` / `commandfor`):

```tsx
import { Button, Dialog, dialogCommand } from '@webecke/ui';

<button {...dialogCommand('rename', 'show-modal')} aria-haspopup="dialog">Rename</button>
<Dialog
  id="rename"
  title="Rename"
  footer={<><Button variant="outline" {...dialogCommand('rename', 'close')}>Cancel</Button><Button type="submit" form="rename-form">Save</Button></>}
>
  <form id="rename-form" method="post" action="/rename">…</form>
</Dialog>
```

- Escape and the close button close it; so does a tap outside, where the browser
  supports `closedby` (it's set to `any`).
- Invoker commands need a current browser (Safari 26.2, Chrome 135, Firefox 144 or
  later). On older ones the opener does nothing.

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
