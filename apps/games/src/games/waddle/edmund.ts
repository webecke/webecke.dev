/**
 * Supers Penguin: anyone whose first name is Edmund gets a button on every Waddles round
 * that puts an asterisk on each square where the answer's penguins go. A round it's used
 * in counts like a super penguin run: it gets a time, marked Supers Penguin on the boards.
 */

/** Whether a signed-in person's first name is Edmund (any case). */
export function goesByEdmund(name: string | null | undefined): boolean {
  return (name ?? '').trim().split(/\s+/)[0]?.toLowerCase() === 'edmund';
}
