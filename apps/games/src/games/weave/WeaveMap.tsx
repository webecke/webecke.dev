/**
 * Spellweave's map (/weave): a winding path up through chapters, one stop a level,
 * from the bottom. Won levels show their stars; the next one waits with a candle over it;
 * the rest are locked until you get there. Tap a level to see its goals, and Play.
 * The map shows the levels so far, plus locked ones ahead; more keep coming.
 *
 * On a phone the chosen level's card sits at the bottom of the screen; on a wider screen
 * it sits beside the map, with how to play. Under the map, the top of the leaderboard.
 */
import { Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, Lock, Play, Star } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { PER_CHAPTER, chapterAt, chapterOf, levelAt, levelsListed } from '../../../shared/weave-levels';
import { levelGoals } from '../../../shared/weave';
import { Link, navigate } from '../../router';
import { LeaderboardSection } from '../../components/Leaderboard';
import { GoalChip, Stars, WeaveHowTo, levelSentence } from './parts';
import { WEAVE_SIGN_IN, WeaveBoardList } from './WeaveLeaderboard';
import { bestOn, isOpen, loadProgress, nextLevel, starsOn, takeJustOpened, totalStars, type Progress } from './progress';

// The map's drawing, in its own units: 360 wide, levels STEP apart, a chapter's banner
// HEAD tall between chapters. It scales to the page's width.
const W = 360;
const STEP = 78;
const HEAD = 100;
const FIRST = 70;
const BAND = PER_CHAPTER * STEP + HEAD;

/** How tall the map is for `listed` levels. */
function mapHeight(listed: number): number {
  return Math.ceil(listed / PER_CHAPTER) * BAND + 30;
}

/** Where level n sits, from the top left. */
function spot(n: number, h: number): { x: number; y: number } {
  const k = n - 1;
  const fromBottom = FIRST + k * STEP + chapterOf(n) * HEAD;
  return { x: W / 2 + 108 * Math.sin(k * 0.82), y: h - fromBottom };
}

