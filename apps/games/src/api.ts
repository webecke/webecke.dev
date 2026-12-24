/** Calls to this app's own API (worker/). What waits on the phone to go is src/waiting.ts. */

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * fetch() for /api/*. Games is public, so a 401 just means "not signed in": callers
 * decide whether to offer sign-in, rather than being sent there.
 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
  } catch {
    throw new ApiError('Couldn’t reach the leaderboard. Check your connection.', 0);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(body.error ?? `Something went wrong (${res.status}).`, res.status);
  }
  return (await res.json()) as T;
}
