/**
 * Reads databases through Cloudflare's D1 API with a token that has only "D1 Read": the
 * first lock against writes (Cloudflare refuses them for read-only tokens). The reader has
 * no D1 bindings, so nothing it runs could write even if the SQL check missed something.
 */

const API = 'https://api.cloudflare.com/client/v4';

export type SqlParam = string | number | null;

export interface QueryResult {
  rows: Record<string, unknown>[];
  /** Milliseconds D1 spent, when it says. */
  durationMs?: number;
}

export class D1Error extends Error {}

interface ApiEnvelope<T> {
  success?: boolean;
  errors?: { code?: number; message?: string }[];
  result?: T;
  result_info?: { page?: number; total_pages?: number; count?: number; total_count?: number };
}

export class D1Reader {
  /** Database name → id. Ids don't change, so they're kept for the isolate's life. */
  private ids = new Map<string, string>();

  constructor(
    private readonly accountId: string,
    private readonly token: string,
    private readonly fetchFn: typeof fetch = (input, init) => fetch(input, init),
  ) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<ApiEnvelope<T>> {
    const res = await this.fetchFn(`${API}/accounts/${encodeURIComponent(this.accountId)}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
    });
    let body: ApiEnvelope<T>;
    try {
      body = (await res.json()) as ApiEnvelope<T>;
    } catch {
      throw new D1Error(`Cloudflare's D1 API answered ${res.status}.`);
    }
    if (!res.ok || body.success === false) {
      const msg = (body.errors ?? []).map((e) => e.message).filter(Boolean).join('; ');
      throw new D1Error(msg || `Cloudflare's D1 API answered ${res.status}.`);
    }
    return body;
  }

  /** The id of the database with exactly this name, or null if there's none. */
  async databaseId(name: string): Promise<string | null> {
    const known = this.ids.get(name);
    if (known) return known;
    for (let page = 1; page <= 20; page++) {
      const q = new URLSearchParams({ name, page: String(page), per_page: '100' });
      const body = await this.call<{ uuid: string; name: string }[]>(`/d1/database?${q}`);
      const list = body.result ?? [];
      const hit = list.find((db) => db.name === name);
      if (hit) {
        this.ids.set(name, hit.uuid);
        return hit.uuid;
      }
      const total = body.result_info?.total_pages;
      if (list.length < 100 || (total !== undefined && page >= total)) break;
    }
    return null;
  }

  async query(databaseId: string, sql: string, params: SqlParam[] = []): Promise<QueryResult> {
    const body = await this.call<{ results?: Record<string, unknown>[]; success?: boolean; meta?: { duration?: number } }[]>(
      `/d1/database/${encodeURIComponent(databaseId)}/query`,
      { method: 'POST', body: JSON.stringify({ sql, params }) },
    );
    const first = body.result?.[0];
    return { rows: first?.results ?? [], durationMs: first?.meta?.duration };
  }
}
