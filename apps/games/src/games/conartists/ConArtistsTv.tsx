/**
 * Con Artists on the TV (docs/conartists.md): the piece up on the gallery wall drawing itself, the
 * prompts people made up beside it, then the truth. It never shows anyone's prompt, or who
 * wrote what, before its time.
 */
import { Avatar, Button, cn } from '@webecke/ui';
import { Check, Eye, Maximize, Tag, VenetianMask, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { PLAY_MS, nightName, payRate, type AdView, type GameView, type OptionView } from '../../../shared/conartists/online';
import type { RoomView } from '../../../shared/party/online';
import { PartyTvSound } from '../../components/TvSoundButton';
import { Finale } from '../../party/Finale';
import { useTimerBeeps } from '../../party/beeps';
import { screenNow } from '../../party/clock';
import { SketchView } from '../../sketch/SketchView';
import { useFullscreen } from '../../tv';
import { conArtistsFinal } from './ConArtistsPages';
import { Clock, Working, dollars, ranked, settled, useReveal, useTimeLeft, winnerLine } from './parts';

export function ConArtistsTv({ g, room, connected, corner }: { g: GameView; room: RoomView; connected: boolean; corner: ReactNode }) {
  const full = useFullscreen();
  const left = useTimeLeft(g);
  const { shown, out } = useReveal(g, left);
  // A reveal has no clock on the screen, so no beeps either.
  useTimerBeeps(g.phase === 'reveal' || g.phase === 'over' ? null : g.timeLeft, g, `${g.quarter}-${g.phase}-${g.ad?.n ?? 0}`);
  const controls = (
    <span className="flex items-center">
      <PartyTvSound className="text-white hover:bg-white/10 hover:text-white" />
      {full.can && (
        <Button variant="ghost" size="icon" aria-label={full.on ? 'Leave full screen' : 'Full screen'} onClick={full.toggle} className="text-white hover:bg-white/10">
          <Maximize />
        </Button>
      )}
    </span>
  );
  if (g.phase === 'over')
    return (
      <main className="con-wall relative h-svh">
        <TvFinale key={room.activity?.game} g={g} corner={corner} controls={controls} />
      </main>
    );
  const ad = g.ad;
  const name = nightName(g.quarter);
  const list = ranked(settled(g, out));
  return (
    <main className="con-wall con-tv grid h-svh grid-cols-[minmax(0,1fr)_21em] overflow-hidden">
      <section className="flex min-h-0 min-w-0 flex-col gap-[1em]">
        <p className="flex items-center gap-[0.8em] text-[1.3em] font-semibold">
          <span className="con-stamp">{name}</span>
          {ad && (
            <span className="opacity-85">
              Piece {ad.n} of {ad.of}
            </span>
          )}
          {payRate(g.quarter, g.quarters) > 1 && <span className="text-(--con-gold)">Double pay</span>}
          {g.phase !== 'reveal' && <Clock left={left} className="ml-auto text-[1.4em]" />}
        </p>
        {g.phase === 'draw' && (
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-[1.6em]">
            <div>
              <h2 className="font-heading text-[5em] leading-none font-black">Draw your piece</h2>
              <p className="mt-[0.6em] max-w-[34em] text-[1.6em] opacity-85">Your patron’s prompt is on your phone. Draw what they want. No words, and don’t tell anyone what it says.</p>
            </div>
            <Working g={g} big />
          </div>
        )}
        {ad && (
          <div className="grid min-h-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-[2em]">
            <div className="con-hung">
              <div className="con-hung-frame">
                <SketchView key={`${g.quarter}:${ad.n}`} sketch={ad.sketch} label={`${ad.artist.name}’s piece`} playMs={PLAY_MS} now={screenNow} className="rounded-none" />
              </div>
              <span className="con-placard">
                <Avatar name={ad.artist.name} src={ad.artist.picture} className="size-[1.6em]" />
                <span className="truncate">A piece by {ad.artist.name}</span>
              </span>
            </div>
            {g.phase === 'pitch' ? (
              <div className="flex min-w-0 flex-col gap-[1.4em]">
                <h2 className="font-heading text-[3.4em] leading-[1.05] font-black text-balance">What did the patron ask for?</h2>
                <p className="text-[1.5em] opacity-85">Make up a prompt on your phone. Make it sound real: you’re paid for everyone who falls for it.</p>
                <div className="con-pair">
                  <Working g={g} big skip={ad.artist.key} />
                </div>
              </div>
            ) : (
              <div className="flex min-w-0 flex-col gap-[0.8em]">
                <h2 className="font-heading text-[2.2em] leading-tight font-black">{g.phase === 'vote' ? 'Which prompt is real?' : out ? 'The patron wanted…' : 'The results are in…'}</h2>
                <ol className={cn('flex flex-col gap-[0.6em]', ad.options!.length > 5 && 'con-many')}>
                  {ad.options!.map((o) => (
                    <TvOption key={o.i} o={o} room={room} ad={ad} g={g} shown={shown(o.i)} />
                  ))}
                </ol>
                {g.phase === 'vote' && <p className="text-[1.3em] opacity-85">Vote on your phone · {ad.voted} voted</p>}
              </div>
            )}
          </div>
        )}
        {g.phase === 'report' && <Report g={g} />}
      </section>
      <aside className="flex min-h-0 flex-col gap-[0.8em] pl-[1.6em]">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          {corner}
          {controls}
        </div>
        <h3 className="flex items-center gap-2 text-[1.1em] font-semibold opacity-85">
          <Tag className="size-[1.1em]" /> Sales
        </h3>
        <ol className="flex flex-col gap-[0.5em]">
          {list.map((p) => (
            <li key={p.key} className={cn('flex items-center gap-[0.6em] rounded-lg bg-white/10 px-[0.7em] py-[0.4em]', p.gone && 'opacity-50')}>
              <Avatar name={p.name} src={p.picture} className="size-[2em]" />
              <span className="min-w-0 flex-1 truncate text-[1.1em] font-semibold">{p.name}</span>
              <span className="text-[1.15em] font-bold tabular-nums">{dollars(p.score)}</span>
            </li>
          ))}
        </ol>
        {g.phase === 'pitch' && ad?.n === 1 && g.missed.length > 0 && (
          <p className="opacity-85">Nothing to hang from {g.players.filter((p) => g.missed.includes(p.key)).map((p) => p.name).join(', ')}</p>
        )}
        {!connected && (
          <p className="flex items-center gap-2 opacity-75">
            <WifiOff className="size-5" /> Reconnecting…
          </p>
        )}
      </aside>
    </main>
  );
}

function TvOption({ o, room, ad, g, shown }: { o: OptionView; room: RoomView; ad: AdView; g: GameView; shown: boolean }) {
  const voters = (o.voters ?? []).flatMap((k) => room.seats.find((s) => s.key === k) ?? []);
  const over = g.phase === 'reveal';
  return (
    <li className={cn('con-card', over && !shown && 'opacity-60', shown && o.real && 'con-card-real', shown && !o.real && 'con-card-fake', shown && !o.real && !voters.length && 'opacity-75', o.struck && 'opacity-40')}>
      <span className="flex items-baseline gap-[0.5em]">
        <span className={cn('min-w-0 flex-1 text-[1.5em] leading-tight font-bold break-words', o.struck && 'line-through')}>{o.text}</span>
        {shown && o.real && <Check className="size-[1.6em] shrink-0 self-center" aria-label="The real prompt" />}
      </span>
      {shown && (
        <span className="mt-[0.3em] flex flex-wrap items-center gap-x-[0.8em] text-[1em]">
          <span className="font-semibold">{o.real ? `The real prompt for ${ad.artist.name}’s piece` : o.by ? `Made up by ${o.by.name}` : 'The intern’s idea'}</span>
          {voters.length > 0 && (
            <span className="flex items-center gap-[0.3em]">
              {voters.map((s) => (
                <Avatar key={s.key} name={s.name} src={s.picture} className="size-[1.5em]" />
              ))}
              {o.real ? 'found it' : 'fell for it'}
            </span>
          )}
        </span>
      )}
    </li>
  );
}

/** Between nights: everyone's money as bars. */
function Report({ g }: { g: GameView }) {
  const list = ranked(g.players.filter((p) => !p.gone));
  const top = Math.max(1, ...list.map((p) => p.score));
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-[1.4em]">
      <h2 className="font-heading text-[4em] leading-none font-black">Tonight’s sales</h2>
      <ol className="flex flex-col gap-[0.6em]">
        {list.map((p, i) => (
          <li key={p.key} className="grid grid-cols-[9em_1fr] items-center gap-[1em]">
            <span className="flex min-w-0 items-center gap-[0.6em]">
              <Avatar name={p.name} src={p.picture} className="size-[2.2em]" />
              <span className="truncate text-[1.3em] font-semibold">{p.name}</span>
            </span>
            <span className="flex items-center gap-[0.8em]">
              <span className="con-bar" style={{ width: `${(p.score / top) * 78}%`, animationDelay: `${i * 0.12}s` }} />
              <span className="text-[1.4em] font-bold tabular-nums">{dollars(p.score)}</span>
            </span>
          </li>
        ))}
      </ol>
      <p className="text-[1.6em] opacity-85">{nightName(g.quarter + 1)} is next. New patrons, and everything pays double.</p>
    </div>
  );
}

function TvFinale({ g, corner, controls }: { g: GameView; corner: ReactNode; controls: ReactNode }) {
  const { players, places, crowned } = conArtistsFinal(g);
  return (
    <Finale
      title="Con Artists"
      headline={winnerLine(g, null)}
      rows={players.map((p, i) => ({ key: p.key, name: p.name, picture: p.picture, score: p.score, place: places[i]! }))}
      crowned={crowned}
      awards={g.awards.map((a) => ({
        icon: a.id === 'spin' ? <VenetianMask /> : <Eye />,
        title: a.id === 'spin' ? 'Master Forger' : 'Crystal Clear',
        name: a.who.name,
        picture: a.who.picture,
        detail: a.id === 'spin' ? `Fooled people ${a.n} ${a.n === 1 ? 'time' : 'times'}` : `Drew pieces people got ${a.n} ${a.n === 1 ? 'time' : 'times'}`,
      }))}
      corner={corner}
      controls={controls}
    />
  );
}
