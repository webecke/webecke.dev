/**
 * Where a request is on its way from asked to live, like a delivery tracker:
 * done steps ticked, the current one marked (amber when it waits on the builder),
 * the rest still to come. `compact` is one wrapping line for the top of a phone screen.
 */
import type { Status } from '../../shared/build';
import { STATUS_LABEL, statusClass, TRACK, trackIndex } from '../status';

export function StatusTrack({ status, compact = false }: { status: Status; compact?: boolean }) {
  const at = trackIndex(status);
  // Declined and closed leave the track; the status alone says where it ended. The full
  // tracker sits under the status label, so it adds nothing there.
  if (at === null) return compact ? <p className={statusClass(status)}>[{STATUS_LABEL[status]}]</p> : null;
  const waitsOnYou = status === 'question' || status === 'review';
  const finished = status === 'live';

  const stepClass = (i: number) =>
    i < at || (finished && i === at) ? 'text-muted-foreground' : i === at ? (waitsOnYou ? 'amber font-bold' : 'text-foreground font-bold') : 'text-muted-foreground opacity-60';
  const label = (i: number) => (i === 1 && status === 'question' ? 'bot asked you something' : TRACK[i]!.label);

  if (compact) {
    return (
      <ol aria-label="Progress" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        {TRACK.map((t, i) => (
          <li key={t.status} aria-current={i === at ? 'step' : undefined} className={`flex items-center gap-2 ${stepClass(i)}`}>
            {i > 0 && (
              <span aria-hidden="true" className="text-muted-foreground opacity-60">
                ›
              </span>
            )}
            {i === at && !finished ? `[${label(i)}]` : label(i)}
          </li>
        ))}
      </ol>
    );
  }

  return (
    <ol aria-label="Progress" className="flex flex-col gap-1 text-sm">
      {TRACK.map((t, i) => (
        <li key={t.status} aria-current={i === at ? 'step' : undefined} className={`flex gap-2 ${stepClass(i)}`}>
          <span aria-hidden="true">{i < at || finished ? '[x]' : i === at ? '[>]' : '[ ]'}</span>
          <span>
            {label(i)}
            <span className="sr-only">{i < at || finished ? ' (done)' : i === at ? ' (now)' : ' (to come)'}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
