/** The addresses every table game has, under /<game>/ (pages.tsx has the pages). */
import type { BotLevel } from '../../shared/table/rules';

/** The steps of starting a game: who against, then that way's own (setup.tsx). */
export type SetupStepId = 'who' | 'computer' | 'friends' | 'online';

export type TableRoute =
  | { kind: 'home' }
  | { kind: 'new'; step: SetupStepId }
  | { kind: 'table'; code: string }
  | { kind: 'computer'; foes: number; level: BotLevel }
  | { kind: 'friends'; players: number };

export function tableRoute(path: string, game: string): TableRoute | null {
  if (path === `/${game}`) return { kind: 'home' };
  const rest = path.startsWith(`/${game}/`) ? path.slice(game.length + 2) : null;
  if (rest === null) return null;
  const setup = rest.match(/^new(?:\/(computer|friends|online))?$/);
  if (setup) return { kind: 'new', step: (setup[1] as SetupStepId | undefined) ?? 'who' };
  const code = rest.match(/^((?:[B-DF-HJ-NP-TV-XZ]{2}){2,3})$/);
  if (code) return { kind: 'table', code: code[1]! };
  const computer = rest.match(/^play\/computer\/([1-3])\/(easy|medium|hard)$/);
  if (computer) return { kind: 'computer', foes: Number(computer[1]), level: computer[2] as BotLevel };
  const friends = rest.match(/^play\/friends\/([2-4])$/);
  if (friends) return { kind: 'friends', players: Number(friends[1]) };
  return null;
}
