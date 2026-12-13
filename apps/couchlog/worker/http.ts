/** Small helpers for the API's responses. */

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

export const error = (message: string, status = 400) => json({ error: message }, status);

/** The request body as JSON, or undefined if it isn't JSON. */
export async function readJson(request: Request): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) return undefined;
  const text = await request.text();
  if (text.length > 200_000) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

export const now = () => new Date().toISOString();

/** A short random id: 16 bytes, base64url. */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
