/**
 * What the party games' sounds share (Webecke Quest, Tuned In, Rang Riot, Mafia, and the
 * music, src/music/): the page's one AudioContext, its mix, and the sound button's switch.
 *
 * **The mix.** Everything plays through one graph: a music bus and an effects bus, both
 * into the page's volume, into the speakers. A sound effect goes to `effectsOut(a)`, the
 * music to `musicOut()`. In a party room (`useRoomSound`) the host's levels set the three
 * gains (src/soundLevels.ts has the sums), and they glide to a new level over about a tenth
 * of a second, so a slider moving doesn't click. Outside one, everything's at full.
 *
 * **The switch.** Each game keeps its own sound on or off on the phone (`useSoundButton`,
 * under its own key). On a party room's TV there's one switch for the whole screen, the
 * TV's own mute (`games:party:v1:tv-sound`): every game's Sound button there is it, so
 * muting one TV mutes its music and effects, and nothing on another TV. It stays muted
 * after a reload.
 *
 * Browsers keep a page silent until someone has clicked or pressed a key on it. Until then
 * the sound is `blocked`, and the first click or key anywhere starts it. A press on a
 * button waits for its click (`wakes`): woken any sooner, the sound button's own click
 * would find the sound already on, and turn it off. Safari needs the most care: the
 * context, its states and what a press does are src/soundEngine.ts, and `?sounddebug` on a
 * party TV shows what the browser reports (src/components/SoundDebug.tsx).
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import type { AudioLevels } from '../shared/party/online';
import { SoundEngine, type ContextLike } from './soundEngine';
import { FULL, busGains, finalLevel } from './soundLevels';
import { PRESS_EVENTS, afterPress, wakes } from './soundPress';

/** The TV's own mute, on this device. */
const TV_KEY = 'games:party:v1:tv-sound';

type WebkitWindow = { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
type SessionNavigator = { audioSession?: { type: string } };

/** AudioContext, or webkitAudioContext in old Safari; undefined where there's neither. */
export function audioContextClass(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as WebkitWindow;
  return w.AudioContext ?? w.webkitAudioContext;
}

/** The page's one AudioContext and its mix. */
export const engine = new SoundEngine<AudioContext & ContextLike>({
  make: () => {
    const C = audioContextClass();
    return C ? (new C() as AudioContext & ContextLike) : null;
  },
  session: () => (typeof navigator === 'undefined' ? undefined : (navigator as unknown as SessionNavigator).audioSession),
  now: () => Date.now(),
});

/** The party room this page is in: a TV or a phone, and the host's levels. Null outside one. */
let room: { tv: boolean; levels: AudioLevels } | null = null;

const listeners = new Set<() => void>();
const changed = () => {
  for (const fn of [...listeners]) fn();
};
function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', fn);
  };
}

function read(key: string, byDefault: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? byDefault : v !== 'off';
  } catch {
    return byDefault;
  }
}

function write(key: string, on: boolean) {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // Private mode: it just won't be remembered.
  }
}

const tvMuted = () => !!room?.tv && !read(TV_KEY, true);

/** The page's AudioContext and its mix, made the first time it's asked for. Null where there's none. */
export function audioContext(): AudioContext | null {
  return engine.context();
}

/** Sets the mix's gains to the levels now: gliding there, or at once. */
function settle(glide = true) {
  engine.setGains(busGains(room?.levels ?? FULL, tvMuted()), glide);
}

/** The context to play into, or null while the browser holds sound back: notes put into a stopped one all go off together when it starts. */
export function playing(): AudioContext | null {
  return engine.live();
}

/** Where a sound effect plays into: the effects bus (the room's effects level, the volume, the TV's mute). */
export function effectsOut(a: BaseAudioContext): AudioNode {
  return a === engine.ctx && engine.mix ? (engine.mix.effects as GainNode) : a.destination;
}

/** Where music plays into: the music bus. Null where there's no Web Audio. */
export function musicOut(): { a: AudioContext; out: AudioNode } | null {
  const a = engine.context();
  return a && engine.mix ? { a, out: engine.mix.music as GainNode } : null;
}

/** How loud an effect plays here, all told (0 to 1): for sound that can't go through the mix, like a spoken voice. */
export function effectsLevel(): number {
  return finalLevel(room?.levels ?? FULL, tvMuted(), 'effects');
}

/**
 * This page is a party room's: a TV or a phone, at the host's levels (null until the room
 * says). Set while rendering, so the screens under it, rendering for the first time,
 * already read the TV's switch; the mix follows in an effect. Back to full when it closes.
 */
export function useRoomSound(tv: boolean, levels: AudioLevels | null | undefined): void {
  const l = levels ?? FULL;
  room = { tv, levels: l };
  useEffect(() => {
    room = { tv, levels: { master: l.master, music: l.music, effects: l.effects } };
    settle();
    changed();
  }, [tv, l.master, l.music, l.effects]);
  useEffect(
    () => () => {
      room = null;
      settle();
      changed();
    },
    [],
  );
}

