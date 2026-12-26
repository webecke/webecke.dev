/**
 * The Bonus Boxes' awards, one for each title in the order given, each with everyone who tied
 * for it: a tie shares one card, so there are never more than three and they always fit the
 * TV (FinalStandings.tsx; tests/quest-tv-fit.test.ts).
 */
export function awardGroups<T extends { title: string }>(bonus: T[]): { title: string; who: T[] }[] {
  const groups: { title: string; who: T[] }[] = [];
  for (const b of bonus) {
    const g = groups.find((x) => x.title === b.title);
    if (g) g.who.push(b);
    else groups.push({ title: b.title, who: [b] });
  }
  return groups;
}
