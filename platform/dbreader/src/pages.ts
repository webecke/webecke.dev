/**
 * The reader's few pages: consent, errors, and what this place is. Plain HTML with one
 * stylesheet (public/style.css): no scripts, no inline styles. Everything that came from a
 * client (its name, its address) is escaped: an attacker can choose it.
 */
import type { ConsentDescription } from '@cloudflare/workers-oauth-provider';

export const SECURITY_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy':
    "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function page(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)} · webecke.dev</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header><span class="brand">webecke.dev</span> <span class="muted">database reader</span></header>
<main>
${body}
</main>
</body>
</html>`;
}

function respond(html: string, status = 200, headers?: Headers): Response {
  const h = new Headers(headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return new Response(html, { status, headers: h });
}

/** "Let Claude read app databases as you?" The form carries only the one-time handle. */
export function consentPage(details: ConsentDescription, handle: string, headers: Headers): Response {
  const name = escapeHtml(details.clientName);
  const who = details.clientDomain
    ? `Published by <strong>${escapeHtml(details.clientDomain)}</strong>.`
    : 'It named itself, so its name isn’t checked.';
  const local = details.redirectIsLoopback
    ? `<p class="warn">This sends access to a program on your computer, such as Claude Code. Continue only if you just started connecting from it.</p>`
    : '';
  return respond(
    page(
      'Connect Claude',
      `<h1>Let ${name} read app databases as you?</h1>
<p>${name} is asking to read the databases of the apps you can open, while you’re signed in to webecke.dev. It can only read: it can’t change anything.</p>
<dl>
<dt>Asking</dt><dd>${name}. ${who}</dd>
<dt>Access goes to</dt><dd><strong>${escapeHtml(details.redirectHost)}</strong></dd>
</dl>
${local}
<p class="muted">Next you’ll sign in at account.webecke.dev, if you aren’t already. Only developers can connect.</p>
<form method="post" action="/authorize">
<input type="hidden" name="handle" value="${escapeHtml(handle)}">
<div class="actions">
<button type="submit" name="decision" value="approve" class="primary">Allow</button>
<button type="submit" name="decision" value="deny">Deny</button>
</div>
</form>`,
    ),
    200,
    headers,
  );
}

export function errorPage(message: string, status = 400): Response {
  return respond(
    page(
      'Couldn’t connect',
      `<h1>Couldn’t connect</h1>
<p>${escapeHtml(message)}</p>
<p class="muted">Start again from Claude: remove the connector’s connection and connect again.</p>`,
    ),
    status,
  );
}

export function homePage(): Response {
  return respond(
    page(
      'Database reader',
      `<h1>Database reader</h1>
<p>A Claude connector for webecke.dev developers. Your Claude can read the databases of the apps you can open, to help debug them. It can’t change anything.</p>
<p>To use it, add a custom connector in Claude with this address:</p>
<p><code>https://db.webecke.dev/mcp</code></p>
<p class="muted">You need to be in the dev group. Ask an admin.</p>`,
    ),
  );
}

export function notFoundPage(): Response {
  return respond(page('Not found', '<h1>Not found</h1><p>There’s nothing here.</p>'), 404);
}
