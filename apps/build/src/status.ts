/** How each status reads on screen. */
import type { Status } from '../shared/build';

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
  working: 'The bot is working on it.',
  question: 'The bot asked you something. Reply below.',
  review: 'Look at the screenshots. Ship it when it’s right, or say what to change.',
  shipping: 'You said ship it. The bot merges once every check passes.',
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
