import { describe, expect, it } from 'vitest';
import { appAccess, canAccess, isPublicApp, isPublicPath, isValidSlug, needsHumanCheck, safeReturnPath, skipsHumanCheck, validateAppConfig } from '../src/access';

describe('app access', () => {
  it('defaults to family-only', () => {
    expect(appAccess({})).toEqual(['family']);
    expect(isPublicApp({})).toBe(false);
    expect(isPublicApp({ access: 'public' })).toBe(true);
  });

  const recipes = { slug: 'recipes' };
  const friendsApp = { slug: 'games', access: ['family', 'friends'] };
  const open = { slug: 'blog', access: 'public' as const };

  it('lets anyone into public apps', () => {
    expect(canAccess(null, open)).toBe(true);
    expect(canAccess({ groups: [] }, open)).toBe(true);
  });

  it('checks groups, admins and grants for group-only apps', () => {
    expect(canAccess(null, recipes)).toBe(false);
    expect(canAccess({ groups: [] }, recipes)).toBe(false);
    expect(canAccess({ groups: ['friends'] }, recipes)).toBe(false);
    expect(canAccess({ groups: ['family'] }, recipes)).toBe(true);
    expect(canAccess({ groups: ['friends'] }, friendsApp)).toBe(true);
    expect(canAccess({ groups: [], isAdmin: true }, recipes)).toBe(true);
    expect(canAccess({ groups: [], grants: ['recipes'] }, recipes)).toBe(true);
    expect(canAccess({ groups: [], grants: ['games'] }, recipes)).toBe(false);
  });

  it('treats an empty group list as nobody but admins and grants', () => {
    expect(canAccess({ groups: ['family'] }, { slug: 'x', access: [] })).toBe(false);
    expect(canAccess({ groups: [], isAdmin: true }, { slug: 'x', access: [] })).toBe(true);
  });
});

describe('isValidSlug', () => {
  // wedding was reserved while the old wedding site owned wedding.webecke.dev; it's an app now.
  it.each(['recipes', 'a', 'my-app', 'app2', 'wedding'])('accepts %s', (s) => expect(isValidSlug(s)).toBe(true));
  it.each(['', 'Recipes', '-app', 'app-', 'my_app', 'a.b', 'account', 'craft', 'db', 'x'.repeat(33)])(
    'rejects %j',
    (s) => expect(isValidSlug(s)).toBe(false),
  );
});

describe('isPublicPath', () => {
  it('matches a path and everything under it', () => {
    expect(isPublicPath('/about', ['/about'])).toBe(true);
    expect(isPublicPath('/about/', ['/about'])).toBe(true);
    expect(isPublicPath('/about/team', ['/about/'])).toBe(true);
    expect(isPublicPath('/aboutx', ['/about'])).toBe(false);
    expect(isPublicPath('/About', ['/about'])).toBe(false);
    expect(isPublicPath('/', ['/about'])).toBe(false);
    expect(isPublicPath('/anything', ['/'])).toBe(true);
    expect(isPublicPath('/about', undefined)).toBe(false);
  });

  it('is not fooled by encoded slashes or dot segments', () => {
    const path = (p: string) => new URL(p, 'https://x.test').pathname;
    expect(isPublicPath(path('/about/../admin'), ['/about'])).toBe(false);
    expect(isPublicPath(path('/about%2F..%2Fadmin'), ['/about'])).toBe(false);
    expect(isPublicPath(path('/about/..%2Fadmin'), ['/about'])).toBe(false);
    expect(isPublicPath(path('/about/..%2fadmin'), ['/about'])).toBe(false);
    expect(isPublicPath(path('/about/%252e%252e/admin'), ['/about'])).toBe(false);
    expect(isPublicPath(path('/about/x%5C..%5Cadmin'), ['/about'])).toBe(false);
  });
});

describe('safeReturnPath', () => {
  it.each([
    ['/recipes?x=1#top', '/recipes?x=1#top'],
    ['/', '/'],
    ['/./%2F/evil.com', '/%2F/evil.com'], // an encoded slash stays a path, not a host
  ])('keeps %s', (input, out) => expect(safeReturnPath(input)).toBe(out));

  it.each([
    null, undefined, '', 'recipes', 'https://evil.com', '//evil.com', '/\\evil.com', '/\t/evil.com',
    '/\n/evil.com', 'javascript:alert(1)', '\\\\evil.com',
    '/.//evil.com', '/a/..//evil.com', '/%2e//evil.com', '/.%2e//evil.com', '/./\\evil.com', '/.\\/evil.com',
    '/.//evil.com/x?y#z',
  ])('replaces %j with /', (input) => expect(safeReturnPath(input)).toBe('/'));
});

describe('safeReturnPath (fuzz)', () => {
  it('never returns something a browser would treat as another host', () => {
    const parts = ['/', '\\', '.', '..', '%2e', '%2f', '%5c', 'evil.com', '?', '#', '%09', ':', '@'];
    const check = (input: string) => {
      const out = safeReturnPath(input);
      expect(out.startsWith('/'), input).toBe(true);
      expect(new URL(out, 'https://app.webecke.dev').origin, `${input} -> ${out}`).toBe('https://app.webecke.dev');
    };
    const walk = (prefix: string, depth: number) => {
      check(prefix);
      if (depth === 0) return;
      for (const p of parts) walk(prefix + p, depth - 1);
    };
    walk('', 4);
  });
});

