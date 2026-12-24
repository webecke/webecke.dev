/**
 * What 20 Questions knows: the yes-or-no questions it can ask or answer, and the things it
 * can think of, each with its answer to every question. No React.
 *
 * The phone uses it two ways. When it guesses what you're thinking of (`solver.ts`), it
 * asks the question that splits what's left most evenly. When it thinks of something for
 * you to guess (`solo.ts`), it answers your questions from here. Friends playing on one
 * phone use it only for ideas of what to think of.
 *
 * Each thing lists the questions it answers yes to; `~` marks a "sometimes" (a dog can be
 * brown, or not), and anything not listed is a no. Its category adds a few yeses first
 * (`CATEGORY_TRAITS`), which `-` takes back off.
 */

/** The kinds of thing a thinker can pick, as the game says them. */
export const CATEGORIES = ['animal', 'person', 'place', 'food', 'thing'] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_INFO: Record<Category, { name: string; a: string }> = {
  animal: { name: 'Animal', a: 'an animal' },
  person: { name: 'Person', a: 'a person' },
  place: { name: 'Place', a: 'a place' },
  food: { name: 'Food', a: 'something to eat' },
  thing: { name: 'Thing', a: 'a thing' },
};

/** The groups the questions come in, in the order the question list shows them. */
export const GROUPS = ['kind', 'size', 'where', 'body', 'people', 'made', 'food', 'color', 'places'] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_NAMES: Record<Group, string> = {
  kind: 'What kind of thing',
  size: 'Size and feel',
  where: 'Where you find it',
  body: 'Bodies and animals',
  people: 'People',
  made: 'Made things',
  food: 'Food and drink',
  color: 'Colors',
  places: 'Places',
};

