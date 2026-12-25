/**
 * A game on this phone (/tack/play/<board>/<opponent>): against a friend, passing the
 * phone, or against one of the computers. The game and its score are kept on the phone
 * (storage.ts), so a refresh, or leaving and coming back from Continue, doesn't lose
 * them. The new-game flow saves who goes first before it opens this page; after each
 * game you pick again.
 *
 * Each finished game against the computer goes to your records (now if you're signed in,
 * or once you sign in). Forfeiting counts as a loss.
 */
import { useUser } from '@webecke/sdk/react';
import { Button, ButtonLink, Dialog } from '@webecke/ui';
import { Flag, Play, RotateCcw, Shuffle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Tally } from '../../../shared/tack/online';
import { newGame, other, play, replay, type Game, type Mark, type Variant } from '../../../shared/tack/rules';
import { getRecords, sendResults } from './api';
import { BOARD_NAMES, TackBoard } from './Board';
import { ChalkMark } from './chalk';
import { COMPUTERS } from './computers';
import { GameLayout, HowToPlay, PlayersBar, ResultPanel, Status, TackPage, VARIANT_NAMES, tallyText, type Side } from './parts';
import { forfeitLocal, freshLocal, loadLocal, queueResult, saveLocal, youHaveMoved, type LocalGame, type Opponent } from './storage';
import { useComputer } from './useComputer';
import { trackPlay } from '../../plays';

/** What each computer says when it wins. */
const GLOATS = {
  easy: 'Scribbles can’t believe it either.',
  medium: 'Professor Chalk adjusts its glasses. Again?',
  hard: 'Deep Slate saw that coming a while ago.',
};