/** A smooth path through the points (Catmull-Rom, as cubic Béziers). */
function smooth(points: { x: number; y: number }[]): string {
  if (!points.length) return '';
  let d = `M${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += `C${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export function WeaveMap() {
  const [progress] = useState<Progress>(loadProgress);
  const current = nextLevel(progress);
  const listed = levelsListed(current);
  const chapters = Math.ceil(listed / PER_CHAPTER);
  const H = mapHeight(listed);
  const [just] = useState(takeJustOpened);
  const [picked, setPicked] = useState(current);
  const nodes = useRef(new Map<number, HTMLButtonElement>());
  const shown = useMemo(() => Array.from({ length: listed }, (_, i) => levelAt(i + 1)!), [listed]);
  const spots = useMemo(() => shown.map((l) => spot(l.n, H)), [shown, H]);
  const reached = Math.max(1, ...shown.filter((l) => isOpen(progress, l.n)).map((l) => l.n));

  // Open with the level to play in the middle of the screen.
  useLayoutEffect(() => {
    const el = nodes.current.get(current);
    if (!el) return;
    const raf = requestAnimationFrame(() => el.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(raf);
  }, [current]);

  const stars = totalStars(progress);
  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-3 pb-[calc(11rem+env(safe-area-inset-bottom))] sm:py-6 md:pb-8">
      <div className="flex items-center gap-2">
        <Link href="/" aria-label="All games" className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">Spellweave</h2>
        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold" aria-label={`${stars} stars`}>
          <Star className="size-4 fill-[#f2c14e] text-[#b07800]" aria-hidden />
          <span className="tabular-nums">{stars}</span>
        </span>
      </div>
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] md:items-start">
        <div className="flex flex-col gap-6">
          <nav aria-label="Levels" className="relative w-full overflow-hidden rounded-3xl shadow-[0_14px_40px_-18px_rgb(0_0_0/0.7)]" style={{ aspectRatio: `${W} / ${H}` }}>
            {Array.from({ length: chapters }, (_, c) => {
              const ch = chapterAt(c * PER_CHAPTER + 1);
              return (
              <div
                key={c}
                className="absolute inset-x-0"
                style={{ top: `${((H - (c + 1) * BAND - (c === chapters - 1 ? 30 : 0)) / H) * 100}%`, height: `${((BAND + (c === chapters - 1 ? 30 : 0)) / H) * 100}%`, background: `radial-gradient(80% 30% at 30% 60%, ${ch.glow}22, transparent 70%), linear-gradient(${ch.ground}, color-mix(in oklab, ${ch.ground} 70%, black))` }}
                aria-hidden
              />
              );
            })}
            <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" aria-hidden>
              <path d={smooth(spots)} fill="none" stroke="rgb(0 0 0 / 0.35)" strokeWidth="22" strokeLinecap="round" />
              <path d={smooth(spots)} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="12" strokeLinecap="round" strokeDasharray="2 14" />
              <path d={smooth(spots.slice(0, reached))} fill="none" stroke="#f2c14e" strokeWidth="6" strokeLinecap="round" strokeDasharray="3 11" opacity="0.9" />
            </svg>
            {Array.from({ length: chapters }, (_, c) => {
              const ch = chapterAt(c * PER_CHAPTER + 1);
              return (
              <div
                key={c}
                className="absolute inset-x-0 flex -translate-y-1/2 justify-center"
                style={{ top: `${((H - (c * BAND + FIRST + (PER_CHAPTER - 1) * STEP + HEAD / 2 + 4)) / H) * 100}%` }}
              >
                <span className="rounded-full border border-white/15 bg-black/35 px-3 py-1 text-sm font-bold text-white shadow backdrop-blur-sm" style={{ color: ch.glow }}>
                  {c + 1}. {ch.name}
                </span>
              </div>
              );
            })}
            {shown.map((level) => {
              const n = level.n;
              const open = isOpen(progress, n);
              const won = starsOn(progress, n);
              const glow = chapterAt(n).glow;
              const { x, y } = spots[n - 1]!;
              return (
                <div key={n} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` }}>
                  {n === current && (
                    <span className="weave-marker pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2" aria-hidden>
                      <svg viewBox="0 0 24 32" className="h-8 w-6">
                        <path d="M12 2C16 9 20 13 20 19A8 8 0 0 1 4 19C4 13 8 9 12 2Z" fill="#ffb15c" stroke="#7a3b00" strokeWidth="1.5" />
                        <path d="M12 12C14 16 15 18 15 20A3 3 0 0 1 9 20C9 18 10 16 12 12Z" fill="#fff4c2" />
                      </svg>
                    </span>
                  )}
                  <button
                    ref={(el) => {
                      if (el) nodes.current.set(n, el);
                      else nodes.current.delete(n);
                    }}
                    type="button"
                    disabled={!open}
                    onClick={() => (picked === n ? navigate(`/weave/${n}`) : setPicked(n))}
                    onDoubleClick={() => navigate(`/weave/${n}`)}
                    aria-label={`Level ${n}${open ? (won ? `, ${won} of 3 stars` : ', not won yet') : ', locked'}`}
                    aria-pressed={picked === n}
                    className={cn(
                      'focus-visible:ring-ring relative flex items-center justify-center rounded-full border-[3px] font-extrabold tabular-nums transition-transform focus-visible:ring-4 focus-visible:outline-none',
                      n === current ? 'size-16 text-xl' : 'size-12 text-base',
                      open ? 'cursor-pointer text-[#1a1206] hover:scale-110 active:scale-95' : 'cursor-not-allowed border-white/20 bg-black/40 text-white/50',
                      picked === n && 'scale-110 ring-4 ring-white/80',
                      n === just && 'weave-node-new',
                      n === current && 'weave-node-current',
                    )}
                    style={open ? ({ background: `radial-gradient(circle at 35% 30%, #fff8dd, ${glow} 70%)`, borderColor: '#fff4c2', '--glow': glow } as CSSProperties) : undefined}
                  >
                    {open ? n : <Lock className="size-4" aria-hidden />}
                  </button>
                  {won > 0 && <Stars earned={won} size="size-3.5" className="absolute top-full left-1/2 mt-0.5 -translate-x-1/2 drop-shadow" />}
                </div>
              );
            })}
          </nav>
          <p className="text-muted-foreground text-sm">Win a level to open the next. There’s no last level: {listed + 1}, {listed + 2}, {listed + 3} and more keep coming.</p>
          <LeaderboardSection title="Leaderboard" href="/weave/leaderboard" linkLabel="See all" signIn={WEAVE_SIGN_IN}>
            <WeaveBoardList board="level" limit={5} />
          </LeaderboardSection>
        </div>
        <div className="hidden flex-col gap-6 md:sticky md:top-6 md:flex">
          <LevelCard n={picked} progress={progress} />
          <section className="flex flex-col gap-2" aria-label="How to play">
            <h3 className="text-lg font-bold">How to play</h3>
            <WeaveHowTo />
          </section>
        </div>
      </div>
      <div className="bg-background/95 fixed inset-x-0 bottom-0 z-30 border-t px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <div className="mx-auto max-w-xl">
          <LevelCard n={picked} progress={progress} compact />
        </div>
      </div>
    </Container>
  );
}

/** The chosen level: its chapter, goals, moves, your stars, and Play. */
function LevelCard({ n, progress, compact }: { n: number; progress: Progress; compact?: boolean }) {
  const level = levelAt(n)!;
  const won = starsOn(progress, n);
  const best = bestOn(progress, n);
  const goals = levelGoals(level);
  return (
    <section className={cn('flex flex-col', compact ? 'gap-2' : 'bg-card gap-3 rounded-2xl border p-4 shadow-sm')} aria-label={`Level ${n}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground truncate text-xs font-semibold tracking-wide uppercase">{chapterAt(n).name}</p>
          <h3 className="flex items-center gap-2 text-lg leading-tight font-bold">
            Level {n}
            {won > 0 && <Stars earned={won} />}
          </h3>
        </div>
        <Button size={compact ? 'default' : 'lg'} onClick={() => navigate(`/weave/${n}`)}>
          <Play className="fill-current" /> {won ? 'Play again' : 'Play'}
        </Button>
      </div>
      <p className="sr-only">{levelSentence(level)}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-hidden>
        {goals.map((g, i) => (
          <GoalChip key={i} goal={g} left={g.kind === 'score' ? g.target : g.count} compact={compact} />
        ))}
        <span className="text-muted-foreground ml-auto text-sm">
          <span className="text-foreground font-semibold tabular-nums">{level.moves}</span> moves
        </span>
      </div>
      {!compact && <p className="text-muted-foreground text-sm">{best > 0 ? `Your best: ${best.toLocaleString()}` : levelSentence(level)}</p>}
    </section>
  );
}
