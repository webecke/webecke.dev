/**
 * Gambit Grove's coach: grades each move, says why in plain words, gives hints in steps,
 * suggests a plan, and points out threats. Built on the engine (engine.ts). No React.
 *
 * Words are written for the person learning: "your" pieces are theirs, "their" pieces
 * the other side's.
 */
import {
  BISHOP,
  BLACK_SIDE,
  KING,
  KNIGHT,
  MATE_BOUND,
  PAWN,
  Position,
  QUEEN,
  ROOK,
  VALUE,
  WHITE_SIDE,
  isCapture,
  isCastle,
  mateIn,
  moveFrom,
  movePromo,
  moveTo,
  sideOf,
  squareName,
  typeOf,
  winChance,
  type SearchOptions,
} from './engine';

export const PIECE_NAME = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];

export type Grade = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export const GRADE_INFO: Record<Grade, { label: string; tone: 'good' | 'ok' | 'bad' }> = {
  best: { label: 'Best move', tone: 'good' },
  excellent: { label: 'Excellent', tone: 'good' },
  good: { label: 'Good', tone: 'ok' },
  inaccuracy: { label: 'Inaccuracy', tone: 'ok' },
  mistake: { label: 'Mistake', tone: 'bad' },
  blunder: { label: 'Blunder', tone: 'bad' },
};

/** Grade a move by how much it dropped the mover's winning chances (0–100). */
export function gradeFor(drop: number, wasBest: boolean): Grade {
  if (wasBest || drop < 1) return 'best';
  if (drop < 3) return 'excellent';
  if (drop < 7) return 'good';
  if (drop < 13) return 'inaccuracy';
  if (drop < 22) return 'mistake';
  return 'blunder';
}

/** How accurate one move was, 0–100, from its drop in winning chances. */
export function moveAccuracy(drop: number): number {
  const a = 103.1668 * Math.exp(-0.04354 * Math.max(0, drop)) - 3.1669;
  return Math.max(0, Math.min(100, a));
}

/** A game: where it started and the moves since, in UCI. */
export interface GameLine {
  start: string;
  moves: string[];
}

export function positionOf(line: GameLine): Position {
  const p = new Position(line.start);
  for (const m of line.moves) p.play(m);
  return p;
}

export interface MoveReview {
  uci: string;
  san: string;
  grade: Grade;
  /** Drop in winning chances, 0–100. */
  drop: number;
  /** The engine's pick, and its words. */
  best: string;
  bestSan: string;
  /** Scores from the mover's side: the best move's and this move's. */
  bestScore: number;
  score: number;
  /** Why this move is good or bad, in a sentence or two. */
  why: string;
  /** What the better move was for, when it was better. */
  better?: string;
  /** The reply that punishes it (UCI), for an arrow. */
  punish?: string;
  /** A general tip this move brings to mind. */
  tip?: string;
}

const pieceAt = (pos: Position, sq: number) => pos.board[sq];

/** "your knight on f3" or "their queen on d8". */
function named(pos: Position, sq: number, viewer: number): string {
  const p = pieceAt(pos, sq);
  const owner = sideOf(p) === viewer ? 'your' : 'their';
  return `${owner} ${PIECE_NAME[typeOf(p)]} on ${squareName(sq)}`;
}

/** "your king" style, without the square, for kings and queens; else with it. */
function short(pos: Position, sq: number, viewer: number): string {
  const p = pieceAt(pos, sq);
  const t = typeOf(p);
  const owner = sideOf(p) === viewer ? 'your' : 'their';
  return t === KING || t === QUEEN ? `${owner} ${PIECE_NAME[t]}` : named(pos, sq, viewer);
}

/** Material lead for `side` (pawns = 100). */
const lead = (pos: Position, side: number) => pos.material(side) - pos.material(side ^ 1);

/** How much material `side` gains by playing out `line` (in UCI) from here. */
export function materialGain(pos: Position, line: string[], side: number): number {
  const p = pos.clone();
  const before = lead(p, side);
  let best = before;
  let played = 0;
  for (const u of line) {
    const m = p.findMove(u);
    if (!m) break;
    p.make(m);
    played++;
    // Only count after the other side has had its reply.
    if (p.side === side) best = lead(p, side);
  }
  if (played % 2 === 1) {
    // The line ended on our move: count it, minus what they can take back at once.
    const reply = bestCapture(p);
    best = lead(p, side) - (reply ? reply.gain : 0);
  }
  return best - before;
}

