/**
 * A Lowstar fight, /lowstar/floor/<n> (it loads lazily). Turns go by speed; on a hero's
 * turn you pick a monster and Strike or use the Skill, and any hero with a full charge can
 * cut in with an ultimate. Auto plays for you, at 1× or 2×. Winning opens the next floor;
 * heroes who fell sit out the next 3 floors, won or lost.
 *
 * Keys: Q strikes, E uses the skill, ← → pick a monster, A turns Auto on and off.
 * The rules are shared/lowstar/battle.ts.
 */
import { Button, ButtonLink, Container, cn } from '@webecke/ui';
import { ArrowLeft, Bot, Coins, Crown, FastForward, Flag, Gem, HeartPulse, Shield, Sparkles, Swords, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ELEMENT_INFO, ROLE_INFO } from '../../../shared/lowstar/data';
import {
  MAX_SP,
  act,
  autoTurn,
  bestTarget,
  canSkill,
  canUlt,
  foeIntent,
  loadout,
  movePicksFoe,
  startBattle,
  step,
  turnOrder,
  ult,
  type Battle,
  type Fighter,
  type Move,
} from '../../../shared/lowstar/battle';
import { FLOOR_COUNT, makeRng, regionOf } from '../../../shared/lowstar/tower';
import { HERO_BY_ID } from '../../../shared/lowstar/data';
import { fighters, finishFloor, isOpen, statsOf, traitAwake, trinketText, TRINKET_INFO, type FloorResult, type Save } from '../../../shared/lowstar/save';
import { Link, navigate } from '../../router';
import { ElementMark, MonsterArt, Portrait } from './art';
import { NAME, nextFloor, useSave } from './LowstarPages';
import { loadSave } from './storage';
import { usePlayStart } from '../../plays';

const PREFS = 'games:lowstar:prefs';
interface Prefs {
  auto: boolean;
  fast: boolean;
}
function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(globalThis.localStorage?.getItem(PREFS) ?? '{}');
    return { auto: p.auto === true, fast: p.fast === true };
  } catch {
    return { auto: false, fast: false };
  }
}
function savePrefs(p: Prefs) {
  try {
    globalThis.localStorage?.setItem(PREFS, JSON.stringify(p));
  } catch {
    // Not kept; it still works.
  }
}

function newBattle(save: Save, floor: number): Battle | null {
  const ids = fighters(save);
  if (!ids.length) return null;
  return startBattle(
    floor,
    ids.map((id) => loadout(id, statsOf(save, id), traitAwake(save.heroes[id]))),
    (Date.now() ^ (save.fights * 2654435761)) >>> 0,
  );
}

type End = FloorResult & { won: boolean };

interface Float {
  id: number;
  key: string;
  text: string;
  tone: 'dmg' | 'crit' | 'heal' | 'shield' | 'break';
}

