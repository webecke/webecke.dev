/** How the party writes things out. No React. */

/** Names as a sentence lists them: "Ben", "Ben and Cat", "Ben, Cat and Dan". Every name, however many. */
export function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
