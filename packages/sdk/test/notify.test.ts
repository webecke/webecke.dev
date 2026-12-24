import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkMessage, fakeNotify, notify, NotifyError, pushPayload, pushServiceKind, type CheckedMessage, type NotifyBinding } from '../src/notify';

afterEach(() => vi.restoreAllMocks());

const problems = (m: unknown) => {
  const r = checkMessage(m);
  return r.ok ? [] : r.problems;
};

describe('checkMessage', () => {
  it('cleans up a good message and fills in the path', () => {
    expect(checkMessage({ to: ['a', 'b', 'a'], title: '  New recipe ', body: 'Line one\r\nLine two  ' })).toEqual({
      ok: true,
      message: { to: ['a', 'b'], title: 'New recipe', body: 'Line one\nLine two', path: '/' },
    });
    expect(checkMessage({ to: 'all', title: 'Hi', body: '   ', path: '/a/../recipes/42?x=1#top', tag: 'recipe-42' })).toEqual({
      ok: true,
      message: { to: 'all', title: 'Hi', path: '/recipes/42?x=1#top', tag: 'recipe-42' },
    });
  });

  it('needs a short one-line title', () => {
    expect(problems({ to: [] })).toEqual(['"title" is required']);
    expect(problems({ to: [], title: '   ' })).toEqual(['"title" is required']);
    expect(problems({ to: [], title: 'x'.repeat(80) })).toEqual([]);
    expect(problems({ to: [], title: 'x'.repeat(81) })).toHaveLength(1);
    // Counted in characters, not UTF-16 units.
    expect(problems({ to: [], title: '🐐'.repeat(80) })).toEqual([]);
    expect(problems({ to: [], title: 'two\nlines' })).toHaveLength(1);
  });

  it('refuses control and invisible characters, but not emoji joiners', () => {
    for (const bad of ['a\u0000b', 'a‮b', 'a​b', 'a b', 'ab']) {
      expect(problems({ to: [], title: bad }), JSON.stringify(bad)).toHaveLength(1);
      expect(problems({ to: [], title: 'ok', body: bad }), JSON.stringify(bad)).toHaveLength(1);
    }
    expect(problems({ to: [], title: '👨‍👩‍👧 family' })).toEqual([]);
  });

  it('limits the body', () => {
    expect(problems({ to: [], title: 't', body: 'x'.repeat(300) })).toEqual([]);
    expect(problems({ to: [], title: 't', body: 'x'.repeat(301) })).toHaveLength(1);
    expect(problems({ to: [], title: 't', body: 5 })).toHaveLength(1);
  });

  it('only allows paths on the app itself', () => {
    for (const path of ['https://evil.example/', '//evil.example', '/\\evil.example', 'recipes', '/a\nb', 5, '/'.padEnd(2001, 'x')]) {
      expect(problems({ to: [], title: 't', path }), JSON.stringify(path)).toEqual(['"path" must be a path on this app, starting with "/"']);
    }
    expect(problems({ to: [], title: 't', path: '/_webecke/logout' })).toHaveLength(1);
    expect(problems({ to: [], title: 't', path: '/x/../_webecke/login' })).toHaveLength(1);
    expect(problems({ to: [], title: 't', path: '/' })).toEqual([]);
  });

  it('checks tags', () => {
    expect(problems({ to: [], title: 't', tag: 'chore:12.done_1-a' })).toEqual([]);
    for (const tag of ['', 'has space', 'x'.repeat(65), 7]) expect(problems({ to: [], title: 't', tag }), String(tag)).toHaveLength(1);
  });

  it('checks who it goes to', () => {
    expect(problems({ title: 't' })).toHaveLength(1);
    expect(problems({ to: 'everyone', title: 't' })).toHaveLength(1);
    expect(problems({ to: ['ok', ''], title: 't' })).toHaveLength(1);
    expect(problems({ to: ['ok', 3], title: 't' })).toHaveLength(1);
    expect(problems({ to: Array.from({ length: 50 }, (_, i) => `p${i}`), title: 't' })).toEqual([]);
    expect(problems({ to: Array.from({ length: 51 }, (_, i) => `p${i}`), title: 't' })).toHaveLength(1);
    expect(problems(null)).toHaveLength(1);
  });
});