export function LowstarFight({ floor }: { floor: number }) {
  const [save, setSave] = useSave();
  const [battle, setBattle] = useState<Battle | null>(() => (isOpen(save, floor) ? newBattle(save, floor) : null));
  // A go is one fight: this floor opening, and each Try again. No fight, no count.
  const [fight, setFight] = useState(0);
  usePlayStart('lowstar', battle ? fight : null);
  const [prefs, setPrefsState] = useState(loadPrefs);
  const [target, setTarget] = useState(0);
  const [floats, setFloats] = useState<Float[]>([]);
  const [hits, setHits] = useState<Record<string, number>>({});
  const [end, setEnd] = useState<End | null>(null);
  const ended = useRef(false);
  const seen = useRef(0);

  const setPrefs = (p: Prefs) => {
    setPrefsState(p);
    savePrefs(p);
  };

  const finish = useCallback(
    (b: Battle, won: boolean) => {
      if (ended.current) return;
      ended.current = true;
      const fallen = b.heroes.filter((h) => h.down).map((h) => h.key);
      const result = finishFloor(loadSave(), floor, won, fallen, makeRng(b.seed ^ 0x9e3779b9));
      setSave(result.save);
      setEnd({ ...result, won });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [floor],
  );

  /** Show a battle that just moved on: numbers float up, the hit ones jolt, the fight may end. */
  const apply = useCallback(
    (b: Battle, before: Battle) => {
      const fresh = b.events.filter((e) => e.id > seen.current);
      seen.current = b.nextEvent - 1;
      const add: Float[] = [];
      const jolt: string[] = [];
      for (const e of fresh) {
        if (!e.key) continue;
        if (e.kind === 'dmg' && e.amount) {
          add.push({ id: e.id, key: e.key, text: String(e.amount), tone: e.crit ? 'crit' : 'dmg' });
          jolt.push(e.key);
        } else if (e.kind === 'heal' && e.amount) add.push({ id: e.id, key: e.key, text: `+${e.amount}`, tone: 'heal' });
        else if (e.kind === 'shield' && e.amount) add.push({ id: e.id, key: e.key, text: `+${e.amount}`, tone: 'shield' });
        else if (e.kind === 'break') add.push({ id: e.id, key: e.key, text: 'Break!', tone: 'break' });
      }
      if (add.length) {
        setFloats((f) => [...f, ...add].slice(-24));
        const ids = new Set(add.map((x) => x.id));
        setTimeout(() => setFloats((f) => f.filter((x) => !ids.has(x.id))), 1200);
      }
      if (jolt.length) setHits((h) => ({ ...h, ...Object.fromEntries(jolt.map((k) => [k, (h[k] ?? 0) + 1])) }));
      // A hero's turn starts with the best monster picked.
      if (b.current !== null && before.current !== b.current) setTarget(bestTarget(b, b.heroes[b.current]));
      else setTarget((t) => (b.foes[t] && !b.foes[t].down ? t : Math.max(0, b.foes.findIndex((f) => !f.down))));
      setBattle(b);
      if (b.result) finish(b, b.result === 'won');
    },
    [finish],
  );

  // The fight runs itself between heroes' turns, and through them on Auto.
  useEffect(() => {
    if (!battle || battle.result || end) return;
    const choosing = battle.current !== null;
    if (choosing && !prefs.auto) return;
    const wait = (choosing ? 450 : 700) / (prefs.fast ? 2.2 : 1);
    const t = setTimeout(() => {
      const b = structuredClone(battle);
      if (b.current === null) step(b);
      else autoTurn(b);
      apply(b, battle);
    }, wait);
    return () => clearTimeout(t);
  }, [battle, prefs.auto, prefs.fast, end, apply]);

  const move = useCallback(
    (m: Move) => {
      if (!battle || battle.current === null || battle.result) return;
      if (m === 'skill' && !canSkill(battle)) return;
      const b = structuredClone(battle);
      act(b, m, target);
      apply(b, battle);
    },
    [battle, target, apply],
  );

  const cutIn = (i: number) => {
    if (!battle || battle.current === null || !canUlt(battle, i)) return;
    const b = structuredClone(battle);
    ult(b, i, target);
    apply(b, battle);
  };

  const pickNext = useCallback(
    (dir: 1 | -1) => {
      if (!battle) return;
      const live = battle.foes.map((f, i) => (f.down ? -1 : i)).filter((i) => i >= 0);
      if (!live.length) return;
      const at = live.indexOf(target);
      setTarget(live[(at + dir + live.length) % live.length]);
    },
    [battle, target],
  );

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if (k === 'q') move('basic');
      else if (k === 'e') move('skill');
      else if (k === 'arrowleft') pickNext(-1);
      else if (k === 'arrowright') pickNext(1);
      else if (k === 'a') setPrefs({ ...prefs, auto: !prefs.auto });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const again = () => {
    const s = loadSave();
    ended.current = false;
    seen.current = 0;
    setEnd(null);
    setFloats([]);
    setBattle(newBattle(s, floor));
    setFight((n) => n + 1);
  };

  if (floor < 1 || floor > FLOOR_COUNT) return <Missing text={`There’s no floor ${floor}. The tower has ${FLOOR_COUNT}.`} />;
  if (!isOpen(save, floor) && !end) return <Missing text={`Floor ${floor} opens once you clear floor ${floor - 1}.`} floor={nextFloor(save)} />;
  if (!battle) return <Missing text="Nobody in your squad is ready to fight. Pick heroes who aren’t hurt, or mend one." />;

  const me = battle.current !== null ? battle.heroes[battle.current] : null;
  const order = turnOrder(battle, 7);
  const lastText = [...battle.events].reverse().find((e) => e.kind === 'text' || e.kind === 'wave' || e.kind === 'ult' || e.kind === 'break' || e.kind === 'down')?.text ?? '';

  return (
    <Container wide className="flex flex-1 flex-col gap-3 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6">
      <div className="flex items-center gap-2">
        <Link href="/lowstar" aria-label={`Back to ${NAME}`} className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none">
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">
          Floor {floor} <span className="text-muted-foreground text-base font-normal">· {regionOf(floor)}</span>
        </h2>
        <Button variant={prefs.fast ? 'default' : 'outline'} size="sm" aria-pressed={prefs.fast} onClick={() => setPrefs({ ...prefs, fast: !prefs.fast })}>
          <FastForward /> 2×
        </Button>
        <Button variant={prefs.auto ? 'default' : 'outline'} size="sm" aria-pressed={prefs.auto} onClick={() => setPrefs({ ...prefs, auto: !prefs.auto })}>
          <Bot /> Auto
        </Button>
      </div>

      <div className="lowstar-arena relative mx-auto flex w-full max-w-4xl flex-col gap-3 overflow-hidden rounded-2xl p-3 text-white sm:p-5">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold opacity-90">
            Wave {battle.wave}/{battle.waveCount}
          </span>
          <ol className="ml-auto flex items-center gap-1" aria-label="Who moves next">
            {order.map((f, i) => (
              <li key={i} className={cn('overflow-hidden rounded-full border-2', i === 0 ? 'size-9 border-[#ffd166]' : 'size-7 border-white/30', f.side === 'foe' && 'bg-white/10')} title={f.name}>
                <FighterFace f={f} />
              </li>
            ))}
          </ol>
        </div>

        <ul className="flex min-h-40 flex-wrap items-end justify-center gap-2 sm:gap-4" aria-label="Monsters">
          {battle.foes.map((f, i) =>
            f.down ? null : (
              <li key={f.key}>
                <FoeCard f={f} picked={i === target} hit={hits[f.key] ?? 0} floats={floats.filter((x) => x.key === f.key)} onPick={() => setTarget(i)} />
              </li>
            ),
          )}
        </ul>

        <p className="min-h-5 text-center text-sm opacity-90" aria-live="polite">
          {lastText}
        </p>

        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Your squad">
          {battle.heroes.map((h, i) => (
            <li key={h.key}>
              <HeroCard h={h} current={battle.current === i} canUlt={battle.current !== null && canUlt(battle, i)} hit={hits[h.key] ?? 0} floats={floats.filter((x) => x.key === h.key)} onUlt={() => cutIn(i)} />
            </li>
          ))}
        </ul>

        {end && <EndCard floor={floor} end={end} save={save} onAgain={again} />}
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{me ? `${me.name}’s turn` : battle.result ? '' : 'Waiting…'}</span>
          <span className="ml-auto flex items-center gap-1" aria-label={`${battle.sp} of ${MAX_SP} squad points`} title="Squad points: Strike earns one, a Skill spends one">
            {Array.from({ length: MAX_SP }, (_, i) => (
              <span key={i} className={cn('size-3.5 rotate-45 rounded-[3px] border-2', i < battle.sp ? 'border-[#a37400] bg-[#ffd166]' : 'border-muted-foreground/40')} aria-hidden />
            ))}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" disabled={!me || !!battle.result} onClick={() => move('basic')} className="h-auto min-h-13 flex-col items-start gap-0 py-2 text-left whitespace-normal">
            <span className="flex items-center gap-1.5">
              <Swords className="size-4" aria-hidden /> Strike <kbd className="hidden text-xs opacity-60 sm:inline">Q</kbd>
            </span>
            <span className="text-xs font-normal opacity-85">+1 squad point</span>
          </Button>
          <Button size="lg" variant="secondary" disabled={!me || !!battle.result || !canSkill(battle)} onClick={() => move('skill')} className="h-auto min-h-13 flex-col items-start gap-0 py-2 text-left whitespace-normal">
            <span className="flex items-center gap-1.5">
              <Zap className="size-4" aria-hidden /> Skill <kbd className="hidden text-xs opacity-60 sm:inline">E</kbd>
            </span>
            <span className="text-xs font-normal opacity-85">{me?.role ? ROLE_INFO[me.role].skill : 'Spends a squad point.'}</span>
          </Button>
        </div>
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          <span>{me && movePicksFoe(me.role, 'skill') ? 'Tap a monster to aim, then pick a move.' : me ? 'Strike aims at the picked monster; the skill helps your squad.' : 'Full charge? Tap a glowing hero on any hero’s turn.'}</span>
          {!battle.result && (
            <button type="button" className="hover:text-foreground ml-auto flex items-center gap-1 underline-offset-4 hover:underline" onClick={() => finish(battle, false)}>
              <Flag className="size-3.5" aria-hidden /> Give up
            </button>
          )}
        </div>
      </div>
    </Container>
  );
}

function FighterFace({ f }: { f: Fighter }) {
  const def = f.side === 'hero' ? HERO_BY_ID[f.key] : null;
  if (def) return <Portrait hero={def} className="size-full" />;
  return f.shape ? <MonsterArt shape={f.shape} color={f.color} className="size-full p-0.5" /> : null;
}

const FLOAT_TONE: Record<Float['tone'], string> = {
  dmg: 'text-white text-lg',
  crit: 'text-[#ffd166] text-2xl',
  heal: 'text-[#7cf2a6] text-lg',
  shield: 'text-[#8cc8ff] text-lg',
  break: 'text-[#ffd166] text-base uppercase',
};

function Floats({ floats }: { floats: Float[] }) {
  return (
    <>
      {floats.map((x, i) => (
        <span key={x.id} className={cn('lowstar-float absolute left-1/2 z-10 font-black whitespace-nowrap [text-shadow:0_2px_3px_rgb(0_0_0/0.7)]', FLOAT_TONE[x.tone])} style={{ top: `${8 + (i % 3) * 14}%` }} aria-hidden>
          {x.text}
        </span>
      ))}
    </>
  );
}

function Bar({ value, max, className, label }: { value: number; max: number; className: string; label: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-black/40" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      <div className={cn('h-full rounded-full transition-[width] duration-300', className)} style={{ width: `${Math.max(0, Math.min(100, (100 * value) / Math.max(1, max)))}%` }} />
    </div>
  );
}

function FoeCard({ f, picked, hit, floats, onPick }: { f: Fighter; picked: boolean; hit: number; floats: Float[]; onPick: () => void }) {
  const weakDown = f.buffs.some((b) => b.stat === 'def' && b.amount < 0);
  const slow = f.buffs.some((b) => b.stat === 'spd' && b.amount < 0);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={picked}
      aria-label={`${f.name}, ${f.hp} of ${f.maxHp} health${f.broken ? ', guard broken' : ''}${f.charging ? ', gathering power' : ''}`}
      className={cn(
        'relative flex flex-col items-center gap-1 rounded-xl p-1.5 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none',
        f.boss ? 'w-36 sm:w-44' : 'w-[4.75rem] sm:w-28',
        picked ? 'bg-white/15 ring-2 ring-[#ffd166]' : 'hover:bg-white/10',
      )}
    >
      <div key={hit} className={cn('relative', hit > 0 && 'lowstar-hit', f.boss ? 'size-24 sm:size-32' : 'size-14 sm:size-20')}>
        <MonsterArt shape={f.shape!} color={f.color} boss={f.boss} className={cn('size-full', f.broken && 'opacity-70')} />
        <Floats floats={floats} />
      </div>
      <span className="w-full truncate text-center text-xs font-semibold">{f.name}</span>
      <Bar value={f.hp} max={f.maxHp} className="bg-[#ff5d6c]" label={`${f.name} health`} />
      {f.maxGuard > 0 && (f.broken ? <span className="text-[10px] font-bold text-[#ffd166] uppercase">Broken</span> : <Bar value={f.guard} max={f.maxGuard} className="bg-white" label={`${f.name} guard`} />)}
      <span className="flex flex-wrap justify-center gap-0.5" aria-label={`Weak to ${f.weak.map((w) => ELEMENT_INFO[w].name).join(', ')}`}>
        {f.weak.map((w) => (
          <ElementMark key={w} element={w} className="size-4" />
        ))}
      </span>
      {(f.charging || f.dots.length > 0 || weakDown || slow || f.frozen) && (
        <span className="flex flex-wrap justify-center gap-1 text-[10px] leading-tight font-semibold">
          {f.charging && <span className="rounded bg-[#ff5d6c] px-1">Gathering power!</span>}
          {f.dots.map((d, i) => (
            <span key={i} className="rounded bg-black/40 px-1">
              {d.kind === 'burn' ? 'Burn' : 'Shock'}
            </span>
          ))}
          {f.frozen && <span className="rounded bg-[#3aa0e8] px-1">Frozen</span>}
          {weakDown && <span className="rounded bg-black/40 px-1">Armor −</span>}
          {slow && <span className="rounded bg-black/40 px-1">Slowed</span>}
        </span>
      )}
      {f.boss && !f.charging && <span className="text-[10px] leading-tight opacity-80">Next: {foeIntent(f)}</span>}
    </button>
  );
}

