/**
 * Bits the map and a level share: a level's goals, drawn and said, and a row of stars.
 */
import { cn } from '@webecke/ui';
import { Check, Star } from 'lucide-react';
import { KIND_NAMES, levelGoals, type Goal, type Level } from '../../../shared/weave';
import { GemArt, GlyphArt, HexArt, MatchShapeArt, RelicArt, StormArt } from './Art';

/** What a goal asks, in words, with `left` of it still to do. */
export function goalText(goal: Goal, left: number): string {
  switch (goal.kind) {
    case 'score':
      return left > 0 ? `Score ${goal.target.toLocaleString()}` : 'Score reached';
    case 'gems':
      return `${left} ${KIND_NAMES[goal.color]} gem${left === 1 ? '' : 's'}`;
    case 'hex':
      return `${left} hex stone${left === 1 ? '' : 's'}`;
    case 'glyph':
      return `${left} glyph${left === 1 ? '' : 's'}`;
    case 'relic':
      return `${left} relic${left === 1 ? '' : 's'}`;
  }
}

/** A level's goals as one sentence, for the map and screen readers. */
export function levelSentence(level: Level): string {
  const parts = levelGoals(level).map((g) => {
    switch (g.kind) {
      case 'score':
        return `score ${g.target.toLocaleString()}`;
      case 'gems':
        return `clear ${g.count} ${KIND_NAMES[g.color]} gems`;
      case 'hex':
        return `break ${g.count} hex stone${g.count === 1 ? '' : 's'}`;
      case 'glyph':
        return `fade ${g.count} glyph${g.count === 1 ? '' : 's'}`;
      case 'relic':
        return `bring down ${g.count} relic${g.count === 1 ? '' : 's'}`;
    }
  });
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]!;
  const sentence = `${list[0]!.toUpperCase()}${list.slice(1)} in ${level.moves} moves.`;
  // A score level plays every move (see playsOut in weave.ts).
  return levelGoals(level).every((g) => g.kind === 'score') ? `${sentence} Every move scores toward more stars.` : sentence;
}

function GoalIcon({ goal, className }: { goal: Goal; className?: string }) {
  if (goal.kind === 'gems') return <GemArt color={goal.color} className={className} />;
  if (goal.kind === 'hex') return <HexArt hp={1} className={className} />;
  if (goal.kind === 'glyph') return <GlyphArt layers={2} className={cn('rounded-md bg-[#0c211b]', className)} />;
  if (goal.kind === 'relic') return <RelicArt className={className} />;
  return <Star className={cn('fill-[#f2c14e] p-0.5 text-[#b07800]', className)} />;
}

/**
 * One goal: its picture and what's left (a score goal shows its target). Done goals get a
 * check. `bump` replays a little hop when the count changes.
 */
export function GoalChip({ goal, left, compact }: { goal: Goal; left: number; compact?: boolean }) {
  const done = left <= 0;
  const value = goal.kind === 'score' ? (compact ? `${Math.round(goal.target / 100) / 10}k` : goal.target.toLocaleString()) : left;
  return (
    <span className="flex items-center gap-1" aria-label={goalText(goal, left)}>
      <GoalIcon goal={goal} className={compact ? 'size-6' : 'size-7'} />
      {done ? (
        <span className="flex size-5 items-center justify-center rounded-full bg-[#3fcf6a] text-white" aria-hidden>
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      ) : (
        <span key={left} className={cn('weave-bump font-bold tabular-nums', compact ? 'text-base' : 'text-lg')} aria-hidden>
          {value}
        </span>
      )}
    </span>
  );
}

/** Three stars, `earned` of them gold. */
export function Stars({ earned, className, size = 'size-4' }: { earned: number; className?: string; size?: string }) {
  return (
    <span className={cn('flex items-center gap-0.5', className)} role="img" aria-label={`${earned} of 3 stars`}>
      {[0, 1, 2].map((n) => (
        <Star key={n} className={cn(size, n < earned ? 'fill-[#f2c14e] text-[#b07800]' : 'fill-current text-black/25 dark:text-white/20')} aria-hidden />
      ))}
    </span>
  );
}

/** How to play, beside the map and beside a level. */
export function WeaveHowTo() {
  return (
    <div className="text-muted-foreground flex flex-col gap-2 text-sm [&_b]:text-foreground [&_kbd]:bg-muted [&_kbd]:text-foreground [&_kbd]:rounded [&_kbd]:px-1.5 [&_kbd]:py-0.5 [&_kbd]:font-mono [&_kbd]:text-xs">
      <p>
        Swap two gems side by side to line up <b>three or more</b> of a kind. Swipe a gem toward its neighbor, or tap one and then the other. Each level has its <b>goals</b> and so many <b>moves</b>; finish the goals to win and open the next level. Moves you have left turn into fire for a bonus.
      </p>
      <p>
        <span className="inline-flex items-center gap-1 align-middle">
          <HexArt hp={1} className="size-5" />
        </span>{' '}
        <b>Hex stones</b> crack when a gem beside them is matched. <GlyphArt layers={1} className="inline size-5 rounded bg-[#0c211b] align-middle" /> <b>Glyphs</b> fade when the gem on them clears. <RelicArt className="inline size-5 align-middle" /> <b>Relics</b> are collected at the bottom of the board. In the last chapters, the hex <b>rises</b> a row every few moves; don't let it reach the top.
      </p>
      <p>A bigger match leaves a charged gem, which goes off when it's matched:</p>
      <ul className="flex flex-col gap-1.5">
        {(
          [
            ['fire', 0, 'Fire', '4 in a line: burns its row or column'],
            ['nova', 1, 'Nova', 'An L or a T: blasts the gems around it'],
            ['wisp', 3, 'Wisp', 'A square: pops its neighbors and flies to a goal'],
            ['storm', 2, 'Storm', '5 in a line: swap it with a gem to strike every gem of that kind'],
          ] as const
        ).map(([shape, color, name, text]) => (
          <li key={shape} className="flex items-center gap-2">
            <MatchShapeArt shape={shape} color={color} className="h-6 w-10 shrink-0" />
            <span>
              <b>{name}</b> · {text}
            </span>
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-2">
        <StormArt className="size-6 shrink-0" />
        <span>Swap two charged gems together for a bigger spell.</span>
      </p>
      <p>
        On a keyboard: arrows move, <kbd>Enter</kbd> picks up a gem, then an arrow swaps it. A hint glows if you wait a while.
      </p>
    </div>
  );
}
