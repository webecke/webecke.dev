/**
 * Skull King's pages: a score tracker for Skull King played with real cards.
 *
 * - /skullking: the front page: carry on with the game being scored, start a new one, the
 *   scoring at a glance, and the last finished games.
 * - /skullking/new: who's playing, who deals first, the scoring and the rounds.
 * - /skullking/play: the game. Each round is two steps on one screen: everyone's bid, then
 *   the tricks each took and any bonuses. The standings and the scorecard sit under it on
 *   a phone and beside it on a laptop; tap any scored round on the scorecard to fix it.
 *   After the last round it shows the final standings.
 * - /skullking/cards: what every card does (Cards.tsx), also in the game's menu.
 * - /skullking/<CODE>: someone else's game, live, for anyone with the room's code.
 *
 * The rules are shared/skullking.ts. The game stays on this phone (storage.ts); while its
 * room is open, the phone also sends it to the room for people to watch (room.tsx).
 */
import { Button, ButtonLink, Checkbox, Dialog, Input, Label, cn } from '@webecke/ui';
import {
  Anchor,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Crown,
  Eye,
  Flag,
  Gem,
  Ghost,
  History,
  Layers,
  Minus,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Skull,
  Sparkles,
  Trash2,
  Trophy,
  Undo2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BONUS_INFO,
  BONUS_KEYS,
  BOX_SETS,
  EXACT_ONLY,
  EXPANSION_SETS,
  GHOST,
  SET_INFO,
  MAX_CARDS,
  MAX_LOOT,
  MAX_PLAYERS,
  MAX_ROUNDS,
  MIN_PLAYERS,
  NAME_LENGTH,
  PLANS,
  PLAN_IDS,
  WAGERS,
  bonusKeysFor,
  bonusMax,
  hasGhost,
  cardCap,
  cardsFor,
  currentRound,
  dealerOf,
  deckSize,
  editDraft,
  editRound,
  endNow,
  history,
  isOver,
  leaderOf,
  lostMax,
  newLedger,
  problemsOf,
  rematch,
  rename,
  scoreDraft,
  scoreRound,
  scoreSeat,
  setsFor,
  standings,
  statsOf,
  toBids,
  toTricks,
  totalsOf,
  undoRound,
  type Bonus,
  type CardSet,
  type Ledger,
  type PlanId,
  type Round,
  type Rules,
  type SeatScore,
  type Sets,
} from '../../../shared/skullking';
import { CodeJoin } from '../../components/CodeJoin';
import { navigate } from '../../router';
import { Panel, TablePage } from '../../table/parts';
import { trackPlay } from '../../plays';
import { useWakeLock } from '../../tv';
import { SkullKingIcon } from './art';
import { CardsGuide } from './Cards';
import { CardArt, type CardArtName } from './cardart';
import { RoomButton, closeRoom } from './room';
import { forgetFinished, forgetHistory, keepFinished, loadGame, loadHistory, loadNames, loadRoom, loadSetup, rememberNames, saveGame, saveSetup } from './storage';

const NAME = 'Skull King';

/* ---------- Small parts ---------- */

/** Each seat's color, dark enough for a white letter on it. Every place that shows one shows the name too. */
const SEAT_COLORS = ['#c8452a', '#11867c', '#a86a00', '#6a4c9c', '#2f6fd6', '#b8174e', '#3f8123', '#4d566b', '#8a4b2a', '#9a2fa0', '#0f6e94', '#6b6a12'];
export const seatColor = (seat: number) => SEAT_COLORS[seat % SEAT_COLORS.length];

export function Face({ seat, name, className }: { seat: number; name: string; className?: string }) {
  return (
    <span className={cn('inline-flex size-10 shrink-0 items-center justify-center rounded-full text-base font-bold text-white', className)} style={{ background: seatColor(seat) }} aria-hidden>
      {name.trim().charAt(0).toUpperCase() || seat + 1}
    </span>
  );
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const pointsClass = (n: number) => (n > 0 ? 'text-skullking-good' : n < 0 ? 'text-skullking-bad' : 'text-muted-foreground');

/** A number with big minus and plus buttons either side. */
function Stepper({ value, min = 0, max, onChange, label, big }: { value: number; min?: number; max: number; onChange: (v: number) => void; label: string; big?: boolean }) {
  const size = big ? 'size-12' : 'size-11';
  return (
    <div className="flex shrink-0 items-center gap-1" role="group" aria-label={label}>
      <Button type="button" variant="outline" className={cn(size, 'rounded-full p-0')} aria-label={`${label}: one less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        <Minus />
      </Button>
      <output className={cn('font-heading text-center font-bold tabular-nums', big ? 'w-11 text-3xl' : 'w-9 text-2xl')} aria-live="polite">
        {value}
      </output>
      <Button type="button" variant="outline" className={cn(size, 'rounded-full p-0')} aria-label={`${label}: one more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
        <Plus />
      </Button>
    </div>
  );
}

/** A switch row: a checkbox, its name and a line about it. */
function Toggle({ checked, onChange, title, text }: { checked: boolean; onChange: (v: boolean) => void; title: string; text: string }) {
  return (
    <Label className="hover:bg-muted/60 -mx-2 flex min-h-11 cursor-pointer items-start gap-3 rounded-lg p-2">
      <Checkbox className="mt-0.5" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="flex flex-col gap-0.5">
        <span className="text-base font-semibold">{title}</span>
        <span className="text-muted-foreground text-sm font-normal">{text}</span>
      </span>
    </Label>
  );
}

/** Choices side by side, one picked. */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; title: string; text?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'focus-visible:ring-ring flex min-h-11 flex-col items-start gap-0.5 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none',
            value === o.value ? 'border-primary bg-highlight text-highlight-foreground' : 'bg-card hover:bg-muted',
          )}
        >
          <span className="flex w-full items-center gap-2 font-semibold">
            <span className="flex-1">{o.title}</span>
            {value === o.value && <Check className="text-primary size-5" />}
          </span>
          {o.text && <span className={cn('text-sm', value === o.value ? 'opacity-80' : 'text-muted-foreground')}>{o.text}</span>}
        </button>
      ))}
    </div>
  );
}

