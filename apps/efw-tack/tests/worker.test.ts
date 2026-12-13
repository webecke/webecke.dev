// The Worker through its real entry (webeckeApp), as the gate would reach it.
import { describe, expect, it } from 'vitest';
import worker from '../worker/index';
import type { Env } from '../worker/env';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;
const devUser = JSON.stringify({ id: 'dev:sam@example.com', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] });

const call = (request: Request) =>
  worker.fetch!(request as Request<unknown, IncomingRequestCfProperties>, { ASSETS: assets, WEBECKE_DEV_USER: devUser } as unknown as Env, ctx);

describe('EFW-Tack worker', () => {
  it("turns away anyone the gate didn't sign in", async () => {
    const res = await call(new Request('https://efw-tack.webecke.dev/'));
    expect(res.status).not.toBe(200);
  });

  it('serves the page with its security headers', async () => {
    const res = await call(new Request('http://localhost:8787/'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
