/**
 * The race kits' screens (shared/quest/kits/race.ts). A game brings only the thing you play
 * (`ScoreRun` for a score race, `PuzzlePlay` for a puzzle race), made from the seed so
 * everyone gets the same; the kit runs the countdown, the clock and the reports, and shows
 * the race.
 *
 * - **Phone:** the game, with the time left and your score, a 3, 2, 1 over it before GO,
 *   and your place once you're done.
 * - **TV:** everyone's faces in a race, bars growing as scores come in, reordering as the
 *   lead changes, and how many are still in; then the winner crowned. In a score race
 *   whoever's out drops below everyone still in (one life each: the last one in wins),
 *   unless it goes by score (`byScore`): then the rows go by score, in or out, and once one
 *   is left the TV and phones say how many they need to win.
 * - **Practice:** the game alone on this phone, from a seed of its own: the 3, 2, 1, then
 *   play until you're out or time's up, your score or "Solved!" only here.
 */
import { Avatar, cn } from "@webecke/ui";
import { Check, Crown } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import type { RaceView } from "../../../../shared/quest/kits/race";
import { screenNow, screenTimeout, useScreenNow, useScreensHeld } from "../../../party/clock";
import type { StreamPort } from "../../../party/stream";
import {
  nameOf,
  useClockBeeps,
  type MinigameProps,
  type MinigameScreens,
  type PracticeProps,
} from "../minigames/types";
import { usePracticeRun } from "./practice";

export interface ScoreRunProps {
  seed: number;
  /** Between GO and time's up (and not out yet). Before GO it shows, waiting. */
  playing: boolean;
  onScore(score: number): void;
  /** The run's over before time (out of hearts, a bump): you're out of the race. */
  onOut(): void;
  /** Live moves to the TV (where you are, a few times a second), for a game with a `Field`. */
  stream?: StreamPort;
  /**
   * How long since GO, on this page's clock: a phone that joins late (reloaded, or back
   * from sleep) can catch its run up to where everyone else's is.
   */
  sinceGo?: () => number;
}

/**
 * A score race's game on the TV, beside the places: everyone in it at once, from what
 * their phones stream (`ScoreRunProps.stream`) and the race's seed.
 */
export interface ScoreFieldProps {
  view: RaceView;
  stream?: StreamPort;
  players: string[];
  colors?: Record<string, string>;
  people: MinigameProps["people"];
}

export interface PuzzlePlayProps {
  seed: number;
  playing: boolean;
  /** How far along, 0 to 1 (shown on the TV; never whether it's right). */
  onProgress(p: number): void;
  /** Solved, as far as this phone can tell: the server checks. */
  onSolve(answer: unknown): void;
}

/** How often a phone sends its score or progress while it changes. */
const REPORT_MS = 1_000;

/**
 * GO and time's up on this phone's clock, from the last view: the screens' clock, which
 * holds while the party's host has the game paused (src/party/clock.ts).
 */
function useRaceClock(v: RaceView) {
  return useMemo(() => {
    const now = screenNow();
    // Once GO has gone, it's in the past: not "now", which the page's clock (up to a tick
    // behind) would read as still to come, stopping play for a moment at every new view.
    return { goAt: v.goIn > 0 ? now + v.goIn : 0, endAt: now + v.endsIn };
    // A new view brings fresh times; only they matter.
  }, [v]);
}

const useNow = (on: boolean, every = 100) => useScreenNow(on, every);