const roundWord = (n: number) => `${n} ${n === 1 ? 'round' : 'rounds'}`;
const cardWord = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`;
const trickWord = (n: number) => `${n} ${n === 1 ? 'trick' : 'tricks'}`;
const dateOf = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

/* ---------- The front page ---------- */

export function SkullKingHome() {
  const [game, setGame] = useState(loadGame);
  const [past, setPast] = useState(loadHistory);
  const going = game && !isOver(game) ? game : null;

  return (
    <TablePage title={NAME} back="/" backLabel="All games">
      <section className="skullking-sea relative overflow-hidden rounded-3xl p-5 text-white sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <SkullKingIcon className="size-20 shrink-0 shadow-lg sm:size-36" />
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold tracking-[0.3em] text-amber-200 uppercase">Score tracker</p>
            <h1 className="font-heading text-4xl leading-none font-bold sm:text-5xl">{NAME}</h1>
            <p className="max-w-lg text-white/85 sm:text-lg">Play Skull King with your own deck. Enter everyone’s bid, then the tricks they took and any bonuses: the phone does the math, and everyone else can watch the score on theirs.</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {going ? (
            <>
              <ButtonLink href="/skullking/play" size="lg" className="bg-amber-300 text-[#2a1d02] hover:bg-amber-200">
                <Play /> Carry on: round {currentRound(going) + 1} of {going.cards.length}
              </ButtonLink>
              <ButtonLink href="/skullking/new" size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
                <Plus /> New game
              </ButtonLink>
            </>
          ) : (
            <ButtonLink href="/skullking/new" size="lg" className="bg-amber-300 text-[#2a1d02] hover:bg-amber-200">
              <Plus /> New game
            </ButtonLink>
          )}
          <ButtonLink href="/skullking/cards" size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white">
            <Layers /> How the cards work
          </ButtonLink>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {going && (
          <Panel title="Your game so far" icon={<Anchor className="text-primary size-5" />} className="md:col-span-2">
            <MiniStandings game={going} />
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/skullking/play">
                <Play /> Carry on
              </ButtonLink>
              <Button
                variant="outline"
                onClick={() => {
                  if (!confirm('Throw away this game’s scores?')) return;
                  closeRoom();
                  saveGame(null);
                  setGame(null);
                }}
              >
                <Trash2 /> Throw it away
              </Button>
            </div>
          </Panel>
        )}

        <Panel title="Watch a game" icon={<Eye className="text-primary size-5" />} className="md:col-span-2">
          <p className="text-muted-foreground">Someone else keeping score? Type their room’s code to follow along on your own phone.</p>
          <CodeJoin label="Room code" notFound="There’s no room with that code. Check it with whoever’s keeping score." />
        </Panel>

        <Panel title="How it scores" icon={<Skull className="text-primary size-5" />}>
          <ScoringNotes rules={going?.rules ?? loadSetup().rules} />
        </Panel>

        <Panel
          title="Past games"
          icon={<History className="text-primary size-5" />}
          action={
            past.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (!confirm('Forget every past game on this phone?')) return;
                  forgetHistory();
                  setPast([]);
                }}
              >
                Clear
              </Button>
            )
          }
        >
          {past.length === 0 ? (
            <p className="text-muted-foreground">Finished games show up here, with who won.</p>
          ) : (
            <ul className="-mx-1 flex flex-col">
              {past.map((g) => (
                <PastGame
                  key={g.id}
                  game={g}
                  onForget={() => {
                    forgetFinished(g.id);
                    setPast(loadHistory());
                  }}
                />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </TablePage>
  );
}

function PastGame({ game, onForget }: { game: Ledger; onForget: () => void }) {
  const [open, setOpen] = useState(false);
  const order = standings(game);
  const winners = order.filter((o) => o.place === 1).map((o) => game.names[o.seat]);
  return (
    <li>
      <button type="button" onClick={() => setOpen(true)} className="hover:bg-muted focus-visible:ring-ring flex min-h-11 w-full items-center gap-3 rounded-lg p-2 text-left focus-visible:ring-2 focus-visible:outline-none">
        <Trophy className="text-skullking-gold size-5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {winners.join(' & ')} {winners.length > 1 ? 'tied' : 'won'} with {order[0].total}
          </span>
          <span className="text-muted-foreground block truncate text-sm">
            {dateOf(game.endedAt ?? game.startedAt)} · {game.names.length} players · {roundWord(game.rounds.length)}
          </span>
        </span>
        <ChevronRight className="text-muted-foreground size-5" />
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`${dateOf(game.endedAt ?? game.startedAt)}`}
        description={`${planName(game.plan)}, ${game.rules.scoring === 'rascal' ? 'Rascal' : 'classic'} scoring`}
        className="sm:max-w-3xl"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setOpen(false);
                onForget();
              }}
            >
              <Trash2 /> Forget it
            </Button>
            <Button
              onClick={() => {
                const going = loadGame();
                if (going && !isOver(going) && !confirm('Start a new game? The one you have going will be thrown away.')) return;
                const next = rematch(game);
                saveGame(next);
                trackPlay('skullking');
                navigate('/skullking/play');
              }}
            >
              <RotateCcw /> Same crew again
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <MiniStandings game={game} />
          <Scorecard game={game} />
        </div>
      </Dialog>
    </li>
  );
}

const planName = (plan: PlanId) => (plan === 'custom' ? 'Your own rounds' : PLANS[plan].name);

function ScoringNotes({ rules }: { rules: Rules }) {
  const rows: [string, string][] =
    rules.scoring === 'classic'
      ? [
          ['Bid it exactly', '+20 a trick'],
          ['Miss your bid', '−10 for each trick off'],
          ['Bid 0 and take none', '+10 × cards dealt'],
          ['Bid 0 and take any', '−10 × cards dealt'],
        ]
      : [
          ['Direct hit (exact)', '10 × cards dealt'],
          ['Glancing blow (off by 1)', 'Half that'],
          ['Off by 2 or more', 'Nothing'],
          ...(rules.cannonball ? ([['Cannonball, exact', '15 × cards dealt; off at all, nothing']] as [string, string][]) : []),
        ];
  const bonus: [string, string][] = [
    ...(rules.bonuses ? bonusKeysFor(rules).map((k): [string, string] => [`${BONUS_INFO[k].name.replace(' your ', ' the ')}${rules.scoring === 'rascal' && EXACT_ONLY.includes(k) ? ' (direct hit only)' : ''}`, signed(BONUS_INFO[k].points)]) : []),
    ...(rules.sets.loot ? ([['Loot alliance, both bids exact', '+20 each']] as [string, string][]) : []),
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
        {rows.map(([a, b]) => (
          <div key={a} className="contents">
            <dt>{a}</dt>
            <dd className="text-right font-semibold tabular-nums">{b}</dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground text-sm font-semibold tracking-wide uppercase">Bonuses, only on {rules.scoring === 'rascal' ? 'a hit (half on a glancing blow)' : 'an exact bid'}</p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5">
        {bonus.map(([a, b]) => (
          <div key={a} className="contents">
            <dt>{a}</dt>
            <dd className="text-right font-semibold tabular-nums">{b}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/* ---------- Setting up ---------- */

export function SkullKingNew() {
  const first = useMemo(loadSetup, []);
  const known = useMemo(loadNames, []);
  const [names, setNames] = useState<string[]>(first.names);
  const [dealer, setDealer] = useState(0);
  const [plan, setPlan] = useState<PlanId>(first.plan);
  const [custom, setCustom] = useState<number[]>(first.custom);
  const [rules, setRules] = useState<Rules>(first.rules);
  const going = useMemo(() => {
    const g = loadGame();
    return g && !isOver(g) ? g : null;
  }, []);

  const n = names.length;
  const cards = cardsFor(plan, n, custom, rules.sets);
  const cap = cardCap(n, rules.sets);
  const set = (patch: Partial<Rules>) => setRules((r) => ({ ...r, ...patch }));
  const offer = known.filter((k) => !names.some((x) => x.trim().toLowerCase() === k.toLowerCase())).slice(0, 8);

  const setName = (i: number, v: string) => setNames((ns) => ns.map((x, j) => (j === i ? v.slice(0, NAME_LENGTH) : x)));
  const addName = (v = '') => {
    if (n >= MAX_PLAYERS) return;
    const blank = names.findIndex((x) => x.trim() === '');
    if (v && blank >= 0) setName(blank, v);
    else setNames((ns) => [...ns, v]);
  };
  const remove = (i: number) => {
    if (n <= MIN_PLAYERS) return;
    setNames((ns) => ns.filter((_, j) => j !== i));
    setDealer((d) => (d === i ? 0 : d > i ? d - 1 : d));
  };
  const move = (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= n) return;
    setNames((ns) => {
      const next = [...ns];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDealer((d) => (d === i ? j : d === j ? i : d));
  };

  const start = () => {
    if (going && !confirm('Start a new game? The one you have going will be thrown away.')) return;
    const game = newLedger({ names, firstDealer: dealer, plan, custom, rules });
    rememberNames(game.names);
    saveSetup({ names: names.map((x) => x.trim()), plan, custom, rules });
    saveGame(game);
    trackPlay('skullking');
    navigate('/skullking/play');
  };

  return (
    <TablePage title="New game" back="/skullking" backLabel={NAME}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="flex flex-col gap-4">
          <Panel title="Who’s playing" icon={<Users className="text-primary size-5" />}>
            <p className="text-muted-foreground text-sm">In seating order, going left round the table: the deal passes this way.</p>
            <ol className="flex flex-col gap-2">
              {names.map((name, i) => (
                <li key={i} className="flex items-center gap-2">
                  <Face seat={i} name={name || `${i + 1}`} className="size-9 text-sm" />
                  <Input
                    value={name}
                    onChange={(e) => setName(i, e.target.value)}
                    placeholder={`Player ${i + 1}`}
                    aria-label={`Player ${i + 1}’s name`}
                    autoComplete="off"
                    enterKeyHint="next"
                    className="min-w-0 flex-1"
                  />
                  <div className="flex">
                    <Button type="button" variant="ghost" size="icon" aria-label={`Move ${name || `player ${i + 1}`} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Move ${name || `player ${i + 1}`} down`} disabled={i === n - 1} onClick={() => move(i, 1)} className="max-sm:hidden">
                      <ArrowDown />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${name || `player ${i + 1}`}`} disabled={n <= MIN_PLAYERS} onClick={() => remove(i)}>
                      <X />
                    </Button>
                  </div>
                </li>
              ))}
            </ol>
            {hasGhost(n) && (
              <p className="bg-muted flex gap-3 rounded-xl p-3 text-sm">
                <Ghost className="text-primary size-5 shrink-0" aria-hidden />
                <span>With 2 players, deal a third hand face down for {GHOST}’s ghost. He doesn’t bid or score, but he can win tricks: you’ll enter those each round.</span>
              </p>
            )}
            {n < MAX_PLAYERS && (
              <Button type="button" variant="outline" onClick={() => addName()} className="self-start">
                <UserPlus /> Add a player
              </Button>
            )}
            {offer.length > 0 && n <= MAX_PLAYERS && (
              <div className="flex flex-col gap-2">
                <p className="text-muted-foreground text-sm">Played before</p>
                <div className="flex flex-wrap gap-2">
                  {offer.map((k) => (
                    <Button key={k} type="button" size="sm" variant="secondary" disabled={n >= MAX_PLAYERS && !names.some((x) => !x.trim())} onClick={() => addName(k)}>
                      <Plus /> {k}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-2 border-t pt-3">
              <p className="font-semibold">Who deals first?</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Who deals first">
                {names.map((name, i) => (
                  <Button key={i} type="button" role="radio" aria-checked={dealer === i} variant={dealer === i ? 'default' : 'outline'} size="sm" onClick={() => setDealer(i)}>
                    {name.trim() || `Player ${i + 1}`}
                  </Button>
                ))}
                <Button type="button" variant="ghost" size="sm" onClick={() => setDealer(Math.floor(Math.random() * n))}>
                  <Shuffle /> Pick at random
                </Button>
              </div>
            </div>
          </Panel>
          <SetsPanel sets={rules.sets} players={n} onChange={(sets) => set({ sets })} />
        </div>

        <div className="flex flex-col gap-4">
          <Panel title="Scoring" icon={<Skull className="text-primary size-5" />}>
            <Choice
              label="Scoring"
              value={rules.scoring}
              onChange={(scoring) => set({ scoring })}
              options={[
                { value: 'classic', title: 'Classic', text: '20 a trick for an exact bid, −10 a trick off. The usual way.' },
                { value: 'rascal', title: 'Rascal', text: 'Every bid is worth 10 × the cards; exact gets it all, off by one half.' },
              ]}
            />
            {rules.scoring === 'rascal' && <Toggle checked={rules.cannonball} onChange={(cannonball) => set({ cannonball })} title="Cannonball" text="After bidding, anyone can go all in: 15 × the cards if exact, nothing if off at all." />}
            <div className="flex flex-col border-t pt-2">
              <Toggle checked={rules.bonuses} onChange={(bonuses) => set({ bonuses })} title="Bonus points" text="14s, and captures: mermaids, pirates and the Skull King." />
            </div>
          </Panel>

          <Panel title="Rounds" icon={<Flag className="text-primary size-5" />}>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Rounds">
              {PLAN_IDS.map((id) => {
                const picked = plan === id;
                const c = cardsFor(id, n, custom, rules.sets);
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={picked}
                    onClick={() => setPlan(id)}
                    className={cn(
                      'focus-visible:ring-ring flex min-h-11 flex-col gap-1 rounded-xl border p-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none',
                      picked ? 'border-primary bg-highlight text-highlight-foreground' : 'bg-card hover:bg-muted',
                    )}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="flex-1">{planName(id)}</span>
                      {picked && <Check className="text-primary size-5" />}
                    </span>
                    <span className={cn('text-sm', picked ? 'opacity-80' : 'text-muted-foreground')}>{id === 'custom' ? 'Pick the cards for each round.' : PLANS[id].blurb}</span>
                    <CardBars cards={c} />
                  </button>
                );
              })}
            </div>
            {plan === 'custom' && <CustomRounds custom={custom} setCustom={setCustom} cap={cap} />}
            {cap < MAX_CARDS && plan !== 'custom' && (
              <p className="text-muted-foreground text-sm">
                With {n} players and this deck there aren’t enough cards for {MAX_CARDS} each, so the biggest hands are {cardWord(cap)}.
              </p>
            )}
          </Panel>
        </div>
      </div>

      <div className="bg-background/95 sticky bottom-0 -mx-4 mt-auto border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3">
          <p className="text-muted-foreground min-w-0 flex-1 text-sm">
            {n} players · {roundWord(cards.length)} · {names[dealer]?.trim() || `Player ${dealer + 1}`} deals first
          </p>
          <Button size="lg" onClick={start}>
            <Play /> Start
          </Button>
        </div>
      </div>
    </TablePage>
  );
}

/** What each set is, in a few words, and its picture. */
const SET_LOOK: Record<CardSet, { art: CardArtName; text: string }> = {
  kraken: { art: 'kraken', text: 'Destroys the trick' },
  whale: { art: 'whale', text: 'Highest number wins' },
  loot: { art: 'loot', text: 'Allies can earn 20 each' },
  powers: { art: 'rosie', text: 'Win with a pirate, use their power' },
  firstMate: { art: 'firstMate', text: 'Beats every pirate' },
  wild15: { art: 'wild15', text: 'A 15 in the color led' },
  zero14: { art: 'zero14', text: 'A 0 or a 14: you say' },
  sevensEights: { art: 'eight', text: '7s cost 5, 8s earn 5' },
  mary: { art: 'mary', text: 'One more pirate' },
  plank: { art: 'plank', text: 'Removes a pirate' },
  stingray: { art: 'stingray', text: 'Lowest number wins' },
  davy: { art: 'davy', text: 'Destroys sea monsters' },
  volley: { art: 'volley', text: 'Play a second card' },
};

/** Which optional cards are in the deck: a checkbox each, and one for the whole expansion pack. */
function SetsPanel({ sets, players, onChange }: { sets: Sets; players: number; onChange: (s: Sets) => void }) {
  const inUse = setsFor(sets, players);
  const canUse = EXPANSION_SETS.filter((k) => !(players === 2 && SET_INFO[k].notWithTwo));
  const on = canUse.filter((k) => sets[k]).length;
  const row = (k: CardSet) => {
    const off = players === 2 && !!SET_INFO[k].notWithTwo;
    const { name, cards } = SET_INFO[k];
    return (
      <Label
        key={k}
        className={cn(
          'flex min-h-11 items-center gap-3 rounded-xl border p-2 pr-3 transition-colors',
          off ? 'opacity-55' : 'cursor-pointer',
          inUse[k] ? 'border-primary bg-highlight text-highlight-foreground' : !off && 'hover:bg-muted/60',
        )}
      >
        <CardArt card={SET_LOOK[k].art} className="w-12" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-base leading-tight font-semibold">{name}</span>
          <span className={cn('text-sm leading-snug font-normal', inUse[k] ? 'opacity-80' : 'text-muted-foreground')}>
            {off ? 'Not used with 2 players' : SET_LOOK[k].text}
            {cards > 1 && !off && ` · ${cards} cards`}
          </span>
        </span>
        <Checkbox checked={inUse[k]} disabled={off} onChange={(e) => onChange({ ...sets, [k]: e.target.checked })} />
      </Label>
    );
  };
  return (
    <Panel title="Cards you’re using" icon={<Layers className="text-primary size-5" />} action={<span className="text-muted-foreground text-sm tabular-nums">{cardWord(deckSize(inUse))}</span>}>
      <p className="text-muted-foreground text-sm">Numbers, escapes, pirates, the Tigress, mermaids and the Skull King are always in. Check what else you’ve shuffled in.</p>
      <div className="grid gap-2 sm:grid-cols-2">{BOX_SETS.map(row)}</div>
      <div className="flex flex-col gap-2 border-t pt-2">
        <Toggle
          checked={on === canUse.length}
          onChange={(all) => onChange({ ...sets, ...Object.fromEntries((all ? canUse : EXPANSION_SETS).map((k) => [k, all])) })}
          title="The whole expansion pack"
          text={on === 0 ? 'Or check just the ones you’re using.' : `${on} of ${canUse.length} checked.`}
        />
        <div className="grid gap-2 sm:grid-cols-2">{EXPANSION_SETS.map(row)}</div>
      </div>
    </Panel>
  );
}

/** Little bars for each round's cards. */
function CardBars({ cards }: { cards: number[] }) {
  return (
    <span className="flex h-6 items-end gap-0.5" aria-label={`Cards each round: ${cards.join(', ')}`}>
      {cards.map((c, i) => (
        <span key={i} className="bg-primary/70 w-1.5 rounded-sm" style={{ height: `${Math.max(12, (c / MAX_CARDS) * 100)}%` }} />
      ))}
    </span>
  );
}

function CustomRounds({ custom, setCustom, cap }: { custom: number[]; setCustom: (c: number[]) => void; cap: number }) {
  return (
    <div className="flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">{roundWord(custom.length)}</p>
        <Stepper label="Rounds" value={custom.length} min={1} max={MAX_ROUNDS} onChange={(v) => setCustom(v > custom.length ? [...custom, ...Array(v - custom.length).fill(Math.min(cap, (custom.at(-1) ?? 0) + 1))] : custom.slice(0, v))} />
      </div>
      <ol className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
        {custom.map((c, i) => (
          <li key={i} className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Round {i + 1}</span>
            <Stepper label={`Cards in round ${i + 1}`} value={Math.min(c, cap)} min={1} max={cap} onChange={(v) => setCustom(custom.map((x, j) => (j === i ? v : x)))} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ---------- The game ---------- */

export function SkullKingPlay() {
  const [game, setGameState] = useState<Ledger | null>(loadGame);
  const [scored, setScored] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [room, setRoom] = useState(loadRoom);
  useWakeLock(!!game && !isOver(game));

  useEffect(() => {
    if (!game) navigate('/skullking', true);
  }, [game]);
  if (!game) return null;

  const update = (next: Ledger) => {
    saveGame(next);
    if (next.endedAt !== null) keepFinished(next);
    setGameState(next);
  };

  const over = isOver(game);
  const index = currentRound(game);

  return (
    <TablePage
      title={over ? 'Final standings' : `Round ${index + 1} of ${game.cards.length}`}
      back="/skullking"
      backLabel={NAME}
      action={
        <div className="flex items-center gap-1">
          <RoomButton game={game} room={room} setRoom={setRoom} />
          <Button variant="ghost" size="icon" aria-label="Game menu" onClick={() => setMenu(true)}>
            <MoreHorizontal />
          </Button>
        </div>
      }
    >
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {over ? (
            <Final game={game} update={update} />
          ) : (
            <RoundEntry
              game={game}
              update={update}
              onScored={(next) => {
                update(next);
                setScored(next.rounds.length - 1);
              }}
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20">
          {!over && (
            <Panel title="Standings" icon={<Crown className="text-skullking-gold size-5" />}>
              <MiniStandings game={game} />
            </Panel>
          )}
          <Panel title="Scorecard" icon={<Pencil className="text-primary size-5" />} action={game.rounds.length > 0 && <span className="text-muted-foreground text-sm">Tap a round to fix it</span>}>
            <Scorecard game={game} onPick={setEditing} />
          </Panel>
        </div>
      </div>

      {scored !== null && game.rounds[scored] && (
        <RoundScored
          game={game}
          index={scored}
          onClose={() => setScored(null)}
          onUndo={() => {
            update(undoRound(game));
            setScored(null);
          }}
        />
      )}
      {editing !== null && game.rounds[editing] && (
        <EditRound
          game={game}
          index={editing}
          onClose={() => setEditing(null)}
          onSave={(round) => {
            update(editRound(game, editing, round));
            setEditing(null);
          }}
        />
      )}
      <GameMenu game={game} open={menu} onClose={() => setMenu(false)} update={update} />
    </TablePage>
  );
}

/** The round being entered: bids first, then tricks and bonuses. */
function RoundEntry({ game, update, onScored }: { game: Ledger; update: (l: Ledger) => void; onScored: (l: Ledger) => void }) {
  const [bonusFor, setBonusFor] = useState<number | null>(null);
  const index = currentRound(game);
  const cards = game.cards[index];
  const draft = game.draft!;
  const round = draft.round;
  const stage = draft.stage;
  const dealer = dealerOf(game, index);
  const totals = totalsOf(game);
  const change = (fn: (r: Round) => Round) => update(editDraft(game, fn));
  const setAt = <K extends 'bids' | 'tricks' | 'cannon'>(key: K, seat: number, v: Round[K][number]) => change((r) => ({ ...r, [key]: r[key].map((x, i) => (i === seat ? v : x)) }));
  const problems = problemsOf(game, round, index, stage);
  const bidSum = round.bids.reduce((a, b) => a + b, 0);
  const ghost = hasGhost(game.names.length);
  const trickSum = round.tricks.reduce((a, b) => a + b, 0) + (ghost ? round.ghost : 0);
  const lost = round.lost;
  // What's left for Graybeard if everyone makes their bid; without him it has to be nothing.
  const spare = cards - lost - bidSum;
  const hasExtras = game.rules.bonuses || game.rules.sets.loot || game.rules.sets.powers;
  const allMade = stage === 'tricks' && (ghost ? spare >= 0 : spare === 0) && round.bids.some((b, i) => b !== round.tricks[i]);

  return (
    <>
      <RoundBanner game={game} />

      <div className="bg-muted grid grid-cols-2 gap-1 rounded-xl p-1" role="tablist" aria-label="Step">
        {(['bids', 'tricks'] as const).map((s, i) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={stage === s}
            onClick={() => update(s === 'bids' ? toBids(game) : toTricks(game))}
            disabled={s === 'tricks' && problemsOf(game, round, index, 'bids').length > 0}
            className={cn('focus-visible:ring-ring flex h-11 items-center justify-center gap-2 rounded-lg font-semibold focus-visible:ring-2 focus-visible:outline-none', stage === s ? 'bg-card shadow-card' : 'text-muted-foreground')}
          >
            <span className={cn('flex size-6 items-center justify-center rounded-full text-sm', stage === s ? 'bg-primary text-primary-foreground' : 'bg-background')}>{i + 1}</span>
            {s === 'bids' ? 'Bids' : 'Tricks'}
          </button>
        ))}
      </div>

      <ul className="bg-card shadow-card divide-y rounded-2xl border">
        {game.names.map((name, seat) => {
          const score = stage === 'tricks' ? scoreSeat(game, round, index, seat) : null;
          const bonusCount = BONUS_KEYS.reduce((a, k) => a + round.bonus[seat][k], 0) + round.loot.filter((p) => p.includes(seat)).length + (round.wager[seat] ? 1 : 0);
          return (
            <li key={seat} className="flex flex-col gap-2 p-3">
              <div className="flex items-center gap-3">
                <Face seat={seat} name={name} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-semibold">
                    <span className="truncate">{name}</span>
                    {seat === dealer && <span className="bg-muted text-muted-foreground rounded px-1.5 text-xs font-semibold">Deals</span>}
                  </p>
                  <p className="text-muted-foreground text-sm tabular-nums">
                    {stage === 'bids' ? `${totals[seat]} points` : `Bid ${round.bids[seat]}${round.cannon[seat] && game.rules.cannonball ? ' · Cannonball' : ''}`}
                  </p>
                </div>
                {stage === 'bids' ? (
                  <Stepper big label={`${name}’s bid`} value={round.bids[seat]} max={cards} onChange={(v) => setAt('bids', seat, v)} />
                ) : (
                  <Stepper big label={`${name}’s tricks`} value={round.tricks[seat]} max={cards} onChange={(v) => setAt('tricks', seat, v)} />
                )}
              </div>
              {stage === 'bids' && game.rules.cannonball && (
                <div className="bg-muted ml-13 flex gap-1 self-start rounded-lg p-1" role="group" aria-label={`${name}’s shot`}>
                  {[false, true].map((c) => (
                    <button
                      key={String(c)}
                      type="button"
                      aria-pressed={round.cannon[seat] === c}
                      onClick={() => setAt('cannon', seat, c)}
                      className={cn('focus-visible:ring-ring h-9 rounded-md px-3 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none', round.cannon[seat] === c ? 'bg-card shadow-card' : 'text-muted-foreground')}
                    >
                      {c ? 'Cannonball' : 'Grapeshot'}
                    </button>
                  ))}
                </div>
              )}
              {score && (
                <div className="ml-13 flex flex-wrap items-center gap-2">
                  <Outcome score={score} bid={round.bids[seat]} tricks={round.tricks[seat]} />
                  {hasExtras && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setBonusFor(seat)} className={cn(bonusCount > 0 && 'border-skullking-gold')}>
                      <Gem className="text-skullking-gold" /> {bonusCount > 0 ? `Bonuses (${bonusCount})` : 'Bonuses'}
                    </Button>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {stage === 'tricks' && hasGhost(game.names.length) && (
          <li className="flex items-center gap-3 p-3">
            <span className="bg-muted text-muted-foreground inline-flex size-10 shrink-0 items-center justify-center rounded-full" aria-hidden>
              <Ghost className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{GHOST}</p>
              <p className="text-muted-foreground text-sm">The ghost’s hand: no bid, no score</p>
            </div>
            <Stepper big label={`${GHOST}’s tricks`} value={round.ghost} max={cards} onChange={(v) => change((r) => ({ ...r, ghost: v }))} />
          </li>
        )}
        {stage === 'tricks' && lostMax(game.rules, cards) > 0 && (
          <li className="flex items-center gap-3 p-3">
            <span className="bg-muted text-muted-foreground inline-flex size-10 shrink-0 items-center justify-center rounded-full" aria-hidden>
              <Anchor className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Nobody won it</p>
              <p className="text-muted-foreground text-sm">{game.rules.sets.kraken ? 'The Kraken took it, or no card in it could win' : 'No card in it could win'}</p>
            </div>
            <Stepper big label="Tricks nobody won" value={round.lost} max={lostMax(game.rules, cards)} onChange={(v) => change((r) => ({ ...r, lost: v }))} />
          </li>
        )}
      </ul>

      {allMade && (
        <Button type="button" variant="secondary" className="self-start" onClick={() => change((r) => ({ ...r, tricks: [...r.bids], ghost: spare }))}>
          <Sparkles /> Everyone made their bid
        </Button>
      )}

      <div className="bg-background/95 sticky bottom-0 z-10 -mx-4 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:rounded-2xl lg:border lg:px-4">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 text-sm" aria-live="polite">
            {stage === 'bids' ? (
              <BidNote sum={bidSum} cards={cards} />
            ) : problems.length === 0 ? (
              <p className="text-skullking-good flex items-center gap-1 font-semibold">
                <Check className="size-4" /> {trickWord(trickSum)} counted{lost ? `, ${lost} lost` : ''}
              </p>
            ) : (
              <p className="text-skullking-bad font-semibold">{problems[0].message}</p>
            )}
          </div>
          {stage === 'bids' ? (
            <Button size="lg" disabled={problems.length > 0} onClick={() => update(toTricks(game))}>
              Bids are in <ChevronRight />
            </Button>
          ) : (
            <Button size="lg" disabled={problems.length > 0} onClick={() => onScored(scoreDraft(game))}>
              <Check /> Score round
            </Button>
          )}
        </div>
      </div>

      {bonusFor !== null && (
        <BonusDialog
          game={game}
          index={index}
          round={round}
          seat={bonusFor}
          onChange={(r) => change(() => r)}
          onClose={() => setBonusFor(null)}
        />
      )}
    </>
  );
}

/** The round being played: its cards, who deals and who leads. */
export function RoundBanner({ game }: { game: Ledger }) {
  const index = currentRound(game);
  return (
    <section className="skullking-sea flex flex-col gap-3 rounded-2xl p-4 text-white">
      <div className="flex items-end gap-4">
        <div className="flex-1">
          <p className="text-sm font-semibold tracking-wide text-amber-200 uppercase">Round {index + 1}</p>
          <p className="font-heading text-4xl leading-none font-bold">{cardWord(game.cards[index])}</p>
        </div>
        <RoundDots game={game} />
      </div>
      <p className="text-white/90">
        <span className="font-semibold">{game.names[dealerOf(game, index)]}</span> deals · <span className="font-semibold">{game.names[leaderOf(game, index)]}</span> leads
      </p>
    </section>
  );
}

function BidNote({ sum, cards }: { sum: number; cards: number }) {
  const diff = sum - cards;
  return (
    <p className="text-muted-foreground">
      Bids add up to <span className="text-foreground font-semibold tabular-nums">{sum}</span> of {cardWord(cards)}
      {diff !== 0 && <span className="block">{diff > 0 ? `${diff} over: someone’s going to miss` : `${-diff} under: tricks to spare`}</span>}
    </p>
  );
}

/** How a bid went, and the points it makes so far. */
function Outcome({ score, bid, tricks }: { score: SeatScore; bid: number; tricks: number }) {
  const off = Math.abs(bid - tricks);
  const text = score.hit === 'exact' ? 'Made it' : score.hit === 'glance' ? 'Glancing blow' : `Off by ${off}`;
  return (
    <span
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums',
        score.hit === 'exact' ? 'bg-skullking-good/15 text-skullking-good' : score.hit === 'glance' ? 'bg-skullking-gold/20 text-foreground' : 'bg-skullking-bad/12 text-skullking-bad',
      )}
    >
      {score.hit === 'exact' ? <Check className="size-4" /> : <X className="size-4" />}
      {text} · {signed(score.total)}
    </span>
  );
}

/** One dot a round: done, now, to come. */
function RoundDots({ game }: { game: Ledger }) {
  const now = currentRound(game);
  return (
    <div className="flex max-w-[50%] flex-wrap justify-end gap-1" aria-hidden>
      {game.cards.map((_, i) => (
        <span key={i} className={cn('size-2.5 rounded-full', i < now ? 'bg-amber-300' : i === now ? 'bg-white ring-2 ring-amber-300' : 'bg-white/25')} />
      ))}
    </div>
  );
}

/* ---------- Bonuses ---------- */

function BonusDialog({ game, index, round, seat, onChange, onClose }: { game: Ledger; index: number; round: Round; seat: number; onChange: (r: Round) => void; onClose: () => void }) {
  const score = scoreSeat(game, round, index, seat);
  const name = game.names[seat];
  return (
    <Dialog
      open
      onClose={onClose}
      title={`${name}’s bonuses`}
      description={game.rules.scoring === 'rascal' ? 'They count in full on a direct hit, half on a glancing blow.' : 'They count only if the bid is made exactly.'}
      footer={
        <Button onClick={onClose} autoFocus>
          <Check /> Done
        </Button>
      }
    >
      <BonusFields game={game} round={round} seat={seat} onChange={onChange} />
      <p className="bg-muted mt-4 rounded-xl p-3 text-center">
        {name} scores <span className={cn('font-heading text-2xl font-bold tabular-nums', pointsClass(score.total))}>{signed(score.total)}</span> this round as it stands
      </p>
    </Dialog>
  );
}

/** Steppers for one seat's 14s and captures, their loot alliances and their bet. */
function BonusFields({ game, round, seat, onChange }: { game: Ledger; round: Round; seat: number; onChange: (r: Round) => void }) {
  const b = round.bonus[seat];
  const setBonus = (k: keyof Bonus, v: number) => onChange({ ...round, bonus: round.bonus.map((x, i) => (i === seat ? { ...x, [k]: v } : x)) });
  const allied = (other: number) => round.loot.findIndex(([a, c]) => (a === seat && c === other) || (a === other && c === seat));
  const toggleLoot = (other: number) => {
    const at = allied(other);
    if (at >= 0) onChange({ ...round, loot: round.loot.filter((_, i) => i !== at) });
    else if (round.loot.length < MAX_LOOT) onChange({ ...round, loot: [...round.loot, [seat, other]] });
  };
  // Of each kind, what the other seats already have: the deck only has so many.
  const othersHave = (k: keyof Bonus) => round.bonus.reduce((a, x, i) => (i === seat ? a : a + x[k]), 0);
  const skHeldElsewhere = round.bonus.some((x, i) => i !== seat && x.pirates > 0);
  return (
    <div className="flex flex-col gap-4">
      {game.rules.bonuses && (
        <ul className="flex flex-col divide-y">
          {bonusKeysFor(game.rules).map((k) => {
            const info = BONUS_INFO[k];
            const max = bonusMax(game.rules, k);
            const room = k === 'pirates' && skHeldElsewhere ? 0 : Math.max(0, max - othersHave(k));
            return (
              <li key={k} className="flex items-center gap-3 py-2">
                <CardArt card={BONUS_ART[k]} className="w-11" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{info.name}</p>
                  <p className="text-muted-foreground text-sm">{signed(info.points)} each{game.rules.scoring === 'rascal' && EXACT_ONLY.includes(k) && ', on a direct hit only'}</p>
                </div>
                <Stepper label={info.name} value={b[k]} max={Math.max(b[k], Math.min(max, b[k] + room))} onChange={(v) => setBonus(k, v)} />
              </li>
            );
          })}
        </ul>
      )}
      {game.rules.sets.loot && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Loot alliance with</p>
          <p className="text-muted-foreground -mt-1 text-sm">Pick who shared a loot with them (whoever played it, or won the trick it was in). Both get 20 if both make their bids exactly.</p>
          <div className="flex flex-wrap gap-2">
            {game.names.map((other, i) =>
              i === seat ? null : (
                <Button key={i} type="button" size="sm" variant={allied(i) >= 0 ? 'default' : 'outline'} aria-pressed={allied(i) >= 0} disabled={allied(i) < 0 && round.loot.length >= MAX_LOOT} onClick={() => toggleLoot(i)}>
                  {allied(i) >= 0 && <Check />} {other}
                </Button>
              ),
            )}
          </div>
          {round.loot.length >= MAX_LOOT && <p className="text-muted-foreground text-sm">Both loot cards are spoken for this round.</p>}
        </div>
      )}
      {game.rules.sets.powers && (
        <div className="flex flex-col gap-2">
          <p className="font-semibold">Rascal of Roatan’s bet</p>
          <div className="bg-muted flex gap-1 rounded-lg p-1" role="radiogroup" aria-label="Bet">
            {WAGERS.map((w) => (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={round.wager[seat] === w}
                onClick={() => onChange({ ...round, wager: round.wager.map((x, i) => (i === seat ? w : x)) })}
                className={cn('focus-visible:ring-ring h-10 flex-1 rounded-md font-semibold focus-visible:ring-2 focus-visible:outline-none', round.wager[seat] === w ? 'bg-card shadow-card' : 'text-muted-foreground')}
              >
                {w === 0 ? 'None' : w}
              </button>
            ))}
          </div>
          <p className="text-muted-foreground text-sm">Won on an exact bid, lost otherwise.</p>
        </div>
      )}
    </div>
  );
}

/** The card to look for, for each kind of bonus. */
const BONUS_ART: Record<keyof Bonus, CardArtName> = {
  colored14: 'parrot',
  black14: 'black',
  mermaids: 'mermaid',
  pirates: 'rascal',
  skullKing: 'skullKing',
  eights: 'eight',
  sevens: 'seven',
  firstMate: 'firstMate',
  monsters: 'davy',
};

/* ---------- After a round ---------- */

function RoundScored({ game, index, onClose, onUndo }: { game: Ledger; index: number; onClose: () => void; onUndo: () => void }) {
  const scores = scoreRound(game, game.rounds[index], index);
  const before = history(game)[index - 1]?.totals ?? game.names.map(() => 0);
  const order = standings(game);
  const placeBefore = (seat: number) => 1 + before.filter((t) => t > before[seat]).length;
  const over = isOver(game);
  return (
    <Dialog
      open
      onClose={onClose}
      title={over ? 'That’s the last round' : `Round ${index + 1} scored`}
      footer={
        <>
          <Button variant="outline" onClick={onUndo}>
            <Undo2 /> Fix it
          </Button>
          <Button onClick={onClose} autoFocus>
            {over ? (
              <>
                <Trophy /> See who won
              </>
            ) : (
              <>
                Round {index + 2} <ChevronRight />
              </>
            )}
          </Button>
        </>
      }
    >
      <ol className="flex flex-col divide-y">
        {order.map(({ seat, total, place }) => {
          const moved = placeBefore(seat) - place;
          return (
            <li key={seat} className="flex items-center gap-3 py-2">
              <span className="text-muted-foreground w-5 text-right font-semibold tabular-nums">{place}</span>
              <Face seat={seat} name={game.names[seat]} className="size-9" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{game.names[seat]}</span>
                <span className="text-muted-foreground text-sm">
                  {scores[seat].hit === 'exact' ? 'Made it' : scores[seat].hit === 'glance' ? 'Glancing blow' : 'Missed'}
                  {moved > 0 && ` · up ${moved}`}
                  {moved < 0 && ` · down ${-moved}`}
                </span>
              </span>
              <span className={cn('w-14 text-right font-semibold tabular-nums', pointsClass(scores[seat].total))}>{signed(scores[seat].total)}</span>
              <span className="font-heading w-14 text-right text-xl font-bold tabular-nums">{total}</span>
            </li>
          );
        })}
      </ol>
    </Dialog>
  );
}

/* ---------- Standings and the scorecard ---------- */

function MiniStandings({ game }: { game: Ledger }) {
  const order = standings(game);
  const top = order[0]?.total ?? 0;
  const lead = game.rounds.length > 0;
  return (
    <ol className="flex flex-col gap-1.5">
      {order.map(({ seat, total, place }) => (
        <li key={seat} className={cn('flex items-center gap-3 rounded-xl p-2', place === 1 && lead ? 'bg-highlight text-highlight-foreground' : 'bg-muted/50')}>
          <span className="w-5 text-center font-semibold tabular-nums">{place === 1 && lead ? <Crown className="text-skullking-gold mx-auto size-5" aria-label="First" /> : place}</span>
          <Face seat={seat} name={game.names[seat]} className="size-8 text-sm" />
          <span className="min-w-0 flex-1 truncate font-semibold">{game.names[seat]}</span>
          {place > 1 && lead && <span className="text-muted-foreground text-sm tabular-nums">{top - total} behind</span>}
          <span className="font-heading w-14 text-right text-xl font-bold tabular-nums">{total}</span>
        </li>
      ))}
    </ol>
  );
}

/** Every round, a column per player: points, and bid and tricks under them. Tap a scored round to fix it. */
export function Scorecard({ game, onPick }: { game: Ledger; onPick?: (round: number) => void }) {
  const rows = history(game);
  const now = isOver(game) ? -1 : currentRound(game);
  return (
    <div className="-mx-4 overflow-x-auto px-4">
      <table className="w-full min-w-max border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className="bg-card sticky left-0 z-[1] py-1 pr-2 text-left font-semibold">
              Round
            </th>
            {game.names.map((name, seat) => (
              <th key={seat} scope="col" className="min-w-16 px-1 py-1 text-center font-semibold">
                <span className="flex flex-col items-center gap-1">
                  <Face seat={seat} name={name} className="size-7 text-xs" />
                  <span className="max-w-16 truncate">{name}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {game.cards.map((cards, i) => {
            const row = rows[i];
            const round = game.rounds[i];
            const pick = onPick && round ? () => onPick(i) : undefined;
            return (
              <tr
                key={i}
                onClick={pick}
                className={cn(pick && 'hover:bg-muted cursor-pointer', i === now && 'bg-highlight/60')}
                tabIndex={pick ? 0 : undefined}
                onKeyDown={pick ? (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick()) : undefined}
                aria-label={pick ? `Round ${i + 1}: tap to fix it` : undefined}
              >
                <th scope="row" className={cn('sticky left-0 z-[1] border-t py-1.5 pr-2 text-left font-normal', i === now ? 'bg-highlight' : 'bg-card')}>
                  <span className="font-semibold tabular-nums">{i + 1}</span>
                  <span className="text-muted-foreground block text-xs">{cardWord(cards)}</span>
                </th>
                {game.names.map((_, seat) => (
                  <td key={seat} className="border-t px-1 py-1.5 text-center tabular-nums">
                    {row ? (
                      <>
                        <span className={cn('block font-semibold', pointsClass(row.scores[seat].total))}>{signed(row.scores[seat].total)}</span>
                        <span className="text-muted-foreground block text-xs">
                          {round.bids[seat]}/{round.tricks[seat]}
                          {(row.scores[seat].bonus !== 0 || row.scores[seat].loot > 0) && ' ★'}
                        </span>
                      </>
                    ) : i === now ? (
                      <span className="text-muted-foreground text-xs">now</span>
                    ) : (
                      <span className="text-muted-foreground/50">·</span>
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className="bg-card sticky left-0 z-[1] border-t-2 py-2 pr-2 text-left font-semibold">
              Total
            </th>
            {totalsOf(game).map((t, seat) => (
              <td key={seat} className="font-heading border-t-2 px-1 py-2 text-center text-lg font-bold tabular-nums">
                {t}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
      <p className="text-muted-foreground mt-2 text-xs">Under each score: bid/tricks. ★ bonus points.</p>
    </div>
  );
}

/* ---------- Fixing a past round ---------- */

function EditRound({ game, index, onClose, onSave }: { game: Ledger; index: number; onClose: () => void; onSave: (r: Round) => void }) {
  const [round, setRound] = useState<Round>(game.rounds[index]);
  const [bonusFor, setBonusFor] = useState<number | null>(null);
  const cards = game.cards[index];
  const problems = problemsOf(game, round, index);
  const setAt = (key: 'bids' | 'tricks', seat: number, v: number) => setRound((r) => ({ ...r, [key]: r[key].map((x, i) => (i === seat ? v : x)) }));
  const hasExtras = game.rules.bonuses || game.rules.sets.loot || game.rules.sets.powers;
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Fix round ${index + 1}`}
      description={`${cardWord(cards)}. The totals after it change to match.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={problems.length > 0} onClick={() => onSave(round)}>
            <Check /> Save
          </Button>
        </>
      }
    >
      {bonusFor === null ? (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col divide-y">
            {game.names.map((name, seat) => {
              const score = scoreSeat(game, round, index, seat);
              return (
                <li key={seat} className="flex flex-col gap-2 py-3">
                  <div className="flex items-center gap-2">
                    <Face seat={seat} name={name} className="size-8 text-sm" />
                    <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>
                    <span className={cn('font-semibold tabular-nums', pointsClass(score.total))}>{signed(score.total)}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                    <span className="flex items-center gap-2">
                      <span className="text-muted-foreground w-10 text-sm">Bid</span>
                      <Stepper label={`${name}’s bid`} value={round.bids[seat]} max={cards} onChange={(v) => setAt('bids', seat, v)} />
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-muted-foreground w-10 text-sm">Won</span>
                      <Stepper label={`${name}’s tricks`} value={round.tricks[seat]} max={cards} onChange={(v) => setAt('tricks', seat, v)} />
                    </span>
                  </div>
                  {(hasExtras || game.rules.cannonball) && (
                    <div className="flex flex-wrap gap-2">
                      {hasExtras && (
                        <Button type="button" variant="outline" size="sm" onClick={() => setBonusFor(seat)}>
                          <Gem className="text-skullking-gold" /> Bonuses
                        </Button>
                      )}
                      {game.rules.cannonball && (
                        <Button type="button" variant={round.cannon[seat] ? 'default' : 'outline'} size="sm" aria-pressed={round.cannon[seat]} onClick={() => setRound((r) => ({ ...r, cannon: r.cannon.map((c, i) => (i === seat ? !c : c)) }))}>
                          Cannonball
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
            {hasGhost(game.names.length) && (
              <li className="flex items-center justify-between gap-2 py-3">
                <span className="font-semibold">{GHOST}’s tricks</span>
                <Stepper label={`${GHOST}’s tricks`} value={round.ghost} max={cards} onChange={(v) => setRound((r) => ({ ...r, ghost: v }))} />
              </li>
            )}
            {lostMax(game.rules, cards) > 0 && (
              <li className="flex items-center justify-between gap-2 py-3">
                <span className="font-semibold">Tricks nobody won</span>
                <Stepper label="Tricks nobody won" value={round.lost} max={lostMax(game.rules, cards)} onChange={(v) => setRound((r) => ({ ...r, lost: v }))} />
              </li>
            )}
          </ul>
          {problems.length > 0 && <p className="text-skullking-bad font-semibold">{problems[0].message}</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Button variant="ghost" size="sm" className="self-start" onClick={() => setBonusFor(null)}>
            <ChevronRight className="rotate-180" /> Back to the round
          </Button>
          <p className="text-lg font-bold">{game.names[bonusFor]}’s bonuses</p>
          <BonusFields game={game} round={round} seat={bonusFor} onChange={setRound} />
        </div>
      )}
    </Dialog>
  );
}

/* ---------- The end ---------- */

function Final({ game, update }: { game: Ledger; update: (l: Ledger) => void }) {
  const again = () => {
    const next = rematch(game);
    update(next);
    trackPlay('skullking');
  };
  return (
    <>
      <FinalStandings game={game} />
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={again}>
          <RotateCcw /> Same crew again
        </Button>
        <ButtonLink href="/skullking/new" size="lg" variant="outline">
          <Plus /> New game
        </ButtonLink>
        <Button size="lg" variant="ghost" onClick={() => update(undoRound(game))}>
          <Undo2 /> Undo the last round
        </Button>
      </div>
    </>
  );
}

/** Who won, and everyone's places and numbers. */
export function FinalStandings({ game }: { game: Ledger }) {
  const order = standings(game);
  const winners = order.filter((o) => o.place === 1);
  return (
    <>
      <section className="skullking-sea skullking-win relative flex flex-col items-center gap-2 overflow-hidden rounded-3xl p-6 text-center text-white">
        <Trophy className="size-14 text-amber-300" />
        <p className="text-sm font-semibold tracking-[0.3em] text-amber-200 uppercase">{winners.length > 1 ? 'A tie at the top' : 'Captain of the table'}</p>
        <h1 className="font-heading text-4xl leading-tight font-bold">
          {winners.map((w) => game.names[w.seat]).join(' & ')} {winners.length > 1 ? 'share it' : 'wins'}
        </h1>
        <p className="font-heading text-2xl font-bold tabular-nums text-amber-200">{order[0].total} points</p>
      </section>

      <Panel title="Everyone" icon={<Users className="text-primary size-5" />}>
        <ol className="flex flex-col divide-y">
          {order.map(({ seat, total, place }) => {
            const s = statsOf(game, seat);
            return (
              <li key={seat} className="flex items-center gap-3 py-3">
                <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full font-bold tabular-nums', place === 1 ? 'bg-amber-300 text-[#2a1d02]' : place === 2 ? 'bg-slate-300 text-slate-900' : place === 3 ? 'bg-orange-300 text-orange-950' : 'bg-muted')}>
                  {place}
                </span>
                <Face seat={seat} name={game.names[seat]} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{game.names[seat]}</span>
                  <span className="text-muted-foreground block text-sm">
                    {s.exact} of {s.rounds} bids made · {s.bonus} in bonuses · best: round {s.bestRound + 1} ({signed(s.best)})
                  </span>
                </span>
                <span className="font-heading text-2xl font-bold tabular-nums">{total}</span>
              </li>
            );
          })}
        </ol>
      </Panel>
    </>
  );
}

/* ---------- The menu ---------- */

function GameMenu({ game, open, onClose, update }: { game: Ledger; open: boolean; onClose: () => void; update: (l: Ledger) => void }) {
  const [names, setNames] = useState(game.names);
  const [view, setView] = useState<'menu' | 'rename' | 'rules' | 'cards'>('menu');
  useEffect(() => {
    if (open) {
      setNames(game.names);
      setView('menu');
    }
  }, [open]);
  const over = isOver(game);
  const item = (icon: ReactNode, title: string, text: string, onClick: () => void, danger = false) => (
    <button type="button" onClick={onClick} className="hover:bg-muted focus-visible:ring-ring flex min-h-14 w-full items-center gap-3 rounded-xl p-3 text-left focus-visible:ring-2 focus-visible:outline-none">
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', danger ? 'bg-skullking-bad/12 text-skullking-bad' : 'bg-muted')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        <span className="text-muted-foreground block text-sm">{text}</span>
      </span>
    </button>
  );
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={view === 'rename' ? 'Rename players' : view === 'rules' ? 'How it scores' : view === 'cards' ? 'How the cards work' : 'This game'}
      description={view === 'menu' ? `${planName(game.plan)} · ${game.rules.scoring === 'rascal' ? 'Rascal' : 'classic'} scoring · ${game.names.length} players` : undefined}
      footer={
        view === 'rename' ? (
          <>
            <Button variant="outline" onClick={() => setView('menu')}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                const next = rename(game, names);
                rememberNames(next.names);
                update(next);
                onClose();
              }}
            >
              <Check /> Save
            </Button>
          </>
        ) : view !== 'menu' ? (
          <Button onClick={() => setView('menu')}>Back</Button>
        ) : undefined
      }
    >
      {view === 'menu' && (
        <div className="-mx-2 flex flex-col">
          {item(<Layers className="size-5" />, 'How the cards work', 'What beats what, and every card in this game.', () => setView('cards'))}
          {item(<Pencil className="size-5" />, 'Rename players', 'Fix a name; the scores stay put.', () => setView('rename'))}
          {item(<Skull className="size-5" />, 'How it scores', 'The points for bids and bonuses in this game.', () => setView('rules'))}
          {!over &&
            game.rounds.length > 0 &&
            item(<Undo2 className="size-5" />, 'Undo the last round', `Takes back round ${game.rounds.length} to fix it.`, () => {
              update(undoRound(game));
              onClose();
            })}
          {!over &&
            game.rounds.length > 0 &&
            item(<Flag className="size-5" />, 'End the game now', `Final standings after ${roundWord(game.rounds.length)}.`, () => {
              if (!confirm('End the game with the rounds scored so far?')) return;
              update(endNow(game));
              onClose();
            })}
          {item(
            <Trash2 className="size-5" />,
            over ? 'Close this game' : 'Throw this game away',
            over ? 'It stays in past games on the front page.' : 'Its scores are gone for good.',
            () => {
              if (!over && !confirm('Throw away this game’s scores?')) return;
              if (!over) closeRoom();
              saveGame(null);
              onClose();
              navigate('/skullking');
            },
            !over,
          )}
        </div>
      )}
      {view === 'rename' && (
        <ol className="flex flex-col gap-2">
          {names.map((name, i) => (
            <li key={i} className="flex items-center gap-2">
              <Face seat={i} name={name} className="size-9 text-sm" />
              <Input value={name} onChange={(e) => setNames((ns) => ns.map((x, j) => (j === i ? e.target.value.slice(0, NAME_LENGTH) : x)))} aria-label={`Player ${i + 1}’s name`} autoComplete="off" className="flex-1" />
            </li>
          ))}
        </ol>
      )}
      {view === 'rules' && <ScoringNotes rules={game.rules} />}
      {view === 'cards' && <CardsGuide sets={game.rules.sets} />}
    </Dialog>
  );
}
