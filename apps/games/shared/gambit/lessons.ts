/**
 * Gambit Grove's lessons: short reads, then positions to solve on the board, then a
 * position to play out against the coach. Every position here was written for Gambit
 * Grove, and tests/gambit.test.ts checks each answer with the engine. No React.
 */
import type { Theme } from './puzzles';

export type LessonKind = 'basics' | 'tactics' | 'strategy' | 'endgame';

export const KIND_INFO: Record<LessonKind, { name: string; blurb: string }> = {
  basics: { name: 'Basics', blurb: 'How games are won.' },
  tactics: { name: 'Tactics', blurb: 'Short, sharp ideas that win material or the game.' },
  strategy: { name: 'Strategy', blurb: 'Plans and habits for every game.' },
  endgame: { name: 'Endgames', blurb: 'Finish the job when few pieces are left.' },
};

/** Arrows to draw: [from, to] squares. */
export type Arrow = [string, string];

export interface ReadStep {
  type: 'read';
  title: string;
  text: string;
  fen?: string;
  arrows?: Arrow[];
  /** Squares to light up. */
  marks?: string[];
}

export interface FindStep {
  type: 'find';
  title: string;
  /** What to look for. */
  text: string;
  fen: string;
  /** Moves (UCI) that solve it. The first is the main line's. */
  accept: string[];
  /**
   * The rest of the main line after the first move: the reply, then your next move, and
   * so on. Your later moves must match (or mate at once).
   */
  line?: string[];
  hint: string;
  /** Said when it's solved. */
  done: string;
  /**
   * Checked by the engine (the default): its best move must be one of `accept`. Off for
   * habits with several good moves, where `accept` lists them.
   */
  engine?: boolean;
}

export interface PlayStep {
  type: 'play';
  title: string;
  text: string;
  fen: string;
  /** Win by checkmate, or by making a queen. */
  goal: 'mate' | 'promote';
  /** Within this many of your moves. */
  within: number;
  done: string;
}

export type Step = ReadStep | FindStep | PlayStep;

export interface Lesson {
  id: string;
  kind: LessonKind;
  title: string;
  summary: string;
  steps: Step[];
  /** Puzzles to practice it with afterwards. */
  practice?: Theme;
}

