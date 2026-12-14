/** games.webecke.dev's front page: the list of games. */
import { Container } from '@webecke/ui';
import { ChevronRight } from 'lucide-react';
import { GAMES } from './games';
import { Bunting, Tent } from './components/Carnival';
import { Link } from './router';

export function Hub() {
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <div className="bg-card shadow-card overflow-hidden rounded-2xl border">
        <Bunting className="h-7" />
        <div className="flex items-center gap-3 px-4 pt-1 pb-4">
          <Tent className="sway size-16 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <h2 className="text-2xl font-bold">Pick a game</h2>
            <p className="text-muted-foreground">Little games for phones. No ads, ever.</p>
          </div>
        </div>
      </div>
      <ul className="grid gap-3 md:grid-cols-2">
        {GAMES.map(({ slug, name, tagline, Icon }) => (
          <li key={slug}>
            <Link
              href={`/${slug}`}
              className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex h-full items-center gap-4 rounded-2xl border p-3 focus-visible:ring-2 focus-visible:outline-none"
            >
              <Icon className="size-[4.5rem] shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-lg font-bold">{name}</span>
                <span className="text-muted-foreground text-sm">{tagline}</span>
              </span>
              <ChevronRight className="text-muted-foreground size-5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground text-center text-sm">More games on the way.</p>
    </Container>
  );
}
