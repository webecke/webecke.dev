/**
 * Every game in the app. To add one: make src/games/<slug>/, give it a page, add it
 * here, and add its routes in src/App.tsx.
 */
import type { ComponentType } from 'react';
import { WaddleIcon } from './waddle/WaddleIcon';

export interface Game {
  slug: string;
  name: string;
  tagline: string;
  Icon: ComponentType<{ className?: string }>;
}

export const GAMES: Game[] = [{ slug: 'waddles', name: 'Waddles', tagline: 'A logic puzzle: one penguin per row, column and color of ice.', Icon: WaddleIcon }];
