/**
 * Makes Gambit Grove's puzzles (shared/gambit/puzzles.json) from games our own engine
 * plays against itself: whenever one side slips and the other has a single clear way to
 * win, that position is a puzzle. Every puzzle is ours, made by this script.
 *
 *   npx tsx tools/make-gambit-puzzles.ts <seed> <games> <out.jsonl>
 *
 * Run a few with different seeds side by side, then merge them:
 *
 *   npx tsx tools/make-gambit-puzzles.ts merge <out.json> <a.jsonl> <b.jsonl> …
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { MATE_BOUND, Position, mateIn, moveToUci, typeOf, KING, PAWN, isCapture } from '../shared/gambit/engine';
import { ideaOf, materialGain } from '../shared/gambit/coach';
import { botMoveIn, seeded, type BotId } from '../shared/gambit/bots';
import { ratePuzzle, type Puzzle, type Theme } from '../shared/gambit/puzzles';

const DEEP = { depth: 8, timeMs: 1500 };

function best(pos: Position) {
  return pos.search(DEEP);
}

/** The best score among moves other than `skip`, searched a little less deeply. */
function secondBest(pos: Position, skip: string): number {
  if (pos.legal().length < 2) return -Infinity;
  return pos.search({ depth: 7, timeMs: 1000, exclude: [skip] }).score;
}

/** Is `s` clearly better than `second`, so only one move solves it? */
function clear(s: number, second: number): boolean {
  if (s > MATE_BOUND) return second < MATE_BOUND || (mateIn(second) ?? 99) > (mateIn(s) ?? 0) + 1;
  return s >= 280 && second <= s - 240 && second <= 160;
}

function puzzleFrom(game: Position, mistake: string, rand: () => number): Puzzle | null {
  const start = game.fen();
  const pos = game.clone();
  pos.play(mistake);
  const solver = pos.side;
  // A quick look first: most slips aren't puzzles.
  const glance = pos.search({ depth: 6, timeMs: 400 });
  if (!glance.move || (glance.score < 250 && glance.score < MATE_BOUND)) return null;
  if (glance.score < MATE_BOUND && pos.search({ depth: 5, timeMs: 300, exclude: [glance.move] }).score > glance.score - 200) return null;
  const first = best(pos);
  if (!first.move) return null;
  const mate = first.score > MATE_BOUND;
  if (!mate && first.score < 280) return null;
  if (mate && (mateIn(first.score) ?? 9) > 4) return null;
  // Mate in one: any mate counts, so it needn't be the only one.
  if (!(mate && mateIn(first.score) === 1) && !clear(first.score, secondBest(pos, first.move))) return null;

  const moves = [mistake, first.move];
  const p = pos.clone();
  p.play(first.move);
  for (let k = 0; k < 4; k++) {
    if (p.status() !== 'playing') break;
    const reply = best(p);
    if (!reply.move) break;
    const q = p.clone();
    q.play(reply.move);
    if (q.status() !== 'playing') break;
    const next = best(q);
    if (!next.move) break;
    const isMate = next.score > MATE_BOUND;
    // Keep going only while there's still one clear move, and there's more to win.
    if (!isMate) {
      const gainSoFar = materialGain(pos, moves.slice(1), solver);
      if (gainSoFar >= 250 && !isCapture(q.findMove(next.move))) break;
    }
    if (!(isMate && mateIn(next.score) === 1) && !clear(next.score, secondBest(q, next.move))) break;
    moves.push(reply.move, next.move);
    p.play(reply.move);
    p.play(next.move);
  }
  const finalStatus = p.status();
  const gain = materialGain(pos, moves.slice(1), solver);
  if (finalStatus !== 'checkmate' && gain < 200) return null;
  if (finalStatus !== 'checkmate' && mate) return null;

  const themes = themesOf(start, moves);

  const quiet = !isCapture(pos.findMove(first.move)) && !(() => {
    const c = pos.clone();
    c.play(first.move);
    return c.inCheck();
  })();
  const puzzle: Puzzle = { id: '', fen: start, moves, themes: [...themes], rating: 0 };
  puzzle.rating = ratePuzzle(puzzle, { quiet, sacrifice: themes.has('sacrifice'), noise: Math.round((rand() - 0.5) * 120) });
  return puzzle;
}

