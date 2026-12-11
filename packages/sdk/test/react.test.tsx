// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUserStore, login, logout, useUser, type UserStore } from '../src/react';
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
