/**
 * A game on this phone (/tack/play/<board>/<opponent>): against a friend, passing the
 * phone, or against the computer at a level. The game and its score are kept on the
 * phone (storage.ts), so a refresh doesn't lose them. Against the computer you go first
 * in the first game, then you take turns. Each finished game against the computer goes
 * to your records (sent now if you're signed in, or once you sign in).
 */
import { useUser } from '@webecke/sdk/react';
import { Button } from '@webecke/ui';
import { RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Tally } from '../../../shared/tack/online';
import { newGame, other, play, replay, type Game, type Mark, type Variant } from '../../../shared/tack/rules';
import { getRecords, sendResults } from './api';
import { BOARD_NAMES, TackBoard } from './Board';
import { HowToPlay, LEVEL_NAMES, PlayersBar, TackPage, VARIANT_NAMES, tallyText } from './parts';
import { loadLocal, queueResult, saveLocal, type LocalGame, type Opponent } from './storage';
import { useComputer } from './useComputer';

const freshGame = (computer: Mark | null, score: LocalGame['score'] = [0, 0, 0]): LocalGame => ({ id: crypto.randomUUID(), moves: [], computer, score });

export function LocalPlay({ variant, opponent }: { variant: Variant; opponent: Opponent }) {
  const { user } = useUser();
  const level = opponent === 'friend' ? null : opponent;
  const [save, setSave] = useState<LocalGame>(() => loadLocal(variant, opponent) ?? freshGame(level ? 'O' : null));
  const game = useMemo<Game>(() => replay(variant, save.moves) ?? newGame(variant), [variant, save.moves]);
  const think = useComputer();
  const [record, setRecord] = useState<Tally | null>(null);

  const computer = level ? save.computer : null;
  const you: Mark | null = computer ? other(computer) : null;
  const computersTurn = !!computer && game.turn === computer && !game.result;

  function update(next: LocalGame) {
    setSave(next);
    saveLocal(variant, opponent, next);
  }

  /** Sends finished games to the records and shows this level's. */
  function refreshRecord() {
    if (!user || !level) return;
    void sendResults()
      .then(getRecords)
      .then((r) => setRecord(r.computer[variant][level]))
      .catch(() => {});
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(refreshRecord, [user, level, variant]);

  function move(cell: number) {
    const after = play(game, cell);
    if (after === game) return;
    let score = save.score;
    if (after.result) {
      const w = after.result.winner;
      // Against the computer: [you, computer, draws]. Against a friend: [X, O, draws].
      const slot = w === 'draw' ? 2 : computer ? (w === computer ? 1 : 0) : w === 'X' ? 0 : 1;
      score = save.score.map((n, i) => (i === slot ? n + 1 : n)) as LocalGame['score'];
      if (level && computer) {
        queueResult({ id: save.id, variant, level, mark: other(computer), moves: after.moves });
        refreshRecord();
      }
    }
    update({ ...save, moves: after.moves, score });
  }

  // The computer's turn: it thinks in the background, then plays.
  useEffect(() => {
    if (!computersTurn || !level) return;
    let live = true;
    void think(game, level).then((cell) => {
      if (live && cell !== null) move(cell);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [computersTurn, game]);

  function newRound() {
    // Against the computer, whoever went second goes first next.
    update(freshGame(computer ? other(computer) : null, save.score));
  }

  const r = game.result;
  const status = r
    ? r.winner === 'draw'
      ? 'It’s a draw!'
      : computer
        ? r.winner === computer
          ? 'The computer wins'
          : 'You win!'
        : `${r.winner} wins!`
    : computersTurn
      ? 'The computer is thinking…'
      : computer
        ? 'Your turn'
        : `${game.turn}’s turn`;
  const where =
    r || variant === 'classic' || computersTurn ? null : game.active === null ? 'Play in any open board' : `Play in the ${BOARD_NAMES[game.active]} board`;

  const names: Record<Mark, string> = computer ? (computer === 'X' ? { X: 'Computer', O: 'You' } : { X: 'You', O: 'Computer' }) : { X: 'X', O: 'O' };
  const scoreOf = (m: Mark) => (computer ? (m === computer ? save.score[1] : save.score[0]) : m === 'X' ? save.score[0] : save.score[1]);
  const side = (m: Mark) => ({ name: names[m], score: scoreOf(m), person: !!user && m === you, picture: user?.picture });

  return (
    <TackPage title={`${VARIANT_NAMES[variant]} · ${level ? `${LEVEL_NAMES[level]} computer` : 'Two players'}`}>
      {/* The names already say who's who (You, Computer, X, O). */}
      <PlayersBar x={side('X')} o={side('O')} draws={save.score[2]} turn={r ? null : game.turn} />
      <div className="flex min-h-14 flex-col items-center justify-center text-center" aria-live="polite">
        <p className="text-2xl font-bold">{status}</p>
        {where && <p className="text-muted-foreground">{where}</p>}
      </div>
      <TackBoard game={game} canPlay={!computersTurn && !r} onPlay={move} />
      <Button size="lg" className="w-full max-w-sm sm:max-w-[30rem]" variant={r ? 'default' : 'outline'} onClick={newRound}>
        <RotateCcw /> {r ? 'Play again' : 'New game'}
      </Button>
      {level && (
        <p className="text-muted-foreground text-center text-sm">
          {user ? (record ? `Your record on ${LEVEL_NAMES[level].toLowerCase()}: ${tallyText(record)}` : '') : 'Sign in to keep your record. Games you play now count when you do.'}
        </p>
      )}
      <HowToPlay variant={variant} />
    </TackPage>
  );
}
