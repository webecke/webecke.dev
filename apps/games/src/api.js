/** Calls to this app's own API (worker/), and sending what waits on the phone. */
export class ApiError extends Error {
    status;
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}
/**
 * fetch() for /api/*. Games is public, so a 401 just means "not signed in": callers
 * decide whether to offer sign-in, rather than being sent there.
 */
export async function api(path, init = {}) {
    let res;
    try {
        res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init.headers } });
    }
    catch {
        throw new ApiError('Couldn’t reach the leaderboard. Check your connection.', 0);
    }
    if (!res.ok) {
        const body = (await res.json().catch(() => ({})));
        throw new ApiError(body.error ?? `Something went wrong (${res.status}).`, res.status);
    }
    return (await res.json());
}
/**
 * Sends each thing waiting on this phone (finished runs, results, games) with `send`, in
 * order, and calls `done` for each one finished with: it went, or the server turned it
 * down for good (400) and sending it again won't help. Anything else (signed out,
 * offline) stops, as the rest wouldn't go either; they wait for next time. Returns how
 * many went.
 */
export async function sendWaiting(waiting, send, done) {
    let sent = 0;
    for (const item of waiting) {
        try {
            await send(item);
            done(item);
            sent++;
        }
        catch (e) {
            if (!(e instanceof ApiError && e.status === 400))
                break;
            done(item);
        }
    }
    return sent;
}
