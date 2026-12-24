/**
 * account.webecke.dev pages: React components rendered to HTML on the server.
 * No JavaScript is sent to the browser; forms are plain HTML forms. React escapes
 * every value it renders, so names and emails can't inject markup.
 */
import { ArrowUpRight, Bell, BellOff, CheckCircle2, Globe, Lock, Pencil } from 'lucide-react';
import type { PushDeviceKind } from '@webecke/sdk';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AVATARS, avatarPath } from './avatars';
import { MAX_DISPLAY_NAME, type Visibility } from './people';
import { Alert, AlertDescription, Avatar, Badge, Button, ButtonLink, Card, CardDescription, CardHeader, CardTitle, Dialog, dialogCommand, Input, Label } from '@webecke/ui';
import { Shell, Sherryl, SignOutButton, type Pose, type ShellUser } from './ui/layout';

export const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  // Not no-referrer: that makes browsers send `Origin: null` on our own sign-out form.
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
  'cache-control': 'no-store',
};

/** Renders a page (a <Shell>) to an HTML response with our security headers. */
export function render(node: ReactNode, status = 200, extraHeaders: HeadersInit = {}): Response {
  const html = `<!doctype html>${renderToStaticMarkup(node)}`;
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS });
  new Headers(extraHeaders).forEach((v, k) => headers.append(k, v));
  return new Response(html, { status, headers });
}

// ---------- message pages ----------

interface MessageProps {
  title: string;
  pose: Pose;
  heading: string;
  children?: ReactNode;
  actions?: ReactNode;
  user?: ShellUser | null;
}

/** A centered card with Sherryl, for errors, confirmations and "no access". */
function MessagePage({ title, pose, heading, children, actions, user }: MessageProps) {
  return (
    <Shell title={title} user={user}>
      <Card className="mx-auto max-w-md items-center px-6 text-center">
        <Sherryl pose={pose} size="lg" />
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>
          {children ? <div className="text-muted-foreground flex flex-col gap-2 text-sm leading-relaxed">{children}</div> : null}
        </div>
        {actions ? <div className="flex flex-wrap justify-center gap-2">{actions}</div> : null}
      </Card>
    </Shell>
  );
}

const homeLink = (label = 'Back to your apps') => (
  <ButtonLink href="/" variant="outline">
    {label}
  </ButtonLink>
);

export function notFoundPage(): Response {
  return render(
    <MessagePage title="Not found" pose="debugging" heading="Sherryl can’t find that page" actions={homeLink('Go home')}>
      <p>Check the address, or head back home.</p>
    </MessagePage>,
    404,
  );
}

export function forbiddenPage(): Response {
  return render(
    <MessagePage title="Forbidden" pose="error" heading="That didn’t come from here" actions={homeLink('Go home')}>
      <p>For safety, changes only work from account.webecke.dev’s own pages. Go back and try again.</p>
    </MessagePage>,
    403,
  );
}

export function badRequestPage(text = 'Go back and try again.'): Response {
  return render(
    <MessagePage title="Bad request" pose="error" heading="That didn’t work">
      <p>{text}</p>
    </MessagePage>,
    400,
  );
}

export function badSignInLinkPage(): Response {
  return render(
    <MessagePage title="Bad request" pose="error" heading="That sign-in link isn’t valid">
      <p>Go back to the app and try again.</p>
    </MessagePage>,
    400,
  );
}

export function signInUnavailablePage(): Response {
  return render(
    <MessagePage title="Sign-in unavailable" pose="waiting" heading="Sign-in isn’t working right now">
      <p>Please try again in a minute.</p>
    </MessagePage>,
    502,
  );
}

export function pleaseSignInPage(returnPath = '/admin'): Response {
  return render(
    <MessagePage
      title="Sign in"
      pose="waving"
      heading="Please sign in"
      actions={<ButtonLink href={`/login?${new URLSearchParams({ return: returnPath })}`}>Sign in</ButtonLink>}
    >
      <p>Sign in and try that again.</p>
    </MessagePage>,
    401,
  );
}

