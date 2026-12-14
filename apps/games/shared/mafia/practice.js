/**
 * Practice games: you play a role you pick, on your own phone, against computer
 * townsfolk. The real rules run on the phone (room.ts); nothing goes to the server and
 * nothing is recorded. The page calls `botMove` every so often, so the others seem to
 * think, and `timeout` when a clock runs out.
 *
 * The computer players are simple: they act at random within the rules, the Mafia agrees
 * on one victim and never votes for its own, a Detective votes for someone they found
 * out, and votes tend to pile up on whoever already has some.
 */
import { MAX_PLAYERS, MIN_PLAYERS, ROLES, suggestRoles } from './roles';
import { act, chat, createRoom, join, nightAction, nightTargets, ready, setSettings, shoot, start, vote } from './room';
/** How many are in a practice town, you included. */
export const PRACTICE_SIZE = 9;
/** Your seat in a practice game. */
export const PRACTICE_YOU = { id: 'you', name: 'You', picture: null };
/** Every practice game has this code: there's nothing to share. */
export const PRACTICE_CODE = 'PRCT';
const BOT_NAMES = [
    'Vinnie', 'Rosa', 'Sal', 'Lucky', 'Dot', 'Frankie', 'Mae', 'Tommy', 'Gloria', 'Nico',
    'Bea', 'Eddie', 'Lou', 'Pearl', 'Sonny', 'Hazel', 'Mickey', 'Iris', 'Gus',
];
const isBot = (p) => p.id.startsWith('bot:');
const isMafia = (r) => r !== null && ROLES[r].team === 'mafia';
const pickOne = (list, rand) => list[Math.floor(rand() * list.length)];
/** The suggested setup for the town, with the role you picked in it. */
export function practiceSettings(role, size = PRACTICE_SIZE) {
    const roles = suggestRoles(size);
    if (role !== 'villager' && roles[role] === 0) {
        // Swap a Mafioso for the Godfather rather than make the Mafia bigger.
        if (role === 'godfather' && roles.mafioso > 0)
            roles.mafioso--;
        roles[role] = 1;
    }
    if (role === 'mafioso' && roles.mafioso === 0) {
        roles.godfather = 0;
        roles.mafioso = 1;
    }
    return { roles, hostPlays: true, reveal: 'role', dayTimer: 0, nightTimer: 0, vote: 'plurality', firstNightKill: true, doctorSelf: false, bullets: 1 };
}
/** A practice game at its first night's role cards, with you holding `role`. */
export function startPractice(role, ctx, you = PRACTICE_YOU, size = PRACTICE_SIZE) {
    const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, size));
    let d = createRoom({ code: PRACTICE_CODE, host: you, ctx });
    const names = [...BOT_NAMES];
    for (let i = names.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rand() * (i + 1));
        [names[i], names[j]] = [names[j], names[i]];
    }
    for (let i = 1; i < n; i++)
        d = must(join(d, { id: `bot:${i}`, name: names[i - 1], picture: null }, ctx));
    d = must(setSettings(d, you, practiceSettings(role, n), ctx));
    d = must(start(d, you, ctx));
    // Deal you the role you picked: swap cards with whoever got it.
    const me = d.players.find((p) => p.id === you.id);
    const other = d.players.find((p) => p.role === role);
    if (me.role !== role && other) {
        const mine = me.role;
        d = { ...d, players: d.players.map((p) => (p === me ? { ...p, role } : p === other ? { ...p, role: mine } : p)) };
    }
    return d;
}
function must(c) {
    if ('error' in c)
        throw new Error(c.error);
    return c.data;
}
/** The next computer player's move, or null if none of them has anything to do. */
export function botMove(d, ctx) {
    const bots = d.players.filter(isBot);
    switch (d.phase) {
        case 'roles': {
            const b = bots.find((p) => !p.ready);
            return b ? ready(d, b, ctx) : null;
        }
        case 'night': {
            const b = bots.find((p) => p.alive && !(p.key in d.acts));
            return b ? nightMove(d, b, ctx) : null;
        }
        case 'day': {
            const b = bots.find((p) => p.alive && !(p.key in d.votes));
            return b ? vote(d, b, dayVote(d, b, ctx.rand), ctx) : null;
        }
        case 'hunter': {
            const b = d.hunter ? bots.find((p) => p.key === d.hunter.key) : undefined;
            if (!b)
                return null;
            const targets = d.players.filter((p) => p.alive && p !== b);
            return shoot(d, b, ctx.rand() < 0.8 && targets.length ? pickOne(targets, ctx.rand).key : null, ctx);
        }
        default:
            return null;
    }
}
function nightMove(d, b, ctx) {
    const targets = nightTargets(d, b);
    if (targets.length === 0)
        return act(d, b, null, ctx);
    const action = nightAction(d, b);
    if (action === 'mafia') {
        // The family sticks together: the first to pick sets the victim, and says so.
        const agreed = d.players.find((p) => isMafia(p.role) && p.alive && d.acts[p.key]);
        const target = agreed && targets.includes(d.acts[agreed.key]) ? d.acts[agreed.key] : pickOne(targets, ctx.rand);
        if (!agreed) {
            const name = d.players.find((p) => p.key === target).name;
            const said = chat(d, b, pickOne(WHISPERS, ctx.rand).replace('{name}', name), ctx);
            if ('data' in said)
                return act(said.data, b, target, ctx);
        }
        return act(d, b, target, ctx);
    }
    // A Vigilante doesn't waste the bullet on a whim.
    if (action === 'shoot' && ctx.rand() < 0.65)
        return act(d, b, null, ctx);
    return act(d, b, pickOne(targets, ctx.rand), ctx);
}
const WHISPERS = ['Let’s pay {name} a visit.', '{name}. Tonight.', 'I don’t like the way {name} looks at us.', '{name} knows too much.'];
function dayVote(d, b, rand) {
    const others = d.players.filter((p) => p.alive && p !== b && !(isMafia(b.role) && isMafia(p.role)));
    if (others.length === 0)
        return 'skip';
    // A Detective who found a killer votes for them.
    const found = (d.notes[b.key] ?? []).find((n) => n.k === 'found' && n.result !== 'innocent' && others.some((p) => p.key === n.target));
    if (found && found.k === 'found')
        return found.target;
    if (rand() < 0.1)
        return 'skip';
    // Votes snowball: most often join whoever has the most so far.
    const tally = new Map();
    for (const t of Object.values(d.votes))
        if (others.some((p) => p.key === t))
            tally.set(t, (tally.get(t) ?? 0) + 1);
    const leader = [...tally].sort((a, c) => c[1] - a[1])[0];
    if (leader && rand() < 0.65)
        return leader[0];
    return pickOne(others, rand).key;
}
