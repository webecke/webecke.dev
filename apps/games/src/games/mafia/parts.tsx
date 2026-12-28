/** Pieces Mafia's pages share: the page frame, players, picking someone, the clock, and switches. */
import { Avatar, Button, Container, cn } from "@webecke/ui";
import {
  ArrowLeft,
  Check,
  Crown,
  Ghost,
  Mic,
  MicOff,
  Timer,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { PlayerView } from "../../../shared/mafia/online";
import { screenNow, useScreenNow } from "../../party/clock";
import { Link } from "../../router";
import { RoleBadge, TeamBadge } from "./art";
import { onPartyTv, useSoundSwitch } from "../../sound";
import { TvSoundButton } from "../../components/TvSoundButton";
import { cue, usePref } from "./sound";

/** A Mafia page: a back link, a title, and the page, wide on a desktop. */
export function MafiaPage({
  title,
  action,
  children,
  back = "/mafia",
  backLabel = "Back to Mafia",
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  back?: string;
  backLabel?: string;
}) {
  return (
    <Container
      wide
      className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-6"
    >
      <div className="flex items-center gap-2">
        <Link
          href={back}
          aria-label={backLabel}
          className="hover:bg-muted focus-visible:ring-ring -ml-2 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </Container>
  );
}

/** A row of buttons where one is picked. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className="bg-muted flex gap-1 rounded-lg p-1"
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <Button
          key={o.value}
          className="min-w-0 flex-1 px-2"
          disabled={disabled}
          variant={value === o.value ? "default" : "ghost"}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}

/** A player's picture, grey with a ghost once they're dead. */
export function Face({
  p,
  className,
}: {
  p: Pick<PlayerView, "name" | "picture" | "alive">;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <Avatar
        name={p.name}
        src={p.picture}
        className={cn("size-full", !p.alive && "opacity-40 grayscale")}
      />
      {!p.alive && (
        <span className="bg-background absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border">
          <Ghost className="size-3" aria-label="Dead" />
        </span>
      )}
    </span>
  );
}

/** One player in the town list: picture, name, what's known about them, and an extra on the right. */
export function PlayerRow({
  p,
  you,
  extra,
  sub,
}: {
  p: PlayerView;
  you?: boolean;
  extra?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex min-h-14 items-center gap-3 px-3 py-2",
        !p.alive && "text-muted-foreground",
      )}
    >
      <span className="relative">
        <Face p={p} className="size-10" />
        <span
          className={cn(
            "border-card absolute -top-0.5 -left-0.5 size-3 rounded-full border-2",
            p.online ? "bg-(--town)" : "bg-muted-foreground/40",
          )}
          aria-label={p.online ? "Online" : "Offline"}
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-1.5 font-semibold">
          <span
            className={cn("truncate", !p.alive && "line-through decoration-1")}
          >
            {p.name}
          </span>
          {you && (
            <span className="text-muted-foreground text-xs font-normal">
              (you)
            </span>
          )}
          {p.host && (
            <Crown
              className="text-(--gold) size-3.5 shrink-0"
              aria-label="Host"
            />
          )}
        </span>
        {(p.role || p.team || sub) && (
          <span className="flex flex-wrap items-center gap-1.5 text-sm">
            {p.role ? (
              <RoleBadge role={p.role} />
            ) : p.team ? (
              <TeamBadge team={p.team} />
            ) : null}
            {sub}
          </span>
        )}
      </span>
      {extra}
    </li>
  );
}

/**
 * Pick someone: a grid of the people you may choose, with your pick lit up. `marks` puts
 * little faces on a tile (the Mafia's picks). Tapping your pick again does nothing;
 * tapping another changes it, until the phase ends.
 */