/** Every question the phone knows, by group. Its id is what a thing's traits name. */
export const QUESTIONS = [
  { id: 'alive', group: 'kind', text: 'Is it alive?' },
  { id: 'animal', group: 'kind', text: 'Is it an animal?' },
  { id: 'person', group: 'kind', text: 'Is it a person?' },
  { id: 'place', group: 'kind', text: 'Is it a place?' },
  { id: 'food', group: 'kind', text: 'Can you eat or drink it?' },
  { id: 'made', group: 'kind', text: 'Is it made by people?' },
  { id: 'plant', group: 'kind', text: 'Is it a plant, or does it grow on one?' },
  { id: 'pretend', group: 'kind', text: 'Is it make-believe?' },

  { id: 'handheld', group: 'size', text: 'Can you hold it in one hand?' },
  { id: 'bigPerson', group: 'size', text: 'Is it bigger than a person?' },
  { id: 'bigCar', group: 'size', text: 'Is it bigger than a car?' },
  { id: 'round', group: 'size', text: 'Is it round?' },
  { id: 'soft', group: 'size', text: 'Is it soft?' },
  { id: 'breaks', group: 'size', text: 'Could it break if you dropped it?' },
  { id: 'hot', group: 'size', text: 'Is it hot?' },
  { id: 'cold', group: 'size', text: 'Is it cold, or found where it’s cold?' },
  { id: 'dangerous', group: 'size', text: 'Could it hurt you?' },

  { id: 'home', group: 'where', text: 'Would you find it in a home?' },
  { id: 'kitchen', group: 'where', text: 'Would you find it in a kitchen?' },
  { id: 'bathroom', group: 'where', text: 'Would you find it in a bathroom?' },
  { id: 'school', group: 'where', text: 'Would you find it at a school?' },
  { id: 'farm', group: 'where', text: 'Would you find it on a farm?' },
  { id: 'city', group: 'where', text: 'Would you find it in a city?' },
  { id: 'outdoors', group: 'where', text: 'Is it usually outdoors?' },
  { id: 'water', group: 'where', text: 'Is it found in or on water?' },
  { id: 'space', group: 'where', text: 'Is it in space?' },

  { id: 'legs', group: 'body', text: 'Does it have legs?' },
  { id: 'fourLegs', group: 'body', text: 'Does it have four legs?' },
  { id: 'manyLegs', group: 'body', text: 'Does it have more than four legs?' },
  { id: 'fur', group: 'body', text: 'Does it have fur or hair?' },
  { id: 'feathers', group: 'body', text: 'Does it have feathers?' },
  { id: 'scales', group: 'body', text: 'Does it have scales?' },
  { id: 'shell', group: 'body', text: 'Does it have a shell?' },
  { id: 'tail', group: 'body', text: 'Does it have a tail?' },
  { id: 'horns', group: 'body', text: 'Does it have horns, antlers or tusks?' },
  { id: 'spots', group: 'body', text: 'Does it have stripes or spots?' },
  { id: 'flies', group: 'body', text: 'Can it fly?' },
  { id: 'swims', group: 'body', text: 'Can it swim?' },
  { id: 'insect', group: 'body', text: 'Is it an insect or a bug?' },
  { id: 'pet', group: 'body', text: 'Do people keep it as a pet?' },
  { id: 'wild', group: 'body', text: 'Does it live in the wild?' },
  { id: 'eatsMeat', group: 'body', text: 'Does it eat meat?' },

  { id: 'job', group: 'people', text: 'Is it a job?' },
  { id: 'uniform', group: 'people', text: 'Does it wear a uniform?' },
  { id: 'helps', group: 'people', text: 'Does it help people who are sick or in trouble?' },
  { id: 'longAgo', group: 'people', text: 'Is it from long ago?' },
  { id: 'magic', group: 'people', text: 'Can it do magic?' },
  { id: 'child', group: 'people', text: 'Is it a child or a baby?' },

  { id: 'electric', group: 'made', text: 'Does it use electricity?' },
  { id: 'screen', group: 'made', text: 'Does it have a screen?' },
  { id: 'light', group: 'made', text: 'Does it give off light?' },
  { id: 'wheels', group: 'made', text: 'Does it have wheels?' },
  { id: 'ride', group: 'made', text: 'Can people ride on it or in it?' },
  { id: 'metal', group: 'made', text: 'Is it made mostly of metal?' },
  { id: 'wood', group: 'made', text: 'Is it made of wood?' },
  { id: 'paper', group: 'made', text: 'Is it made of paper?' },
  { id: 'wear', group: 'made', text: 'Do you wear it?' },
  { id: 'toy', group: 'made', text: 'Is it for playing or fun?' },
  { id: 'sport', group: 'made', text: 'Is it used in a sport?' },
  { id: 'music', group: 'made', text: 'Does it make music?' },
  { id: 'write', group: 'made', text: 'Do you write or draw with it?' },
  { id: 'clean', group: 'made', text: 'Is it used for cleaning?' },
  { id: 'sleep', group: 'made', text: 'Do you sleep on it or in it?' },
  { id: 'furniture', group: 'made', text: 'Is it furniture?' },
  { id: 'tool', group: 'made', text: 'Is it a tool?' },

  { id: 'sweet', group: 'food', text: 'Does it taste sweet?' },
  { id: 'fruit', group: 'food', text: 'Is it a fruit?' },
  { id: 'vegetable', group: 'food', text: 'Is it a vegetable?' },
  { id: 'drink', group: 'food', text: 'Is it a drink?' },
  { id: 'meal', group: 'food', text: 'Is it a meal?' },
  { id: 'cooked', group: 'food', text: 'Is it usually cooked?' },
  { id: 'breakfast', group: 'food', text: 'Do people have it for breakfast?' },
  { id: 'crunchy', group: 'food', text: 'Is it crunchy?' },

  { id: 'red', group: 'color', text: 'Is it red?' },
  { id: 'orange', group: 'color', text: 'Is it orange?' },
  { id: 'yellow', group: 'color', text: 'Is it yellow?' },
  { id: 'green', group: 'color', text: 'Is it green?' },
  { id: 'blue', group: 'color', text: 'Is it blue?' },
  { id: 'white', group: 'color', text: 'Is it white?' },
  { id: 'black', group: 'color', text: 'Is it black?' },
  { id: 'brown', group: 'color', text: 'Is it brown?' },

  { id: 'building', group: 'places', text: 'Is it a building?' },
  { id: 'liveThere', group: 'places', text: 'Do people live there?' },
  { id: 'ticket', group: 'places', text: 'Do you need a ticket to go in?' },
  { id: 'vacation', group: 'places', text: 'Do people go there on vacation?' },
] as const satisfies readonly { id: string; group: Group; text: string }[];

export type QuestionId = (typeof QUESTIONS)[number]['id'];
export type Question = (typeof QUESTIONS)[number];

export const QUESTION_IDS: QuestionId[] = QUESTIONS.map((q) => q.id);
const BY_ID = new Map<string, Question>(QUESTIONS.map((q) => [q.id, q]));
export const isQuestionId = (id: unknown): id is QuestionId => typeof id === 'string' && BY_ID.has(id);
export const questionText = (id: QuestionId) => BY_ID.get(id)!.text;

