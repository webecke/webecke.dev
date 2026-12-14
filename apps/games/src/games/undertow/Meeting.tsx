/**
 * A crew meeting: who called it and why, everyone's divers, the vote, and the chat. Then
 * the result: someone floats up to the surface, or nobody does.
 */
import { Button, cn } from '@webecke/ui';
import { Bell, Check, MessageCircle, Send, SkipForward } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CHAT_MAX, type ClientMessage, type GameView, type PlayerView } from '../../../shared/undertow/online';
import { DiverBadge } from './art';
import { Clock, HelmetMark } from './parts';

export function Meeting({ game, send, stamp }: { game: GameView; send: (m: ClientMessage) => void; stamp: number }) {
  const mt = game.meeting!;
  const you = game.you;
  const name = (key: string | null) => game.players.find((p) => p.key === key)?.name ?? 'Someone';
  const [pick, setPick] = useState<string | null>(null);
  const canVote = mt.stage === 'vote' && !!you?.alive && !you.vote;
  useEffect(() => {
    if (!canVote) setPick(null);
  }, [canVote]);

  if (mt.stage === 'result') return <Result game={game} />;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-6">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <header className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
            <span className="bg-(--glow)/15 text-(--glow) flex size-12 shrink-0 items-center justify-center rounded-full">
              {mt.body ? <HelmetMark className="size-7" /> : <Bell className="size-6" />}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-heading text-xl font-bold">Crew meeting</h2>
              <p className="text-sm text-white/75">
                {mt.body ? `${name(mt.by)} found ${name(mt.body)}’s empty helmet.` : `${name(mt.by)} rang the bell.`}
              </p>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-xs tracking-wide text-white/60 uppercase">{mt.stage === 'talk' ? 'Talk' : 'Vote'}</span>
              <Clock timeLeft={mt.timeLeft} stamp={stamp} />
            </div>
          </header>
          <p className="text-sm text-white/70" aria-live="polite">
            {!you
              ? 'You’re watching.'
              : !you.alive
                ? 'You’re a ghost: the living can’t hear you, and you can’t vote.'
                : mt.stage === 'talk'
                  ? 'Talk it over. Voting opens soon.'
                  : you.vote
                    ? 'You’ve voted. Waiting for the others…'
                    : 'Tap someone to vote for them, or skip.'}
          </p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {game.players
              .filter((p) => !p.left)
              .map((p) => (
                <li key={p.key}>
                  <Voter p={p} you={you?.key === p.key} picked={pick === p.key} votedFor={you?.vote === p.key} disabled={!canVote || !p.alive} onPick={() => setPick(p.key)} />
                </li>
              ))}
          </ul>
          {canVote && (
            <div className="flex flex-wrap gap-2">
              <Button size="lg" disabled={!pick} onClick={() => pick && send({ t: 'vote', target: pick })}>
                <Check /> {pick ? `Vote ${name(pick)}` : 'Pick someone'}
              </Button>
              <Button size="lg" variant="outline" onClick={() => send({ t: 'vote', target: 'skip' })}>
                <SkipForward /> Skip vote
              </Button>
            </div>
          )}
          {you?.vote === 'skip' && <p className="text-sm text-white/70">You skipped.</p>}
        </div>
        <Chat game={game} send={send} />
      </div>
    </div>
  );
}

function Voter({ p, you, picked, votedFor, disabled, onPick }: { p: PlayerView; you: boolean; picked: boolean; votedFor: boolean; disabled: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      aria-pressed={picked}
      className={cn(
        'flex min-h-16 w-full items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-2 text-left transition focus-visible:ring-2 focus-visible:ring-(--glow) focus-visible:outline-none',
        !disabled && 'hover:bg-white/10 active:scale-[0.98]',
        picked && 'border-(--glow) bg-(--glow)/15 ring-2 ring-(--glow)',
        votedFor && 'border-(--glow)',
        !p.alive && 'opacity-50',
      )}
    >
      <DiverBadge suit={p.suit} ghost={!p.alive} className="size-11" />
      <span className="min-w-0 flex-1">
        <span className={cn('block truncate font-semibold', !p.alive && 'line-through')}>
          {p.name}
          {you && <span className="font-normal text-white/60"> (you)</span>}
        </span>
        <span className="flex items-center gap-1 text-xs text-white/60">
          {!p.alive ? 'Gone' : p.voted ? <><Check className="size-3" /> Voted</> : p.role === 'mimic' ? <span className="text-(--mimic)">Mimic</span> : ''}
        </span>
      </span>
    </button>
  );
}

