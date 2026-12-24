/**
 * Spellweave's leaderboards, for signed-in people (worker/weave.ts reads them from
 * everyone's account save, so winning a level is all it takes to be on them). The parts
 * are the shared ones in components/Leaderboard.tsx; names and pictures are the ones
 * people chose for their webecke.dev account.
 *
 *   /weave/leaderboard          the level each person is on
 *   /weave/leaderboard/stars    stars
 *   /weave/leaderboard/score    total score (the best on each level, added up)
 */
import { Container } from '@webecke/ui';
import { useMemo } from 'react';
import { WEAVE_BOARDS, weaveStats, type WeaveBoard, type WeaveBoardName, type WeaveEntry } from '../../../shared/weave-board';
import { api } from '../../api';
import { BoardList, BoardTabs, EmptyBoard, LeaderboardHeader, SignInPrompt, SignedIn, type RowShows } from '../../components/Leaderboard';
import { syncSaves } from '../../saves';
import { GemArt } from './Art';
import { loadProgress } from './progress';

export const WEAVE_SIGN_IN = 'Sign in to see how far everyone has got, and to get on the leaderboard yourself. Levels you won signed out count once you sign in.';

const TABS: Record<WeaveBoardName, { label: string; title: string; about: string }> = {
  level: { label: 'Level', title: 'Farthest along the map', about: 'The level each person is on: the first one they haven’t won yet. A tie goes to more stars.' },
  stars: { label: 'Stars', title: 'Most stars', about: 'Every star from every level won. A tie goes to whoever is farther along.' },
  score: { label: 'Score', title: 'Highest total score', about: 'Each person’s best score on every level they’ve won, added up.' },
};

export const weaveBoardPath = (board: WeaveBoardName) => (board === 'level' ? '/weave/leaderboard' : `/weave/leaderboard/${board}`);

const n = (x: number) => x.toLocaleString();
const plural = (x: number, one: string) => `${n(x)} ${one}${x === 1 ? '' : 's'}`;

/** What a row shows on each board: the board's own number big, two more under it. */
function show(board: WeaveBoardName, e: WeaveEntry): RowShows {
  if (board === 'stars') return { value: `★ ${n(e.stars)}`, detail: `Level ${n(e.level)}` };
  if (board === 'score') return { value: n(e.score), detail: `Level ${n(e.level)}` };
  return { value: `Level ${n(e.level)}`, detail: `★ ${n(e.stars)}`, note: e.perfect ? plural(e.perfect, 'perfect level') : undefined };
}

export function WeaveLeaderboardPage({ board }: { board: WeaveBoardName }) {
  const tab = TABS[board];
  const tabs = WEAVE_BOARDS.map((b) => ({ id: b, label: TABS[b].label, href: weaveBoardPath(b) }));
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <LeaderboardHeader title="Spellweave leaderboards" back="/weave" backLabel="Back to the Spellweave map" />
      <YourStats />
      <BoardTabs tabs={tabs} current={board} />
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{tab.title}</h3>
        <p className="text-muted-foreground text-sm">{tab.about}</p>
      </div>
      <SignedIn
        prompt={
          <SignInPrompt
            art={
              <span className="flex gap-1">
                <GemArt color={0} className="size-14" />
                <GemArt color={1} className="size-14" />
                <GemArt color={3} className="size-14" />
              </span>
            }
          >
            {WEAVE_SIGN_IN}
          </SignInPrompt>
        }
      >
        <WeaveBoardList board={board} />
        <p className="text-muted-foreground text-center text-xs">Names are the ones people chose for their webecke.dev account.</p>
      </SignedIn>
    </Container>
  );
}

/** Your own numbers, from this phone: they need no sign-in. */
function YourStats() {
  const s = useMemo(() => weaveStats(loadProgress()), []);
  const cells = [
    { label: 'On level', value: n(s.level) },
    { label: 'Stars', value: n(s.stars) },
    { label: '3-star levels', value: n(s.perfect) },
    { label: 'Total score', value: n(s.score) },
  ];
  return (
    <section aria-label="Your Spellweave stats" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {cells.map((c) => (
        <div key={c.label} className="bg-card shadow-card flex flex-col rounded-xl border px-3 py-2">
          <span className="text-muted-foreground text-xs font-medium">{c.label}</span>
          <span className="truncate text-xl font-bold tabular-nums">{c.value}</span>
        </div>
      ))}
    </section>
  );
}

/** A board. Sends this phone's progress up first, so yours is on it. */
export function WeaveBoardList({ board, limit }: { board: WeaveBoardName; limit?: number }) {
  return (
    <BoardList<WeaveEntry>
      board={'weave:' + board}
      load={() =>
        syncSaves()
          .catch(() => 'offline')
          .then(() => api<WeaveBoard>('/api/weave/leaders/' + board))
      }
      limit={limit}
      compact={limit !== undefined}
      empty={<EmptyBoard art={<GemArt color={2} className="size-14" />}>Nobody’s won a level yet. Be the first!</EmptyBoard>}
      show={(e) => show(board, e)}
    />
  );
}