describe('validateAppConfig', () => {
  it('accepts good configs', () => {
    expect(validateAppConfig({ slug: 'recipes' })).toEqual([]);
    expect(validateAppConfig({ slug: 'blog', name: 'Blog', access: 'public' })).toEqual([]);
    expect(validateAppConfig({ slug: 'games', access: ['family', 'friends'], publicPaths: ['/about', '/help/'] })).toEqual([]);
    expect(validateAppConfig({ slug: 'wedding', access: 'public', humanCheck: ['/api/invite'] })).toEqual([]);
    expect(validateAppConfig({ slug: 'guestbook', access: 'public', humanCheck: ['/'] })).toEqual([]);
    expect(validateAppConfig({ slug: 'chores', notify: true })).toEqual([]);
    expect(validateAppConfig({ slug: 'chores', notify: false })).toEqual([]);
    expect(validateAppConfig({ slug: 'games', builders: true })).toEqual([]);
    expect(validateAppConfig({ slug: 'games', builders: false })).toEqual([]);
  });

  it.each([
    [null],
    [{}],
    [{ slug: 'account' }],
    [{ slug: 'recipes', access: 'family' }],
    [{ slug: 'recipes', access: ['family', 3] }],
    [{ slug: 'recipes', access: [''] }],
    [{ slug: 'recipes', publicPaths: '/about' }],
    [{ slug: 'recipes', publicPaths: ['/'] }],
    [{ slug: 'recipes', publicPaths: ['///'] }],
    [{ slug: 'recipes', publicPaths: [''] }],
    [{ slug: 'recipes', publicPaths: ['about'] }],
    [{ slug: 'recipes', publicPaths: ['//about'] }],
    [{ slug: 'recipes', publicPaths: ['/a%2Fb'] }],
    [{ slug: 'recipes', publicPaths: ['/a%252fb'] }],
    [{ slug: 'recipes', publicPaths: ['/about/..'] }],
    [{ slug: 'recipes', publicPaths: ['/.'] }],
    [{ slug: 'recipes', publicPaths: ['/./'] }],
    [{ slug: 'recipes', name: 5 }],
    [{ slug: 'recipes', humanCheck: '/api' }],
    [{ slug: 'recipes', humanCheck: ['api'] }],
    [{ slug: 'recipes', humanCheck: ['//api'] }],
    [{ slug: 'recipes', humanCheck: ['/api%2Finvite'] }],
    [{ slug: 'recipes', humanCheck: ['/api/..'] }],
    [{ slug: 'recipes', humanCheck: [7] }],
    [{ slug: 'recipes', notify: 'yes' }],
    [{ slug: 'recipes', notify: 1 }],
    [{ slug: 'recipes', builders: 'true' }],
    [{ slug: 'recipes', builders: 1 }],
  ])('rejects %j', (app) => expect(validateAppConfig(app).length).toBeGreaterThan(0));
});

describe('needsHumanCheck', () => {
  const paths = ['/api/invite', '/guestbook/'];

  it('checks writes to listed paths and everything under them', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE', 'post']) expect(needsHumanCheck(m, '/api/invite', paths)).toBe(true);
    expect(needsHumanCheck('POST', '/api/invite/', paths)).toBe(true);
    expect(needsHumanCheck('POST', '/api/invite/extra', paths)).toBe(true);
    expect(needsHumanCheck('POST', '/guestbook', paths)).toBe(true);
  });

  it('never checks reads or preflights', () => {
    for (const m of ['GET', 'HEAD', 'OPTIONS']) expect(needsHumanCheck(m, '/api/invite', paths)).toBe(false);
  });

  it('leaves other paths and apps without a list alone', () => {
    expect(needsHumanCheck('POST', '/api/invitex', paths)).toBe(false);
    expect(needsHumanCheck('POST', '/api', paths)).toBe(false);
    expect(needsHumanCheck('POST', '/api/invite', undefined)).toBe(false);
    expect(needsHumanCheck('POST', '/api/invite', [])).toBe(false);
  });

  it('"/" checks every write', () => {
    expect(needsHumanCheck('POST', '/anything', ['/'])).toBe(true);
  });

  it('errs toward checking: case and encoded slashes can’t get around it', () => {
    expect(needsHumanCheck('POST', '/API/Invite', paths)).toBe(true);
    expect(needsHumanCheck('POST', '/api%2Finvite', paths)).toBe(true);
    expect(needsHumanCheck('POST', '/api%5cinvite', paths)).toBe(true);
    expect(needsHumanCheck('POST', '/api%252Finvite', paths)).toBe(true);
  });
});

describe('skipsHumanCheck', () => {
  it('skips people in a group, and the app’s admins', () => {
    expect(skipsHumanCheck({ groups: ['family'], role: 'member' })).toBe(true);
    expect(skipsHumanCheck({ groups: ['cousins'], role: 'member' })).toBe(true);
    expect(skipsHumanCheck({ groups: [], role: 'admin' })).toBe(true);
  });

  it('checks everyone else: anonymous, or signed in with no group (anyone can sign up)', () => {
    expect(skipsHumanCheck(null)).toBe(false);
    expect(skipsHumanCheck(undefined)).toBe(false);
    expect(skipsHumanCheck({ groups: [], role: 'member' })).toBe(false);
  });

  it('checks a user that isn’t shaped right', () => {
    expect(skipsHumanCheck({ groups: 'family' as unknown as string[], role: 'member' })).toBe(false);
    expect(skipsHumanCheck({ groups: undefined as unknown as string[], role: 'owner' as 'member' })).toBe(false);
  });
});
