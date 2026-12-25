/** How full the belt is: a dot for each seat, filled for each piece riding and ringed for each waiting to get on. */
export function BeltCount({ riding, waiting, capacity }: { riding: number; waiting: number; capacity: number }) {
  const taken = riding + waiting;
  const full = taken >= capacity;
  return (
    <div
      className="flex items-center gap-2"
      aria-label={`Belt: ${taken} of ${capacity} seats taken${waiting ? `, ${waiting} waiting to get on` : ''}`}
      role="img"
    >
      <span className="text-muted-foreground text-sm font-medium">Belt</span>
      <span className="flex gap-1">
        {Array.from({ length: capacity }, (_, i) => (
          <span
            key={i}
            className={`size-3.5 rounded-full border-2 ${
              i < riding
                ? full
                  ? 'border-destructive bg-destructive'
                  : 'border-primary bg-primary'
                : i < taken
                  ? full
                    ? 'border-destructive'
                    : 'border-primary'
                  : 'border-border'
            }`}
          />
        ))}
      </span>
      <span className={`text-sm font-semibold tabular-nums ${full ? 'text-destructive' : ''}`}>
        {taken}/{capacity}
      </span>
    </div>
  );
}
