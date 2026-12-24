/**
 * Sending notifications, from an app's Worker.
 *
 *   import { notify } from '@webecke/sdk/notify';
 *
 *   const { sent } = await notify(env, {
 *     to: [personId],          // or 'all': everyone who turned them on for this app
 *     title: 'New recipe',
 *     body: 'Mom added Lemon Bars',
 *     path: '/recipes/42',     // the page a tap opens
 *   });
 *
 * Only people who turned notifications on for this app (with `usePush()` in the
 * browser), and who can still open it, get them. The app needs `"notify": true` in
 * app.json; the deploy then gives its Worker the `WEBECKE_NOTIFY` binding.
 */
import { safeReturnPath } from './access';
import {
  NOTIFY_MAX_BODY,
  NOTIFY_MAX_PATH,
  NOTIFY_MAX_TAG,
  NOTIFY_MAX_TITLE,
  NOTIFY_MAX_TO,
  RESERVED_PATH_PREFIX,
  type PushDeviceKind,
} from './types';

export interface NotifyMessage {
  /** People's ids, or 'all': everyone who turned notifications on for this app. */
  to: readonly string[] | 'all';
  /** Required; at most 80 characters, one line. */
  title: string;
  /** At most 300 characters. Line breaks are fine. */
  body?: string;
  /** The page a tap opens, on this app. Default '/'. */
  path?: string;
  /** A notification with the same tag replaces the earlier one. Letters, digits and . _ : - */
  tag?: string;
}

/** A message that passed `checkMessage()`: what goes to the Notify Worker. */
export interface CheckedMessage {
  to: string[] | 'all';
  title: string;
  body?: string;
  path: string;
  tag?: string;
}

export type SendResult =
  | { ok: true; sent: number }
  | { ok: false; error: 'bad_request' | 'rate_limited' | 'unavailable' };

/**
 * The `WEBECKE_NOTIFY` binding: the Notify Worker's `AppNotify` entrypoint, which knows
 * which app is calling from the binding the deploy wrote (never from the message).
 */
export interface NotifyBinding {
  send(message: CheckedMessage): Promise<SendResult>;
}

export interface NotifyEnv {
  WEBECKE_NOTIFY?: NotifyBinding;
  /** Local dev: with no binding, notify() logs instead of sending. */
  WEBECKE_DEV_USER?: string;
}

export type NotifyErrorCode = 'bad_request' | 'rate_limited' | 'unavailable' | 'not_set_up';

/**
 * Why a notification wasn't sent:
 * - `bad_request`: the message breaks a rule (the message says which); nothing was sent.
 * - `rate_limited`: this app sent too many this minute.
 * - `unavailable`: the platform couldn't send right now.
 * - `not_set_up`: the app has no `"notify": true` in app.json.
 */
export class NotifyError extends Error {
  constructor(
    readonly code: NotifyErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'NotifyError';
  }
}

/** Control characters, private-use ones and invisible formatting (emoji joiners are fine), as for profile names. */
const BAD_CHARS = /[\p{Cc}\p{Co}\u2028\u2029]|(?![\u200C\u200D])\p{Cf}/u;
const TAG_RE = /^[A-Za-z0-9._:-]+$/;
const length = (s: string) => [...s].length;

/**
 * Checks a message and returns it cleaned up, or the problems with it. `notify()` uses
 * it before sending, and the Notify Worker again on receipt, so both apply the same rules.
 * `to` here is one batch: at most 50 ids.
 */