/** The best capture for the side to move, judged one exchange deep. */
function bestCapture(pos: Position): { uci: string; gain: number } | null {
  let out: { uci: string; gain: number } | null = null;
  for (const m of pos.legal()) {
    if (!isCapture(m)) continue;
    const to = moveTo(m);
    const victim = pieceAt(pos, to) ? VALUE[typeOf(pieceAt(pos, to))] : VALUE[PAWN];
    const attacker = VALUE[typeOf(pieceAt(pos, moveFrom(m)))];
    pos.make(m);
    const defended = pos.attacked(to, pos.side);
    pos.unmake();
    const gain = defended ? victim - attacker : victim;
    if (gain > 0 && (!out || gain > out.gain)) out = { uci: squareName(moveFrom(m)) + squareName(to), gain };
  }
  return out;
}

/** Is the piece on `sq` defended by its own side? */
function defended(pos: Position, sq: number): boolean {
  const p = pieceAt(pos, sq);
  return pos.attackers(sq, sideOf(p)).length > 0;
}

/** Pieces of the other side that the piece on `sq` attacks and could win. */
function realTargets(pos: Position, sq: number): number[] {
  const p = pieceAt(pos, sq);
  const me = sideOf(p);
  const myValue = VALUE[typeOf(p)] || 10000;
  const out: number[] = [];
  for (const s of pos.attacksFrom(sq)) {
    const q = pieceAt(pos, s);
    if (!q || sideOf(q) === me) continue;
    const t = typeOf(q);
    if (t === KING || VALUE[t] > myValue || !defended(pos, s)) out.push(s);
  }
  return out;
}

export type Motif =
  | 'mate'
  | 'mating-attack'
  | 'fork'
  | 'pin'
  | 'skewer'
  | 'discovered'
  | 'hanging'
  | 'capture'
  | 'promotion'
  | 'check'
  | 'threat'
  | 'castle'
  | 'quiet';

export interface Idea {
  motif: Motif;
  /** A phrase for what the move does: "forks their king and rook". */
  does: string;
  /** Material won along the line, in centipawns. */
  gain: number;
}

/**
 * What a move does, from the mover's side. `score` (mover's view, after the move) and
 * `line` (the expected moves after it) sharpen the words when given. `viewer` is whose
 * pieces are "your".
 */
