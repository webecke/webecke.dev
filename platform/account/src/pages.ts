/** Tiny server-rendered pages for account.webecke.dev. */

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; form-action 'self' https://accounts.google.com; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  // Not no-referrer: that makes browsers send `Origin: null` on our own sign-out form.
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
  'cache-control': 'no-store',
};

const STYLE = `
:root{color-scheme:light dark;--bg:#faf9f7;--fg:#1d1b18;--muted:#6b665e;--card:#fff;--line:#e4e0d8;--accent:#2f5d50}
@media (prefers-color-scheme:dark){:root{--bg:#161513;--fg:#eceae6;--muted:#a19c93;--card:#1f1e1b;--line:#33312c;--accent:#8fc1b1}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:34rem;margin:0 auto;padding:3rem 1rem}h1{font-size:1.5rem;margin:0 0 .25rem}p{color:var(--muted);margin:.25rem 0 1rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:1.25rem;margin:1rem 0}
ul{list-style:none;padding:0;margin:0}li a{display:block;padding:.6rem 0;border-top:1px solid var(--line);color:var(--fg);text-decoration:none}
li:first-child a{border-top:0}li a:hover{color:var(--accent)}
.btn{display:inline-block;font:inherit;background:var(--accent);color:var(--bg);border:0;border-radius:8px;padding:.6rem 1rem;cursor:pointer;text-decoration:none}
.btn.secondary{background:transparent;color:var(--fg);border:1px solid var(--line)}
.who{display:flex;align-items:center;gap:.75rem}.who img{width:40px;height:40px;border-radius:50%}
`;

export function page(title: string, body: string, status = 200, extraHeaders: HeadersInit = {}): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · webecke.dev</title><style>${STYLE}</style></head><body><main>${body}</main></body></html>`;
  const headers = new Headers({ 'content-type': 'text/html; charset=utf-8', ...SECURITY_HEADERS });
  new Headers(extraHeaders).forEach((v, k) => headers.append(k, v));
  return new Response(html, { status, headers });
}

export function signOutForm(label = 'Sign out'): string {
  return `<form method="post" action="/logout"><button class="btn secondary" type="submit">${esc(label)}</button></form>`;
}
