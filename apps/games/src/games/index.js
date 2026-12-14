import { GAME_FAMILIES, GAME_IDS } from '../../shared/games';
import { BirdleIcon } from './birdle/Bird';
import { ChessIcon } from './chess/ChessIcon';
import { DashIcon } from './dash/Sprites';
import { MafiaIcon } from './mafia/MafiaIcon';
import { ParryIcon } from './parry/ParryIcon';
import { RunesIcon } from './runes/art';
import { SumoIcon } from './sumo/SumoIcon';
import { SlingerIcon } from './slinger/SlingerIcon';
import { TackIcon } from './tack/TackIcon';
import { TilesIcon } from './tiles/TilesIcon';
import { WeaveIcon } from './weave/Art';
import { WaddleIcon } from './waddle/WaddleIcon';
/** A game's family: puzzle, arcade, turn based or party. */
export function familyOf(game) {
    return GAME_FAMILIES[game.id];
}
/** The app's own look, for the games list and any game without a theme of its own. */
export const CARNIVAL = { name: 'carnival', color: '#b3122e' };
/** Which look a page wears: the game whose pages these are, or the carnival. */
export function themeFor(path) {
    const slug = path.split('/')[1];
    return GAMES.find((g) => g.slug === slug)?.theme ?? CARNIVAL;
}
/** What the page shows of each game. Every game in shared/games.ts has to be here. */
const PAGES = {
    waddle: {
        slug: 'waddles',
        name: 'Waddles',
        tagline: 'A logic puzzle: one penguin per row, column and color of ice.',
        Icon: WaddleIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'polar', color: '#0b4f6c' },
    },
    birdle: {
        slug: 'birdle',
        name: 'Birdle',
        tagline: 'A word game: hatch the hidden five-letter word in six tries.',
        Icon: BirdleIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'meadow', color: '#2e6b34' },
    },
    dash: {
        slug: 'dash',
        name: 'Dungeon Dash',
        tagline: 'A quick dungeon crawl: fight your way down, floor after floor. How deep can you go?',
        Icon: DashIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'dungeon', color: '#3a3631' },
    },
    parry: {
        slug: 'parry',
        name: 'Parry',
        tagline: 'Block every attack right on time. It only gets faster.',
        Icon: ParryIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'arena', color: '#27324d' },
    },
    slinger: {
        slug: 'slinger',
        name: 'Spell Slinger',
        tagline: 'Draw runes to blast the creatures marching at you, wave after wave.',
        Icon: SlingerIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'arcane', color: '#5b2a86' },
    },
    tiles: {
        slug: 'tiles',
        name: 'Tiles',
        tagline: 'Tap the dark piano keys as they scroll down. They keep getting faster.',
        Icon: TilesIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'recital', color: '#1d1a2b' },
    },
    weave: {
        slug: 'weave',
        name: 'Spellweave',
        tagline: 'Match gems to cast spells and hold back the rising hex. Each shape is a different spell.',
        Icon: WeaveIcon,
        players: { min: 1, max: 1 },
        theme: { name: 'grimoire', color: '#1e5b45' },
    },
    chess: {
        slug: 'chess',
        name: 'Chess',
        tagline: 'Play anyone online: start a game, share the link, take turns.',
        Icon: ChessIcon,
        players: { min: 2, max: 2 },
        theme: { name: 'club', color: '#1c1a17' },
    },
    mafia: {
        slug: 'mafia',
        name: 'Mafia',
        tagline: 'The party game of lies: find the killers before they find you. 4 to 20 players, each on their phone.',
        Icon: MafiaIcon,
        players: { min: 4, max: 20 },
        theme: { name: 'noir', color: '#3f0a14' },
    },
    tack: {
        slug: 'tack',
        name: 'Tack',
        tagline: 'Tic-tac-toe and ultimate tic-tac-toe: play the computer, a friend, or anyone online.',
        Icon: TackIcon,
        players: { min: 1, max: 2 },
        theme: { name: 'chalkboard', color: '#5e4029' },
    },
    runes: {
        slug: 'runes',
        name: 'Rune Duel',
        tagline: 'Wizards cast at once: bluff, block and blast. Duel one rival or brawl with four, online or on one phone.',
        Icon: RunesIcon,
        players: { min: 1, max: 4 },
        theme: { name: 'sanctum', color: '#3a1608' },
    },
    sumo: {
        slug: 'sumo',
        name: 'Goat Sumo',
        tagline: 'Two goats, one ring, one phone between you. Wind up, charge, shove them out.',
        Icon: SumoIcon,
        players: { min: 1, max: 2 },
        theme: { name: 'dohyo', color: '#7a3b1e' },
    },
};
/** Every game, in the order shared/games.ts lists them: the front page's order. */
export const GAMES = GAME_IDS.map((id) => ({ id, ...PAGES[id] }));
