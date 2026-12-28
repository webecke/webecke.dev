/**
 * The tutorial card each game shows the first time someone opens it: a few short steps,
 * each with a picture (src/tutorial/art.tsx draws them, by `art`). No React, so the tests
 * can check every game has one.
 */
import { isGameId, type GameId } from '../../shared/games';

export interface TutorialStep {
  title: string;
  text: string;
  /** Its picture in art.tsx: `<game>-<n>`. */
  art: ArtName;
}

/** Every picture art.tsx draws. TypeScript makes sure each one has a drawing. */
export const ART_NAMES = [
  'waddle-1',
  'waddle-2',
  'waddle-3',
  'waddle-4',
  'birdle-1',
  'birdle-2',
  'birdle-3',
  'maki-1',
  'maki-2',
  'maki-3',
  'maki-4',
  'rounds-1',
  'rounds-2',
  'rounds-3',
  'rounds-4',
  'dash-1',
  'dash-2',
  'dash-3',
  'dash-4',
  'parry-1',
  'parry-2',
  'parry-3',
  'slinger-1',
  'slinger-2',
  'slinger-3',
  'tiles-1',
  'tiles-2',
  'tiles-3',
  'weave-1',
  'weave-2',
  'weave-3',
  'weave-4',
  'chess-1',
  'chess-2',
  'chess-3',
  'tack-1',
  'tack-2',
  'tack-3',
  'tack-4',
  'tidepool-1',
  'tidepool-2',
  'tidepool-3',
  'skyfleet-1',
  'skyfleet-2',
  'skyfleet-3',
  'runes-1',
  'runes-2',
  'runes-3',
  'orbit-1',
  'orbit-2',
  'orbit-3',
  'heist-1',
  'heist-2',
  'heist-3',
  'heist-4',
  'crowns-1',
  'crowns-2',
  'crowns-3',
  'crowns-4',
  'mahjong-1',
  'mahjong-2',
  'mahjong-3',
  'connect4-1',
  'connect4-2',
  'connect4-3',
  'filler-1',
  'filler-2',
  'filler-3',
  'dots-1',
  'dots-2',
  'dots-3',
  'penpals-1',
  'penpals-2',
  'penpals-3',
  'sumo-1',
  'sumo-2',
  'sumo-3',
  'royale-1',
  'royale-2',
  'royale-3',
  'royale-4',
  'rangriot-1',
  'rangriot-2',
  'rangriot-3',
  'rangriot-4',
  'mafia-1',
  'mafia-2',
  'mafia-3',
  'mafia-4',
  'undertow-1',
  'undertow-2',
  'undertow-3',
  'undertow-4',
  'tuned-1',
  'tuned-2',
  'tuned-3',
  'tuned-4',
  'conartists-1',
  'conartists-2',
  'conartists-3',
  'conartists-4',
  'quips-1',
  'quips-2',
  'quips-3',
  'quips-4',
  'quest-1',
  'quest-2',
  'quest-3',
  'quest-4',
  'questions-1',
  'questions-2',
  'questions-3',
  'questions-4',
  'twenty-1',
  'twenty-2',
  'twenty-3',
  'twenty-4',
  'ember-1',
  'ember-2',
  'ember-3',
  'ember-4',
  'chalice-1',
  'chalice-2',
  'chalice-3',
  'chalice-4',
  'gambit-1',
  'gambit-2',
  'gambit-3',
  'pulse-1',
  'pulse-2',
  'pulse-3',
  'pulse-4',
  'starslice-1',
  'starslice-2',
  'starslice-3',
  'buzzybee-1',
  'buzzybee-2',
  'buzzybee-3',
  'beacon-1',
  'beacon-2',
  'beacon-3',
  'gatecrash-1',
  'gatecrash-2',
  'gatecrash-3',
  'gatecrash-4',
  'lowstar-1',
  'lowstar-2',
  'lowstar-3',
  'lowstar-4',
  'gemnook-1',
  'gemnook-2',
  'gemnook-3',
  'gemnook-4',
  'wordwood-1',
  'wordwood-2',
  'wordwood-3',
  'wordwood-4',
  'ninefold-1',
  'ninefold-2',
  'ninefold-3',
  'ninefold-4',
  'skullking-1',
  'skullking-2',
  'skullking-3',
  'nightshift-1',
  'nightshift-2',
  'nightshift-3',
  'nightshift-4',
  'puppatch-1',
  'puppatch-2',
  'puppatch-3',
  'puppatch-4',
  'turkeytrot-1',
  'turkeytrot-2',
  'turkeytrot-3',
  'conductor-1',
  'conductor-2',
  'conductor-3',
  'bannerfall-1',
  'bannerfall-2',
  'bannerfall-3',
  'bannerfall-4',
  'solnox-1',
  'solnox-2',
  'solnox-3',
  'solnox-4',
] as const;
export type ArtName = (typeof ART_NAMES)[number];