export function LocalPlay({ variant, opponent }: { variant: Variant; opponent: Opponent }) {
  const { user } = useUser();
  const level = opponent === 'friend' ? null : opponent;
  const who = level ? COMPUTERS[level] : null;
  const [save, setSave] = useState<LocalGame>(() => loadLocal(variant, opponent) ?? freshLocal(level ? 'O' : null));
  const game = useMemo<Game>(() => replay(variant, save.moves) ?? newGame(variant), [variant, save.moves]);
  const think = useComputer();
  const [record, setRecord] = useState<Tally | null>(null);
  const [confirm, setConfirm] = useState<'forfeit' | 'restart' | null>(null);

  const computer = level ? save.computer : null;
  const you: Mark | null = computer ? other(computer) : null;
  const over = !!game.result || !!save.forfeited;
  const computersTurn = !!computer && game.turn === computer && !over;

  function update(next: LocalGame) {
    const stamped = { ...next, playedAt: Date.now() };
    setSave(stamped);
    saveLocal(variant, opponent, stamped);
  }

  /** Sends finished games to the records and shows this computer's. */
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

  function forfeit() {
    if (!level) return;
    setSave(forfeitLocal(variant, level, save));
    refreshRecord();
    setConfirm(null);
  }

  /** A new game: against the computer, `youFirst` says who plays X. */
  function again(youFirst = true) {
    update(freshLocal(level ? (youFirst ? 'O' : 'X') : null, save.score));
    trackPlay('tack');
    setConfirm(null);
  }

  const r = game.result;
  let title: string;
  let detail: string | null = null;
  if (save.forfeited) {
    title = 'You forfeited';
    detail = `${who?.name} takes this one.`;
  } else if (r) {
    if (r.winner === 'draw') {
      title = 'It’s a draw!';
      detail = level === 'hard' && variant === 'classic' ? 'That’s the best anyone can do against Deep Slate.' : 'Nobody got three in a row.';
    } else if (computer && level) {
      title = r.winner === computer ? `${who!.name} wins` : 'You win!';
      detail = r.winner === computer ? GLOATS[level] : `You beat ${who!.name}.`;
    } else title = `${r.winner} wins!`;
  } else if (computersTurn) title = `${who!.name} is thinking…`;
  else title = computer ? 'Your turn' : `${game.turn}’s turn`;
  if (!over && !computersTurn && variant === 'ultimate') detail = game.active === null ? 'Play in any open board' : `Play in the ${BOARD_NAMES[game.active]} board`;

  const celebrate = !!r && r.winner !== 'draw' && !save.forfeited && (!computer || r.winner !== computer);
  const scoreOf = (m: Mark) => (computer ? (m === computer ? save.score[1] : save.score[0]) : m === 'X' ? save.score[0] : save.score[1]);
  const side = (m: Mark): Side => {
    if (!computer) return { name: `Player ${m}`, score: scoreOf(m) };
    if (m === computer) return { name: who!.name, computer: level!, note: who!.levelName, score: scoreOf(m) };
    // First name only: the bar is narrow on a phone.
    return user ? { name: user.name.split(' ')[0] || user.name, person: true, picture: user.picture, note: 'You', score: scoreOf(m) } : { name: 'You', score: scoreOf(m) };
  };
  // Next game, the one who went second this time goes first, unless you pick otherwise.
  const youWentFirst = you === 'X';

  return (
    <TackPage wide title={`${VARIANT_NAMES[variant]} · ${who ? who.name : 'Two players'}`}>
      <GameLayout
        players={<PlayersBar x={side('X')} o={side('O')} draws={save.score[2]} turn={over ? null : game.turn} />}
        status={<Status title={title} detail={detail} />}
        board={<TackBoard game={game} canPlay={!computersTurn && !over} onPlay={move} ended={over} />}
      >
        {over && (
          <ResultPanel title="Another game?" celebrate={celebrate} burst={save.id}>
            {computer ? (
              <div className="flex flex-col gap-2">
                <Button size="lg" variant={youWentFirst ? 'outline' : 'default'} className={youWentFirst ? 'bg-transparent' : undefined} onClick={() => again(true)}>
                  <ChalkMark mark="X" className="size-5" /> You first
                </Button>
                <Button size="lg" variant={youWentFirst ? 'default' : 'outline'} className={youWentFirst ? undefined : 'bg-transparent'} onClick={() => again(false)}>
                  <ChalkMark mark="X" className="size-5" /> {who!.short} first
                </Button>
              </div>
            ) : (
              <Button size="lg" onClick={() => again()}>
                <Play /> Play again
              </Button>
            )}
            <ButtonLink href={`/tack/new/${variant}`} variant="ghost">
              <Shuffle /> Change game
            </ButtonLink>
          </ResultPanel>
        )}
        {!over && computer && youHaveMoved(save) && (
          <Button variant="ghost" className="lg:self-start" onClick={() => setConfirm('forfeit')}>
            <Flag /> Forfeit
          </Button>
        )}
        {!over && !computer && save.moves.length > 0 && (
          <Button variant="ghost" className="lg:self-start" onClick={() => setConfirm('restart')}>
            <RotateCcw /> Start over
          </Button>
        )}
        {level && (
          <p className="text-muted-foreground text-sm">
            {user ? (record ? `Your record against ${who!.name}: ${tallyText(record)}` : '') : 'Sign in to keep your record. Games you play now count when you do.'}
          </p>
        )}
        <HowToPlay variant={variant} />
      </GameLayout>

      <Dialog
        open={confirm === 'forfeit'}
        onClose={() => setConfirm(null)}
        title="Forfeit this game?"
        description={`It counts as a loss against ${who?.name}.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Keep playing
            </Button>
            <Button variant="destructive" onClick={forfeit}>
              <Flag /> Forfeit
            </Button>
          </>
        }
      />
      <Dialog
        open={confirm === 'restart'}
        onClose={() => setConfirm(null)}
        title="Start over?"
        description="This game is wiped and a new one starts. The score stays."
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirm(null)}>
              Keep playing
            </Button>
            <Button onClick={() => again()}>
              <RotateCcw /> Start over
            </Button>
          </>
        }
      />
    </TackPage>
  );
}