export function adminsOnlyPage(user: ShellUser): Response {
  return render(
    <MessagePage title="Admins only" pose="thinking" heading="Admins only" user={user} actions={homeLink()}>
      <p>This page is for webecke.dev admins.</p>
    </MessagePage>,
    403,
  );
}

export function noAccessPage(appName: string, user: ShellUser, headers: HeadersInit = {}): Response {
  return render(
    <MessagePage
      title="No access"
      pose="thinking"
      heading={`You don’t have access to ${appName} yet`}
      user={user}
      actions={
        <>
          <SignOutButton label="Use a different account" />
          {homeLink('Your apps')}
        </>
      }
    >
      <p>
        You’re signed in as <strong className="text-foreground">{user.email}</strong>.
      </p>
      <p>Ask Dallin to add you, or sign in with a different Google account.</p>
    </MessagePage>,
    403,
    headers,
  );
}

export function signOutConfirmPage(): Response {
  return render(
    <MessagePage
      title="Sign out"
      pose="sleeping"
      heading="Sign out of webecke.dev?"
      actions={
        <>
          <SignOutButton variant="default" />
          {homeLink('Stay signed in')}
        </>
      }
    >
      <p>This signs you out of every webecke.dev app.</p>
    </MessagePage>,
  );
}

// ---------- sign in ----------

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-4">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function signInPage(opts: { error: boolean; headers?: HeadersInit }): Response {
  return render(
    <Shell title="Sign in">
      <Card className="mx-auto max-w-md items-center px-6 text-center">
        <Sherryl pose="waving" size="lg" />
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Welcome to webecke.dev</h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            The Webecke family’s home for little apps. Sherryl will let you in once you sign in with Google.
          </p>
        </div>
        {opts.error ? (
          <Alert variant="destructive" className="text-left" data-flash="error">
            <AlertDescription>Sign-in didn’t finish. Please try again.</AlertDescription>
          </Alert>
        ) : null}
        <ButtonLink href="/login" size="lg" className="w-full">
          <GoogleIcon />
          Sign in with Google
        </ButtonLink>
      </Card>
    </Shell>,
    200,
    opts.headers,
  );
}

// ---------- your apps ----------

export interface HomeApp {
  name: string;
  url: string;
  isPublic: boolean;
  /** The app's icon (rendered from its icon.svg), or null for the first letter of its name. */
  icon: string | null;
}

/** The signed-in person on "your apps", with the profile settings its pop-ups change. */
export type HomeUser = ShellUser & { googleName: string; displayName: string | null; visibility: Visibility };

/** What was just saved: a goat (/picture), or a name or "who can find you" (POST /profile). */
export type Saved = 'picture' | 'name' | 'visibility';

function savedMessage(saved: Saved, user: HomeUser): string {
  if (saved === 'picture') return 'Your picture is saved. Apps show your new goat within a minute.';
  if (saved === 'name') return 'Your name is saved. Apps show it within a minute.';
  return user.visibility === 'public'
    ? 'Saved. Anyone signed in can find you in apps you can both open.'
    : 'Saved. Only people in your groups can find you now.';
}

