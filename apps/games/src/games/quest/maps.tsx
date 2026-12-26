/**
 * What the pages say about each Quest map (shared/quest/maps/): its icon, a line for the
 * settings, how its Box works, how its forks are named, and how its surprises read.
 */
import { Mountain, Palmtree, Rocket, type LucideIcon } from 'lucide-react';
import { BOX_PRICE, BOX_SPACE_MARBLES } from '../../../shared/quest/rules';
import type { MapId, QuestMap } from '../../../shared/quest/map';
import { MAPS } from '../../../shared/quest/maps/index';
import type { PieceOutfit } from './piece';
import { wayLabel, wayLetters } from './ways';

const [A, B] = [wayLabel(0).letter, wayLabel(1).letter];
/** How many Box spots a map has, in words. */
const spots = (id: MapId) => ['no', 'one', 'two', 'three', 'four', 'five', 'six'][MAPS[id].boxSpots.length] ?? String(MAPS[id].boxSpots.length);

export interface MapWords {
  icon: LucideIcon;
  /** A few words for the settings: what it's like. */
  blurb: string;
  /** How the Box works here, in a sentence. */
  box: string;
  /** What a Box spot is called (the summit, a beach, a room). */
  spot: string;
  /** Where a goat that lands on a Box spot is, for the TV's toast ("Ann landed at the summit"). */
  landed: string;
  /** The two ways at a fork, when they're short and long: [next[0], next[1]]. Left out: named by where they go. */
  ways?: [string, string];
  /** What the TV says while someone picks a way, with each way's letter (`ways.ts`), as its arrows and the phone show them. */
  picking: string;
  /** The Box after it's bought, on a map where it moves. */
  moved?: string;
  /** Surprise cards that read differently here. */
  rockslide: string;
  gust: string;
  outfit: PieceOutfit;
}

export const MAP_WORDS: Record<MapId, MapWords> = {
  mountain: {
    icon: Mountain,
    blurb: 'Climb a trail to the summit.',
    box: `The Box waits at the summit. Reach it with ${BOX_PRICE} marbles to buy one, or skip it, then slide back to the start and walk on with any steps you have left. Land right on the summit for ${BOX_SPACE_MARBLES} marbles.`,
    spot: 'the summit',
    landed: 'at the summit',
    ways: ['The steep way', 'The easy way'],
    picking: `${A}, the steep way, or ${B}, the easy way?`,
    rockslide: 'Rockslide!',
    gust: 'A gust',
    outfit: 'mountain',
  },
  isles: {
    icon: Palmtree,
    blurb: 'Sail round a ring of islands.',
    box: `The Box washes up on one of ${spots('isles')} beaches. Pass it or land on it with ${BOX_PRICE} marbles to buy it, or skip it; once bought it washes up on another. Land on any of the beaches for ${BOX_SPACE_MARBLES} marbles.`,
    spot: 'a beach',
    landed: 'on a Box beach',
    ways: ['The reef', 'Round the island'],
    picking: `${A}, the reef, or ${B}, round the island?`,
    moved: 'The Box washes up on another beach',
    rockslide: 'A big wave!',
    gust: 'A squall',
    outfit: 'isles',
  },
  station: {
    icon: Rocket,
    blurb: 'Pick your way through one-way corridors.',
    box: `The Box is beamed into one of ${spots('station')} rooms. Pass it or land on it with ${BOX_PRICE} marbles to buy it, or skip it; once bought it’s beamed into another. Land in any of the rooms for ${BOX_SPACE_MARBLES} marbles.`,
    spot: 'a room',
    landed: 'in a Box room',
    picking: `which way, ${wayLetters(2)}?`,
    moved: 'The Box beams into another room',
    rockslide: 'Airlock jam!',
    gust: 'A teleporter glitch',
    outfit: 'station',
  },
};

/** Where a way from a fork goes, from the TV's view: up, down, left or right. */
export function wayDirection(map: QuestMap, from: number, to: number): 'up' | 'down' | 'left' | 'right' {
  const a = map.spaces[from]!;
  const b = map.spaces[to]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
}
