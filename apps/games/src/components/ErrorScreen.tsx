/**
 * What shows instead of a blank page when something on it breaks. Most often it's a page
 * from before a deploy meeting the new build, so it first reloads onto the newest one
 * (src/build.ts); a page that keeps breaking (too many reloads lately) says so, with a
 * Reload button and a way home.
 */
import { Button, Sherryl } from '@webecke/ui';
import { LoaderCircle } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { checkBuild, reloadPage } from '../build';

type State = { failed: false } | { failed: true; stuck: boolean };

export class ErrorScreen extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true, stuck: false };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack);
    void checkBuild(true).then((reloading) => {
      if (!reloading && !reloadPage()) this.setState({ failed: true, stuck: true });
    });
  }

  render() {
    const s = this.state;
    if (!s.failed) return this.props.children;
    return (
      <main className="bg-background text-foreground flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        {s.stuck ? (
          <>
            <Sherryl pose="error" size="lg" className="rounded-none bg-transparent" />
            <h1 className="font-heading text-2xl font-bold">Something went wrong</h1>
            <p className="text-muted-foreground max-w-sm">Reloading usually fixes it. If you were in a game, you'll keep your seat.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => location.reload()}>Reload</Button>
              <Button variant="outline" onClick={() => location.assign('/')}>
                Front page
              </Button>
            </div>
          </>
        ) : (
          <>
            <LoaderCircle className="text-primary size-10 animate-spin" aria-hidden />
            <p className="text-lg font-medium" role="status">
              Getting the newest version…
            </p>
          </>
        )}
      </main>
    );
  }
}
