/** How each status reads on screen. */
import { isClosed, type Status } from '../shared/build';

export const STATUS_LABEL: Record<Status, string> = {
  queued: 'QUEUED',
  working: 'WORKING',
  question: 'NEEDS YOU',
  review: 'READY TO REVIEW',
  shipping: 'SHIPPING',
  live: 'LIVE',
  declined: 'DECLINED',
  cancelled: 'CLOSED',
};

/** What the status means, in a line. */
export const STATUS_HINT: Record<Status, string> = {
  queued: 'Waiting for the bot to pick it up.',
  working: 'The bot is working on it. Its notes in the log say what it’s doing.',
  question: 'The bot asked you something. Reply below.',
  review: 'Look at the screenshots. Ship it when it’s right, or say what to change.',
  shipping: 'You said ship it. The bot merges once every check passes, and posts each step until it’s live.',
  live: 'Merged and deployed.',
  declined: 'The bot can’t make this one. Its last message says why.',
  cancelled: 'Closed without shipping.',
};

/**
 * Who closed a request without shipping, and what came of it, for the request's page.
 * `closer` is their first name, when known; requests closed before this was kept don't
 * say who. A request closed while shipping may have been merged already: the bot then
 * marks it live.
 */
export function closedLine(
  r: { closedBy: string | null; userId: string; approvedAt: string | null },
  viewerId: string | undefined,
  closer: string | undefined,
): string {
  const who = r.closedBy === null ? null : r.closedBy === viewerId ? 'You' : (closer ?? (r.closedBy === r.userId ? 'The builder' : 'An admin'));
  const what = who ? `${who} closed this without shipping.` : 'Closed without shipping.';
  return r.approvedAt
    ? `${what} If the bot had already merged it, this changes to live.`
    : `${what} Nothing from it was merged.`;
}

/** Amber for the ones waiting on the builder; dim for finished. */
export function statusClass(s: Status): string {
  if (s === 'question' || s === 'review') return 'amber';
  if (s === 'declined' || s === 'cancelled') return 'text-muted-foreground';
  if (s === 'live') return 'text-foreground font-bold';
  return 'text-foreground';
}

export function targetLabel(target: string, apps: { slug: string; name: string }[]): string {
  if (target === 'new') return 'new app';
  return apps.find((a) => a.slug === target)?.name.toLowerCase() ?? target;
}

export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

/**
 * Whose move it is, which is what the list sorts by. The status alone can't say: the
 * bot can ask something and hand the turn back while the status still reads WORKING.
 */
export type Turn = 'you' | 'bot' | 'done';
export function turnOf(r: { status: Status; botTurn: boolean }): Turn {
  if (isClosed(r.status)) return 'done';
  return r.botTurn ? 'bot' : 'you';
}

/**
 * One short line on what's happening, for a card or the status panel. `mine` false is an
 * admin looking at someone else's request.
 */
export function turnLine(r: { status: Status; botTurn: boolean }, mine = true): string {
  const turn = turnOf(r);
  if (turn === 'done') return STATUS_HINT[r.status];
  if (turn === 'you') {
    if (!mine) return r.status === 'review' ? 'The builder’s turn: theirs to look over and ship.' : 'The builder’s turn: the bot is waiting on their reply.';
    if (r.status === 'review') return 'Your turn: look it over, then ship it or say what to change.';
    return 'Your turn: the bot is waiting on your reply.';
  }
  if (r.status === 'queued') return 'The bot’s turn: it hasn’t picked this up yet.';
  if (r.status === 'shipping') return 'The bot’s turn: merging once every check passes.';
  return 'The bot’s turn: it’s reading the latest message and working on it.';
}

/** The road a request takes, start to finish. Question is a stop along "working". */
export const TRACK = [
  { status: 'queued', label: 'sent to the bot' },
  { status: 'working', label: 'bot is building' },
  { status: 'review', label: 'you look it over' },
  { status: 'shipping', label: 'shipping' },
  { status: 'live', label: 'live' },
] as const satisfies readonly { status: Status; label: string }[];

/** Where a status sits on the track, or null for one that left it (declined, cancelled). */
export function trackIndex(s: Status): number | null {
  if (s === 'question') return 1;
  const i = TRACK.findIndex((t) => t.status === s);
  return i < 0 ? null : i;
}

/** Whether the bot is busy on it now, so the page shows it working. */
export const botActive = (s: Status, botTurn: boolean) => !isClosed(s) && (botTurn || s === 'working' || s === 'shipping');
