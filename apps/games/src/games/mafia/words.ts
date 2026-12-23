/**
 * Mafia's words: what the narrator says when someone dies, what each role is asked at
 * night, and what the town hears at dawn and dusk. Flavor lines are picked by a hash of
 * the game, the day and the person, so every phone shows the same one.
 */
import type { DeathCause, Finding, GameView, NewsItem, Note } from '../../../shared/mafia/online';
import { ROLES, type NightAction, type Team, type Winner } from '../../../shared/mafia/roles';

function pick<T>(list: readonly T[], seed: string): T {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return list[(h >>> 0) % list.length]!;
}

const DEATHS: Record<DeathCause, readonly string[]> = {
  night: [
    '{n} was found face down in the fountain.',
    '{n} went out for cigarettes and never came back.',
    '{n} is sleeping with the fishes.',
    'The milkman found {n} on the doorstep at dawn.',
    '{n} took a long walk off a short pier.',
    '{n}’s porch light is still on, but nobody’s home.',
    'A black sedan idled outside {n}’s house all night. Now it’s gone, and so is {n}.',
    '{n} answered a knock at midnight. Big mistake.',
  ],
  vote: [
    'The town has spoken: {n} is run out of town.',
    'The gavel falls. {n} is voted out.',
    '{n} is marched to the town line and told never to come back.',
    'By order of the town, {n} is on the next train out.',
  ],
  hunter: ['With their last breath, the Hunter takes {n} with them.', 'One shot rings out. {n} goes down with the Hunter.'],
  left: ['{n} packed their bags and left town.'],
};

export function deathLine(game: Pick<GameView, 'code' | 'round' | 'day'>, name: string, how: DeathCause): string {
  return pick(DEATHS[how], `${game.code}:${game.round}:${game.day}:${name}:${how}`).replaceAll('{n}', name);
}

/** "Ann", "Ann and Ben", "Ann, Ben and Cat". */
export function listNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

export const TEAM_WORDS: Record<Team, string> = { town: 'on the town’s side', mafia: 'in the Mafia', neutral: 'on nobody’s side' };

/** What the town learns about who they were. */
export function whoTheyWere(item: Extract<NewsItem, { k: 'died' }>, name: string): string {
  if (item.role) return `${name} was the ${ROLES[item.role].name}.`;
  if (item.team) return `${name} was ${TEAM_WORDS[item.team]}.`;
  return 'Nobody knows who they really were.';
}

/** One line of news, as the town hears it. `name` looks up a player by key. */
export function newsLine(item: NewsItem, game: Pick<GameView, 'code' | 'round' | 'day'>, name: (key: string) => string): string {
  switch (item.k) {
    case 'dawn':
      return `The sun rises on day ${item.day}.`;
    case 'dusk':
      return item.day === 1 ? 'Night falls on the town for the first time.' : `Night ${item.day} falls on the town.`;
    case 'died':
      return deathLine(game, name(item.who), item.how);
    case 'quiet':
      return 'A quiet night. Everyone woke up.';
    case 'drink':
      return item.n === 1 ? 'The Bartender poured someone a drink last night.' : `The Bartender poured ${item.n} drinks last night.`;
    case 'survived':
      return item.who?.length
        ? `Someone came for ${listNames(item.who.map(name))} in the night… but the Doctor saved ${item.who.length === 1 ? 'them' : 'them all'}.`
        : 'Someone was attacked in the night… but somebody saved them.';
    case 'spared':
      return {
        tie: 'The vote is tied. Nobody leaves town today.',
        short: 'Not enough of the town agrees. Nobody leaves today.',
        skip: 'The town holds its fire today.',
        nobody: 'Nobody voted. Nobody leaves.',
      }[item.why];
    case 'mayor':
      return `${name(item.who)} stands up: “I’m the Mayor.” Their vote counts twice now.`;
    case 'aim':
      return `${name(item.who)} was the Hunter, and takes aim with their last breath…`;
    case 'held':
      return `${name(item.who)} holds their fire.`;
  }
}

/** What the narrator voice says: the news, with who the dead were. */
export function narration(game: GameView, name: (key: string) => string): string[] {
  const lines: string[] = [];
  for (const item of game.news) {
    lines.push(newsLine(item, game, name));
    if (item.k === 'died') lines.push(whoTheyWere(item, name(item.who)));
  }
  if (game.phase === 'night') lines.push('Close your eyes… and make your move on your phone.');
  if (game.phase === 'day') lines.push('Talk it over. Then vote.');
  return lines;
}

/** The night's question for each role, and what passing is called. */
export const ACTION_WORDS: Record<NightAction, { ask: string; pass: string; hint: string; verb: string }> = {
  protect: { ask: 'Who will you protect tonight?', pass: 'Nobody tonight', hint: 'If anyone tries to kill them, they live.', verb: 'protects' },
  investigate: { ask: 'Who will you investigate?', pass: 'Take the night off', hint: 'You’ll know what they are by morning.', verb: 'investigates' },
  shoot: { ask: 'Who gets your bullet?', pass: 'Hold your fire', hint: 'Bullets don’t come back. Be sure.', verb: 'shoots' },
  block: { ask: 'Who gets a drink tonight?', pass: 'Close the bar early', hint: 'They’ll sleep through whatever they had planned.', verb: 'pours a drink for' },
  kill: { ask: 'Who dies tonight?', pass: 'Spare them all', hint: 'Nobody can tell you no.', verb: 'goes after' },
  mafia: { ask: 'Who should the Mafia kill?', pass: 'No hit tonight', hint: 'The family decides together. The Godfather has the last word.', verb: 'wants dead' },
  hunch: { ask: 'Who do you suspect?', pass: 'Just sleep', hint: 'Only you see this. Everyone taps at night, so nobody can tell who has a power.', verb: 'suspects' },
};

export const FINDING_WORDS: Record<Finding, string> = {
  mafia: 'is in the Mafia!',
  killer: 'is a cold-blooded killer!',
  innocent: 'seems innocent.',
};

/** A private message, in words. */
export function noteLine(note: Note, name: (key: string) => string): string {
  switch (note.k) {
    case 'found':
      return `${name(note.target)} ${FINDING_WORDS[note.result]}`;
    case 'blocked':
      return 'The Bartender poured you one too many. You slept through the night.';
    case 'saved':
      return `You saved ${name(note.target)}! Someone came for them in the night.`;
    case 'attacked':
      return 'Someone came for you in the night… but you were saved.';
  }
}

export const WINNER_WORDS: Record<Winner, { title: string; line: string; team: Team }> = {
  town: { title: 'The town is safe', line: 'Every last killer is gone. The streets are quiet again.', team: 'town' },
  mafia: { title: 'The Mafia runs this town', line: 'The family outnumbers the rest. Nobody dares say a word.', team: 'mafia' },
  killer: { title: 'The Serial Killer stands alone', line: 'One by one, they all fell. Only the killer is left.', team: 'neutral' },
  jester: { title: 'The Jester gets the last laugh', line: 'The town voted out the one person who wanted it.', team: 'neutral' },
  nobody: { title: 'Nobody survived', line: 'The town is empty. The wind blows through the streets.', team: 'neutral' },
};
