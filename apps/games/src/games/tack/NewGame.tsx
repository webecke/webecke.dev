/**
 * Starting a game, one step at a time, each step its own address (so Back works):
 *
 *   /tack/new                       1. which game: classic or ultimate
 *   /tack/new/<board>               2. who against: the computer, a friend on this phone, or online
 *   /tack/new/<board>/computer      3. which computer (Scribbles, Professor Chalk, Deep Slate) and who goes first
 *   /tack/new/<board>/online        3. start a game and invite someone, or join one (signed in)
 *
 * A friend goes straight to the game (carrying on one that isn't finished). Starting
 * over against a computer you have a game going with counts that game as a loss, after
 * asking.
 */
import { useUser } from '@webecke/sdk/react';
import { useAskForTurns } from '../../components/TurnPings';
import { PlayWith, type Invitee } from '../../components/PlayWith';
import { Alert, AlertDescription, Button, Dialog, cn } from '@webecke/ui';
import { Globe, LoaderCircle, LogIn, Play, Smartphone, Swords } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { LEVELS, type Level } from '../../../shared/tack/ai';
import type { Lobby, Records, SidePick } from '../../../shared/tack/online';
import { VARIANTS, replay, type Mark, type Variant } from '../../../shared/tack/rules';
import { navigate } from '../../router';
import { usePoll } from '../chess/hooks';
import { getLobby, getRecords, sendResults, startGame } from './api';
import { ChalkMark } from './chalk';
import { COMPUTERS, ComputerFace } from './computers';
import { GameList, OnlineRow } from './lists';
import { ChalkHeading, ChoiceTile, Steps, TackPage, TallyLine, VARIANT_BLURBS, VARIANT_NAMES, VariantPicture } from './parts';
import { forfeitLocal, freshLocal, loadLocal, loadPrefs, saveLocal, savePrefs, youHaveMoved } from './storage';
import { trackPlay } from '../../plays';

/** A started game on this phone that isn't over. */
function unfinished(variant: Variant, opponent: Level | 'friend') {
  const saved = loadLocal(variant, opponent);
  if (!saved || saved.forfeited || saved.moves.length === 0) return null;
  const game = replay(variant, saved.moves);
  return game && !game.result ? saved : null;
}

export function NewGame({ variant, step }: { variant?: Variant; step?: 'computer' | 'online' }) {
  if (!variant) return <PickVariant />;
  if (step === 'computer') return <PickComputer variant={variant} />;
  if (step === 'online') return <PickOnline variant={variant} />;
  return <PickOpponent variant={variant} />;
}

function Step({ at, back, title, children }: { at: number; back: string; title: string; children: ReactNode }) {
  return (
    <TackPage title="New game" back={back} backLabel="Back">
      <div className="step-in flex w-full flex-col gap-4" key={at}>
        <div className="flex flex-col gap-2">
          <Steps at={at} of={3} />
          <ChalkHeading className="text-2xl">{title}</ChalkHeading>
        </div>
        {children}
      </div>
    </TackPage>
  );
}

function PickVariant() {
  const last = loadPrefs().variant;
  return (
    <Step at={1} back="/tack" title="Which game?">
      {VARIANTS.map((v) => (
        <ChoiceTile key={v} href={`/tack/new/${v}`} picture={<VariantPicture variant={v} />} title={VARIANT_NAMES[v]} detail={VARIANT_BLURBS[v]} picked={v === last} />
      ))}
    </Step>
  );
}

