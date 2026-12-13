/**
 * The bracket, drawn left to right with lines between rounds. Games are placed from the
 * bracket's own shape: the first games of each branch get a row each, and every later
 * game sits halfway between the games it comes from.
 *
 * - `Bracket`: the full one, with scores and one person's picks on top.
 * - `MiniBracket`: a small one for the top of the pick flow, showing your picks so far.
 */
import { cn } from '@webecke/ui';
import { Fragment } from 'react';
import { roundName } from '../../shared/contests';
import { gameOptions, scorePick, sideSeed, sideTeam, type GameMap } from '../../shared/scoring';
import type { ContestId, Game, PickView, Side } from '../../shared/types';
import { isHidden } from '../../shared/types';
import { useBoard } from '../data';
import { bowlLogo } from '../bowls';
import { BowlLogo, HiddenPick, PointsBadge, scoreLabel, StatusLine, teamColors, TeamLogo } from './bits';

const bySort = (x: Game, y: Game) => x.round - y.round || x.sort - y.sort || x.kickoff.localeCompare(y.kickoff);

export interface BracketShape {
  /** Games joined to others: drawn as the bracket. */
  connected: Game[];
  /** Games on their own (bowls, wild-card games): shown as a list. */
  loose: Game[];
  pos: Map<string, { col: number; y: number }>;
  rows: number;
  cols: number;
  firstRound: number;
}

export function bracketShape(all: Game[], contest: ContestId): BracketShape {
  const games = all.filter((g) => g.contest === contest).sort(bySort);
  const map: GameMap = Object.fromEntries(games.map((g) => [g.id, g]));
  const fed = new Set(games.flatMap((g) => [g.a.from, g.b.from]).filter((f): f is string => !!f && !!map[f]));
  const feedsOf = (g: Game) => [g.a.from, g.b.from].filter((f): f is string => !!f && !!map[f]).map((f) => map[f]);
  const connected = games.filter((g) => fed.has(g.id) || feedsOf(g).length > 0);
  const loose = games.filter((g) => !connected.includes(g));
  const firstRound = Math.min(...connected.map((g) => g.round));
  const pos = new Map<string, { col: number; y: number }>();
  let rows = 0;
  const visit = (g: Game): number => {
    const kids = feedsOf(g);
    const ys = kids.map(visit);
    const y = ys.length ? (ys[0] + ys[ys.length - 1]) / 2 : rows++;
    pos.set(g.id, { col: g.round - firstRound, y });
    return y;
  };
  connected.filter((g) => !fed.has(g.id)).forEach(visit);
  const cols = connected.length ? Math.max(...connected.map((g) => g.round)) - firstRound + 1 : 0;
  return { connected, loose, pos, rows, cols, firstRound };
}

/** "8/9 winner" or "Peach winner", for a side that isn't decided yet. */
function waitingLabel(s: Side, map: GameMap): string {
  const f = s.from ? map[s.from] : undefined;
  if (!f) return 'TBD';
  const sa = sideSeed(f.a, map);
  const sb = sideSeed(f.b, map);
  if (f.a.team && f.b.team && sa && sb) return `${sa}/${sb} winner`;
  return `${f.name.replace(/ Bowl$/, '')} winner`;
}

/** The team someone has coming through on this side: decided, or their own pick for the game before. */
export function projectedSide(s: Side, map: GameMap, picks: Record<string, PickView | undefined>): { team: string | null; projected: boolean } {
  const known = sideTeam(s, map);
  if (known || !s.from || !map[s.from]) return { team: known, projected: false };
  const p = picks[s.from];
  if (!p || isHidden(p)) return { team: null, projected: true };
  const t = p.swapTeam ?? p.team;
  return {
    team: gameOptions(map[s.from], map).includes(t) ? t : null,
    projected: true,
  };
}

// ---------- the full bracket ----------

const W = 164;
const H = 120;
const GAP_X = 26;
const ROW = H + 14;

