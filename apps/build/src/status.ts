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
  cancelled: 'CANCELLED',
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
  cancelled: 'You called this off.',
};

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