/** Plays a race on a phone: sends what the game reports, now and then and once more at the end. */
function useRace(p: MinigameProps, kind: "score" | "puzzle") {
  const v = p.view as RaceView;
  const { goAt, endAt } = useRaceClock(v);
  const running = v.phase === "count" || v.phase === "play";
  const ticked = useNow(running);
  // GO on the dot, not at the next tick: a streamed race's TV draws the course from GO.
  const [, wake] = useState(0);
  useEffect(() => {
    if (!goAt) return;
    return screenTimeout(() => wake((n) => n + 1), Math.max(0, goAt - screenNow()));
  }, [goAt]);
  const now = Math.max(ticked, screenNow());
  // Paused: the run stands still under the cover, and carries on from there after.
  const held = useScreensHeld();
  const [out, setOut] = useState(false);
  const value = useRef(0);
  const sent = useRef(-1);
  const send = useRef(p.send);
  send.current = p.send;
  const done = out || !!v.you?.finished || !running;
  const playing = !done && !held && now >= goAt && now < endAt;
  const timeUp = running && now >= endAt;
  const need = needed(v);
  const winsAt = need && need.seat === p.you ? need.score : null;

  // The score that wins goes at once, so the race ends on it, not at the next report.
  const reportWin = () => {
    if (winsAt === null || value.current < winsAt || sent.current >= winsAt) return;
    sent.current = value.current;
    send.current({ t: "score", score: value.current });
  };
  useEffect(reportWin, [winsAt]);

  // Now and then while it changes…
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      if (value.current === sent.current) return;
      sent.current = value.current;
      send.current(
        kind === "score"
          ? { t: "score", score: value.current }
          : { t: "progress", p: value.current },
      );
    }, REPORT_MS);
    return () => clearInterval(id);
  }, [playing, kind]);

  // …and once more when time's up, for a score race.
  const finalSent = useRef(false);
  useEffect(() => {
    if (
      kind !== "score" ||
      finalSent.current ||
      !(timeUp || out) ||
      v.you?.finished
    )
      return;
    finalSent.current = true;
    send.current({ t: "score", score: value.current, out: true });
  }, [kind, timeUp, out, v.you?.finished]);

  return {
    v,
    playing,
    done,
    secondsToGo: Math.max(0, Math.ceil((goAt - now) / 1000)),
    secondsLeft: Math.max(0, Math.ceil((endAt - now) / 1000)),
    kind,
    timeUp,
    need,
    winsAt,
    report: (n: number) => {
      value.current = n;
      reportWin();
    },
    finish: () => setOut(true),
    sinceGo: () => screenNow() - (endAt - v.runMs),
  };
}

/**
 * `clock: false` for a game that isn't about time (Buzzy Bee's trunks): no countdown on the
 * phones or the TV, only how many are still in. The run's time is then only a cap.
 */
export function scoreRaceScreens({
  Run,
  Field,
  unit = "points",
  clock = true,
  pack = false,
}: {
  Run: ComponentType<ScoreRunProps>;
  /**
   * Everyone runs the same course at the same pace (Turkey Trot, Buzzy Bee, Star Slice), so while
   * it's on nobody is ahead: the TV shows who's still in and who's out, with places only at the end.
   */
  pack?: boolean;
  /** Everyone's run on the TV, beside the places. */
  Field?: ComponentType<ScoreFieldProps>;
  unit?: string;
  clock?: boolean;
}): MinigameScreens {
  function Phone(p: MinigameProps) {
    const r = useRace(p, "score");
    const [score, setScore] = useState(0);
    if (!r.v.you)
      return (
        <p className="text-muted-foreground text-center text-lg">
          Watch the TV!
        </p>
      );
    return (
      <div className="flex flex-col gap-3">
        <Bar
          left={
            r.v.phase === "count"
              ? `GO in ${r.secondsToGo}`
              : clock
                ? `${r.secondsLeft}s left`
                : `${stillIn(r.v)} still in`
          }
          right={
            r.winsAt === null
              ? `${score} ${unit}`
              : `${score} ${unit} · ${r.winsAt} to win`
          }
        />
        <div className="relative">
          <Run
            seed={r.v.seed}
            playing={r.playing}
            onScore={(s) => {
              r.report(s);
              setScore(s);
            }}
            onOut={r.finish}
            stream={p.stream}
            sinceGo={r.sinceGo}
          />
          <Cover r={r} done={`${score} ${unit}`} p={p} unit={unit} />
        </div>
      </div>
    );
  }
  return {
    Phone,
    Practice: (p) => <ScorePractice p={p} Run={Run} unit={unit} clock={clock} />,
    Tv: (p) => (
      <RaceTv
        p={p}
        show={(row) =>
          // Beside a field the list has no room for the unit.
          (p.view as RaceView).byScore && !Field ? `${row.score} ${unit}` : `${row.score}`
        }
        unit={unit}
        fraction={(row, top) => (top > 0 ? row.score / top : 0)}
        better={scoreOrder(p.view as RaceView)}
        lives
        pack={pack}
        clock={clock}
        field={
          Field && (
            <Field
              view={p.view as RaceView}
              stream={p.stream}
              players={p.players}
              colors={p.colors}
              people={p.people}
            />
          )
        }
      />
    ),
  };
}

