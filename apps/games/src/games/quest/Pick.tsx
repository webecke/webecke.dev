/**
 * Webecke Quest's pick step on a phone (the rules' `pick` phase), open while people are
 * still joining the room: one screen with your team (or Make a team), your piece and color
 * if you made it, every team (tap one to join it), and the host's Start, Settings, Go to the
 * Library and moving people (tap someone on the list). Solo, everyone is their own team and just
 * picks. A seat that was away when Quest opened joins it from here by itself. The TV's
 * side is `Picking` (moments/).
 */
import { Avatar, Button, Dialog, cn } from '@webecke/ui';
import { BookOpen, Check, Crown, LoaderCircle, LogOut, Pencil, Play, Plus, Shuffle, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ClientMessage as RoomMessage, RoomView } from '../../../shared/party/online';
import { MAPS } from '../../../shared/quest/maps/index';
import { MAX_PIECES, type PersonView, type PieceView, type QuestMessage, type QuestSettings as Settings, type QuestView } from '../../../shared/quest/rules';
import { COLOR_IDS, TOKEN_IDS, type ColorId, type TokenId } from '../../../shared/quest/tokens';
import { MAP_WORDS } from './maps';
import type { PieceOutfit } from './piece';
import { colorFor } from './props';
import { QuestSettings } from './QuestPages';
import { TOKEN_NAMES, Token, TokenChip } from './tokens';

type Send = (m: RoomMessage) => void;
const act = (send: Send, m: QuestMessage) => send({ t: 'act', m });

/** "Green mushroom", "Pinecone", "Picking…". */
const picked = (p: PieceView) => {
  const color = p.color ? colorFor(p.color).name : null;
  const token = p.token ? TOKEN_NAMES[p.token] : null;
  if (color && token) return `${color} ${token.toLowerCase()}`;
  return token ?? color ?? 'Picking…';
};

const names = (p: PieceView, you?: string | null) => p.players.map((q) => (q.key === you ? 'You' : q.name)).join(' & ') || 'Nobody';

export function PickPhone({ v, room, send, disabled }: { v: QuestView; room: RoomView; send: Send; disabled: boolean }) {
  const host = room.you !== null && room.you === room.host;
  const size = v.pick?.size ?? 1;
  const solo = size === 1;
  const mine = v.you === null ? null : v.pieces[v.you]!;
  const waiting = v.waiting.some((w) => w.key === room.you);
  const inQuest = !!mine || waiting;
  const full = solo && v.pieces.length >= MAX_PIECES;
  const [moving, setMoving] = useState<string | null>(null);

  // Away when Quest opened (or just back): this phone joins it by itself.
  const asked = useRef(false);
  useEffect(() => {
    if (!room.you || inQuest || room.kicked || full || asked.current) return;
    asked.current = true;
    send({ t: 'join', name: '' });
  }, [room.you, inQuest, room.kicked, full, send]);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
      <div className="flex min-w-0 flex-col gap-4">
        {room.you === null ? null : !inQuest ? (
          <Card>
            {full ? (
              <p>Quest has {MAX_PIECES} pieces already. You’ll be in the next game.</p>
            ) : (
              <p className="text-muted-foreground flex items-center gap-2" role="status">
                <LoaderCircle className="size-5 animate-spin" aria-hidden /> Getting you in…
              </p>
            )}
          </Card>
        ) : mine ? (
          <MyTeam v={v} mine={mine} room={room} send={send} disabled={disabled} />
        ) : (
          <Card>
            <p className="font-heading text-2xl font-bold">Make a team or join one</p>
            <Button size="lg" className="h-14 text-lg" onClick={() => act(send, { t: 'make' })} disabled={disabled || v.pieces.length >= MAX_PIECES}>
              <Plus /> Make a team
            </Button>
            <p className="text-muted-foreground text-sm">
              {v.pieces.length >= MAX_PIECES ? `There are ${MAX_PIECES} teams: join one below.` : v.pieces.length ? 'Or tap Join on a team below.' : 'Nobody’s made one yet.'}
            </p>
          </Card>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <Teams v={v} room={room} send={send} disabled={disabled} canJoin={inQuest && !solo} canMove={host && !solo} onMove={setMoving} />
        {host ? (
          <HostCard v={v} room={room} send={send} disabled={disabled} />
        ) : (
          <p className="text-muted-foreground px-1 text-sm">
            {v.pick?.ready ? 'Everyone’s set. ' : ''}
            {room.hostName || 'The host'} starts when everyone’s in.
          </p>
        )}
        {room.canTakeHost && (
          <Button variant="outline" onClick={() => send({ t: 'take-host' })} disabled={disabled}>
            <Crown /> {room.hostName ? `${room.hostName} is away. Take over as host` : 'Take over as host'}
          </Button>
        )}
      </aside>
      {host && !solo && <MoveSheet v={v} room={room} who={moving} onClose={() => setMoving(null)} send={send} disabled={disabled} />}
    </div>
  );
}

function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('bg-card flex flex-col gap-3 rounded-3xl border p-4 sm:p-5', className)}>{children}</section>;
}

