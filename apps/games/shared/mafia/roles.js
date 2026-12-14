/**
 * Mafia's roles and game settings, for the page (the role gallery, the host's setup) and
 * the Worker (dealing, the rules). No React.
 *
 * Three sides: the **town** wins when every Mafia member and the Serial Killer are gone;
 * the **Mafia** wins when it's at least as big as everyone else left (and the Serial
 * Killer is gone); the **neutrals** play for themselves (the Jester wants to be voted
 * out, the Serial Killer to be the last one standing).
 */
export const ROLE_IDS = [
    'villager',
    'doctor',
    'detective',
    'vigilante',
    'bartender',
    'hunter',
    'mayor',
    'mafioso',
    'godfather',
    'jester',
    'killer',
];
export const isRoleId = (v) => typeof v === 'string' && ROLE_IDS.includes(v);
export const ROLES = {
    villager: {
        id: 'villager',
        name: 'Villager',
        team: 'town',
        short: 'No powers but a vote and a hunch.',
        card: 'You have no special powers, just your wits and your vote. Find the Mafia and vote them out before they take the town.',
        night: 'hunch',
        max: 20,
    },
    doctor: {
        id: 'doctor',
        name: 'Doctor',
        team: 'town',
        short: 'Protects one person each night from being killed.',
        card: 'Each night, choose someone to protect. If anyone tries to kill them tonight, they live. You can’t protect the same person two nights in a row.',
        night: 'protect',
        max: 2,
    },
    detective: {
        id: 'detective',
        name: 'Detective',
        team: 'town',
        short: 'Investigates one person each night: Mafia, killer, or innocent?',
        card: 'Each night, investigate someone. By morning you’ll know if they’re in the Mafia, a killer, or innocent. The Godfather fools you: he looks innocent.',
        night: 'investigate',
        max: 2,
    },
    vigilante: {
        id: 'vigilante',
        name: 'Vigilante',
        team: 'town',
        short: 'Has a bullet or two to take justice into their own hands.',
        card: 'You have a limited number of bullets. On any night, you may shoot someone. Choose carefully: shoot the wrong person and the town loses one of its own.',
        night: 'shoot',
        max: 1,
    },
    bartender: {
        id: 'bartender',
        name: 'Bartender',
        team: 'town',
        short: 'Pours someone a strong drink: they do nothing tonight.',
        card: 'Each night, pour someone a drink. They sleep it off and whatever they planned tonight doesn’t happen, even a Mafia member’s vote to kill.',
        night: 'block',
        max: 1,
    },
    hunter: {
        id: 'hunter',
        name: 'Hunter',
        team: 'town',
        short: 'When the Hunter dies, they take someone down with them.',
        card: 'If you die, by night or by vote, you get one last shot: take anyone you like down with you.',
        night: 'hunch',
        max: 1,
    },
    mayor: {
        id: 'mayor',
        name: 'Mayor',
        team: 'town',
        short: 'Can reveal themself in the day; then their vote counts twice.',
        card: 'During the day you can reveal that you’re the Mayor. From then on your vote counts twice, but everyone, the Mafia included, knows who you are.',
        night: 'hunch',
        max: 1,
    },
    mafioso: {
        id: 'mafioso',
        name: 'Mafioso',
        team: 'mafia',
        short: 'Knows the rest of the Mafia; together they kill one person each night.',
        card: 'You know who else is in the Mafia. Each night, vote with them on who to kill. By day, blend in. You win when the Mafia is as big as everyone else left.',
        night: 'mafia',
        max: 6,
    },
    godfather: {
        id: 'godfather',
        name: 'Godfather',
        team: 'mafia',
        short: 'Leads the Mafia: has the final say, and looks innocent to the Detective.',
        card: 'You lead the Mafia. Each night your pick is the one who dies, whatever the others vote. The Detective sees you as innocent.',
        night: 'mafia',
        max: 1,
    },
    jester: {
        id: 'jester',
        name: 'Jester',
        team: 'neutral',
        short: 'Wins by getting voted out. Act suspicious!',
        card: 'You win if the town votes you out. Act just suspicious enough. If you die any other way, you lose.',
        night: 'hunch',
        max: 1,
    },
    killer: {
        id: 'killer',
        name: 'Serial Killer',
        team: 'neutral',
        short: 'Kills one person each night and wins by being the last one standing.',
        card: 'You’re on nobody’s side. Each night, kill someone. You win if you outlast everyone, Mafia included.',
        night: 'kill',
        max: 1,
    },
};
export const SPECIAL_ROLES = ROLE_IDS.filter((r) => r !== 'villager');
export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 20;
/** Seconds, or 0 for no timer. */
export const DAY_TIMERS = [0, 120, 180, 300, 480];
export const NIGHT_TIMERS = [0, 45, 60, 90, 120];
export const DEFAULT_SETTINGS = {
    roles: suggestRoles(7),
    hostPlays: true,
    reveal: 'role',
    dayTimer: 0,
    nightTimer: 60,
    vote: 'majority',
    firstNightKill: true,
    doctorSelf: false,
    bullets: 1,
};
/** No special roles at all. */
export function noRoles() {
    return Object.fromEntries(SPECIAL_ROLES.map((r) => [r, 0]));
}
/**
 * A good setup for this many players: about a quarter Mafia (a Godfather once there are
 * two), then the town's roles in order of how much they add, then the neutrals.
 */