export const TUTORIALS: Record<GameId, TutorialStep[]> = {
  waddle: [
    {
      title: 'One penguin per row',
      text: 'Every row and every column gets exactly one penguin. Tap a square to place one.',
      art: 'waddle-1',
    },
    {
      title: 'One per color of ice',
      text: 'Each colored patch of ice (a floe) gets exactly one penguin too.',
      art: 'waddle-2',
    },
    {
      title: 'No huddling',
      text: 'Penguins can’t touch, not even corner to corner.',
      art: 'waddle-3',
    },
    {
      title: 'Three lives',
      text: 'A wrong penguin costs a life. Want it calmer? Pick Relaxed mode, or turn on Super penguin to mark the squares each one rules out.',
      art: 'waddle-4',
    },
  ],
  birdle: [
    {
      title: 'Guess the word',
      text: 'Type any five-letter word and press Enter. You get six tries to find the hidden one.',
      art: 'birdle-1',
    },
    {
      title: 'Read the eggs',
      text: 'Hatched (blue): right letter, right spot. Speckled (orange): in the word, wrong spot. Pale: not in the word.',
      art: 'birdle-2',
    },
    {
      title: 'Hatch it',
      text: 'Use the clues to narrow it down. Everyone gets the same word each day, and Practice has as many extra as you like.',
      art: 'birdle-3',
    },
  ],
  maki: [
    {
      title: 'Tap a box',
      text: 'Its last piece of sushi waits at the opening, then hops onto the next empty seat. The belt carries it round past every bento box.',
      art: 'maki-1',
    },
    {
      title: 'First box with room',
      text: 'A piece drops into the first box it reaches that’s empty or has the same kind on top. Timing matters.',
      art: 'maki-2',
    },
    {
      title: 'Four of a kind',
      text: 'A box holding four of one kind closes its lid. Close every box to clear the level.',
      art: 'maki-3',
    },
    {
      title: 'Don’t jam the belt',
      text: 'The belt has only a few seats. Every seat full, with nothing that can drop anywhere, and the kitchen jams.',
      art: 'maki-4',
    },
  ],
  rounds: [
    {
      title: 'One call per card',
      text: 'Each card is a decision in an emergency. Swipe left or right, or use the buttons, to choose.',
      art: 'rounds-1',
    },
    {
      title: 'Watch the meters',
      text: 'Stability, time, trust and resources move with every choice. Dots show which ones a choice will move as you lean the card.',
      art: 'rounds-2',
    },
    {
      title: 'Don’t hit the edge',
      text: 'A meter that reaches empty or full ends the case.',
      art: 'rounds-3',
    },
    {
      title: 'Learn from the debrief',
      text: 'After each case you see every call explained. Get 80% best calls to master it and unlock harder cases.',
      art: 'rounds-4',
    },
  ],
  dash: [
    {
      title: 'Find the stairs',
      text: 'Every floor has stairs down. Swipe on the board or use the pad; tap the hourglass to wait.',
      art: 'dash-1',
    },
    {
      title: 'Bump to fight',
      text: 'Step into a monster to hit it. Every time you move, the monsters move too.',
      art: 'dash-2',
    },
    {
      title: 'Grab the loot',
      text: 'Gold adds to your score; potions give back two hearts.',
      art: 'dash-3',
    },
    {
      title: 'Pick a boon',
      text: 'Each time you go down, choose one of three boons. How deep can you go?',
      art: 'dash-4',
    },
  ],
  parry: [
    {
      title: 'Four lanes',
      text: 'Attackers rush at you from four sides.',
      art: 'parry-1',
    },
    {
      title: 'Parry at the gate',
      text: 'Tap that side (or press that arrow) just as an attacker reaches your gate. Spot on is a perfect.',
      art: 'parry-2',
    },
    {
      title: 'Keep the streak',
      text: 'Parries in a row build your multiplier. A miss costs a heart, and parrying at nothing makes you stagger.',
      art: 'parry-3',
    },
  ],
  slinger: [
    {
      title: 'Creatures carry runes',
      text: 'Each creature marching at you holds a stack of runes. Strip them all to beat it.',
      art: 'slinger-1',
    },
    {
      title: 'Draw to cast',
      text: 'Draw on the field: a line for Fire, a circle for Frost, a V for Storm.',
      art: 'slinger-2',
    },
    {
      title: 'Hit the front rune',
      text: 'A spell removes that rune from every creature showing it at the front. Hit several at once for more points.',
      art: 'slinger-3',
    },
  ],
  tiles: [
    {
      title: 'Tap the dark tiles',
      text: 'Keys scroll down four lanes. Tap the lane of each dark tile, lowest first.',
      art: 'tiles-1',
    },
    {
      title: 'Don’t miss',
      text: 'A tap in the wrong lane, or a tile that slips off the bottom, costs a heart.',
      art: 'tiles-2',
    },
    {
      title: 'It speeds up',
      text: 'Every tile makes the keys a little faster. Every 50 gives a heart back.',
      art: 'tiles-3',
    },
  ],
  weave: [
    {
      title: 'Swap to match',
      text: 'Swap two gems side by side to line up three or more of a kind. Swipe, or tap one then the other.',
      art: 'weave-1',
    },
    {
      title: 'Meet the goals',
      text: 'Each level gives you some moves and goals: crack hex stones, fade glyphs, bring relics down, or reach a score.',
      art: 'weave-2',
    },
    {
      title: 'Big matches charge gems',
      text: '4 in a line makes Fire, an L or T a Nova, a square a Wisp, and 5 in a line a Storm. Swap two charged gems together for more.',
      art: 'weave-3',
    },
    {
      title: 'Earn stars, open the map',
      text: 'Moves left over turn into points. Win for up to three stars, and the next level on the map opens.',
      art: 'weave-4',
    },
  ],
  chess: [
    {
      title: 'Pick how to play',
      text: 'The computer, a friend on this phone, or anyone online. Online, the host picks a side and a clock (or none).',
      art: 'chess-1',
    },
    {
      title: 'Send the code',
      text: 'Online, send your table’s code or link. Whoever joins takes the other side, and anyone can watch.',
      art: 'chess-2',
    },
    {
      title: 'Take turns',
      text: 'Tap a piece, then where it goes. Checkmate wins; the sides swap for the next game.',
      art: 'chess-3',
    },
  ],
  tack: [
    {
      title: 'Three in a row',
      text: 'Classic is tic-tac-toe: take turns, and three in a row wins.',
      art: 'tack-1',
    },
    {
      title: 'Ultimate: nine boards',
      text: 'Ultimate has nine small boards. Win a small board with three in a row.',
      art: 'tack-2',
    },
    {
      title: 'Where you play sends them',
      text: 'The square you pick sends the other player to the matching small board.',
      art: 'tack-3',
    },
    {
      title: 'Win three boards',
      text: 'Three small boards in a row win. Play the computer, a friend on this phone, or anyone online.',
      art: 'tack-4',
    },
  ],
  tidepool: [
    {
      title: 'Slide your shells',
      text: 'On your turn, move one shell, or a straight line of 2 or 3, one step.',
      art: 'tidepool-1',
    },
    {
      title: 'Outnumber to shove',
      text: 'Along the line you can push fewer of their shells: 2 push 1, 3 push 1 or 2.',
      art: 'tidepool-2',
    },
    {
      title: 'Into the sea',
      text: 'Shove 4 of their shells off the edge to win.',
      art: 'tidepool-3',
    },
  ],
  skyfleet: [
    {
      title: 'Lost in the fog',
      text: 'You only see what your ships can see. Ships in clouds are hidden unless you’re right next to them.',
      art: 'skyfleet-1',
    },
    {
      title: 'Move, then fire',
      text: 'Each turn, move one ship, then fire one ship at any cell in range, seen or not.',
      art: 'skyfleet-2',
    },
    {
      title: 'Listen and sink',
      text: 'Everyone hears every shot. Use what you hear to find their fleet, and sink it all to win.',
      art: 'skyfleet-3',
    },
  ],
  runes: [
    {
      title: 'Pick in secret',
      text: 'Every wizard picks one rune at the same time. Nobody sees the others’ picks.',
      art: 'runes-1',
    },
    {
      title: 'All at once',
      text: 'When everyone has picked, all the runes go off together.',
      art: 'runes-2',
    },
    {
      title: 'Outguess them',
      text: 'Spark and Storm hit, Ward blocks, Mirror throws back, Mend heals, Focus builds mana. Last wizard standing wins.',
      art: 'runes-3',
    },
  ],
  orbit: [
    {
      title: 'Aim your shot',
      text: 'Drag the arrow from your moon: its direction is the angle, its length the power.',
      art: 'orbit-1',
    },
    {
      title: 'Gravity bends it',
      text: 'Everyone fires together, and planets pull every shot along the way.',
      art: 'orbit-2',
    },
    {
      title: 'Last moon wins',
      text: 'A direct hit does the most damage; a near miss splashes. Be the last moon standing.',
      art: 'orbit-3',
    },
  ],
  heist: [
    {
      title: 'One crew',
      text: 'You all win or lose together: crack the vault and get the gem out the door.',
      art: 'heist-1',
    },
    {
      title: 'Each sees a part',
      text: 'The Lookout sees guards, the Hacker cameras, the Fixer plates, and the Safecracker the vault.',
      art: 'heist-2',
    },
    {
      title: 'Ping your crew',
      text: 'Drop a danger or go ping so the crew knows what only you can see.',
      art: 'heist-3',
    },
    {
      title: 'Stay unseen',
      text: 'Everyone picks a step in secret. Get spotted and the alarm rises; full alarm or dawn and it’s over.',
      art: 'heist-4',
    },
  ],
  crowns: [
    {
      title: 'Write your orders',
      text: 'Each round, give every army an order in secret: hold, march next door, or support.',
      art: 'crowns-1',
    },
    {
      title: 'All at once',
      text: 'Orders happen together. The stronger army wins; each support adds one. A tie bounces.',
      art: 'crowns-2',
    },
    {
      title: 'Take the crowns',
      text: 'Towns are worth 1, castles 1 and the throne 2. A crown is yours while your army last stood on it.',
      art: 'crowns-3',
    },
    {
      title: 'Most crowns wins',
      text: 'Hold your castle to raise more armies. After 12 rounds, the most crowns wins.',
      art: 'crowns-4',
    },
  ],
  mahjong: [
    {
      title: 'Draw, then throw',
      text: 'You hold 13 tiles. On your turn you draw one, then tap a tile twice to throw it into the middle.',
      art: 'mahjong-1',
    },
    {
      title: 'Claim a thrown tile',
      text: 'Finish three the same (pung) from anyone, or a run in one suit (chow) from the player before you.',
      art: 'mahjong-2',
    },
    {
      title: 'Four sets and a pair',
      text: 'Win with four sets and a pair. Bigger hands score more faan: one suit, all pungs, dragons, your own wind.',
      art: 'mahjong-3',
    },
  ],
  connect4: [
    {
      title: 'Drop a disc',
      text: 'On your turn, tap a column, then Send. Your disc falls to the lowest open spot. The lightning bolt skips Send.',
      art: 'connect4-1',
    },
    {
      title: 'Line up four',
      text: 'First to get 4 of their own in a row wins: across, up and down, or on a slant.',
      art: 'connect4-2',
    },
    {
      title: 'Watch for threes',
      text: 'If they have 3 in a row with an open end, block it. A full board with no four is a draw.',
      art: 'connect4-3',
    },
  ],
  filler: [
    {
      title: 'Pick a color',
      text: 'You start with one corner. Pick a color, then Send: all your land turns that color, taking the free tiles of it that touch you. The lightning bolt skips Send.',
      art: 'filler-1',
    },
    {
      title: 'Two are blocked',
      text: 'You can’t pick your own color or the other player’s. Changing color takes it away from them for a turn.',
      art: 'filler-2',
    },
    {
      title: 'Own more than half',
      text: 'Land you take is yours for good. Pass half the board and you win on the spot.',
      art: 'filler-3',
    },
  ],
  dots: [
    {
      title: 'Draw a line',
      text: 'Take turns joining two dots next to each other. Tap a line to pick it, then tap Send to draw it.',
      art: 'dots-1',
    },
    {
      title: 'Close a box, go again',
      text: 'Draw a box’s last side and it’s yours, whoever drew the rest. Then you have to draw another line.',
      art: 'dots-2',
    },
    {
      title: 'Mind the third side',
      text: 'A box with three sides is a gift to the other player. When every line is drawn, the most boxes wins.',
      art: 'dots-3',
    },
  ],
  penpals: [
    {
      title: 'Pick a word and draw it',
      text: 'It’s for two people. Pick one of three words, where harder ones are worth more, or write your own. There’s no clock.',
      art: 'penpals-1',
    },
    {
      title: 'They guess it',
      text: 'They watch it draw itself and get three guesses, with hints if they’re stuck. Each one guessed grows your streak together.',
      art: 'penpals-2',
    },
    {
      title: 'Then swap',
      text: 'Now they draw one for you. Play on a call and see each other’s lines appear. Every drawing is kept in your sketchbook.',
      art: 'penpals-3',
    },
  ],
  sumo: [
    {
      title: 'Your arrow spins',
      text: 'Your goat’s arrow keeps turning. Hold your button to stop it and wind up.',
      art: 'sumo-1',
    },
    {
      title: 'Let go to charge',
      text: 'Release and your goat charges where the arrow points.',
      art: 'sumo-2',
    },
    {
      title: 'Shove them out',
      text: 'Push the other goat out of the ring. It shrinks, so be quick. First to 3 rounds wins.',
      art: 'sumo-3',
    },
  ],
  royale: [
    {
      title: 'Run around',
      text: 'Move with the stick (or WASD / arrows).',
      art: 'royale-1',
    },
    {
      title: 'Butt to charge',
      text: 'Hold the butt button to wind up, let go to charge the way you face.',
      art: 'royale-2',
    },
    {
      title: 'Send them flying',
      text: 'Every hit makes a goat dizzier, so the next one sends it further. Fall off and lose a life.',
      art: 'royale-3',
    },
    {
      title: 'Last goat standing',
      text: 'The island crumbles as you play. Grab a golden clover to grow big and heavy.',
      art: 'royale-4',
    },
  ],
  rangriot: [
    {
      title: 'Throw and catch',
      text: 'Hold RANG to wind up, let go to throw the way you face. It flies back to you: catch it to throw again.',
      art: 'rangriot-1',
    },
    {
      title: 'Swipe and dash',
      text: 'Tap RANG to swipe up close and knock throws away. DASH hops over pits and out of the way.',
      art: 'rangriot-2',
    },
    {
      title: 'Portals and power-ups',
      text: 'Portals take you, throws and shots across the arena. Grab power-ups for triple throws, spark bolts, traps and more.',
      art: 'rangriot-3',
    },
    {
      title: 'Last one standing',
      text: 'One hit and you’re out of the round. The last critter standing scores a point; first to the target wins.',
      art: 'rangriot-4',
    },
  ],
  mafia: [
    {
      title: 'Get your role',
      text: 'Everyone joins with a code on their own phone and gets a secret role: town, Mafia, or something stranger.',
      art: 'mafia-1',
    },
    {
      title: 'Night',
      text: 'Everyone taps something at night. The Mafia picks a victim; the Doctor, Detective and others use their powers.',
      art: 'mafia-2',
    },
    {
      title: 'Day',
      text: 'See who fell, talk it over, and vote someone out.',
      art: 'mafia-3',
    },
    {
      title: 'Win for your side',
      text: 'Town wins when the killers are gone. The Mafia wins once it’s half of those left.',
      art: 'mafia-4',
    },
  ],
  undertow: [
    {
      title: 'Divers and Mimics',
      text: 'Most players are divers. One to three are Mimics wearing diving suits.',
      art: 'undertow-1',
    },
    {
      title: 'Walk and fix',
      text: 'Drag (or use the arrows) to walk the station. Divers do jobs: little games at stations.',
      art: 'undertow-2',
    },
    {
      title: 'Your lamp',
      text: 'You only see what your lamp lights up. Mimics ambush divers in the dark and sabotage.',
      art: 'undertow-3',
    },
    {
      title: 'Meet and vote',
      text: 'Report a helmet or ring the bell to meet, talk, and vote someone up to the surface.',
      art: 'undertow-4',
    },
  ],
  tuned: [
    {
      title: 'Pick up a signal',
      text: 'Your phone shows a channel between two ends, and where the hidden signal is on it.',
      art: 'tuned-1',
    },
    {
      title: 'Give a clue',
      text: 'Write a word or a short phrase that sits right at the signal. With 3 or more, you all write at once.',
      art: 'tuned-2',
    },
    {
      title: 'Tune your needle',
      text: 'Clues come up one by one. Everyone else drags their needle to where they think the signal is.',
      art: 'tuned-3',
    },
    {
      title: 'Score by the bands',
      text: 'Right on it scores 5, then 3, 2 and 1 further out. Whoever gave the clue gets double the middle score.',
      art: 'tuned-4',
    },
  ],
  conartists: [
    {
      title: 'Draw the art',
      text: 'It’s played in a Webecke Party. Your phone shows a secret prompt from a ridiculous patron. Draw it, with no words.',
      art: 'conartists-1',
    },
    {
      title: 'Fake the prompt',
      text: 'The pieces are hung one at a time. For each, make up what the patron asked for, and make it sound real.',
      art: 'conartists-2',
    },
    {
      title: 'Find the real one',
      text: 'Everyone but the artist votes for the prompt they think is real.',
      art: 'conartists-3',
    },
    {
      title: 'Get paid',
      text: 'You’re paid for finding the real prompt, for fooling people with yours, and for drawing a piece people understand.',
      art: 'conartists-4',
    },
  ],
  quips: [
    {
      title: 'Two prompts each',
      text: 'It’s played in a Webecke Party. Each round, you get two prompts on your phone. Write something funny for each.',
      art: 'quips-1',
    },
    {
      title: 'The duel',
      text: 'Someone else had each of your prompts. Your two answers face off on screen, with no names.',
      art: 'quips-2',
    },
    {
      title: 'Everyone votes',
      text: 'Everyone not in the duel votes for the better answer. Take every vote and your rival is Unhorsed!',
      art: 'quips-3',
    },
    {
      title: 'The Grand Melee',
      text: 'Last, everyone answers one prompt and votes for a favorite. The top score takes the crown.',
      art: 'quips-4',
    },
  ],
  quest: [
    {
      title: 'A party game on the TV',
      text: 'It’s played in a Webecke Party with a TV. Each of you, or each team, picks a piece and a color to hop along the map.',
      art: 'quest-1',
    },
    {
      title: 'Roll and hop',
      text: 'On your turn, roll on your phone. Spaces pay marbles, cost marbles, give power-ups or start a duel.',
      art: 'quest-2',
    },
    {
      title: 'A minigame every round',
      text: 'Everyone plays on their phone. First place gets 10 marbles, then 7, 5, 3, and 1 for the rest.',
      art: 'quest-3',
    },
    {
      title: 'Buy the Box',
      text: 'Pass the Box with 20 marbles to buy it: at the summit, on a beach or in a room. The most Boxes wins all the marbles.',
      art: 'quest-4',
    },
  ],
  questions: [
    {
      title: 'Two of you, one phone',
      text: 'Sit close. Pick a ready-made pack, or make your own deck from a few quick choices.',
      art: 'questions-1',
    },
    {
      title: 'Take turns reading',
      text: 'The card says whose turn it is. Read the question out, then you both answer it.',
      art: 'questions-2',
    },
    {
      title: 'A little deeper each set',
      text: 'Three sets, each more personal than the last. Skip any question you’d rather not answer.',
      art: 'questions-3',
    },
    {
      title: 'Face each other',
      text: 'Lay the phone flat between you and turn on Face each other: each question turns to face whoever reads it.',
      art: 'questions-4',
    },
  ],
  twenty: [
    {
      title: 'Think of something',
      text: 'One of you picks an animal, a person, a place, a food or a thing, and keeps it secret. Stuck? Tap Idea.',
      art: 'twenty-1',
    },
    {
      title: 'Yes-or-no questions',
      text: 'Everyone else asks out loud. The thinker answers and taps Yes, No, Sometimes or Not sure.',
      art: 'twenty-2',
    },
    {
      title: 'Twenty to guess it',
      text: 'Every question and every guess uses one. Guess it to score a point; if all twenty go, the thinker scores.',
      art: 'twenty-3',
    },
    {
      title: 'Or play the phone',
      text: 'On your own? Think of something and let the phone ask, or let the phone think of something and you ask.',
      art: 'twenty-4',
    },
  ],
  ember: [
    {
      title: 'Grow a tribe',
      text: 'You start with one city on a wild map. Each turn your cities earn stars to spend. Thirty turns, then the best score wins.',
      art: 'ember-1',
    },
    {
      title: 'Move and fight',
      text: 'Tap a unit: tiles with a white dot are where it can go, red ones what it can hit, with the damage it would do.',
      art: 'ember-2',
    },
    {
      title: 'Take villages',
      text: 'End a turn with a unit on a village, then press Take: it becomes your city. Enemy cities fall the same way.',
      art: 'ember-3',
    },
    {
      title: 'Gather and learn',
      text: 'Tap your land to gather berries, fish and more: cities grow and pick rewards. Techs unlock new units and skills.',
      art: 'ember-4',
    },
  ],
  chalice: [
    {
      title: 'Boards inside boards',
      text: 'Each small board runs across and down, like a chessboard. Each next direction steps from one small board to the same spot on the next one.',
      art: 'chalice-1',
    },
    {
      title: 'Tap a piece',
      text: 'Dots show where it can go and rings what it can take. Its lines light up in each direction\'s color.',
      art: 'chalice-2',
    },
    {
      title: 'The real pieces',
      text: 'Rooks slide along one direction, bishops along two at once, knights jump 2 and 1, and queens go any straight way. More dimensions only means more ways to go.',
      art: 'chalice-3',
    },
    {
      title: 'Checkmate wins',
      text: 'As in chess, you can\'t leave your king in check. A king in check glows red; trap the other king so it can\'t get out, and you win.',
      art: 'chalice-4',
    },
  ],
  gambit: [
    {
      title: 'Pick a coach',
      text: 'Six woodland coaches, from Pip (just learning) to Old Wren. Each plays you and explains as you go.',
      art: 'gambit-1',
    },
    {
      title: 'Every move gets a grade',
      text: 'After your move the coach says how good it was and why. Slipped? Show me draws the better move.',
      art: 'gambit-2',
    },
    {
      title: 'Lessons and puzzles',
      text: 'Lessons teach forks, pins and plans on the board. Solve today’s puzzle and keep your streak going.',
      art: 'gambit-3',
    },
  ],
  pulse: [
    {
      title: 'Tap as it lands',
      text: 'Notes fly out from the middle. Tap the pad just as a note touches the ring: the closer to the beat, the more it scores.',
      art: 'pulse-1',
    },
    {
      title: 'Hold the diamonds',
      text: 'A diamond has a tail. Press as it reaches the ring and keep holding until the tail ends.',
      art: 'pulse-2',
    },
    {
      title: 'Gold comes in pairs',
      text: 'Gold notes joined by an arc land together: hit both pads at once, with two fingers or two keys.',
      art: 'pulse-3',
    },
    {
      title: 'Keys and timing',
      text: 'On a keyboard the pads are W E D C X Z A Q, round S. If good taps say SLOW, check your timing from the song list.',
      art: 'pulse-4',
    },
  ],
  starslice: [
    {
      title: 'Slice the stars',
      text: 'Stars fly up from the bottom. Drag across them to slice them, or tap one. Slice enough to finish the level.',
      art: 'starslice-1',
    },
    {
      title: 'Comets and moons',
      text: 'A comet counts 2 and a smiling moon counts 3, so they get you there faster.',
      art: 'starslice-2',
    },
    {
      title: 'Leave the rocks',
      text: 'You have 3 hearts. Slicing a grumpy rock costs one, and so does a star that falls off the bottom.',
      art: 'starslice-3',
    },
  ],
  buzzybee: [
    {
      title: 'Tap to flap',
      text: 'Buzzy Bee bobs in the meadow until you start. Tap anywhere, or press Space, to flap. She floats down between flaps.',
      art: 'buzzybee-1',
    },
    {
      title: 'Fly through the gap',
      text: 'Tree trunks covered in flowers come toward her. Steer her through the gap between the top and bottom trunks.',
      art: 'buzzybee-2',
    },
    {
      title: 'One point a trunk',
      text: 'Every pair of trunks you fly through is one point. Bump a trunk or the grass and the flight is over. Beat your best!',
      art: 'buzzybee-3',
    },
  ],
  beacon: [
    {
      title: 'The light aims itself',
      text: 'Shades come out of the storm from every side. The lighthouse shoots the nearest ones inside its dashed circle, all on its own.',
      art: 'beacon-1',
    },
    {
      title: 'Everything fights on its own',
      text: 'Abilities go off by themselves once they’re charged and would help, like Flare when shades get close. Augments add more fighters: sentries, rings, mines and more.',
      art: 'beacon-2',
    },
    {
      title: 'Spend sparks between runs',
      text: 'Each shade drops sparks. Between runs, buy lenses, abilities and augments in the Armory, pick a loadout for the level, and buy upgrades that last in the Workshop.',
      art: 'beacon-3',
    },
  ],
  gatecrash: [
    {
      title: 'Drag to steer',
      text: 'Your band of archers marches up the road by itself. Drag left and right anywhere on the road, or hold the arrow keys, to steer.',
      art: 'gatecrash-1',
    },
    {
      title: 'Pick the best gate',
      text: 'Each row of gates changes your band. Walk through one: blue ones grow it, red ones shrink it. Work out which sum gives you more archers.',
      art: 'gatecrash-2',
    },
    {
      title: 'Shoot as you go',
      text: 'Your archers shoot ahead all the time. Gates with a target grow when you hit them, crates break open, and bandits fall before they reach you.',
      art: 'gatecrash-3',
    },
    {
      title: 'Crash the Gatekeeper',
      text: 'Dodge spikes and blades. At the end, the Gatekeeper takes as many archers as its number. Have more and you win; coins from every run buy upgrades.',
      art: 'gatecrash-4',
    },
  ],
  lowstar: [
    {
      title: 'Turns go by speed',
      text: 'Faster fighters move more often. The line along the top of a fight shows who moves next. Tap Auto any time to let the squad fight on its own.',
      art: 'lowstar-1',
    },
    {
      title: 'Strike or use a skill',
      text: 'On a hero’s turn, tap a monster, then Strike to earn a squad point or use the hero’s Skill to spend one. The squad shares up to 5.',
      art: 'lowstar-2',
    },
    {
      title: 'Break their guard',
      text: 'The white bar is a monster’s guard. Only the elements shown under it crack it. Break it to knock the monster back in line, and stop a boss gathering power.',
      art: 'lowstar-3',
    },
    {
      title: 'Raise any hero to 5 stars',
      text: 'A full charge lets a hero cut in with an ultimate. Clear floors to earn crystals for summons, gold for levels, and star shards to promote even a 1-star hero to 5.',
      art: 'lowstar-4',
    },
  ],
  gemnook: [
    {
      title: 'Wrong gems can move',
      text: 'Tap a gem on the wrong color. It and the touching wrong gems of that color go into the tray.',
      art: 'gemnook-1',
    },
    {
      title: 'The tray has room',
      text: 'The tray holds only so many gems. If a group is bigger than the free slots, as many as fit go in.',
      art: 'gemnook-2',
    },
    {
      title: 'Tap an empty socket',
      text: 'Tap an empty socket to pull a matching gem from the tray. Gems already on the right color stay put.',
      art: 'gemnook-3',
    },
    {
      title: 'Fill the picture',
      text: 'Finish when every socket holds its color. Undo the last move, or restart if the tray is full and stuck.',
      art: 'gemnook-4',
    },
  ],
  wordwood: [
    {
      title: 'Find every word',
      text: 'Each word in the list hides in the grid in a straight line. Find them all to clear the level.',
      art: 'wordwood-1',
    },
    {
      title: 'Drag across it',
      text: 'Drag from a word’s first letter to its last, or tap the first letter and then the last. Found words stay marked.',
      art: 'wordwood-2',
    },
    {
      title: 'New ways to hide',
      text: 'Words start out across and down. Later levels add diagonals, then backwards, and at last every way.',
      art: 'wordwood-3',
    },
    {
      title: 'Levels grow',
      text: 'Grids get bigger, with more and longer words. A hint lights a first letter; clear a grid with none for 3 stars.',
      art: 'wordwood-4',
    },
  ],
  ninefold: [
    {
      title: 'One of each',
      text: 'Fill the empty cells so every row, column and box holds each number once: 1 to 6 on a mini, 1 to 9 on a classic.',
      art: 'ninefold-1',
    },
    {
      title: 'Tap, then pick',
      text: 'Tap an empty cell, then a number under the grid. On a keyboard, arrow keys move and number keys fill.',
      art: 'ninefold-2',
    },
    {
      title: 'Notes and mistakes',
      text: 'The pencil jots small notes. A wrong number turns red; with the mistake limit on, three starts the puzzle over.',
      art: 'ninefold-3',
    },
    {
      title: 'Quick, classic or levels',
      text: 'Play a quick 6×6, a classic 9×9 at any difficulty, the endless levels or today’s puzzle. No hints or mistakes earns 3 stars.',
      art: 'ninefold-4',
    },
  ],
  skullking: [
    {
      title: 'Play with your own cards',
      text: 'Deal and play Skull King as usual. This phone keeps score: add everyone in seating order and pick who deals first.',
      art: 'skullking-1',
    },
    {
      title: 'Bids, then tricks',
      text: 'Once bids are shown, tap in each one. After the last trick, tap in how many each player won.',
      art: 'skullking-2',
    },
    {
      title: 'Bonuses do the math',
      text: 'Tap Bonuses for 14s, captures and loot. The phone checks the tricks add up and scores the round. Tap Share so others can watch.',
      art: 'skullking-3',
    },
  ],
  puppatch: [
    {
      title: 'Puppies guard the path',
      text: 'Baby pups sit on garden spots and bark at pests walking the dirt path to the Cozy Doghouse. Keep the doghouse above 0 HP.',
      art: 'puppatch-1',
    },
    {
      title: 'Merge matching pups',
      text: 'Drag a puppy, or tap one then tap a spot. Two of the same breed and level merge into a bigger, stronger pup.',
      art: 'puppatch-2',
    },
    {
      title: 'Rescue locked friends',
      text: 'Tap a basket, or wait until no pest is in range, and nearby pups chip it open. The rescued puppy joins you and unlocks that breed.',
      art: 'puppatch-3',
    },
    {
      title: 'Call more puppies',
      text: 'Pests drop Treats. Spend them to Call a Puppy onto an open spot. Clear every wave to finish the level.',
      art: 'puppatch-4',
    },
  ],
  turkeytrot: [
    {
      title: 'Tap to jump',
      text: 'Tap to set Fred running: then he runs by himself. Tap, or press Space, to jump. Hold it for a big jump; let go early for a short hop.',
      art: 'turkeytrot-1',
    },
    {
      title: 'Mind the hawks',
      text: 'Hawks fly low, middle or high. Jump the low ones, run under the high ones, and duck the middle ones: swipe down and hold, hold Duck, or hold ↓.',
      art: 'turkeytrot-2',
    },
    {
      title: 'How far can he go?',
      text: 'Fred speeds up as he runs. One bump and the run is over. Your score is how far he got, in metres. Beat your best!',
      art: 'turkeytrot-3',
    },
  ],
  conductor: [
    {
      title: 'Tap to stop a train',
      text: 'Trains drive in by themselves. Tap one to stop it for a moment, then it goes again. Tap it once more to let it go early.',
      art: 'conductor-1',
    },
    {
      title: 'Swipe to go faster',
      text: 'Swipe a train the way it’s going to get it across quicker. It stays fast until you stop it.',
      art: 'conductor-2',
    },
    {
      title: 'Don’t let them meet',
      text: 'A signal blinks where the next train is coming in. One crash ends the run. Your score is how many trains get across.',
      art: 'conductor-3',
    },
  ],
  nightshift: [
    {
      title: 'Ride the elevators down',
      text: 'Stand by an elevator and it comes to your floor. Walk in, then hold ↑ or ↓ to ride. Walk out at any floor.',
      art: 'nightshift-1',
    },
    {
      title: 'Grab every blueprint',
      text: 'Doors that glow teal hide a blueprint. Stand at one and press ↑ to slip in. The street door opens once you have them all.',
      art: 'nightshift-2',
    },
    {
      title: 'Duck high, jump low',
      text: 'Watchbots step out of the other doors and shoot. Duck under high shots and jump over low ones, and shoot back.',
      art: 'nightshift-3',
    },
    {
      title: 'Lights out',
      text: 'Jump and shoot a lamp: it falls on any bot below, and the dark slows the rest down for a while.',
      art: 'nightshift-4',
    },
  ],
  bannerfall: [
    {
      title: 'Play cards from your hand',
      text: 'You hold four cards from your deck of six. Drag one onto your side of the river; the next card comes up. Gold comes in at the same rate for everyone.',
      art: 'bannerfall-1',
    },
    {
      title: 'Nearest bridge, then towers',
      text: 'Each troop takes the bridge nearest where you dropped it and goes for the nearest enemy tower before the keep. Fallen towers stay down.',
      art: 'bannerfall-2',
    },
    {
      title: 'Give one troop an order',
      text: 'Tap one of your troops, then Hold, Defend or Attack and tap a spot. Barricades hold the enemy up on a bridge.',
      art: 'bannerfall-3',
    },
    {
      title: 'Bring down their keep',
      text: 'Pikemen stop knights, knights charge and stun, rams and sappers break towers. Throw a boulder with the catapult and sound the rally horn to help.',
      art: 'bannerfall-4',
    },
  ],
  solnox: [
    {
      title: 'A Sol and a Nox',
      text: 'Each team is two: Sol, who is day, and Nox, who is night. On a phone, drag to walk and tap Jump. On one keyboard Sol moves with W A S D and Nox with the arrows; up jumps.',
      art: 'solnox-1',
    },
    {
      title: 'Your own light',
      text: 'Sol wades through sun pools and Nox through shadow pools. The other one’s pool is deadly, and so are brambles and thorn beetles.',
      art: 'solnox-2',
    },
    {
      title: 'Help each other through',
      text: 'Stand on a plate to hold a gate open for your partner, or pull a lever (the Lever button, or down on a keyboard). Touch a flag to come back there after a fall.',
      art: 'solnox-3',
    },
    {
      title: 'Both to your doors',
      text: 'The level is done when Sol stands in the sun door and Nox in the moon door. Online, every team plays the same map at once.',
      art: 'solnox-4',
    },
  ],
};

/** The game whose pages these are, by the path's first part (Waddles' is `waddles`, Sudoku's `sudoku`). */
export function gameAt(path: string): GameId | null {
  const slug = path.split('/')[1] ?? '';
  if (slug === 'waddles') return 'waddle';
  if (slug === 'sudoku') return 'ninefold';
  return isGameId(slug) && slug !== 'waddle' && slug !== 'ninefold' ? slug : null;
}

/**
 * Pages that open no tutorial: big-screen TV pages, which the room watches and nobody
 * reads up close.
 */
export function showsTutorial(path: string): boolean {
  return gameAt(path) !== null && !/^\/(mafia|undertow|royale|rangriot|tuned)\/(?:[A-Za-z]{2}){2,3}\/tv$/.test(path);
}

/** The window event that opens the card again (the header's "How to play"). */
export const OPEN_TUTORIAL = 'games:tutorial';
