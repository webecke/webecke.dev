/**
 * What Kangaroo Court keeps on the phone, under `games:court:v1:`: this phone's own
 * made-up id (`guest`), so someone not signed in is the same player after a reconnect;
 * the name they last played under (`name`); and the last game this phone was in
 * (`last`, for a day), for the front page's "Back to court".
 */
const PREFIX = 'games:court:v1:';
const DAY = 24 * 60 * 60 * 1000;

function read(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, value);
  } catch {
    // Private browsing: it just won't be remembered.
  }
}

/** This phone's id for playing without signing in. */
export function guestId(): string {
  const old = read('guest');
  if (old && /^[a-zA-Z0-9]{16,40}$/.test(old)) return old;
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const id = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => alphabet[b % alphabet.length]).join('');
  write('guest', id);
  return id;
}

export const savedName = () => read('name') ?? '';
export const saveName = (name: string) => write('name', name);

export function lastGame(): string | null {
  try {
    const v = JSON.parse(read('last') ?? 'null') as { code?: unknown; at?: unknown } | null;
    return v && typeof v.code === 'string' && typeof v.at === 'number' && Date.now() - v.at < DAY ? v.code : null;
  } catch {
    return null;
  }
}
export const saveLastGame = (code: string) => write('last', JSON.stringify({ code, at: Date.now() }));
export const forgetLastGame = (code: string) => {
  if (lastGame() === code) write('last', null);
};