/**
 * Your team: its piece as it'll stand on the board, and for its maker the pickers right
 * here, folded away behind Change once the piece and color are both picked.
 */
function MyTeam({ v, mine, room, send, disabled }: { v: QuestView; mine: PieceView; room: RoomView; send: Send; disabled: boolean }) {
  const size = v.pick?.size ?? 1;
  const solo = size === 1;
  const maker = mine.players[0];
  const iMake = maker?.key === room.you;
  const set = !!(mine.token && mine.color);
  const [changing, setChanging] = useState(false);
  const open = iMake && (!set || changing);
  return (
    <Card>
      <div className="flex items-center gap-4">
        <Preview token={mine.token} color={mine.color} outfit={MAP_WORDS[v.map].outfit} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="font-heading text-2xl leading-tight font-bold break-words">{solo ? 'Your piece' : names(mine, room.you)}</p>
          <p className="text-muted-foreground">
            {mine.token && mine.color ? (
              <span className="text-foreground inline-flex items-center gap-1 font-semibold">
                <Check className="text-primary size-4" aria-hidden /> {picked(mine)}
              </span>
            ) : iMake ? (
              'Pick a piece and a color.'
            ) : (
              `${maker?.name ?? 'Your teammate'} is picking.`
            )}
          </p>
          {!solo && (
            <p className="text-muted-foreground text-sm">
              {mine.players.length} of {size} on the team
            </p>
          )}
        </div>
      </div>
      {open && <Pickers v={v} mine={mine} send={send} disabled={disabled} />}
      {(iMake && set) || !solo ? (
        <div className="flex flex-wrap gap-2">
          {iMake && set && (
            <Button variant={changing ? 'default' : 'outline'} onClick={() => setChanging(!changing)} disabled={disabled}>
              {changing ? <Check /> : <Pencil />} {changing ? 'Done' : 'Change'}
            </Button>
          )}
          {!solo && (
            <Button variant="ghost" onClick={() => act(send, { t: 'leave' })} disabled={disabled}>
              <LogOut /> Leave the team
            </Button>
          )}
        </div>
      ) : null}
    </Card>
  );
}

