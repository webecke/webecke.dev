/**
 * Every game in the app. To add one: make src/games/<slug>/, give it a page, add it
 * here, and add its routes in src/App.tsx.
 */
import type { ComponentType } from 'react';
import { FloesIcon } from './floes/FloesIcon';

export interface Game {
  slug: string;
  name: string;
  tagline: string;
  Icon: ComponentType<{ className?: string }>;
}

export const GAMES: Game[] = [{ slug: 'floes', name: 'Floes', tagline: 'A logic puzzle: one penguin per row, column and color of ice.', Icon: FloesIcon }];