function PickOpponent({ variant }: { variant: Variant }) {
  const { user } = useUser();
  useEffect(() => savePrefs({ ...loadPrefs(), variant }), [variant]);

  function friend() {
    // Carry on a game that isn't over; otherwise a fresh one, keeping the score.
    if (!unfinished(variant, 'friend')) {
      saveLocal(variant, 'friend', { ...freshLocal(null, loadLocal(variant, 'friend')?.score), playedAt: Date.now() });
      trackPlay('tack');
    }
    navigate(`/tack/play/${variant}/friend`);
  }

  return (
    <Step at={2} back="/tack/new" title={`${VARIANT_NAMES[variant]}: who are you playing?`}>
      <ChoiceTile
        href={`/tack/new/${variant}/computer`}
        picture={
          <span className="flex size-16 shrink-0 items-center justify-center -space-x-6">
            {LEVELS.map((l) => (
              <ComputerFace key={l} level={l} className="size-9" />
            ))}
          </span>
        }
        title="The computer"
        detail="Scribbles, Professor Chalk or Deep Slate. No sign-in needed."
      />
      <ChoiceTile
        onClick={friend}
        picture={
          <span className="flex size-16 shrink-0 items-center justify-center">
            <Smartphone className="size-9" />
          </span>
        }
        title="A friend, here"
        detail={unfinished(variant, 'friend') ? 'Pass the phone back and forth. You have a game going.' : 'Pass the phone back and forth.'}
      />
      <ChoiceTile
        href={`/tack/new/${variant}/online`}
        picture={
          <span className="flex size-16 shrink-0 items-center justify-center">
            <Globe className="size-9" />
          </span>
        }
        title="Someone online"
        detail={user ? 'Send them a link, or join a game someone started.' : 'Send them a link, or join a game. You’ll need to sign in.'}
      />
    </Step>
  );
}

