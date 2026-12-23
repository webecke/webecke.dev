/** Types and limits used by both the page (src/) and the Worker (worker/). */

/**
 * Where a request stands. Whose turn it is lives separately (`botTurn`).
 * - queued: new; the bot hasn't picked it up yet
 * - working: the bot is on it
 * - question: the bot asked something; the builder's turn
 * - review: there's a pull request and screenshots to look at; the builder can Ship it
 * - shipping: the builder said Ship it; the bot merges once every check is green
 * - live: merged and deployed
 * - declined: the bot said no (outside what builders may change, or not reasonable)
 * - cancelled: closed without shipping, by the builder who asked or a webecke admin.
 *   Shown as CLOSED; the bot closes its pull request without merging it.
 */
export const STATUSES = ['queued', 'working', 'question', 'review', 'shipping', 'live', 'declined', 'cancelled'] as const;
export type Status = (typeof STATUSES)[number];

/** Finished: no more messages, no Ship it. */
export const CLOSED_STATUSES: readonly Status[] = ['live', 'declined', 'cancelled'];
/** What the bot may set. Shipping and cancelled come only from people (worker/api.ts). */
export const BOT_STATUSES: readonly Status[] = ['working', 'question', 'review', 'live', 'declined'];

export const isClosed = (s: Status) => CLOSED_STATUSES.includes(s);

/** A request's target: an existing app's slug, or a new app. */
export const NEW_APP = 'new';
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

export const MAX_TITLE = 120;
export const MAX_MESSAGE = 4000;
/** Messages on one request, from both sides. */
export const MAX_MESSAGES = 300;
export const MAX_SCREENSHOT_BYTES = 1_000_000;
/** The bot's screenshots on one request. */
export const MAX_SCREENSHOTS = 40;
/** Screenshots a builder can attach to one message. */
export const MAX_ATTACHMENTS = 4;
/** A builder's screenshots on one request. */
export const MAX_PERSON_SCREENSHOTS = 20;
/** One progress note from the bot: a short sentence about what it's doing now. */
export const MAX_PROGRESS_TEXT = 200;
/** Progress notes on one request. */
export const MAX_PROGRESS = 300;
/** When the bot may post progress: while it's the one working on the request. */
export const PROGRESS_STATUSES: readonly Status[] = ['queued', 'working', 'shipping'];

export interface RequestSummary {
  id: string;
  /** Whose request: an account id. Look names up with usePeople(). */
  userId: string;
  title: string;
  target: string;
  status: Status;
  botTurn: boolean;
  prNumber: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface BuildRequest extends RequestSummary {
  branch: string | null;
  approvedAt: string | null;
  /** Who closed it without shipping (an account id): the asker or an admin. */
  closedBy: string | null;
}

export interface Message {
  id: string;
  author: 'person' | 'bot';
  /**
   * Who wrote a person's message (an account id): the builder who asked, or a webecke
   * admin writing on their request. Null for the bot. Look names up with usePeople().
   */
  userId: string | null;
  body: string;
  createdAt: string;
}

export interface Screenshot {
  id: string;
  /** 'bot' for its pictures of its work; 'person' for the builder's, sent with a message. */
  author: 'person' | 'bot';
  /** The builder's message this was sent with; null for the bot's. */
  messageId: string | null;
  /** Empty for a builder's screenshot: their message says what it shows. */
  caption: string;
  createdAt: string;
}

/** A short line from the bot about what it's doing; doesn't hand the turn back. */
export interface ProgressNote {
  id: string;
  body: string;
  createdAt: string;
}

export interface RequestDetail {
  request: BuildRequest;
  messages: Message[];
  screenshots: Screenshot[];
  progress: ProgressNote[];
  /** The person looking is the one who asked (admins can look at everyone's). */
  mine: boolean;
}

export const REPO = 'webecke/webecke.dev';
export const prUrl = (n: number) => `https://github.com/${REPO}/pull/${n}`;
