/**
 * account.webecke.dev pages: React components rendered to HTML on the server.
 * No JavaScript is sent to the browser; forms are plain HTML forms. React escapes
 * every value it renders, so names and emails can't inject markup.
 */
import { ArrowUpRight, Globe, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Alert, AlertDescription, Badge, ButtonLink, Card, CardDescription, CardHeader, CardTitle } from './ui/components/ui';
import { Shell, Sherryl, SignOutButton, type Pose, type ShellUser } from './ui/layout';

export const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'none'; style-src 'self'; img-src 'self' https: data:; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'",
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
    <MessagePage title="Not found" pose="thinking" heading="Sherryl can’t find that page" actions={homeLink('Go home')}>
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
    <MessagePage title="Sign-in unavailable" pose="error" heading="Sign-in isn’t working right now">
      <p>Please try again in a minute.</p>
    </MessagePage>,
    502,
  );
}

export function pleaseSignInPage(): Response {
  return render(
    <MessagePage
      title="Sign in"
      pose="thinking"
      heading="Please sign in"
      actions={<ButtonLink href="/login?return=/admin">Sign in</ButtonLink>}
    >
      <p>Sign in and try that again.</p>
    </MessagePage>,
    401,
  );
}

export function adminsOnlyPage(user: ShellUser): Response {
  return render(
    <MessagePage title="Admins only" pose="questioning" heading="Admins only" user={user} actions={homeLink()}>
      <p>This page is for webecke.dev admins.</p>
    </MessagePage>,
    403,
  );
}

export function noAccessPage(appName: string, user: ShellUser, headers: HeadersInit = {}): Response {
  return render(
    <MessagePage
      title="No access"
      pose="questioning"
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
}

export function homePage(opts: { user: ShellUser; apps: HomeApp[]; groups: string[]; headers?: HeadersInit }): Response {
  const { user, apps, groups } = opts;
  const first = (user.name || user.email).split(/[\s@]/)[0];
  return render(
    <Shell title="Your apps" user={user}>
      <div className="flex flex-col gap-8">
        <div className="flex items-center gap-5">
          <Sherryl pose="happy" size="md" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Hi, {first}!</h1>
            <p className="text-muted-foreground truncate text-sm">{user.email}</p>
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
            <h2 className="text-lg font-semibold">Your apps</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {apps.map((a) => (
                <li key={a.url}>
                  <a
                    href={`${a.url}/`}
                    className="group bg-card hover:border-primary/50 flex items-center gap-3 rounded-xl border p-4 shadow-sm transition-colors"
                  >
                    <span className="bg-navy dark:bg-pine flex size-10 shrink-0 items-center justify-center rounded-lg text-lg font-semibold text-white">
                      {a.name.slice(0, 1).toUpperCase()}
                    </span>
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
    </Shell>,
    200,
    opts.headers,
  );
}
