/** Calls to this app's own API (worker/api.ts) for things that need a connection. */
import { login } from '@webecke/sdk/react';

export class OfflineError extends Error {
  constructor() {
    super("You're offline. Try again when you have signal.");
  }
}

/**
 * fetch() for /api/*. If the person's sign-in has ended, the gate answers 401: send them
 * through sign-in again. (Saved fill-ups and maintenance wait in the outbox meanwhile.)
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
  } catch {
    throw new OfflineError();
  }
  if (res.status === 401) {
    login();
    throw new Error('Signing you in again…');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Something went wrong (${res.status}).`);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
