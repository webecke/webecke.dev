/**
 * Calls to Chess's API (worker/chess.ts). Unlike the rest of Games (src/api.ts), a 401
 * here comes from someone trying to play, so it sends them to sign in and back.
 */
import { login } from '@webecke/sdk/react';
/** An error from the API, with whatever else it sent (a 409 on a move sends the latest game). */
export class ApiError extends Error {
    status;
    body;
    constructor(message, status, body) {
        super(message);
        this.status = status;
        this.body = body;
    }
}
/**
 * fetch() for /api/chess/*. A 401 means the person needs to sign in (to play, or again because
 * their sign-in ended): send them through sign-in and back to this page.
 */
export async function api(path, init = {}) {
    const res = await fetch(path, {
        ...init,
        headers: { 'content-type': 'application/json', ...init.headers },
    });
    if (res.status === 401) {
        login();
        throw new ApiError('Signing you in…', 401, {});
    }
    if (!res.ok) {
        const body = (await res.json().catch(() => ({})));
        throw new ApiError(typeof body.error === 'string' ? body.error : `Something went wrong (${res.status}).`, res.status, body);
    }
    return (res.status === 204 ? undefined : await res.json());
}
export const postJson = (path, body = {}) => api(path, { method: 'POST', body: JSON.stringify(body) });
