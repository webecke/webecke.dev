/** The shared list of people with names and goats to show, and finding someone to pick. */
import type { WebeckePerson } from '@webecke/sdk';
import { usePeople, usePeopleSearch, useUser } from '@webecke/sdk/react';
import { useMemo } from 'react';
import { cleanName, type Person, type Speaker } from '../shared/quotes';

export interface NamedPerson extends Person {
  label: string;
  picture: string | null;
}

/** Someone picked in a form: what to send, and what to show. */
export interface Picked {
  key: string;
  speaker: Speaker;
  label: string;
  picture: string | null;
}

export const fold = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** Accounts store only an id, so their names and goats are looked up here. */
export function useNamedPeople(people: Person[]): NamedPerson[] {
  const { user } = useUser();
  const { people: accounts, loading } = usePeople(people.flatMap((p) => p.userId ?? []));
  return useMemo(
    () =>
      people
        .map((p) => {
          const account: Pick<WebeckePerson, 'name' | 'picture'> | null | undefined = p.userId === null ? null : p.userId === user?.id ? user : accounts[p.userId];
          return { ...p, label: p.name ?? account?.name ?? (loading ? '…' : 'Someone'), picture: account?.picture ?? null };
        })
        .sort((a, b) => a.label.localeCompare(b.label)),
    [people, accounts, loading, user],
  );
}

export const pickPerson = (p: NamedPerson): Picked => ({ key: p.id, speaker: { id: p.id }, label: p.label, picture: p.picture });
const pickAccount = (a: Pick<WebeckePerson, 'id' | 'name' | 'picture'>): Picked => ({ key: `account:${a.id}`, speaker: { userId: a.id }, label: a.name, picture: a.picture });

/**
 * Who matches the typed text: people on the list, then accounts that aren't on it yet.
 * The search never returns the person searching, so they're added here. With no text,
 * the people quoted most.
 */
export function useMatches(text: string, people: NamedPerson[]) {
  const { user } = useUser();
  const query = fold(text);
  const search = usePeopleSearch(query);
  const listed = new Set(people.map((p) => p.userId));
  const me = user && !listed.has(user.id) ? [pickAccount(user)] : [];

  if (!query) {
    const top = [...people].sort((a, b) => b.quotes - a.quotes).slice(0, 6);
    return { matches: [...top.map(pickPerson), ...me], newName: null, loading: false, error: null };
  }
  const found = new Set(search.people.map((a) => a.id));
  const matches = [
    // `found` too: an exact email finds someone whose name doesn't match.
    ...people.filter((p) => fold(p.label).includes(query) || (p.userId && found.has(p.userId))).map(pickPerson),
    ...me.filter((m) => fold(m.label).includes(query)),
    ...search.people.filter((a) => !listed.has(a.id)).map(pickAccount),
  ];
  const name = cleanName(text);
  const taken = name === null || name.includes('@') || matches.some((m) => fold(m.label) === query);
  return { matches, newName: taken ? null : name, loading: search.loading, error: search.error };
}

export const pickNewName = (name: string): Picked => ({ key: `new:${fold(name)}`, speaker: { name }, label: name, picture: null });
