// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createUserStore,
  findPeople,
  getPeople,
  isHumanCheckFailed,
  login,
  logout,
  PeopleError,
  useHumanCheck,
  usePeople,
  usePeopleSearch,
  useKnownUser,
  useUser,
  type HumanCheck,
  type UserStore,
} from '../src/react';
import { KNOWN_USER_KEY, knownUser, noteSignedIn } from '../src/offline';
import { mom } from './helpers';

function Hello({ store }: { store: UserStore }) {
  const { user, loading, error } = useUser(store);
  if (loading) return <p>loading</p>;
  if (error) return <p>error: {error.message}</p>;
  return <p>{user ? `hi ${user.name}` : 'signed out'}</p>;
}

const meResponse = (user: unknown) => vi.fn(async () => Response.json({ user }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('useUser', () => {
  it('shows loading, then the user', async () => {
    const fetchMock = meResponse(mom);
    const store = createUserStore(fetchMock as unknown as typeof fetch);
    render(<Hello store={store} />);
    expect(screen.getByText('loading')).toBeTruthy();
    expect(await screen.findByText('hi Mom')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith('/_webecke/me', { credentials: 'same-origin', cache: 'no-store' });
  });

  it('shares one request across components', async () => {
    const fetchMock = meResponse(null);
    const store = createUserStore(fetchMock as unknown as typeof fetch);
    render(<><Hello store={store} /><Hello store={store} /><Hello store={store} /></>);
    expect(await screen.findAllByText('signed out')).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports errors', async () => {
    const store = createUserStore((async () => new Response('', { status: 502 })) as unknown as typeof fetch);
    render(<Hello store={store} />);
    expect(await screen.findByText('error: /_webecke/me returned 502')).toBeTruthy();
  });

  it('refresh picks up a new user', async () => {
    let user: unknown = null;
    const store = createUserStore((async () => Response.json({ user })) as unknown as typeof fetch);
    render(<Hello store={store} />);
    await screen.findByText('signed out');
    user = mom;
    await act(() => store.refresh());
    expect(screen.getByText('hi Mom')).toBeTruthy();
  });
});

describe('remembering who was signed in', () => {
  it('useUser remembers the person, and keeps them when the gate says nobody (a pass that ran out)', async () => {
    localStorage.clear();
    let user: unknown = mom;
    const store = createUserStore((async () => Response.json({ user })) as unknown as typeof fetch);
    render(<Hello store={store} />);
    await screen.findByText('hi Mom');
    expect(knownUser()?.id).toBe(mom.id);
    user = null;
    await act(() => store.refresh());
    expect(screen.getByText('signed out')).toBeTruthy();
    expect(knownUser()?.id).toBe(mom.id);
    // Someone else signing in replaces them.
    user = { ...mom, id: 'usr_dad', name: 'Dad' };
    await act(() => store.refresh());
    expect(knownUser()?.id).toBe('usr_dad');
  });

  it('useUser keeps the person when there’s no signal', async () => {
    localStorage.clear();
    noteSignedIn(mom);
    const store = createUserStore((async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch);
    render(<Hello store={store} />);
    await screen.findByText('hi Mom');
    expect(knownUser()?.id).toBe(mom.id);
  });

  it('useKnownUser follows sign-ins and sign-outs', async () => {
    localStorage.clear();
    function Who() {
      const known = useKnownUser();
      return <p>{known ? `known ${known.name}` : 'nobody'}</p>;
    }
    render(<Who />);
    expect(screen.getByText('nobody')).toBeTruthy();
    act(() => noteSignedIn(mom));
    expect(screen.getByText('known Mom')).toBeTruthy();
    act(() => noteSignedIn(null));
    expect(screen.getByText('nobody')).toBeTruthy();
  });
});

describe('with no signal', () => {
  const noSignal = (async () => {
    throw new TypeError('Failed to fetch');
  }) as unknown as typeof fetch;

  function Who({ store }: { store: UserStore }) {
    const { user, loading, error, offline } = useUser(store);
    if (loading) return <p>loading</p>;
    if (error) return <p>error</p>;
    return <p>{user ? `${user.name} ${user.role} ${user.groups.join(',')} [${user.email}]${offline ? ' offline' : ''}` : 'signed out'}</p>;
  }

  it('useUser goes on as the last person signed in here, without their email', async () => {
    localStorage.clear();
    noteSignedIn({ ...mom, role: 'admin' });
    const store = createUserStore(noSignal);
    render(<Who store={store} />);
    expect(await screen.findByText('Mom admin family [] offline')).toBeTruthy();
    expect(store.getState()).toMatchObject({ status: 'ready', offline: true, user: { id: mom.id, email: '' } });
    // The email was never kept on the phone.
    expect(localStorage.getItem(KNOWN_USER_KEY)).not.toContain('mom@example.com');
  });

  it('is still an error when nobody was signed in here', async () => {
    localStorage.clear();
    const store = createUserStore(noSignal);
    render(<Who store={store} />);
    expect(await screen.findByText('error')).toBeTruthy();
  });

  it('is still an error when the gate answers with one, even with someone remembered', async () => {
    localStorage.clear();
    noteSignedIn(mom);
    const store = createUserStore((async () => new Response('', { status: 502 })) as unknown as typeof fetch);
    render(<Who store={store} />);
    expect(await screen.findByText('error')).toBeTruthy();
  });

  it('goes on as them while a slow gate keeps everyone waiting, then takes the gate’s answer', async () => {
    localStorage.clear();
    noteSignedIn(mom);
    let answer: (r: Response) => void = () => {};
    const store = createUserStore((() => new Promise<Response>((r) => (answer = r))) as unknown as typeof fetch, undefined, { offlineAfterMs: 20 });
    render(<Who store={store} />);
    expect(screen.getByText('loading')).toBeTruthy();
    expect(await screen.findByText('Mom member family [] offline')).toBeTruthy();
    await act(async () => answer(Response.json({ user: null })));
    expect(await screen.findByText('signed out')).toBeTruthy();
  });

  it('asks the gate again when the signal comes back, and when the app comes back to the front', async () => {
    localStorage.clear();
    noteSignedIn(mom);
    let online = false;
    const fetchMock = vi.fn(async () => {
      if (!online) throw new TypeError('Failed to fetch');
      return Response.json({ user: mom });
    });
    const store = createUserStore(fetchMock as unknown as typeof fetch);
    render(<Who store={store} />);
    await screen.findByText('Mom member family [] offline');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    online = true;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText('Mom member family [mom@example.com]')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // Back to the front while online: nothing to ask.
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('login / logout', () => {
  it('go through the gate with the current page as the return path', () => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location, pathname: '/list', search: '?q=pie', hash: '#top', assign,
    } as Location);
    login();
    expect(assign).toHaveBeenLastCalledWith('/_webecke/login?return=%2Flist%3Fq%3Dpie%23top');
  });

  it('logout forgets who uses this phone', () => {
    noteSignedIn(mom);
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    logout('/');
    expect(knownUser()).toBeNull();
  });

  it('logout submits a POST form (no GET logout)', () => {
    const submitted: { method: string; action: string }[] = [];
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      submitted.push({ method: this.method.toLowerCase(), action: this.getAttribute('action')! });
    });
    logout('/list');
    expect(submitted).toEqual([{ method: 'post', action: '/_webecke/logout?return=%2Flist' }]);
  });
});

describe('useHumanCheck', () => {
  /** A stand-in for Cloudflare's script: answers when told to. */
  function fakeTurnstile() {
    const widgets: { el: HTMLElement; opts: Record<string, unknown> }[] = [];
    const api = {
      render: vi.fn((el: HTMLElement, opts: Record<string, unknown>) => {
        widgets.push({ el, opts });
        return `w${widgets.length}`;
      }),
      reset: vi.fn(),
      remove: vi.fn(),
    };
    (window as unknown as { turnstile?: unknown }).turnstile = api;
    const answer = (a: string) => act(() => (widgets.at(-1)!.opts.callback as (a: string) => void)(a));
    return { api, widgets, answer };
  }
  afterEach(() => {
    delete (window as unknown as { turnstile?: unknown }).turnstile;
  });

  function Form({ onReady, siteKey = 'site-key', timeoutMs }: { onReady(h: HumanCheck): void; siteKey?: string | null; timeoutMs?: number }) {
    const human = useHumanCheck({ fetch: (async () => Response.json({ siteKey })) as unknown as typeof fetch, timeoutMs });
    onReady(human);
    return <div data-testid="check" ref={human.ref}>{human.unavailable ? 'unavailable' : ''}</div>;
  }

  it('shows the widget with the platform’s site key, in the div', async () => {
    const t = fakeTurnstile();
    render(<Form onReady={() => {}} />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalled());
    expect(t.widgets[0]!.el).toBe(screen.getByTestId('check'));
    expect(t.widgets[0]!.opts.sitekey).toBe('site-key');
  });

  it('shows the widget for everyone, without asking who’s signed in (the gate decides who skips it)', async () => {
    const t = fakeTurnstile();
    const fetchImpl = vi.fn(async () => Response.json({ siteKey: 'site-key' }));
    let human!: HumanCheck;
    function Signed() {
      human = useHumanCheck({ fetch: fetchImpl as unknown as typeof fetch });
      return <div ref={human.ref} />;
    }
    render(<Signed />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalled());
    expect(fetchImpl.mock.calls.map((c) => String((c as unknown[])[0]))).toEqual(['/_webecke/human-check']);
    const pending = human.headers();
    t.answer('answer-1');
    expect(await pending).toEqual({ 'x-webecke-human': 'answer-1' });
  });

  it('headers() waits for the answer, uses it once and starts a fresh check', async () => {
    const t = fakeTurnstile();
    let human!: HumanCheck;
    render(<Form onReady={(h) => (human = h)} />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalled());
    const pending = human.headers();
    t.answer('answer-1');
    expect(await pending).toEqual({ 'x-webecke-human': 'answer-1' });
    expect(t.api.reset).toHaveBeenCalledWith('w1');
    // The spent answer isn't handed out again.
    t.answer('answer-2');
    expect(await human.headers()).toEqual({ 'x-webecke-human': 'answer-2' });
  });

  it('headers() gives up with {} after the timeout', async () => {
    const t = fakeTurnstile();
    let human!: HumanCheck;
    render(<Form onReady={(h) => (human = h)} timeoutMs={20} />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalled());
    expect(await human.headers()).toEqual({});
  });

  it('says unavailable, and headers() gives {}, without a site key', async () => {
    fakeTurnstile();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    let human!: HumanCheck;
    render(<Form onReady={(h) => (human = h)} siteKey={null} />);
    expect(await screen.findByText('unavailable')).toBeTruthy();
    expect(await human.headers()).toEqual({});
  });

  it('follows the div when it goes away and comes back', async () => {
    const t = fakeTurnstile();
    let human!: HumanCheck;
    function Page({ thanks }: { thanks: boolean }) {
      const h = useHumanCheck({ fetch: (async () => Response.json({ siteKey: 'site-key' })) as unknown as typeof fetch });
      human = h;
      return thanks ? <p>thanks</p> : <div data-testid="check" ref={h.ref} />;
    }
    const { rerender } = render(<Page thanks={false} />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalledTimes(1));
    t.answer('first');
    rerender(<Page thanks={true} />);
    expect(t.api.remove).toHaveBeenCalledWith('w1');
    rerender(<Page thanks={false} />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalledTimes(2));
    expect(t.widgets[1]!.el).toBe(screen.getByTestId('check'));
    // The old widget's answer went with it; the new one's is used.
    const pending = human.headers();
    t.answer('second');
    expect(await pending).toEqual({ 'x-webecke-human': 'second' });
  });

  it('removes the widget when the form goes away', async () => {
    const t = fakeTurnstile();
    const { unmount } = render(<Form onReady={() => {}} />);
    await vi.waitFor(() => expect(t.api.render).toHaveBeenCalled());
    unmount();
    expect(t.api.remove).toHaveBeenCalledWith('w1');
  });

  it('isHumanCheckFailed spots the gate’s refusal', () => {
    expect(isHumanCheckFailed({ error: 'human_check_failed', message: 'x' })).toBe(true);
    expect(isHumanCheckFailed({ error: 'other' })).toBe(false);
    expect(isHumanCheckFailed(null)).toBe(false);
  });
});

describe('people', () => {
  const dad = { id: 'u2', name: 'Dad', picture: null };
  const answer = (people: unknown[] = [dad]) => vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ people }));
  const asFetch = (f: unknown) => f as typeof fetch;

  it('findPeople asks the gate, and skips queries too short to ask', async () => {
    const f = answer();
    expect(await findPeople('  Da ', { fetch: asFetch(f) })).toEqual([dad]);
    expect(f).toHaveBeenCalledWith('/_webecke/people?q=Da', expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' }));
    expect(await findPeople('D', { fetch: asFetch(f) })).toEqual([]);
    expect(await findPeople('x'.repeat(101), { fetch: asFetch(f) })).toEqual([]);
    expect(f).toHaveBeenCalledTimes(1);
    // An email needs no minimum.
    await findPeople('d@example.com', { fetch: asFetch(f) });
    expect(f).toHaveBeenLastCalledWith('/_webecke/people?q=d%40example.com', expect.anything());
  });

  it('getPeople asks in batches of 50, once per id', async () => {
    const f = vi.fn(async (url: string) => {
      const ids = new URL(url, 'https://x.invalid').searchParams.get('ids')!.split(',');
      return Response.json({ people: ids.map((id) => ({ id, name: id, picture: null })) });
    });
    const ids = Array.from({ length: 120 }, (_, i) => `u${i}`);
    const found = await getPeople([...ids, 'u1', '', 'a,b'], { fetch: asFetch(f) });
    expect(found).toHaveLength(120);
    expect(f).toHaveBeenCalledTimes(3);
    expect(await getPeople([], { fetch: asFetch(f) })).toEqual([]);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('turns the gate’s refusals into PeopleError', async () => {
    const f = vi.fn(async () => Response.json({ error: 'rate_limited' }, { status: 429 }));
    const err = await findPeople('Dad', { fetch: asFetch(f) }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PeopleError);
    expect(err).toMatchObject({ status: 429, code: 'rate_limited' });
    const broken = await findPeople('Dad', { fetch: asFetch(vi.fn(async () => new Response('oops', { status: 502 }))) }).catch((e: unknown) => e);
    expect(broken).toMatchObject({ status: 502, code: 'unavailable' });
  });

  function Search({ q, f }: { q: string; f: typeof fetch }) {
    const { people, loading, error } = usePeopleSearch(q, { fetch: f, debounceMs: 10 });
    if (error) return <p>error</p>;
    if (loading) return <p>searching</p>;
    return <p>{people.length ? people.map((p) => p.name).join(',') : 'nobody'}</p>;
  }

  it('usePeopleSearch waits for typing to pause and keeps only the latest answer', async () => {
    const f = answer();
    const { rerender } = render(<Search q="D" f={asFetch(f)} />);
    expect(screen.getByText('nobody')).toBeTruthy();
    rerender(<Search q="Da" f={asFetch(f)} />);
    rerender(<Search q="Dad" f={asFetch(f)} />);
    expect(screen.getByText('searching')).toBeTruthy();
    expect(await screen.findByText('Dad')).toBeTruthy();
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]![0]).toBe('/_webecke/people?q=Dad');
  });

  function Names({ ids, f }: { ids: string[]; f: typeof fetch }) {
    const { people, loading } = usePeople(ids, { fetch: f });
    if (loading) return <p>loading</p>;
    return <p>{ids.map((id) => people[id]?.name ?? 'Someone').join(',')}</p>;
  }

  it('usePeople gives names by id, and leaves out who it can’t show', async () => {
    const f = answer();
    render(<Names ids={['u2', 'gone']} f={asFetch(f)} />);
    expect(screen.getByText('loading')).toBeTruthy();
    expect(await screen.findByText('Dad,Someone')).toBeTruthy();
    expect(f.mock.calls[0]![0]).toBe('/_webecke/people?ids=gone%2Cu2');
  });
});
