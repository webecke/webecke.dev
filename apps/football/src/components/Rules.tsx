/** How scoring works, in plain words. */
import { ChevronDown } from 'lucide-react';

const ROWS: [string, string, string][] = [
  ['🏈', 'Touchdown: 6', 'You picked the winner.'],
  ['➕', 'Extra point: +1', 'And your margin was within 7 of the real one.'],
  ['✌️', 'Two-point conversion: +2', 'Within 3 instead.'],
  ['🥅', 'Field goal: 3', 'Wrong winner, but your margin was within 7 anyway.'],
  ['🥊', 'The belt: 3', 'Your team got knocked out? Whoever beat them carries your pick. If they win, you get 3.'],
  ['🛡️', 'Safety: 2', 'A pick made or changed after a game above it in the bracket kicked off. 2 if it wins, no margin.'],
];

/** Folded away on phones (tap to open); open from the start on wide screens. */
export function Rules() {
  return (
    <>
      <details className="bg-card shadow-card group rounded-xl border lg:hidden">
        <summary className="font-heading flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-4 text-lg leading-tight font-semibold [&::-webkit-details-marker]:hidden">
          How scoring works
          <ChevronDown className="text-muted-foreground size-5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="px-4 pb-5">
          <RulesBody />
        </div>
      </details>
      <section className="bg-card shadow-card hidden rounded-xl border p-6 lg:block">
        <h2 className="font-heading mb-4 text-lg leading-tight font-semibold">How scoring works</h2>
        <RulesBody />
      </section>
    </>
  );
}

function RulesBody() {
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {ROWS.map(([icon, title, text]) => (
          <li key={title} className="flex gap-3">
            <span className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-full text-xl" aria-hidden>
              {icon}
            </span>
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-muted-foreground text-sm">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-sm">
        Later bracket rounds count more: semifinals ×2, the championship and Super Bowl ×4, so each round is worth about the same. Picks close at kickoff, and
        everyone’s picks show once a game starts. Ties go to whoever was closest on margins overall.
      </p>
      <p className="text-muted-foreground text-sm">
        <span className="text-foreground font-semibold">All-Around:</span> each contest’s leader gets 100, and everyone else their share of the leader’s points
        (half the points, 50). Add up all three.
      </p>
    </div>
  );
}