/** A puzzle's themes, from its line. */
function themesOf(start: string, moves: string[]): Set<Theme> {
  const pos = new Position(start);
  pos.play(moves[0]!);
  const solver = pos.side;
  const p = pos.clone();
  for (const m of moves.slice(1)) p.play(m);
  const finalStatus = p.status();
  const themes = new Set<Theme>();
  const idea = ideaOf(pos, moves[1]!, solver, undefined, moves.slice(2));
  const playerMoves = moves.length >> 1;
  if (finalStatus === 'checkmate') {
    themes.add(playerMoves === 1 ? 'mate1' : playerMoves === 2 ? 'mate2' : 'mate3');
    // Back rank: the mated king is on its first rank behind its own pawns.
    const k = p.kings[p.side];
    const backRank = p.side === 0 ? 0 : 7;
    if (k >> 4 === backRank) {
      const up = p.side === 0 ? 16 : -16;
      const blocked = [-1, 0, 1].filter((d) => {
        const s = k + up + d;
        return !(s & 0x88) && typeOf(p.board[s]) === PAWN;
      }).length;
      if (blocked >= 2) themes.add('backrank');
    }
  }
  const motifTheme: Partial<Record<string, Theme>> = { fork: 'fork', pin: 'pin', skewer: 'skewer', discovered: 'discovered', hanging: 'hanging', promotion: 'promotion' };
  const t = motifTheme[idea.motif];
  if (t) themes.add(t);
  // Later moves can carry the motif too (a check, then the fork).
  const walk = pos.clone();
  for (let i = 1; i < moves.length; i += 2) {
    const id2 = ideaOf(walk, moves[i], solver);
    const t2 = motifTheme[id2.motif];
    if (t2) themes.add(t2);
    walk.play(moves[i]);
    if (i + 1 < moves.length) walk.play(moves[i + 1]);
  }
  // A sacrifice: the first move gives up material that the line wins back and more.
  const firstOnly = materialGain(pos, [moves[1]!], solver);
  if (firstOnly <= -150) themes.add('sacrifice');
  let pieces = 0;
  for (let sq = 0; sq < 128; sq++) if (!(sq & 0x88) && pos.board[sq] && typeOf(pos.board[sq]) !== KING) pieces++;
  if (pieces <= 10) themes.add('endgame');
  if (themes.size === 0 || (themes.size === 1 && themes.has('endgame'))) themes.add('advantage');
  return themes;
}

const PLAYERS: BotId[] = ['pip', 'clover', 'clover', 'hazel', 'hazel', 'juno'];

function playGame(seed: number, out: string) {
  const rand = seeded(seed);
  const game = new Position();
  // A varied start: a few moves picked among the engine's top choices.
  for (let i = 0; i < 4 + Math.floor(rand() * 5); i++) {
    const scored = game.scoreMoves(2, { timeMs: 300 });
    const top = scored.slice(0, 5);
    if (!top.length) return;
    game.play(top[Math.floor(rand() * top.length)].move);
  }
  const white = PLAYERS[Math.floor(rand() * PLAYERS.length)];
  const black = PLAYERS[Math.floor(rand() * PLAYERS.length)];
  let lastScore = 0;
  let found = 0;
  let tried = 0;
  for (let ply = 0; ply < 160 && game.status() === 'playing'; ply++) {
    const bot = game.side === 0 ? white : black;
    const move = botMoveIn(game, bot, rand);
    if (!move) break;
    // How the mover stood before the move (quick look).
    const before = lastScore;
    const after = game.clone();
    after.play(move);
    const quick = after.status() === 'playing' ? after.search({ depth: 4, timeMs: 120 }) : null;
    // The mover was doing fine, and now the other side has a big chance.
    if (quick && before > -700 && quick.score >= 220 && quick.score + before >= 250 && before < 500) {
      tried++;
      let puzzle: Puzzle | null = null;
      try {
        puzzle = puzzleFrom(game, move, rand);
      } catch (e) {
        console.error(e);
      }
      if (puzzle) {
        appendFileSync(out, JSON.stringify(puzzle) + '\n');
        found++;
      }
    }
    game.play(move);
    lastScore = quick ? quick.score : 0;
    // The game is decided: start another.
    if (quick && Math.abs(quick.score) > 1500) break;
  }
  if (process.env.DEBUG) console.log(`game ${seed}: ${tried} tried, ${found} found`);
  return found;
}

if (process.argv[2] === 'merge') {
  const [, , , outFile, ...inputs] = process.argv;
  const seen = new Set<string>();
  const all: Puzzle[] = [];
  for (const f of inputs) {
    for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const p = JSON.parse(line) as Puzzle;
      p.themes = [...themesOf(p.fen, p.moves)];
      const key = p.fen.split(' ').slice(0, 4).join(' ');
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(p);
    }
  }
  // A stable order, then ids.
  all.sort((a, b) => a.rating - b.rating || a.fen.localeCompare(b.fen));
  const rand = seeded(20261224);
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  all.forEach((p, i) => (p.id = `g${String(i + 1).padStart(4, '0')}`));
  writeFileSync(outFile, JSON.stringify(all.map((p) => [p.id, p.fen, p.moves.join(' '), p.rating, p.themes.join(' ')])) + '\n');
  console.log(`${all.length} puzzles`);
} else {
  const seed = Number(process.argv[2] ?? 1);
  const games = Number(process.argv[3] ?? 10);
  const out = process.argv[4] ?? `/tmp/puzzles-${seed}.jsonl`;
  let total = 0;
  for (let g = 0; g < games; g++) {
    total += playGame(seed * 100000 + g, out) ?? 0;
    if (g % 5 === 4) console.log(`seed ${seed}: ${g + 1} games, ${total} puzzles`);
  }
  console.log(`done: ${total}`);
}
void moveToUci;
