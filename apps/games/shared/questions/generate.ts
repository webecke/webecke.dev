/**
 * 36 Questions' own question maker: the players answer a few setup questions (who they
 * are to each other, the mood, how deep, which topics, how many) and it deals a fresh
 * deck from a few hundred possible questions. No React, no network: it all runs on the
 * phone, from a seed, so the same setup and seed always deal the same deck.
 *
 * Each template is one question with an optional slot (`{x}`) and the words that can fill
 * it, how deep it goes (1 easy, 2 personal, 3 close), its topic, its tone (fun or warm)
 * and, for a few, who it's for (`who`): "your first impression of me" makes no sense to
 * your mom, and only couples get the romantic ones.
 */
import { SET_NAMES, type Closer } from './packs';

export const RELATIONS = ['new', 'dating', 'partners', 'friends', 'family', 'coworkers'] as const;
export type Relation = (typeof RELATIONS)[number];
export const VIBES = ['playful', 'balanced', 'heartfelt'] as const;
export type Vibe = (typeof VIBES)[number];
export const DEPTHS = ['light', 'medium', 'deep'] as const;
export type Depth = (typeof DEPTHS)[number];
export const TOPICS = ['little', 'memories', 'dreams', 'values', 'places', 'fun', 'us', 'work'] as const;
export type Topic = (typeof TOPICS)[number];
export const LENGTHS = [12, 24, 36] as const;
export type Length = (typeof LENGTHS)[number];

export const RELATION_INFO: Record<Relation, { name: string; line: string }> = {
  new: { name: 'Just met', line: 'New friends, new neighbors' },
  dating: { name: 'Dating', line: 'Early days' },
  partners: { name: 'Partners', line: 'A couple, any length' },
  friends: { name: 'Friends', line: 'You know each other well' },
  family: { name: 'Family', line: 'Fine for kids too' },
  coworkers: { name: 'Coworkers', line: 'Friendly, not too personal' },
};

export const VIBE_INFO: Record<Vibe, { name: string; line: string }> = {
  playful: { name: 'Playful', line: 'More laughs' },
  balanced: { name: 'Balanced', line: 'A bit of both' },
  heartfelt: { name: 'Heartfelt', line: 'More feelings' },
};

export const DEPTH_INFO: Record<Depth, { name: string; line: string }> = {
  light: { name: 'Keep it light', line: 'Easy all the way' },
  medium: { name: 'Somewhere real', line: 'Personal by the end' },
  deep: { name: 'All the way', line: 'Close and honest' },
};

export const TOPIC_INFO: Record<Topic, string> = {
  little: 'Little things',
  memories: 'Memories',
  dreams: 'Dreams and plans',
  values: 'What matters',
  places: 'Food and places',
  fun: 'Silly what-ifs',
  us: 'The two of you',
  work: 'Work and school',
};

/** What the players picked before the deck was dealt. */
export interface Setup {
  relation: Relation;
  vibe: Vibe;
  depth: Depth;
  /** The topics to draw from; none picked means all of them. */
  topics: Topic[];
  length: Length;
}

export const DEFAULT_SETUP: Setup = { relation: 'friends', vibe: 'balanced', depth: 'medium', topics: [], length: 36 };

type Level = 1 | 2 | 3;
type Tone = 'fun' | 'warm';

export interface Template {
  topic: Topic;
  depth: Level;
  tone: Tone;
  text: string;
  /** What can go in `{x}`, if the text has it. */
  fill?: readonly string[];
  /** Who it's for; everyone when left out. */
  who?: readonly Relation[];
}

const CLOSE: Relation[] = ['friends', 'partners', 'family'];
const ROMANCE: Relation[] = ['dating', 'partners'];
const NOT_FAMILY: Relation[] = ['new', 'dating', 'partners', 'friends', 'coworkers'];
const NOT_WORK: Relation[] = ['new', 'dating', 'partners', 'friends', 'family'];

