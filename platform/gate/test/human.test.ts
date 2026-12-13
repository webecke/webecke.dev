import { describe, expect, it, vi } from 'vitest';
import { ALWAYS_PASS_TEST_SECRET, turnstileVerifier, VERIFY_URL } from '../src/human';

function cloudflare(reply: unknown, status = 200) {
  const calls: { url: string; form: Record<string, string> }[] = [];
  const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), form: Object.fromEntries(init!.body as FormData) as Record<string, string> });
    return new Response(JSON.stringify(reply), { status });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

describe('turnstileVerifier', () => {
  it('sends the secret, answer and visitor IP to siteverify', async () => {
    const { fetchImpl, calls } = cloudflare({ success: true, hostname: 'guests.webecke.dev' });
    const result = await turnstileVerifier('real-secret', fetchImpl)('answer', '203.0.113.9');
    expect(result).toEqual({ ok: true, hostname: 'guests.webecke.dev' });
    expect(calls).toEqual([{ url: VERIFY_URL, form: { secret: 'real-secret', response: 'answer', remoteip: '203.0.113.9' } }]);
  });

  it('leaves out a missing IP', async () => {
    const { fetchImpl, calls } = cloudflare({ success: true, hostname: 'h' });
    await turnstileVerifier('s', fetchImpl)('answer', null);
    expect(calls[0]!.form).not.toHaveProperty('remoteip');
  });

  it('a success without a hostname can’t match any app', async () => {
    const { fetchImpl } = cloudflare({ success: true });
    expect(await turnstileVerifier('s', fetchImpl)('a', null)).toEqual({ ok: true, hostname: '' });
  });

  it('the test secret’s answers name no host', async () => {
    const { fetchImpl } = cloudflare({ success: true, hostname: 'example.com' });
    expect(await turnstileVerifier(ALWAYS_PASS_TEST_SECRET, fetchImpl)('a', null)).toEqual({ ok: true, hostname: null });
  });

  it('a wrong or reused answer is the visitor’s failure', async () => {
    for (const code of ['invalid-input-response', 'timeout-or-duplicate']) {
      const { fetchImpl } = cloudflare({ success: false, 'error-codes': [code] });
      expect(await turnstileVerifier('s', fetchImpl)('a', null)).toEqual({ ok: false, unavailable: false, codes: [code] });
    }
  });

  it('a bad secret, Cloudflare’s own error or an HTTP error is ours', async () => {
    for (const reply of [{ success: false, 'error-codes': ['invalid-input-secret'] }, { success: false, 'error-codes': ['internal-error'] }]) {
      const { fetchImpl } = cloudflare(reply);
      expect(await turnstileVerifier('s', fetchImpl)('a', null)).toMatchObject({ ok: false, unavailable: true });
    }
    const { fetchImpl } = cloudflare({}, 500);
    expect(await turnstileVerifier('s', fetchImpl)('a', null)).toEqual({ ok: false, unavailable: true, codes: ['http-500'] });
  });

  it('anything but success: true fails', async () => {
    const { fetchImpl } = cloudflare({ success: 'true', hostname: 'guests.webecke.dev' });
    expect(await turnstileVerifier('s', fetchImpl)('a', null)).toMatchObject({ ok: false });
  });
});