/** A thing's answer to a question. */
export type Truth = 'yes' | 'no' | 'sometimes';

export interface Thing {
  /** How the game says it: "a dog", "the moon", "pizza". */
  name: string;
  category: Category;
  /** Other words for it that count as a right guess. */
  aliases: string[];
  yes: ReadonlySet<QuestionId>;
  sometimes: ReadonlySet<QuestionId>;
}

/** What every thing in a category answers yes to (or sometimes, with `~`), unless it says otherwise. */
export const CATEGORY_TRAITS: Record<Category, string> = {
  animal: 'alive animal wild outdoors',
  person: 'alive person legs fur ~home ~city ~swims ~eatsMeat',
  place: 'place bigPerson bigCar',
  food: 'food kitchen home',
  thing: '',
};

/** Unknown trait names, from the last `thing()` calls (the tests check this stays empty). */
export const TRAIT_ERRORS: string[] = [];

function thing(category: Category, name: string, traits: string, aliases: string[] = []): Thing {
  const yes = new Set<QuestionId>();
  const sometimes = new Set<QuestionId>();
  for (const word of `${CATEGORY_TRAITS[category]} ${traits}`.split(/\s+/).filter(Boolean)) {
    const mark = word[0] === '~' || word[0] === '-' ? word[0] : '';
    const id = mark ? word.slice(1) : word;
    if (!isQuestionId(id)) {
      TRAIT_ERRORS.push(`${name}: ${word}`);
      continue;
    }
    yes.delete(id);
    sometimes.delete(id);
    if (mark === '~') sometimes.add(id);
    else if (mark === '') yes.add(id);
  }
  return { name, category, aliases, yes, sometimes };
}

const A = (name: string, traits: string, aliases?: string[]) => thing('animal', name, traits, aliases);
const P = (name: string, traits: string, aliases?: string[]) => thing('person', name, traits, aliases);
const L = (name: string, traits: string, aliases?: string[]) => thing('place', name, traits, aliases);
const F = (name: string, traits: string, aliases?: string[]) => thing('food', name, traits, aliases);
const T = (name: string, traits: string, aliases?: string[]) => thing('thing', name, traits, aliases);