const t = (topic: Topic, depth: Level, tone: Tone, text: string, fill?: readonly string[], who?: readonly Relation[]): Template => ({ topic, depth, tone, text, fill, who });

/** Every question the maker can ask. */
export const TEMPLATES: readonly Template[] = [
  // Little things: tastes, habits, everyday life.
  t('little', 1, 'fun', 'What’s your go-to {x}?', ['comfort food', 'coffee or tea order', 'road-trip snack', 'karaoke song', 'weekend breakfast', 'way to unwind after a long day']),
  t('little', 1, 'fun', 'What’s a {x} you think is seriously underrated?', ['movie', 'snack', 'holiday', 'color', 'game', 'day of the week', 'vegetable']),
  t('little', 1, 'warm', 'What’s the last {x} that made you smile?', ['message you got', 'thing you saw outside', 'video you watched', 'thing someone said to you']),
  t('little', 1, 'warm', 'What’s a small thing you’d buy again in a heartbeat?'),
  t('little', 1, 'fun', 'Describe your ideal {x}.', ['Sunday morning', 'rainy afternoon', 'snow day', 'late-night snack', 'birthday', 'day off']),
  t('little', 1, 'warm', 'What’s something you’re {x} right now?', ['excited about', 'curious about', 'weirdly into', 'looking forward to']),
  t('little', 1, 'fun', 'What’s a {x} you can’t stand, and one you love?', ['sound', 'smell', 'texture', 'kind of weather']),
  t('little', 1, 'fun', 'Morning person or night owl? What’s the best hour of your day?'),
  t('little', 2, 'warm', 'What habit of yours are you proudest of keeping?'),
  t('little', 2, 'warm', 'What’s a small routine that keeps you steady?'),
  t('little', 2, 'fun', 'What’s something you do differently from everyone else you know?'),
  t('little', 2, 'warm', 'What’s a little thing someone does that makes you feel cared for?'),
  t('little', 2, 'warm', 'What do you always notice about people right away?'),
  t('little', 3, 'warm', 'What’s a small thing you do when you’re quietly having a hard time?'),
  t('little', 3, 'warm', 'What everyday moment do you think you’ll miss most someday?'),
  t('little', 3, 'warm', 'What’s a habit you’re trying to let go of, and why is it hard?'),

  // Memories.
  t('memories', 1, 'warm', 'What’s your favorite memory from {x}?', ['a birthday', 'a summer', 'a school trip', 'a holiday', 'the past year']),
  t('memories', 1, 'fun', 'What toy, game or show were you obsessed with as a kid?'),
  t('memories', 1, 'fun', 'What’s the most trouble you ever got into as a kid?'),
  t('memories', 1, 'warm', 'What’s a smell that takes you straight back to {x}?', ['being a kid', 'a certain place', 'a certain person']),
  t('memories', 1, 'fun', 'What’s the best {x} you’ve ever had?', ['birthday', 'vacation', 'snow day', 'surprise', 'road trip']),
  t('memories', 1, 'warm', 'What song takes you right back to a moment in your life?'),
  t('memories', 2, 'warm', 'What’s a moment from {x} that shaped who you are?', ['your childhood', 'your teens', 'the last few years']),
  t('memories', 2, 'warm', 'Who’s a teacher, coach or mentor who changed something for you?'),
  t('memories', 2, 'warm', 'What’s a day you’d love to live again, exactly as it was?'),
  t('memories', 2, 'warm', 'When did you surprise yourself?'),
  t('memories', 2, 'fun', 'What’s a story about you that always gets told at family get-togethers?'),
  t('memories', 2, 'fun', 'What did you believe as a kid that turned out to be completely wrong?'),
  t('memories', 3, 'warm', 'What’s a moment you wish you could go back and handle differently?'),
  t('memories', 3, 'warm', 'What’s a memory you hold onto when things get hard?'),
  t('memories', 3, 'warm', 'Who’s someone you’ve lost touch with that you still think about?'),
  t('memories', 3, 'warm', 'What’s something from your past you’ve made peace with?'),

  // Dreams and plans.
  t('dreams', 1, 'fun', 'If you could live anywhere for a year, where would you go?'),
  t('dreams', 1, 'fun', 'What’s something you’d love to learn just for fun?'),
  t('dreams', 1, 'fun', 'What’s at the top of your list of {x}?', ['places to see', 'foods to try', 'things to do someday', 'concerts or games to go to']),
  t('dreams', 1, 'fun', 'If you won a big prize tomorrow, what’s the first thing you’d do?'),
  t('dreams', 1, 'warm', 'What’s a skill you’d love to be amazing at by {x}?', ['next year', 'the end of the decade', 'the time you’re old and gray']),
  t('dreams', 2, 'warm', 'What does your life look like in five years if everything goes right?'),
  t('dreams', 2, 'warm', 'What’s a dream you had as a kid that you still kind of have?'),
  t('dreams', 2, 'warm', 'What’s something you want to build, make or start someday?'),
  t('dreams', 2, 'fun', 'What would you do with a whole year off, no strings attached?'),
  t('dreams', 2, 'warm', 'What’s a goal you’re chasing right now, and what’s the next step?'),
  t('dreams', 3, 'warm', 'What’s a dream you’ve been scared to say out loud?'),
  t('dreams', 3, 'warm', 'What’s holding you back from something you really want?'),
  t('dreams', 3, 'warm', 'What do you hope people say about your life when you’re old?'),
  t('dreams', 3, 'warm', 'If money and failing weren’t worries for a year, what would you chase?'),

  // What matters.
  t('values', 1, 'warm', 'What’s a quality you love seeing in other people?'),
  t('values', 1, 'fun', 'What’s an unpopular opinion you’ll happily stand up for?'),
  t('values', 1, 'warm', 'Who’s someone you look up to, and why?'),
  t('values', 1, 'warm', 'What’s a rule you live by, even if it’s a small one?'),
  t('values', 2, 'warm', 'What does a good friend do that most people forget to?'),
  t('values', 2, 'warm', 'What’s something you’ve changed your mind about?'),
  t('values', 2, 'warm', 'What does success mean to you right now?'),
  t('values', 2, 'warm', 'What are you grateful for that you usually take for granted?'),
  t('values', 2, 'warm', 'When do you feel most like yourself?'),
  t('values', 2, 'warm', 'What’s a lesson you learned the hard way?'),
  t('values', 3, 'warm', 'What’s a mistake that taught you more than any success?'),
  t('values', 3, 'warm', 'What do you need more of in your life right now?'),
  t('values', 3, 'warm', 'What does it take for you to really trust someone?'),
  t('values', 3, 'warm', 'What part of yourself are you working hardest to grow?'),
  t('values', 3, 'warm', 'What would you tell your {x}-year-old self?', ['ten', 'fifteen', 'eighteen']),

  // Food and places.
  t('places', 1, 'fun', 'What’s the best meal you’ve had {x}?', ['this year', 'on a trip', 'at someone’s home', 'for under ten dollars']),
  t('places', 1, 'fun', 'Beach, mountains, city or countryside: where do you recharge?'),
  t('places', 1, 'fun', 'What’s a food you’d happily eat every day for a month?'),
  t('places', 1, 'fun', 'Where’s the farthest you’ve ever been from home?'),
  t('places', 1, 'warm', 'What’s a place near home you think everyone should visit?'),
  t('places', 1, 'fun', 'If you could teleport anywhere for lunch today, where would you go?'),
  t('places', 2, 'warm', 'What’s a place that feels like home, even though it isn’t?'),
  t('places', 2, 'warm', 'What’s a trip that changed how you see things?'),
  t('places', 2, 'warm', 'What’s a dish that reminds you of someone you love?'),
  t('places', 2, 'warm', 'Where would you take someone to show them who you really are?'),
  t('places', 3, 'warm', 'Where do you go, for real or in your head, when you need some peace?'),
  t('places', 3, 'warm', 'What’s a place you’d love to go back to with someone you care about?'),

  // Silly what-ifs.
  t('fun', 1, 'fun', 'Would you rather {x}?', ['fly or be invisible', 'talk to animals or speak every language', 'live in the past or the future', 'always be a little too hot or a little too cold', 'have a rewind button or a pause button']),
  t('fun', 1, 'fun', 'If you were a {x}, which one would you be?', ['kitchen appliance', 'dessert', 'kind of weather', 'board game', 'dog breed']),
  t('fun', 1, 'fun', 'What’s the most useless talent you have?'),
  t('fun', 1, 'fun', 'Which fictional world would you move into tomorrow?'),
  t('fun', 1, 'fun', 'What song should play every time you walk into a room?'),
  t('fun', 1, 'fun', 'You can add one holiday to the calendar. What does it celebrate?'),
  t('fun', 2, 'fun', 'If your life were a movie, what genre would it be right now?'),
  t('fun', 2, 'fun', 'What would the title of your autobiography be?'),
  t('fun', 2, 'fun', 'You get to be famous for one thing. What is it?'),
  t('fun', 2, 'fun', 'You’re invisible for one afternoon. What do you get up to?'),
  t('fun', 2, 'warm', 'If you could ask your future self one question, what would it be?'),
  t('fun', 3, 'warm', 'If you could know one thing about your future, what would you want to know?'),
  t('fun', 3, 'warm', 'If you could live one year of your life over again, which would it be?'),

  // The two of you.
  t('us', 1, 'warm', 'What was your first impression of me?', undefined, NOT_FAMILY),
  t('us', 1, 'warm', 'What’s something you think we have in common?'),
  t('us', 1, 'fun', 'What’s a {x} you’d recommend to me?', ['book', 'show', 'song', 'place to eat', 'hobby']),
  t('us', 1, 'fun', 'What do you think I’m like on {x}?', ['a Monday morning', 'vacation', 'a long road trip', 'my birthday']),
  t('us', 1, 'warm', 'What’s something you’d like us to do together {x}?', ['this month', 'this year', 'someday']),
  t('us', 1, 'fun', 'Guess my {x}. Then find out how close you got.', ['favorite dessert', 'dream job', 'biggest pet peeve', 'go-to karaoke song']),
  t('us', 1, 'fun', 'What’s your idea of a perfect date?', undefined, ROMANCE),
  t('us', 1, 'fun', 'What’s your favorite thing our family does together?', undefined, ['family']),
  t('us', 2, 'warm', 'What’s something you’ve learned from me?', undefined, CLOSE),
  t('us', 2, 'warm', 'What’s a moment with me you remember really well?', undefined, CLOSE),
  t('us', 2, 'warm', 'What do you think I’m really good at?'),
  t('us', 2, 'warm', 'What’s something you’re curious about me?'),
  t('us', 2, 'fun', 'What do you think I was like at {x}? Then find out.', ['seven', 'twelve', 'sixteen']),
  t('us', 2, 'warm', 'What’s something you admire about me?'),
  t('us', 2, 'warm', 'When did you first feel a spark between us?', undefined, ROMANCE),
  t('us', 2, 'warm', 'What’s a family story you want to make sure never gets forgotten?', undefined, ['family']),
  t('us', 3, 'warm', 'What’s something about me you think most people miss?'),
  t('us', 3, 'warm', 'What’s one thing you’d want me to know about you that I don’t yet?'),
  t('us', 3, 'warm', 'What’s something you’d like more of between us?', undefined, CLOSE),
  t('us', 3, 'warm', 'When have you felt closest to me?', undefined, CLOSE),
  t('us', 3, 'warm', 'What do you hope we’re like {x} from now?', ['one year', 'five years', 'twenty years'], CLOSE),
  t('us', 3, 'warm', 'Finish this sentence about me: “I’m really glad you…”', undefined, NOT_WORK),
  t('us', 3, 'warm', 'What’s a promise you’d like to make me?', undefined, ['partners']),
  t('us', 3, 'warm', 'When do you feel most loved by me?', undefined, ['partners']),
  t('us', 3, 'warm', 'What’s something you hope I learn from our family?', undefined, ['family']),

  // Work and school.
  t('work', 1, 'fun', 'What was your first job, or the first thing you ever earned money for?'),
  t('work', 1, 'warm', 'What’s the best part of your {x}?', ['week', 'workday', 'school day']),
  t('work', 1, 'fun', 'What job would you be terrible at?'),
  t('work', 1, 'fun', 'If you could swap jobs with anyone for a week, who would it be?'),
  t('work', 2, 'warm', 'What’s something at work or school you’re quietly proud of?'),
  t('work', 2, 'warm', 'What kind of work makes you lose track of time?'),
  t('work', 2, 'warm', 'Who taught you the most about doing good work?'),
  t('work', 2, 'warm', 'What’s a risk you took for your work or studies that paid off?'),
  t('work', 3, 'warm', 'What would you do for work if money didn’t matter at all?'),
  t('work', 3, 'warm', 'What do you want your work to leave behind?'),
  t('work', 3, 'warm', 'When did you last feel out of your depth, and how did you handle it?'),
];

