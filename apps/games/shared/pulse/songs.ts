/**
 * Pulse's songs, written here as notes and played by the page's synthesizer
 * (src/games/pulse/audio.ts). Nothing is recorded or borrowed: every song is our own,
 * made from the patterns below, so the page can make the music and the charts from the
 * same notes and they always line up. No React, no Web Audio.
 *
 * A song is a key, a tempo and sections. Each bar has 16 steps (sixteenth notes):
 *
 * - A **melody** bar is 16 characters: a scale step (`1`–`9`, then `A` `B` `C` for the
 *   10th–12th; `z` `y` for one and two below the first), `-` to hold the note before,
 *   or `.` for a rest. Steps count from the key's tonic in the lead's octave.
 * - A **bass** bar: `R` the chord's root, `o` its octave, `f` its fifth, `-` hold, `.` rest.
 * - **Drums**: a kick, a snare and a hat line, each 16 of `x` (hit) or `.`; `o` in the
 *   hat line is an open hat.
 * - A **chord** is a scale step (1–7): the triad built on it in the key.
 */

export type ScaleName = 'major' | 'minor';

export const SCALES: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
};

export interface Drums {
  kick: string;
  snare: string;
  hat: string;
}

export interface Section {
  name: string;
  bars: number;
  /** Chord steps, one a bar, repeating. */
  chords: number[];
  /** Melody bars, repeating; none for no melody. */
  melody?: string[];
  bass?: string;
  drums?: Drums;
  /** A held chord, all bar long. */
  pad?: boolean;
  /** A sixteenth-note run up and down the chord. */
  arp?: boolean;
  /** A cymbal crash on its first beat. */
  crash?: boolean;
  /** The drums roll into the next section in its last bar. */
  fill?: boolean;
  /** The busy part of the song: charts add more here (pairs, extra drums). */
  peak?: boolean;
}

/** An oscillator's shape (the Web Audio names; spelled out so the Worker needs no DOM types). */
export type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle';

export interface SongSound {
  lead: Wave;
  bass: Wave;
  /** How bright the lead and bass are, as a filter's cutoff in Hz. */
  bright: number;
  /** An echo on the lead, in beats (0 for none). */
  echo: number;
}

export interface Song {
  id: string;
  name: string;
  /** One line about how it feels. */
  mood: string;
  bpm: number;
  /** The tonic as a MIDI note, in the melody's octave. */
  key: number;
  scale: ScaleName;
  /** Its colors on the page: the note and the glow. */
  color: string;
  glow: string;
  sound: SongSound;
  sections: Section[];
}

/* ---------- Drum patterns ---------- */

