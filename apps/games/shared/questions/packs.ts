/**
 * 36 Questions' ready-made packs. No React.
 *
 * Each pack is three sets of 12 questions that go a little deeper each set, in the spirit
 * of the psychology study on questions that bring two people closer. The questions are
 * our own: none is copied from the study. Every pack ends with a small closing moment
 * (`closer`), some with a timer.
 */

export const PACK_IDS = ['classic', 'dates', 'partners', 'friends', 'family', 'fun'] as const;
export type PackId = (typeof PACK_IDS)[number];

export function isPackId(id: unknown): id is PackId {
  return typeof id === 'string' && (PACK_IDS as readonly string[]).includes(id);
}

/** How a game ends: a last thing to do together, sometimes timed. */
export interface Closer {
  text: string;
  /** Seconds on the timer, if it has one. */
  seconds?: number;
}

export interface Pack {
  name: string;
  /** Who it's for, in a line. */
  blurb: string;
  /** The three sets' names. */
  setNames: [string, string, string];
  sets: [string[], string[], string[]];
  closer: Closer;
}

/** What most decks call their three sets. */
export const SET_NAMES: [string, string, string] = ['Warming up', 'Getting into it', 'Going deeper'];

export const PACKS: Record<PackId, Pack> = {
  classic: {
    name: 'The Classic',
    blurb: 'For any two people who want to get closer. Starts easy, ends somewhere real.',
    setNames: SET_NAMES,
    sets: [
      [
        'If you could swap lives with anyone for a single day, whose would you pick and why?',
        'What’s a small thing that reliably makes your day better?',
        'What did you want to be when you grew up, and how close did you get?',
        'If you had one extra free hour every day, what would you fill it with?',
        'What’s something you’re weirdly good at?',
        'Describe your perfect Saturday, from the moment you wake up.',
        'What’s a song that instantly takes you back to a certain time in your life?',
        'Who in your life makes you laugh the hardest?',
        'What’s the best piece of advice anyone has ever given you?',
        'If you could master one skill overnight, what would it be?',
        'What’s a place you’ve been that you still think about?',
        'What’s something you’ve changed your mind about in the last few years?',
      ],
      [
        'What’s a memory from childhood that still makes you smile?',
        'What are you proud of that most people don’t know about?',
        'When do you feel most like yourself?',
        'What’s something you’re working on in yourself right now?',
        'What does a good friend do that most people forget to?',
        'What’s a lesson you learned the long way round?',
        'If you knew you couldn’t fail, what would you try?',
        'What’s a tradition from growing up that you want to keep, or one you want to start?',
        'Who shaped who you are more than they probably realize?',
        'What’s a moment you felt truly seen by someone?',
        'What’s a compliment you still remember years later?',
        'What’s something you value now that you didn’t care about five years ago?',
      ],
      [
        'What’s something you’ve rarely told anyone that you’d be okay telling me now?',
        'What’s a fear you’ve grown out of, and one you haven’t?',
        'What’s the last thing that moved you to tears, happy or sad?',
        'What’s one thing you’d want to be remembered for?',
        'What’s something you think we have in common that we haven’t talked about yet?',
        'What’s something about the person across from you that you admire already?',
        'What do you need from the people close to you that’s hard to ask for?',
        'What’s a dream you quietly gave up on? Would you pick it back up?',
        'What’s the kindest thing a stranger has ever done for you?',
        'What’s a question you wish people asked you more? Answer it now.',
        'If this were our last real conversation for a year, what would you want me to know?',
        'What’s one thing from tonight’s conversation you’ll remember?',
      ],
    ],
    closer: { text: 'Set the phone down and look at each other for one quiet minute. No talking.', seconds: 60 },
  },
  dates: {
    name: 'First Dates',
    blurb: 'A date, or a brand-new friend. Easy openers that warm up to the good stuff.',
    setNames: SET_NAMES,
    sets: [
      [
        'What’s your go-to order at your favorite place to eat?',
        'Morning person, night owl, or neither?',
        'What’s the last thing you got really excited about?',
        'What’s a hobby you picked up and then dropped? Why did you drop it?',
        'What’s a movie or show you could watch on repeat?',
        'Beach, mountains or city for a long weekend?',
        'What’s the most spontaneous thing you’ve ever done?',
        'What’s a skill you’d like to learn this year?',
        'What’s your favorite way to spend a rainy day?',
        'Who’s someone you look up to?',
        'What’s been on your mind a lot lately?',
        'What’s a small luxury you’d never give up?',
      ],
      [
        'What were you like in high school?',
        'What’s a family tradition you love?',
        'What’s something you’re looking forward to this month?',
        'How would your friends describe you?',
        'What’s something you love that might surprise people?',
        'What’s a goal you’re chasing right now?',
        'What’s the best trip you’ve ever taken?',
        'What makes a place feel like home to you?',
        'What’s a value you won’t compromise on?',
        'What’s a book, talk or podcast that changed how you think?',
        'What’s something you did that took real courage?',
        'What does a really good day look like for you?',
      ],
      [
        'What first impression do people get of you, and how wrong is it?',
        'What’s something you’re still figuring out about yourself?',
        'What kind of person do you want to be in ten years?',
        'What’s a hard moment you’re proud of how you handled?',
        'What does feeling cared for look like to you?',
        'What’s a hope you don’t say out loud very often?',
        'What’s something you hoped we’d get to talk about today?',
        'What’s something about me you’re curious about?',
        'What was your first impression of me, honestly?',
        'What’s one thing you’d want me to know about you before we hang out again?',
        'What’s something this conversation made you think about?',
        'What would make you want to do this again?',
      ],
    ],
    closer: { text: 'Before anyone checks their phone: each of you say one thing you enjoyed about today.' },
  },
  partners: {
    name: 'Partners',
    blurb: 'For couples, new or long-time. Little things first, then the things that matter.',
    setNames: ['Us, lately', 'How we work', 'What we mean to each other'],
    sets: [
      [
        'What’s a little habit of mine you secretly like?',
        'What’s your favorite memory of us from the past month?',
        'If we had a free week and no budget, where would you take us?',
        'What’s a meal you’d like us to learn to cook together?',
        'What song makes you think of us?',
        'What’s a date we’ve been on that you’d repeat in a heartbeat?',
        'What’s something new you’d like us to try this year?',
        'What’s the funniest moment we’ve had together?',
        'What’s your favorite way to spend a lazy day with me?',
        'What’s something I do that always makes you laugh?',
        'What did you think of me the first time we met?',
        'What’s a small thing I could do this week that would make you happy?',
      ],
      [
        'When did you first know you really liked me?',
        'What’s something you’ve learned from me?',
        'What’s a moment you felt really proud of me?',
        'What’s something about how you grew up that shows up in how you love?',
        'How do you most like to be comforted on a hard day?',
        'What’s something we do better as a team than either of us would alone?',
        'What’s a dream of yours I could help you chase?',
        'What’s something you’d like us to do more of?',
        'What’s a worry you had about us that turned out fine?',
        'What’s a tradition you’d like us to start?',
        'When do you feel closest to me?',
        'What’s something you appreciate about me that you don’t say often?',
      ],
      [
        'What’s something you’ve wanted to tell me but haven’t found the right moment for?',
        'What’s a way I’ve changed you for the better?',
        'What do you need more of from me right now?',
        'What’s a hard time we got through that you’re proud of?',
        'What does a happy life together look like to you in ten years?',
        'What’s a promise you want to make me tonight?',
        'What’s a worry about the future you’d like us to face together?',
        'When have you felt most loved by me?',
        'What’s something you want to thank me for that I might not know you noticed?',
        'What part of who I am do you hope never changes?',
        'What do you hope people say about us someday?',
        'Finish this sentence: “I’m really glad we…”',
      ],
    ],
    closer: { text: 'Put the phone away and look at each other for one minute. No talking.', seconds: 60 },
  },
  friends: {
    name: 'Old Friends',
    blurb: 'For friends who think they know everything about each other already.',
    setNames: ['Remember when', 'Where we are now', 'What we are to each other'],
    sets: [
      [
        'What’s the first thing you remember about meeting me?',
        'What’s an inside joke of ours that still gets you?',
        'What’s our best adventure so far?',
        'What’s something you’ve gotten into lately that I don’t know about?',
        'What’s a trip we keep talking about and should actually take?',
        'What’s a food you’ll always connect with me?',
        'What’s the most “us” thing we’ve ever done?',
        'Which of our friends would last longest in a disaster movie?',
        'What were you obsessed with when we first met?',
        'When did I make you laugh at exactly the wrong moment?',
        'What’s a hobby we should pick up together?',
        'If our friendship had a theme song, what would it be?',
      ],
      [
        'How do you think you’ve changed since we first met?',
        'How have I changed?',
        'What’s a time I was there for you that I might not remember?',
        'What’s something going on in your life right now that I should know about?',
        'What’s a goal of yours I can cheer you on for?',
        'What’s something you admire about how I live my life?',
        'What’s a piece of advice I gave you that stuck, good or bad?',
        'What’s something you’d like us to do more often?',
        'What’s a day with me you’d love to live again?',
        'Who’s someone in your life you’d want me to meet?',
        'What’s something you’ve been meaning to ask me?',
        'What makes our friendship work, do you think?',
      ],
      [
        'When did you realize we’d be friends for a long time?',
        'What’s something you wish you’d told me back when it happened?',
        'Was there ever a time you felt us drifting? What pulled us back?',
        'What do you need from a friend these days?',
        'What’s one way I could be a better friend to you?',
        'What’s a part of your life you haven’t really shared with me yet?',
        'What do you hope we’re doing together in twenty years?',
        'What’s the most important thing our friendship has given you?',
        'What’s something about me you’d defend to anyone?',
        'When were you proud to be my friend?',
        'What’s one thing you want to say thank you for?',
        'Make a plan, right now, for the next thing we’ll do together.',
      ],
    ],
    closer: { text: 'Shake on that plan. Then put a date on it before you leave.' },
  },
  family: {
    name: 'Family',
    blurb: 'Parents and kids, siblings, grandparents. Fine for all ages.',
    setNames: ['Around the table', 'Stories and wishes', 'From the heart'],
    sets: [
      [
        'What’s your favorite meal that someone in our family makes?',
        'If our family had a mascot, what animal would it be?',
        'What’s your favorite holiday, and why?',
        'What’s the funniest thing that’s ever happened around our table?',
        'If you could have any superpower for one day, what would you pick?',
        'What’s your favorite thing to do together on a weekend?',
        'What’s a game you’d play every single day if you could?',
        'Which person in our family are you most like, and how?',
        'What’s your favorite place we’ve been together?',
        'What’s something you’re good at that you could teach me?',
        'If you picked dinner for the whole family for a week, what would we eat?',
        'What’s a word or saying our family uses that other people might not get?',
      ],
      [
        'What’s your favorite memory of the two of us?',
        'What do you think I was like at ten years old? Then find out how close you got.',
        'What’s a family story you love hearing told?',
        'What’s something that’s hard for you right now?',
        'What’s something you’re excited about this year?',
        'What’s a rule in our house you’d change, and why?',
        'What makes you feel safe and happy at home?',
        'What’s something you learned from a grandparent or another older relative?',
        'When did you feel really proud of yourself?',
        'What’s something you wish we did more as a family?',
        'What do you like most about our family?',
        'What’s a place you’d love for our family to visit someday?',
      ],
      [
        'What’s something about me you think other people don’t know?',
        'When did I make you feel loved?',
        'What’s something you wish I understood better about you?',
        'What’s a worry you’d like some help carrying?',
        'How have you grown this year?',
        'What do you hope our family is like in ten years?',
        'What’s something from our family you’d want to pass down someday?',
        'What’s one thing I do that helps you the most?',
        'What’s something you’d like us to do, just the two of us?',
        'What’s something you’re thankful for about our family?',
        'Is there something you’d like to say sorry or thank you for?',
        'Finish this sentence: “I love you because…”',
      ],
    ],
    closer: { text: 'Hug it out. Or a high five, if that’s more your style.' },
  },
  fun: {
    name: 'Just for Fun',
    blurb: 'Light all the way through: silly what-ifs, hot takes and nonsense.',
    setNames: ['Hot takes', 'Wild what-ifs', 'You and me'],
    sets: [
      [
        'Pineapple on pizza: yes, no, or only on special occasions?',
        'What’s the most useless talent you have?',
        'If animals could talk, which would be the rudest?',
        'What’s a weird food combo you secretly love?',
        'What song should play every time you walk into a room?',
        'If you were a kitchen appliance, which one would you be?',
        'What’s a word you think just sounds funny?',
        'Would you rather have a rewind button or a pause button for your life?',
        'What’s the worst outfit you’ve ever worn on purpose?',
        'If you could only eat food of one color forever, which color?',
        'What movie would you love to be an extra in?',
        'Which fictional world would you move into tomorrow?',
      ],
      [
        'You’re opening a restaurant. What’s it called, and what’s on the menu?',
        'What’s the strangest dream you can remember?',
        'You can add one new holiday to the calendar. What does it celebrate?',
        'If your pet, or a pet you’d love to have, had a job, what would it be?',
        'Come up with a theory for where lost socks actually go.',
        'What would the title of your autobiography be?',
        'If you were a ghost, how would you haunt people (nicely)?',
        'What’s the most out-of-character thing you’ve ever done?',
        'Whose voice would you want narrating your life?',
        'What’s a hill you’d defend to the end that doesn’t matter at all?',
        'If you could make one thing free forever, what would it be?',
        'What’s a food you refused to eat as a kid but love now?',
      ],
      [
        'Describe me as a character in a fantasy story. What’s my special move?',
        'If we were a team in a heist movie, what would each of us do?',
        'What would our reality show be about?',
        'Which of us would win a cook-off, and what would we make?',
        'If we started a band, what’s it called and what do we sound like?',
        'What animal do you think I’d be, and why?',
        'If we switched lives for a day, what’s the first thing you’d do as me?',
        'What’s a ridiculous business idea we should start together?',
        'What would our superhero team be called?',
        'What’s the funniest thing you’ve ever seen me do?',
        'If we were stuck on a desert island for a week, who’s in charge of what?',
        'Invent a secret handshake together, right now.',
      ],
    ],
    closer: { text: 'Do the handshake one more time. Perfect.' },
  },
};
