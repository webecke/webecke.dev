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
  createPushStore,
  useHumanCheck,
  usePush,
  usePeople,
  usePeopleSearch,
  useKnownUser,
  useUser,
  type HumanCheck,
  type PushPlatform,
  type PushStore,
  type PushSubscriptionLike,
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

  /** Records fetches and the sign-out form, in order. */
  function recordLogout() {
    const order: string[] = [];
    const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
      order.push(`fetch ${input} ${init?.body ?? ''}`);
      return new Response('{}', { headers: { 'content-type': 'application/json' } });
    });
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      order.push(`submit ${this.getAttribute('action')}`);
    });
    return order;
  }

  it('logout turns off this device’s notifications even on a page that never used usePush()', async () => {
    const order = recordLogout();
    const sub = { endpoint: 'https://web.push.apple.com/this-phone', unsubscribe: vi.fn(async () => true), toJSON: () => ({}) };
    Object.defineProperty(window, 'pushManager', { value: { getSubscription: async () => sub }, configurable: true });
    try {
      logout('/');
      expect(order).toEqual([]); // waits for the turn-off
      await vi.waitFor(() => expect(order.at(-1)).toBe('submit /_webecke/logout?return=%2F'));
      expect(order[0]).toBe('fetch /_webecke/push/off {"endpoint":"https://web.push.apple.com/this-phone"}');
      expect(sub.unsubscribe).toHaveBeenCalled();
    } finally {
      delete (window as { pushManager?: unknown }).pushManager;
      vi.unstubAllGlobals();
    }
  });

  it('logout tells the platform nothing when this device has no notifications', async () => {
    const order = recordLogout();
    Object.defineProperty(window, 'pushManager', { value: { getSubscription: async () => null }, configurable: true });
    try {
      logout('/');
      await vi.waitFor(() => expect(order).toEqual(['submit /_webecke/logout?return=%2F']));
    } finally {
      delete (window as { pushManager?: unknown }).pushManager;
      vi.unstubAllGlobals();
    }
  });

  it('logout ignores the offline service worker, which covers the whole site', async () => {
    const order = recordLogout();
    // Only the SDK's offline worker is installed (scope /). Asked for /_webecke/push/,
    // the browser hands it back, since its scope covers that URL too.
    const offlineSub = { endpoint: 'https://fcm.googleapis.com/not-ours', unsubscribe: vi.fn(async () => true) };
    const offline = { scope: 'https://app.example.com/', pushManager: { getSubscription: async () => offlineSub } };
    const getRegistration = vi.fn(async () => offline);
    Object.defineProperty(navigator, 'serviceWorker', { value: { getRegistration }, configurable: true });
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('Notification', { permission: 'granted' });
    try {
      logout('/');
      await vi.waitFor(() => expect(order).toEqual(['submit /_webecke/logout?return=%2F']));
      expect(getRegistration).toHaveBeenCalledWith('/_webecke/push/');
      expect(offlineSub.unsubscribe).not.toHaveBeenCalled();
    } finally {
      delete (navigator as { serviceWorker?: unknown }).serviceWorker;
      vi.unstubAllGlobals();
    }
  });

  it('logout signs out after 2 seconds even if turning off hangs', async () => {
    vi.useFakeTimers();
    const order = recordLogout();
    Object.defineProperty(window, 'pushManager', { value: { getSubscription: () => new Promise(() => {}) }, configurable: true });
    try {
      logout('/');
      await vi.advanceTimersByTimeAsync(1999);
      expect(order).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(order).toEqual(['submit /_webecke/logout?return=%2F']);
    } finally {
      delete (window as { pushManager?: unknown }).pushManager;
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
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

describe('usePush', () => {
  /** A stand-in for the gate's /_webecke/push/*, keeping subscriptions like Account would. */
  function fakeServer(opts: { key?: string | null | 404; signedIn?: boolean; failStatus?: boolean } = {}) {
    const subs = new Map<string, { endpoint: string; keys: unknown }>();
    const calls: { action: string; body: unknown }[] = [];
    const server = {
      subs,
      calls,
      key: opts.key === undefined ? 'BPUBLICKEY' : opts.key,
      signedIn: opts.signedIn ?? true,
      failStatus: opts.failStatus ?? false,
      fetch: vi.fn(async (input: string, init?: RequestInit) => {
        if (input === '/_webecke/push/key') {
          if (server.key === 404) return new Response('Not found', { status: 404 });
          return Response.json({ key: server.key });
        }
        const action = input.replace('/_webecke/push/', '');
        const body = JSON.parse(String(init?.body ?? '{}'));
        calls.push({ action, body });
        if (!server.signedIn) return Response.json({ error: 'login_required' }, { status: 401 });
        if (action === 'status') {
          if (server.failStatus) return new Response('', { status: 503 });
          return Response.json({
            on: subs.has(body.endpoint),
            devices: [...subs.keys()].map((e) => ({ kind: e.startsWith('dev:') ? 'other' : 'apple', thisDevice: e === body.endpoint })),
          });
        }
        if (action === 'on') subs.set(body.endpoint, body);
        if (action === 'off') {
          if (body.all) subs.clear();
          else subs.delete(body.endpoint);
        }
        return new Response(null, { status: 204 });
      }),
    };
    return server;
  }

  /** A stand-in for the browser's push features. */
  function fakeBrowser(opts: { mode?: 'page' | 'worker' | null; needsInstall?: boolean; permission?: NotificationPermission; refuse?: boolean } = {}) {
    let n = 0;
    const browser = {
      sub: null as PushSubscriptionLike | null,
      permissionNow: opts.permission ?? ('default' as NotificationPermission),
      refuse: opts.refuse ?? false,
      subscribed: [] as Uint8Array[],
      make(key: Uint8Array, endpoint = `https://web.push.apple.com/device-${++n}`): PushSubscriptionLike {
        const sub: PushSubscriptionLike = {
          endpoint,
          options: { applicationServerKey: key.slice().buffer },
          toJSON: () => ({ endpoint, keys: { p256dh: 'P256', auth: 'AUTH' } }),
          unsubscribe: vi.fn(async () => {
            if (browser.sub === sub) browser.sub = null;
            return true;
          }),
        };
        return sub;
      },
    };
    const platform: PushPlatform = {
      mode: () => (opts.mode === undefined ? 'page' : opts.mode),
      needsInstall: () => opts.needsInstall ?? false,
      permission: () => browser.permissionNow,
      getSubscription: async () => browser.sub,
      subscribe: vi.fn(async (key: Uint8Array) => {
        if (browser.refuse) {
          browser.permissionNow = 'denied';
          throw new DOMException('Permission denied', 'NotAllowedError');
        }
        browser.permissionNow = 'granted';
        browser.subscribed.push(key);
        browser.sub = browser.make(key);
        return browser.sub;
      }),
    };
    return { browser, platform };
  }

  function Settings({ store }: { store: PushStore }) {
    const push = usePush(store);
    return (
      <div>
        <p>status: {push.status}</p>
        <p>devices: {push.devices.map((d) => `${d.kind}${d.thisDevice ? '*' : ''}`).join(',') || 'none'}</p>
        <p>busy: {String(push.busy)}</p>
        <p>error: {push.error?.message ?? 'none'}</p>
      </div>
    );
  }

  const keyBytes = (b64url: string) => Uint8Array.from(atob(b64url.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64url.length / 4) * 4, '=')), (c) => c.charCodeAt(0));

  async function setup(server = fakeServer(), b = fakeBrowser()) {
    const store = createPushStore({ fetch: server.fetch as unknown as typeof fetch, platform: b.platform });
    render(<Settings store={store} />);
    expect(screen.getByText('status: loading')).toBeTruthy();
    await screen.findByText(/status: (?!loading)/);
    return { store, server, ...b };
  }

  it('turns on: subscribes with the platform’s key and tells the gate', async () => {
    const { store, server, browser } = await setup();
    expect(screen.getByText('status: off')).toBeTruthy();
    expect(server.calls).toEqual([{ action: 'status', body: {} }]);
    let done!: Promise<void>;
    act(() => {
      done = store.turnOn();
    });
    expect(screen.getByText('busy: true')).toBeTruthy();
    await act(() => done);
    expect(screen.getByText('status: on')).toBeTruthy();
    expect(screen.getByText('devices: apple*')).toBeTruthy();
    expect(screen.getByText('busy: false')).toBeTruthy();
    expect(browser.subscribed).toEqual([keyBytes('BPUBLICKEY')]);
    expect(server.calls[1]).toEqual({ action: 'on', body: { endpoint: 'https://web.push.apple.com/device-1', keys: { p256dh: 'P256', auth: 'AUTH' } } });
    expect(server.fetch).toHaveBeenCalledWith('/_webecke/push/on', expect.objectContaining({ method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } }));
  });

  it('shows the person’s other devices', async () => {
    const server = fakeServer();
    server.subs.set('https://web.push.apple.com/ipad', { endpoint: 'x', keys: {} });
    await setup(server);
    expect(screen.getByText('status: off')).toBeTruthy();
    expect(screen.getByText('devices: apple')).toBeTruthy();
  });

  it('turns off this device, or every device', async () => {
    const { store, server, browser } = await setup();
    await act(() => store.turnOn());
    server.subs.set('https://web.push.apple.com/laptop', { endpoint: 'x', keys: {} });
    const mine = browser.sub!;
    await act(() => store.turnOff());
    expect(server.calls.find((c) => c.action === 'off')).toEqual({ action: 'off', body: { endpoint: mine.endpoint } });
    expect(mine.unsubscribe).toHaveBeenCalled();
    expect(screen.getByText('status: off')).toBeTruthy();
    expect(screen.getByText('devices: apple')).toBeTruthy();

    await act(() => store.turnOn());
    await act(() => store.turnOffEverywhere());
    expect(server.calls.filter((c) => c.action === 'off').at(-1)).toEqual({ action: 'off', body: { all: true } });
    expect(browser.sub).toBeNull();
    expect(screen.getByText('devices: none')).toBeTruthy();
  });

  it('drops this browser’s subscription when the platform no longer has it', async () => {
    const b = fakeBrowser();
    const stale = b.browser.make(keyBytes('BPUBLICKEY'), 'https://web.push.apple.com/turned-off-on-account');
    b.browser.sub = stale;
    await setup(fakeServer(), b);
    expect(screen.getByText('status: off')).toBeTruthy();
    expect(stale.unsubscribe).toHaveBeenCalled();
  });

  it('subscribes again when the platform’s key changed', async () => {
    const b = fakeBrowser();
    const old = b.browser.make(keyBytes('OLDKEY'), 'https://web.push.apple.com/old');
    b.browser.sub = old;
    const server = fakeServer();
    server.subs.set(old.endpoint, { endpoint: old.endpoint, keys: {} });
    const { store } = await setup(server, b);
    await act(() => store.turnOn());
    expect(old.unsubscribe).toHaveBeenCalled();
    expect(b.browser.subscribed).toEqual([keyBytes('BPUBLICKEY')]);
    expect(screen.getByText('status: on')).toBeTruthy();
  });

  it('says blocked when the person said no', async () => {
    const { store } = await setup(fakeServer(), fakeBrowser({ refuse: true }));
    await act(() => store.turnOn());
    expect(screen.getByText('status: blocked')).toBeTruthy();
    expect(screen.getByText('error: Permission denied')).toBeTruthy();
  });

  it('says install-first on an iPhone outside the Home Screen, and still lists devices', async () => {
    const server = fakeServer();
    server.subs.set('https://web.push.apple.com/home-screen-app', { endpoint: 'x', keys: {} });
    const { store, browser } = await setup(server, fakeBrowser({ needsInstall: true, mode: null }));
    expect(screen.getByText('status: install-first')).toBeTruthy();
    expect(screen.getByText('devices: apple')).toBeTruthy();
    await act(() => store.turnOn());
    expect(browser.subscribed).toEqual([]);
    expect(screen.getByText('error: notifications unsupported (0)')).toBeTruthy();
  });

  it('says unsupported when the browser can’t, or the app doesn’t send notifications', async () => {
    await setup(fakeServer(), fakeBrowser({ mode: null }));
    expect(screen.getByText('status: unsupported')).toBeTruthy();
    cleanup();
    const server = fakeServer({ key: 404 });
    await setup(server);
    expect(screen.getByText('status: unsupported')).toBeTruthy();
    expect(server.calls).toEqual([]);
  });

  it('says signed-out when nobody’s signed in', async () => {
    await setup(fakeServer({ signedIn: false }));
    expect(screen.getByText('status: signed-out')).toBeTruthy();
    expect(screen.getByText('devices: none')).toBeTruthy();
  });

  it('says unavailable when the platform can’t answer, and asks again when the page comes back', async () => {
    const server = fakeServer({ failStatus: true });
    await setup(server);
    expect(screen.getByText('status: unavailable')).toBeTruthy();
    server.failStatus = false;
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.getByText('status: off')).toBeTruthy();
  });

  it('asks again when the signal comes back', async () => {
    const server = fakeServer({ failStatus: true });
    await setup(server);
    expect(screen.getByText('status: unavailable')).toBeTruthy();
    server.failStatus = false;
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.getByText('status: off')).toBeTruthy();
  });

  it('in local dev (no key), never asks the browser', async () => {
    const { store, server, browser, platform } = await setup(fakeServer({ key: null }), fakeBrowser({ mode: null, needsInstall: true }));
    expect(screen.getByText('status: off')).toBeTruthy();
    await act(() => store.turnOn());
    expect(screen.getByText('status: on')).toBeTruthy();
    expect(screen.getByText('devices: other*')).toBeTruthy();
    expect(platform.subscribe).not.toHaveBeenCalled();
    expect(browser.subscribed).toEqual([]);
    await act(() => store.turnOff());
    expect(screen.getByText('status: off')).toBeTruthy();
    expect(server.subs.size).toBe(0);
  });

  it('logout() turns notifications off on this device first', async () => {
    const server = fakeServer({ key: null });
    vi.stubGlobal('fetch', server.fetch);
    // The page's own store (no store passed in), turned on as a button would.
    let push: ReturnType<typeof usePush> | null = null;
    function UsesDefault() {
      push = usePush();
      return <p>default: {push.status}</p>;
    }
    render(<UsesDefault />);
    await screen.findByText('default: off');
    await act(() => push!.turnOn());
    expect(screen.getByText('default: on')).toBeTruthy();

    const order: string[] = [];
    const answer = server.fetch.getMockImplementation()!;
    server.fetch.mockImplementation(async (input: string, init?: RequestInit) => {
      order.push(`fetch ${input}`);
      return answer(input, init);
    });
    vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (this: HTMLFormElement) {
      order.push(`submit ${this.getAttribute('action')}`);
    });
    logout('/');
    expect(order).toEqual([]); // waits for the turn-off
    await vi.waitFor(() => expect(order.at(-1)).toBe('submit /_webecke/logout?return=%2F'));
    expect(order[0]).toBe('fetch /_webecke/push/off');
    expect(server.subs.size).toBe(0);
    vi.unstubAllGlobals();
  });
});