/** One question in a dealt deck: its words, and which template and depth it came from. */
export interface MadeQuestion {
  text: string;
  /** The template's index in TEMPLATES and the fill used: `12` or `12:3`. */
  key: string;
  depth: Level;
}

/** Which depths each of the three sets draws from, easiest first. */
const SET_DEPTHS: Record<Depth, [Level[], Level[], Level[]]> = {
  light: [[1], [1, 2], [2]],
  medium: [[1], [2], [2, 3]],
  deep: [[1, 2], [2], [3]],
};

/** A fast seeded random number generator: the same seed, the same numbers. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whether a template suits these two people. */
export function suits(template: Template, relation: Relation): boolean {
  return !template.who || template.who.includes(relation);
}

function render(index: number, fillIndex: number | null): MadeQuestion {
  const tpl = TEMPLATES[index]!;
  const text = fillIndex === null ? tpl.text : tpl.text.replace('{x}', tpl.fill![fillIndex]!);
  return { text, key: fillIndex === null ? String(index) : `${index}:${fillIndex}`, depth: tpl.depth };
}

/** The template a key came from. */
const templateOf = (key: string) => Number(key.split(':')[0]);

/**
 * Picks one question for a set: one that suits the two of them, at one of `depths`, on one
 * of their topics, from a template the deck hasn't used yet. Leans toward the vibe's tone
 * and away from topics already asked about. When nothing fits it lets go, in turn, of the
 * topics, then the depth, and only then repeats a template with other words.
 */
