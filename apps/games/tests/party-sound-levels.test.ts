/**
 * The host's Sound sliders (src/party/SoundLevels.tsx, src/party/soundDraft.ts). They once
 * couldn't be dragged with a mouse or a finger: the dialog sat inside HostButtons'
 * `pointer-events-none` row, and a <dialog> inherits pointer-events, so only the arrow keys
 * moved them. Rendered to HTML, no browser.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AUDIO, type AudioLevels } from '../shared/party/online';
import { caughtUp, moved, shown, type Level } from '../src/party/soundDraft';

// The tests' tsconfig has no JSX or DOM, so the component loads by a path tsc doesn't follow.
const PAUSE = '../src/party/Pause';
const { HostButtons } = (await import(/* @vite-ignore */ PAUSE)) as Record<'HostButtons', ComponentType<Record<string, unknown>>>;

const room = (o: Partial<AudioLevels> = {}): AudioLevels => ({ ...DEFAULT_AUDIO, ...o });
const none = new Set<Level>();

describe('what a Sound slider shows', () => {
  it("shows the host's value at once, before the room hears it", () => {
    const d = moved({}, 'master', 42);
    expect(shown(d, room(), 'master')).toBe(42);
    expect(shown(d, room(), 'music')).toBe(DEFAULT_AUDIO.music);
  });

  it("goes back to the room's level once the room has caught up", () => {
    const d = moved({}, 'master', 42);
    expect(caughtUp(d, room({ master: 60 }), none)).toBe(d);
    const after = caughtUp(d, room({ master: 42 }), none);
    expect(after).toEqual({});
    expect(shown(after, room({ master: 42 }), 'master')).toBe(42);
  });

  it('keeps a held slider where the host has it, whatever the room echoes', () => {
    // Dragging 80 → 30: 70 was sent, the thumb went on to 30 and back up to 70 while the
    // room's echo of 70 came in. A later echo (50) mustn't pull the thumb from under the pointer.
    const held = new Set<Level>(['master']);
    let d = moved({}, 'master', 70);
    d = caughtUp(d, room({ master: 70 }), held);
    expect(shown(d, room({ master: 50 }), 'master')).toBe(70);
    // Let go: the last value is sent, and the slider follows the room once it agrees.
    expect(caughtUp(d, room({ master: 50 }), none)).toBe(d);
    expect(caughtUp(d, room({ master: 70 }), none)).toEqual({});
  });

  it('drops only the sliders the room has caught up with', () => {
    const d = moved(moved({}, 'music', 10), 'effects', 90);
    expect(caughtUp(d, room({ music: 10 }), none)).toEqual({ effects: 90 });
  });
});

/** Each element's `pointer-events-*` class in a page of HTML, inherited as CSS does: what the <dialog>'s contents end up with. */
function dialogPointerEvents(html: string): 'auto' | 'none' | undefined {
  const stack: ('auto' | 'none' | undefined)[] = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const [, closing, tag, attrs, selfClosing] = m;
    if (closing) {
      stack.pop();
      continue;
    }
    const cls = /class="([^"]*)"/.exec(attrs)?.[1].split(/\s+/) ?? [];
    const own = cls.includes('pointer-events-none') ? 'none' : cls.includes('pointer-events-auto') ? 'auto' : stack.at(-1);
    if (tag === 'dialog') return own ?? 'auto';
    if (!selfClosing) stack.push(own);
  }
  throw new Error('no <dialog> in the page');
}

describe("the host's Sound dialog", () => {
  const html = renderToStaticMarkup(createElement(HostButtons, { send: () => {}, disabled: false, pause: true, audio: DEFAULT_AUDIO }));

  it('takes the mouse and fingers (not inside a pointer-events-none row)', () => {
    expect(html).toContain('pointer-events-none'); // the row of round buttons, over the game
    expect(dialogPointerEvents(html)).toBe('auto');
  });

  it('has the three sliders', () => {
    for (const k of ['master', 'music', 'effects']) expect(html).toMatch(new RegExp(`<input[^>]*id="party-sound-${k}"[^>]*type="range"`));
  });

  it('would catch the bug it fixes', () => {
    expect(dialogPointerEvents('<div class="fixed pointer-events-none"><button class="pointer-events-auto"></button><dialog><input/></dialog></div>')).toBe('none');
  });
});