export function ideaOf(pos: Position, uci: string, viewer: number, score?: number, line: string[] = []): Idea {
  const m = pos.findMove(uci);
  if (!m) return { motif: 'quiet', does: 'is a quiet move', gain: 0 };
  const mover = pos.side;
  const from = moveFrom(m);
  const to = moveTo(m);
  const t = typeOf(pieceAt(pos, from));
  const capturedSq = isCapture(m) ? (pieceAt(pos, to) ? to : mover === WHITE_SIDE ? to - 16 : to + 16) : -1;
  const capturedType = capturedSq >= 0 ? typeOf(pieceAt(pos, capturedSq)) : 0;
  const capturedName = capturedSq >= 0 ? named(pos, capturedSq, viewer) : '';
  const wasDefended = capturedSq >= 0 ? defended(pos, capturedSq) : true;
  const gain = materialGain(pos, [uci, ...line], mover);

  const p = pos.clone();
  p.make(m);
  const check = p.inCheck();
  const status = p.status();
  if (status === 'checkmate') return { motif: 'mate', does: 'is checkmate', gain };
  const mate = score !== undefined ? mateIn(score) : null;
  if (mate !== null && mate > 0) return { motif: 'mating-attack', does: `starts a forced checkmate in ${mate}`, gain };

  // A fork: the moved piece hits two things it can win (one can be the king).
  const targets = realTargets(p, to);
  if (targets.length >= 2 && (check || gain >= 150)) {
    const names = targets
      .sort((a, b) => (VALUE[typeOf(pieceAt(p, b))] || 9999) - (VALUE[typeOf(pieceAt(p, a))] || 9999))
      .slice(0, 2)
      .map((s) => short(p, s, viewer));
    return { motif: 'fork', does: `forks ${names[0]} and ${names[1]}`, gain };
  }

  // Pins and skewers along the moved piece's lines.
  if (t === BISHOP || t === ROOK || t === QUEEN) {
    const dirs = t === BISHOP ? [17, 15, -17, -15] : t === ROOK ? [16, 1, -16, -1] : [17, 15, -17, -15, 16, 1, -16, -1];
    for (const d of dirs) {
      let s = to + d;
      let front = -1;
      while (!(s & 0x88)) {
        const q = pieceAt(p, s);
        if (q) {
          if (front < 0) {
            if (sideOf(q) === mover) break;
            front = s;
          } else {
            if (sideOf(q) !== mover) {
              const ft = typeOf(pieceAt(p, front));
              const bt = typeOf(q);
              const fv = VALUE[ft] || 10000;
              const bv = VALUE[bt] || 10000;
              if (bv > fv && (bt === KING || bv > VALUE[t] || !defended(p, s)))
                return { motif: 'pin', does: `pins ${short(p, front, viewer)} to ${short(p, s, viewer)}`, gain };
              if (fv > bv && (ft === KING || ft === QUEEN) && gain >= 150)
                return { motif: 'skewer', does: `skewers ${short(p, front, viewer)}, winning ${short(p, s, viewer)} behind it`, gain };
            }
            break;
          }
        }
        s += d;
      }
    }
  }

  // A discovered attack: moving away opens a line for another piece.
  for (const sq of linesThrough(p, from, mover)) {
    if (sq === to) continue;
    const hit = p.attacksFrom(sq).filter((s) => {
      const q = pieceAt(p, s);
      return q && sideOf(q) !== mover && (typeOf(q) === KING || VALUE[typeOf(q)] > VALUE[typeOf(pieceAt(p, sq))] || !defended(p, s));
    });
    const opened = hit.filter((s) => between(from, sq, s));
    if (opened.length) {
      const target = opened[0];
      const isKing = typeOf(pieceAt(p, target)) === KING;
      if (isKing && gain >= 100) return { motif: 'discovered', does: `uncovers a check from ${named(p, sq, viewer)}`, gain };
      if (gain >= 150) return { motif: 'discovered', does: `uncovers an attack from ${named(p, sq, viewer)} on ${short(p, target, viewer)}`, gain };
    }
  }

  if (movePromo(m)) return { motif: 'promotion', does: `makes a new ${PIECE_NAME[movePromo(m)]}`, gain };
  const last = pos.lastMove();
  if (capturedSq >= 0 && last && moveTo(last) === capturedSq && gain <= 120 && gain >= -50) return { motif: 'capture', does: `takes back on ${squareName(capturedSq)}`, gain };
  if (capturedSq >= 0 && !wasDefended && capturedType !== PAWN)
    return { motif: 'hanging', does: `takes ${capturedName}, which nothing protected`, gain };
  if (capturedSq >= 0 && gain >= 80) return { motif: 'capture', does: `takes ${capturedName} and comes out ahead`, gain };
  if (capturedSq >= 0) return { motif: 'capture', does: `takes ${capturedName}`, gain };
  if (gain >= 150) {
    const won = wonPieceName(gain);
    return { motif: 'threat', does: `sets up a threat that wins ${won}`, gain };
  }
  if (check) return { motif: 'check', does: 'gives check', gain };
  if (isCastle(m)) return { motif: 'castle', does: 'castles, tucking the king away', gain };
  if (targets.length) return { motif: 'threat', does: `attacks ${short(p, targets[0], viewer)}`, gain };
  return { motif: 'quiet', does: quietWords(pos, m), gain };
}

function wonPieceName(gain: number): string {
  if (gain >= 800) return 'the queen';
  if (gain >= 450) return 'a rook';
  if (gain >= 250) return 'a piece';
  if (gain >= 150) return 'material';
  return 'a pawn';
}

