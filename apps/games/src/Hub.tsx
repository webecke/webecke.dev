/** games.webecke.dev's front page: a box to join any game by its code, then the games in a section for each game type, each showing how many play. */
import { Container } from '@webecke/ui';
import { Bot, ChevronRight, Users } from 'lucide-react';
import { GAMES, type Game } from './games';
import { GAME_TYPE_INFO } from '../shared/games';
import { byType, playersLabel } from './games/players';
import { Bunting, Tent } from './components/Carnival';
import { Link } from './router';
import { CodeJoin } from './components/CodeJoin';

export function Hub() {
  const sections = byType(GAMES);
  return (
    <Container wide className="flex flex-1 flex-col gap-5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <div className="bg-card shadow-card overflow-hidden rounded-2xl border">
        <Bunting className="h-7" />
        <div className="flex flex-col gap-4 px-4 pt-1 pb-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Tent className="sway size-16 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <h2 className="text-2xl font-bold">Pick a game</h2>
              <p className="text-muted-foreground">Little games for phones. No ads, ever.</p>
            </div>
          </div>
          <div className="flex w-full flex-col gap-1.5 md:max-w-xs">
            <p className="text-sm font-semibold">Got a code? Join any game.</p>
            <CodeJoin notFound="There’s no game with that code. Check it with whoever has the game." />
          </div>
        </div>
        <nav aria-label="Game types" className="flex flex-wrap gap-2 px-4 pb-4">
          {sections.map(({ type }) => (
            <a
              key={type}
              href={`#${type}`}
              className="bg-muted hover:bg-accent focus-visible:ring-ring inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
            >
              {GAME_TYPE_INFO[type].name}
            </a>
          ))}
        </nav>
      </div>
      {sections.map(({ type, games }) => (
        <section key={type} id={type} aria-labelledby={`${type}-heading`} className="flex scroll-mt-[calc(env(safe-area-inset-top)+4.75rem)] flex-col gap-3">
          <div className="flex flex-col gap-0.5 px-1 pt-2">
            <h2 id={`${type}-heading`} className="text-xl font-bold">
              {GAME_TYPE_INFO[type].name}
            </h2>
            <p className="text-muted-foreground text-sm">{GAME_TYPE_INFO[type].blurb}</p>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {games.map((game) => (
              <GameCard key={game.slug} game={game} />
            ))}
          </ul>
        </section>
      ))}
      <p className="text-muted-foreground text-center text-sm">More games on the way.</p>
    </Container>
  );
}

function GameCard({ game: { slug, name, tagline, Icon, players } }: { game: Game }) {
  return (
    <li>
      <Link
        href={`/${slug}`}
        className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex h-full items-center gap-4 rounded-2xl border p-3 focus-visible:ring-2 focus-visible:outline-none"
      >
        <Icon className="size-[4.5rem] shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-lg font-bold">{name}</span>
          <span className="text-muted-foreground text-sm">{tagline}</span>
          <span className="text-muted-foreground mt-1 inline-flex items-center gap-1 text-xs font-medium">
            <Users aria-hidden className="size-3.5" />
            {playersLabel(players)}
            {players.computer && (
              <>
                <span aria-hidden>·</span>
                <Bot aria-hidden className="size-3.5" />
                <span className="sr-only">, computer players can join in</span>
              </>
            )}
          </span>
        </span>
        <ChevronRight className="text-muted-foreground size-5 shrink-0" />
      </Link>
    </li>
  );
}
