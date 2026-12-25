/** The rules of a press while sound is blocked (src/sound.ts), apart from the browser so tests can run them. */

/** Whether a click, key or lifted finger starts blocked sound. On a button, only its click does (Enter and Space click it). */
export function wakes(type: string, key: string | undefined, onButton: boolean): boolean {
  if (type === 'click' || !onButton) return true;
  return type === 'keydown' && key !== 'Enter' && key !== ' ';
}

/** What a press on the sound button leaves it as: pressing it while sound is blocked means "yes, sound". */
export function afterPress(on: boolean, blocked: boolean): boolean {
  return blocked || !on;
}