export function puzzleRaceScreens({
  Play,
}: {
  Play: ComponentType<PuzzlePlayProps>;
}): MinigameScreens {
  function Phone(p: MinigameProps) {
    const r = useRace(p, "puzzle");
    const solve = useSolve(p, r.v);
    if (!r.v.you)
      return (
        <p className="text-muted-foreground text-center text-lg">
          Watch the TV!
        </p>
      );
    return (
      <div className="flex flex-col gap-3">
        <Bar
          left={
            r.v.phase === "count"
              ? `GO in ${r.secondsToGo}`
              : `${r.secondsLeft}s left`
          }
          right={`${r.v.scores.filter((s) => s.finished !== null).length} solved`}
        />
        <div className="relative">
          {/* A puzzle race's seed never changes (it's no run's dice), so a new one is a new puzzle. */}
          <Play
            key={r.v.seed}
            seed={r.v.seed}
            playing={r.playing}
            onProgress={r.report}
            onSolve={solve}
          />
          <Cover r={r} done="Solved!" p={p} />
        </div>
      </div>
    );
  }
  return {
    Phone,
    Practice: (p) => <PuzzlePractice p={p} Play={Play} />,
    Tv: (p) => (
      <RaceTv
        p={p}
        show={(row) =>
          row.finished !== null
            ? clockOf(row.finished)
            : `${Math.round(row.score * 100)}%`
        }
        fraction={(row) => row.score}
        better={bySolve}
      />
    ),
  };
}

/**
 * A score race's practice: the race's own rules start it here, alone (its seed, the 3, 2,
 * 1, the time), and the score stays on this phone: with nobody to race, there's no place.
 */
function ScorePractice({
  p,
  Run,
  unit,
  clock,
}: {
  p: PracticeProps;
  Run: ComponentType<ScoreRunProps>;
  unit: string;
  clock: boolean;
}) {
  const [players] = useState(() => [p.you]);
  const run = usePracticeRun(p.game, players);
  const v = run.view as RaceView;
  const { goAt, endAt } = useRaceClock(v);
  const [out, setOut] = useState(false);
  const [score, setScore] = useState(0);
  const timeUp = screenNow() >= endAt && v.phase !== "count";
  const now = useNow(!out && !timeUp);
  const held = useScreensHeld();
  const playing = !out && !held && now >= goAt && now < endAt;
  const secondsToGo = Math.max(0, Math.ceil((goAt - now) / 1000));
  const secondsLeft = Math.max(0, Math.ceil((endAt - now) / 1000));
  return (
    <div className="flex flex-col gap-3">
      <Bar
        left={
          v.phase === "count"
            ? `GO in ${secondsToGo}`
            : clock
              ? `${secondsLeft}s left`
              : ""
        }
        right={`${score} ${unit}`}
      />
      <div className="relative">
        <Run
          seed={v.seed}
          playing={playing}
          onScore={setScore}
          onOut={() => setOut(true)}
        />
        <PracticeCover
          count={v.phase === "count" ? secondsToGo : null}
          done={out || now >= endAt ? `${score} ${unit}` : null}
          sub={out ? "You’re out" : "Time’s up"}
        />
      </div>
    </div>
  );
}

