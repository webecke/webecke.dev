/**
 * Starting a game, one step at a time: the pieces every turn-based game's new-game flow is
 * made of (Tack's src/games/tack/NewGame.tsx, and the table games' src/table/setup.tsx).
 * Each step is a page with its own address, so Back works. They use only the color tokens,
 * so they wear the game's own look; on Tack's chalkboard they turn to chalk (styles.css).
 */
import { cn } from '@webecke/ui';
import { ChevronRight, Globe, Smartphone } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from '../router';

/** One step: how far along you are, the question, and its choices. */
export function SetupStep({ at, of, title, children }: { at: number; of: number; title: ReactNode; children: ReactNode }) {
  return (
    <div className="step-in mx-auto flex w-full max-w-2xl flex-col gap-4" key={at}>
      <div className="flex flex-col gap-2">
        <Steps at={at} of={of} />
        <h3 className="choice-title font-heading text-2xl font-bold">{title}</h3>
      </div>
      {children}
    </div>
  );
}

/** "Step 2 of 3", as dots. */
function Steps({ at, of }: { at: number; of: number }) {
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`Step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={cn('h-1.5 rounded-full transition-all', i + 1 === at ? 'step-dot-here w-8' : i + 1 < at ? 'bg-foreground/60 w-4' : 'bg-foreground/20 w-4')} />
      ))}
    </div>
  );
}

/**
 * A big choice: a picture, a title, a line about it. A link with `href`, a button with
 * `onClick`. `picked` outlines it.
 */
export function ChoiceTile({
  href,
  onClick,
  picture,
  title,
  detail,
  aside,
  picked,
}: {
  href?: string;
  onClick?: () => void;
  picture?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  aside?: ReactNode;
  picked?: boolean;
}) {
  const cls = cn(
    'choice flex min-h-20 w-full cursor-pointer items-center gap-4 p-4 text-left transition-colors',
    'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none',
    picked && 'choice-picked',
  );
  const inner = (
    <>
      {picture}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="choice-title font-heading text-xl leading-tight font-bold">{title}</span>
        {detail && <span className="text-muted-foreground text-sm">{detail}</span>}
      </span>
      {aside ?? (href && <ChevronRight className="text-muted-foreground size-5 shrink-0" />)}
    </>
  );
  if (href)
    return (
      <Link href={href} className={cls}>
        {inner}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} aria-pressed={picked} className={cls}>
      {inner}
    </button>
  );
}

/** A tile's picture: whatever is drawn, in the same square on every tile. */
export function TilePicture({ children }: { children: ReactNode }) {
  return <span className="flex size-16 shrink-0 items-center justify-center">{children}</span>;
}

type Way = { detail: ReactNode } & ({ href: string; onClick?: undefined } | { onClick: () => void; href?: undefined });

/** "Who are you playing?": the computer, friends here, or someone online. The same three in every game. */
export function WhoTiles({ computer, friends, online }: { computer: Way & { picture: ReactNode }; friends: Way & { title: string }; online: Way }) {
  const { picture, ...bot } = computer;
  return (
    <>
      <ChoiceTile {...bot} picture={<TilePicture>{picture}</TilePicture>} title="The computer" />
      <ChoiceTile
        {...friends}
        picture={
          <TilePicture>
            <Smartphone className="size-9" />
          </TilePicture>
        }
      />
      <ChoiceTile
        {...online}
        picture={
          <TilePicture>
            <Globe className="size-9" />
          </TilePicture>
        }
        title="Someone online"
      />
    </>
  );
}
