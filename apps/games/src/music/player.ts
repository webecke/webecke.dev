/**
 * The music on a TV: one song at a time, looping with no gap, into the page's music bus
 * (src/sound.ts), so the room's Music and Volume levels and the TV's mute apply.
 *
 * - A cue's song is fetched and decoded the first time it's wanted (or `preloadMusic`
 *   asks), and kept, a few at most (`MAX_KEPT`). A cue with no song (src/music/tracks.ts)
 *   plays nothing and fetches nothing.
 * - It plays as an AudioBufferSourceNode with `loop` between the track's loop points (an
 *   `<audio loop>` leaves a gap): the lead-in once, then round the loop.
 * - A new cue crossfades in over `FADE_S`; null fades out. The same cue again changes
 *   nothing (only its volume, gliding), so a view update never restarts it.
 * - A cue picks up where it was left if that was a little while ago (`startPoint`).
 * - While a party's game is paused (the screens' clock is held, src/party/clock.ts) the
 *   music fades down and stops, and carries on from the same place when it runs again.
 *
 * - When the browser gives the page a fresh AudioContext (src/soundEngine.ts: Safari can
 *   leave one stuck), the song starts again on it from where it was (`onFresh`). A decoded
 *   song isn't tied to a context, so nothing is fetched again.
 *
 * Only TV pages play music (`useMusic`).
 */
import { useEffect } from 'react';
import { onScreensHeld, screensHeld } from '../party/clock';
import { audioContext, engine, musicOut } from '../sound';
import { decodeAudio } from '../soundEngine';
import { positionAt, startPoint, toDrop, type Left } from './timeline';
import { TRACKS, trackUrl, type MusicCue, type MusicPick, type Track } from './tracks';

/** A change of cue crossfades over this long. */
export const FADE_S = 1.5;
/** A pause fades the music out this fast, and Resume back in. */
const HOLD_FADE_S = 0.5;
/** A cue's volume changing (an intro card's quiet start going full) glides this long. */
const VOLUME_S = 1;
/** How many decoded songs a TV keeps. */
const MAX_KEPT = 3;

interface Voice {
  cue: MusicCue;
  track: Track;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** The context's time it started, and where in the file it started from. */
  startedAt: number;
  from: number;
  /** Fading out: its stop, to call off if the same cue is wanted again in time. */
  stopping: ReturnType<typeof setTimeout> | null;
}

let wanted: { cue: MusicCue; volume: number } | null = null;
let playing: Voice | null = null;
const fading = new Set<Voice>();
const left = new Map<MusicCue, Left>();
/** Decoded songs, oldest use first. */
const kept = new Map<MusicCue, AudioBuffer>();
const loading = new Map<MusicCue, Promise<AudioBuffer | null>>();
/** Bumped by every change, so a song that finishes loading late doesn't start for an old one. */
let turn = 0;
let listening = false;

const levelOf = (track: Track, volume: number) => Math.max(0, Math.min(1, (track.gain ?? 1) * volume));

function glide(param: AudioParam, a: BaseAudioContext, to: number, seconds: number) {
  const t = a.currentTime;
  param.cancelScheduledValues(t);
  param.setValueAtTime(param.value, t);
  param.linearRampToValueAtTime(to, t + seconds);
}

/** Where a voice is in its file now. */
function placeOf(v: Voice): number {
  return positionAt(v.from + (v.source.context.currentTime - v.startedAt), v.track.loopStart, v.track.loopEnd);
}

function load(cue: MusicCue): Promise<AudioBuffer | null> {
  const have = kept.get(cue);
  if (have) {
    kept.delete(cue);
    kept.set(cue, have);
    return Promise.resolve(have);
  }
  const url = trackUrl(cue);
  const a = url ? audioContext() : null;
  if (!url || !a) return Promise.resolve(null);
  let p = loading.get(cue);
  if (!p) {
    p = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(`${url}: ${res.status}`))))
      .then((bytes) => decodeAudio(a, bytes))
      .then(
        (buffer) => {
          loading.delete(cue);
          kept.set(cue, buffer);
          const keep = new Set<MusicCue>([...(playing ? [playing.cue] : []), ...(wanted ? [wanted.cue] : []), cue]);
          for (const c of toDrop([...kept.keys()], keep, MAX_KEPT)) kept.delete(c);
          return buffer;
        },
        () => {
          // No signal, or a file that won't decode: silence, and another try next time it's wanted.
          loading.delete(cue);
          return null;
        },
      );
    loading.set(cue, p);
  }
  return p;
}