/** A puzzle race's practice: the puzzle from a seed of its own, checked here by the race's rules. */
function PuzzlePractice({
  p,
  Play,
}: {
  p: PracticeProps;
  Play: ComponentType<PuzzlePlayProps>;
}) {
  const [players] = useState(() => [p.you]);
  const run = usePracticeRun(p.game, players);
  const v = run.view as RaceView;
  const { goAt, endAt } = useRaceClock(v);
  const solved = !!v.you?.finished;
  const now = useNow(!solved && v.phase !== "shown" && v.phase !== "done");
  const held = useScreensHeld();
  const playing = !solved && !held && now >= goAt && now < endAt;
  const [note, setNote] = useState<string | null>(null);
  const secondsToGo = Math.max(0, Math.ceil((goAt - now) / 1000));
  const took = v.scores[0]?.finished;
  return (
    <div className="flex flex-col gap-3">
      <Bar
        left={
          v.phase === "count"
            ? `GO in ${secondsToGo}`
            : `${Math.max(0, Math.ceil((endAt - now) / 1000))}s left`
        }
        right={solved ? "Solved" : ""}
      />
      <div className="relative">
        <Play
          seed={v.seed}
          playing={playing}
          onProgress={() => {}}
          onSolve={(answer) => setNote(run.send({ t: "solve", answer }))}
        />
        <PracticeCover
          count={v.phase === "count" ? secondsToGo : null}
          done={solved ? "Solved!" : now >= endAt && v.phase !== "count" ? "Time’s up" : null}
          sub={solved && took != null ? `In ${clockOf(took)}` : ""}
        />
      </div>
      {note && !solved && (
        <p className="text-muted-foreground text-center text-sm" role="alert">
          {note}
        </p>
      )}
    </div>
  );
}

/** Over a practice game: the 3, 2, 1 before GO, then how it went. */
function PracticeCover({
  count,
  done,
  sub,
}: {
  count: number | null;
  done: string | null;
  sub: string;
}) {
  if (count !== null)
    return (
      <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45 text-white">
        <span
          key={count}
          className="quest-qd-pop font-heading text-8xl font-bold"
        >
          {count || "GO!"}
        </span>
      </div>
    );
  if (done === null) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-black/60 p-4 text-center text-white">
      <span className="font-heading text-4xl font-bold">{done}</span>
      {sub && <span className="text-lg opacity-90">{sub}</span>}
      <span className="opacity-80">Just practice: it doesn’t count.</span>
    </div>
  );
}

/** How often a solved puzzle's answer goes again while the race hasn't taken it. */
const RESEND_MS = 3_000;

/**
 * A puzzle's answer, sent until the race has it: a message sent while the phone is
 * reconnecting is lost, and a solved board never says so again. So it goes as soon as it's
 * solved, again whenever the phone reconnects, and every few seconds until the view says
 * you're done (or the race is).
 */
function useSolve(p: MinigameProps, v: RaceView) {
  const [answer, setAnswer] = useState<{ answer: unknown } | null>(null);
  const send = useRef(p.send);
  send.current = p.send;
  const waiting = answer !== null && v.phase === "play" && !!v.you && !v.you.finished && !p.disabled;
  useEffect(() => {
    if (!waiting) return;
    const go = () => send.current({ t: "solve", answer: answer.answer });
    go();
    const id = setInterval(go, RESEND_MS);
    return () => clearInterval(id);
  }, [waiting, answer]);
  return (a: unknown) => setAnswer({ answer: a });
}

/** Out at time's up (the phones' last word) is still in. */
const outAt = (row: Row, runMs: number) =>
  row.finished === null || row.finished >= runMs ? null : row.finished;

const stillIn = (v: RaceView) =>
  v.scores.filter((row) => outAt(row, v.runMs) === null).length;

/** A score race's places, as the rules give them: still in first, then whoever went out later, then score. */
const byLasting = (runMs: number) => (a: Row, b: Row) => {
  const la = outAt(a, runMs) ?? Infinity;
  const lb = outAt(b, runMs) ?? Infinity;
  return la === lb ? b.score - a.score : lb > la ? 1 : -1;
};

/** The score race's order, as its rules rank it. */
const scoreOrder = (v: RaceView) =>
  v.byScore ? (a: Row, b: Row) => b.score - a.score : byLasting(v.runMs);

/** By score, with one left and still behind: who that is, and the score that wins it. */
function needed(v: RaceView): { seat: string; score: number } | null {
  if (!v.byScore || v.phase !== "play" || v.endsIn <= 0 || v.scores.length < 2)
    return null;
  const left = v.scores.filter((row) => row.finished === null);
  if (left.length !== 1) return null;
  const { seat } = left[0]!;
  const best = Math.max(
    ...v.scores.filter((row) => row.seat !== seat).map((row) => row.score),
  );
  return { seat, score: best + 1 };
}

