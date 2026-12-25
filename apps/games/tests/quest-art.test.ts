import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DIE_FACES, PIECE_COLORS } from '../src/games/quest/props';

const dir = join(__dirname, '..', 'src', 'games', 'quest');
const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));

describe("Quest's props", () => {
  it('are drawn in code: shapes only, no image files, nothing from outside', () => {
    expect(files).toContain('art.tsx');
    for (const f of files) {
      const src = readFileSync(join(dir, f), 'utf8');
      expect(src, f).not.toContain('<text');
      expect(src, f).not.toMatch(/https?:\/\//);
      expect(src, f).not.toMatch(/\.(png|jpe?g|webp|gif|svg)['"]/);
    }
  });

  it("and every map's board too", () => {
    const board = join(dir, 'board');
    const boards = readdirSync(board).filter((f) => /\.tsx?$/.test(f));
    expect(boards).toEqual(expect.arrayContaining(['MountainBackdrop.tsx', 'IslesBackdrop.tsx', 'StationBackdrop.tsx']));
    for (const f of boards) {
      const src = readFileSync(join(board, f), 'utf8');
      expect(src, f).not.toContain('<text');
      expect(src, f).not.toMatch(/https?:\/\//);
      expect(src, f).not.toMatch(/\.(png|jpe?g|webp|gif|svg)['"]/);
    }
  });

  it('have eight different team colors', () => {
    expect(PIECE_COLORS).toHaveLength(8);
    expect(new Set(PIECE_COLORS.map((c) => c.hex.toLowerCase())).size).toBe(8);
    expect(new Set(PIECE_COLORS.map((c) => c.name)).size).toBe(8);
  });

  it('roll only the faces each die has', () => {
    expect(DIE_FACES.plain).toEqual([1, 2, 3, 4, 5, 6]);
    expect(DIE_FACES.double).toEqual([1, 2, 3, 4, 5, 6]);
    expect(DIE_FACES.steady).toEqual([1, 2, 3]);
    expect(DIE_FACES.gamble).toEqual([0, 10]);
  });
});