/** Squares of `side`'s sliders whose line runs through `sq`. */
function linesThrough(pos: Position, sq: number, side: number): number[] {
  const out: number[] = [];
  for (const [dirs, kinds] of [
    [[17, 15, -17, -15], [BISHOP, QUEEN]],
    [[16, 1, -16, -1], [ROOK, QUEEN]],
  ] as const) {
    for (const d of dirs) {
      let s = sq + d;
      while (!(s & 0x88)) {
        const q = pieceAt(pos, s);
        if (q) {
          if (sideOf(q) === side && (kinds as readonly number[]).includes(typeOf(q))) out.push(s);
          break;
        }
        s += d;
      }
    }
  }
  return out;
}

/** Is `mid` on the straight line from `a` to `b`, between them? */
function between(mid: number, a: number, b: number): boolean {
  const df = (b & 7) - (a & 7);
  const dr = (b >> 4) - (a >> 4);
  const steps = Math.max(Math.abs(df), Math.abs(dr));
  if (!steps || (df && dr && Math.abs(df) !== Math.abs(dr))) return false;
  const d = Math.sign(dr) * 16 + Math.sign(df);
  for (let s = a + d, k = 1; k < steps; k++, s += d) if (s === mid) return true;
  return false;
}

/** A few words on what a quiet move does. */
function quietWords(pos: Position, m: number): string {
  const from = moveFrom(m);
  const to = moveTo(m);
  const t = typeOf(pieceAt(pos, from));
  const side = pos.side;
  const homeRank = side === WHITE_SIDE ? 0 : 7;
  if ((t === KNIGHT || t === BISHOP) && from >> 4 === homeRank) return `develops the ${PIECE_NAME[t]}`;
  if (t === PAWN && [3, 4].includes(to & 7) && [3, 4].includes(to >> 4)) return 'claims the center with a pawn';
  if (t === PAWN && pos.passed(from, side)) return 'pushes a passed pawn closer to promoting';
  if (t === ROOK && !fileHasPawn(pos, to & 7, side)) return 'puts the rook on an open file';
  if (t === KING && countPieces(pos) <= 12) return 'brings the king forward';
  return `improves the ${PIECE_NAME[t]}`;
}

function fileHasPawn(pos: Position, file: number, side: number): boolean {
  const pawn = PAWN | (side === BLACK_SIDE ? 8 : 0);
  for (let r = 0; r < 8; r++) if (pos.board[r * 16 + file] === pawn) return true;
  return false;
}