/** Fades a voice out and stops it, remembering where it was. */
function fadeOut(v: Voice, seconds: number) {
  left.set(v.cue, { at: placeOf(v), when: Date.now() });
  glide(v.gain.gain, v.source.context, 0, seconds);
  fading.add(v);
  if (v.stopping) clearTimeout(v.stopping);
  v.stopping = setTimeout(() => {
    fading.delete(v);
    try {
      v.source.stop();
    } catch {
      // Already stopped.
    }
    v.source.disconnect();
    v.gain.disconnect();
  }, seconds * 1000 + 100);
}

function start(cue: MusicCue, buffer: AudioBuffer, volume: number, fadeIn: number) {
  const out = musicOut();
  const track = TRACKS[cue];
  if (!out || !track) return;
  const { a } = out;
  const source = a.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = track.loopStart;
  source.loopEnd = Math.min(track.loopEnd, buffer.duration);
  const gain = a.createGain();
  gain.gain.value = 0;
  source.connect(gain).connect(out.out);
  const from = Math.min(startPoint(left.get(cue), Date.now()), Math.max(0, buffer.duration - 0.05));
  const t = a.currentTime;
  source.start(t, from);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(levelOf(track, volume), t + fadeIn);
  playing = { cue, track, source, gain, startedAt: t, from, stopping: null };
}

/** Plays what's wanted, if it isn't already, fading in over `fadeIn`. */
function play(fadeIn: number) {
  const want = wanted;
  if (!want || screensHeld()) return;
  if (playing?.cue === want.cue) return;
  // The same cue still fading out: bring it back where it is.
  const back = [...fading].find((v) => v.cue === want.cue);
  if (back) {
    if (back.stopping) clearTimeout(back.stopping);
    back.stopping = null;
    fading.delete(back);
    glide(back.gain.gain, back.source.context, levelOf(back.track, want.volume), fadeIn);
    playing = back;
    return;
  }
  const mine = ++turn;
  void load(want.cue).then((buffer) => {
    if (!buffer || mine !== turn || wanted?.cue !== want.cue || playing || screensHeld()) return;
    start(want.cue, buffer, wanted.volume, fadeIn);
  });
}

function hold() {
  if (screensHeld()) {
    turn++;
    if (playing) fadeOut(playing, HOLD_FADE_S);
    playing = null;
  } else play(HOLD_FADE_S);
}

/** A fresh context took the old one's place: what played on the old one is gone, so start it again where it was. */
function fresh() {
  turn++;
  for (const v of [...fading, ...(playing ? [playing] : [])]) {
    if (v.stopping) clearTimeout(v.stopping);
    if (v === playing) left.set(v.cue, { at: placeOf(v), when: Date.now() });
  }
  fading.clear();
  playing = null;
  play(HOLD_FADE_S);
}

/** Plays a cue (crossfading from whatever was on), or fades the music out (null). */
export function setMusic(pick: MusicPick | null): void {
  if (!listening && typeof window !== 'undefined') {
    listening = true;
    onScreensHeld(hold);
    engine.onFresh(fresh);
  }
  const next = pick && TRACKS[pick.cue] ? { cue: pick.cue, volume: pick.volume ?? 1 } : null;
  if (next && wanted?.cue === next.cue) {
    if (wanted.volume !== next.volume) {
      wanted = next;
      if (playing?.cue === next.cue) glide(playing.gain.gain, playing.source.context, levelOf(playing.track, next.volume), VOLUME_S);
    }
    if (!playing) play(FADE_S);
    return;
  }
  wanted = next;
  turn++;
  if (playing && playing.cue !== next?.cue) {
    fadeOut(playing, FADE_S);
    playing = null;
  }
  play(FADE_S);
}

/** Starts fetching and decoding songs likely to be wanted soon, so they start on time. */
export function preloadMusic(cues: readonly MusicCue[]): void {
  for (const c of cues) if (trackUrl(c) && !kept.has(c)) void load(c);
}

/**
 * The music for a TV page: `pick` plays (null for none), and `soon` loads early. It
 * carries on across renders while the cue stays the same, and fades out when the page goes.
 */
export function useMusic(pick: MusicPick | null, soon: readonly MusicCue[] = []): void {
  const cue = pick?.cue ?? null;
  const volume = pick?.volume ?? 1;
  useEffect(() => setMusic(cue ? { cue, volume } : null), [cue, volume]);
  useEffect(() => () => setMusic(null), []);
  const ahead = soon.join(' ');
  useEffect(() => {
    if (ahead) preloadMusic(ahead.split(' ') as MusicCue[]);
  }, [ahead]);
}
