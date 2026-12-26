/**
 * Wordwood Race on the phones and the TV (shared/quest/minigames/wordwood.ts): Wordwood's
 * own grid and word list, on the small grid made from the race's seed. Drag across a word,
 * or tap its first letter and then its last; no hints. The words found are kept on the phone
 * while the race is on (kits/saved.ts), so a reload carries on.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { wordAt, type Cell } from '../../../../shared/wordwood';
import { lineOf, wordwoodPuzzle } from '../../../../shared/quest/minigames/wordwood';
import { haptic } from '../../waddle/haptics';
import { Board, type Outcome } from '../../wordwood/Board';
import { WordList } from '../../wordwood/WordList';
import { puzzleRaceScreens, type PuzzlePlayProps } from '../kits/race';
import { loadPuzzle, useSavedPuzzle } from '../kits/saved';

function Play({ seed, playing, onProgress, onSolve }: PuzzlePlayProps) {
  const puzzle = useMemo(() => wordwoodPuzzle(seed), [seed]);
  // Found words and the order they were found in; saved as the words, in that order.
  const [found, setFound] = useState<Map<string, number>>(() => {
    const raw = loadPuzzle('wordwood', seed);
    const words = Array.isArray(raw) ? raw.filter((w, i): w is string => puzzle.words.some((p) => p.word === w) && raw.indexOf(w) === i) : [];
    return new Map(words.map((w, i) => [w, i]));
  });
  const saved = useMemo(() => [...found.keys()], [found]);
  useSavedPuzzle('wordwood', seed, saved);
  const [justFound, setJustFound] = useState<string | null>(null);
  const total = puzzle.words.length;
  const done = found.size === total;
  const told = useRef(false);

  useEffect(() => {
    onProgress(found.size / total);
    if (!done || told.current) return;
    told.current = true;
    haptic('celebrate');
    onSolve(puzzle.words.map(lineOf));
    // Only the words found matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found]);

  function pick(line: Cell[]): Outcome {
    if (!playing) return 'miss';
    const p = wordAt(puzzle, line);
    if (!p) {
      if (line.length > 1) haptic('buzz');
      return 'miss';
    }
    if (found.has(p.word)) return 'again';
    setFound((f) => new Map(f).set(p.word, f.size));
    setJustFound(p.word);
    haptic('tick');
    return 'found';
  }

  return (
    <div className="mx-auto flex w-full max-w-[min(24rem,calc(100svh_-_15rem))] flex-col gap-3">
      <Board puzzle={puzzle} found={found} hint={null} disabled={!playing && !done} done={done} onPick={pick} />
      <WordList puzzle={puzzle} found={found} hinted={null} justFound={justFound} paused={false} />
    </div>
  );
}

export default puzzleRaceScreens({ Play });