function countPieces(pos: Position): number {
  let n = 0;
  for (let sq = 0; sq < 128; sq++) if (!(sq & 0x88) && pos.board[sq]) n++;
  return n;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Review the move just played: how good it was and why. `line` is the game before the
 * move; `them` names the other side ("Pip" or "they").
 */
export function reviewMove(line: GameLine, uci: string, opts: SearchOptions & { them?: string } = {}): MoveReview {
  const them = opts.them ?? 'they';
  const pos = positionOf(line);
  const viewer = pos.side;
  const san = pos.sanOf(uci);
  const search = { depth: opts.depth ?? 6, timeMs: opts.timeMs ?? 700, nodes: opts.nodes };
  const best = pos.search(search);
  const bestUci = best.move ?? uci;
  const bestSan = pos.sanOf(bestUci);
  const isBest = bestUci === uci;
  const played = isBest
    ? { score: best.score, pv: best.pv }
    : pos.scoreMove(uci, { depth: Math.max(1, best.depth - 1), timeMs: search.timeMs, nodes: search.nodes });
  // A deeper look can't make the best move worse than the one played.
  const bestScore = Math.max(best.score, played.score);
  const drop = Math.max(0, winChance(bestScore) - winChance(played.score));
  const grade = gradeFor(drop, isBest);

  const review: MoveReview = { uci, san, grade, drop, best: bestUci, bestSan, bestScore, score: played.score, why: '' };

  const threat = threatOf(pos);
  const mine = ideaOf(pos, uci, viewer, played.score, played.pv.slice(1));
  const guards = (u: string) => (threat && stops(pos, u, threat) ? `stops ${threat.kind === 'mate' ? `the mate threat (${threat.san.replace('#', '')})` : `the threat of ${threat.san}`}` : null);
  const after = pos.clone();
  after.play(uci);

  if (grade === 'best' || grade === 'excellent' || grade === 'good') {
    const guard = guards(uci);
    review.why = mine.motif === 'quiet' && guard ? `${san} ${guard}.` : `${san} ${mine.does}.`;
    if (grade === 'good' && !isBest) {
      const idea = ideaOf(pos, bestUci, viewer, bestScore, best.pv.slice(1));
      if (idea.motif !== 'quiet') review.better = `${bestSan} was a little stronger: it ${idea.does}.`;
    }
    review.tip = tipFor(pos, uci, viewer) ?? undefined;
    return review;
  }

  // A worse move: say what it allows, then what was better.
  const reply = played.pv[1];
  if (reply) {
    review.punish = reply;
    const replySan = after.sanOf(reply);
    const threat = ideaOf(after, reply, viewer, -played.score, played.pv.slice(2));
    const mate = mateIn(played.score);
    if (mate !== null && mate < 0) review.why = `This lets ${them} force checkmate in ${-mate}, starting with ${replySan}.`;
    else if (threat.motif === 'quiet' || threat.motif === 'check') {
      const lost = -materialGain(pos, played.pv, viewer);
      review.why = lost >= 80 ? `After ${replySan}, you lose ${wonPieceName(lost)}.` : `After ${replySan}, ${them} ${them === 'they' ? 'get' : 'gets'} the better position.`;
    } else {
      const replyMove = after.findMove(reply);
      const movedTo = moveTo(pos.findMove(uci));
      if (threat.motif === 'hanging' && replyMove && moveTo(replyMove) === movedTo)
        review.why = `${san} leaves your ${PIECE_NAME[typeOf(after.board[movedTo])]} unprotected, and ${them} can take it with ${replySan}.`;
      else review.why = `${cap(them)} can answer ${replySan}, which ${threat.does}.`;
    }
  } else review.why = `${san} lets your position slip.`;

  const idea = ideaOf(pos, bestUci, viewer, bestScore, best.pv.slice(1));
  const guard = guards(bestUci);
  review.better =
    idea.motif === 'quiet' ? `Better was ${bestSan}, which ${guard ?? idea.does}.` : `Better was ${bestSan}: it ${idea.does}.`;
  // A miss: the best move had a tactic and this one didn't.
  if (['mate', 'mating-attack', 'fork', 'pin', 'skewer', 'discovered', 'hanging'].includes(idea.motif) && grade !== 'inaccuracy')
    review.better = `You missed ${bestSan}: it ${idea.does}.`;
  return review;
}

/** A general lesson this move brings to mind, if any. */
export function tipFor(pos: Position, uci: string, viewer: number): string | null {
  const m = pos.findMove(uci);
  if (!m) return null;
  const from = moveFrom(m);
  const to = moveTo(m);
  const t = typeOf(pieceAt(pos, from));
  const side = pos.side;
  const moveNo = pos.full;
  const homeRank = side === WHITE_SIDE ? 0 : 7;
  const undeveloped = undevelopedMinors(pos, side);
  if (isCastle(m)) return 'Castling early keeps your king safe and connects your rooks.';
  if (moveNo <= 8) {
    if (t === QUEEN && undeveloped >= 3) return 'Bringing the queen out early lets the other side chase it. Develop knights and bishops first.';
    if (t === KING) return 'Moving the king early gives up castling. Keep it home until you can castle.';
    if (t === PAWN && [0, 7].includes(from & 7)) return 'Edge pawn moves rarely help in the opening. Aim for the center and get pieces out.';
    if ((t === KNIGHT || t === BISHOP) && from >> 4 !== homeRank && undeveloped >= 2 && !isCapture(m))
      return 'Try not to move the same piece twice in the opening while others are still at home.';
    if ((t === KNIGHT || t === BISHOP) && from >> 4 === homeRank) return 'Good habit: get knights and bishops out toward the center early.';
    if (t === PAWN && [3, 4].includes(to & 7)) return 'Pawns in the center give your pieces room and take squares from the other side.';
  }
  if (t === ROOK && !fileHasPawn(pos, to & 7, side)) return 'Rooks love open files, where no pawns block them.';
  if (t === PAWN && pos.passed(from, side) && countPieces(pos) <= 16) return 'Passed pawns must be pushed: each step makes them more dangerous.';
  if (t === KING && countPieces(pos) <= 10) return 'In the endgame the king is a strong piece. Walk it toward the center.';
  if (isCapture(m) && lead(pos, viewer) >= 200) return 'When you are ahead, trading pieces brings you closer to a winning endgame.';
  return null;
}

function undevelopedMinors(pos: Position, side: number): number {
  const home = side === WHITE_SIDE ? [1, 2, 5, 6] : [113, 114, 117, 118];
  const col = side === BLACK_SIDE ? 8 : 0;
  return home.filter((sq) => {
    const p = pos.board[sq];
    return p === (KNIGHT | col) || p === (BISHOP | col);
  }).length;
}

/** What the other side threatens right now, if anything: a mate in one or a capture that wins material. */
export function threatOf(pos: Position): Threat | null {
  if (pos.inCheck()) return null;
  const me = pos.side;
  // Hand the move over and see what they would do.
  const p = new Position(pos.fen().replace(me === WHITE_SIDE ? ' w ' : ' b ', me === WHITE_SIDE ? ' b ' : ' w ').replace(/ [a-h][36] /, ' - '));
  if (p.inCheck(me)) return null;
  return immediateThreat(p, me);
}

export interface Threat {
  uci: string;
  san: string;
  kind: 'mate' | 'material';
  text: string;
}

/** What the side to move can do right now against `viewer`: mate in one, or win material. */
export function immediateThreat(p: Position, viewer: number): Threat | null {
  for (const m of p.legal()) {
    p.make(m);
    const mate = p.status() === 'checkmate';
    p.unmake();
    if (mate) {
      const san = p.san(m);
      return { uci: moveToText(m), san, kind: 'mate', text: `Watch out: they threaten checkmate with ${san.replace('#', '')}.` };
    }
  }
  const cap = bestCapture(p);
  if (cap && cap.gain >= 100) {
    const m = p.findMove(cap.uci);
    const victim = moveTo(m);
    const attacker = moveFrom(m);
    const protectedBy = defended(p, victim);
    return {
      uci: cap.uci,
      san: p.san(m),
      kind: 'material',
      text: protectedBy
        ? `Watch out: ${named(p, attacker, viewer)} attacks ${named(p, victim, viewer)}, which is worth more.`
        : `Watch out: ${named(p, victim, viewer)} is attacked and nothing protects it.`,
    };
  }
  return null;
}

/** Does playing `uci` stop the threat? */
function stops(pos: Position, uci: string, threat: Threat): boolean {
  const after = pos.clone();
  after.play(uci);
  const next = immediateThreat(after, pos.side);
  return !next || (threat.kind === 'mate' ? next.kind !== 'mate' : next.uci !== threat.uci && next.kind !== 'mate');
}

const moveToText = (m: number) => squareName(moveFrom(m)) + squareName(moveTo(m));

/** Up to three plain suggestions for `pos.side`'s next few moves. */
export function planFor(pos: Position): string[] {
  const side = pos.side;
  const out: string[] = [];
  const threat = threatOf(pos);
  if (threat) out.push(threat.text);
  const undeveloped = undevelopedMinors(pos, side);
  const castled = side === WHITE_SIDE ? [6, 2].includes(pos.kings[0]) : [118, 114].includes(pos.kings[1]);
  const canCastle = side === WHITE_SIDE ? (pos.castle & 3) !== 0 : (pos.castle & 12) !== 0;
  const pieces = countPieces(pos);
  if (pieces > 20 && undeveloped >= 2) out.push(`Develop: ${undeveloped} of your knights and bishops are still at home.`);
  if (pieces > 16 && !castled && canCastle) out.push('Castle soon to get your king out of the center.');
  // Loose pieces of theirs to go after.
  for (let sq = 0; sq < 128 && out.length < 3; sq++) {
    if (sq & 0x88) continue;
    const q = pos.board[sq];
    if (!q || sideOf(q) === side || typeOf(q) === PAWN || typeOf(q) === KING) continue;
    if (!defended(pos, sq) && pos.attackers(sq, side).length === 0) {
      out.push(`${cap(named(pos, sq, side))} has no defenders. Can you attack it?`);
      break;
    }
  }
  const diff = lead(pos, side);
  if (out.length < 3 && diff >= 250) out.push('You are ahead in material: trade pieces and head for a simple endgame.');
  else if (out.length < 3 && diff <= -250) out.push('You are behind: keep pieces on the board and look for chances against their king.');
  if (out.length < 3 && pieces <= 12) out.push('Endgame: bring your king toward the center and push passed pawns.');
  if (out.length < 3) {
    // Rooks without open files.
    const col = side === BLACK_SIDE ? 8 : 0;
    for (let f = 0; f < 8 && out.length < 3; f++) {
      let pawns = 0;
      for (let r = 0; r < 8; r++) if (typeOf(pos.board[r * 16 + f]) === PAWN) pawns++;
      if (pawns === 0) {
        let rookThere = false;
        for (let r = 0; r < 8; r++) if (pos.board[r * 16 + f] === (ROOK | col)) rookThere = true;
        if (!rookThere && hasPiece(pos, ROOK | col)) {
          out.push(`The ${'abcdefgh'[f]}-file is open: a rook there would be strong.`);
          break;
        }
      }
    }
  }
  if (out.length === 0) out.push('Find your least active piece and give it a better square.');
  return out.slice(0, 3);
}

function hasPiece(pos: Position, p: number): boolean {
  for (let sq = 0; sq < 128; sq++) if (!(sq & 0x88) && pos.board[sq] === p) return true;
  return false;
}

export interface Hint {
  /** The engine's move, UCI. */
  move: string;
  san: string;
  /** Step one: the idea, without naming the move. */
  nudge: string;
  /** Step two: which piece to look at (its square). */
  piece: string;
}

/** A hint in steps for the side to move. */
export function hintFor(line: GameLine, opts: SearchOptions = {}): Hint | null {
  const pos = positionOf(line);
  const r = pos.search({ depth: opts.depth ?? 7, timeMs: opts.timeMs ?? 900, nodes: opts.nodes });
  if (!r.move) return null;
  const idea = ideaOf(pos, r.move, pos.side, r.score, r.pv.slice(1));
  const from = r.move.slice(0, 2);
  const nudges: Record<Motif, string> = {
    mate: 'There is a checkmate in one move. Look at every check.',
    'mating-attack': `You can force checkmate${mateIn(r.score) ? ` in ${mateIn(r.score)}` : ''}. Start with checks.`,
    fork: 'One of your pieces can attack two things at once.',
    pin: 'Look for a pin: line up on a piece that can’t move without exposing something bigger.',
    skewer: 'Look for a skewer: attack a big piece that has something behind it.',
    discovered: 'Moving one piece out of the way can unleash another.',
    hanging: 'Something of theirs is unprotected.',
    capture: 'There is a good capture here. Count attackers and defenders.',
    promotion: 'A pawn is ready to become a queen.',
    check: 'A check helps here.',
    threat: 'You can create a threat they will struggle to meet.',
    castle: 'Think about your king’s safety.',
    quiet: quietNudge(idea.does),
  };
  return { move: r.move, san: pos.sanOf(r.move), nudge: nudges[idea.motif], piece: from };
}

function quietNudge(does: string): string {
  if (does.startsWith('develops')) return 'Bring another piece into the game.';
  if (does.includes('center')) return 'Fight for the center.';
  if (does.includes('passed pawn')) return 'Your passed pawn wants to move.';
  if (does.includes('open file')) return 'A rook could use an open file.';
  if (does.includes('king forward')) return 'Your king can help in the endgame.';
  return 'No tactic here: improve your least active piece.';
}

/** Words for a score, from the viewer's side: "You're up about a knight". */
export function scoreWords(score: number): string {
  const mate = mateIn(score);
  if (mate !== null) return mate > 0 ? `You can force mate in ${mate}` : `They can force mate in ${-mate}`;
  const a = Math.abs(score);
  const who = score > 0 ? 'You' : 'They';
  if (a < 40) return 'About even';
  if (a < 120) return `${who} are a little better`;
  if (a < 250) return `${who} are clearly better`;
  if (a < 450) return `${who} are winning`;
  return `${who} are well ahead`;
}

export { MATE_BOUND };