/** Everything the phone can think of, or guess. */
export const THINGS: readonly Thing[] = [
  // Animals: alive, an animal, wild and outdoors unless they say otherwise.
  A('a dog', '-wild ~outdoors home pet legs fourLegs fur tail swims eatsMeat ~dangerous ~farm ~city ~brown ~black ~white ~spots', ['puppy', 'doggy']),
  A('a cat', '-wild ~outdoors home pet legs fourLegs fur tail eatsMeat ~dangerous ~farm ~city ~black ~white ~orange ~brown ~spots', ['kitten', 'kitty']),
  A('a hamster', '-wild -outdoors home pet legs fourLegs fur handheld soft ~round brown ~white', ['gerbil']),
  A('a goldfish', '-wild -outdoors home pet water swims scales tail handheld orange', ['fish']),
  A('a rabbit', '~wild home pet legs fourLegs fur tail soft ~farm ~handheld ~white ~brown', ['bunny']),
  A('a mouse', '~home legs fourLegs fur tail handheld ~pet ~farm ~city ~white ~brown', ['rat']),
  A('a horse', '-wild farm legs fourLegs fur tail ride bigPerson ~pet ~sport ~swims ~dangerous ~brown ~black ~white', ['pony']),
  A('a cow', '-wild farm legs fourLegs fur tail bigPerson ~horns ~spots ~black ~white ~brown', ['bull']),
  A('a pig', '-wild farm legs fourLegs tail ~fur ~pet ~eatsMeat ~brown ~black', ['piglet', 'hog']),
  A('a sheep', '-wild farm legs fourLegs fur soft tail ~horns white ~black', ['lamb']),
  A('a goat', '-wild farm legs fourLegs fur tail horns ~pet ~white ~brown ~black'),
  A('a chicken', '-wild farm legs feathers ~tail ~flies ~pet white ~brown ~red', ['hen', 'rooster']),
  A('a duck', '~farm legs feathers ~tail flies swims water ~pet ~city ~yellow ~white ~brown ~green', ['duckling']),
  A('an elephant', 'legs fourLegs tail horns bigPerson bigCar ~ride ~swims ~dangerous'),
  A('a giraffe', 'legs fourLegs fur tail ~horns bigPerson bigCar spots yellow brown ~dangerous'),
  A('a lion', 'legs fourLegs fur tail bigPerson eatsMeat dangerous hot yellow ~brown'),
  A('a tiger', 'legs fourLegs fur tail bigPerson eatsMeat dangerous swims spots orange black ~white'),
  A('a bear', 'legs fourLegs fur ~tail bigPerson eatsMeat dangerous swims ~cold brown ~black', ['grizzly']),
  A('a polar bear', 'legs fourLegs fur ~tail bigPerson eatsMeat dangerous swims ~water cold white'),
  A('a zebra', 'legs fourLegs fur tail bigPerson spots black white'),
  A('a monkey', 'legs fur tail ~fourLegs ~swims ~eatsMeat ~dangerous ~pet hot brown', ['chimp', 'chimpanzee']),
  A('a gorilla', 'legs fur ~bigPerson ~dangerous hot black', ['ape']),
  A('a kangaroo', 'legs fur tail ~bigPerson ~dangerous hot brown'),
  A('a camel', '~wild ~farm legs fourLegs fur tail ride bigPerson hot brown ~yellow'),
  A('a deer', 'legs fourLegs fur tail horns ~bigPerson ~spots brown', ['reindeer', 'moose']),
  A('a fox', 'legs fourLegs fur tail eatsMeat ~city orange ~white'),
  A('a wolf', 'legs fourLegs fur tail eatsMeat dangerous ~cold ~black ~white ~brown'),
  A('a penguin', 'legs feathers ~tail swims water cold eatsMeat black white'),
  A('an owl', 'legs feathers ~tail flies eatsMeat brown ~white'),
  A('a parrot', 'legs feathers tail flies ~pet ~home hot green red ~blue ~yellow'),
  A('an eagle', 'legs feathers ~tail flies eatsMeat ~dangerous brown white', ['hawk']),
  A('a snake', 'scales tail eatsMeat dangerous ~swims ~pet ~green ~brown ~black ~spots'),
  A('a crocodile', 'legs fourLegs scales tail swims water eatsMeat dangerous bigPerson hot green ~brown', ['alligator']),
  A('a turtle', 'legs fourLegs shell scales ~tail swims water ~pet ~handheld green ~brown', ['tortoise']),
  A('a frog', 'legs fourLegs swims water handheld ~eatsMeat ~pet green', ['toad']),
  A('a shark', '~outdoors swims water tail ~scales eatsMeat dangerous bigPerson'),
  A('a whale', '~outdoors swims water tail eatsMeat bigPerson bigCar ~blue ~black'),
  A('a dolphin', '~outdoors swims water tail eatsMeat ~bigPerson ~blue'),
  A('an octopus', '~outdoors swims water soft ~legs ~manyLegs eatsMeat ~dangerous ~red ~orange'),
  A('a crab', '~outdoors legs manyLegs shell swims water eatsMeat ~dangerous ~food handheld red ~orange', ['lobster']),
  A('a jellyfish', '~outdoors swims water soft dangerous ~eatsMeat'),
  A('a bee', 'legs manyLegs insect flies dangerous handheld spots yellow black ~farm', ['bumblebee', 'wasp']),
  A('a butterfly', 'legs manyLegs insect flies handheld ~spots ~yellow ~orange ~blue', ['moth']),
  A('an ant', 'legs manyLegs insect handheld ~home ~dangerous black ~red ~brown'),
  A('a spider', 'legs manyLegs insect eatsMeat handheld ~home ~dangerous black ~brown'),
  A('a ladybug', 'legs manyLegs insect flies handheld spots red black', ['ladybird']),
  A('a snail', 'shell handheld soft ~brown', ['slug']),
  A('a bat', 'legs fur flies ~tail handheld ~eatsMeat ~dangerous black ~brown'),
  A('a dinosaur', '-alive longAgo legs ~fourLegs scales tail bigPerson bigCar ~flies ~eatsMeat dangerous ~green ~brown', ['t rex', 'tyrannosaurus', 'dino']),
  A('a dragon', '-alive -animal ~animal -wild pretend magic legs fourLegs scales tail flies hot bigPerson bigCar eatsMeat dangerous ~longAgo ~green ~red'),
  A('a unicorn', '-alive -animal ~animal -wild pretend magic legs fourLegs fur tail horns ride bigPerson white'),

  // People: alive, a person, with legs and hair; sometimes at home, in a city, swimming or eating meat.
  P('a baby', 'child home ~fur soft ~bathroom ~sleep -swims -eatsMeat', ['infant', 'toddler']),
  P('a teacher', 'job school', ['professor']),
  P('a doctor', 'job helps ~uniform ~white', ['surgeon']),
  P('a nurse', 'job helps uniform ~white ~blue'),
  P('a dentist', 'job ~helps ~uniform ~white'),
  P('a firefighter', 'job helps uniform ~outdoors ~hot ~dangerous ~red ~ride', ['fireman']),
  P('a police officer', 'job helps uniform ~outdoors ~dangerous ~blue', ['policeman', 'cop']),
  P('a lifeguard', 'job helps swims water outdoors hot ~uniform ~red'),
  P('an astronaut', 'job uniform space ~flies white'),
  P('a pilot', 'job uniform flies ~blue ~black'),
  P('a chef', 'job kitchen hot ~uniform ~white', ['cook', 'baker']),
  P('a farmer', 'job farm outdoors'),
  P('a soldier', 'job uniform dangerous ~outdoors ~green'),
  P('a mail carrier', 'job uniform outdoors ~paper ~blue', ['mailman', 'postman', 'postal worker']),
  P('a clown', '~job toy ~uniform ~red ~white'),
  P('a king', '~job ~longAgo -city', ['queen', 'prince', 'princess']),
  P('a knight', 'longAgo ~job dangerous ~metal ~ride -city'),
  P('a pirate', 'longAgo ~job water dangerous ~ride -city'),
  P('a cowboy', '~longAgo ~job outdoors farm ~ride -city', ['cowgirl']),
  P('a ninja', '~longAgo ~pretend ~job dangerous black -city'),
  P('a wizard', 'pretend magic -alive ~alive ~longAgo -city', ['witch', 'magician']),
  P('Santa Claus', 'pretend magic -alive ~alive ~flies cold red white -city', ['santa', 'father christmas', 'saint nick']),
  P('a mermaid', 'pretend -alive ~alive -legs -person ~person swims water tail ~magic -home -city', ['merman']),
  P('a ghost', 'pretend -alive -legs -fur -person ~person ~flies ~dangerous white -swims -eatsMeat', ['spirit']),
  P('the tooth fairy', 'pretend magic -alive ~alive flies ~handheld -swims -city', ['fairy']),
  P('a superhero', 'pretend helps ~flies ~magic ~uniform ~dangerous', ['hero']),

  // Places: a place, bigger than a person and a car.
  L('a beach', 'outdoors water ~hot vacation ~yellow ~blue', ['seaside', 'shore']),
  L('the ocean', 'outdoors water wild ~cold dangerous blue ~vacation', ['sea']),
  L('a lake', 'outdoors water ~cold ~vacation blue', ['pond', 'river']),
  L('a desert', 'outdoors hot ~dangerous yellow ~brown ~vacation'),
  L('a jungle', 'outdoors hot ~dangerous green ~vacation', ['rainforest']),
  L('a forest', 'outdoors green ~brown ~vacation', ['woods']),
  L('a mountain', 'outdoors ~cold ~dangerous ~vacation ~white ~green ~brown', ['hill']),
  L('a volcano', 'outdoors hot dangerous ~red ~orange ~black'),
  L('a cave', '~outdoors ~cold ~dangerous ~black ~brown'),
  L('an island', 'outdoors water ~hot vacation ~liveThere green'),
  L('the North Pole', 'outdoors cold white ~dangerous ~liveThere', ['arctic', 'antarctica', 'south pole']),
  L('outer space', 'space cold dangerous black', ['space']),
  L('a city', 'outdoors made city liveThere ~vacation', ['town']),
  L('a farm', 'outdoors ~made farm liveThere green ~brown'),
  L('a house', 'made building home liveThere ~city', ['home', 'apartment']),
  L('a kitchen', 'made home kitchen ~hot -bigCar ~bigCar'),
  L('a bathroom', 'made home bathroom water clean ~white -bigCar ~bigCar'),
  L('a school', 'made building school city ~outdoors'),
  L('a hospital', 'made building helps city ~white'),
  L('a library', 'made building city paper ~school', ['bookstore']),
  L('a museum', 'made building city ticket longAgo ~vacation', ['art gallery']),
  L('an airport', 'made building city ticket ~flies ~vacation'),
  L('a castle', 'made building longAgo ~liveThere ~ticket ~vacation', ['palace']),
  L('a playground', 'made outdoors toy ~school ~city', ['park']),
  L('a swimming pool', 'made water sport ~outdoors ~ticket ~city ~home blue', ['pool']),
  L('a theme park', 'made outdoors city toy ride ticket vacation', ['amusement park', 'fair']),
  L('a zoo', 'made outdoors city ticket ~vacation', ['aquarium']),
  L('a restaurant', 'made building city ~kitchen ~hot', ['cafe', 'diner']),
  L('a stadium', 'made ~building city sport ticket ~outdoors', ['arena']),
  L('a movie theater', 'made building city ticket screen electric toy ~black', ['cinema', 'movies']),
  L('a lighthouse', 'made building outdoors light water ~electric ~white ~red'),
  L('a space station', 'made space metal electric ~liveThere ~flies white'),

  // Food and drink: you can eat or drink it, and it's in a kitchen at home.
  F('an apple', 'plant fruit sweet crunchy round handheld ~farm ~breakfast red ~green ~yellow'),
  F('a banana', 'plant fruit sweet ~soft handheld ~breakfast yellow'),
  F('an orange', 'plant fruit sweet round handheld ~breakfast orange', ['tangerine']),
  F('a strawberry', 'plant fruit sweet handheld ~farm red', ['raspberry', 'cherry']),
  F('a watermelon', 'plant fruit sweet ~round ~farm green red', ['melon']),
  F('grapes', 'plant fruit sweet handheld ~round ~green', ['grape', 'raisin']),
  F('a lemon', 'plant fruit handheld yellow', ['lime']),
  F('a carrot', 'plant vegetable crunchy handheld farm ~cooked orange'),
  F('broccoli', 'plant vegetable ~cooked ~handheld green', ['cauliflower']),
  F('a potato', 'plant vegetable cooked handheld farm brown', ['potatoes']),
  F('corn', 'plant vegetable ~cooked farm yellow', ['corn on the cob']),
  F('a tomato', 'plant ~fruit ~vegetable ~cooked round handheld red'),
  F('a pumpkin', 'plant ~fruit ~vegetable ~cooked round farm outdoors orange', ['squash']),
  F('bread', 'made cooked ~breakfast ~soft brown ~white', ['toast', 'loaf']),
  F('cheese', 'made ~soft ~breakfast yellow ~white'),
  F('an egg', 'shell cooked breakfast breaks handheld ~round farm white ~brown', ['eggs']),
  F('honey', 'sweet ~breakfast yellow ~orange'),
  F('ice cream', 'made sweet cold soft ~white ~brown', ['gelato', 'ice cream cone']),
  F('cake', 'made sweet cooked soft ~round ~white ~brown', ['cupcake', 'birthday cake']),
  F('a cookie', 'made sweet cooked round handheld ~crunchy brown', ['biscuit']),
  F('chocolate', 'made sweet handheld brown', ['chocolate bar']),
  F('candy', 'made sweet handheld ~crunchy ~red', ['lollipop', 'sweets']),
  F('popcorn', 'made cooked crunchy ~hot white ~yellow'),
  F('pizza', 'made meal cooked hot round ~red ~yellow', ['pizza slice']),
  F('a hamburger', 'made meal cooked hot handheld round brown', ['burger', 'cheeseburger']),
  F('a hot dog', 'made meal cooked hot handheld ~red ~brown', ['sausage']),
  F('a sandwich', 'made meal handheld ~cooked'),
  F('tacos', 'made meal cooked ~hot handheld ~crunchy', ['taco', 'burrito']),
  F('spaghetti', 'made meal cooked hot ~red ~yellow', ['pasta', 'noodles']),
  F('soup', 'made meal cooked hot ~drink', ['stew']),
  F('sushi', 'made meal ~kitchen ~home ~cooked water'),
  F('french fries', 'made cooked hot ~crunchy handheld yellow', ['fries', 'chips']),
  F('pancakes', 'made cooked hot ~sweet breakfast round brown', ['waffles', 'pancake']),
  F('cereal', 'made breakfast crunchy ~sweet', ['oatmeal']),
  F('milk', 'drink breakfast ~cold ~farm white'),
  F('orange juice', 'made drink sweet breakfast ~cold orange', ['juice']),
  F('water', 'drink ~cold outdoors ~blue', ['a glass of water']),
  F('hot chocolate', 'made drink hot sweet brown', ['cocoa', 'coffee', 'tea']),

  // Things: anything else, from furniture to the sun.
  T('a chair', 'made furniture home kitchen school legs fourLegs ~wood ~metal ~soft'),
  T('a table', 'made furniture home kitchen school legs fourLegs ~wood ~metal', ['desk']),
  T('a bed', 'made furniture home sleep soft bigPerson ~legs ~fourLegs ~wood'),
  T('a couch', 'made furniture home soft ~sleep ~legs ~bigPerson ~brown', ['sofa']),
  T('a lamp', 'made home electric light ~school ~furniture ~breaks', ['light bulb', 'flashlight']),
  T('a television', 'made home electric screen breaks ~toy ~black', ['tv', 'telly']),
  T('a phone', 'made home electric screen handheld breaks ~light ~music ~toy ~school ~black', ['cell phone', 'smartphone', 'iphone', 'mobile']),
  T('a computer', 'made home school electric screen ~breaks ~toy ~music ~black', ['laptop', 'tablet']),
  T('a video game', 'made home electric screen toy handheld ~breaks ~black', ['game console', 'controller', 'video games']),
  T('a clock', 'made home school ~kitchen ~electric ~round ~breaks', ['watch', 'alarm clock']),
  T('a book', 'made home school paper handheld ~toy', ['books', 'novel']),
  T('a pencil', 'made school write wood handheld ~home yellow', ['pen']),
  T('a crayon', 'made school write toy handheld ~home ~red ~orange ~yellow ~green ~blue', ['crayons', 'marker']),
  T('scissors', 'made school tool metal handheld dangerous ~home ~kitchen', ['a pair of scissors']),
  T('a hammer', 'made tool metal ~wood handheld dangerous ~home', ['screwdriver', 'wrench']),
  T('a knife', 'made kitchen home tool metal handheld dangerous', ['knives']),
  T('a spoon', 'made kitchen home metal handheld', ['fork']),
  T('a plate', 'made kitchen home round breaks handheld ~white', ['bowl', 'dish']),
  T('a cup', 'made kitchen home breaks handheld ~round', ['mug', 'a drinking glass']),
  T('a fridge', 'made kitchen home electric cold ~metal ~bigPerson ~white', ['refrigerator', 'freezer']),
  T('an oven', 'made kitchen home hot ~electric ~metal ~black', ['stove', 'microwave']),
  T('a toothbrush', 'made bathroom home clean handheld ~electric', ['toothpaste']),
  T('soap', 'made bathroom home kitchen clean handheld ~soft ~white', ['shampoo']),
  T('a towel', 'made bathroom home soft ~clean'),
  T('a toilet', 'made bathroom home water ~breaks white'),
  T('a bathtub', 'made bathroom home water ~bigPerson white', ['bath', 'shower']),
  T('a mirror', 'made bathroom home breaks ~handheld'),
  T('a broom', 'made home clean tool ~wood', ['mop', 'vacuum']),
  T('a ball', 'made toy sport round ~handheld ~soft ~outdoors ~school', ['soccer ball', 'football', 'basketball', 'baseball']),
  T('a kite', 'made toy flies outdoors ~paper ~tail'),
  T('a teddy bear', 'made toy home soft ~fur ~handheld brown', ['stuffed animal', 'teddy']),
  T('a balloon', 'made toy round ~flies ~breaks handheld ~red ~blue ~yellow'),
  T('a doll', 'made toy home handheld ~soft ~fur', ['action figure', 'barbie']),
  T('a skateboard', 'made ride wheels toy sport wood outdoors', ['scooter', 'roller skates']),
  T('a bike', 'made ride wheels metal outdoors ~toy ~sport ~city', ['bicycle']),
  T('a car', 'made ride wheels metal outdoors city bigPerson ~electric ~red ~blue ~black ~white', ['truck', 'van']),
  T('a bus', 'made ride wheels metal outdoors city bigPerson bigCar ~ticket ~school ~yellow', ['school bus']),
  T('a train', 'made ride wheels metal outdoors bigPerson bigCar ticket ~city ~electric', ['subway']),
  T('an airplane', 'made ride wheels metal flies outdoors bigPerson bigCar ticket ~tail ~white', ['plane', 'jet']),
  T('a helicopter', 'made ride flies metal outdoors bigPerson ~bigCar ~tail'),
  T('a boat', 'made ride water outdoors bigPerson ~bigCar ~wood ~metal', ['ship', 'sailboat', 'canoe']),
  T('a rocket', 'made flies space metal bigPerson bigCar ~ride ~hot ~dangerous ~white', ['spaceship', 'rocket ship']),
  T('a guitar', 'made music wood ~home ~toy ~electric', ['violin', 'ukulele']),
  T('a piano', 'made music home ~school wood bigPerson ~furniture black white', ['keyboard']),
  T('a drum', 'made music round ~school ~toy', ['drums']),
  T('a hat', 'made wear handheld ~soft ~home ~outdoors', ['cap', 'helmet']),
  T('shoes', 'made wear handheld ~home ~sport', ['sneakers', 'boots', 'shoe']),
  T('a coat', 'made wear soft ~cold ~outdoors', ['jacket', 'sweater']),
  T('glasses', 'made wear handheld breaks', ['sunglasses', 'eyeglasses']),
  T('a backpack', 'made school handheld ~wear', ['bag', 'schoolbag']),
  T('an umbrella', 'made outdoors handheld ~water ~metal'),
  T('a key', 'made metal handheld ~home', ['keys']),
  T('a coin', 'made metal round handheld', ['money', 'penny', 'quarter']),
  T('a candle', 'made home hot light ~breaks ~white'),
  T('a snowman', 'made outdoors cold white ~round'),
  T('a tree', 'alive plant outdoors wood bigPerson bigCar ~wild ~fruit green brown', ['bush']),
  T('a flower', 'alive plant outdoors handheld ~home ~wild ~red ~yellow ~white ~blue ~orange', ['rose', 'sunflower', 'daisy']),
  T('grass', 'alive plant outdoors ~wild ~farm ~sport green', ['lawn']),
  T('a rock', 'outdoors ~handheld ~round ~brown ~black', ['stone', 'pebble']),
  T('the sun', 'space hot light round bigPerson bigCar ~dangerous yellow'),
  T('the moon', 'space round bigPerson bigCar ~place ~light ~cold white'),
  T('a star', 'space hot light bigPerson bigCar ~white ~yellow', ['stars']),
  T('the earth', 'space round bigPerson bigCar place blue green', ['earth', 'planet', 'world', 'the world']),
  T('fire', 'hot light dangerous ~outdoors ~home red orange ~yellow', ['campfire', 'flame']),
  T('a rainbow', 'outdoors ~water bigCar red orange yellow green blue'),
  T('a cloud', 'outdoors water ~flies ~soft white', ['clouds']),
  T('snow', 'outdoors water cold soft white', ['snowflake', 'ice']),
];