function HeroCard({ h, current, canUlt, hit, floats, onUlt }: { h: Fighter; current: boolean; canUlt: boolean; hit: number; floats: Float[]; onUlt: () => void }) {
  const def = HERO_BY_ID[h.key];
  const full = h.energy >= h.ultCost;
  const powered = h.buffs.some((b) => b.stat === 'atk' && b.amount > 0);
  return (
    <div className={cn('relative flex flex-col gap-1.5 rounded-xl border-2 bg-black/30 p-2', current ? 'border-[#ffd166]' : 'border-transparent', h.down && 'opacity-50')}>
      <div className="flex items-center gap-2">
        <div key={hit} className={cn('relative size-11 shrink-0 overflow-hidden rounded-lg', hit > 0 && 'lowstar-hit')}>
          <Portrait hero={def} gray={h.down} className="size-full" />
        </div>
        <div className="relative flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-1 truncate text-sm font-semibold">
            {h.element && <ElementMark element={h.element} className="size-3.5" />} {h.name}
          </span>
          <span className="text-[11px] tabular-nums opacity-85">
            {h.down ? 'Down' : `${h.hp}/${h.maxHp}`}
            {h.shield > 0 && (
              <span className="ml-1 inline-flex items-center gap-0.5 text-[#8cc8ff]">
                <Shield className="size-3" aria-hidden />
                {h.shield}
              </span>
            )}
            {powered && <span className="ml-1 text-[#ffd166]">ATK+</span>}
          </span>
          <Floats floats={floats} />
        </div>
      </div>
      <Bar value={h.hp} max={h.maxHp} className="bg-[#5fd38a]" label={`${h.name} health`} />
      <button
        type="button"
        disabled={!canUlt}
        onClick={onUlt}
        aria-label={full ? `${h.name}’s ultimate` : `${h.name}’s charge, ${Math.round((100 * h.energy) / h.ultCost)}%`}
        className={cn('relative flex h-7 items-center justify-center overflow-hidden rounded-md text-xs font-bold focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none', full && !h.down ? 'bg-[#ffd166] text-[#3a2400]' : 'bg-black/40', canUlt && 'lowstar-ready cursor-pointer')}
      >
        {!full && <span className="absolute inset-y-0 left-0 bg-[#ffd166]/45" style={{ width: `${(100 * h.energy) / h.ultCost}%` }} />}
        <span className="relative flex items-center gap-1">
          <Sparkles className="size-3.5" aria-hidden /> {full ? (canUlt ? 'Ultimate!' : 'Charged') : 'Charge'}
        </span>
      </button>
    </div>
  );
}