export function pickQuestion(setup: Setup, depths: readonly Level[], used: readonly string[], rand: () => number): MadeQuestion {
  const usedTemplates = new Set(used.map(templateOf));
  const usedKeys = new Set(used);
  const topicCount = new Map<Topic, number>();
  for (const key of used) {
    const topic = TEMPLATES[templateOf(key)]?.topic;
    if (topic) topicCount.set(topic, (topicCount.get(topic) ?? 0) + 1);
  }
  const topics = setup.topics.length ? new Set(setup.topics) : null;
  const near = (d: Level) => depths.some((x) => Math.abs(x - d) <= 1);
  const tries: ((tpl: Template, i: number) => boolean)[] = [
    (tpl, i) => !usedTemplates.has(i) && depths.includes(tpl.depth) && (!topics || topics.has(tpl.topic)),
    (tpl, i) => !usedTemplates.has(i) && depths.includes(tpl.depth),
    (tpl, i) => !usedTemplates.has(i) && near(tpl.depth),
    (_tpl, i) => !usedTemplates.has(i),
  ];
  for (const fits of tries) {
    const pool = TEMPLATES.map((tpl, i) => ({ tpl, i })).filter(({ tpl, i }) => suits(tpl, setup.relation) && fits(tpl, i));
    if (pool.length) {
      const { i, tpl } = weighted(pool, ({ tpl }) => toneWeight(tpl.tone, setup.vibe) / (1 + (topicCount.get(tpl.topic) ?? 0)), rand);
      return render(i, tpl.fill ? Math.floor(rand() * tpl.fill.length) : null);
    }
  }
  // Every template is used: a template again, with words the deck hasn't had.
  const spare: MadeQuestion[] = [];
  TEMPLATES.forEach((tpl, i) => {
    if (!suits(tpl, setup.relation) || !tpl.fill) return;
    tpl.fill.forEach((_, f) => {
      const q = render(i, f);
      if (!usedKeys.has(q.key)) spare.push(q);
    });
  });
  if (spare.length) return spare[Math.floor(rand() * spare.length)]!;
  return render(0, 0);
}

