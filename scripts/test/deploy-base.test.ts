import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain JavaScript (it runs without npm ci), no type declarations
import { deployBase } from '../deploy-base.mjs';

/** main's history, oldest first. HEAD is the last one. */
const HISTORY = ['a', 'b', 'c', 'd'];
const at = (ref: string) => (ref === 'HEAD' ? HISTORY.length - 1 : HISTORY.indexOf(ref));

/** Production's deployments, newest first, as [commit, state]. */
const base = (deployments: [string, string | undefined][], over: Record<string, unknown> = {}): Promise<{ commit: string | null; reason: string }> =>
  deployBase({
    event: 'push',
    attempt: '1',
    deployments: async () => deployments.map(([sha], id) => ({ id, sha })),
    state: async (id: number) => deployments[id]![1],
    isAncestor: (older: string, newer: string) => at(older) >= 0 && at(newer) >= 0 && at(older) <= at(newer),
    ...over,
  });

describe('deployBase', () => {
  it('compares with the last deployment when it succeeded', async () => {
    expect((await base([['c', 'success'], ['b', 'inactive']])).commit).toBe('c');
  });

  it('reaches back past commits that never deployed', async () => {
    // c's run was replaced while waiting, or its tests failed: it has no deployment.
    expect((await base([['b', 'success'], ['a', 'inactive']])).commit).toBe('b');
  });

  it('works when there is only one deployment, or the same commit was deployed twice', async () => {
    expect((await base([['c', 'success']])).commit).toBe('c');
    expect((await base([['c', 'success'], ['c', 'inactive']])).commit).toBe('c');
  });

  it.each(['failure', 'error', 'in_progress', 'queued', 'waiting', 'inactive', undefined])('deploys everything when the last deployment is %s', async (state) => {
    expect((await base([['c', state], ['b', 'success']])).commit).toBeNull();
  });

  it('deploys everything after an old deploy was re-run', async () => {
    const { commit, reason } = await base([['a', 'success'], ['c', 'inactive']]);
    expect(commit).toBeNull();
    expect(reason).toContain('went back');
  });

  it('deploys everything when the last deployment isn’t in this history', async () => {
    expect((await base([['elsewhere', 'success']])).commit).toBeNull();
  });

  it('deploys everything the first time', async () => {
    expect((await base([])).commit).toBeNull();
  });

  it('deploys everything for “Run workflow”, re-runs and unknown runs', async () => {
    const ok: [string, string][] = [['c', 'success'], ['b', 'inactive']];
    expect((await base(ok, { event: 'workflow_dispatch' })).commit).toBeNull();
    expect((await base(ok, { event: undefined })).commit).toBeNull();
    expect((await base(ok, { attempt: '2' })).commit).toBeNull();
    expect((await base(ok, { attempt: undefined })).commit).toBeNull();
  });
});
