/** Calls to this app's own API (worker/), and sending what waits on the phone. */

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

/**
 * Sends each thing waiting on this phone (finished runs, results, games) with `send`, in
 * order, and calls `done` for each one finished with: it went, or the server turned it
 * down for good (400) and sending it again won't help. Anything else (signed out,
 * offline) stops, as the rest wouldn't go either; they wait for next time. Returns how
 * many went.
 */
export async function sendWaiting<T>(waiting: Iterable<T>, send: (item: T) => Promise<unknown>, done: (item: T) => void): Promise<number> {
  let sent = 0;
  for (const item of waiting) {
    try {
      await send(item);
      done(item);
      sent++;
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 400)) break;
      done(item);
    }
  }
  return sent;
}
