/**
 * Access rules shared by the gate, the account service and apps, so all three
 * agree on who may open what.
 */
import { DEFAULT_ACCESS, type AppAccess, type AppConfig } from './types';

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;

/** Slugs that can never be apps (existing subdomains and platform names). */
export const RESERVED_SLUGS: readonly string[] = [
  'account', 'admin', 'api', 'craft', 'gate', 'mail', 'wedding', 'www',
];

export function isValidSlug(slug: string): boolean {
  return SLUG_RE.test(slug) && !RESERVED_SLUGS.includes(slug);
}

/** The app's access setting, with the default filled in. */
export function appAccess(app: Pick<AppConfig, 'access'>): AppAccess {
  return app.access ?? [...DEFAULT_ACCESS];
}

export function isPublicApp(app: Pick<AppConfig, 'access'>): boolean {
  return appAccess(app) === 'public';
}

export interface AccessSubject {
  groups: readonly string[];
  isAdmin?: boolean;
  /** Slugs of apps this person has a one-off grant for. */
  grants?: readonly string[];
}

/**
 * May this person open this app? Public apps: always. Group-only apps:
 * admins, members of one of the app's groups, or people with a grant.
 */
export function canAccess(subject: AccessSubject | null, app: Pick<AppConfig, 'slug' | 'access'>): boolean {
  const access = appAccess(app);
  if (access === 'public') return true;
  if (!subject) return false;
  if (subject.isAdmin) return true;
  if (subject.grants?.includes(app.slug)) return true;
  return access.some((g) => subject.groups.includes(g));
}

/**
 * Problems with an app.json, or [] if it's fine. The gate's registry build and
 * webeckeApp() both use this, so a bad config never deploys or runs.
 */
export function validateAppConfig(app: unknown): string[] {
  const errors: string[] = [];
  if (!app || typeof app !== 'object') return ['app config must be an object'];
  const { slug, access, publicPaths, name } = app as Record<string, unknown>;
  if (typeof slug !== 'string' || !isValidSlug(slug)) {
    errors.push(`invalid or reserved slug ${JSON.stringify(slug)}`);
  }
  if (name !== undefined && typeof name !== 'string') errors.push('name must be a string');
  if (access !== undefined && access !== 'public') {
    if (!Array.isArray(access) || !access.every((g) => typeof g === 'string' && g !== '')) {
      errors.push('access must be "public" or a list of group names');
    }
  }
  if (publicPaths !== undefined) {
    if (!Array.isArray(publicPaths)) {
      errors.push('publicPaths must be a list of paths');
    } else {
      for (const p of publicPaths) {
        if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//') || p.includes('\\')) {
          errors.push(`publicPaths entry ${JSON.stringify(p)} must be a path starting with a single "/"`);
        } else if (p.replace(/\/+$/, '') === '') {
          errors.push('publicPaths cannot contain "/"; use "access": "public" for a public app');
        } else if (p.includes('%')) {
          errors.push(`publicPaths entry ${JSON.stringify(p)} cannot contain encoded characters`);
        } else if (p.split('/').some((seg) => seg === '.' || seg === '..')) {
          errors.push(`publicPaths entry ${JSON.stringify(p)} cannot contain "." or ".." segments`);
        }
      }
    }
  }
  return errors;
}

/**
 * Is this path on an app's `publicPaths` list? A listed path matches itself and
 * everything under it: "/about" matches "/about" and "/about/team", not "/aboutx".
 * `pathname` must be a URL pathname (already normalized by the URL parser).
 * Paths with encoded slashes or backslashes are never public, so an app that
 * decodes them can't be tricked into treating "/about/..%2Fadmin" as "/admin".
 */
export function isPublicPath(pathname: string, publicPaths: readonly string[] | undefined): boolean {
  if (!publicPaths?.length) return false;
  // Encoded slashes, and double-encoding (%25…) a router might decode twice, are never public.
  if (/%2f|%5c|%25/i.test(pathname)) return false;
  return publicPaths.some((raw) => {
    const p = raw.replace(/\/+$/, '');
    if (p === '') return true; // "/" makes the whole app public
    return pathname === p || pathname.startsWith(`${p}/`);
  });
}

/**
 * A safe same-site return path for login/logout redirects, or "/" if the
 * value could send the browser somewhere else.
 */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !value.startsWith('/')) return '/';
  // "//evil.com" and "/\evil.com" are treated as other hosts by browsers.
  if (value.startsWith('//') || value.startsWith('/\\')) return '/';
  // Control characters (tabs and newlines are stripped by URL parsers).
  if (/[\u0000-\u001f\u007f]/.test(value)) return '/';
  try {
    const base = 'https://app.invalid';
    const url = new URL(value, base);
    if (url.origin !== base) return '/';
    // Check the *normalized* result too: "/.//evil.com" normalizes to "//evil.com".
    const out = url.pathname + url.search + url.hash;
    if (out.startsWith('//') || out.startsWith('/\\')) return '/';
    return out;
  } catch {
    return '/';
  }
}
