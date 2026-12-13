/** Calls to this app's own API (worker/api.ts). */
import { login } from '@webecke/sdk/react';

/** An error answer from the API, with its body (e.g. `existing` on a duplicate show). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: Record<string, unknown>,
  ) {
    super(message);
  }
}

/**
 * fetch() for /api/*. If the person's sign-in has ended (they signed out elsewhere),
 * the API answers 401: send them through sign-in again.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { 'content-type': 'application/json', ...init.headers },
    });
  } catch {
    throw new ApiError("Couldn't reach Couch Log. Check your connection and try again.", 0, {});
  }
  if (res.status === 401) {
    login();
    throw new ApiError('Signing you in again…', 401, {});
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    throw new ApiError(typeof body.error === 'string' ? body.error : `Something went wrong (${res.status}).`, res.status, body);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