export function suggestRoles(players) {
    const n = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, Math.floor(players)));
    const roles = noRoles();
    const mafia = Math.max(1, Math.round(n / 4));
    roles.godfather = mafia >= 2 ? 1 : 0;
    roles.mafioso = mafia - roles.godfather;
    roles.doctor = 1;
    if (n >= 5)
        roles.detective = 1;
    if (n >= 8)
        roles.jester = 1;
    if (n >= 9)
        roles.vigilante = 1;
    if (n >= 10)
        roles.mayor = 1;
    if (n >= 11)
        roles.bartender = 1;
    if (n >= 13)
        roles.hunter = 1;
    if (n >= 15)
        roles.killer = 1;
    if (n >= 17)
        roles.detective = 2;
    if (n >= 19)
        roles.doctor = 2;
    return roles;
}
export const specialCount = (roles) => SPECIAL_ROLES.reduce((s, r) => s + roles[r], 0);
export const mafiaCount = (roles) => roles.mafioso + roles.godfather;
/** Why a game can't start with these settings and this many players, or null if it can. */
export function setupProblem(settings, players) {
    if (players < MIN_PLAYERS)
        return `It takes at least ${MIN_PLAYERS} players. ${players === 1 ? '1 is' : `${players} are`} here.`;
    if (players > MAX_PLAYERS)
        return `At most ${MAX_PLAYERS} can play.`;
    const mafia = mafiaCount(settings.roles);
    if (mafia < 1)
        return 'Add at least one Mafia member (a Mafioso or the Godfather).';
    const specials = specialCount(settings.roles);
    if (specials > players)
        return `That’s ${specials} roles for ${players} players. Take some out.`;
    // The Mafia starts smaller than everyone else, or it has won before it begins.
    if (mafia * 2 >= players)
        return `${mafia} Mafia for ${players} players is too many: they’d win at once.`;
    if (settings.roles.killer > 0 && players - mafia - 1 < 2)
        return 'Too few town players for a Serial Killer as well.';
    return null;
}
/** Settings from the page, or null if they aren't settings. */
export function parseSettings(raw) {
    if (!raw || typeof raw !== 'object')
        return null;
    const s = raw;
    const rolesIn = s.roles;
    if (!rolesIn || typeof rolesIn !== 'object')
        return null;
    const roles = noRoles();
    for (const r of SPECIAL_ROLES) {
        const n = rolesIn[r] ?? 0;
        if (!Number.isInteger(n) || n < 0 || n > ROLES[r].max)
            return null;
        roles[r] = n;
    }
    if (typeof s.hostPlays !== 'boolean' || typeof s.firstNightKill !== 'boolean' || typeof s.doctorSelf !== 'boolean')
        return null;
    if (s.reveal !== 'role' && s.reveal !== 'team' && s.reveal !== 'none')
        return null;
    if (s.vote !== 'majority' && s.vote !== 'plurality')
        return null;
    if (!DAY_TIMERS.includes(s.dayTimer))
        return null;
    if (!NIGHT_TIMERS.includes(s.nightTimer))
        return null;
    if (s.bullets !== 1 && s.bullets !== 2 && s.bullets !== 3)
        return null;
    return {
        roles,
        hostPlays: s.hostPlays,
        reveal: s.reveal,
        dayTimer: s.dayTimer,
        nightTimer: s.nightTimer,
        vote: s.vote,
        firstNightKill: s.firstNightKill,
        doctorSelf: s.doctorSelf,
        bullets: s.bullets,
    };
}
