/** Calls to this app's own API (worker/api.ts). */
import { login } from '@webecke/sdk/react';

/**
 * fetch() for /api/*. If the person's sign-in has ended (they signed out elsewhere, or
 * lost access), the gate answers 401: send them through sign-in again.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...init,
    // A form (screenshots attached) gets its own content type, with the boundary.
    headers: init.body instanceof FormData ? init.headers : { 'content-type': 'application/json', ...init.headers },
  });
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
