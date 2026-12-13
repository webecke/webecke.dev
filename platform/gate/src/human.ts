/**
 * The human check: asks Cloudflare Turnstile whether the answer a browser sent is
 * genuine. The gate runs it before a write to one of an app's `humanCheck` paths
 * reaches the app. See docs/platform-spec.md ("Human check").
 */

export const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/** Cloudflare's published test secret that accepts every answer. Its answers name no real host. */
export const ALWAYS_PASS_TEST_SECRET = '1x0000000000000000000000000000000AA';

/** Turnstile answers are at most this long. */
export const MAX_ANSWER_LENGTH = 2048;

const TIMEOUT_MS = 5000;

export type HumanResult =
  /** `hostname` is the page the check ran on (null for the test secret, which doesn't say). */
  | { ok: true; hostname: string | null }
  /** `unavailable`: our side or Cloudflare's is broken, not the visitor's answer. */
  | { ok: false; unavailable: boolean; codes: string[] };

export type HumanVerifier = (answer: string, ip: string | null) => Promise<HumanResult>;

export function turnstileVerifier(
  secret: string,
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): HumanVerifier {
  return async (answer, ip) => {
    const body = new FormData();
    body.append('secret', secret);
    body.append('response', answer);
    if (ip) body.append('remoteip', ip);
    // Throws on a network error or timeout; the gate treats that as unavailable.
    const res = await fetchImpl(VERIFY_URL, { method: 'POST', body, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return { ok: false, unavailable: true, codes: [`http-${res.status}`] };
    const data = (await res.json()) as { success?: unknown; hostname?: unknown; 'error-codes'?: unknown };
    if (data.success === true) {
      if (secret === ALWAYS_PASS_TEST_SECRET) return { ok: true, hostname: null };
      return { ok: true, hostname: typeof data.hostname === 'string' ? data.hostname : '' };
    }
    const codes = Array.isArray(data['error-codes']) ? data['error-codes'].map(String) : [];
    // A bad secret or Cloudflare's own error is ours to fix, not the visitor's.
    const unavailable = codes.some((c) => c === 'internal-error' || c.includes('secret'));
    return { ok: false, unavailable, codes };
  };
}