export function Bracket({ contest, player }: { contest: ContestId; player: string | null }) {
  const { games, board } = useBoard();
  const shape = bracketShape(games, contest);
  if (!shape.connected.length) return null;
  const picks = (player && board?.picks[player]) || {};
  const width = shape.cols * W + (shape.cols - 1) * GAP_X;
  const height = shape.rows * ROW;
  const at = (id: string) => {
    const p = shape.pos.get(id)!;
    return { x: p.col * (W + GAP_X), y: p.y * ROW };
  };

  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground text-right text-xs sm:hidden">Swipe to see the whole bracket →</p>
      <div className="bg-card shadow-card -mx-4 overflow-x-auto border-y sm:mx-0 sm:rounded-xl sm:border">
        <div className="p-4" style={{ width: width + 32 }}>
          <div className="mb-2 flex" style={{ gap: GAP_X }}>
            {Array.from({ length: shape.cols }, (_, i) => (
              <div key={i} className="text-muted-foreground text-xs font-semibold tracking-wide uppercase" style={{ width: W }}>
                {roundName(contest, shape.firstRound + i)}
              </div>
            ))}
          </div>
          <div className="relative" style={{ width, height }}>
            <svg className="text-border absolute inset-0" width={width} height={height} aria-hidden>
              {shape.connected.flatMap((g) =>
                [g.a.from, g.b.from]
                  .filter((f): f is string => !!f && shape.pos.has(f))
                  .map((f) => {
                    const from = at(f);
                    const to = at(g.id);
                    const x1 = from.x + W;
                    const y1 = from.y + H / 2;
                    const x2 = to.x;
                    const y2 = to.y + H / 2;
                    const xm = x1 + GAP_X / 2;
                    return <path key={`${f}-${g.id}`} d={`M${x1} ${y1} H${xm} V${y2} H${x2}`} fill="none" stroke="currentColor" strokeWidth={2} />;
                  }),
              )}
            </svg>
            {shape.connected.map((g) => {
              const { x, y } = at(g.id);
              return (
                <div key={g.id} className="absolute" style={{ left: x, top: y, width: W, height: H }}>
                  <GameBox game={g} picks={picks} showPick={!!player} />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/** One game: its name and status, both teams with seeds and scores, and the pick under them. */
export function GameBox({
  game,
  picks,
  showPick,
  className,
}: {
  game: Game;
  /** The whole bracket of whoever's picks are shown, so undecided spots can show who they have there. */
  picks: Record<string, PickView>;
  showPick: boolean;
  className?: string;
}) {
  const { teams, gameMap } = useBoard();
  const final = game.status === 'final';
  const rows = (['a', 'b'] as const).map((k) => {
    const side = game[k];
    const known = sideTeam(side, gameMap);
    const team = known ?? (showPick ? projectedSide(side, gameMap, picks).team : null);
    const score = k === 'a' ? game.aScore : game.bScore;
    const other = k === 'a' ? game.bScore : game.aScore;
    return {
      k,
      team,
      seed: known ? sideSeed(side, gameMap) : null,
      projected: !known && !!team,
      score,
      won: final && score != null && other != null && score > other,
      waiting: team ? null : waitingLabel(side, gameMap),
    };
  });
  const pick = picks[game.id];
  const s = pick && !isHidden(pick) ? scorePick(game, pick, gameMap) : null;
  const picked = s?.team;

  return (
    <div className={cn('bg-background flex h-full flex-col overflow-hidden rounded-lg border text-sm', className)}>
      <div className="text-muted-foreground flex items-center justify-between gap-2 px-2 pt-1.5 text-[11px] leading-tight">
        <span className="flex min-w-0 items-center gap-1">
          <BowlLogo name={game.name} className="size-4 rounded-sm p-px" />
          <span className="truncate font-medium">{game.name === roundName(game.contest, game.round) ? '' : game.name}</span>
        </span>
        <StatusLine game={game} short className="shrink-0" />
      </div>
      {rows.map((r) => {
        const t = r.team ? teams[r.team] : null;
        // The shown pick is filled in its team's colors; every other team gets a stripe of its color.
        const isPick = !!t && r.team === picked;
        return (
          <div
            key={r.k}
            className={cn('relative flex h-[30px] items-center gap-1.5 px-2', final && !r.won && 'opacity-55')}
            style={isPick ? teamColors(t) : undefined}
          >
            {t && !isPick && (
              <span
                className={cn('absolute inset-y-1 left-0 w-[3px] rounded-r-full', r.projected && 'opacity-50')}
                style={{ backgroundColor: teamColors(t).backgroundColor }}
                aria-hidden
              />
            )}
            <span className={cn('w-4 text-right text-[11px] tabular-nums', !isPick && 'text-muted-foreground')}>{r.seed ?? ''}</span>
            {t && isPick ? (
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-white p-px">
                <TeamLogo team={t} light className="size-full" />
              </span>
            ) : t ? (
              <TeamLogo team={t} className={cn('size-5', r.projected && 'opacity-50')} />
            ) : (
              <span className="size-5" />
            )}
            <span
              className={cn(
                'min-w-0 flex-1 truncate',
                (r.won || isPick) && 'font-bold',
                (!t || r.projected) && 'italic',
                (!t || r.projected) && !isPick && 'text-muted-foreground',
                !t && 'text-xs',
              )}
            >
              {t ? t.name : r.waiting}
            </span>
            {r.score != null && game.status !== 'scheduled' && <span className={cn('tabular-nums', r.won && 'font-bold')}>{r.score}</span>}
          </div>
        );
      })}
      {showPick && (
        <div className="mt-auto flex min-h-[26px] items-center gap-1 border-t px-2 text-xs">
          <PickLine game={game} pick={pick} />
        </div>
      )}
    </div>
  );
}

/** What someone picked here and what it's earned (or could). */
export function PickLine({ game, pick }: { game: Game; pick: PickView | undefined }) {
  const { teams, gameMap } = useBoard();
  if (!pick) return <span className="text-muted-foreground">No pick</span>;
  if (isHidden(pick)) return <HiddenPick />;
  const s = scorePick(game, pick, gameMap);
  const team = teams[s.team];
  const holder = s.holder && s.holder !== s.team ? teams[s.holder] : null;
  const margin = !s.late && !s.swapped && pick.margin ? ` by ${pick.margin}` : '';
  return (
    <>
      <TeamLogo team={team} className="size-4" />
      <span className="min-w-0 flex-1 truncate">
        {holder ? (
          <>
            <s className="text-muted-foreground">{team?.abbr}</s> → {holder.abbr} has the belt
          </>
        ) : (
          <>
            {team?.abbr}
            {margin}
            {s.swapped || s.late ? <span className="text-muted-foreground"> · safety</span> : null}
          </>
        )}
        {s.done && <span className="text-muted-foreground"> · {scoreLabel(s)}</span>}
      </span>
      <PointsBadge score={s} />
    </>
  );
}

// ---------- the mini bracket ----------

const MW = 60;
const MH = 34;
const MGAP = 12;
const MROW = MH + 6;

/** Your bracket in small: each game with the teams you have in it, and your winner filled in. */
export function MiniBracket({ contest, current }: { contest: ContestId; current: string | null }) {
  const { games, gameMap, mine, teams } = useBoard();
  const shape = bracketShape(games, contest);
  const loose = shape.loose;
  const width = shape.cols * MW + (shape.cols - 1) * MGAP;
  const height = shape.rows * MROW;
  const at = (id: string) => {
    const p = shape.pos.get(id)!;
    return { x: p.col * (MW + MGAP), y: p.y * MROW };
  };
  const chosen = (g: Game) => {
    const p = mine[g.id];
    return p ? (p.swapTeam ?? p.team) : null;
  };

  return (
    <div className="flex flex-col items-center gap-3" aria-hidden>
      {loose.length > 0 && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {loose.map((g) => {
            const pick = chosen(g);
            return (
              <span
                key={g.id}
                className={cn(
                  'bg-card relative flex size-10 items-center justify-center rounded-full border-2 transition-transform',
                  !pick && 'border-dashed',
                  g.id === current && 'ring-brand-accent scale-110 ring-3',
                )}
                style={pick && teams[pick] ? { borderColor: teamColors(teams[pick]).backgroundColor } : undefined}
              >
                {bowlLogo(g.name) ? (
                  <img src={bowlLogo(g.name)!} alt="" className="size-7 rounded-full bg-white object-contain p-0.5" />
                ) : pick ? (
                  <TeamLogo team={teams[pick]} className="size-6" />
                ) : (
                  <span className="text-muted-foreground text-xs">?</span>
                )}
                {pick && bowlLogo(g.name) && (
                  <span className="bg-card absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full border">
                    <TeamLogo team={teams[pick]} className="size-3.5" />
                  </span>
                )}
              </span>
            );
          })}
        </div>
      )}
      {shape.connected.length > 0 && (
        <div className="relative" style={{ width, height }}>
          <svg className="text-border absolute inset-0" width={width} height={height}>
            {shape.connected.flatMap((g) =>
              [g.a.from, g.b.from]
                .filter((f): f is string => !!f && shape.pos.has(f))
                .map((f) => {
                  const from = at(f);
                  const to = at(g.id);
                  const x1 = from.x + MW;
                  const y1 = from.y + MH / 2;
                  const xm = x1 + MGAP / 2;
                  return <path key={`${f}-${g.id}`} d={`M${x1} ${y1} H${xm} V${to.y + MH / 2} H${to.x}`} fill="none" stroke="currentColor" strokeWidth={1.5} />;
                }),
            )}
          </svg>
          {shape.connected.map((g) => {
            const { x, y } = at(g.id);
            const pick = chosen(g);
            return (
              <div
                key={g.id}
                className={cn(
                  'bg-card absolute flex flex-col overflow-hidden rounded-md border text-[10px] leading-none font-semibold',
                  g.id === current && 'ring-brand-accent z-10 scale-110 ring-3 transition-transform',
                )}
                style={{ left: x, top: y, width: MW, height: MH }}
              >
                {(['a', 'b'] as const).map((k) => {
                  const side = projectedSide(g[k], gameMap, mine);
                  const t = side.team ? teams[side.team] : null;
                  const isPick = !!t && side.team === pick;
                  return (
                    <Fragment key={k}>
                      <span
                        className={cn('flex flex-1 items-center gap-1 truncate px-1', side.projected && 'italic', !t && 'text-muted-foreground')}
                        style={isPick ? teamColors(t) : undefined}
                      >
                        {t ? t.abbr : '—'}
                      </span>
                    </Fragment>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