export function TargetGrid({
  players,
  targets,
  choice,
  onPick,
  disabled,
  marks,
  tone = "gold",
}: {
  players: PlayerView[];
  targets: string[];
  choice: string | null | undefined;
  onPick: (key: string) => void;
  disabled?: boolean;
  marks?: Record<string, PlayerView[]>;
  tone?: "gold" | "blood";
}) {
  const allowed = new Set(targets);
  const shown = players.filter((p) => allowed.has(p.key));
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {shown.map((p) => {
        const picked = choice === p.key;
        return (
          <li key={p.key}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(p.key)}
              aria-pressed={picked}
              className={cn(
                "bg-card focus-visible:ring-ring relative flex min-h-16 w-full items-center gap-2 rounded-xl border p-2 text-left transition focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60",
                "active:scale-[0.98]",
                picked &&
                  (tone === "blood"
                    ? "border-(--mafia) bg-(--mafia)/15 ring-2 ring-(--mafia)"
                    : "border-(--gold) bg-(--gold)/12 ring-2 ring-(--gold)"),
              )}
            >
              <Face p={p} className="size-10" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.name}</span>
                {marks?.[p.key]?.length ? (
                  <span className="mt-0.5 flex -space-x-1.5">
                    {marks[p.key]!.map((m) => (
                      <Avatar
                        key={m.key}
                        name={m.name}
                        src={m.picture}
                        className="ring-card size-5 ring-2"
                      />
                    ))}
                  </span>
                ) : null}
              </span>
              {picked && (
                <Check
                  className={cn(
                    "size-5 shrink-0",
                    tone === "blood" ? "text-(--mafia)" : "text-(--gold)",
                  )}
                  aria-hidden
                />
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The phase's clock, counting down on the phone from what the game said was left.
 * Ticks (if sound is on) in the last five seconds.
 */
export function Countdown({
  timeLeft,
  stamp,
  urgentAt = 10,
  className,
}: {
  timeLeft: number | null;
  stamp: number;
  urgentAt?: number;
  className?: string;
}) {
  // When the game's answer arrived: the clock counts from there, on the screens' clock, so
  // it holds while a party's host has the game paused.
  const got = useRef({ stamp, at: screenNow() });
  if (got.current.stamp !== stamp) got.current = { stamp, at: screenNow() };
  const now = useScreenNow(timeLeft !== null);
  const secs =
    timeLeft === null
      ? null
      : Math.max(
          0,
          Math.ceil(
            (got.current.at + timeLeft - Math.max(now, got.current.at)) / 1000,
          ),
        );
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    // A party TV beeps for its clock instead, once however many show it (TvGame.tsx).
    if (secs !== null && secs > 0 && secs <= 5 && lastTick.current !== secs && !onPartyTv())
      cue("tick");
    lastTick.current = secs;
  }, [secs]);
  if (secs === null) return null;
  const urgent = secs <= urgentAt;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-lg font-bold tabular-nums",
        urgent && "urgent text-(--mafia)",
        className,
      )}
      role="timer"
      aria-label={`${secs} seconds left`}
    >
      <Timer className="size-4" aria-hidden />
      {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
    </span>
  );
}

const chime = () => cue("reveal");

/** Sound and narrator switches. `tv`: on a party room's TV, where the sound is the TV's own mute. */
export function SoundSwitches({ tv = false }: { tv?: boolean }) {
  const [sound, setSound] = usePref("sound");
  const [voice, setVoice] = usePref("voice");
  const { blocked, toggle } = useSoundSwitch(sound, setSound, chime);
  const heard = sound && !blocked;
  return (
    <div className="flex items-center">
      {tv ? (
        <TvSoundButton sound={{ on: sound, blocked, toggle }} />
      ) : (
        <Button
          variant="ghost"
          size={blocked ? "default" : "icon"}
          onClick={toggle}
          aria-label={heard ? "Turn sound off" : "Turn sound on"}
          title={heard ? "Sound on" : "Sound off"}
        >
          {heard ? <Volume2 /> : <VolumeX className="text-muted-foreground" />}
          {blocked && <span className="hidden sm:inline">Turn on sound</span>}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setVoice(!voice)}
        aria-pressed={voice}
        aria-label={
          voice ? "Stop reading the news aloud" : "Read the news aloud"
        }
        title={voice ? "Narrator on" : "Narrator off"}
      >
        {voice ? <Mic /> : <MicOff className="text-muted-foreground" />}
      </Button>
    </div>
  );
}

/** A card with a small heading, in the page's style. */
export function Panel({
  title,
  icon,
  children,
  className,
  action,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section
      className={cn(
        "bg-card shadow-card flex flex-col gap-3 rounded-2xl border p-4",
        className,
      )}
    >
      {title && (
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="flex-1 text-lg font-bold">{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