const D = {
  soft: { kick: 'x.......x.......', snare: '................', hat: '....x.......x...' },
  basic: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  four: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..o...o...o...o.' },
  drive: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx' },
  rush: { kick: 'x.x...x.x.x...x.', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx' },
  half: { kick: 'x...............', snare: '........x.......', hat: 'x...x...x...x...' },
  none: { kick: '................', snare: '................', hat: '................' },
} satisfies Record<string, Drums>;

/* ---------- The songs ---------- */

export const SONGS: Song[] = [
  {
    id: 'lights',
    name: 'Carnival Lights',
    mood: 'Bright and bouncy, a good first song.',
    bpm: 112,
    key: 72,
    scale: 'major',
    color: '#ff5fa8',
    glow: '#ffd166',
    sound: { lead: 'square', bass: 'triangle', bright: 2600, echo: 0.75 },
    sections: [
      { name: 'Intro', bars: 4, chords: [1, 5, 6, 4], pad: true, drums: D.soft, fill: true },
      {
        name: 'Verse',
        bars: 8,
        chords: [1, 5, 6, 4],
        crash: true,
        bass: 'R...R...R...R.f.',
        drums: D.basic,
        melody: ['3-5-8-5-6-5-3---', '2-5-7-5-9-7-5---', '3-6-8-6-A-8-6---', '4-6-8-6-5-4-3-2-'],
        fill: true,
      },
      {
        name: 'Chorus',
        bars: 8,
        chords: [1, 5, 6, 4],
        crash: true,
        peak: true,
        arp: true,
        bass: 'R.R.o.R.R.R.o.R.',
        drums: D.four,
        melody: ['8.8.9.8.6.5.3.5.', '7.7.9.7.5---2.5.', '8.8.A.8.6.5.6.8.', 'B---A---9---5---'],
      },
      { name: 'Break', bars: 4, chords: [6, 4, 1, 5], pad: true, arp: true, drums: D.half, melody: ['8-------6-------', '6-------8-------', '5-------3-------', '7-------9---7---'], fill: true },
      {
        name: 'Chorus',
        bars: 8,
        chords: [1, 5, 6, 4],
        crash: true,
        peak: true,
        arp: true,
        bass: 'R.R.o.R.R.R.o.R.',
        drums: D.four,
        melody: ['8.8.9.8.6.5.3.5.', '7.7.9.7.5---2.5.', '8.8.A.8.6.5.6.8.', 'B---A---9---5---'],
      },
      { name: 'Outro', bars: 2, chords: [4, 1], pad: true, crash: true, melody: ['6---5---4---3---', '1---------------'] },
    ],
  },
  {
    id: 'tide',
    name: 'Neon Tide',
    mood: 'A night drive down the coast: steady and smooth.',
    bpm: 124,
    key: 69,
    scale: 'minor',
    color: '#3ee6ff',
    glow: '#b46bff',
    sound: { lead: 'sawtooth', bass: 'sawtooth', bright: 1900, echo: 0.75 },
    sections: [
      { name: 'Intro', bars: 4, chords: [1, 6, 3, 7], pad: true, bass: 'R.R.R.R.R.R.R.R.', drums: D.soft, fill: true },
      {
        name: 'Verse',
        bars: 8,
        chords: [1, 6, 3, 7],
        crash: true,
        bass: 'R.R.R.R.R.R.R.R.',
        drums: D.four,
        melody: ['5..5..8.7.5.3.5.', '6..6..8.6.4.3.1.', '5..5..A.8.5.3.5.', '7..7..9.7.5.4.2.'],
        fill: true,
      },
      {
        name: 'Chorus',
        bars: 8,
        chords: [1, 6, 3, 7],
        crash: true,
        peak: true,
        pad: true,
        arp: true,
        bass: 'R.o.R.o.R.o.R.o.',
        drums: D.drive,
        melody: ['8---7---8---A---', 'A---8---6---8---', 'A---9---8---5---', '9-------7---5---'],
        fill: true,
      },
      {
        name: 'Verse',
        bars: 8,
        chords: [1, 6, 3, 7],
        crash: true,
        arp: true,
        bass: 'R.R.R.R.R.R.R.R.',
        drums: D.four,
        melody: ['5..5..8.7.5.3.5.', '6..6..8.6.4.3.1.', '5..5..A.8.5.3.5.', '7..7..9.7.5.4.2.'],
        fill: true,
      },
      {
        name: 'Chorus',
        bars: 8,
        chords: [1, 6, 3, 7],
        crash: true,
        peak: true,
        pad: true,
        arp: true,
        bass: 'R.o.R.o.R.o.R.o.',
        drums: D.drive,
        melody: ['8---7---8---A---', 'A---8---6---8---', 'A---9---8---5---', '9-------7---5---'],
      },
      { name: 'Outro', bars: 2, chords: [6, 1], pad: true, crash: true, melody: ['8---6---5---3---', '1---------------'] },
    ],
  },
  {
    id: 'comet',
    name: 'Comet Rush',
    mood: 'Fast and fierce: hold on tight.',
    bpm: 150,
    key: 64,
    scale: 'minor',
    color: '#ff8a3d',
    glow: '#ff3d6e',
    sound: { lead: 'square', bass: 'sawtooth', bright: 3200, echo: 0.5 },
    sections: [
      { name: 'Intro', bars: 4, chords: [1, 7, 6, 7], bass: 'R.R.R.R.R.R.R.R.', drums: D.basic, fill: true },
      {
        name: 'Verse',
        bars: 8,
        chords: [1, 7, 6, 5],
        crash: true,
        bass: 'R.Ro.RR.R.Ro.R.R',
        drums: D.drive,
        melody: ['1.3.5.3.8.5.3.5.', '7.2.4.2.9.7.4.2.', '6.1.3.1.8.6.3.6.', '5.7.2.7.9.7.5.2.'],
        fill: true,
      },
      {
        name: 'Chorus',
        bars: 8,
        chords: [1, 7, 6, 5],
        crash: true,
        peak: true,
        arp: true,
        bass: 'R.o.R.o.R.o.R.o.',
        drums: D.rush,
        melody: ['8.8..8.8.A.9.8.5', '9.9..9.9.B.A.9.7', 'A.A..A.A.8.A.8.6', '9.9..9.9.B.9.7.5'],
        fill: true,
      },
      { name: 'Break', bars: 4, chords: [6, 7, 1, 1], pad: true, drums: D.half, melody: ['8-----------6---', '9-----------7---', 'A-------9---8---', '8---------------'], fill: true },
      {
        name: 'Verse',
        bars: 8,
        chords: [1, 7, 6, 5],
        crash: true,
        arp: true,
        bass: 'R.Ro.RR.R.Ro.R.R',
        drums: D.drive,
        melody: ['1.3.5.3.8.5.3.5.', '7.2.4.2.9.7.4.2.', '6.1.3.1.8.6.3.6.', '5.7.2.7.9.7.5.2.'],
        fill: true,
      },
      {
        name: 'Chorus',
        bars: 8,
        chords: [1, 7, 6, 5],
        crash: true,
        peak: true,
        arp: true,
        pad: true,
        bass: 'R.o.R.o.R.o.R.o.',
        drums: D.rush,
        melody: ['8.8..8.8.A.9.8.5', '9.9..9.9.B.A.9.7', 'A.A..A.A.8.A.8.6', '9.9..9.9.B.9.7.5'],
      },
      { name: 'Outro', bars: 2, chords: [6, 1], crash: true, pad: true, drums: D.none, melody: ['8---A---9---7---', '8---------------'] },
    ],
  },
];

export function songById(id: string): Song | undefined {
  return SONGS.find((s) => s.id === id);
}

/* ---------- From notes to events ---------- */

export const STEPS_PER_BAR = 16;

/** A note of the melody: when it starts (in steps from the song's start), its scale step and how many steps it lasts. */
export interface MelodyNote {
  step: number;
  /** Scale steps from the tonic: 0 is the tonic, 7 the octave. */
  degree: number;
  /** As a MIDI note. */
  midi: number;
  length: number;
  section: number;
}

export interface BassNote {
  step: number;
  midi: number;
  length: number;
}

export interface Hit {
  step: number;
  section: number;
}

/** Everything a song plays, in steps from its start. The synthesizer plays it, and the charts are cut from it. */
export interface Score {
  song: Song;
  /** Seconds in a step (a sixteenth note). */
  stepSec: number;
  steps: number;
  melody: MelodyNote[];
  bass: BassNote[];
  kicks: Hit[];
  snares: Hit[];
  hats: (Hit & { open: boolean })[];
  crashes: number[];
  /** The chord of each bar, as MIDI notes of its triad (around the middle of the keyboard). */
  chords: { step: number; bar: number; notes: number[]; root: number }[];
  pads: { step: number; length: number; notes: number[] }[];
  arps: { step: number; midi: number }[];
  /** Each section: where it starts, how long, and whether it's the busy part. */
  sections: { name: string; step: number; steps: number; peak: boolean }[];
}

const DEGREE_CHARS = 'yz123456789ABC';

/** A melody character's scale step (0 is the tonic), or null for `.` and `-`. */
export function degreeOf(ch: string): number | null {
  const i = DEGREE_CHARS.indexOf(ch);
  return i < 0 ? null : i - 2;
}

/** The MIDI note of a scale step in a key (steps past 6 go up an octave, below 0 down). */
export function midiOf(song: Pick<Song, 'key' | 'scale'>, degree: number): number {
  const scale = SCALES[song.scale];
  const octave = Math.floor(degree / 7);
  const i = ((degree % 7) + 7) % 7;
  return song.key + octave * 12 + scale[i]!;
}

/** Checks a song's patterns: every bar 16 steps of the right characters. Throws on the first mistake. */
export function checkSong(song: Song) {
  const bar = (s: string, ok: RegExp, what: string) => {
    if (s.length !== STEPS_PER_BAR || !ok.test(s)) throw new Error(`${song.id}: bad ${what} bar "${s}"`);
  };
  for (const sec of song.sections) {
    for (const m of sec.melody ?? []) bar(m, /^[yz1-9ABC.-]+$/, 'melody');
    if (sec.bass) bar(sec.bass, /^[Rof.-]+$/, 'bass');
    if (sec.drums) {
      bar(sec.drums.kick, /^[x.]+$/, 'kick');
      bar(sec.drums.snare, /^[x.]+$/, 'snare');
      bar(sec.drums.hat, /^[xo.]+$/, 'hat');
    }
    if (!sec.chords.length || sec.chords.some((c) => c < 1 || c > 7)) throw new Error(`${song.id}: bad chords in ${sec.name}`);
  }
}

/** The fill that rolls into the next section: snares through the last half bar. */
const FILL_SNARE = '....x...x.x.xxxx';

/** Turns a song's patterns into the notes it plays. */
export function compose(song: Song): Score {
  checkSong(song);
  const stepSec = 60 / song.bpm / 4;
  const out: Score = { song, stepSec, steps: 0, melody: [], bass: [], kicks: [], snares: [], hats: [], crashes: [], chords: [], pads: [], arps: [], sections: [] };
  let step = 0;
  let barNo = 0;
  song.sections.forEach((sec, si) => {
    out.sections.push({ name: sec.name, step, steps: sec.bars * STEPS_PER_BAR, peak: !!sec.peak });
    if (sec.crash) out.crashes.push(step);
    let open: MelodyNote | null = null;
    for (let b = 0; b < sec.bars; b++, barNo++) {
      const at = step + b * STEPS_PER_BAR;
      const last = b === sec.bars - 1;
      // The chord: its triad, a little below the melody.
      const deg = sec.chords[b % sec.chords.length]! - 1;
      const triad = [0, 2, 4].map((k) => midiOf(song, deg + k) - 12);
      let root = midiOf(song, deg) - 24;
      while (root > 52) root -= 12;
      out.chords.push({ step: at, bar: barNo, notes: triad, root });
      if (sec.pad) out.pads.push({ step: at, length: STEPS_PER_BAR, notes: triad });
      if (sec.arp) {
        const run = [triad[0]!, triad[1]!, triad[2]!, triad[0]! + 12, triad[2]!, triad[1]!];
        for (let k = 0; k < STEPS_PER_BAR; k++) out.arps.push({ step: at + k, midi: run[k % run.length]! + 12 });
      }
      // The melody.
      const mel = sec.melody?.[b % sec.melody.length];
      if (mel) {
        for (let k = 0; k < STEPS_PER_BAR; k++) {
          const ch = mel[k]!;
          if (ch === '-') {
            if (open) open.length++;
            continue;
          }
          open = null;
          const d = degreeOf(ch);
          if (d === null) continue;
          open = { step: at + k, degree: d, midi: midiOf(song, d), length: 1, section: si };
          out.melody.push(open);
        }
      }
      // The bass.
      if (sec.bass) {
        let held: BassNote | null = null;
        for (let k = 0; k < STEPS_PER_BAR; k++) {
          const ch = sec.bass[k]!;
          if (ch === '-') {
            if (held) held.length++;
            continue;
          }
          held = null;
          if (ch === '.') continue;
          const midi = ch === 'R' ? root : ch === 'o' ? root + 12 : root + 7;
          held = { step: at + k, midi, length: 1 };
          out.bass.push(held);
        }
      }
      // The drums.
      if (sec.drums) {
        const snare = last && sec.fill ? FILL_SNARE : sec.drums.snare;
        for (let k = 0; k < STEPS_PER_BAR; k++) {
          if (sec.drums.kick[k] === 'x') out.kicks.push({ step: at + k, section: si });
          if (snare[k] === 'x') out.snares.push({ step: at + k, section: si });
          const h = sec.drums.hat[k];
          if (h === 'x' || h === 'o') out.hats.push({ step: at + k, section: si, open: h === 'o' });
        }
      }
    }
    step += sec.bars * STEPS_PER_BAR;
  });
  out.steps = step;
  return out;
}

/** How long a song lasts, in seconds, with a bar for its last notes to ring. */
export function songSeconds(score: Score): number {
  return (score.steps + STEPS_PER_BAR) * score.stepSec;
}