/** Every team, with Join on the ones with room; for the host, each person is a button to move them. */
function Teams({
  v,
  room,
  send,
  disabled,
  canJoin,
  canMove,
  onMove,
}: {
  v: QuestView;
  room: RoomView;
  send: Send;
  disabled: boolean;
  canJoin: boolean;
  canMove: boolean;
  onMove: (key: string) => void;
}) {
  const size = v.pick?.size ?? 1;
  const solo = size === 1;
  const person = (q: PersonView) =>
    canMove ? (
      <li key={q.key}>
        <button
          type="button"
          onClick={() => onMove(q.key)}
          disabled={disabled}
          aria-label={`Move ${q.key === room.you ? 'yourself' : q.name}`}
          className="focus-visible:ring-ring bg-muted/60 hover:bg-muted flex min-h-11 items-center gap-2 rounded-full border py-1 pr-3 pl-1 transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
        >
          <Avatar name={q.name} src={q.picture} className="size-8" />
          <span className="max-w-[8rem] truncate font-medium">{q.key === room.you ? 'You' : q.name}</span>
        </button>
      </li>
    ) : (
      <li key={q.key} className="flex items-center gap-1.5">
        <Avatar name={q.name} src={q.picture} className="size-7" />
        <span className="max-w-[8rem] truncate text-sm font-medium">{q.key === room.you ? 'You' : q.name}</span>
      </li>
    );
  return (
    <Card>
      <h3 className="flex items-baseline justify-between gap-2 font-bold">
        {solo ? 'Pieces' : 'Teams'}
        <span className="text-muted-foreground text-sm font-normal">
          {solo ? 'Solo' : `Up to ${size}`} · {MAPS[v.map].name} · {v.rounds} rounds
        </span>
      </h3>
      {canMove && <p className="text-muted-foreground -mt-2 text-sm">Tap someone to move them.</p>}
      {v.pieces.length === 0 && <p className="text-muted-foreground">No teams yet.</p>}
      <ul className="flex flex-col gap-2">
        {v.pieces.map((p, i) => {
          const mine = i === v.you;
          const hasRoom = p.players.length < size;
          return (
            <li key={p.players[0]?.key ?? i} className={cn('flex items-center gap-3 rounded-2xl border p-2', mine && 'border-primary bg-primary/5')}>
              <TokenChip token={p.token} color={colorFor(p.color).hex} className="size-12" name={p.token ? picked(p) : undefined} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                {canMove ? <ul className="flex flex-wrap gap-1.5">{p.players.map(person)}</ul> : <p className="truncate font-semibold">{names(p, room.you)}</p>}
                <p className="text-muted-foreground text-sm">
                  {picked(p)}
                  {!solo && ` · ${p.players.length} of ${size}`}
                </p>
              </div>
              {canJoin && !mine && (
                <Button
                  variant="outline"
                  className="shrink-0"
                  disabled={disabled || !hasRoom}
                  onClick={() => act(send, { t: 'join', team: i, first: p.players[0]?.key })}
                  aria-label={hasRoom ? `Join ${names(p)}` : `${names(p)} is full`}
                >
                  {hasRoom ? 'Join' : 'Full'}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {v.waiting.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t pt-3">
          <span className="text-muted-foreground text-sm">Not on a team yet</span>
          <ul className="flex flex-wrap gap-x-3 gap-y-1.5">{v.waiting.map(person)}</ul>
        </div>
      )}
    </Card>
  );
}

/**
 * The host's Start (it needs a TV and two people), Settings, a different game, and under
 * them Go to the Library (a TV and one person: the minigames on their own, nothing counting).
 */
function HostCard({ v, room, send, disabled }: { v: QuestView; room: RoomView; send: Send; disabled: boolean }) {
  const people = v.pieces.reduce((n, p) => n + p.players.length, 0) + v.waiting.length;
  const noTv = room.tvs === 0;
  const tooFew = people < 2;
  const [setting, setSetting] = useState(false);
  const [edited, setEdited] = useState<Settings | null>(null);
  const settings = edited ?? v.settings;
  const done = () => {
    setSetting(false);
    if (edited && JSON.stringify(edited) !== JSON.stringify(v.settings)) act(send, { t: 'settings', settings: edited });
    setEdited(null);
  };
  return (
    <Card>
      <Button size="lg" className="h-14 text-lg" onClick={() => act(send, { t: 'go' })} disabled={disabled || noTv || tooFew}>
        <Play /> Start Quest
      </Button>
      <p className="text-muted-foreground text-sm">
        {noTv
          ? 'Quest plays on a TV. Open this party on one first.'
          : tooFew
            ? 'Waiting for one more person.'
            : v.pick?.ready
              ? 'Everyone’s set.'
              : v.pick?.size === 1
                ? 'Anyone still picking gets a piece at random.'
                : 'Anyone not on a team goes on one, and missing picks are made for them.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setSetting(true)} disabled={disabled}>
          <SlidersHorizontal /> Settings
        </Button>
        <Button
          variant="ghost"
          disabled={disabled}
          onClick={() => {
            if (!confirm('Pick a different game? Everyone’s teams and pieces go.')) return;
            send({ t: 'end' });
            send({ t: 'choose', activity: null });
          }}
        >
          <Shuffle /> Different game
        </Button>
      </div>
      <div className="flex flex-col items-start gap-2 border-t pt-3">
        <Button variant="secondary" onClick={() => act(send, { t: 'library' })} disabled={disabled || noTv || people < 1}>
          <BookOpen /> Go to the Library
        </Button>
        <p className="text-muted-foreground text-sm">Practice the minigames. Nothing counts. One person is enough.</p>
      </div>
      <Dialog
        open={setting}
        onClose={done}
        title="Quest settings"
        footer={
          <Button size="lg" onClick={done}>
            <Check /> Done
          </Button>
        }
      >
        <QuestSettings settings={settings} players={Math.max(people, 1)} onChange={setEdited} disabled={disabled} />
      </Dialog>
    </Card>
  );
}

/** Where the host can move someone: a team with room, a new team of their own, or off to pick again. */
function MoveSheet({ v, room, who, onClose, send, disabled }: { v: QuestView; room: RoomView; who: string | null; onClose: () => void; send: Send; disabled: boolean }) {
  const size = v.pick?.size ?? 1;
  const chosen = who === null ? undefined : [...v.pieces.flatMap((p) => p.players), ...v.waiting].find((q) => q.key === who);
  const at = chosen ? v.pieces.findIndex((p) => p.players.some((q) => q.key === chosen.key)) : -1;
  const label = chosen ? (chosen.key === room.you ? 'yourself' : chosen.name) : '';
  const move = (m: QuestMessage) => {
    act(send, m);
    onClose();
  };
  return (
    <Dialog open={!!chosen} onClose={onClose} title={`Move ${label}`} description={at >= 0 ? `On ${names(v.pieces[at]!)} now.` : 'Not on a team yet.'}>
      {chosen && (
        <ul className="flex flex-col gap-2">
          {v.pieces.map((p, i) => {
            const here = i === at;
            const full = !here && p.players.length >= size;
            const first = p.players[0]?.key;
            if (here) return null;
            return (
              <li key={first ?? i}>
                <Button
                  variant="outline"
                  className="h-auto min-h-14 w-full justify-start gap-3 py-2 text-left whitespace-normal"
                  disabled={disabled || full || !first}
                  onClick={() => first && move({ t: 'move', who: chosen.key, to: 'team', first })}
                  aria-label={`Onto ${names(p)}${full ? ', full' : ''}`}
                >
                  <TokenChip token={p.token} color={colorFor(p.color).hex} className="size-10" />
                  <span className="min-w-0 flex-1 truncate font-semibold">{names(p)}</span>
                  <span className={cn('shrink-0 text-sm', full ? 'text-muted-foreground' : 'font-semibold')}>{full ? 'Full' : `${p.players.length} of ${size}`}</span>
                </Button>
              </li>
            );
          })}
          {!(at >= 0 && v.pieces[at]!.players.length === 1) && (
            <li>
              <Button variant="outline" className="min-h-12 w-full justify-start" disabled={disabled || v.pieces.length >= MAX_PIECES} onClick={() => move({ t: 'move', who: chosen.key, to: 'new' })}>
                <Plus /> {v.pieces.length >= MAX_PIECES ? `A new team (there are ${MAX_PIECES})` : 'A new team'}
              </Button>
            </li>
          )}
          {at >= 0 && (
            <li>
              <Button variant="ghost" className="min-h-12 w-full justify-start" disabled={disabled} onClick={() => move({ t: 'move', who: chosen.key, to: 'waiting' })}>
                <LogOut /> Off the team
              </Button>
            </li>
          )}
        </ul>
      )}
    </Dialog>
  );
}

/** Your team's piece as it will stand on the board: it bounces in each time it changes. */
function Preview({ token, color, outfit }: { token: TokenId | null; color: ColorId | null; outfit: PieceOutfit }) {
  const hex = colorFor(color).hex;
  return (
    <span className="bg-muted/60 flex size-24 shrink-0 items-end justify-center overflow-hidden rounded-3xl pb-1 sm:size-28">
      {token ? (
        <span key={`${token}-${color ?? ''}`} className="quest-token-in inline-block">
          <Token token={token} color={hex} outfit={outfit} size={68} name={`${color ? colorFor(color).name : ''} ${TOKEN_NAMES[token]}`.trim()} />
        </span>
      ) : (
        <TokenChip token={null} color={hex} className="mb-2 size-[4.5rem]" name="No piece yet" />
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
      <div className="grid grid-cols-6 gap-2 sm:max-w-sm" role="group" aria-label="Color">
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
                'focus-visible:ring-ring ring-offset-background relative flex aspect-square min-h-11 items-center justify-center rounded-full border-2 border-black/40 transition-transform focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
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
    </>
  );
}
