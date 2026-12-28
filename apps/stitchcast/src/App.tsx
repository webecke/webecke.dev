/**
 * StitchCast: a family temperature blanket. Log each day's high, match it to a yarn,
 * and mark the row crocheted now or later. Anyone signed in can work on every project.
 *
 * Built for phones first: one column, 16px fields, 44px tap targets. Check it at
 * 390px and about 1280px, in light and dark mode.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Container } from '@webecke/ui';
import { BookOpen, Layers, LoaderCircle, Settings } from 'lucide-react';
import { useEffect, useState } from 'react';
import appJson from '../app.json';
import type { DayEntry, ProjectState, ProjectSummary } from '../shared/stitchcast';
import { api } from './api';
import { BlanketTab } from './components/BlanketTab';
import { Header } from './components/Header';
import { CreateDialog, ProjectTab } from './components/ProjectTab';
import { YarnKeyTab } from './components/YarnKeyTab';
import { currentYear } from './dates';

type Tab = 'blanket' | 'yarn' | 'project';

const STORE_KEY = 'stitchcast:project';

function readStoredProject(): string | null {
  try {
    return localStorage.getItem(STORE_KEY);
  } catch {
    return null;
  }
}

function storeProject(id: string | null) {
  try {
    if (id) localStorage.setItem(STORE_KEY, id);
    else localStorage.removeItem(STORE_KEY);
  } catch {
    /* private mode */
  }
}

