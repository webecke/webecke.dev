/**
 * How many people play each game, and the front page's sections by player count. No React.
 *
 * A game's section comes from the most people who can play it at once, so a game that
 * can also be played against the computer still sits with the games it's made for:
 * Tack (1 to 2) is a two-player game, Rune Duel (1 to 4) a four-player one.
 */
export const GROUPS = ['solo', 'two', 'four', 'party'];
export const GROUP_INFO = {
    solo: { name: 'Solo', blurb: 'Just you: a puzzle a day, or a run for the high score.' },
    two: { name: 'Two players', blurb: 'Head to head, online or passing one phone.' },
    four: { name: 'Four players', blurb: 'Gather round: up to four, online or on one phone.' },
    party: { name: 'Party', blurb: 'A whole room, everyone on their own phone.' },
};
/** The front page's section for a game. */
export function groupOf({ max }) {
    if (max <= 1)
        return 'solo';
    if (max <= 2)
        return 'two';
    if (max <= 4)
        return 'four';
    return 'party';
}
/** "1 player", "2 players", "1–4 players". */
export function playersLabel({ min, max }) {
    if (min === max)
        return `${min} ${min === 1 ? 'player' : 'players'}`;
    return `${min}–${max} players`;
}
/** The sections in order, each with its games in their own order, leaving out empty ones. */
export function grouped(games) {
    return GROUPS.map((group) => ({ group, games: games.filter((g) => groupOf(g.players) === group) })).filter((s) => s.games.length > 0);
}
