import { describe, expect, it } from 'vitest';
import { afterPress, wakes } from '../src/soundPress';

describe('the party games’ sound button', () => {
  it('turns sound on, not off, while the browser is holding it back', () => {
    expect(afterPress(true, true)).toBe(true);
  });
  it('switches it otherwise', () => {
    expect(afterPress(true, false)).toBe(false);
    expect(afterPress(false, false)).toBe(true);
  });
  it('waits for a button’s click, so the click still finds the sound blocked', () => {
    expect(wakes('pointerup', undefined, true)).toBe(false);
    expect(wakes('keydown', 'Enter', true)).toBe(false);
    expect(wakes('keydown', ' ', true)).toBe(false);
    expect(wakes('click', undefined, true)).toBe(true);
  });
  it('starts on any other tap or key', () => {
    expect(wakes('pointerup', undefined, false)).toBe(true);
    expect(wakes('keydown', 'Enter', false)).toBe(true);
    expect(wakes('keydown', 'ArrowLeft', true)).toBe(true);
  });
});