function EndCard({ floor, end, save, onAgain }: { floor: number; end: End; save: Save; onAgain: () => void }) {
  const won = end.won;
  const next = floor + 1;
  const canNext = won && floor < FLOOR_COUNT && fighters(save).length > 0;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#140d1a]/85 p-4 text-center" role="dialog" aria-modal="false" aria-label={won ? 'Floor cleared' : 'Defeated'}>
      <div className="flex w-full max-w-xs flex-col items-center gap-2">
        {won && floor % 10 === 0 && <Crown className="size-8 text-[#ffd166]" aria-hidden />}
        <p className="text-2xl font-bold">{won ? (floor === FLOOR_COUNT ? 'You reached the star!' : end.first ? `Floor ${floor} cleared!` : `Floor ${floor} cleared again`) : 'Your squad falls back'}</p>
        <p className="flex flex-wrap items-center justify-center gap-3 font-semibold">
          <span className="flex items-center gap-1">
            <Coins className="size-4 text-[#ffd166]" aria-hidden /> +{end.reward.gold}
          </span>
          {end.reward.crystals > 0 && (
            <span className="flex items-center gap-1">
              <Gem className="size-4 text-[#b9a4ff]" aria-hidden /> +{end.reward.crystals}
            </span>
          )}
          {end.reward.shards > 0 && (
            <span className="flex items-center gap-1">
              <Sparkles className="size-4 text-[#ff8cc0]" aria-hidden /> +{end.reward.shards}
            </span>
          )}
        </p>
        {end.trinket && (
          <p className="text-sm">
            Found a {TRINKET_INFO[end.trinket.kind].name} (tier {end.trinket.tier}): {trinketText(end.trinket)}
          </p>
        )}
        {end.hurt.length > 0 && (
          <p className="flex items-start gap-1 text-left text-sm opacity-90">
            <HeartPulse className="mt-0.5 size-4 shrink-0 text-[#ff8c9a]" aria-hidden />
            {end.hurt.map((id) => HERO_BY_ID[id]?.name.split(' ')[0]).join(', ')} {end.hurt.length === 1 ? 'is' : 'are'} hurt and will sit out the next 3 floors.
          </p>
        )}
        <div className="mt-2 flex w-full flex-col gap-2 [&>*]:w-full">
          {canNext ? (
            <Button onClick={() => navigate(`/lowstar/floor/${next}`)}>
              <Swords /> Climb to floor {next}
            </Button>
          ) : !won && fighters(save).length > 0 ? (
            <Button onClick={onAgain}>Try again</Button>
          ) : null}
          {won && fighters(save).length > 0 && (
            <Button variant="outline" className="text-foreground" onClick={onAgain}>
              Fight this floor again
            </Button>
          )}
          <ButtonLink href="/lowstar" variant="outline" className="text-foreground">
            Back to the tower
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}

function Missing({ text, floor }: { text: string; floor?: number }) {
  return (
    <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      <p className="text-lg">{text}</p>
      {floor !== undefined && <ButtonLink href={`/lowstar/floor/${floor}`}>Go to floor {floor}</ButtonLink>}
      <Link href="/lowstar" className="text-muted-foreground text-sm underline">
        Back to the tower
      </Link>
    </Container>
  );
}