/** Lowercase, no punctuation or "a/an/the" in front, no plural s: how guesses are compared. */
export function normalize(text: string): string {
  let t = text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  t = t.replace(/^(a|an|the|some|my|it s|its|is it|it is) /, '');
  t = t.replace(/^(a|an|the|some) /, '');
  if (t.length > 3 && t.endsWith('es') && /(ch|sh|x|ss)es$/.test(t)) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  return t.replace(/ /g, '');
}

/** Is this guess the thing? Its name or any of its other words, give or take "a", plurals and spaces. */
export function isRightGuess(guess: string, thing: Thing): boolean {
  const g = normalize(guess);
  if (!g) return false;
  return [thing.name, ...thing.aliases].some((n) => normalize(n) === g);
}

/** The thing a guess names, if the phone knows one. */
export function findThing(guess: string): Thing | null {
  return THINGS.find((t) => isRightGuess(guess, t)) ?? null;
}

/** A thing's answer to a question. */
export function truthOf(thing: Thing, q: QuestionId): Truth {
  return thing.yes.has(q) ? 'yes' : thing.sometimes.has(q) ? 'sometimes' : 'no';
}

/** The things in a category (or all of them). */
export const thingsIn = (category: Category | null) => (category ? THINGS.filter((t) => t.category === category) : [...THINGS]);

/** An idea for a thinker: a thing from the category, not one of `skip`. */
export function suggest(category: Category | null, rand: () => number, skip: readonly string[] = []): Thing {
  const pool = thingsIn(category);
  const fresh = pool.filter((t) => !skip.includes(t.name));
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(rand() * from.length)]!;
}

/** A thing's index in THINGS, by its name (what saved games keep). */
export const thingIndex = (name: string) => THINGS.findIndex((t) => t.name === name);

/** A seeded random number maker (mulberry32), so a game can be dealt again the same way. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** "an animal" for a category, or "anything" with none. */
export const categoryPhrase = (category: Category | null) => (category ? CATEGORY_INFO[category].a : 'anything');

/** A category from saved data, or null. */
export const parseCategory = (raw: unknown): Category | null => ((CATEGORIES as readonly unknown[]).includes(raw) ? (raw as Category) : null);
