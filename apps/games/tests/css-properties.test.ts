/**
 * `@property` applies to the whole app, not one game: registering a short name like `--n`
 * resets it in every other game that uses it (Sudoku's and Wordwood's grids did, and their
 * letters came out 10,000px tall). So a registered name starts with its game: `--quest-n`.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const css = String(readFileSync(fileURLToPath(new URL('../src/styles.css', import.meta.url).href)));

it('registers only CSS variables named for their game', () => {
  const names = [...css.matchAll(/@property\s+(--[\w-]+)/g)].map((m) => m[1]!);
  expect(names.filter((n) => !/^--[a-z0-9]{2,}-[\w-]+$/.test(n))).toEqual([]);
});
