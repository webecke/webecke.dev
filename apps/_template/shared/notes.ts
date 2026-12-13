/** Types and limits used by both the page (src/) and the Worker (worker/). */
export const MAX_NOTE_LENGTH = 500;

export interface Note {
  id: string;
  body: string;
  createdAt: string;
}
