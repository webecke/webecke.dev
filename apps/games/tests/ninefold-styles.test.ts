/** Sudoku's board is drawn by its CSS: a class with no style leaves numbers with no grid. */
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const src = fileURLToPath(new URL('../src/', import.meta.url).href);
const css = String(readFileSync(`${src}styles.css`));

it('styles every class Sudoku uses, and its theme', () => {
  const dir = `${src}games/ninefold/`;
  const code = readdirSync(dir).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(dir + f, 'utf8')).join('\n');
  // Not ids (nf-cell-12), CSS variables (--nf-gold) or the number pad's bare hook.
  const used = new Set([...code.matchAll(/(?<![-\w])nf-[a-z]+(?:-[a-z]+)*(?![-\w])/g)].map((m) => m[0]).filter((c) => c !== 'nf-pad'));
  expect(used).toContain('nf-board');
  expect([...used].filter((c) => !new RegExp(`\\.${c}(?![-\\w])`).test(css))).toEqual([]);
  expect(css).toContain(":root[data-theme='ninefold']");
});