export function checkMessage(message: unknown): { ok: true; message: CheckedMessage } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  if (!message || typeof message !== 'object') return { ok: false, problems: ['the message must be an object'] };
  const { to, title, body, path, tag } = message as Record<string, unknown>;

  let people: string[] | 'all' = [];
  if (to === 'all') people = 'all';
  else if (!Array.isArray(to) || !to.every((id) => typeof id === 'string' && id !== '' && id.length <= 200)) {
    problems.push('"to" must be a list of people\'s ids, or "all"');
  } else {
    people = [...new Set(to as string[])];
    if (people.length > NOTIFY_MAX_TO) problems.push(`"to" can have at most ${NOTIFY_MAX_TO} ids at a time`);
  }

  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  if (typeof title !== 'string' || cleanTitle === '') problems.push('"title" is required');
  else if (length(cleanTitle) > NOTIFY_MAX_TITLE) problems.push(`"title" can be at most ${NOTIFY_MAX_TITLE} characters`);
  else if (BAD_CHARS.test(cleanTitle)) problems.push('"title" can\'t have line breaks, control or invisible characters');

  let cleanBody: string | undefined;
  if (body !== undefined) {
    if (typeof body !== 'string') problems.push('"body" must be text');
    else {
      cleanBody = body.replace(/\r\n?/g, '\n').trim();
      if (length(cleanBody) > NOTIFY_MAX_BODY) problems.push(`"body" can be at most ${NOTIFY_MAX_BODY} characters`);
      else if (BAD_CHARS.test(cleanBody.replace(/\n/g, ' '))) problems.push('"body" can\'t have control or invisible characters');
      if (cleanBody === '') cleanBody = undefined;
    }
  }

  let cleanPath = '/';
  if (path !== undefined) {
    const safe = typeof path === 'string' ? safeReturnPath(path) : '/';
    if (typeof path !== 'string' || path.length > NOTIFY_MAX_PATH || (safe === '/' && path !== '/')) {
      problems.push('"path" must be a path on this app, starting with "/"');
    } else if (safe.startsWith(RESERVED_PATH_PREFIX)) {
      problems.push(`"path" can't be under ${RESERVED_PATH_PREFIX}`);
    } else cleanPath = safe;
  }

  if (tag !== undefined && (typeof tag !== 'string' || !TAG_RE.test(tag) || tag.length > NOTIFY_MAX_TAG)) {
    problems.push(`"tag" must be 1–${NOTIFY_MAX_TAG} letters, digits, ".", "_", ":" or "-"`);
  }

  if (problems.length) return { ok: false, problems };
  return {
    ok: true,
    message: {
      to: people,
      title: cleanTitle,
      ...(cleanBody !== undefined ? { body: cleanBody } : {}),
      path: cleanPath,
      ...(tag !== undefined ? { tag: tag as string } : {}),
    },
  };
}

/** The Declarative Web Push message for a checked message: what Safari shows by itself, and the SDK's service worker shows elsewhere. */
export interface PushPayload {
  web_push: 8030;
  notification: { title: string; body?: string; navigate: string; tag?: string };
}

/** Builds the push message for an app at `appOrigin` (e.g. "https://recipes.webecke.dev"). Used by the Notify Worker. */
export function pushPayload(message: CheckedMessage, appOrigin: string): PushPayload {
  const origin = new URL(appOrigin).origin;
  return {
    web_push: 8030,
    notification: {
      title: message.title,
      ...(message.body !== undefined ? { body: message.body } : {}),
      navigate: new URL(message.path, origin).href,
      ...(message.tag !== undefined ? { tag: message.tag } : {}),
    },
  };
}

/**
 * Send a notification to people who turned them on for this app. Resolves to the number
 * of devices it went to; it doesn't say who has notifications on. Throws `NotifyError`.
 * A list of more than 50 people goes in batches; if one fails, earlier ones were sent.
 */