function toneWeight(tone: Tone, vibe: Vibe): number {
  if (vibe === 'playful') return tone === 'fun' ? 3 : 1;
  if (vibe === 'heartfelt') return tone === 'warm' ? 3 : 1;
  return 1;
}

function weighted<T>(items: T[], weight: (item: T) => number, rand: () => number): T {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let r = rand() * total;
  for (const item of items) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return items[items.length - 1]!;
}

/** A dealt deck's three sets, before it becomes a game (shared/questions/deck.ts). */
export interface MadeSets {
  setNames: [string, string, string];
  sets: [MadeQuestion[], MadeQuestion[], MadeQuestion[]];
  closer: Closer;
}

/** Deals a whole deck: `length` questions in three sets, each set a little deeper. */
export function makeSets(setup: Setup, seed: number): MadeSets {
  const rand = seeded(seed);
  const per = setup.length / 3;
  const used: string[] = [];
  const sets = SET_DEPTHS[setup.depth].map((depths) => {
    const set: MadeQuestion[] = [];
    for (let n = 0; n < per; n++) {
      const q = pickQuestion(setup, depths, used, rand);
      used.push(q.key);
      set.push(q);
    }
    // Easier ones first within a set, so it climbs as it goes.
    return set.map((q, i) => ({ q, i })).sort((a, b) => a.q.depth - b.q.depth || a.i - b.i).map(({ q }) => q);
  }) as [MadeQuestion[], MadeQuestion[], MadeQuestion[]];
  const setNames: [string, string, string] = setup.depth === 'light' ? ['Warming up', 'Getting into it', 'A little more'] : SET_NAMES;
  return { setNames, sets, closer: closerFor(setup) };
}

