/**
 * Dash Race on the phones (shared/quest/minigames/dash.ts): Dungeon Dash's own rules
 * (shared/dash.ts) and board (src/games/dash/Board.tsx), from the race's seed. Going down
 * takes no pick. Moves: the pad (on touch, not release), a tap on the board, the arrow keys
 * or WASD, and Space to wait.
 */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { act, score, type Dir } from '../../../../shared/dash';
import { dashDown, dashRaceRun } from '../../../../shared/quest/minigames/dash';
import { keyDirection, useKeys } from '../../arcade/Arcade';
import { Board } from '../../dash/Board';
import { haptic } from '../../waddle/haptics';
import { scoreRaceScreens, type ScoreRunProps } from '../kits/race';
import { RunHud } from './hud';

function Run({ seed, playing, onScore, onOut }: ScoreRunProps) {
  const [run, setRun] = useState(() => ({ seed, state: dashRaceRun(seed) }));
  const [facing, setFacing] = useState<1 | -1>(1);
  if (run.seed !== seed) setRun({ seed, state: dashRaceRun(seed) });
  const state = run.state;

  function move(action: Dir | 'wait') {
    if (!playing || state.phase !== 'play') return;
    if (action === 1) setFacing(1);
    if (action === 3) setFacing(-1);
    let next = act(state, action);
    if (next.events.some((e) => e.type === 'hurt')) haptic(next.phase === 'dead' ? 'buzz' : 'tick');
    if (next.phase === 'boon') next = dashDown(next, seed);
    setRun({ seed, state: next });
    onScore(score(next));
    if (next.phase === 'dead') onOut();
  }

  useKeys((e) => {
    if (!playing) return;
    const dir = keyDirection(e.key);
    if (dir !== null) {
      e.preventDefault();
      move(dir);
    } else if (e.key === ' ' || e.key === '.') {
      e.preventDefault();
      move('wait');
    }
  });

  return (
    <div className="mx-auto flex flex-col gap-2" style={{ width: 'min(100%, calc((100svh - 22rem) * 7 / 9))' }}>
      <div className="aspect-[7/9] w-full">
        <Board state={state} facing={facing} onMove={move} />
      </div>
      <RunHud inline hearts={state.player.hp} max={state.player.maxHp} detail={`Floor ${state.depth}`} />
      <Pad onMove={move} disabled={!playing || state.phase !== 'play'} />
    </div>
  );
}

/** The arrows, with Wait in the middle: each moves the moment it's touched. */
function Pad({ onMove, disabled }: { onMove: (a: Dir | 'wait') => void; disabled: boolean }) {
  const button = (action: Dir | 'wait', label: string, icon: ReactNode) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        e.preventDefault();
        onMove(action);
      }}
      onKeyDown={(e) => {
        // The page's keys move already; Enter or Space on a focused arrow presses it.
        if (e.key === 'Enter') {
          e.preventDefault();
          onMove(action);
        }
      }}
      className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex h-12 touch-none items-center justify-center rounded-xl border disabled:opacity-50 focus-visible:ring-2 focus-visible:outline-none"
    >
      {icon}
    </button>
  );
  return (
    <div className="grid w-full touch-none grid-cols-5 gap-2 select-none" role="group" aria-label="Move">
      {button(3, 'Left', <ArrowLeft className="size-6" />)}
      {button(0, 'Up', <ArrowUp className="size-6" />)}
      {button('wait', 'Wait a turn', <Hourglass className="size-5" />)}
      {button(2, 'Down', <ArrowDown className="size-6" />)}
      {button(1, 'Right', <ArrowRight className="size-6" />)}
    </div>
  );
}

export default scoreRaceScreens({ Run });
