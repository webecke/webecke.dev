// Stands in for the runtime's `cloudflare:workers` in the Node tests (vitest.config.ts),
// so the Worker's entry can export its Durable Object class. The object itself is tested
// in workerd (tests/live/, vitest.live.config.ts).
export class DurableObject {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }
}
