/**
 * The music: each cue a TV can play, and the song for it (src/music/player.ts plays them).
 *
 * The songs are `apps/games/music/<file>`, served at `/music/<file>`. They're copied into
 * the build as it finishes (`webeckeMusic()` in vite.config.ts), apart from the files the
 * offline service worker keeps, so no phone downloads them: only a TV that plays one does,
 * when it's first wanted.
 *
 * **To add a song:** put the file in `apps/games/music/` and its line here. A cue with no
 * line plays nothing and fetches nothing. Each file is a lead-in, then the loop, then a
 * little padding: it plays once from the start, and then loops from `loopStart` to
 * `loopEnd` (seconds) with no gap. Make the loop's end flow into its start (crossfade the
 * song's ending into its beginning inside the file), and even the songs' loudness out
 * (these are all -16 LUFS); `gain` is there for one that's still too loud or quiet.
 * `tests/music.test.ts` checks every file listed is there, and every file there is listed.
 */

/** Every cue, and which song it's for. */
export const MUSIC_CUES = ['theme', 'lobby', 'mountain', 'mountain-final', 'isles', 'isles-final', 'station', 'station-final', 'arcade', 'puzzle', 'showdown', 'gameshow'] as const;
export type MusicCue = (typeof MUSIC_CUES)[number];

export interface Track {
  /** The song's name, for these notes and debugging. */
  title: string;
  /** Its file in apps/games/music/ (m4a or mp3). */
  file: string;
  /** Where the loop starts and ends, in seconds from the file's start. */
  loopStart: number;
  loopEnd: number;
  /** Its own level, 0 to 1 (1 if left out), for a song louder or quieter than the rest. */
  gain?: number;
}

/** The songs there are. */
export const TRACKS: Partial<Record<MusicCue, Track>> = {
  theme: { title: 'Webecke Quest Theme', file: 'theme.m4a', loopStart: 1.5, loopEnd: 141 },
  lobby: { title: 'Team Selection', file: 'lobby.m4a', loopStart: 1.5, loopEnd: 181.5 },
  mountain: { title: 'Goat Mountain', file: 'mountain.m4a', loopStart: 1.5, loopEnd: 137.5 },
  'mountain-final': { title: 'Goat Mountain: Summit Push', file: 'mountain-final.m4a', loopStart: 1.5, loopEnd: 136 },
  isles: { title: 'Treasure Isles', file: 'isles.m4a', loopStart: 1.5, loopEnd: 176 },
  'isles-final': { title: 'Treasure Isles: High Tide', file: 'isles-final.m4a', loopStart: 1.5, loopEnd: 174.5 },
  station: { title: 'Star Station', file: 'station.m4a', loopStart: 1.5, loopEnd: 177 },
  'station-final': { title: 'Star Station: Red Alert', file: 'station-final.m4a', loopStart: 1.5, loopEnd: 176.5 },
  arcade: { title: 'Arcade Rush', file: 'arcade.m4a', loopStart: 1.5, loopEnd: 61.5 },
  puzzle: { title: 'Study Hall', file: 'puzzle.m4a', loopStart: 1.5, loopEnd: 102.5 },
  showdown: { title: 'Showdown', file: 'showdown.m4a', loopStart: 1.5, loopEnd: 42.5 },
  gameshow: { title: 'Game Show', file: 'gameshow.m4a', loopStart: 1.5, loopEnd: 125 },
};

/** Where a cue's song is fetched from, or null for a cue with no song yet. */
export function trackUrl(cue: MusicCue): string | null {
  const t = TRACKS[cue];
  return t ? `/music/${t.file}` : null;
}

/** What a page asks to hear: a cue, and how loud against its full level (0 to 1). */
export interface MusicPick {
  cue: MusicCue;
  volume?: number;
}
