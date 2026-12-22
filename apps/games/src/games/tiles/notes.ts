/**
 * Tiles' piano: each tile tapped plays the next note of a tune, so a good run plays it
 * through. The tunes are the public-domain songs in songs.ts, round and round. Notes are
 * made on the fly with Web Audio: no sound files. The audio starts on the first tap, as
 * browsers ask.
 */
import { createMelody, DEFAULT_SONG } from './songs';

export { DEFAULT_SONG, SONG_KEY, SONGS, createMelody, loadSongId, saveSongId, songById, type Song } from './songs';

const MIDDLE_C = 261.63;

export function notes(songId: string = DEFAULT_SONG.id) {
  let ctx: AudioContext | null = null;
  const melody = createMelody(songId);

  function audio(): AudioContext | null {
    if (!ctx) {
      try {
        ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  /** A piano-ish note: a bright attack that fades, with a quieter octave above. */
  function tone(freq: number, length = 0.6, loud = 0.22) {
    const a = audio();
    if (!a) return;
    const now = a.currentTime;
    const out = a.createGain();
    out.gain.setValueAtTime(0.0001, now);
    out.gain.exponentialRampToValueAtTime(loud, now + 0.008);
    out.gain.exponentialRampToValueAtTime(0.0001, now + length);
    out.connect(a.destination);
    for (const [mult, type, level] of [
      [1, 'triangle', 1],
      [2, 'sine', 0.35],
    ] as const) {
      const osc = a.createOscillator();
      const g = a.createGain();
      osc.type = type;
      osc.frequency.value = freq * mult;
      g.gain.value = level;
      osc.connect(g).connect(out);
      osc.start(now);
      osc.stop(now + length + 0.05);
    }
  }

  return {
    /** The next note of the tune. */
    play() {
      tone(MIDDLE_C * 2 ** (melody.next() / 12));
    },
    /** A wrong key: a low, sour pair. */
    clunk() {
      tone(MIDDLE_C / 2, 0.35, 0.18);
      tone((MIDDLE_C / 2) * 2 ** (1 / 12), 0.35, 0.18);
    },
    /** Back to the start of the tune, for a new run. */
    reset() {
      melody.reset();
    },
    /** Switch tunes and start the new one from its first note. */
    setSong(id: string) {
      melody.setSong(id);
    },
    song() {
      return melody.song();
    },
  };
}
