// The Worker through its real entry (webeckeApp), as the gate would reach it.
import { describe, expect, it } from 'vitest';
import worker from '../worker/index';
import type { Env } from '../worker/env';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;
const devUser = JSON.stringify({ id: 'dev:sam@example.com', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] });

const call = (request: Request, user = devUser) =>
  worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, { ASSETS: assets, WEBECKE_DEV_USER: user } as unknown as Env, ctx);

describe('Tack worker', () => {
  it('is public: lets in someone who isn\'t signed in', async () => {
    const res = await call(new Request('https://tack.webecke.dev/'), 'anonymous');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('serves the page with its security headers', async () => {
    const res = await call(new Request('http://localhost:8787/'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
