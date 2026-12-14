/**
 * Every game in the app. To add one: make src/games/<slug>/, give it a page, add it
 * here, and add its routes in src/App.tsx.
 */
import type { ComponentType } from 'react';
import { BirdleIcon } from './birdle/Bird';
import { ChessIcon } from './chess/ChessIcon';
import { TackIcon } from './tack/TackIcon';
import { WaddleIcon } from './waddle/WaddleIcon';

export interface Game {
  slug: string;
  name: string;
  tagline: string;
  Icon: ComponentType<{ className?: string }>;
}

export const GAMES: Game[] = [
  { slug: 'waddles', name: 'Waddles', tagline: 'A logic puzzle: one penguin per row, column and color of ice.', Icon: WaddleIcon },
  { slug: 'birdle', name: 'Birdle', tagline: 'A word game: hatch the hidden five-letter word in six tries.', Icon: BirdleIcon },
  { slug: 'chess', name: 'Chess', tagline: 'Play anyone online: start a game, share the link, take turns.', Icon: ChessIcon },
  { slug: 'tack', name: 'Tack', tagline: 'Tic-tac-toe and ultimate tic-tac-toe: play the computer, a friend, or anyone online.', Icon: TackIcon },
];
