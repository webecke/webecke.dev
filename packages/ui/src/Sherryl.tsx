/**
 * Sherryl B Goat, the webecke family mascot: optional, for apps that want something
 * playful. Pictures are served by account.webecke.dev (public/sherryl/).
 *
 * Poses: waving (welcome), celebrating (success), debugging (not found), thinking (no
 * access), waiting (loading), error (errors), sleeping (empty), family_logo.
 * Keep him in character; don't redraw him or make new pictures of him.
 */
import { cn } from './components';

/** Poses that also come animated (sherryl/animated/). */
export type AnimatedPose = 'celebrating' | 'debugging' | 'thinking' | 'waiting';
export type Pose = 'waving' | 'sleeping' | 'error' | 'family_logo' | AnimatedPose;
const ANIMATED = new Set<string>(['celebrating', 'debugging', 'thinking', 'waiting'] satisfies AnimatedPose[]);
const SIZES = { sm: 'size-16', md: 'size-28', lg: 'size-40' } as const;

/** Where the pictures are. account.webecke.dev passes its own `/sherryl`. */
export const SHERRYL_ART = 'https://account.webecke.dev/sherryl';

/**
 * Sherryl in a light circle. Animated poses move (an animated WebP, no JavaScript),
 * except for people who've asked their device to reduce motion: they get the still.
 * Apps: allow https://account.webecke.dev in your CSP's img-src (the template does).
 */
export function Sherryl({ pose, size = 'md', className, art = SHERRYL_ART }: { pose: Pose; size?: keyof typeof SIZES; className?: string; art?: string }) {
  const still = `${art}/${pose}.webp`;
  const img = <img src={ANIMATED.has(pose) ? `${art}/animated/${pose}.webp` : still} alt="Sherryl B Goat" width={320} height={320} className="size-[88%] object-contain" />;
  return (
    <span data-pose={pose} className={cn('bg-spot inline-flex shrink-0 items-center justify-center rounded-full', SIZES[size], className)}>
      {ANIMATED.has(pose) ? (
        <picture className="contents">
          <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
          {img}
        </picture>
      ) : (
        img
      )}
    </span>
  );
}