/** By score, the same score shares a place, as in the rules. */
const placeByScore = (v: RaceView, row: Row) =>
  1 + v.scores.filter((other) => other.score > row.score).length;

/** Solved first, quickest first; then furthest along. */
const bySolve = (a: Row, b: Row) =>
  (a.finished ?? 1e12) - (b.finished ?? 1e12) || b.score - a.score;

const clockOf = (ms: number) => {
  const s = Math.round(ms / 100) / 10;
  return s < 60
    ? `${s.toFixed(1)}s`
    : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
};

function Bar({ left, right }: { left: string; right: string }) {
  return (
    <div
      className="flex items-center justify-between gap-3 font-semibold tabular-nums"
      role="status"
    >
      <span>{left}</span>
      <span>{right}</span>
    </div>
  );
}

/** Over the game: the 3, 2, 1 before GO, and your place once you're done. */
function Cover({
  r,
  done,
  p,
  unit = "",
}: {
  r: ReturnType<typeof useRace>;
  done: string;
  p: MinigameProps;
  unit?: string;
}) {
  if (r.v.phase === "count")
    return (
      <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-black/45 text-white">
        <span
          key={r.secondsToGo}
          className="quest-qd-pop font-heading text-8xl font-bold"
        >
          {r.secondsToGo || "GO!"}
        </span>
      </div>
    );
  if (!r.done) return null;
  const order = [...r.v.scores].sort(
    r.kind === "score" ? scoreOrder(r.v) : bySolve,
  );
  const mine = r.v.scores.find((s) => s.seat === p.you);
  const place =
    r.v.byScore && mine
      ? placeByScore(r.v, mine)
      : order.findIndex((s) => s.seat === p.you) + 1;
  const tied =
    !!r.v.byScore && r.v.scores.filter((s) => s.score === mine?.score).length > 1;
  const unsolved = r.kind === "puzzle" && !r.v.you?.finished;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-black/60 p-4 text-center text-white">
      {/* A puzzle not solved wasn't: by time's up, or everyone else got there first. */}
      <span className="font-heading text-4xl font-bold">
        {unsolved
          ? r.v.endsIn > 0
            ? r.v.scores.length === 2
              ? `${nameOf(p, r.v.scores.find((s) => s.seat !== p.you)?.seat ?? "")} solved it first`
              : "Everyone else is done"
            : "Time’s up"
          : done}
      </span>
      <span className="text-lg opacity-90">
        {r.v.phase === "play"
          ? r.kind === "score"
            ? r.timeUp
              ? "Time’s up! The places are coming…"
              : r.need && r.need.seat !== p.you
                ? `You’re out. ${nameOf(p, r.need.seat)} needs ${r.need.score} ${unit} to win`
                : "You’re out. Cheer on the rest!"
            : "Waiting for everyone else…"
          : place
            ? `You ${tied ? "tied for" : "came"} ${ordinal(place)}`
            : ""}
      </span>
    </div>
  );
}

const ordinal = (n: number) =>
  `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? "th"}`;

type Row = RaceView["scores"][number];


/**
 * A field's box on the TV, in CSS pixels: a score race's `Field` fills the room beside the
 * places and fits its game into it.
 */
export function useBoxSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/**
 * The race on the TV: a row for each player, its bar growing. When places change, rows
 * move to their new place at once (sliding, they'd cross and draw over each other), and
 * each row that moved glows for a moment. With a `field`, the game takes most of the
 * stage and the places are a compact list beside it.
 */