/** Whether this page is a party room's TV (its Sound buttons are the TV's mute). */
export const onPartyTv = (): boolean => !!room?.tv;

/** Whether a game's sound is on here: on a party room's TV, the TV's own switch; elsewhere the game's (kept under `key`). */
export function soundOn(key: string, byDefault = true): boolean {
  return room?.tv ? read(TV_KEY, true) : read(key, byDefault);
}

/** Turns a game's sound on or off here (on a party room's TV, the TV's own switch). */
export function setSoundOn(key: string, on: boolean): void {
  write(room?.tv ? TV_KEY : key, on);
  settle();
  changed();
}

/** A game's sound switch for React: whether it's on here, and a way to switch it. */
export function useSoundOn(key: string, byDefault = true): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    subscribe,
    () => soundOn(key, byDefault),
    () => byDefault,
  );
  const set = useCallback((next: boolean) => setSoundOn(key, next), [key]);
  return [on, set];
}

/** How many sound switches on the page are on: while any is, presses, focus and the clock are watched (`watch`). */
let wanting = 0;
let unwatch: (() => void) | null = null;

/** In a press: start sound, there and then (Safari lets only a press start it). */
function onPress(e: Event) {
  const onButton = e.target instanceof Element && !!e.target.closest('button, a');
  if (wakes(e.type, (e as KeyboardEvent).key, onButton)) void engine.unlock(e.type);
}

/** Back to the page (shown again, or focus back from another app): sound comes back by itself if the browser lets it. */
function onBack() {
  if (document.visibilityState === 'visible') engine.wake();
  else engine.hidden();
}

function watch(): () => void {
  // Capture: before the button's own handler, and whatever it does with the event.
  for (const type of PRESS_EVENTS) window.addEventListener(type, onPress, true);
  document.addEventListener('visibilitychange', onBack);
  window.addEventListener('focus', onBack);
  window.addEventListener('pageshow', onBack);
  const clock = setInterval(() => {
    if (document.visibilityState === 'visible') engine.tick();
  }, 1000);
  return () => {
    for (const type of PRESS_EVENTS) window.removeEventListener(type, onPress, true);
    document.removeEventListener('visibilitychange', onBack);
    window.removeEventListener('focus', onBack);
    window.removeEventListener('pageshow', onBack);
    clearInterval(clock);
  };
}

const engineBlocked = () => (engine.ctx ? engine.blocked() : false);

/** The sound button's switch. `set` keeps the choice; `chime` plays when sound is turned on, so people hear that it works. */
export function useSoundSwitch(on: boolean, set: (on: boolean) => void, chime: () => void): { blocked: boolean; toggle: () => void } {
  const stuck = useSyncExternalStore(
    (fn) => engine.subscribe(fn),
    engineBlocked,
    () => false,
  );
  const blocked = on && stuck;

  useEffect(() => {
    if (!on || !engine.context()) return;
    if (wanting++ === 0) unwatch = watch();
    // Browsers that let this page play already (Chrome, once someone has played here) start now.
    engine.wake();
    return () => {
      if (--wanting === 0) {
        unwatch?.();
        unwatch = null;
      }
    };
  }, [on]);

  const toggle = useCallback(() => {
    const next = afterPress(on, blocked);
    set(next);
    // Still in the click: resume there (a no-op if the page's own listener already has), then the chime once it plays.
    if (next)
      void engine.unlock('click').then((ok) => {
        if (ok) chime();
      });
  }, [on, blocked, set, chime]);

  return { blocked, toggle };
}

/** What a Sound button shows and does: on (as far as this page goes), held back by the browser, and the press. */
export interface SoundButtonState {
  on: boolean;
  blocked: boolean;
  toggle: () => void;
}

/** A game's whole Sound button: its switch (kept under `key`, the TV's mute on a party TV) and the browser's say. */
export function useSoundButton(key: string, byDefault: boolean, chime: () => void): SoundButtonState {
  const [on, set] = useSoundOn(key, byDefault);
  const { blocked, toggle } = useSoundSwitch(on, set, chime);
  return { on, blocked, toggle };
}

/** A soft two-note chime, for a Sound button with no game sound of its own to play (the party TV's lobby). */
export function chime(): void {
  const a = playing();
  if (!a) return;
  const out = effectsOut(a);
  [659.25, 987.77].forEach((f, i) => {
    const t = a.currentTime + i * 0.12;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.55);
  });
}

/** The party TV's own switch, for a Sound button outside any game (the room's lobby). */
export const useTvSoundButton = (): SoundButtonState => useSoundButton(TV_KEY, true, chime);
