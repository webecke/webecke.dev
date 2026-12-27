/**
 * A Pen Pals book while people have it open: passes each one's strokes to the other as
 * they're drawn, says who's here, and tells pages when the book changed so they fetch it
 * again. It keeps nothing and knows nothing of the game (the database does). Written
 * against a small interface so tests can run it; object.ts plugs in the Durable Object.
 *
 * Whoever connects has been checked by the Worker (api.ts). A message goes only to the
 * other person's pages, never the sender's.
 */
import { parseLive, type LiveNews } from '../../shared/penpals/game';

export interface LiveSocket {
  userId: string;
  send(message: string): void;
}

export class LiveBook {
  constructor(private readonly sockets: () => LiveSocket[]) {}

  /** Someone opened or closed a page: each page hears whether the other person is here. */
  presence(): void {
    const all = this.sockets();
    for (const s of all) say(s, { t: 'here', them: all.some((o) => o.userId !== s.userId) });
  }

  message(from: LiveSocket, raw: string | ArrayBuffer): void {
    const m = parseLive(raw);
    if (m) this.pass(from, JSON.stringify(m));
  }

  private pass(from: LiveSocket, text: string): void {
    for (const s of this.sockets()) if (s.userId !== from.userId) raw(s, text);
  }

  /** The book changed. Returns who's here, by account id: they need no notification. */
  changed(version: number): string[] {
    const all = this.sockets();
    for (const s of all) say(s, { t: 'changed', version });
    return [...new Set(all.map((s) => s.userId))];
  }
}

const say = (s: LiveSocket, m: LiveNews) => raw(s, JSON.stringify(m));

function raw(s: LiveSocket, text: string): void {
  try {
    s.send(text);
  } catch {
    // The page went away mid-send; it fetches the book when it's back.
  }
}
