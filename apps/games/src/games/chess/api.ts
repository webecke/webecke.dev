/**
 * Calls to Chess's API (worker/chess.ts). Unlike the rest of Games (src/api.ts), a 401
 * here comes from someone trying to play, so it sends them to sign in and back.
 */
import { login } from '@webecke/sdk/react';

/** An error from the API, with whatever else it sent (a 409 on a move sends the latest game). */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly body: Record<string, unknown>) {
    super(message);
  }
}

/**
 * fetch() for /api/chess/*. A 401 means the person needs to sign in (to play, or again because
 * their sign-in ended): send them through sign-in and back to this page.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
  if (res.status === 401) {
    login();
    throw new ApiError('Signing you in…', 401, {});
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ApiError(typeof body.error === 'string' ? body.error : `Something went wrong (${res.status}).`, res.status, body);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export const postJson = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body: JSON.stringify(body) });
