/**
 * Gradient and shape ids for a Quest board's `<defs>`. Each board gets its own prefix,
 * so two boards on one page (the TV's and a phone's mini-map) never share an id.
 */
import { createContext, useContext, useId } from 'react';

const Prefix = createContext('qb');

export const BoardIdsProvider = Prefix.Provider;

/** A prefix for this board's ids, safe inside `url(#…)`. */
export function useNewBoardPrefix(): string {
  return 'qb' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
}

/** This board's ids: `id('sky')` for a definition, `url('sky')` to use it. */
export function useBoardIds() {
  const p = useContext(Prefix);
  return {
    id: (name: string) => `${p}-${name}`,
    url: (name: string) => `url(#${p}-${name})`,
    href: (name: string) => `#${p}-${name}`,
  };
}