function Chat({ game, send }: { game: GameView; send: (m: ClientMessage) => void }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLUListElement>(null);
  const chat = game.meeting!.chat;
  const byKey = new Map(game.players.map((p) => [p.key, p]));
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [chat.length]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    send({ t: 'chat', text: t.slice(0, CHAT_MAX) });
    setText('');
  };
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/5 p-3 lg:w-80">
      <h3 className="flex items-center gap-2 font-semibold">
        <MessageCircle className="size-4" /> Chat
      </h3>
      <ul ref={list} className="flex max-h-56 min-h-24 flex-col gap-1.5 overflow-y-auto text-sm lg:max-h-[50svh]" aria-live="polite">
        {chat.length === 0 && <li className="text-white/50">Nothing said yet. In the same room? Just talk.</li>}
        {chat.map((c, i) => {
          const p = byKey.get(c.from);
          return (
            <li key={i} className={cn('flex items-start gap-1.5', c.ghost && 'italic opacity-70')}>
              <DiverBadge suit={p?.suit ?? 0} ghost={c.ghost} className="mt-0.5 size-5" />
              <span>
                <span className="font-semibold">{p?.name ?? '?'}:</span> {c.text}
              </span>
            </li>
          );
        })}
      </ul>
      {game.you && (
        <form onSubmit={submit} className="flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={CHAT_MAX}
            placeholder={game.you.alive ? 'Say something…' : 'Whisper to the ghosts…'}
            aria-label="Message"
            className="h-11 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-3 text-base text-white placeholder:text-white/40 focus-visible:ring-2 focus-visible:ring-(--glow) focus-visible:outline-none"
          />
          <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim()}>
            <Send />
          </Button>
        </form>
      )}
    </section>
  );
}

/** Someone floats up to the surface, or nobody does. */
function Result({ game }: { game: GameView }) {
  const r = game.meeting!.result!;
  const out = game.players.find((p) => p.key === r.out);
  const name = (key: string) => (key === 'skip' ? 'Skip' : (game.players.find((p) => p.key === key)?.name ?? '?'));
  const why = { tie: 'It was a tie.', skip: 'Most chose to skip.', nobody: 'Nobody voted.', votes: '' }[r.why];
  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-4 overflow-hidden p-6 text-center">
      <div className="bubbles pointer-events-none absolute inset-0" aria-hidden />
      {out ? (
        <>
          <DiverBadge suit={out.suit} className="abyss-float size-28" />
          <h2 className="font-heading text-3xl font-bold">{out.name} was sent up to the surface.</h2>
          {r.mimic !== null && (
            <p className={cn('text-xl font-semibold', r.mimic ? 'text-(--mimic)' : 'text-(--glow)')}>{r.mimic ? `${out.name} was a Mimic.` : `${out.name} was not a Mimic.`}</p>
          )}
        </>
      ) : (
        <h2 className="font-heading text-3xl font-bold">Nobody was sent up. {why}</h2>
      )}
      {r.mimicsLeft !== null && <p className="text-white/75">{r.mimicsLeft === 1 ? '1 Mimic is still down here.' : `${r.mimicsLeft} Mimics are still down here.`}</p>}
      {r.tally.length > 0 && (
        <ul className="flex max-w-md flex-wrap justify-center gap-2 text-sm">
          {r.tally.map((t) => (
            <li key={t.target} className="rounded-full bg-white/10 px-3 py-1">
              {name(t.target)}: {t.voters.map(name).join(', ')}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