/** Which depths a set of a dealt deck draws from (for swapping one question). */
export function depthsFor(setup: Setup, set: number): readonly Level[] {
  return SET_DEPTHS[setup.depth][set] ?? [1];
}

/** How a dealt deck ends, by who's playing and the vibe. */
export function closerFor(setup: Setup): Closer {
  if (setup.relation === 'partners' || (setup.relation === 'dating' && setup.depth !== 'light'))
    return { text: 'Set the phone down and look at each other for one quiet minute. No talking.', seconds: 60 };
  if (setup.relation === 'family') return { text: 'Hug it out. Or a high five, if that’s more your style.' };
  if (setup.vibe === 'playful') return { text: 'Each of you pick your favorite answer the other one gave. Winner chooses the snacks.' };
  return { text: 'Each of you say one thing you liked hearing today.' };
}

/** A setup read back from storage, or null when it isn't one. */
export function parseSetup(raw: unknown): Setup | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (!(RELATIONS as readonly unknown[]).includes(s.relation)) return null;
  if (!(VIBES as readonly unknown[]).includes(s.vibe)) return null;
  if (!(DEPTHS as readonly unknown[]).includes(s.depth)) return null;
  if (!(LENGTHS as readonly unknown[]).includes(s.length)) return null;
  if (!Array.isArray(s.topics)) return null;
  const topics = TOPICS.filter((topic) => (s.topics as unknown[]).includes(topic));
  return { relation: s.relation as Relation, vibe: s.vibe as Vibe, depth: s.depth as Depth, length: s.length as Length, topics };
}
