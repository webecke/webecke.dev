/**
 * Webecke Quest's pick step on a phone (the rules' `pick` phase): make a team or join one,
 * and for a team's maker, its piece and color, with a live preview. Solo, everyone is their
 * own team and just picks. The host can move anyone to another team, and start any time.
 * The TV's side is `Picking` (moments/).
 */
import { Avatar, Button, Dialog, cn } from '@webecke/ui';
import { ArrowRightLeft, Check, LogOut, Play, Plus, Users, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { MAX_PIECES, type PersonView, type PieceView, type QuestMessage, type QuestView } from '../../../shared/quest/rules';
import { COLOR_IDS, TOKEN_IDS, type ColorId, type TokenId } from '../../../shared/quest/tokens';
import { MAP_WORDS } from './maps';
import { useSecondsLeft } from './minigames/types';
import type { PieceOutfit } from './piece';
import { colorFor } from './props';
import { TOKEN_NAMES, Token, TokenChip } from './tokens';

type Send = (m: RoomMessage) => void;
const act = (send: Send, m: QuestMessage) => send({ t: 'act', m });

/** "1:05". */
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** "Green mushroom", "Pinecone, no color yet", "Nothing picked yet". */
const picked = (p: PieceView) => {
  const color = p.color ? colorFor(p.color).name : null;
  const token = p.token ? TOKEN_NAMES[p.token] : null;
  if (color && token) return `${color} ${token.toLowerCase()}`;
  if (token) return `${token}, no color yet`;
  if (color) return `${color}, no piece yet`;
  return 'Nothing picked yet';
};

const names = (p: PieceView) => p.players.map((q) => q.name).join(' & ');

function Card({ title, icon, children, className }: { title?: string; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card flex flex-col gap-3 rounded-3xl border p-4 sm:p-5', className)}>
      {title && (
        <h3 className="flex items-center gap-2 font-bold">
          {icon}
          {title}
        </h3>
      )}
      {children}
    </section>
  );
}

export function PickPhone({ v, room, send, disabled }: { v: QuestView; room: RoomView; send: Send; disabled: boolean }) {
  const host = room.you !== null && room.you === room.host;
  const size = v.pick?.size ?? 1;
  const solo = size === 1;
  const left = useSecondsLeft(v.endsIn) ?? 0;
  const mine = v.you === null ? null : v.pieces[v.you]!;
  const maker = mine?.players[0];
  const iMake = !!maker && maker.key === room.you;
  const watching = room.you === null || (!mine && !v.waiting.some((w) => w.key === room.you));
  const outfit = MAP_WORDS[v.map].outfit;
  const others = v.pieces.map((p, i) => ({ p, i })).filter(({ i }) => i !== v.you);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-heading text-2xl font-bold">{solo ? 'Pick your piece' : 'Pick your team'}</p>
            <p className="text-muted-foreground">
              {solo ? 'And a color. No two the same.' : `Make a team or join one, up to ${size}. Whoever makes a team picks its piece and color.`}
            </p>
          </div>
          <span
            className={cn('font-heading shrink-0 rounded-full px-3 py-1 text-xl font-bold tabular-nums', v.pick?.ready ? 'bg-(--brand-accent) text-black' : 'bg-muted')}
            aria-label={`${left} seconds left`}
          >
            {clock(left)}
          </span>
        </div>

        {watching ? (
          <Card>
            <p className="text-muted-foreground">Everyone’s picking their pieces. Watch the TV.</p>
          </Card>
        ) : mine ? (
          <Card title={solo ? undefined : 'Your team'} icon={<Users className="text-primary size-5" />}>
            <div className="flex items-center gap-4">
              <Preview token={mine.token} color={mine.color} outfit={outfit} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="font-heading truncate text-xl font-bold">{solo ? 'You' : names(mine)}</p>
                <p className="text-muted-foreground text-sm">
                  {picked(mine)}
                </p>
                {!solo && (
                  <p className="text-muted-foreground text-sm">
                    {mine.players.length} of {size}
                    {iMake ? ' · you pick for the team' : ''}
                  </p>
                )}
              </div>
            </div>
            {iMake ? (
              <Pickers v={v} mine={mine} send={send} disabled={disabled} />
            ) : (
              <p className="bg-muted/60 rounded-2xl px-3 py-2">
                {mine.token && mine.color ? `${maker?.name} picked your piece. Ready!` : `${maker?.name ?? 'Your teammate'} is picking your piece.`}
              </p>
            )}
            {!solo && (
              <Button variant="ghost" className="self-start" onClick={() => act(send, { t: 'leave' })} disabled={disabled}>
                <LogOut /> Leave this team
              </Button>
            )}
          </Card>
        ) : (
          <Card>
            <Button size="lg" onClick={() => act(send, { t: 'make' })} disabled={disabled || v.pieces.length >= MAX_PIECES} autoFocus>
              <Plus /> Make a team
            </Button>
            <p className="text-muted-foreground text-sm">
              {v.pieces.length >= MAX_PIECES ? `There are ${MAX_PIECES} teams already: join one below.` : 'You pick its piece and color. Or join a team below.'}
            </p>
          </Card>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        {!solo && !watching && (
          <Card title={mine ? 'Switch teams' : 'Join a team'} icon={<Users className="text-primary size-5" />}>
            {others.length === 0 ? (
              <p className="text-muted-foreground text-sm">No other teams yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {others.map(({ p, i }) => {
                  const full = p.players.length >= size;
                  return (
                    <li key={i}>
                      <Button
                        variant="outline"
                        className="h-auto min-h-14 w-full justify-start gap-3 py-2 text-left whitespace-normal"
                        disabled={disabled || full}
                        onClick={() => act(send, { t: 'join', team: i, first: p.players[0]?.key })}
                        aria-label={`Join ${names(p)}${full ? ', full' : ''}`}
                      >
                        <TokenChip token={p.token} color={colorFor(p.color).hex} className="size-11" />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate font-semibold">{names(p)}</span>
                          <span className="text-muted-foreground flex items-center gap-1.5 text-sm font-normal">
                            <span className="size-3 shrink-0 rounded-full border border-black/30" style={{ background: colorFor(p.color).hex }} aria-hidden />
                            {picked(p)}
                          </span>
                        </span>
                        <span className={cn('shrink-0 text-sm', full ? 'text-muted-foreground' : 'font-semibold')}>{full ? 'Full' : `${p.players.length} of ${size}`}</span>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {mine && mine.players.length > 1 && v.pieces.length < MAX_PIECES && (
              <Button variant="ghost" className="self-start" onClick={() => act(send, { t: 'make' })} disabled={disabled}>
                <Plus /> Make a new team
              </Button>
            )}
          </Card>
        )}
        {host && !solo && <Mover v={v} room={room} send={send} disabled={disabled} />}
        {v.waiting.length > 0 && !(host && !solo) && (
          <p className="text-muted-foreground px-1 text-sm">
            Not on a team yet: {v.waiting.map((w) => (w.key === room.you ? 'you' : w.name)).join(', ')}.
          </p>
        )}
        {host && (
          <Card>
            <Button size="lg" variant={v.pick?.ready ? 'default' : 'outline'} onClick={() => act(send, { t: 'go' })} disabled={disabled}>
              <Play /> {v.pick?.ready ? 'Start' : 'Start now'}
            </Button>
            <p className="text-muted-foreground text-sm">
              {v.pick?.ready
                ? `Everyone’s set. It starts by itself in ${left}s.`
                : 'Anyone not on a team is put on one, and any team without a piece or color gets one. It starts by itself when the clock runs out.'}
            </p>
          </Card>
        )}
      </aside>
    </div>
  );
}

/** Where the host can move someone: a team with room, a new team of their own, or off to wait. */
type MoveTo = { t: 'move'; who: string; to: 'team'; first: string } | { t: 'move'; who: string; to: 'new' | 'waiting' };

/**
 * The host's view of every team and who's waiting: tap a person to move them in a sheet.
 * Moving a team's maker hands the picks to its next person, as leaving does.
 */
function Mover({ v, room, send, disabled }: { v: QuestView; room: RoomView; send: Send; disabled: boolean }) {
  const [who, setWho] = useState<string | null>(null);
  const size = v.pick?.size ?? 1;
  const person = (key: string) => [...v.pieces.flatMap((p) => p.players), ...v.waiting].find((q) => q.key === key);
  const chosen = who === null ? undefined : person(who);
  const at = chosen ? v.pieces.findIndex((p) => p.players.some((q) => q.key === chosen.key)) : -1;
  const label = (q: PersonView) => (q.key === room.you ? 'You' : q.name);
  const move = (m: MoveTo) => {
    act(send, m);
    setWho(null);
  };

  // A plain function, not a component, so a button keeps its focus when the lists change.
  const chip = (q: PersonView) => (
    <li key={q.key}>
      <button
        type="button"
        onClick={() => setWho(q.key)}
        disabled={disabled}
        aria-label={`Move ${label(q)}`}
        className="focus-visible:ring-ring bg-muted/50 hover:bg-muted flex min-h-11 items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-base transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
      >
        <Avatar name={q.name} src={q.picture} className="size-8" />
        <span className="max-w-[9rem] truncate font-medium">{label(q)}</span>
      </button>
    </li>
  );

  return (
    <Card title="Move people" icon={<ArrowRightLeft className="text-primary size-5" />}>
      <p className="text-muted-foreground -mt-1 text-sm">Tap someone to put them on another team.</p>
      <ul className="flex flex-col gap-3">
        {v.pieces.map((p, i) => (
          <li key={p.players[0]?.key ?? i} className="flex flex-col gap-1.5">
            <span className="text-muted-foreground flex items-center gap-2 text-sm">
              <TokenChip token={p.token} color={colorFor(p.color).hex} className="size-6" />
              {picked(p)} · {p.players.length} of {size}
            </span>
            <ul className="flex flex-wrap gap-2">
              {p.players.map(chip)}
            </ul>
          </li>
        ))}
        {v.waiting.length > 0 && (
          <li className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-sm">Not on a team yet</span>
            <ul className="flex flex-wrap gap-2">
              {v.waiting.map(chip)}
            </ul>
          </li>
        )}
      </ul>

      <Dialog open={!!chosen} onClose={() => setWho(null)} title={chosen ? `Move ${label(chosen)}` : 'Move'} description={chosen ? (at >= 0 ? `On ${names(v.pieces[at]!)} now.` : 'Not on a team yet.') : undefined}>
        {chosen && (
          <ul className="flex flex-col gap-2">
            {v.pieces.map((p, i) => {
              const here = i === at;
              const full = !here && p.players.length >= size;
              const first = p.players[0]?.key;
              return (
                <li key={first ?? i}>
                  <Button
                    variant="outline"
                    className="h-auto min-h-14 w-full justify-start gap-3 py-2 text-left whitespace-normal"
                    disabled={disabled || here || full || !first}
                    onClick={() => first && move({ t: 'move', who: chosen.key, to: 'team', first })}
                    aria-label={`Onto ${names(p)}${here ? ', on it now' : full ? ', full' : ''}`}
                  >
                    <TokenChip token={p.token} color={colorFor(p.color).hex} className="size-10" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold">{names(p)}</span>
                      <span className="text-muted-foreground text-sm font-normal">{picked(p)}</span>
                    </span>
                    <span className={cn('shrink-0 text-sm', here || full ? 'text-muted-foreground' : 'font-semibold')}>{here ? 'Here now' : full ? 'Full' : `${p.players.length} of ${size}`}</span>
                  </Button>
                </li>
              );
            })}
            {!(at >= 0 && v.pieces[at]!.players.length === 1) && (
              <li>
                <Button variant="outline" className="min-h-12 w-full justify-start" disabled={disabled || v.pieces.length >= MAX_PIECES} onClick={() => move({ t: 'move', who: chosen.key, to: 'new' })}>
                  <Plus /> {v.pieces.length >= MAX_PIECES ? `A new team (there are ${MAX_PIECES} already)` : 'A new team of their own'}
                </Button>
              </li>
            )}
            {at >= 0 && (
              <li>
                <Button variant="ghost" className="min-h-12 w-full justify-start" disabled={disabled} onClick={() => move({ t: 'move', who: chosen.key, to: 'waiting' })}>
                  <LogOut /> Off this team, to pick again
                </Button>
              </li>
            )}
          </ul>
        )}
      </Dialog>
    </Card>
  );
}

/** Your team's piece as it will stand on the board: it bounces in each time it changes. */
function Preview({ token, color, outfit }: { token: TokenId | null; color: ColorId | null; outfit: PieceOutfit }) {
  const hex = colorFor(color).hex;
  return (
    <span className="bg-muted/60 flex size-28 shrink-0 items-end justify-center overflow-hidden rounded-3xl pb-1">
      {token ? (
        <span key={`${token}-${color ?? ''}`} className="quest-token-in inline-block">
          <Token token={token} color={hex} outfit={outfit} size={74} name={`${color ? colorFor(color).name : ''} ${TOKEN_NAMES[token]}`.trim()} />
        </span>
      ) : (
        <TokenChip token={null} color={hex} className="mb-3 size-20" name="No piece yet" />
      )}
    </span>
  );
}

/** The maker's pickers: every piece, then every color; ones another team has are greyed with a cross. */
function Pickers({ v, mine, send, disabled }: { v: QuestView; mine: PieceView; send: Send; disabled: boolean }) {
  const takenToken = new Map(v.pieces.filter((p) => p !== mine && p.token).map((p) => [p.token!, p]));
  const takenColor = new Map(v.pieces.filter((p) => p !== mine && p.color).map((p) => [p.color!, p]));
  const hex = colorFor(mine.color).hex;
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Piece</span>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7" role="group" aria-label="Piece">
          {TOKEN_IDS.map((id) => {
            const by = takenToken.get(id);
            const on = mine.token === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                aria-label={`${TOKEN_NAMES[id]}${by ? `, taken by ${names(by)}` : ''}`}
                disabled={disabled || !!by}
                onClick={() => act(send, { t: 'token', token: id })}
                className={cn(
                  'focus-visible:ring-ring relative flex min-h-11 flex-col items-center gap-0.5 rounded-2xl border px-1 py-1.5 transition-colors focus-visible:ring-2 focus-visible:outline-none',
                  on ? 'border-primary bg-primary/10 ring-primary ring-2' : 'bg-muted/40 hover:bg-muted',
                  by && 'opacity-40',
                )}
              >
                <TokenChip token={id} color={by ? colorFor(by.color).hex : hex} className="size-12" />
                <span className="w-full truncate text-center text-xs leading-tight">{TOKEN_NAMES[id]}</span>
                {by && <X className="text-foreground absolute top-1 right-1 size-4" strokeWidth={3} aria-hidden />}
                {on && <Check className="text-primary absolute top-1 right-1 size-4" strokeWidth={3} aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Color</span>
        <div className="grid grid-cols-6 gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Color">
          {COLOR_IDS.map((id) => {
            const c = colorFor(id);
            const by = takenColor.get(id);
            const on = mine.color === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                aria-label={`${c.name}${by ? `, taken by ${names(by)}` : ''}`}
                title={c.name}
                disabled={disabled || !!by}
                onClick={() => act(send, { t: 'color', color: id })}
                className={cn(
                  'focus-visible:ring-ring ring-offset-background relative flex aspect-square min-h-11 items-center justify-center rounded-full border-2 border-black/40 transition-transform focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:size-12',
                  on && 'ring-foreground scale-110 ring-[3px] ring-offset-2',
                  by && 'opacity-35',
                )}
                style={{ background: c.hex, color: c.ink }}
              >
                {on && <Check className="size-6" strokeWidth={3} aria-hidden />}
                {by && <X className="size-6" strokeWidth={3} aria-hidden />}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