function RaceTv({
  p,
  show,
  unit = "",
  fraction,
  better,
  lives = false,
  pack = false,
  clock = true,
  field,
}: {
  p: MinigameProps;
  show: (row: Row) => string;
  /** What a score race's score counts. */
  unit?: string;
  fraction: (row: Row, top: number) => number;
  better: (a: Row, b: Row) => number;
  /** A score race: a row that's finished is out, not done. */
  lives?: boolean;
  /** In or out while it's on, places only once it's over (see `scoreRaceScreens`). */
  pack?: boolean;
  /** Show the time left (or, with none, how many are still in as the title). */
  clock?: boolean;
  /** The game itself, filling the stage on the left with the places beside it. */
  field?: ReactNode;
}) {
  const v = p.view as RaceView;
  const now = useNow(v.phase === "count" || v.phase === "play", 250);
  const { goAt, endAt } = useRaceClock(v);
  // The clock's alerts on the TV: 10 seconds, the last 5, and time's up (useClockBeeps).
  useClockBeeps(clock && (v.phase === "count" || v.phase === "play") ? endAt : null, "race");
  const over = v.phase === "shown" || v.phase === "done";
  const order = [...v.scores].sort(better);
  // While a pack race is on, those still in stay in their own order: nobody's ahead.
  if (pack && lives && !over) {
    const inOrder = v.scores.filter((r) => outAt(r, v.runMs) === null);
    order.splice(0, order.length, ...inOrder, ...order.filter((r) => !inOrder.includes(r)));
  }
  const unranked = pack && lives && !over;
  const n = v.scores.length;
  const rank = new Map(order.map((r, i) => [r.seat, i]));
  // Which rows just moved, so each glows once: a count per seat that goes up with each move.
  const seen = useRef(new Map<string, { at: number; moves: number }>());
  for (const [k, i] of rank) {
    const was = seen.current.get(k);
    if (!was) seen.current.set(k, { at: i, moves: 0 });
    else if (was.at !== i) seen.current.set(k, { at: i, moves: was.moves + 1 });
  }
  const top = Math.max(0, ...v.scores.map((r) => r.score));
  const isOut = (row: Row) => lives && outAt(row, v.runMs) !== null;
  const still = v.scores.filter((row) =>
    lives ? !isOut(row) : row.finished === null,
  ).length;
  // A puzzle race is won only by solving it (the rules' winners); nobody solved, nobody won,
  // though the places still pay by how far along.
  const winner =
    over &&
    order[0] &&
    (lives
      ? order[0].score > 0 || order[0].finished !== null || still < n
      : order[0].finished !== null)
      ? order[0].seat
      : null;
  // By score, the same top score shares the win.
  const winners = v.byScore && winner
    ? order.filter((r) => r.score === top).map((r) => r.seat)
    : winner ? [winner] : [];
  const need = now < endAt ? needed(v) : null;
  // Beside a field the list is compact: smaller rows, so it fits a 720p TV too.
  const rowH = field
    ? n <= 3 ? 4 : n <= 5 ? 3.4 : n <= 8 ? 2.7 : n <= 12 ? 2 : 1.5
    : n <= 3 ? 6 : n <= 5 ? 4.5 : n <= 8 ? 3.4 : n <= 12 ? 2.4 : 1.7;
  const gap = n <= 8 ? (field ? 0.5 : 0.6) : 0.3;
  const text = field
    ? rowH >= 3.4 ? "text-2xl" : rowH >= 2.4 ? "text-xl" : "text-base"
    : rowH >= 4 ? "text-3xl" : rowH >= 2.4 ? "text-2xl" : "text-lg";
  const left = Math.max(0, Math.ceil((endAt - now) / 1000));
  const title = over
    ? winner
      ? winners.length === 1
        ? `${nameOf(p, winner)} wins!`
        : winners.length === 2
          ? `${winners.map((k) => nameOf(p, k)).join(" and ")} tie!`
          : `A ${winners.length}-way tie!`
      : lives
        ? "Nobody scored!"
        : "Nobody solved it!"
    : v.phase === "count"
      ? `${Math.max(1, Math.ceil((goAt - now) / 1000))}…`
      : !clock
        ? `${still} still in`
        : left >= 60
          ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
          : `${left}s`;
  return (
    <div
      className={cn(
        "flex h-full items-center justify-center",
        field ? "gap-6 px-6 pt-16 pb-6" : "flex-col gap-6 px-16 pt-16 pb-8",
      )}
    >
      {field && <div className="relative h-full min-h-0 min-w-0 flex-1">{field}</div>}
      <div
        className={cn(
          "flex flex-col items-center",
          field ? "w-[23rem] shrink-0 gap-4" : "w-full gap-6",
        )}
      >
        <div className="flex max-w-full flex-col items-center gap-2" role="status">
          <p
            className={cn(
              "font-heading text-center font-bold tabular-nums",
              field ? "text-5xl text-balance break-words" : "text-7xl whitespace-nowrap",
              clock &&
                !over &&
                v.phase === "play" &&
                endAt - now < 5_000 &&
                "text-rose-400",
            )}
          >
            {title}
          </p>
          {/* It ends when one is left (by score, once they've passed the rest), so the count is the race. */}
          {clock && !over && v.phase === "play" && n > 1 && (
            <p className={cn("text-center font-semibold text-balance tabular-nums opacity-85", field ? "text-2xl" : "text-3xl")}>
              {need ? `${nameOf(p, need.seat)} needs ${need.score} ${unit} to win` : lives ? `${still} still in` : `${n - still} of ${n} solved`}
            </p>
          )}
        </div>
        <ol
          className={cn("relative w-full", !field && "max-w-5xl")}
          style={{ height: `${n * (rowH + gap)}rem` }}
        >
          {v.scores.map((row) => {
            const k = row.seat;
            const i = rank.get(k)!;
            const color = p.colors?.[k] ?? "#64748b";
            const won = winners.includes(k);
            // By score, the winner may be out: that's no longer news once they've won.
            const showOut = isOut(row) && !(v.byScore && won);
            const moves = seen.current.get(k)?.moves ?? 0;
            return (
              <li
                key={k}
                className={cn(
                  "absolute inset-x-0 flex items-center transition-opacity duration-500",
                  field ? "gap-3" : "gap-4",
                  ((over && !won) || showOut) && "opacity-60",
                )}
                style={{
                  height: `${rowH}rem`,
                  transform: `translateY(${i * (rowH + gap)}rem)`,
                }}
              >
                {moves > 0 && (
                  <span
                    key={moves}
                    className="quest-race-moved pointer-events-none absolute inset-y-[-0.15rem] -inset-x-2 rounded-2xl"
                    style={{ background: color }}
                    aria-hidden
                  />
                )}
                {!unranked && (
                  <span
                    className={cn(
                      "shrink-0 text-right font-bold tabular-nums opacity-70",
                      field ? "w-7 text-xl" : "w-10 text-2xl",
                    )}
                  >
                    {v.byScore ? placeByScore(v, row) : i + 1}
                  </span>
                )}
                <span className="relative shrink-0">
                  {won && (
                    <Crown
                      className={cn(
                        "text-(--brand-accent) absolute top-1/2 -translate-y-1/2",
                        field ? "-left-9 size-7" : "-left-12 size-9",
                      )}
                      aria-hidden
                    />
                  )}
                  <span
                    className="block rounded-full p-1"
                    style={{
                      background: color,
                      width: `${rowH}rem`,
                      height: `${rowH}rem`,
                    }}
                  >
                    <Avatar
                      name={nameOf(p, k)}
                      src={p.people[k]?.picture ?? null}
                      className="size-full"
                    />
                  </span>
                </span>
                <span
                  className={cn(
                    "font-heading shrink-0 truncate font-bold",
                    unranked ? "min-w-0 flex-1" : field ? "w-20" : "w-48",
                    text,
                  )}
                >
                  {nameOf(p, k)}
                </span>
                {/* Everyone still in is level in a pack race: no bar until it's over. */}
                {unranked ? null : <span className="relative h-1/2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700"
                    style={{
                      width: `${Math.max(2, fraction(row, top) * 100)}%`,
                      background: color,
                    }}
                  />
                </span>}
                <span
                  className={cn(
                    "flex shrink-0 items-center justify-end gap-2 font-bold tabular-nums",
                    field ? "min-w-14" : v.byScore ? "w-60" : "w-36",
                    text,
                  )}
                >
                  {unranked && !isOut(row) ? (
                    // Still in a pack race: level with everyone else, so no number, just In.
                    <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[0.7em] font-bold tracking-wide text-emerald-200 uppercase">
                      In
                    </span>
                  ) : showOut ? (
                    <span className="rounded-full bg-rose-500/25 px-2.5 py-0.5 text-[0.7em] font-bold tracking-wide text-rose-200 uppercase">
                      Out
                    </span>
                  ) : (
                    !lives &&
                    row.finished !== null && (
                      <Check className="size-6 text-emerald-400" aria-hidden />
                    )
                  )}
                  {unranked && !isOut(row) ? null : show(row)}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
