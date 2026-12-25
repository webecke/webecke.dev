/**
 * How Skull King's cards work: what wins a trick, following suit, and every card in the
 * box and in the expansion pack, with a box to find one mid-game. A page of its own
 * (/skullking/cards), and in the game's menu and on the watching page.
 *
 * Checked against the publisher's rulebooks and FAQ (grandpabecksgames.com/pages/skull-king
 * and /pages/skull-king-expansion), in our own words. Bonus points come from
 * shared/skullking.ts, so this can't disagree with the scoring.
 */
import { Button, Checkbox, Dialog, Input, Label, cn } from '@webecke/ui';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { BONUS_INFO, type BonusKey, type CardSet, type Sets } from '../../../shared/skullking';
import { Panel, TablePage } from '../../table/parts';
import { signed } from './SkullKingPages';
import { CardArt, type CardArtName } from './cardart';

interface CardInfo {
  name: string;
  art: CardArtName[];
  /** The optional set it's in; the rest are in every game. */
  set?: CardSet;
  count: string;
  text: string;
  beats?: string;
  loses?: string;
  notes?: string[];
  bonus?: { key: BonusKey; when: string }[];
}

interface Section {
  title: string;
  blurb?: string;
  cards: CardInfo[];
}

const SECTIONS: Section[] = [
  {
    title: 'Number cards',
    cards: [
      {
        name: 'Yellow, purple and green',
        art: ['chest', 'map', 'parrot'],
        count: '14 of each',
        text: 'If a color is led, play that color if you have it. The highest card of the color led wins; any other color loses, however high.',
        bonus: [{ key: 'colored14', when: 'for each 14 in your tricks' }],
      },
      {
        name: 'Black',
        art: ['black'],
        count: '14',
        text: 'Trump: any black card beats every yellow, purple and green one. You still have to follow the color led if you can.',
        bonus: [{ key: 'black14', when: 'for the 14 in your tricks' }],
      },
    ],
  },
  {
    title: 'Special cards',
    blurb: 'Play one whenever you like, even if you could follow suit.',
    cards: [
      { name: 'Escape', art: ['escape'], count: '5', text: 'Loses to everything: use it to stay out of a trick.', notes: ['If everyone plays one, the first one played wins the trick.'] },
      { name: 'Pirate', art: ['rascal'], count: '5', text: 'With more than one pirate in a trick, the first played wins.', beats: 'every number card, mermaids', loses: 'the Skull King', bonus: [{ key: 'mermaids', when: 'for each mermaid your pirate takes' }] },
      { name: 'Tigress', art: ['tigress'], count: '1', text: 'Say as you play her: a pirate or an escape. She’s exactly that for the trick, bonuses included.' },
      { name: 'Skull King', art: ['skullKing'], count: '1', text: 'Only a mermaid can stop him.', beats: 'every number card, every pirate', loses: 'mermaids', bonus: [{ key: 'pirates', when: 'for each pirate he takes' }] },
      {
        name: 'Mermaid',
        art: ['mermaid'],
        count: '2',
        text: 'With both in a trick, the first played wins.',
        beats: 'every number card, the Skull King',
        loses: 'pirates',
        notes: ['A mermaid, a pirate and the Skull King in one trick: the mermaid always wins, whatever the order, and earns only the Skull King’s bonus.'],
        bonus: [{ key: 'skullKing', when: 'for taking the Skull King' }],
      },
    ],
  },
  {
    title: 'Advanced cards',
    blurb: 'In the box, and optional.',
    cards: [
      { name: 'Kraken', art: ['kraken'], set: 'kraken', count: '1', text: 'Destroys the trick: nobody wins it. Whoever would have won it leads the next one.', notes: ['Enter it here as a trick nobody won.'] },
      {
        name: 'White Whale',
        art: ['whale'],
        set: 'whale',
        count: '1',
        text: 'Special cards can’t win, and number cards lose their color: the highest number wins, black or not. On a tie, the first played.',
        notes: ['Only special cards in the trick? Nobody wins it, and whoever played the Whale leads next.', 'With the Kraken in the same trick, the later of the two counts and the other is just an escape.', 'If a color was already led, everyone after it still has to follow.'],
      },
      {
        name: 'Loot',
        art: ['loot'],
        set: 'loot',
        count: '2',
        text: 'Plays like an escape, but allies you with whoever wins the trick: +20 each if you both make your bids exactly.',
        notes: ['If you lead it and win because everyone else escaped, there’s no ally and no bonus.', 'Under Rascal scoring, off by one still earns no loot.'],
      },
    ],
  },
  {
    title: 'Pirate powers',
    blurb: 'Optional. Win a trick with that pirate, and use its power right away.',
    cards: [
      { name: 'Rosie D’Laney', art: ['rosie'], set: 'powers', count: '1', text: 'Pick who leads the next trick. It can be you.' },
      { name: 'Bendt the Bandit', art: ['bendt'], set: 'powers', count: '1', text: 'Take 2 cards from the deck, then discard 2.' },
      { name: 'Rascal of Roatan', art: ['rascal'], set: 'powers', count: '1', text: 'Bet 0, 10 or 20 points that you’ll make your bid exactly. Miss, even by one, and you lose the bet.' },
      { name: 'Juanita Jade', art: ['juanita'], set: 'powers', count: '1', text: 'Look through the cards that weren’t dealt this round, in secret.' },
      { name: 'Harry the Giant', art: ['harry'], set: 'powers', count: '1', text: 'Change your bid by 1, up or down, or leave it. The only power that works after the last trick.', notes: ['Changed it? Go back to Bids here and fix the number.'] },
    ],
  },
  {
    title: 'Expansion pack',
    blurb: 'Marked with a compass in the corner. Use any of them you like. Check the ones you’re using when you set up a game.',
    cards: [
      {
        name: 'First Mate Con',
        art: ['firstMate'],
        set: 'firstMate',
        count: '1',
        text: 'Second only to the Skull King. Win with him and you may use the powers of every pirate he took, but he earns no bonus for taking them.',
        beats: 'every number card, every pirate',
        loses: 'mermaids, the Skull King',
        notes: ['A mermaid, a pirate and Con in one trick: the mermaid wins, whatever the order.'],
        bonus: [{ key: 'firstMate', when: 'for whoever takes him' }],
      },
      {
        name: 'Wild 15',
        art: ['wild15'],
        set: 'wild15',
        count: '1',
        text: 'A 15 in yellow, purple or green, never black. It takes the color that was led; if none was, you pick one.',
        beats: 'every other card of its color',
        loses: 'black, and special cards that beat numbers',
        notes: ['With the White Whale it’s the highest number, so it wins.', 'Not used with 2 players.'],
      },
      { name: '0/14', art: ['zero14', 'zero14Black'], set: 'zero14', count: '4, one a color', text: 'Say as you play it: a 0 or a 14. If 14s tie, the first played wins.', notes: ['No bonus for taking it, unlike the other 14s.', 'Not used with 2 players.'] },
      {
        name: 'Extra 7s and 8s',
        art: ['seven', 'eight'],
        set: 'sevensEights',
        count: '8, one of each a color',
        text: 'Ordinary number cards. If two the same tie, the first played wins.',
        bonus: [
          { key: 'eights', when: 'for each of these 8s in your tricks, if you make your bid' },
          { key: 'sevens', when: 'for each of these 7s in your tricks, if you make your bid' },
        ],
      },
      { name: 'Mary Thorne', art: ['mary'], set: 'mary', count: '1', text: 'A pirate like the others. Her power: pick a card from anyone’s hand without looking, your own included. They have to play it in the next trick, whatever is led.' },
      { name: 'Walk the Plank', art: ['plank'], set: 'plank', count: '1', text: 'Can’t win. At the end of the trick you have to remove one standard pirate if there is one; you choose which.', notes: ['The Skull King earns no bonus for a pirate that’s been removed.', 'Not used with 2 players.'] },
      { name: 'Spotted Stingray', art: ['stingray'], set: 'stingray', count: '1', text: 'A sea monster like the White Whale, but the lowest number wins. On a tie, the first played.', notes: ['With more than one sea monster in a trick (Kraken, White Whale, Stingray), the last one played counts.'] },
      { name: 'Davy Jones’ Locker', art: ['davy'], set: 'davy', count: '1', text: 'Can’t win. Destroys every sea monster in the trick, whatever the order, and the best card left wins.', bonus: [{ key: 'monsters', when: 'for each sea monster it takes' }] },
      { name: 'The Last Volley', art: ['volley'], set: 'volley', count: '1', text: 'Can’t win. After everyone has played, you play a second card to the same trick, then sit out the last trick of the round.', notes: ['Played on the last trick, there’s nothing to sit out.'] },
    ],
  },
];

