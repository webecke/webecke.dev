import { afterEach, describe, expect, it, vi } from 'vitest';
import { prefetch } from '../src/usePolling';

describe('prefetch', () => {
  afterEach(() => vi.unstubAllGlobals());

  // The list page's own load returns the array, not { requests }; a prefetch that kept the
  // whole answer crashed the overview on a fresh open.
  it('keeps what the page’s own load would return', async () => {
    const requests = [{ id: 'a' }];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ requests })));
    vi.stubGlobal('fetch', fetchMock);
    let picked: unknown;
    prefetch('test:list', '/api/requests', (body: { requests: unknown[] }) => (picked = body.requests));
    await vi.waitFor(() => expect(picked).toEqual(requests));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
