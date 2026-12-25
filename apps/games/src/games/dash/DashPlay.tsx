/**
 * Dungeon Dash's page: the dungeon floor, the arrow pad, and the run's end. The rules
 * are in shared/dash.ts; this draws them and passes your moves in.
 *
 * Moves: arrow keys, WASD or hjkl (space waits), the pad under the board, or a tap on the
 * board, which steps toward where you tapped.
 */
import { cn } from '@webecke/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { newSeed } from '../../../shared/arcade';
import { BOONS, KINDS, act, choose, leechEvery, newRun, score, type BoonId, type Dir } from '../../../shared/dash';
import { Fit } from '../../components/PlayFrame';
import { ArcadePage, BoonPick, RunOver, RunStatus, finishRun, keyDirection, useKeys, type FinishedRun } from '../arcade/Arcade';
import { loadBest } from '../arcade/storage';
import { haptic } from '../waddle/haptics';
import { Board } from './Board';
import { trackPlay } from '../../plays';

export function DashPlay() {
  const [state, setState] = useState(() => newRun(newSeed()));
  const [facing, setFacing] = useState<1 | -1>(1);
  const [over, setOver] = useState<{ run: FinishedRun; newBest: boolean } | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [best, setBest] = useState(() => loadBest('dash'));
  const started = useRef<number | null>(null);

  function move(action: Dir | 'wait') {
    if (state.phase !== 'play') return;
    // The first move starts the run (and the go); again() sets it back.
    if (started.current === null) {
      started.current = Date.now();
      trackPlay('dash');
    }
    if (action === 1) setFacing(1);
    if (action === 3) setFacing(-1);
    const next = act(state, action);
    if (next.events.some((e) => e.type === 'hurt')) haptic(next.phase === 'dead' ? 'buzz' : 'tick');
    setState(next);
  }

  // The run's over: keep it, queue it for the leaderboards, and show how it went.
  useEffect(() => {
    if (state.phase !== 'dead' || over) return;
    const run = { score: score(state), reached: state.depth, seconds: (Date.now() - (started.current ?? Date.now())) / 1000 };
    const newBest = finishRun('dash', run);
    setOver({ run, newBest });
    setBest(loadBest('dash'));
    setRefresh((n) => n + 1);
  }, [state, over]);

  function again() {
    started.current = null;
    setOver(null);
    setFacing(1);
    setState(newRun(newSeed()));
  }

  useKeys((e) => {
    // At the end of a run, the focused Play again button takes Enter.
    if (over || state.phase !== 'play') return;
    const dir = keyDirection(e.key);
    if (dir !== null) {
      e.preventDefault();
      move(dir);
    } else if (e.key === ' ' || e.key === '.') {
      e.preventDefault();
      move('wait');
    }
  });

  const p = state.player;
  const perks = [
    p.atk > 1 && `Sword ${p.atk}`,
    state.thorns > 0 && `Spikes ${state.thorns}`,
    state.greed > 0 && `Gold ×${1 + state.greed * 0.5}`,
    leechEvery(state) !== null && `Heal every ${leechEvery(state)} kills`,
  ].filter(Boolean);

  return (
    <ArcadePage
      game="dash"
      best={best}
      refresh={refresh}
      status={<RunStatus hearts={p.hp} maxHearts={p.maxHp} score={score(state)} detail={`Floor ${state.depth}`} />}
      stage={
        <>
          <Fit ratio={7 / 9} reserve="14rem" minWidth="16rem">
            <Board state={state} facing={facing} onMove={move} />
            {state.phase === 'boon' && <BoonPick title={`Down to floor ${state.depth}. Pick one:`} boons={state.offer.map((id) => ({ id, ...BOONS[id] }))} onPick={(id) => setState(choose(state, id as BoonId))} />}
            {over && <RunOver game="dash" run={over.run} newBest={over.newBest} onAgain={again} />}
          </Fit>
          <p className="text-muted-foreground min-h-5 text-sm">{perks.length ? perks.join(' · ') : state.phase === 'dead' && state.killedBy ? `Done in by a ${KINDS[state.killedBy].name}.` : ' '}</p>
          <Pad onMove={move} disabled={state.phase !== 'play'} />
        </>
      }
      howTo={
        <>
          <p>
            Find the <b>stairs</b> down on every floor. Move with the arrow keys (or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>), the pad, or tap the board. <kbd>Space</kbd> waits a turn.
          </p>
          <p>
            Step into a monster to <b>hit it</b>. Each time you move, every monster moves or hits you. Slimes, ogres and ghosts are slow: they rest (<b>z</b>) every other turn. Ghosts float through walls.
          </p>
          <p>
            Grab <b>gold</b> and <b>potions</b> (+2 hearts). Each time you go down, pick one of three boons.
          </p>
          <p>Score: your gold, plus 100 for each floor.</p>
        </>
      }
    />
  );
}

/** The arrow buttons under the board, with Wait in the middle. */
function Pad({ onMove, disabled }: { onMove: (a: Dir | 'wait') => void; disabled: boolean }) {
  const button = (action: Dir | 'wait', label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={() => onMove(action)}
      className={cn(
        'bg-card shadow-card focus-visible:ring-ring active:bg-muted hover:bg-muted flex h-14 touch-none items-center justify-center rounded-xl border disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none',
      )}
    >
      {icon}
    </button>
  );
  return (
    <div className="mx-auto grid w-full max-w-sm touch-none grid-cols-5 gap-2 select-none" role="group" aria-label="Move">
      {button(3, 'Left', <ArrowLeft className="size-6" />)}
      {button(0, 'Up', <ArrowUp className="size-6" />)}
      {button('wait', 'Wait a turn', <Hourglass className="size-5" />)}
      {button(2, 'Down', <ArrowDown className="size-6" />)}
      {button(1, 'Right', <ArrowRight className="size-6" />)}
    </div>
  );
}
