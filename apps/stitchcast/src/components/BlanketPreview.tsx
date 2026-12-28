import { matchYarn, rangeLabel, type DayEntry, type YarnRange } from '../../shared/stitchcast';
import { formatDay } from '../dates';

const PREVIEW_ROWS = 18;

export function BlanketPreview({
  entries,
  ranges,
  expanded,
  onToggle,
}: {
  entries: DayEntry[];
  ranges: YarnRange[];
  expanded: boolean;
  onToggle: () => void;
}) {
  if (entries.length === 0) {
    return (
      <div className="blanket-preview text-muted-foreground px-4 py-8 text-center text-sm">
        Log a day's high and a yarn stripe will appear here.
      </div>
    );
  }

  const oldestFirst = [...entries].sort((a, b) => a.entryDate.localeCompare(b.entryDate));
  const shown = expanded ? oldestFirst : oldestFirst.slice(0, PREVIEW_ROWS);
  const stripe = 10;
  const height = shown.length * stripe;

  return (
    <div className="flex flex-col gap-2">
      <div className={`blanket-preview ${expanded ? 'max-h-80 overflow-y-auto' : ''}`}>
        <svg viewBox={`0 0 320 ${height}`} className="block h-auto w-full" role="img" aria-label="Blanket stripes in date order">
          {shown.map((entry, i) => {
            const yarn = matchYarn(entry.highTemp, ranges);
            const fill = yarn?.colorHex ?? '#c4b8aa';
            const y = i * stripe;
            return (
              <g key={entry.id}>
                <title>
                  {formatDay(entry.entryDate)} · {entry.highTemp}°F · {yarn ? `${yarn.yarnName} (${rangeLabel(yarn.minTemp, yarn.maxTemp)})` : 'No matching yarn'}
                  {entry.crocheted ? '' : ' · still to crochet'}
                </title>
                {entry.crocheted ? (
                  <rect x="0" y={y} width="320" height={stripe - 1} fill={fill} />
                ) : (
                  <rect x="1" y={y + 1} width="318" height={stripe - 3} fill={fill} fillOpacity="0.38" stroke={fill} strokeWidth="1.5" strokeDasharray="6 4" />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      {entries.length > PREVIEW_ROWS && (
        <button type="button" className="text-primary min-h-11 text-left text-sm font-semibold" onClick={onToggle}>
          {expanded ? 'Show fewer stripes' : `Show all ${entries.length} stripes`}
        </button>
      )}
    </div>
  );
}
