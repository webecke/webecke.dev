/**
 * account.webecke.dev Worker.
 *
 * - default export: the website (Google sign-in, /authorize, /logout, JWKS, "your apps")
 * - AccountRPC: methods only the gate can call, over a service binding
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import { createLogoutTicket, exchangeCode, findPeople, handleRequest, refreshPass } from './app';
import { checkEnv, type Env } from './env';
import { registry } from './registry';
import type { AccountRpcApi, ExchangeResult, FindPeopleResult, PeopleRequest } from './rpc-types';

export class AccountRPC extends WorkerEntrypoint<Env> implements AccountRpcApi {
  async exchangeCode(code: string, app: string): Promise<ExchangeResult | null> {
    checkEnv(this.env);
    return exchangeCode({ env: this.env, registry, ctx: this.ctx }, code, app);
  }

  async refreshPass(sessionId: string, userId: string, app: string): Promise<ExchangeResult | null> {
    checkEnv(this.env);
    return refreshPass({ env: this.env, registry, ctx: this.ctx }, sessionId, userId, app);
  }

  async createLogoutTicket(app: string, returnPath: string): Promise<string | null> {
    checkEnv(this.env);
    return createLogoutTicket({ env: this.env, registry, ctx: this.ctx }, app, returnPath);
  }

  async findPeople(sessionId: string, userId: string, app: string, request: PeopleRequest): Promise<FindPeopleResult> {
    checkEnv(this.env);
    return findPeople({ env: this.env, registry, ctx: this.ctx }, sessionId, userId, app, request);
  }
}

export default {
  async fetch(request, env, ctx) {
    checkEnv(env);
    return handleRequest(request, { env, registry, ctx });
  },
} satisfies ExportedHandler<Env>;
