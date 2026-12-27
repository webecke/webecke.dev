/**
 * What Pen Pals keeps on the phone: the drawing you're in the middle of, so a reload or a
 * locked phone loses nothing, and which result you've seen last. Both by person and book.
 */
import { parseSketch, type Sketch } from '../../../shared/sketch';

const key = (what: 'draft' | 'seen', user: string, book: string) => `games:penpals:v1:${what}:${user}:${book}`;

export function loadDraft(user: string, book: string, n: number): Sketch {
  try {
    const d = JSON.parse(localStorage.getItem(key('draft', user, book)) ?? 'null') as { n?: number; sketch?: unknown } | null;
    return (d?.n === n && parseSketch(d.sketch)) || [];
  } catch {
    return [];
  }
}

export function saveDraft(user: string, book: string, n: number, sketch: Sketch | null): void {
  try {
    if (sketch?.length) localStorage.setItem(key('draft', user, book), JSON.stringify({ n, sketch }));
    else localStorage.removeItem(key('draft', user, book));
  } catch {
    // No storage, or it's full: the drawing is only on the page.
  }
}

/** The last finished drawing whose result you've looked at. */
export function seenUpTo(user: string, book: string): number {
  try {
    return Number(localStorage.getItem(key('seen', user, book))) || 0;
  } catch {
    return 0;
  }
}
export function markSeen(user: string, book: string, n: number): void {
  try {
    localStorage.setItem(key('seen', user, book), String(n));
  } catch {
    // It shows again next time.
  }
}
