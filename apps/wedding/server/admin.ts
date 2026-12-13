import type { WebeckeUser } from '@webecke/sdk';
import { json } from './env';

/**
 * Who may open /admin: members of this group, added on the webecke.dev admin page
 * (account.webecke.dev/admin), plus webecke.dev admins. No emails in the code.
 */
export const ADMIN_GROUP = 'wedding-admins';

export function isWeddingAdmin(user: WebeckeUser | null): boolean {
  return !!user && (user.role === 'admin' || user.groups.includes(ADMIN_GROUP));
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(status: number, title: string, body: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem}</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

/**
 * Lets a request into /admin only for a wedding admin. Returns null when allowed.
 * Not signed in: a page load goes to sign-in and comes back here; anything else
 * (the checkbox saves) gets a 401.
 */
export function checkAdmin(request: Request, user: WebeckeUser | null): Response | null {
  if (isWeddingAdmin(user)) return null;
  const url = new URL(request.url);
  if (!user) {
    if (request.method === 'GET') {
      const back = url.pathname + url.search;
      return new Response(null, { status: 302, headers: { location: `/_webecke/login?return=${encodeURIComponent(back)}` } });
    }
    return json({ error: 'Sign in again, then reload the page.' }, 401);
  }
  if (request.method !== 'GET') return json({ error: 'Not allowed.' }, 403);
  return page(
    403,
    'Wedding admins only',
    `<p>You're signed in as ${esc(user.email)}, which isn't on the wedding admin list.</p><p>A webecke.dev admin can add you to the <b>${ADMIN_GROUP}</b> group.</p>`,
  );
}