export function App() {
  const { user, loading } = useUser();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [state, setState] = useState<ProjectState | null>(null);
  const [tab, setTab] = useState<Tab>('blanket');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function loadList(prefer?: string | null) {
    const { projects: list } = await api<{ projects: ProjectSummary[] }>('/api/projects');
    setProjects(list);
    const wanted = prefer ?? readStoredProject();
    const next = list.find((p) => p.id === wanted) ?? list[0] ?? null;
    if (!next) {
      setState(null);
      storeProject(null);
      return;
    }
    const loaded = await api<ProjectState>(`/api/projects/${next.id}`);
    setState(loaded);
    storeProject(next.id);
  }

  useEffect(() => {
    if (!user) return;
    loadList().catch((e: Error) => setError(e.message));
  }, [user]);

  async function run(work: () => Promise<void>) {
    setError(null);
    setSaving(true);
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
      throw err;
    } finally {
      setSaving(false);
    }
  }

  async function refreshFrom(next: ProjectState) {
    setState(next);
    setProjects((list) => {
      const summary = next.project;
      if (!list) return [summary];
      const without = list.filter((p) => p.id !== summary.id);
      return [summary, ...without].sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
    });
    storeProject(next.project.id);
  }

  async function switchProject(id: string) {
    setError(null);
    try {
      const loaded = await api<ProjectState>(`/api/projects/${id}`);
      setState(loaded);
      storeProject(id);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const waiting = loading || (user && projects === null && !error);

  return (
    <div className="stitch-page flex min-h-svh flex-col overflow-x-hidden">
      <Header appName={appJson.name} />
      <Container wide className="flex flex-1 flex-col gap-4 py-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {waiting ? (
          <p className="text-muted-foreground flex items-center justify-center gap-2 py-10">
            <LoaderCircle className="size-5 animate-spin" /> Loading…
          </p>
        ) : !state ? (
          <Card>
            <CardHeader>
              <CardTitle>Start a temperature blanket</CardTitle>
              <CardDescription>
                Look up the day's high, pick the matching yarn, and keep the rows together. You can log the temperature now and crochet later.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button type="button" className="w-full sm:w-auto" onClick={() => setCreating(true)}>
                New blanket
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-bold">{state.project.name}</h2>
              <p className="text-muted-foreground">
                {state.project.year} temperature blanket
                {state.project.yarnWeight ? ` · ${state.project.yarnWeight}` : ''}
                {state.project.hookSize ? ` · ${state.project.hookSize}` : ''}
              </p>
            </div>

            {tab === 'blanket' && (
              <BlanketTab
                state={state}
                saving={saving}
                onSaveDay={(input) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/entries`, { method: 'POST', body: JSON.stringify(input) });
                    await refreshFrom(next);
                  })
                }
                onToggle={(entry: DayEntry, crocheted: boolean) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/entries/${entry.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ crocheted }),
                    });
                    await refreshFrom(next);
                  })
                }
                onUpdateDay={(id, input) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/entries/${id}`, { method: 'PUT', body: JSON.stringify(input) });
                    await refreshFrom(next);
                  })
                }
                onRemoveDay={(id) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/entries/${id}`, { method: 'DELETE' });
                    await refreshFrom(next);
                  })
                }
              />
            )}

            {tab === 'yarn' && (
              <YarnKeyTab
                state={state}
                saving={saving}
                onAdd={(input) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/ranges`, { method: 'POST', body: JSON.stringify(input) });
                    await refreshFrom(next);
                  })
                }
                onUpdate={(id, input) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/ranges/${id}`, { method: 'PUT', body: JSON.stringify(input) });
                    await refreshFrom(next);
                  })
                }
                onRemove={(id) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}/ranges/${id}`, { method: 'DELETE' });
                    await refreshFrom(next);
                  })
                }
              />
            )}

            {tab === 'project' && projects && (
              <ProjectTab
                projects={projects}
                state={state}
                saving={saving}
                onSwitch={switchProject}
                onCreate={(input) =>
                  run(async () => {
                    const next = await api<ProjectState>('/api/projects', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: input.name,
                        year: input.year,
                        stitchesPerRow: 150,
                        rowsPerDay: 1,
                      }),
                    });
                    await refreshFrom(next);
                    setTab('blanket');
                  })
                }
                onSave={(input) =>
                  run(async () => {
                    const next = await api<ProjectState>(`/api/projects/${state.project.id}`, { method: 'PUT', body: JSON.stringify(input) });
                    await refreshFrom(next);
                  })
                }
                onDelete={() =>
                  run(async () => {
                    const { projects: list } = await api<{ projects: ProjectSummary[] }>(`/api/projects/${state.project.id}`, { method: 'DELETE' });
                    setProjects(list);
                    if (list[0]) {
                      const loaded = await api<ProjectState>(`/api/projects/${list[0].id}`);
                      setState(loaded);
                      storeProject(list[0].id);
                    } else {
                      setState(null);
                      storeProject(null);
                    }
                    setTab('blanket');
                  })
                }
              />
            )}
          </>
        )}
      </Container>

      {state && (
        <nav className="tab-bar bg-card fixed inset-x-0 bottom-0 z-30 border-t" aria-label="StitchCast">
          <div className="mx-auto grid max-w-lg grid-cols-3">
            <TabButton current={tab} id="blanket" label="Blanket" icon={Layers} onClick={() => setTab('blanket')} />
            <TabButton current={tab} id="yarn" label="Yarn Key" icon={BookOpen} onClick={() => setTab('yarn')} />
            <TabButton current={tab} id="project" label="Project" icon={Settings} onClick={() => setTab('project')} />
          </div>
        </nav>
      )}

      {creating && (
        <CreateDialog
          saving={saving}
          onClose={() => setCreating(false)}
          onCreate={(input) =>
            run(async () => {
              const next = await api<ProjectState>('/api/projects', {
                method: 'POST',
                body: JSON.stringify({ name: input.name, year: input.year || currentYear(), stitchesPerRow: 150, rowsPerDay: 1 }),
              });
              await refreshFrom(next);
              setCreating(false);
              setTab('blanket');
            })
          }
        />
      )}
    </div>
  );
}

function TabButton({
  current,
  id,
  label,
  icon: Icon,
  onClick,
}: {
  current: Tab;
  id: Tab;
  label: string;
  icon: typeof Layers;
  onClick: () => void;
}) {
  const active = current === id;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${active ? 'text-primary' : 'text-muted-foreground'}`}
    >
      <Icon className="size-5" />
      {label}
    </button>
  );
}
