/** Cookie helpers for the gate. */

export interface CookieNames {
  /** The user token (host-only, per app). */
  token: string;
  /** What gets the next user token from Account (host-only, per app). Never sent to the app. */
  renewal: string;
  /** Login state + where to return, while a sign-in is in progress. */
  state: string;
  /** "Don't try the silent sign-in check again for a while." */
  silent: string;
}

/** Account's hint cookie on the parent domain: "probably signed in". */
export const HINT_COOKIE = 'webecke_signed_in';

/** __Host- names over https; plain names for local http dev. */
export function cookieNames(secure: boolean): CookieNames {
  const p = secure ? '__Host-' : '';
  return { token: `${p}webecke`, renewal: `${p}webecke-renewal`, state: `${p}webecke-state`, silent: `${p}webecke-silent` };
}

/** Every cookie name the gate owns or reads; apps never see or set these. */
export function isGateCookie(name: string): boolean {
  const n = name.replace(/^__(Host|Secure)-/i, '').toLowerCase();
  return n === 'webecke' || n.startsWith('webecke-') || n === HINT_COOKIE;
}

export function parseCookies(header: string | null): Map<string, string> {
  const out = new Map<string, string>();
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    // First one wins, like browsers' order (longest path first) and most servers.
    if (name && !out.has(name)) out.set(name, part.slice(i + 1).trim());
  }
  return out;
}

/** Every value sent for one cookie name, in order. */
export function cookieValues(header: string | null, name: string): string[] {
  if (!header) return [];
  const out: string[] = [];
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i >= 0 && part.slice(0, i).trim() === name) out.push(part.slice(i + 1).trim());
  }
  return out;
}

/** The Cookie header with the gate's cookies removed, or null if nothing is left. */
export function stripGateCookies(header: string | null): string | null {
  if (!header) return null;
  const kept = header
    .split(';')
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      const i = p.indexOf('=');
      return !isGateCookie(i < 0 ? p : p.slice(0, i));
    });
  return kept.length ? kept.join('; ') : null;
}

export function setCookie(name: string, value: string, opts: { secure: boolean; maxAge?: number }): string {
  const parts = [`${name}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax'];
  if (opts.secure) parts.push('Secure');
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${Math.max(0, Math.floor(opts.maxAge))}`);
  return parts.join('; ');
}

export function clearCookie(name: string, secure: boolean): string {
  return setCookie(name, '', { secure, maxAge: 0 });
}

/**
 * Whether an app may send this Set-Cookie. Apps get host-only cookies on their own
 * subdomain; a Domain= cookie would reach every other webecke.dev site (cookie
 * tossing), and the gate's cookie names are off limits.
 */
export function allowedAppSetCookie(setCookieHeader: string): boolean {
  const [pair, ...attrs] = setCookieHeader.split(';');
  const i = pair!.indexOf('=');
  const name = (i < 0 ? pair! : pair!.slice(0, i)).trim();
  if (!name || isGateCookie(name)) return false;
  return !attrs.some((a) => a.trim().toLowerCase().startsWith('domain'));
}
