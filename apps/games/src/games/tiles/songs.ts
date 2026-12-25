/**
 * Tiles' songs: public-domain melodies, one pitch per tile. Ode to Joy is first and the
 * fallback. Semitones are counted from middle C (C4 = 0). No React, no Web Audio.
 */

export interface Song {
  id: string;
  title: string;
  /** Semitones from middle C, one pitch per tile. */
  notes: readonly number[];
}

/** Beethoven, Symphony No. 9, "Ode to Joy" (1824). */
const ODE_TO_JOY = [
  4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 4, 2, 2,
  4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0,
  2, 2, 4, 0, 2, 4, 5, 4, 0, 2, 4, 5, 4, 2, 0, 2, -5,
  4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4, 2, 0, 0,
] as const;

/** Traditional French melody, "Ah! vous dirai-je, maman" (C major). */
const TWINKLE = [
  0, 0, 7, 7, 9, 9, 7,
  5, 5, 4, 4, 2, 2, 0,
  7, 7, 5, 5, 4, 4, 2,
  7, 7, 5, 5, 4, 4, 2,
  0, 0, 7, 7, 9, 9, 7,
  5, 5, 4, 4, 2, 2, 0,
] as const;

/** Beethoven, Bagatelle No. 25 in A minor, WoO 59 (1810). First section, from E4. */
const FUR_ELISE = [
  4, 3, 4, 3, 4, -1, 2, 0, -3,
  0, 4, -3, -1,
  4, 8, -1, 0,
  4, 3, 4, 3, 4, -1, 2, 0, -3,
  0, 4, -3, -1,
  4, 0, -1, -3,
] as const;

/**
 * Pachelbel, Canon in D. The ground bass, then the first violin's opening line
 * (F#5 E5 D5 C#5 B4 A4 B4 C#5, then the answering bars).
 */
const CANON_IN_D = [
  2, 9, 11, 6, 7, 2, 7, 9,
  2, 9, 11, 6, 7, 2, 7, 9,
  18, 16, 14, 13, 11, 9, 11, 13,
  14, 9, 11, 6, 7, 2, 7, 9,
  6, 2, 6, 9, 7, 11, 9, 7,
  6, 2, 4, 1, 2, 6, 9, 7,
] as const;

/** Petzold, Minuet in G major, BWV Anh. 114. First strain. */
const MINUET_IN_G = [
  14,
  7, 9, 11, 12,
  14, 7, 7,
  16, 12, 14, 16, 18,
  19, 7, 7,
  12, 14, 12, 11, 9,
  11, 12, 11, 9, 7,
  6, 7, 9, 11, 7,
  9,
] as const;

/** Grieg, Peer Gynt Suite No. 1, "In the Hall of the Mountain King" (1875). */
const MOUNTAIN_KING = [
  -1, 1, 2, 4, 6, 2, 6,
  4, 1, 4,
  3, -1, 3,
  4, 0, 4,
  -1, 1, 2, 4, 6, 2, 6,
  4, 1, 4,
  3, -1, 3,
  4, 1, -1,
  6, 9, 9, 9, 6, 9,
  11, 7, 7, 7, 6, 7,
  6, 9, 9, 9, 6, 9,
  11, 7, 7, 6, 4,
] as const;

/** Joplin, "The Entertainer" (1902). First strain, C major. */
const ENTERTAINER = [
  2, 4,
  12, 9, 11, 7,
  2, 4, 12, 9, 11, 7,
  2, 4, 12, 9, 11, 7,
  9, 11, 12, 14, 16, 12, 14,
  2, 4,
  12, 9, 11, 7,
  2, 4, 12, 9, 11, 7,
  2, 4, 12, 9, 11, 7,
  9, 11, 12, 14, 16, 12, 14,
] as const;

/** Traditional English melody, A minor. Verse, then chorus. */
const GREENSLEEVES = [
  9,
  12, 14, 16, 16, 17, 16, 14,
  11, 7, 9, 11, 12, 9, 9, 8, 9,
  9,
  12, 14, 16, 16, 17, 16, 14,
  11, 8, 9, 11, 12, 11, 9, 8, 9,
  19,
  19, 17, 16, 16, 17, 16, 14,
  11, 7, 9, 11, 12, 9, 9, 8, 9,
  19,
  19, 17, 16, 16, 17, 16, 14,
  11, 8, 9, 11, 12, 11, 9, 8, 9,
] as const;

/** Ode to Joy first: the original Tiles tune, and the fallback. */
export const SONGS: readonly Song[] = [
  { id: 'ode-to-joy', title: 'Ode to Joy', notes: ODE_TO_JOY },
  { id: 'twinkle', title: 'Twinkle Twinkle Little Star', notes: TWINKLE },
  { id: 'fur-elise', title: 'Für Elise', notes: FUR_ELISE },
  { id: 'canon-in-d', title: 'Canon in D', notes: CANON_IN_D },
  { id: 'minuet-in-g', title: 'Minuet in G', notes: MINUET_IN_G },
  { id: 'mountain-king', title: 'In the Hall of the Mountain King', notes: MOUNTAIN_KING },
  { id: 'entertainer', title: 'The Entertainer', notes: ENTERTAINER },
  { id: 'greensleeves', title: 'Greensleeves', notes: GREENSLEEVES },
];

export const DEFAULT_SONG: Song = SONGS[0]!;
export const SONG_KEY = 'games:tiles:song';

/** The song with this id, or Ode to Joy if the id is missing or unknown. */
export function songById(id: string | null | undefined): Song {
  return SONGS.find((s) => s.id === id) ?? DEFAULT_SONG;
}

export function loadSongId(): string {
  try {
    return songById(globalThis.localStorage?.getItem(SONG_KEY)).id;
  } catch {
    return DEFAULT_SONG.id;
  }
}

export function saveSongId(id: string) {
  try {
    globalThis.localStorage?.setItem(SONG_KEY, songById(id).id);
  } catch {
    // It just won't remember.
  }
}

/**
 * Walks a song one note at a time. Switching songs (or reset) starts the new tune
 * from its first note.
 */
export function createMelody(songId: string = DEFAULT_SONG.id) {
  let song = songById(songId);
  let at = 0;

  return {
    song: () => song,
    played: () => at,
    /** Semitone of the note that play() would sound next, without moving on. */
    peek() {
      return song.notes[at % song.notes.length]!;
    },
    next() {
      const n = song.notes[at % song.notes.length]!;
      at += 1;
      return n;
    },
    setSong(id: string) {
      song = songById(id);
      at = 0;
    },
    reset() {
      at = 0;
    },
  };
}
