// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUserStore, isHumanCheckFailed, login, logout, useHumanCheck, useUser, type HumanCheck, type UserStore } from '../src/react';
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

describe('login / logout', () => {
  it('go through the gate with the current page as the return path', () => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location, pathname: '/list', search: '?q=pie', hash: '#top', assign,
    } as Location);
    login();
    expect(assign).toHaveBeenLastCalledWith('/_webecke/login?return=%2Flist%3Fq%3Dpie%23top');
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
