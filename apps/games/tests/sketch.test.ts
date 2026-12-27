/** Drawings (shared/sketch.ts): paths survive being written and read, and a page can't send one that's broken or too big. */
import { describe, expect, it } from 'vitest';
import { BUCKET, INKS, MAX_FILLS, MAX_PATH_CHARS, MAX_STROKES, SKETCH_SIZE, decodePath, encodePath, hasRoom, isDrawn, parseSketch, thin, type Sketch, type Stroke } from '../shared/sketch';

const dot = (ink = 1, tool = 0): Stroke => [ink, tool, encodePath([5, 5])];

describe('a path', () => {
  it('reads back as it was, corners and long jumps included', () => {
    const p = [0, 0, SKETCH_SIZE, SKETCH_SIZE, 0, SKETCH_SIZE, 1, 999, 500, 500, 500, 500, 515, 484];
    expect(decodePath(encodePath(p))).toEqual(p);
  });
  it('keeps a stray point on the paper', () => {
    expect(decodePath(encodePath([-40, 1200]))).toEqual([0, SKETCH_SIZE]);
  });
  it('is short: a finger’s small steps take a character a number', () => {
    const p = Array.from({ length: 100 }, (_, i) => [100 + i * 6, 100 + i * 5]).flat();
    expect(encodePath(p).length).toBeLessThan(210);
  });
  it('is refused when broken', () => {
    for (const bad of ['', 'A', 'AAA', 'g', '!!', 'gggggggg', encodePath([1000, 1000]) + encodePath([5, 5])]) expect(decodePath(bad)).toBeNull();
  });
});

describe('thinning a line', () => {
  it('keeps the ends and the corners, and drops the rest of a straight line', () => {
    const p = [...Array.from({ length: 50 }, (_, i) => [i * 10, 0]), ...Array.from({ length: 50 }, (_, i) => [490, i * 10])].flat();
    expect(thin(p)).toEqual([0, 0, 490, 0, 490, 490]);
  });
  it('leaves a dot alone', () => expect(thin([3, 4])).toEqual([3, 4]));
});

describe('a drawing from a page', () => {
  it('is taken when it makes sense', () => {
    const s: Sketch = [dot(), [5, BUCKET, encodePath([10, 10])], [0, 2, encodePath([1, 1, 90, 90])]];
    expect(parseSketch(s)).toEqual(s);
    expect(parseSketch([])).toEqual([]);
  });
  it('is refused when it doesn’t', () => {
    const p = encodePath([5, 5]);
    for (const bad of [null, {}, 'x', [1], [[1, 0]], [[INKS.length, 0, p]], [[-1, 0, p]], [[1.5, 0, p]], [[1, BUCKET + 1, p]], [[1, 0, '']], [[1, 0, 7]], [[1, BUCKET, encodePath([1, 1, 2, 2])]]]) expect(parseSketch(bad)).toBeNull();
  });
  it('is refused when it’s too big, just where the pad stops', () => {
    const many = Array.from({ length: MAX_STROKES }, () => dot());
    expect(parseSketch(many)).not.toBeNull();
    expect(hasRoom(many, dot())).toBe(false);
    expect(parseSketch([...many, dot()])).toBeNull();
    const fills = Array.from({ length: MAX_FILLS }, () => dot(1, BUCKET));
    expect(parseSketch(fills)).not.toBeNull();
    expect(hasRoom(fills, dot(1, BUCKET))).toBe(false);
    expect(parseSketch([...fills, dot(1, BUCKET)])).toBeNull();
    const long: Stroke = [1, 0, 'AA'.repeat(MAX_PATH_CHARS / 2)];
    expect(parseSketch([long])).not.toBeNull();
    expect(hasRoom([long], dot())).toBe(false);
    expect(parseSketch([long, dot()])).toBeNull();
  });
  it('isn’t drawn until there’s more than erasing', () => {
    expect(isDrawn([])).toBe(false);
    expect(isDrawn([dot(0)])).toBe(false);
    expect(isDrawn([dot(0), dot(3)])).toBe(true);
    // White shows only over something else.
    const white = INKS.findIndex((c) => c.name === 'White');
    expect(parseSketch([dot(white)])).not.toBeNull();
    expect(isDrawn([dot(white)])).toBe(false);
    expect(isDrawn([dot(3), dot(white)])).toBe(true);
  });
});
