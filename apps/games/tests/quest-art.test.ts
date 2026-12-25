import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COLOR_IDS, TOKEN_IDS } from '../shared/quest/tokens';
import { DIE_FACES, PIECE_COLORS, colorFor, inkOn } from '../src/games/quest/props';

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

  it("and every map's board and the TV's moments too", () => {
    for (const sub of ['board', 'moments']) {
      const d = join(dir, sub);
      for (const f of readdirSync(d).filter((x) => /\.tsx?$/.test(x))) {
        const src = readFileSync(join(d, f), 'utf8');
        expect(src, f).not.toContain('<text');
        expect(src, f).not.toMatch(/https?:\/\//);
        expect(src, f).not.toMatch(/\.(png|jpe?g|webp|gif|svg)['"]/);
      }
    }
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

  it('have a color for every color the rules know, all different', () => {
    expect(PIECE_COLORS.map((c) => c.id)).toEqual([...COLOR_IDS]);
    expect(new Set(PIECE_COLORS.map((c) => c.hex.toLowerCase())).size).toBe(COLOR_IDS.length);
    expect(new Set(PIECE_COLORS.map((c) => c.name)).size).toBe(COLOR_IDS.length);
    for (const c of PIECE_COLORS) expect(c.hex).toMatch(/^#[0-9A-F]{6}$/i);
    // Name tags in the minigames' fields pick their text the way each color's own ink does.
    for (const c of PIECE_COLORS) expect(inkOn(c.hex) === '#ffffff', c.id).toBe(c.ink === '#ffffff');
    expect(colorFor(null).name).toBe('No color yet');
  });

  it('draw every piece the rules know, each with its own name', () => {
    // tokens.tsx is JSX, which this test can't load, so it reads the file.
    const src = readFileSync(join(dir, 'tokens.tsx'), 'utf8');
    const block = (start: string) => {
      const from = src.indexOf(start);
      expect(from, start).toBeGreaterThan(-1);
      return src.slice(from, src.indexOf('\n};', from));
    };
    const names = block('export const TOKEN_NAMES');
    const draw = block('const DRAW');
    const keys = (b: string, re: RegExp) => [...b.matchAll(re)].map((m) => m[1]!).sort();
    expect(keys(names, /^ {2}(\w+): '/gm)).toEqual([...TOKEN_IDS].sort());
    expect(keys(draw, /^ {2}(\w+): \(/gm)).toEqual([...TOKEN_IDS].sort());
    const labels = [...names.matchAll(/^ {2}\w+: '([^']+)'/gm)].map((m) => m[1]);
    expect(new Set(labels).size).toBe(TOKEN_IDS.length);
  });

  it('roll only the faces each die has', () => {
    expect(DIE_FACES.plain).toEqual([1, 2, 3, 4, 5, 6]);
    expect(DIE_FACES.double).toEqual([1, 2, 3, 4, 5, 6]);
    expect(DIE_FACES.steady).toEqual([1, 2, 3]);
    expect(DIE_FACES.gamble).toEqual([0, 10]);
  });
});
