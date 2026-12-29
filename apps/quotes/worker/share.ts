/**
 * A shared quote's public page: /q/<code>. Anyone with the link can open it, signed in or
 * not (publicPaths in app.json), so it shows that one quote and nothing else about the
 * board or the people on it. Names of people with accounts aren't stored here and can't be
 * looked up for a visitor who isn't signed in, so only typed-in names show.
 *
 * Plain HTML with no JavaScript. The styles are inline, allowed by a one-time nonce,
 * because the app's own files aren't public.
 */
import { isQuoteColor } from '../shared/quotes';
import type { Env } from './env';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; // no 0/O, 1/l/I
const CODE_LENGTH = 10; // 57^10, about 58 bits: far too many to guess
const CODE_PATH = /^\/q\/([A-Za-z0-9]{10})$/;

export function newCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    // Bytes past the last whole multiple are skipped, so every letter is equally likely.
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < 256 - (256 % ALPHABET.length) && code.length < CODE_LENGTH) code += ALPHABET[byte % ALPHABET.length];
    }
  }
  return code;
}

interface SharedRow {
  quote: string;
  saidBy: string;
  color: string;
  saidOn: string | null;
  text: string | null;
  name: string | null;
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const shorten = (s: string, max: number) => {
  const chars = [...s];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : s;
};
const day = (saidOn: string) => new Date(`${saidOn}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

const STYLES = `
*{box-sizing:border-box}
body{margin:0;min-height:100vh;min-height:100svh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.75rem;padding:max(2rem,env(safe-area-inset-top)) max(1.25rem,env(safe-area-inset-right)) max(2rem,env(safe-area-inset-bottom)) max(1.25rem,env(safe-area-inset-left));background:#c4a06a;color:#2a2118;font:1.2rem/1.5 system-ui,sans-serif}
main{position:relative;width:100%;max-width:30rem;padding:2.5rem 1.75rem 1.5rem;border-radius:3px;color:#2a2118;box-shadow:2px 8px 18px rgb(40 22 8/.32)}
main::before{content:"";position:absolute;top:-.5rem;left:50%;width:1.1rem;height:1.1rem;margin-left:-.55rem;border-radius:50%;background:radial-gradient(circle at 32% 30%,#ffb4a8 0 18%,#e53935 42%,#9b1c1c 100%);box-shadow:0 2px 3px rgb(40 10 8/.45)}
.yellow{background:#fff59a}.pink{background:#ffc9de}.mint{background:#c8f5d4}.blue{background:#c5e4ff}.peach{background:#ffd7b0}
h1{margin:0 0 .5rem;font-size:1.4rem}
figure{margin:0 0 1.25rem}
blockquote,p{margin:0;overflow-wrap:anywhere}
blockquote{white-space:pre-wrap}
figcaption{margin-top:.25rem;font-weight:650;overflow-wrap:anywhere}
time{font-size:.9rem;color:#5c5146}
footer{font-size:.95rem}
@media (prefers-color-scheme:dark){body{background:#3a2718;color:#eadcc8}}
`;

function page(status: number, head: string, body: string): Response {
  const nonce = crypto.randomUUID();
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#5c3b24">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32.png">
${head}
<style nonce="${nonce}">${STYLES}</style>
</head>
<body>
${body}
<footer>Quote Board · webecke.dev</footer>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      // So a link that's turned off stops working right away.
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      'content-security-policy': `default-src 'none'; img-src 'self'; style-src 'nonce-${nonce}'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
    },
  });
}

export async function handleShared(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  const url = new URL(request.url);
  const code = url.pathname.match(CODE_PATH)?.[1];
  const rows = code
    ? (
        await env.DB.prepare(
          `select q.quote, q.said_by as saidBy, q.color, q.said_on as saidOn, p.text, people.name
           from share_links s join quotes q on q.id = s.quote_id
           left join quote_parts p on p.quote_id = q.id
           left join people on people.id = p.person_id
           where s.code = ? order by p.position`,
        )
          .bind(code)
          .all<SharedRow>()
      ).results
    : [];
  const first = rows[0];
  if (!first) {
    return page(404, '<title>Quote not found</title>', '<main class="yellow"><h1>This quote isn’t here</h1><p>The link may have been turned off, or part of it is missing.</p></main>');
  }

  // A quote from before parts has only quotes.quote and quotes.said_by.
  const parts = first.text === null ? [{ text: first.quote, name: first.saidBy || null }] : rows.map((r) => ({ text: r.text!, name: r.name }));
  const line = (p: { text: string; name: string | null }) => `“${p.text}”${p.name ? ` — ${p.name}` : ''}`;
  // What a chat app shows under the link.
  const title = escapeHtml(shorten(line(parts[0]!), 200));
  const description = escapeHtml(shorten(parts.slice(1).map(line).join(' '), 300) || 'From the Quote Board');
  const head = `<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Quote Board">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${escapeHtml(url.origin + url.pathname)}">
<meta property="og:image" content="${escapeHtml(url.origin)}/icons/icon-512.png">
<meta name="twitter:card" content="summary">`;
  const figures = parts.map((p) => `<figure><blockquote>${escapeHtml(p.text)}</blockquote>${p.name ? `<figcaption>— ${escapeHtml(p.name)}</figcaption>` : ''}</figure>`).join('\n');
  const when = first.saidOn ? `\n<time datetime="${escapeHtml(first.saidOn)}">${day(first.saidOn)}</time>` : '';
  return page(200, head, `<main class="${isQuoteColor(first.color) ? first.color : 'yellow'}">\n${figures}${when}\n</main>`);
}