export const LESSONS: Lesson[] = [
  // ------------------------------------------------------------------ basics
  {
    id: 'checkmate',
    kind: 'basics',
    title: 'Check and checkmate',
    summary: 'The goal of every game, and the first patterns to know.',
    practice: 'mate1',
    steps: [
      {
        type: 'read',
        title: 'Check',
        text: 'A king is in check when a piece attacks it. The side in check must get out of it at once: move the king, block the attack, or capture the attacker.',
        fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
        arrows: [['a1', 'a8']],
      },
      {
        type: 'read',
        title: 'Checkmate',
        text: 'Checkmate is a check with no way out. That ends the game. Here the rook gives check on the back row and the king’s own pawns block its escape.',
        fen: '3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',
        marks: ['g8'],
      },
      {
        type: 'find',
        title: 'The back rank',
        text: 'White to move. Find the checkmate.',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        accept: ['d1d8'],
        hint: 'The black king can’t step forward: its pawns are in the way.',
        done: 'Rd8 is checkmate. The pawns that guard the king also trap it.',
      },
      {
        type: 'find',
        title: 'King and queen',
        text: 'White to move. The queen can mate with the king’s help.',
        fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
        accept: ['g1g7'],
        hint: 'Put the queen right next to the black king, where your king protects her.',
        done: 'Qg7 is checkmate: the king guards the queen, and the queen covers every escape.',
      },
      {
        type: 'find',
        title: 'Smothered',
        text: 'White to move. A knight can mate a king boxed in by its own pieces.',
        fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
        accept: ['g5f7'],
        hint: 'Which square can the knight reach that attacks h8?',
        done: 'Nf7 is a smothered mate: the king’s own rook and pawns leave it no room.',
      },
    ],
  },

  // ------------------------------------------------------------------ tactics
  {
    id: 'loose-pieces',
    kind: 'tactics',
    title: 'Loose pieces',
    summary: 'Free material is everywhere in real games. Learn to spot it.',
    practice: 'hanging',
    steps: [
      {
        type: 'read',
        title: 'Count attackers and defenders',
        text: 'Before every move, look for pieces with no defenders: theirs to take, and yours to protect. A piece attacked more times than it is defended is in danger too.',
        fen: 'rnbqkb1r/pppp1ppp/8/4n3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4',
        arrows: [['f3', 'e5']],
      },
      {
        type: 'find',
        title: 'Take it',
        text: 'White to move. Something is free.',
        fen: 'rnbqkb1r/pppp1ppp/8/4n3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4',
        accept: ['f3e5'],
        hint: 'Nothing protects the black knight.',
        done: 'Nxe5 wins a whole knight. Nothing could take back.',
      },
      {
        type: 'find',
        title: 'A loose bishop',
        text: 'White to move. Win a piece.',
        fen: 'rn1qkbnr/ppp1pppp/8/3p4/6b1/5N1P/PPPPPPP1/RNBQKB1R w KQkq - 1 3',
        accept: ['h3g4'],
        hint: 'A pawn can capture too.',
        done: 'hxg4 wins the bishop for free. Pawns make great attackers: they cost the least.',
      },
    ],
  },
  {
    id: 'forks',
    kind: 'tactics',
    title: 'Forks',
    summary: 'One piece attacks two at once. They can only save one.',
    practice: 'fork',
    steps: [
      {
        type: 'read',
        title: 'Two targets',
        text: 'A fork is a single move that attacks two pieces. Knights are the best at it, because they jump and their attacks are hard to see. Forks that include a check are the strongest: the king must move, and the other piece falls.',
        fen: 'r3k3/ppN2ppp/8/8/8/8/PPP2PPP/4K3 b - - 0 1',
        arrows: [
          ['c7', 'a8'],
          ['c7', 'e8'],
        ],
      },
      {
        type: 'find',
        title: 'The knight fork',
        text: 'White to move. Fork the king and rook.',
        fen: 'r3k3/pp3ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1',
        accept: ['d5c7'],
        line: ['e8d7', 'c7a8'],
        hint: 'Find a knight jump that gives check and hits a8.',
        done: 'Nc7+ forks king and rook. After the king moves, Nxa8 wins the rook.',
      },
      {
        type: 'find',
        title: 'The pawn fork',
        text: 'White to move. Even a pawn can fork.',
        fen: '6k1/ppp2ppp/3n1n2/8/3PP3/8/PPP2PPP/1NB3K1 w - - 0 1',
        accept: ['e4e5'],
        line: ['d6c4', 'e5f6'],
        hint: 'Push a pawn into the middle of the two knights.',
        done: 'e5 attacks both knights. Only one can run, and the d4 pawn guards e5.',
      },
    ],
  },
  {
    id: 'pins',
    kind: 'tactics',
    title: 'Pins',
    summary: 'A piece that can’t move without exposing something bigger is stuck.',
    practice: 'pin',
    steps: [
      {
        type: 'read',
        title: 'Stuck in place',
        text: 'A pin is an attack through one piece onto a bigger one behind it. If the piece behind is the king, the pinned piece can’t move at all. Pinned pieces make great targets: attack them again.',
        fen: '4k3/ppp2ppp/3p4/4n3/8/8/PPP2PPP/4R1K1 w - - 0 1',
        arrows: [['e1', 'e8']],
        marks: ['e5'],
      },
      {
        type: 'find',
        title: 'Attack the pinned piece',
        text: 'White to move. The black knight is pinned to its king. Win it.',
        fen: '4k3/ppp2ppp/3p4/4n3/8/8/PPP2PPP/4R1K1 w - - 0 1',
        accept: ['f2f4'],
        hint: 'A pawn can attack the knight, and the knight can’t run.',
        done: 'f4 attacks the pinned knight. It can’t move, so it falls next move.',
      },
      {
        type: 'find',
        title: 'Pin the queen',
        text: 'White to move. Win the queen.',
        fen: '4k3/3q1ppp/8/8/P7/3B4/5PPP/4K2R w K - 0 1',
        accept: ['d3b5'],
        hint: 'Line your bishop up with the queen and the king behind her.',
        done: 'Bb5 pins the queen to the king. She can take the bishop, but the a-pawn takes back.',
      },
    ],
  },
  {
    id: 'skewers',
    kind: 'tactics',
    title: 'Skewers',
    summary: 'Attack the big piece, win the one behind it.',
    practice: 'skewer',
    steps: [
      {
        type: 'read',
        title: 'A pin turned around',
        text: 'In a skewer the bigger piece is in front. When it moves out of the way, the piece behind it is lost. Checks make the best skewers.',
        fen: '8/8/2k3q1/8/8/8/5PPP/R5K1 w - - 0 1',
        arrows: [['a1', 'a6']],
      },
      {
        type: 'find',
        title: 'Through the king',
        text: 'White to move. Win the queen.',
        fen: '8/8/2k3q1/8/8/8/5PPP/R5K1 w - - 0 1',
        accept: ['a1a6'],
        line: ['c6d5', 'a6g6'],
        hint: 'Check the king along the row it shares with the queen.',
        done: 'Ra6+ skewers king and queen. The king steps away and the rook takes the queen.',
      },
    ],
  },
  {
    id: 'discovered',
    kind: 'tactics',
    title: 'Discovered attacks',
    summary: 'Move one piece and unleash another.',
    practice: 'discovered',
    steps: [
      {
        type: 'read',
        title: 'Two attacks in one move',
        text: 'When a piece moves off a line, the piece behind it may suddenly attack. If the moving piece makes a threat too, that is two threats at once. A discovered check is the strongest of all.',
        fen: '8/2q3kp/6p1/8/3N4/8/1B3PPP/6K1 w - - 0 1',
        arrows: [['b2', 'g7']],
      },
      {
        type: 'find',
        title: 'Discovered check',
        text: 'White to move. Win the queen.',
        fen: '8/2q3kp/6p1/8/3N4/8/1B3PPP/6K1 w - - 0 1',
        accept: ['d4e6', 'd4b5'],
        hint: 'Move the knight off the bishop’s diagonal so it hits the queen.',
        done: 'The bishop gives check and the knight hits the queen. Black can’t deal with both.',
      },
    ],
  },
  {
    id: 'back-rank',
    kind: 'tactics',
    title: 'Back rank danger',
    summary: 'A castled king with no air is one check from losing.',
    practice: 'backrank',
    steps: [
      {
        type: 'read',
        title: 'Give your king air',
        text: 'After castling, the pawns in front of the king keep it safe. But if a rook or queen reaches the back row, those same pawns trap it. A small pawn move (h3 or g3) gives the king a square to escape to.',
        fen: '4r1k1/5ppp/8/8/R7/8/5PPP/6K1 w - - 0 1',
        arrows: [['e8', 'e1']],
      },
      {
        type: 'find',
        title: 'Stop the mate',
        text: 'White to move. Black threatens Re1 checkmate. Stop it.',
        fen: '4r1k1/5ppp/8/8/R7/8/5PPP/6K1 w - - 0 1',
        accept: ['h2h3', 'g2g3', 'h2h4', 'g2g4', 'a4a1', 'g1f1'],
        engine: false,
        hint: 'Make an escape square, or guard the back row.',
        done: 'Now the king has room, or the back row is covered. Re1 isn’t mate anymore.',
      },
      {
        type: 'find',
        title: 'Use it',
        text: 'White to move. Black forgot to give the king air.',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        accept: ['d1d8'],
        hint: 'Go to the back row.',
        done: 'Rd8 is checkmate. Always check whether the back row is safe, for both kings.',
      },
    ],
  },

  // ------------------------------------------------------------------ strategy
  {
    id: 'opening',
    kind: 'strategy',
    title: 'Opening habits',
    summary: 'Center, develop, castle: the first moves of every good game.',
    steps: [
      {
        type: 'read',
        title: 'Three habits',
        text: 'In the opening: put a pawn or two in the center, bring out your knights and bishops, and castle. Move each piece once if you can, and keep the queen home for now.',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        marks: ['d4', 'e4', 'd5', 'e5'],
      },
      {
        type: 'find',
        title: 'Take the center',
        text: 'White to move. Make a good first move.',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        accept: ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
        engine: false,
        hint: 'A center pawn, or a knight toward the center.',
        done: 'Good. Moves like e4, d4 and Nf3 fight for the center from move one.',
      },
      {
        type: 'find',
        title: 'Develop',
        text: 'White to move. Bring out a piece.',
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        accept: ['g1f3', 'b1c3', 'f1c4', 'f1b5'],
        engine: false,
        hint: 'Knights before bishops is a good rule.',
        done: 'Each new piece in play makes the next plan easier.',
      },
      {
        type: 'find',
        title: 'Castle',
        text: 'White to move. Make your king safe.',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5',
        accept: ['e1g1'],
        engine: false,
        hint: 'One move moves the king and a rook.',
        done: 'Castled: the king is tucked away and the rook is ready to join the fight.',
      },
    ],
  },
  {
    id: 'open-files',
    kind: 'strategy',
    title: 'Rooks and open files',
    summary: 'Rooks need open lines. Give them one.',
    steps: [
      {
        type: 'read',
        title: 'Open lines',
        text: 'A file with no pawns on it is open. A rook there controls the whole line and can reach the other side’s second row, where it attacks pawns and boxes in the king.',
        fen: 'r4rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R4RK1 w - - 0 12',
        marks: ['d1', 'd8', 'e1', 'e8'],
      },
      {
        type: 'find',
        title: 'Take the file',
        text: 'White to move. Put a rook on an open file.',
        fen: 'r4rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R4RK1 w - - 0 12',
        accept: ['a1d1', 'f1d1', 'a1e1', 'f1e1'],
        engine: false,
        hint: 'The d- and e-files have no pawns.',
        done: 'A rook on an open file is often worth more than a pawn.',
      },
    ],
  },
  {
    id: 'trades',
    kind: 'strategy',
    title: 'When to trade',
    summary: 'Ahead? Trade pieces. Behind? Keep them.',
    steps: [
      {
        type: 'read',
        title: 'Simplify when ahead',
        text: 'Every trade makes an extra piece count for more. When you are ahead, trade pieces (not pawns) and head for an endgame. When you are behind, avoid trades and look for chances.',
      },
      {
        type: 'find',
        title: 'Trade down',
        text: 'White to move. You have an extra knight. Offer a trade that makes winning simple.',
        fen: '3r2k1/5pp1/7p/8/8/2N5/5PPP/3R2K1 w - - 0 1',
        accept: ['d1d8'],
        engine: false,
        hint: 'Trade the rooks.',
        done: 'Rxd8+ trades rooks. Knight and pawns against pawns is an easy win.',
      },
    ],
  },

  // ------------------------------------------------------------------ endgame
  {
    id: 'queen-mate',
    kind: 'endgame',
    title: 'Mate with a queen',
    summary: 'King and queen against a lone king: push it to the edge, then mate.',
    steps: [
      {
        type: 'read',
        title: 'Box it in',
        text: 'Use the queen to shrink the king’s box, a knight’s move away from it. When it reaches the edge, bring your king close and mate. Careful: if the king has no moves but isn’t in check, it’s stalemate, a draw.',
        fen: '8/8/8/4k3/8/8/8/4K2Q w - - 0 1',
      },
      {
        type: 'play',
        title: 'Your turn',
        text: 'Checkmate the black king within 20 moves.',
        fen: '8/8/8/4k3/8/8/8/4K2Q w - - 0 1',
        goal: 'mate',
        within: 20,
        done: 'Checkmate! That pattern wins every time.',
      },
    ],
  },
  {
    id: 'rook-mate',
    kind: 'endgame',
    title: 'Mate with a rook',
    summary: 'Slower than the queen, but the same idea: a box that shrinks.',
    steps: [
      {
        type: 'read',
        title: 'Rook and king together',
        text: 'The rook cuts the king off along a row or file. Your king walks up to face it, and when the kings stand opposite each other, a rook check pushes it back one row. Repeat to the edge.',
        fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
      },
      {
        type: 'play',
        title: 'Your turn',
        text: 'Checkmate the black king within 35 moves.',
        fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
        goal: 'mate',
        within: 35,
        done: 'Checkmate with a rook! You can now win any game where you keep one.',
      },
    ],
  },
  {
    id: 'pawn-endgame',
    kind: 'endgame',
    title: 'King and pawn',
    summary: 'Walk your pawn home with the king in front.',
    practice: 'endgame',
    steps: [
      {
        type: 'read',
        title: 'King in front',
        text: 'With a king and a pawn against a lone king, put your king in front of the pawn, not behind it. When your king reaches the sixth row ahead of the pawn, the pawn queens.',
        fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
      },
      {
        type: 'play',
        title: 'Your turn',
        text: 'Make a queen within 12 moves.',
        fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
        goal: 'promote',
        within: 12,
        done: 'A new queen! The king led the way.',
      },
    ],
  },
];

export const lessonById = (id: string): Lesson | undefined => LESSONS.find((l) => l.id === id);
