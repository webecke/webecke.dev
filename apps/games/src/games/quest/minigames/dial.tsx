/** Dial on the phones and the TV (shared/quest/minigames/dial.ts). */
import { Avatar, Button, Input, cn } from '@webecke/ui';
import { Check, Lock, LockOpen } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { computerClue, type DialData, type DialView } from '../../../../shared/quest/minigames/dial';
import { CARDS } from '../../../../shared/tuned/cards';
import { RulesPractice } from '../kits/practice';
import { PRACTICE_COMPUTER } from '../kits/practice-run';
import { CLUE_MAX, DIAL_MAX, tidyClue } from '../../../../shared/tuned/online';
import { Dial, NEEDLE_COLORS } from '../../tuned/Dial';
import type { ActivityCtx } from '../../../../shared/party/activity';
import { screenNow } from '../../../party/clock';
import { Panel, nameOf, useClockBeeps, useSecondsLeft, type MinigameProps, type MinigameScreens, type PracticeProps } from './types';


function DialPhone(p: MinigameProps) {
  const v = p.view as DialView;
  const giving = p.you === v.giver;
  const left = useSecondsLeft(v.endsIn);
  const [clue, setClue] = useState('');
  const [needle, setNeedle] = useState(DIAL_MAX / 2);
  const locked = v.needle !== null;
  const giver = nameOf(p, v.giver);

  if (v.phase === 'clue') {
    if (!giving)
      return (
        <Panel>
          <Dial signal={null} needle={null} left={v.card.left} right={v.card.right} />
          <p className="text-center text-lg">{giver} is thinking of a clue…</p>
        </Panel>
      );
    const submit = (e: FormEvent) => {
      e.preventDefault();
      if (tidyClue(clue)) p.send({ t: 'clue', text: clue });
    };
    return (
      <Panel>
        <p className="text-center font-semibold">You see the signal. Give a clue that points to it.</p>
        <Dial signal={v.signal} needle={null} left={v.card.left} right={v.card.right} />
        <form onSubmit={submit} className="flex gap-2">
          <Input value={clue} onChange={(e) => setClue(e.target.value)} maxLength={CLUE_MAX} placeholder="Your clue" aria-label="Your clue" autoFocus />
          <Button type="submit" disabled={p.disabled || !tidyClue(clue)}>
            Send
          </Button>
        </form>
        {left !== null && <p className="text-muted-foreground text-center text-sm">{left} seconds · no numbers</p>}
      </Panel>
    );
  }

  if (v.phase === 'tune') {
    if (giving)
      return (
        <Panel>
          <Clue v={v} giver={giver} />
          <Dial signal={v.signal} known needle={null} left={v.card.left} right={v.card.right} />
          <p className="text-center">
            {v.locked.length} of {p.players.length - 1} locked in
          </p>
        </Panel>
      );
    return (
      <Panel>
        <Clue v={v} giver={giver} />
        <Dial signal={null} needle={locked ? v.needle : needle} onTune={locked ? undefined : setNeedle} left={v.card.left} right={v.card.right} />
        {locked ? (
          <Button size="lg" variant="outline" onClick={() => p.send({ t: 'unlock' })} disabled={p.disabled}>
            <LockOpen /> Unlock
          </Button>
        ) : (
          <Button size="lg" onClick={() => p.send({ t: 'lock', at: Math.round(needle) })} disabled={p.disabled}>
            <Lock /> Lock it in
          </Button>
        )}
        {left !== null && <p className="text-muted-foreground text-center text-sm">{left} seconds</p>}
      </Panel>
    );
  }

  return (
    <Panel>
      <Clue v={v} giver={giver} />
      <Dial signal={v.signal} known={giving} needle={v.needle} needles={needlesOf(p, v)} left={v.card.left} right={v.card.right} />
    </Panel>
  );
}

const needlesOf = (p: MinigameProps, v: DialView) =>
  (v.needles ?? []).map((n, i) => ({ key: n.seat, name: nameOf(p, n.seat), at: n.at, points: n.points, color: NEEDLE_COLORS[i % NEEDLE_COLORS.length]!, picture: p.people[n.seat]?.picture ?? null }));

function Clue({ v, giver, big }: { v: DialView; giver: string; big?: boolean }) {
  return (
    <div className="text-center">
      <p className={cn('opacity-75', big ? 'text-2xl' : 'text-sm')}>{giver}’s clue</p>
      <p className={cn('font-heading font-bold text-balance', big ? 'text-6xl' : 'text-3xl')}>{v.clue ? `“${v.clue}”` : 'No clue!'}</p>
    </div>
  );
}

function DialTv(p: MinigameProps) {
  const v = p.view as DialView;
  const left = useSecondsLeft(v.endsIn);
  // The clue's and the tuning's alerts: 10 seconds, the last 5, and time's up.
  const endAt = useMemo(() => (v.phase === 'clue' || v.phase === 'tune' ? screenNow() + v.endsIn : null), [v]);
  useClockBeeps(endAt, v.phase);
  const giver = nameOf(p, v.giver);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-8 text-center">
      {v.phase === 'clue' ? (
        <p className="font-heading text-6xl font-bold">{giver} is giving a clue…</p>
      ) : (
        <Clue v={v} giver={giver} big />
      )}
      <Dial
        big
        bands={v.phase === 'reveal' || v.phase === 'done'}
        signal={v.phase === 'reveal' || v.phase === 'done' ? v.signal : null}
        needle={null}
        needles={v.phase === 'reveal' || v.phase === 'done' ? needlesOf(p, v) : undefined}
        left={v.card.left}
        right={v.card.right}
        className="w-full max-w-5xl"
      />
      {v.phase === 'tune' && (
        <ul className="flex flex-wrap justify-center gap-3">
          {p.players
            .filter((k) => k !== v.giver)
            .map((k) => (
              <li key={k} className={cn('flex items-center gap-2 rounded-full px-4 py-2 text-2xl', v.locked.includes(k) ? 'bg-emerald-500/25' : 'bg-white/10 opacity-70')}>
                <Avatar name={nameOf(p, k)} src={p.people[k]?.picture ?? null} className="size-10" />
                {nameOf(p, k)}
                {v.locked.includes(k) && <Check className="size-6" />}
              </li>
            ))}
        </ul>
      )}
      {left !== null && v.phase !== 'reveal' && v.phase !== 'done' && <p className="text-3xl tabular-nums opacity-80">{left}</p>}
    </div>
  );
}

/**
 * Practice: you tune, to a clue from the computer (it sees the signal and says how far
 * toward an end it is). The phone has the dial and the clue, so no TV. The rules run on
 * this phone only.
 */
function DialPractice({ p }: { p: PracticeProps }) {
  const setup = (d: DialData, ctx: ActivityCtx): DialData => {
    const given = { ...d, giver: PRACTICE_COMPUTER };
    const c = p.game.apply(given, PRACTICE_COMPUTER, { t: 'clue', text: computerClue(CARDS[d.card]!, d.signal) }, ctx);
    return 'error' in c ? given : (c.data as DialData);
  };
  return <RulesPractice p={p} Phone={DialPhone} others={[PRACTICE_COMPUTER]} setup={setup} />;
}

const screens: MinigameScreens = { Phone: DialPhone, Tv: DialTv, Practice: (p) => <DialPractice p={p} /> };
export default screens;