export function homePage(opts: {
  user: HomeUser;
  apps: HomeApp[];
  groups: string[];
  saved?: Saved | null;
  /** Whether any of their apps sends notifications: then the page links to /notifications. */
  notifications?: boolean;
  headers?: HeadersInit;
}): Response {
  const { user, apps, groups, saved } = opts;
  const first = (user.name || user.email).split(/[\s@]/)[0];
  const isPublic = user.visibility === 'public';
  return render(
    <Shell title="Your apps" user={user}>
      <div className="flex flex-col gap-8">
        {saved ? (
          <Alert data-flash="ok">
            <CheckCircle2 />
            <AlertDescription>{savedMessage(saved, user)}</AlertDescription>
          </Alert>
        ) : null}
        <div className="flex items-center gap-5">
          <a href="/picture" aria-label="Change your picture" data-home-goat className="focus-visible:ring-ring/50 shrink-0 rounded-full focus-visible:ring-4 focus-visible:outline-none">
            <Avatar name={user.name || user.email} src={avatarPath(user.avatar)} className="size-28" />
          </a>
          <div className="flex min-w-0 flex-col gap-1.5">
            {/* The small icons keep a 44px tap area; negative margins keep the lines tight. */}
            <div className="flex min-w-0 items-center">
              <h1 className="truncate text-2xl font-semibold tracking-tight">Hi, {first}!</h1>
              <button
                {...dialogCommand('name-dialog', 'show-modal')}
                aria-haspopup="dialog"
                aria-label="Change your name"
                data-open="name"
                className={QUIET_ICON_BUTTON}
              >
                <Pencil aria-hidden="true" className="size-3.5" />
              </button>
            </div>
            <div className="flex min-w-0 items-center">
              <p className="text-muted-foreground truncate text-sm">{user.email}</p>
              <button
                {...dialogCommand('visibility-dialog', 'show-modal')}
                aria-haspopup="dialog"
                aria-label={isPublic ? 'Who can find you: public' : 'Who can find you: private'}
                title={isPublic ? 'Public' : 'Private'}
                data-open="visibility"
                data-visibility-now={user.visibility}
                className={QUIET_ICON_BUTTON}
              >
                {isPublic ? <Globe aria-hidden="true" className="size-3.5" /> : <Lock aria-hidden="true" className="size-3.5" />}
              </button>
            </div>
            <a href="/picture" className="text-primary self-start py-1 text-sm font-medium underline-offset-4 hover:underline">
              Change your picture
            </a>
            {groups.length ? (
              <div className="flex flex-wrap items-center gap-1.5" data-groups={groups.join(',')}>
                <span className="text-muted-foreground text-xs">Groups</span>
                {groups.map((g) => (
                  <Badge key={g} variant="accent">
                    {g}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        {apps.length ? (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Your apps</h2>
              {opts.notifications ? (
                <a href="/notifications" data-notifications-link className="text-primary inline-flex min-h-11 items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline">
                  <Bell aria-hidden="true" className="size-4" />
                  Notifications
                </a>
              ) : null}
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {apps.map((a) => (
                <li key={a.url}>
                  <a
                    href={`${a.url}/`}
                    className="group bg-card hover:border-primary/50 flex items-center gap-3 rounded-xl border p-4 shadow-sm transition-colors"
                  >
                    {a.icon ? (
                      <img src={a.icon} alt="" width={40} height={40} data-app-icon className="ring-border size-10 shrink-0 rounded-lg ring-1" />
                    ) : (
                      <span aria-hidden="true" className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-lg text-lg font-semibold">
                        {a.name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{a.name}</span>
                      <span className="text-muted-foreground flex items-center gap-1 text-xs">
                        {a.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
                        {a.isPublic ? 'Public' : 'Members only'}
                      </span>
                    </span>
                    <ArrowUpRight className="text-muted-foreground group-hover:text-primary size-4 transition-colors" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Card className="items-center px-6 text-center">
            <Sherryl pose="sleeping" size="md" />
            <CardHeader className="w-full px-0">
              <CardTitle>No apps yet</CardTitle>
              <CardDescription>
                {user.isAdmin ? 'Apps you deploy show up here.' : 'When Dallin adds you to a group, its apps show up here.'}
              </CardDescription>
            </CardHeader>
          </Card>
        )}
      </div>
      <NameDialog user={user} />
      <VisibilityDialog user={user} />
    </Shell>,
    200,
    opts.headers,
  );
}

// ---------- the dialogs on your apps ----------
//
// The shared Dialog, opened and closed by the browser (dialogCommand), since these pages
// send no JavaScript. Each holds a plain form that POSTs to /profile with just its own
// setting; Save sits in the dialog's footer and names its form.

/** A small, muted icon button with a full 44px tap area. */
const QUIET_ICON_BUTTON =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -my-3 -ml-1.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-[3px]';

function DialogButtons({ id, form }: { id: string; form: string }) {
  return (
    <>
      <Button variant="outline" {...dialogCommand(id, 'close')}>
        Cancel
      </Button>
      <Button type="submit" form={form}>
        Save
      </Button>
    </>
  );
}

function NameDialog({ user }: { user: HomeUser }) {
  return (
    <Dialog
      id="name-dialog"
      title="Your name"
      description="What every webecke.dev app shows."
      footer={<DialogButtons id="name-dialog" form="name-form" />}
    >
      <form id="name-form" method="post" action="/profile" className="flex flex-col gap-2">
        <Label htmlFor="name" className="sr-only">
          Your name
        </Label>
        <Input
          id="name"
          name="name"
          defaultValue={user.displayName ?? ''}
          placeholder={user.googleName || undefined}
          maxLength={MAX_DISPLAY_NAME}
          autoComplete="nickname"
          aria-describedby="name-help"
        />
        <p id="name-help" className="text-muted-foreground text-sm">
          {user.googleName ? `Leave it empty to use your Google name, ${user.googleName}.` : 'Leave it empty to use your Google name.'}
        </p>
      </form>
    </Dialog>
  );
}

const VISIBILITY_CHOICES: { value: Visibility; title: string; text: string; icon: ReactNode }[] = [
  {
    value: 'public',
    title: 'Public',
    text: 'Anyone signed in to webecke.dev can find you by name in apps you can both open.',
    icon: <Globe aria-hidden="true" className="size-5" />,
  },
  {
    value: 'private',
    title: 'Private',
    text: 'Only people in a group with you, like family, can find you.',
    icon: <Lock aria-hidden="true" className="size-5" />,
  },
];

function VisibilityDialog({ user }: { user: HomeUser }) {
  return (
    <Dialog id="visibility-dialog" title="Who can find you" footer={<DialogButtons id="visibility-dialog" form="visibility-form" />}>
      <form id="visibility-form" method="post" action="/profile">
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">Who can find you in apps</legend>
          {VISIBILITY_CHOICES.map((c) => (
            <label
              key={c.value}
              data-visibility={c.value}
              className="hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-ring/50 flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition-colors has-focus-visible:ring-4"
            >
              <input type="radio" name="visibility" value={c.value} defaultChecked={c.value === user.visibility} required className="peer sr-only" />
              <span className="text-muted-foreground peer-checked:text-primary mt-0.5">{c.icon}</span>
              <span className="flex flex-1 flex-col gap-0.5">
                <span className="font-medium">{c.title}</span>
                <span className="text-muted-foreground text-sm">{c.text}</span>
              </span>
              <CheckCircle2 aria-hidden="true" className="text-primary hidden size-5 shrink-0 peer-checked:block" />
            </label>
          ))}
          <p className="text-muted-foreground text-sm">Someone with your exact email can find you too, under the same rule. Apps never show your email.</p>
        </fieldset>
      </form>
    </Dialog>
  );
}

// ---------- your picture ----------

const goatLabel = (name: string) => name.slice(0, 1).toUpperCase() + name.slice(1);

/** Every goat, with this person's checked. A plain form: pick one and save (POST /picture). */
export function picturePage(opts: { user: ShellUser }): Response {
  const { user } = opts;
  return render(
    <Shell title="Your picture" user={user}>
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Avatar name={user.name || user.email} src={avatarPath(user.avatar)} className="size-16" />
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">Your picture</h1>
            <p className="text-muted-foreground text-sm">Pick the goat that shows next to your name here and in every webecke.dev app.</p>
          </div>
        </div>
        <form method="post" action="/picture" className="flex flex-col gap-6">
          <fieldset>
            <legend className="sr-only">Goats</legend>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {AVATARS.map((name) => (
                <label
                  key={name}
                  data-goat={name}
                  className="bg-card hover:border-primary/50 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-ring/50 relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 p-3 transition-colors has-focus-visible:ring-4"
                >
                  <input type="radio" name="avatar" value={name} defaultChecked={name === user.avatar} required className="peer sr-only" />
                  <CheckCircle2 aria-hidden="true" className="bg-primary text-primary-foreground absolute top-1.5 right-1.5 hidden size-6 rounded-full peer-checked:block" />
                  <img src={avatarPath(name)} alt="" width={192} height={192} className="aspect-square w-full rounded-full object-cover" />
                  <span className="text-muted-foreground peer-checked:text-foreground text-sm font-medium">{goatLabel(name)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex flex-wrap gap-2">
            <Button>Save</Button>
            <ButtonLink href="/" variant="outline">
              Back to your apps
            </ButtonLink>
          </div>
        </form>
      </div>
    </Shell>,
  );
}

// ---------- notifications ----------

export interface NotificationsApp {
  slug: string;
  name: string;
  url: string;
  icon: string | null;
  /** One per device with notifications on, by kind of browser. */
  devices: PushDeviceKind[];
}

const DEVICE_NAMES: Record<PushDeviceKind, string> = {
  apple: 'Apple',
  chrome: 'Chrome',
  firefox: 'Firefox',
  edge: 'Edge',
  other: 'another browser',
};

/** "On for Apple (2) and Chrome." */
export function devicesText(devices: PushDeviceKind[]): string {
  const counts = new Map<PushDeviceKind, number>();
  for (const d of devices) counts.set(d, (counts.get(d) ?? 0) + 1);
  const parts = [...counts].map(([kind, n]) => (n > 1 ? `${DEVICE_NAMES[kind]} (${n})` : DEVICE_NAMES[kind]));
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '';
  return `On for ${list}.`;
}

/**
 * /notifications: each app this person gets notifications from, on which kinds of
 * device, with Turn off (all their devices for that app). Plain forms, no JavaScript.
 */
export function notificationsPage(opts: { user: ShellUser; apps: NotificationsApp[]; turnedOff: string | null }): Response {
  const { user, apps, turnedOff } = opts;
  return render(
    <Shell title="Notifications" user={user}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Notifications</h1>
          <p className="text-muted-foreground text-sm">
            The apps you get notifications from. You turn them on inside each app; you can turn them off there or here.
          </p>
        </div>
        {turnedOff ? (
          <Alert data-flash="ok">
            <CheckCircle2 />
            <AlertDescription>Notifications from {turnedOff} are off on all your devices.</AlertDescription>
          </Alert>
        ) : null}
        {apps.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {apps.map((a) => (
              <li key={a.slug} data-notify-app={a.slug} className="bg-card flex flex-col gap-3 rounded-xl border p-4 shadow-sm">
                <a href={`${a.url}/`} className="group flex items-center gap-3">
                  {a.icon ? (
                    <img src={a.icon} alt="" width={40} height={40} className="ring-border size-10 shrink-0 rounded-lg ring-1" />
                  ) : (
                    <span aria-hidden="true" className="bg-primary text-primary-foreground flex size-10 shrink-0 items-center justify-center rounded-lg text-lg font-semibold">
                      {a.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="group-hover:text-primary truncate font-medium">{a.name}</span>
                    <span className="text-muted-foreground text-xs" data-devices>
                      {devicesText(a.devices)}
                    </span>
                  </span>
                </a>
                <form method="post" action="/notifications" className="self-start">
                  <input type="hidden" name="app" value={a.slug} />
                  <Button variant="outline" aria-label={`Turn off notifications from ${a.name}`}>
                    <BellOff aria-hidden="true" />
                    Turn off
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        ) : (
          <Card className="items-center px-6 text-center">
            <Sherryl pose="sleeping" size="md" />
            <CardHeader className="w-full px-0">
              <CardTitle>No notifications</CardTitle>
              <CardDescription>When you turn on notifications in an app, it shows up here.</CardDescription>
            </CardHeader>
          </Card>
        )}
        <ButtonLink href="/" variant="outline" className="self-start">
          Back to your apps
        </ButtonLink>
      </div>
    </Shell>,
  );
}
