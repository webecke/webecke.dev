/**
 * account.webecke.dev Worker.
 *
 * - default export: the website (Google sign-in, /authorize, /logout, JWKS, "your apps")
 * - AccountRPC: methods only the gate and the database reader can call, over service bindings
 * - NotifyRPC: who to send an app's notification to, for the Notify Worker only
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import { createLogoutTicket, exchangeCode, findPeople, handleRequest, renewPass } from './app';
import { devAccess, exchangeDevCode } from './dbreader';
import { dropSubscriptions, pushOff, pushOn, pushStatus, pushTargets, type PushDeps } from './push';
import { checkEnv, type Env } from './env';
import { registry } from './registry';
import type {
  AccountRpcApi,
  DevAccess,
  ExchangeResult,
  FindPeopleResult,
  NotifyRpcApi,
  PeopleRequest,
  PushOffRequest,
  PushOnRequest,
  PushResult,
  PushStatusResult,
  PushTarget,
} from './rpc-types';

const pushDeps = (env: Env): PushDeps => ({ db: env.DB, registry, now: Date.now() });

export class AccountRPC extends WorkerEntrypoint<Env> implements AccountRpcApi {
  async exchangeCode(code: string, app: string): Promise<ExchangeResult | null> {
    checkEnv(this.env);
    return exchangeCode({ env: this.env, registry, ctx: this.ctx }, code, app);
  }

  async renewPass(renewal: string, app: string): Promise<ExchangeResult | null> {
    checkEnv(this.env);
    return renewPass({ env: this.env, registry, ctx: this.ctx }, renewal, app);
  }

  async createLogoutTicket(app: string, returnPath: string): Promise<string | null> {
    checkEnv(this.env);
    return createLogoutTicket({ env: this.env, registry, ctx: this.ctx }, app, returnPath);
  }

  async findPeople(sessionId: string, userId: string, app: string, request: PeopleRequest): Promise<FindPeopleResult> {
    checkEnv(this.env);
    return findPeople({ env: this.env, registry, ctx: this.ctx }, sessionId, userId, app, request);
  }

  async exchangeDevCode(code: string): Promise<DevAccess | null> {
    checkEnv(this.env);
    return exchangeDevCode({ env: this.env, registry, ctx: this.ctx }, code);
  }

  async devAccess(sessionId: string, userId: string): Promise<DevAccess | null> {
    checkEnv(this.env);
    return devAccess({ env: this.env, registry, ctx: this.ctx }, sessionId, userId);
  }

  async pushOn(sessionId: string, userId: string, app: string, request: PushOnRequest): Promise<PushResult> {
    checkEnv(this.env);
    return pushOn(pushDeps(this.env), sessionId, userId, app, request);
  }

  async pushOff(sessionId: string, userId: string, app: string, request: PushOffRequest): Promise<PushResult> {
    checkEnv(this.env);
    return pushOff(pushDeps(this.env), sessionId, userId, app, request);
  }

  async pushStatus(sessionId: string, userId: string, app: string, request: { endpoint?: string }): Promise<PushStatusResult> {
    checkEnv(this.env);
    return pushStatus(pushDeps(this.env), sessionId, userId, app, request);
  }
}

/**
 * For the Notify Worker only (its ACCOUNT binding names this entrypoint). It learns
 * which devices to send an app's notification to, never who anyone is beyond their id.
 */
export class NotifyRPC extends WorkerEntrypoint<Env> implements NotifyRpcApi {
  async pushTargets(app: string, to: string[] | 'all'): Promise<PushTarget[] | null> {
    checkEnv(this.env);
    return pushTargets(this.env.DB, registry, app, to);
  }

  async dropSubscriptions(app: string, ids: string[]): Promise<void> {
    checkEnv(this.env);
    await dropSubscriptions(this.env.DB, app, ids);
  }
}

export default {
  async fetch(request, env, ctx) {
    checkEnv(env);
    return handleRequest(request, { env, registry, ctx });
  },
} satisfies ExportedHandler<Env>;