describe('pushPayload', () => {
  it('builds the Declarative Web Push message on the app’s own site', () => {
    const m: CheckedMessage = { to: ['a'], title: 'New recipe', body: 'Lemon Bars', path: '/recipes/42', tag: 'r42' };
    expect(pushPayload(m, 'https://recipes.webecke.dev/ignored')).toEqual({
      web_push: 8030,
      notification: { title: 'New recipe', body: 'Lemon Bars', navigate: 'https://recipes.webecke.dev/recipes/42', tag: 'r42' },
    });
    expect(pushPayload({ to: 'all', title: 'Hi', path: '/' }, 'https://chores.webecke.dev')).toEqual({
      web_push: 8030,
      notification: { title: 'Hi', navigate: 'https://chores.webecke.dev/' },
    });
  });
});

describe('notify', () => {
  it('sends a checked message and adds up the devices', async () => {
    const binding = fakeNotify((m) => ({ ok: true, sent: (m.to as string[]).length * 2 }));
    expect(await notify({ WEBECKE_NOTIFY: binding }, { to: ['mom', 'dad'], title: 'Dinner', path: '/tonight' })).toEqual({ sent: 4 });
    expect(binding.messages).toEqual([{ to: ['mom', 'dad'], title: 'Dinner', path: '/tonight' }]);
  });

  it('splits long lists into batches of 50, without repeats', async () => {
    const binding = fakeNotify();
    const ids = Array.from({ length: 120 }, (_, i) => `p${i}`);
    expect(await notify({ WEBECKE_NOTIFY: binding }, { to: [...ids, 'p0', 'p1'], title: 'Hi' })).toEqual({ sent: 120 });
    expect(binding.messages.map((m) => (m.to as string[]).length)).toEqual([50, 50, 20]);
    expect(binding.messages.flatMap((m) => m.to)).toEqual(ids);
  });

  it('sends to "all" as one message', async () => {
    const binding = fakeNotify(() => ({ ok: true, sent: 7 }));
    expect(await notify({ WEBECKE_NOTIFY: binding }, { to: 'all', title: 'Family night' })).toEqual({ sent: 7 });
    expect(binding.messages).toEqual([{ to: 'all', title: 'Family night', path: '/' }]);
  });

  it('sends nothing to nobody, but still checks the message', async () => {
    const binding = fakeNotify();
    expect(await notify({ WEBECKE_NOTIFY: binding }, { to: [], title: 'Hi' })).toEqual({ sent: 0 });
    expect(binding.messages).toEqual([]);
    await expect(notify({ WEBECKE_NOTIFY: binding }, { to: [], title: '' })).rejects.toMatchObject({ code: 'bad_request' });
  });

  it('checks every batch before sending any', async () => {
    const binding = fakeNotify();
    const err = await notify({ WEBECKE_NOTIFY: binding }, { to: ['a'], title: 'Hi', path: 'https://evil.example' }).catch((e) => e);
    expect(err).toBeInstanceOf(NotifyError);
    expect(err.code).toBe('bad_request');
    expect(err.message).toContain('"path"');
    expect(binding.messages).toEqual([]);
    await expect(notify({ WEBECKE_NOTIFY: binding }, { to: 'mom' as never, title: 'Hi' })).rejects.toMatchObject({ code: 'bad_request' });
    expect(binding.messages).toEqual([]);
  });

  it('passes on what the platform says', async () => {
    for (const error of ['bad_request', 'rate_limited', 'unavailable'] as const) {
      const binding = fakeNotify(() => ({ ok: false, error }));
      await expect(notify({ WEBECKE_NOTIFY: binding }, { to: ['a'], title: 'Hi' })).rejects.toMatchObject({ name: 'NotifyError', code: error });
    }
    const odd = fakeNotify(() => ({ ok: false, error: 'something_new' }) as never);
    await expect(notify({ WEBECKE_NOTIFY: odd }, { to: ['a'], title: 'Hi' })).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('says unavailable when the binding throws or answers nonsense', async () => {
    const down: NotifyBinding = { send: async () => { throw new Error('Network connection lost'); } };
    await expect(notify({ WEBECKE_NOTIFY: down }, { to: ['a'], title: 'Hi' })).rejects.toMatchObject({ code: 'unavailable' });
    const odd: NotifyBinding = { send: async () => undefined as never };
    await expect(notify({ WEBECKE_NOTIFY: odd }, { to: ['a'], title: 'Hi' })).rejects.toMatchObject({ code: 'unavailable' });
    const negative = fakeNotify(() => ({ ok: true, sent: -3 }));
    expect(await notify({ WEBECKE_NOTIFY: negative }, { to: ['a'], title: 'Hi' })).toEqual({ sent: 0 });
  });

  it('stops at a failing batch', async () => {
    let calls = 0;
    const binding = fakeNotify(() => (++calls === 2 ? { ok: false, error: 'rate_limited' } : { ok: true, sent: 50 }));
    const ids = Array.from({ length: 150 }, (_, i) => `p${i}`);
    await expect(notify({ WEBECKE_NOTIFY: binding }, { to: ids, title: 'Hi' })).rejects.toMatchObject({ code: 'rate_limited' });
    expect(binding.messages).toHaveLength(2);
  });

  it('without the binding: logs in local dev, and says the app isn’t set up otherwise', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    expect(await notify({ WEBECKE_DEV_USER: 'dev@example.com' }, { to: ['dev:alex'], title: 'Hi', body: 'There', path: '/x' })).toEqual({ sent: 0 });
    expect(log).toHaveBeenCalledWith('[webecke notify] to dev:alex: Hi — There (/x). Not sent: local dev.');
    expect(await notify({ WEBECKE_DEV_USER: '' }, { to: 'all', title: 'Hi' })).toEqual({ sent: 0 });
    expect(log).toHaveBeenLastCalledWith('[webecke notify] to everyone with notifications on: Hi (/). Not sent: local dev.');
    await expect(notify({}, { to: ['a'], title: 'Hi' })).rejects.toMatchObject({ code: 'not_set_up' });
    // Mistakes show up locally too.
    await expect(notify({ WEBECKE_DEV_USER: 'x' }, { to: ['a'], title: '' })).rejects.toMatchObject({ code: 'bad_request' });
  });
});

describe('fakeNotify', () => {
  it('checks messages like the real thing', async () => {
    const binding = fakeNotify();
    expect(await binding.send({ to: ['a'], title: '' } as CheckedMessage)).toEqual({ ok: false, error: 'bad_request' });
    expect(await binding.send({ to: 'all', title: 'x', path: '/' })).toEqual({ ok: true, sent: 0 });
    expect(binding.messages).toEqual([{ to: 'all', title: 'x', path: '/' }]);
  });
});

describe('pushServiceKind', () => {
  it('knows the browsers’ push services', () => {
    expect(pushServiceKind('https://web.push.apple.com/QGuQyavXut')).toBe('apple');
    expect(pushServiceKind('https://fcm.googleapis.com/fcm/send/abc:def')).toBe('chrome');
    expect(pushServiceKind('https://updates.push.services.mozilla.com/wpush/v2/gAAA')).toBe('firefox');
    expect(pushServiceKind('https://sg2p.notify.windows.com/w/?token=AQE')).toBe('edge');
  });

  it('refuses anything else, so Notify can’t be pointed at other URLs', () => {
    for (const url of [
      'http://web.push.apple.com/x',
      'https://web.push.apple.com.example.com/x',
      'https://example.com/web.push.apple.com',
      'https://web.push.apple.com:8443/x',
      'https://user:pass@fcm.googleapis.com/x',
      'https://notify.windows.com/x',
      'https://a.b.notify.windows.com/x',
      'https://evil.notify.windows.com.example.com/x',
      'https://fcm.googleapis.com./x',
      `https://web.push.apple.com/${'a'.repeat(3000)}`,
      'not a url',
      42,
      null,
    ]) {
      expect(pushServiceKind(url), String(url)).toBeNull();
    }
  });
});