const LADDER: { name: string; text: string; set?: CardSet }[] = [
  { name: 'Skull King', text: 'unless there’s a mermaid: then she wins' },
  { name: 'First Mate Con', text: 'unless there’s a mermaid: then she wins', set: 'firstMate' },
  { name: 'Pirates', text: 'the first one played' },
  { name: 'Mermaids', text: 'the first one played' },
  { name: 'Black', text: 'the highest' },
  { name: 'The color led', text: 'the highest' },
  { name: 'Escapes', text: 'the first one, if there’s nothing else' },
];

const LEADS: [string, string][] = [
  ['A number', 'Follow its color if you can, or play a special card.'],
  ['An escape or loot', 'The next player sets the color.'],
  ['A pirate, mermaid, Skull King, Kraken or White Whale', 'No color to follow: play anything.'],
  ['Stingray, Davy Jones, Walk the Plank or Last Volley', 'The next player sets the color.'],
];

/** `sets` is the game's, when there's one going: the guide then starts with only the cards in it. */
export function CardsGuide({ sets }: { sets?: Sets }) {
  const [onlyMine, setOnlyMine] = useState(true);
  const shown = (set?: CardSet) => !set || !sets || !onlyMine || sets[set];
  const [find, setFind] = useState('');
  const words = find.trim().toLowerCase().replace(/'/g, '’');
  const sections = SECTIONS.map((s) => ({ ...s, cards: s.cards.filter((c) => shown(c.set) && (!words || `${c.name} ${c.text}`.toLowerCase().includes(words))) })).filter((s) => s.cards.length > 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2" aria-hidden />
        <Input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a card" aria-label="Find a card" autoComplete="off" className="pl-10" />
      </div>
      {sets && (
        <Label className="flex min-h-11 cursor-pointer items-center gap-3 text-base">
          <Checkbox checked={onlyMine} onChange={(e) => setOnlyMine(e.target.checked)} /> Only the cards in this game
        </Label>
      )}
      {!words && (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          <Panel title="Who wins the trick">
            <p className="text-muted-foreground text-sm">The first of these that’s in it:</p>
            <ol className="flex flex-col gap-1.5">
              {LADDER.filter((l) => shown(l.set)).map((l, i) => (
                <li key={l.name} className="bg-muted/50 flex items-center gap-3 rounded-lg px-3 py-2">
                  <span className="text-muted-foreground w-4 text-center font-semibold tabular-nums">{i + 1}</span>
                  <span>
                    <span className="font-semibold">{l.name}</span> <span className="text-muted-foreground text-sm">{l.text}</span>
                    {l.set && <span className="bg-skullking-gold/20 ml-1.5 rounded px-1.5 text-xs font-semibold">Expansion</span>}
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-muted-foreground text-sm">Sea monsters change all this: see their cards below.</p>
          </Panel>
          <Panel title="What’s led">
            <dl className="flex flex-col gap-3">
              {LEADS.map(([led, then]) => (
                <div key={led}>
                  <dt className="font-semibold">{led}</dt>
                  <dd className="text-muted-foreground">{then}</dd>
                </div>
              ))}
            </dl>
            <p className="text-muted-foreground border-t pt-3 text-sm">Bonus points, and the 7s’ penalty, count only if you make your bid (with Rascal scoring, half on a glancing blow, but nothing for the expansion’s 7s and 8s).</p>
          </Panel>
        </div>
      )}
      {sections.map((s) => (
        <section key={s.title} className="flex flex-col gap-2">
          <h3 className="text-lg font-bold">{s.title}</h3>
          {s.blurb && <p className="text-muted-foreground -mt-1 text-sm">{s.blurb}</p>}
          <ul className="grid gap-3 md:grid-cols-2">
            {s.cards.map((c) => (
              <CardRow key={c.name} card={c} />
            ))}
          </ul>
        </section>
      ))}
      {sections.length === 0 && (
        <p className="text-muted-foreground py-6 text-center" role="status">
          {sets && onlyMine ? 'No card like that in this game.' : 'No card like that.'}
        </p>
      )}
    </div>
  );
}

function CardRow({ card: c }: { card: CardInfo }) {
  return (
    <li className="bg-card shadow-card flex gap-3 rounded-2xl border p-3">
      {/* More than one, and they overlap like a hand of cards. */}
      <div className="flex w-20 shrink-0 flex-col self-start">
        {c.art.map((a, i) => (
          <CardArt key={a} card={a} className={cn('w-20', i > 0 && '-mt-16')} />
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold">{c.name}</span>
          <span className="text-muted-foreground text-sm">{c.count}</span>
        </p>
        <p>{c.text}</p>
        {c.beats && (
          <p className="text-sm">
            <span className="text-skullking-good font-semibold">Beats</span> {c.beats}
          </p>
        )}
        {c.loses && (
          <p className="text-sm">
            <span className="text-skullking-bad font-semibold">Loses to</span> {c.loses}
          </p>
        )}
        {c.bonus?.map((b) => (
          <p key={b.key} className="text-sm">
            <span className={cn('font-semibold tabular-nums', BONUS_INFO[b.key].points > 0 ? 'text-skullking-good' : 'text-skullking-bad')}>{signed(BONUS_INFO[b.key].points)}</span> {b.when}
          </p>
        ))}
        {c.notes?.map((n) => (
          <p key={n} className="text-muted-foreground text-sm">
            {n}
          </p>
        ))}
      </div>
    </li>
  );
}

/** The guide over whatever's on screen. */
export function CardsDialog({ sets, open, onClose }: { sets?: Sets; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="How the cards work" className="sm:max-w-3xl" footer={<Button onClick={onClose}>Done</Button>}>
      <CardsGuide sets={sets} />
    </Dialog>
  );
}

export function SkullKingCards() {
  return (
    <TablePage title="How the cards work" back="/skullking" backLabel="Skull King">
      <CardsGuide />
    </TablePage>
  );
}