export async function notify(env: NotifyEnv, message: NotifyMessage): Promise<{ sent: number }> {
  const all = message?.to === 'all';
  const ids = all ? [] : Array.isArray(message?.to) ? [...new Set(message.to)] : null;
  const batches: (string[] | 'all')[] = [];
  if (all) batches.push('all');
  else if (ids) for (let i = 0; i < ids.length; i += NOTIFY_MAX_TO) batches.push(ids.slice(i, i + NOTIFY_MAX_TO));

  // Check everything before sending anything.
  const checked: CheckedMessage[] = [];
  // An empty list still has its title and the rest checked, so mistakes show up early.
  for (const to of ids === null ? [message?.to as never] : batches.length ? batches : [[]]) {
    const result = checkMessage({ ...message, to });
    if (!result.ok) throw new NotifyError('bad_request', `notify: ${result.problems.join('; ')}`);
    checked.push(result.message);
  }
  if (!batches.length) return { sent: 0 }; // nobody to send to

  const binding = env.WEBECKE_NOTIFY;
  if (!binding) {
    if (env.WEBECKE_DEV_USER !== undefined) {
      const first = checked[0];
      const to = first.to === 'all' ? 'everyone with notifications on' : checked.flatMap((m) => m.to as string[]).join(', ');
      console.log(`[webecke notify] to ${to}: ${first.title}${first.body ? ` — ${first.body}` : ''} (${first.path}). Not sent: local dev.`);
      return { sent: 0 };
    }
    throw new NotifyError('not_set_up', 'notify: this app can\'t send notifications. Add "notify": true to its app.json.');
  }

  let sent = 0;
  for (const batch of checked) {
    let result: SendResult;
    try {
      result = await binding.send(batch);
    } catch (err) {
      throw new NotifyError('unavailable', `notify: couldn't reach the notification service (${err instanceof Error ? err.message : String(err)})`);
    }
    if (!result || typeof result !== 'object') throw new NotifyError('unavailable', 'notify: no answer from the notification service');
    if (!result.ok) {
      const code = result.error === 'bad_request' || result.error === 'rate_limited' ? result.error : 'unavailable';
      throw new NotifyError(code, code === 'rate_limited' ? 'notify: this app sent too many notifications this minute' : `notify: ${code}`);
    }
    sent += typeof result.sent === 'number' && result.sent > 0 ? result.sent : 0;
  }
  return { sent };
}

export interface FakeNotify extends NotifyBinding {
  /** Every message sent, in order (one per batch). */
  messages: CheckedMessage[];
}

/**
 * A stand-in `WEBECKE_NOTIFY` binding for tests: records what was sent. By default each
 * listed person has one device ('all' reaches none); pass `answer` to say otherwise, or
 * to make it fail.
 *
 *   const env = { ...testEnv, WEBECKE_NOTIFY: fakeNotify() };
 *   expect(env.WEBECKE_NOTIFY.messages).toEqual([...]);
 */
export function fakeNotify(answer?: (message: CheckedMessage) => SendResult): FakeNotify {
  const messages: CheckedMessage[] = [];
  return {
    messages,
    async send(message) {
      const result = checkMessage(message);
      if (!result.ok) return { ok: false, error: 'bad_request' };
      messages.push(result.message);
      if (answer) return answer(result.message);
      return { ok: true, sent: result.message.to === 'all' ? 0 : result.message.to.length };
    },
  };
}

// ---------- push services ----------

/** Longest push endpoint Account keeps. */
export const MAX_PUSH_ENDPOINT = 2048;

/**
 * The push services browsers use. Notify POSTs to whatever is stored, so nothing else
 * may be: no using notifications to reach other URLs.
 */
export function pushServiceKind(endpoint: unknown): PushDeviceKind | null {
  if (typeof endpoint !== 'string' || endpoint.length > MAX_PUSH_ENDPOINT) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname;
  if (host === 'web.push.apple.com') return 'apple';
  if (host === 'fcm.googleapis.com') return 'chrome';
  if (host === 'updates.push.services.mozilla.com') return 'firefox';
  // Edge on Windows: <region>.notify.windows.com (Edge elsewhere uses Google's).
  if (/^[a-z0-9-]+\.notify\.windows\.com$/.test(host)) return 'edge';
  return null;
}