/** A row of two or three choices, one picked. */
function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className={cn('grid gap-2', options.length === 2 ? 'grid-cols-1 min-[400px]:grid-cols-2' : 'grid-cols-3')} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'chalk-card flex min-h-12 items-center justify-center gap-2 px-2 py-2 font-semibold whitespace-nowrap transition-colors',
            'hover:bg-white/6 focus-visible:ring-ring cursor-pointer focus-visible:ring-2 focus-visible:outline-none',
            value === o.value && 'chalk-card-active',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function PickComputer({ variant }: { variant: Variant }) {
  const { user } = useUser();
  const [level, setLevel] = useState<Level>(() => loadPrefs().level);
  const [first, setFirst] = useState<'you' | 'computer'>('you');
  const [records, setRecords] = useState<Records | null>(null);
  const [confirming, setConfirming] = useState(false);
  const going = unfinished(variant, level);
  const who = COMPUTERS[level];

  useEffect(() => {
    if (!user) return;
    let live = true;
    void sendResults()
      .then(getRecords)
      .then((r) => live && setRecords(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user]);

  function pick(l: Level) {
    setLevel(l);
    savePrefs({ ...loadPrefs(), variant, level: l });
  }

  function start() {
    const old = loadLocal(variant, level);
    let score = old?.score;
    if (going) score = forfeitLocal(variant, level, going).score;
    const computer: Mark = first === 'you' ? 'O' : 'X';
    saveLocal(variant, level, { ...freshLocal(computer, score), playedAt: Date.now() });
    trackPlay('tack');
    void sendResults().catch(() => {});
    navigate(`/tack/play/${variant}/${level}`);
  }

  return (
    <Step at={3} back={`/tack/new/${variant}`} title="Pick your opponent">
      <div className="flex flex-col gap-3" role="group" aria-label="Which computer">
        {LEVELS.map((l) => {
          const c = COMPUTERS[l];
          const record = records?.computer[variant][l];
          return (
            <ChoiceTile
              key={l}
              onClick={() => pick(l)}
              picked={l === level}
              picture={<ComputerFace level={l} className="size-14" />}
              title={
                <span className="flex flex-wrap items-baseline gap-x-2">
                  {c.name}
                  <span className="text-muted-foreground font-sans text-sm font-semibold">{c.levelName}</span>
                </span>
              }
              detail={
                <span className="flex flex-col gap-1">
                  <span>{c.blurb[variant]}</span>
                  {record && <TallyLine tally={record} />}
                  {unfinished(variant, l) && <span className="text-chalk-yellow font-semibold">You have a game going.</span>}
                </span>
              }
              aside={<span />}
            />
          );
        })}
      </div>

      <ChalkHeading>Who goes first?</ChalkHeading>
      <Segmented
        label="Who goes first"
        value={first}
        onChange={setFirst}
        options={[
          { value: 'you', label: <><ChalkMark mark="X" className="size-6" /> You first</> },
          { value: 'computer', label: <><ChalkMark mark="X" className="size-6" /> {who.short} first</> },
        ]}
      />
      <p className="text-muted-foreground -mt-2 text-sm">Whoever goes first plays X.</p>

      {going ? (
        <div className="chalk-card flex flex-col gap-3 p-4">
          <p>
            You have a {VARIANT_NAMES[variant].toLowerCase()} game going against {who.name} ({going.moves.length} moves in).
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" className="sm:flex-1" onClick={() => navigate(`/tack/play/${variant}/${level}`)}>
              <Play /> Carry on
            </Button>
            <Button size="lg" variant="outline" className="bg-transparent sm:flex-1" onClick={() => (youHaveMoved(going) ? setConfirming(true) : start())}>
              Start a new game
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" className="sm:self-start sm:px-10" onClick={start}>
          <Play /> Play {who.name}
        </Button>
      )}
      {!user && <p className="text-muted-foreground text-sm">Sign in to keep your record against each computer. Games you play now count when you do.</p>}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Start over?"
        description={`The game you have going against ${who.name} counts as a loss.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={start}>
              Forfeit and start over
            </Button>
          </>
        }
      />
    </Step>
  );
}

function PickOnline({ variant }: { variant: Variant }) {
  const { user, loading, login } = useUser();
  const askForTurns = useAskForTurns();
  const [side, setSide] = useState<SidePick>(() => loadPrefs().side);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  usePoll(() => getLobby().then(setLobby, () => {}), 5000, !loading);

  async function start() {
    askForTurns();
    setStarting(true);
    setError(null);
    savePrefs({ ...loadPrefs(), variant, side });
    try {
      navigate(`/tack/g/${await startGame(variant, side)}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  const open = lobby?.waiting.filter((g) => g.variant === variant) ?? [];
  return (
    <Step at={3} back={`/tack/new/${variant}`} title="Play someone online">
      {!loading && !user ? (
        <div className="chalk-card flex flex-col items-start gap-3 p-4">
          <p>Sign in to play online. Anyone can watch a game from its link without signing in.</p>
          <Button size="lg" onClick={() => login()}>
            <LogIn /> Sign in
          </Button>
        </div>
      ) : (
        <>
          <div className="chalk-card flex flex-col gap-3 p-4">
            <ChalkHeading>Play someone you know</ChalkHeading>
            <PlayWith
              id="tack-play-with"
              max={1}
              onStart={async (invite: Invitee[]) => {
                savePrefs({ ...loadPrefs(), variant, side });
                navigate(`/tack/g/${await startGame(variant, side, invite)}`);
              }}
            />
          </div>
        <div className="chalk-card flex flex-col gap-3 p-4">
          <ChalkHeading>Or start a game and send the link</ChalkHeading>
          <Segmented
            label="Who goes first"
            value={side}
            onChange={setSide}
            options={[
              { value: 'X', label: 'Me first' },
              { value: 'random', label: 'Random' },
              { value: 'O', label: 'Them first' },
            ]}
          />
          <p className="text-muted-foreground text-sm">You’ll get a link to send. Whoever opens it first, signed in, plays you; anyone else watches.</p>
          <Button size="lg" onClick={start} disabled={starting || loading} className="sm:self-start sm:px-10">
            {starting ? <LoaderCircle className="animate-spin" /> : <Swords />} Start {variant === 'ultimate' ? 'an ultimate' : 'a classic'} game
          </Button>
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </div>
        </>
      )}

      <ChalkHeading>Or join someone</ChalkHeading>
      {!lobby ? (
        <p className="text-muted-foreground flex items-center gap-2">
          <LoaderCircle className="size-4 animate-spin" /> Looking for games…
        </p>
      ) : (
        <GameList empty={`Nobody’s waiting for a ${VARIANT_NAMES[variant].toLowerCase()} game right now.`}>
          {open.map((g) => (
            <OnlineRow key={g.id} game={g} kind="join" />
          ))}
        </GameList>
      )}
    </Step>
  );
}
