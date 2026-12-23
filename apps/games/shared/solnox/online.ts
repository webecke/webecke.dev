/**
 * Sol & Nox online (no React): the slots and teams, their colors, and where a character is
 * as pages stream it in a party room (shared/solnox/activity.ts).
 *
 * There are four teams, each a Sol seat and a Nox seat (slots 0 to 7: team × 2 + role).
 * In a level each page moves its own character (physics.ts) and streams where it is about
 * fifteen times a second; everyone else's are drawn a moment behind.
 */
import type { Role } from './level';
import { TEAMS } from './world';

/** A code stayed an old online room's for a day after it was opened (worker/venue/codes.ts still looks for them). */
export const GAME_FOR_MS = 24 * 60 * 60 * 1000;
/** A page sends where its character is this often. */
export const POS_MS = 66;
/** Others are drawn this far in the past, so their moves between messages look smooth. */
export const SHOW_BEHIND_MS = 110;

export const SLOTS = TEAMS * 2;
export const teamOf = (slot: number) => Math.floor(slot / 2);
export const roleOf = (slot: number): Role => (slot % 2) as Role;
export const slotOf = (team: number, role: Role) => team * 2 + role;

/**
 * Each team's shades: every Sol is a shade of gold and every Nox a shade of night blue,
 * so you can tell which team is which.
 */
export const TEAM_COLORS: { sol: { name: string; color: string }; nox: { name: string; color: string } }[] = [
  { sol: { name: 'Sunflower', color: '#ffc93c' }, nox: { name: 'Midnight', color: '#4656c8' } },
  { sol: { name: 'Bumblebee', color: '#f2a900' }, nox: { name: 'Indigo', color: '#6b46c1' } },
  { sol: { name: 'Marigold', color: '#ff8f1f' }, nox: { name: 'Twilight', color: '#2f80c0' } },
  { sol: { name: 'Lemon', color: '#f3e45a' }, nox: { name: 'Lavender', color: '#8f84e8' } },
];
export const teamName = (team: number) => `${TEAM_COLORS[team]!.sol.name} & ${TEAM_COLORS[team]!.nox.name}`;
export const colorOf = (team: number, role: Role) => (role === 0 ? TEAM_COLORS[team]!.sol.color : TEAM_COLORS[team]!.nox.color);

/**
 * Where a character is: x, y, vx, vy (tiles, tiles a second) and flags. Sent as a short
 * array, fifteen times a second for each player.
 */
export type Pos = [number, number, number, number, number];
export const FACE_LEFT = 1;
export const GROUND = 2;
/** Dead, waiting to come back: drawn as a puff, presses nothing. */
export const DEAD = 4;

const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function parsePos(v: unknown): Pos | null {
  if (!Array.isArray(v) || v.length !== 5) return null;
  if (!v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000)) return null;
  if (!int(v[4], 0, 15)) return null;
  return v.map((n: number, i) => (i < 4 ? Math.round(n * 1000) / 1000 : n)) as Pos;
}
