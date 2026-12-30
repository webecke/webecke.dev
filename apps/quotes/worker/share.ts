/**
 * A shared quote's public page: /q/<code>. Anyone with the link can open it, signed in or
 * not (publicPaths in app.json), so it shows that one quote and nothing else about the
 * board or the people on it. Names of people with accounts aren't stored here and can't be
 * looked up for a visitor who isn't signed in, so only typed-in names show.
 *
 * /q/<code>.png is the picture chats show for the link, drawn by the browser of whoever
 * shared it (src/picture.ts).
 *
 * Plain HTML with no JavaScript. The styles are inline, allowed by a one-time nonce,
 * because the app's own files aren't public.
 */
import { MAX_PICTURE_BYTES, PICTURE_HEIGHT, PICTURE_WIDTH, isQuoteColor } from '../shared/quotes';
import type { Env } from './env';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; // no 0/O, 1/l/I
const CODE_LENGTH = 10; // 57^10, about 58 bits: far too many to guess
const CODE_PATH = /^\/q\/([A-Za-z0-9]{10})(\.png)?$/;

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

interface SharedQuote {
  parts: { text: string; name: string | null }[];
  color: string;
  saidOn: string | null;
}

/** What the public may see of a shared quote, or null if the link isn't on. */
async function sharedQuote(db: D1Database, code: string): Promise<SharedQuote | null> {
  const { results } = await db
    .prepare(
      `select q.quote, q.said_by as saidBy, q.color, q.said_on as saidOn, p.text, people.name
       from share_links s join quotes q on q.id = s.quote_id
       left join quote_parts p on p.quote_id = q.id
       left join people on people.id = p.person_id
       where s.code = ? order by p.position`,
    )
    .bind(code)
    .all<SharedRow>();
  const first = results[0];
  if (!first) return null;
  // A quote from before parts has only quotes.quote and quotes.said_by.
  const parts = first.text === null ? [{ text: first.quote, name: first.saidBy || null }] : results.map((r) => ({ text: r.text!, name: r.name }));
  return { parts, color: isQuoteColor(first.color) ? first.color : 'yellow', saidOn: first.saidOn };
}

const isCurrent = (picture: { shows: string } | null, quote: SharedQuote) => picture?.shows === JSON.stringify(quote);

/** Does this link have a picture that still matches its quote? */
export async function hasPicture(db: D1Database, code: string): Promise<boolean> {
  const quote = await sharedQuote(db, code);
  return quote !== null && isCurrent(await db.prepare('select shows from share_pictures where code = ?').bind(code).first<{ shows: string }>(), quote);
}

/** Saves a picture; false if it isn't a PNG of the right size, or the link is gone. */
export async function savePicture(db: D1Database, code: string, request: Request): Promise<boolean> {
  if (Number(request.headers.get('content-length')) > MAX_PICTURE_BYTES) return false;
  const png = new Uint8Array(await request.arrayBuffer());
  if (png.length < 33 || png.length > MAX_PICTURE_BYTES) return false;
  // The PNG signature, then the header chunk with its width and height.
  const view = new DataView(png.buffer);
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a || view.getUint32(12) !== 0x49484452) return false;
  if (view.getUint32(16) !== PICTURE_WIDTH || view.getUint32(20) !== PICTURE_HEIGHT) return false;
  const quote = await sharedQuote(db, code);
  if (!quote) return false;
  const { meta } = await db
    .prepare('insert or replace into share_pictures (code, png, shows) select code, ?, ? from share_links where code = ?')
    .bind(png, JSON.stringify(quote), code)
    .run();
  return meta.changes > 0;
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
  const [, code, wantsPicture] = url.pathname.match(CODE_PATH) ?? [];
  const quote = code ? await sharedQuote(env.DB, code) : null;
  if (wantsPicture) {
    const picture = quote && (await env.DB.prepare('select png, shows from share_pictures where code = ?').bind(code).first<{ png: ArrayLike<number>; shows: string }>());
    if (!quote || !picture || !isCurrent(picture, quote)) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
    return new Response(new Uint8Array(picture.png), {
      headers: { 'content-type': 'image/png', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': "default-src 'none'" },
    });
  }
  if (!quote) {
    return page(404, '<title>Quote not found</title>', '<main class="yellow"><h1>This quote isn’t here</h1><p>The link may have been turned off, or part of it is missing.</p></main>');
  }

  const { parts, color, saidOn } = quote;
  const line = (p: { text: string; name: string | null }) => `“${p.text}”${p.name ? ` — ${p.name}` : ''}`;
  const pictured = await hasPicture(env.DB, code!);
  const title = escapeHtml(shorten(line(parts[0]!), 200));
  const description = escapeHtml(shorten(parts.slice(1).map(line).join(' '), 300) || 'From the Quote Board');
  // What a chat app shows under the link. The picture has the words, so the title doesn't repeat them.
  const names = [...new Set(parts.map((p) => p.name))];
  const card = pictured
    ? `<meta property="og:title" content="${escapeHtml(names.includes(null) ? 'A quote for you' : shorten(`Said by ${new Intl.ListFormat('en').format(names as string[])}`, 200))}">
<meta property="og:image" content="${escapeHtml(url.origin)}/q/${code}.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${PICTURE_WIDTH}">
<meta property="og:image:height" content="${PICTURE_HEIGHT}">
<meta property="og:image:alt" content="${escapeHtml(shorten(parts.map(line).join(' '), 400))}">
<meta name="twitter:card" content="summary_large_image">`
    : `<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${escapeHtml(url.origin)}/icons/icon-512.png">
<meta name="twitter:card" content="summary">`;
  const head = `<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Quote Board">
<meta property="og:url" content="${escapeHtml(url.origin + url.pathname)}">
${card}`;
  const figures = parts.map((p) => `<figure><blockquote>${escapeHtml(p.text)}</blockquote>${p.name ? `<figcaption>— ${escapeHtml(p.name)}</figcaption>` : ''}</figure>`).join('\n');
  const when = saidOn ? `\n<time datetime="${escapeHtml(saidOn)}">${day(saidOn)}</time>` : '';
  return page(200, head, `<main class="${color}">\n${figures}${when}\n</main>`);
}
