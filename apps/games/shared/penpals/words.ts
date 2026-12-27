/**
 * Pen Pals' words, in three levels: easy (a thing), medium (a thing with more to it, or a
 * place), hard (a phrase, an idea). Our own, family friendly. A word may say other answers
 * that count, after bars: 'couch|sofa'. Guesses are matched kindly (game.ts), so plurals,
 * capitals, spaces and hyphens needn't be listed. The guesser's page never gets a word
 * before it's guessed, so only the Worker uses this list.
 */
import { LEVELS, type Level } from './levels';

const list = (text: string) => text.split(',').map((w) => w.trim()).filter(Boolean);

export const WORDS: Record<Level, readonly string[]> = {
  1: list(`apple, banana, carrot, pizza, donut|doughnut, ice cream, cupcake, egg, cheese, cookie, strawberry, pumpkin, watermelon, mushroom,
    cat|kitten, dog|puppy, fish, bird, rabbit|bunny, turtle|tortoise, snail, butterfly, bee|bumblebee, spider, elephant, giraffe, penguin, owl, frog|toad, snake, whale, duck, goat, cow, pig, crab,
    sun, moon, star, rainbow, cloud, snowman, tree, flower, cactus, mountain, fire, leaf, umbrella, house, bed, chair, door, key, clock, lamp, candle, book, pencil, scissors, balloon, kite, ball, drum,
    guitar, hat, sock, shoe, glasses, crown, ring, heart, robot, rocket|spaceship, car, bicycle|bike, train, sailboat|boat, airplane|plane, ladder, bucket, spoon, teapot, mug|cup, envelope|letter, present|gift, ghost`),
  2: list(`campfire, lighthouse, treehouse, sandcastle, windmill, igloo, tent, castle, bridge, waterfall, volcano, island|desert island, beach, farm, zoo, playground, library,
    dragon, unicorn, mermaid, dinosaur, octopus, jellyfish, hedgehog, flamingo, kangaroo, koala, sloth, squirrel, hummingbird, peacock, lobster, seahorse, llama|alpaca, raccoon, beaver,
    pancakes, spaghetti, popcorn, taco, sushi, sandwich, hot chocolate|hot cocoa, birthday cake, picnic, lemonade, waffle, toaster, blender,
    hammock, backpack, telescope, microscope, typewriter, camera, headphones, record player, piano, trumpet, violin, chandelier, rocking chair, bookshelf|bookcase, bathtub, fireplace, mailbox, wheelbarrow, watering can, scarecrow, birdhouse,
    hot air balloon, submarine, helicopter, roller coaster, ferris wheel, skateboard, surfboard, ice skates, snow globe, treasure map, message in a bottle, pirate ship, magic wand, wizard, astronaut, firefighter|fireman, chef|cook, beekeeper, knight, clown, scarf, mittens|gloves, wristwatch|watch, traffic light|stoplight, compass, anchor, puzzle|jigsaw puzzle, dominoes, paper airplane, trampoline`),
  3: list(`love letter, first date, road trip, traffic jam, bad hair day, brain freeze, daydream, homesick, sleepwalking, stage fright, sweet tooth, butterflies in your stomach, cold feet, early bird, night owl, couch potato, bookworm,
    walking the dog, washing the dishes|doing the dishes, burnt toast, midnight snack, breakfast in bed, pillow fight, snowball fight, hide and seek, tug of war, musical chairs, treasure hunt, movie night, board game night|game night, karaoke, haircut, moving day,
    shooting star, eclipse|solar eclipse, gravity, time machine|time travel, echo, tornado, earthquake, northern lights|aurora, high tide, full moon, spring cleaning, jet lag, photosynthesis, growth spurt,
    long distance phone call|phone call, pen pal|penpals, surprise party, housewarming, wedding, honeymoon, family reunion, group photo, lost luggage, window seat, scenic route, flat tire, parallel parking, elevator music, lost sock, broken umbrella,
    haunted house, abominable snowman|yeti, tooth fairy, sea monster, invisible man, secret passage, buried treasure, magic carpet|flying carpet, fortune teller|fortune cookie, knight in shining armor, happily ever after,
    piece of cake, spill the beans, raining cats and dogs, needle in a haystack, elephant in the room, when pigs fly|flying pig, head in the clouds, bull in a china shop, walking on eggshells, barking up the wrong tree, two peas in a pod, time flies,
    procrastination, jealousy, curiosity, teamwork, silence, patience, victory, balance, nostalgia, hiccups, recycling, rush hour, yard sale|garage sale, lemonade stand, bird watching, staring contest, sunburn, sleeping in`),
};

/** One word of each level, none in `avoid` (a pair's recent ones) unless a level has nothing else. */
export function offer(avoid: ReadonlySet<string>, rand: () => number): string[] {
  return LEVELS.map((l) => {
    const fresh = WORDS[l].filter((w) => !avoid.has(w));
    const from = fresh.length ? fresh : WORDS[l];
    return from[Math.floor(rand() * from.length)]!;
  });
}
