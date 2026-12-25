/**
 * What the party games' sounds share (Webecke Quest, Tuned In, Rang Riot, Mafia): the
 * page's one AudioContext, and the sound button's switch.
 *
 * Browsers keep a page silent until someone has clicked or pressed a key on it. Until then
 * the sound is `blocked`, and the first click or key anywhere starts it. A press on a
 * button waits for its click (`wakes`): woken any sooner, the sound button's own click
 * would find the sound already on, and turn it off.
 */
import { useCallback, useEffect, useState } from 'react';
import { afterPress, wakes } from './soundPress';

/** `pointerup` for a tap on something that isn't a button: iPhones send no click for those. */
const PRESSES = ['click', 'keydown', 'pointerup'] as const;

let audio: AudioContext | null = null;

/** The page's AudioContext, made the first time it's asked for. Null where there's none. */
function context(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  audio ??= new AudioContext();
  return audio;
}

/** The context to play into, or null while the browser holds sound back: notes put into a stopped one all go off together when it starts. */
export function playing(): AudioContext | null {
  return audio?.state === 'running' ? audio : null;
}

/** The sound button's switch. `set` keeps the choice; `chime` plays when sound is turned on, so people hear that it works. */
export function useSoundSwitch(on: boolean, set: (on: boolean) => void, chime: () => void): { blocked: boolean; toggle: () => void } {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    const a = on ? context() : null;
    if (!a) return setBlocked(false);
    const look = () => setBlocked(a.state !== 'running');
    const wake = () => {
      if (a.state !== 'running') void a.resume().catch(() => {});
    };
    const press = (e: Event) => {
      const onButton = e.target instanceof Element && !!e.target.closest('button, a');
      if (wakes(e.type, (e as KeyboardEvent).key, onButton)) wake();
    };
    look();
    wake();
    a.addEventListener('statechange', look);
    // Capture: before the button's own handler, and whatever it does with the event.
    for (const type of PRESSES) window.addEventListener(type, press, true);
    return () => {
      a.removeEventListener('statechange', look);
      for (const type of PRESSES) window.removeEventListener(type, press, true);
    };
  }, [on]);

  const toggle = useCallback(() => {
    const next = afterPress(on, blocked);
    set(next);
    if (next) void context()?.resume().then(chime, () => {});
  }, [on, blocked, set, chime]);

  return { blocked, toggle };
}
