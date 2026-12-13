/// <reference types="node" />
// Turning TVmaze's answers into catalog shows. The fixtures are trimmed copies of real
// answers (Gravity Falls, TVmaze show 396), with one special mixed in.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fillSeasons, posterOf, toShowInput, toWebShow, type TvmazeShow } from '../shared/tvmaze';

const fixture = (name: string) => JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8'));
const GRAVITY_FALLS: TvmazeShow = fixture('tvmaze-show-396.json');

describe('a TVmaze show as a catalog show', () => {
  it('keeps the numbered episodes in order, with their titles', () => {
    const show = toShowInput(GRAVITY_FALLS);
    expect(show.title).toBe('Gravity Falls');
    expect(show.year).toBe(2012);
    expect(show.seasons.map((s) => s.episodes.length)).toEqual([20, 20]);
    expect(show.seasons[0]!.episodes.slice(0, 2)).toEqual(['Tourist Trapped', 'The Legend of the Gobblewonker']);
    expect(show.seasons[1]!.episodes[19]).toBe('Weirdmageddon (3): Take Back the Falls');
  });

  it('leaves out specials and episodes without a number', () => {
    expect(GRAVITY_FALLS._embedded!.episodes!.some((e) => e.type !== 'regular')).toBe(true);
    const all = toShowInput(GRAVITY_FALLS).seasons.flatMap((s) => s.episodes);
    expect(all.some((t) => t.startsWith("Dipper's Guide"))).toBe(false);
    const show = toShowInput({ id: 1, name: 'X', _embedded: { episodes: [{ name: 'A', season: 1, number: 1 }, { name: 'B', season: 1, number: null }] } });
    expect(show.seasons).toEqual([{ episodes: ['A'] }]);
  });

  it('renumbers seasons from 1 and sorts episodes, even when TVmaze lists them out of order', () => {
    const show = toShowInput({
      id: 2,
      name: 'Yearly',
      premiered: '2015-01-01',
      _embedded: {
        episodes: [
          { name: 'Two-2', season: 2016, number: 2, type: 'regular' },
          { name: 'One-1', season: 2015, number: 1, type: 'regular' },
          { name: 'Two-1', season: 2016, number: 1, type: 'regular' },
        ],
      },
    });
    expect(show.seasons).toEqual([{ episodes: ['One-1'] }, { episodes: ['Two-1', 'Two-2'] }]);
  });

  it('leaves placeholder names blank', () => {
    const eps = ['TBA', 'tbd', 'Episode 3', 'Episode 4: The Real Name'].map((name, i) => ({ name, season: 1, number: i + 1, type: 'regular' }));
    expect(toShowInput({ id: 4, name: 'New', _embedded: { episodes: eps } }).seasons).toEqual([{ episodes: ['', '', '', 'Episode 4: The Real Name'] }]);
  });

    it('has no seasons when TVmaze lists no episodes yet', () => {
    expect(toShowInput({ id: 3, name: 'Soon', premiered: null }).seasons).toEqual([]);
  });
});

describe('a TVmaze search result', () => {
  it('has the name, year, network and the link back to TVmaze', () => {
    const [hit] = fixture('tvmaze-search-gravity-falls.json') as { show: TvmazeShow }[];
    expect(toWebShow(hit!.show)).toEqual({ tvmazeId: 396, title: 'Gravity Falls', year: 2012, network: 'Disney XD', url: 'https://www.tvmaze.com/shows/396/gravity-falls', poster: '2/6140.jpg', showId: null });
  });

  it('uses the streaming service when there is no network, and only links to TVmaze', () => {
    const w = toWebShow({ id: 9, name: 'Streamed', premiered: 'soon', network: null, webChannel: { name: 'Netflix' }, url: 'https://example.com/elsewhere' });
    expect(w).toMatchObject({ year: null, network: 'Netflix', url: 'https://www.tvmaze.com/shows/9' });
  });
});

describe('posters', () => {
  it("keep only the end of a TVmaze medium poster's address", () => {
    expect(posterOf(GRAVITY_FALLS)).toBe('2/6140.jpg');
    expect(toShowInput(GRAVITY_FALLS).poster).toBe('2/6140.jpg');
  });

  it('are left out when missing or from anywhere else', () => {
    for (const medium of [
      undefined,
      null,
      'https://example.com/uploads/images/medium_portrait/2/6140.jpg',
      'http://static.tvmaze.com/uploads/images/medium_portrait/2/6140.jpg',
      'https://static.tvmaze.com/uploads/images/original_untouched/2/6140.jpg',
      'https://static.tvmaze.com/uploads/images/medium_portrait/2/6140.gif',
      'https://static.tvmaze.com/uploads/images/medium_portrait/2/../../x.jpg',
      'https://static.tvmaze.com/uploads/images/medium_portrait/2/6140.jpg?x=1',
    ]) {
      expect(posterOf({ image: { medium } }), String(medium)).toBeNull();
    }
    expect(posterOf({ image: null })).toBeNull();
    expect(posterOf({})).toBeNull();
  });
});

describe('filling in titles', () => {
  const blank = (...n: number[]) => n.map((k) => ({ episodes: Array<string>(k).fill('') }));

  it('only fills titles when the seasons line up, keeping special names and typed titles TVmaze lacks', () => {
    const current = [{ episodes: ['', 'Mine'] }, { label: 'The Movie', episodes: ['Typed'] }];
    const web = [{ episodes: ['Pilot', ''] }, { episodes: ['Film'] }];
    expect(fillSeasons(current, web)).toEqual({ seasons: [{ episodes: ['Pilot', 'Mine'] }, { label: 'The Movie', episodes: ['Film'] }], reshaped: false });
  });

  it("uses TVmaze's seasons when they don't line up, and says so", () => {
    const web = toShowInput(GRAVITY_FALLS).seasons;
    const r = fillSeasons(blank(40), web);
    expect(r.reshaped).toBe(true);
    expect(r.seasons).toEqual(web);
    expect(r.seasons).not.toBe(web);
  });

  it('fills an empty form', () => {
    expect(fillSeasons([], [{ episodes: ['A'] }])).toEqual({ seasons: [{ episodes: ['A'] }], reshaped: true });
  });
});
