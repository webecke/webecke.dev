/**
 * The lobby: the join code to share, who's here and in which suit, and the host's rules.
 * Anyone signed in can join until the host starts.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, ButtonLink, cn } from '@webecke/ui';
import { Check, Copy, Crown, LogIn, OctagonX, Play, Share2, Tv, UserMinus, Users } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS, SETTING_CHOICES, SUITS, maxMimics, type ClientMessage, type GameView, type Settings } from '../../../shared/undertow/online';
import { DiverBadge } from './art';
import { Panel, UndertowPage } from './parts';
import { CopyCode } from '../../components/CopyCode';

export function Lobby({ game, send, error }: { game: GameView; send: (m: ClientMessage) => void; error: string | null }) {
  const { user, login } = useUser();
  const you = game.you;
  const n = game.players.length;
  const url = `${location.origin}/undertow/${game.code}`;
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // No clipboard: the code is on screen.
    }
  };
  const share = () => navigator.share?.({ title: 'Undertow', text: `Join my Undertow game: ${game.code}`, url }).catch(() => {});
  const startProblem =
    n < MIN_PLAYERS ? `You need at least ${MIN_PLAYERS} players (${n} so far).` : game.settings.mimics > maxMimics(n) ? `${game.settings.mimics} Mimics need at least ${game.settings.mimics * 3 + 1} players.` : null;

  return (
    <UndertowPage
      title={`Game ${game.code}`}
      action={
        // TV mode (TvGame.tsx): the game on a big screen for the room, never anyone's secrets.
        <ButtonLink href={`/undertow/${game.code}/tv`} variant="ghost" size="icon" aria-label="TV mode: show the game on a TV" title="TV mode">
          <Tv />
        </ButtonLink>
      }
    >
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col gap-4">
          <Panel>
            <p className="text-muted-foreground text-sm font-semibold tracking-[0.2em] uppercase">Join code</p>
            <CopyCode code={game.code} className="font-heading text-(--glow) self-start text-5xl font-bold tracking-[0.2em] sm:text-6xl" />
            <p className="text-muted-foreground text-sm">Everyone opens {location.host} on their own phone and types it in.</p>
            <div className="flex flex-wrap gap-2">
              {'share' in navigator && (
                <Button variant="outline" onClick={share}>
                  <Share2 /> Share
                </Button>
              )}
              <Button variant="outline" onClick={copy}>
                {copied ? <Check /> : <Copy />} {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
          </Panel>

          <Panel title={`Divers (${n}/${MAX_PLAYERS})`} icon={<Users className="text-(--glow) size-5" />}>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {game.players.map((p) => (
                <li key={p.key} className="bg-muted/60 flex min-h-14 items-center gap-2 rounded-xl p-2">
                  <DiverBadge suit={p.suit} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 font-semibold">
                      <span className="truncate">{p.name}</span>
                      {p.host && <Crown className="size-3.5 shrink-0 text-[#f2c14e]" aria-label="Host" />}
                    </span>
                    <span className="text-muted-foreground flex items-center gap-1 text-xs">
                      <span className={cn('size-2 rounded-full', p.online ? 'bg-(--glow)' : 'bg-muted-foreground/40')} />
                      {p.key === you?.key ? 'You' : p.online ? 'Here' : 'Away'}
                    </span>
                  </span>
                  {game.host && p.key !== you?.key && (
                    <Button variant="ghost" size="icon" aria-label={`Remove ${p.name}`} onClick={() => send({ t: 'kick', key: p.key })}>
                      <UserMinus />
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {!you &&
              (user ? (
                <Button size="lg" onClick={() => send({ t: 'join' })} disabled={n >= MAX_PLAYERS}>
                  <Users /> Join the dive
                </Button>
              ) : (
                <Button size="lg" onClick={() => login()}>
                  <LogIn /> Sign in to join
                </Button>
              ))}
            {game.watching > 0 && <p className="text-muted-foreground text-sm">{game.watching} watching</p>}
          </Panel>
        </div>

        <div className="flex flex-col gap-4">
          {you && (
            <Panel title="Your suit">
              <div className="grid grid-cols-6 gap-2">
                {SUITS.map((s, i) => {
                  const taken = game.players.some((p) => p.suit === i && p.key !== you.key);
                  const mine = game.players.find((p) => p.key === you.key)?.suit === i;
                  return (
                    <button
                      key={s.name}
                      type="button"
                      disabled={taken}
                      onClick={() => send({ t: 'suit', suit: i })}
                      aria-label={`${s.name}${taken ? ' (taken)' : ''}`}
                      aria-pressed={mine}
                      title={s.name}
                      className={cn('focus-visible:ring-ring flex aspect-square min-h-11 items-center justify-center rounded-xl border-2 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-25', mine ? 'border-foreground' : 'border-transparent')}
                      style={{ background: s.color }}
                    >
                      {mine && <Check className="size-5 text-black/70" />}
                    </button>
                  );
                })}
              </div>
            </Panel>
          )}

          <Panel title="Rules" action={!game.host && <span className="text-muted-foreground text-sm">The host sets these</span>}>
            <Rules settings={game.settings} players={n} disabled={!game.host} onChange={(settings) => send({ t: 'settings', settings })} />
          </Panel>

          {game.host ? (
            <div className="flex flex-col gap-2">
              {startProblem && <p className="text-muted-foreground text-sm">{startProblem}</p>}
              <div className="flex flex-wrap gap-2">
                <Button size="lg" disabled={!!startProblem} onClick={() => send({ t: 'start' })}>
                  <Play /> Start the dive
                </Button>
                <Button size="lg" variant="outline" onClick={() => send({ t: 'cancel' })}>
                  <OctagonX /> End game
                </Button>
              </div>
            </div>
          ) : (
            you && (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-muted-foreground flex-1 text-sm">Waiting for {game.hostName} to start.</p>
                <Button variant="outline" onClick={() => send({ t: 'leave' })}>
                  Leave
                </Button>
              </div>
            )
          )}
        </div>
      </div>
    </UndertowPage>
  );
}

/** The host's rules, in the lobby here and in a Webecke Party room's settings (src/party/activities.tsx). */
export function Rules({ settings, players, disabled, onChange }: { settings: Settings; players: number; disabled: boolean; onChange: (s: Settings) => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const seg = <K extends 'mimics' | 'cooldown' | 'talk' | 'vote' | 'tasks' | 'bells'>(k: K, label: string, fmt: (v: number) => string) => (
    <Row label={label}>
      <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label={label}>
        {(SETTING_CHOICES[k] as readonly number[]).map((v) => (
          <Button
            key={v}
            className="min-w-0 flex-1 px-2"
            disabled={disabled || (k === 'mimics' && v > maxMimics(Math.max(players, 4)) && v !== settings.mimics)}
            variant={settings[k] === v ? 'default' : 'ghost'}
            aria-pressed={settings[k] === v}
            onClick={() => set(k, v as Settings[K])}
          >
            {fmt(v)}
          </Button>
        ))}
      </div>
    </Row>
  );
  return (
    <div className="flex flex-col gap-3">
      {seg('mimics', 'Mimics', String)}
      {seg('tasks', 'Jobs each', String)}
      {seg('cooldown', 'Between ambushes', (v) => `${v}s`)}
      {seg('talk', 'Talk before voting', (v) => (v ? `${v}s` : 'None'))}
      {seg('vote', 'Time to vote', (v) => `${v}s`)}
      {seg('bells', 'Bells each', String)}
      <Row label="Say who was a Mimic">
        <div className="bg-muted flex gap-1 rounded-lg p-1" role="group" aria-label="Say who was a Mimic">
          {[true, false].map((v) => (
            <Button key={String(v)} className="flex-1" disabled={disabled} variant={settings.reveal === v ? 'default' : 'ghost'} aria-pressed={settings.reveal === v} onClick={() => set('reveal', v)}>
              {v ? 'Yes' : 'No'}
            </Button>
          ))}
        </div>
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[10rem_1fr] sm:items-center">
      <span className="text-sm font-semibold">{label}</span>
      {children}
    </div>
  );
}
