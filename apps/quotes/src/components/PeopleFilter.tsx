/** Show only quotes with a part by someone picked here (any of them). */
import { Avatar, Button } from '@webecke/ui';
import { Users, X } from 'lucide-react';
import type { NamedPerson } from '../people';

export function PeopleFilter({ people, selected, onChange, onManage }: { people: NamedPerson[]; selected: ReadonlySet<string>; onChange: (selected: Set<string>) => void; onManage: () => void }) {
  const quoted = people.filter((p) => p.quotes > 0);

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  }

  return (
    <div role="group" aria-label="Show quotes by" className="flex flex-wrap items-center gap-2">
      {quoted.map((p) => (
        <Button key={p.id} variant={selected.has(p.id) ? 'default' : 'outline'} className="max-w-full gap-2 rounded-full pr-4 pl-1.5" aria-pressed={selected.has(p.id)} onClick={() => toggle(p.id)}>
          <Avatar name={p.label} src={p.picture} className="size-8" />
          <span className="truncate">{p.label}</span>
          <span className="opacity-75" aria-label={p.quotes === 1 ? '1 quote' : `${p.quotes} quotes`}>
            {p.quotes}
          </span>
        </Button>
      ))}
      {selected.size > 0 && (
        <Button variant="secondary" className="rounded-full" onClick={() => onChange(new Set())}>
          <X /> Show everyone
        </Button>
      )}
      <Button variant="secondary" className="rounded-full" onClick={onManage}>
        <Users /> Edit names
      </Button>
    </div>
  );
}
