import { beforeEach, describe, expect, it } from 'vitest';
import { ACCESS_RECHECK_MS, clearAccessCache, currentAccess, d1Name, readableDatabases } from '../src/access';
import { ADMIN, DEV, fakeAccount } from './helpers';

const props = { userId: DEV.userId, sessionId: DEV.sessionId };

beforeEach(() => clearAccessCache());

describe('currentAccess', () => {
  it('asks Account, then reuses the answer for at most a minute', async () => {
    const account = fakeAccount();
    const env = { ACCOUNT: account };
    expect(await currentAccess(env, props, 1_000)).toEqual(DEV);
    expect(await currentAccess(env, props, 1_000 + ACCESS_RECHECK_MS - 1)).toEqual(DEV);
    expect(account.calls).toHaveLength(1);
    account.state.access = null;
    expect(await currentAccess(env, props, 1_000 + ACCESS_RECHECK_MS)).toBeNull();
    expect(account.calls).toHaveLength(2);
  });

  it('ignores an answer about someone else or another sign-in', async () => {
    for (const other of [{ ...DEV, userId: 'user_other' }, { ...DEV, sessionId: 'sess_other' }]) {
      clearAccessCache();
      const env = { ACCOUNT: { ...fakeAccount(), devAccess: async () => other } };
      expect(await currentAccess(env, props)).toBeNull();
    }
  });

  it('throws when Account can’t answer, so nothing is cached', async () => {
    const env = { ACCOUNT: { ...fakeAccount(), devAccess: async () => { throw new Error('down'); } } };
    await expect(currentAccess(env, props)).rejects.toThrow('down');
    expect(await currentAccess({ ACCOUNT: fakeAccount() }, props)).toEqual(DEV);
  });
});

describe('databases', () => {
  it('maps tool names to D1 names', () => {
    expect(d1Name('recipes')).toBe('webecke-app-recipes');
    expect(d1Name('account')).toBe('webecke-account');
    expect(readableDatabases(DEV)).toEqual(['blog', 'recipes']);
    expect(readableDatabases(ADMIN)).toEqual(['blog', 'recipes', 'secret', 'account']);
  });
});
