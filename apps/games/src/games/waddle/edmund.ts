/**
 * The Edmund rule: anyone whose first name is Edmund gets a button on every Waddles round
 * that puts an asterisk on each square where the answer's penguins go. Using it counts as
 * a hint, so that round gets no time on the leader birds.
 */

/** Whether a signed-in person's first name is Edmund (any case). */
export function goesByEdmund(name: string | null | undefined): boolean {
  return (name ?? '').trim().split(/\s+/)[0]?.toLowerCase() === 'edmund';
}
