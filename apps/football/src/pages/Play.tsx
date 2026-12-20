/**
 * Making picks, one game at a time: a small bracket at the top shows where you are,
 * then the two teams, then how much they win by.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, Card, CardContent, cn, Container, Sherryl } from '@webecke/ui';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, LoaderCircle, LogIn, Minus, Plus, Trophy, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CHAMPIONS, CONTESTS, MAX_MARGIN, MIN_MARGIN, multOf, roundName } from '../../shared/contests';
import { hasStarted, holderOf, lockAt, POINTS, sideSeed } from '../../shared/scoring';
import type { ContestId, Game, Team } from '../../shared/types';
import { MiniBracket, projectedSide } from '../components/Bracket';
import { BowlLogo, roundMultText, StatusLine, TeamLogo } from '../components/bits';
import { marginWords, useBoard } from '../data';
import { Link, navigate } from '../router';

const bySort = (x: Game, y: Game) => x.round - y.round || x.sort - y.sort || x.kickoff.localeCompare(y.kickoff);
const QUICK = [3, 7, 10, 14, 21, 28];

export function Play({ contest }: { contest: ContestId }) {
  const { user, loading } = useUser();
  const { games, mine, now, board } = useBoard();
  const info = CONTESTS[contest];
  const open = useMemo(() => games.filter((g) => g.contest === contest && !hasStarted(g, now())).sort(bySort), [games, contest, now]);
  const [index, setIndex] = useState<number | null>(null);
  const [direction, setDirection] = useState<'fwd' | 'back'>('fwd');
  const [done, setDone] = useState(false);

  // Start at the first game you haven't picked.
  useEffect(() => {
    if (index === null && board) {
      const first = open.findIndex((g) => !mine[g.id]);
      setIndex(first === -1 ? 0 : first);
    }
  }, [index, board, open, mine]);

  if (loading || !board || index === null) return <Loading />;

  if (!user) {
    return (
      <Shell contest={contest}>
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
            <Sherryl pose="waving" />
            <p className="text-lg font-semibold">Sign in to make your picks.</p>
            <p className="text-muted-foreground">Anyone can watch; you need an account to play.</p>
            <Button onClick={() => (window.location.href = `/_webecke/login?return=${encodeURIComponent(location.pathname)}`)}>
              <LogIn /> Sign in
            </Button>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  if (!open.length || done) {
    const all = games.filter((g) => g.contest === contest);
    return (
      <Shell contest={contest}>
        <MiniBracket contest={contest} current={null} />
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-8 text-center">
            {open.length ? <Sherryl pose="celebrating" /> : <Sherryl pose="sleeping" />}
            <p className="text-lg font-semibold">
              {open.length ? 'You’re all set!' : all.length ? 'Nothing left to pick right now.' : (info.waiting ?? 'No games yet.')}
            </p>
            {open.length > 0 && <p className="text-muted-foreground">You can change picks until each game kicks off.</p>}
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
              <Button onClick={() => navigate(`/c/${contest}`)}>See the {info.kind === 'bracket' ? 'bracket' : 'games'}</Button>
              {open.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setDone(false);
                    setDirection('back');
                    setIndex(0);
                  }}
                >
                  Look over my picks
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </Shell>
    );
  }

  const i = Math.min(index, open.length - 1);
  const game = open[i];
  const go = (to: number) => {
    setDirection(to < i ? 'back' : 'fwd');
    if (to >= open.length) setDone(true);
    else setIndex(Math.max(0, to));
  };

  return (
    <Shell contest={contest}>
      <MiniBracket contest={contest} current={game.id} />
      <div className="text-muted-foreground flex items-center justify-between text-sm">
        <Button variant="ghost" className="-ml-3" disabled={i === 0} onClick={() => go(i - 1)}>
          <ChevronLeft /> Back
        </Button>
        <span className="tabular-nums">
          Game {i + 1} of {open.length}
        </span>
        <Button variant="ghost" className="-mr-3" onClick={() => go(i + 1)}>
          Skip <ChevronRight />
        </Button>
      </div>
      <PickCard key={game.id} game={game} className={direction === 'fwd' ? 'slide-in' : 'slide-in-back'} onSaved={() => go(i + 1)} />
    </Shell>
  );
}

function Shell({ contest, children }: { contest: ContestId; children: React.ReactNode }) {
  return (
    <Container className="flex flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Link href={`/c/${contest}`} aria-label="Back to the contest" className="hover:bg-accent -ml-2 flex size-11 items-center justify-center rounded-md">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="text-2xl font-bold">{CONTESTS[contest].name}</h2>
      </div>
      {children}
    </Container>
  );
}

function Loading() {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-2 py-16">
      <LoaderCircle className="size-5 animate-spin" /> Loading…
    </p>
  );
}

function PickCard({ game, className, onSaved }: { game: Game; className?: string; onSaved: () => void }) {
  const { gameMap, mine, teams, savePick, undoSwap, now } = useBoard();
  const existing = mine[game.id];
  const lock = lockAt(game, gameMap);
  const late = now() >= lock;
  const originalOnTime = existing && Date.parse(existing.pickedAt) < lock;
  const current = existing ? (existing.swapTeam ?? existing.team) : null;
  const [team, setTeam] = useState<string | null>(current);
  const [margin, setMargin] = useState<number>(existing?.margin ?? 7);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mult = multOf(game.contest, game.round);

  const sides = (['a', 'b'] as const).map((k) => {
    const p = projectedSide(game[k], gameMap, mine);
    return { k, ...p, seed: p.projected ? null : sideSeed(game[k], gameMap), info: p.team ? teams[p.team] : null };
  });
  const missing = sides.find((s) => !s.team);
  const holder = existing && originalOnTime ? holderOf(game, existing.team, gameMap) : null;
  const beltTeam = holder && holder !== existing?.team ? teams[holder] : null;

  async function save() {
    if (!team) return;
    setError(null);
    setSaving(true);
    try {
      await savePick(game.id, team, late ? null : margin);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function undo() {
    setSaving(true);
    try {
      await undoSwap(game.id);
      setTeam(existing!.team);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const unchanged = existing && team === current && (late || existing.margin === margin);

  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="bg-primary text-primary-foreground yard-lines flex items-center justify-between gap-2 px-4 py-2 text-sm">
        <span className="font-semibold">
          {CONTESTS[game.contest].kind === 'bracket' ? roundName(game.contest, game.round) : CONTESTS[game.contest].name}
          {roundMultText(game) && (
            <span className="bg-brand-accent text-brand-accent-foreground ml-2 rounded-full px-2 py-0.5 text-xs font-bold">{roundMultText(game)}</span>
          )}
        </span>
        <StatusLine game={game} className="text-xs opacity-90" />
      </div>
      <CardContent className="flex flex-col gap-5 pt-4">
        {game.name !== roundName(game.contest, game.round) && (
          <div className="-mb-2 flex flex-col items-center gap-2">
            <BowlLogo name={game.name} className="size-20 rounded-xl p-1.5" />
            <p className="text-center text-lg font-semibold">{game.name}</p>
          </div>
        )}

        {late && (
          <Alert>
            <AlertDescription>
              {beltTeam ? (
                <>
                  <strong>{teams[existing!.team]?.name} is out.</strong> {beltTeam.name} carries your belt: {POINTS.belt * mult} points if they win. Or swap to
                  the other team for a safety ({POINTS.safety * mult}).
                </>
              ) : existing && originalOnTime && !existing.swapTeam ? (
                <>Games above this one have kicked off. Your pick stands; changing it now makes it a safety ({POINTS.safety * mult} points).</>
              ) : existing?.swapTeam ? (
                <>You swapped, so this pick is a safety ({POINTS.safety * mult} points if it wins).</>
              ) : (
                <>Games above this one have kicked off, so a pick here is a safety: {POINTS.safety * mult} points if it wins.</>
              )}
            </AlertDescription>
          </Alert>
        )}

        <div className="relative grid grid-cols-2 gap-3" role="radiogroup" aria-label="Who wins?">
          {sides.map((s) =>
            s.info ? (
              <TeamButton key={s.k} team={s.info} seed={s.seed} projected={s.projected} selected={team === s.team} onSelect={() => setTeam(s.team)} />
            ) : (
              <div
                key={s.k}
                className="text-muted-foreground flex min-h-40 flex-col items-center justify-center rounded-xl border-2 border-dashed p-3 text-center text-sm"
              >
                Pick the game before this one first.
              </div>
            ),
          )}
          <span className="bg-background text-muted-foreground absolute top-1/2 left-1/2 flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-xs font-bold">
            VS
          </span>
        </div>

        {!late && !missing && (
          <div className="flex flex-col items-center gap-3">
            <p className="font-semibold">{team ? `${teams[team]?.name} wins by…` : 'Who wins? Then by how much.'}</p>
            <div className="flex items-center gap-4">
              <Button variant="outline" size="icon" aria-label="Fewer points" onClick={() => setMargin((m) => Math.max(MIN_MARGIN, m - 1))}>
                <Minus />
              </Button>
              <span key={margin} className="pop w-20 text-center text-5xl font-bold tabular-nums">
                {margin}
              </span>
              <Button variant="outline" size="icon" aria-label="More points" onClick={() => setMargin((m) => Math.min(MAX_MARGIN, m + 1))}>
                <Plus />
              </Button>
            </div>
            <p className="text-muted-foreground text-sm">{marginWords(margin)}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setMargin(q)}
                  className={cn(
                    'h-11 min-w-11 rounded-full border px-3 font-semibold tabular-nums',
                    margin === q ? 'bg-primary text-primary-foreground border-primary' : 'bg-card hover:bg-accent',
                  )}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <div className="flex flex-col gap-2">
          <Button size="lg" className="h-12 w-full text-base" disabled={!team || saving} onClick={unchanged ? onSaved : save}>
            {saving ? <LoaderCircle className="animate-spin" /> : <Check />}
            {unchanged ? 'Keep it, next game' : existing ? 'Update my pick' : 'Lock it in'}
          </Button>
          {existing?.swapTeam && (
            <Button variant="ghost" onClick={undo} disabled={saving}>
              <Undo2 /> Undo the swap, back to {teams[existing.team]?.name}
            </Button>
          )}
        </div>

        {!late && (
          <p className="text-muted-foreground text-center text-xs">
            Right winner {POINTS.touchdown * mult} · margin within 7 +{POINTS.extraPoint * mult}, within 3 +{POINTS.twoPoint * mult} · wrong winner but margin
            within 7: {POINTS.fieldGoal * mult}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function TeamButton({
  team,
  seed,
  projected,
  selected,
  onSelect,
}: {
  team: Team;
  seed: number | null;
  projected: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        'bg-card relative flex min-h-40 flex-col items-center gap-2 overflow-hidden rounded-xl border-2 px-2 pt-5 pb-3 text-center transition-all active:scale-[0.97]',
        selected ? 'border-primary bg-highlight/40 shadow-lifted' : 'hover:border-input',
      )}
    >
      <span className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: `#${team.color}` }} aria-hidden />
      {selected && (
        <span className="bg-primary text-primary-foreground pop absolute top-3 right-2 flex size-6 items-center justify-center rounded-full">
          <Check className="size-4" />
        </span>
      )}
      <TeamLogo team={team} className="size-16" />
      <span className="flex flex-col leading-tight">
        <span className="text-base font-bold">
          {seed != null && <span className="text-muted-foreground mr-1 text-sm font-semibold">{seed}</span>}
          {team.name}
        </span>
        <span className="text-muted-foreground text-xs">{projected ? 'your pick to get here' : team.nickname}</span>
      </span>
      {(team.record || team.conference) && <span className="text-muted-foreground text-xs">{[team.record, team.conference].filter(Boolean).join(' · ')}</span>}
      {CHAMPIONS[team.id] && (
        <span className="bg-brand-accent text-brand-accent-foreground inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
          <Trophy className="size-3.5" aria-hidden />
          {CHAMPIONS[team.id]} champs
        </span>
      )}
    </button>
  );
}
