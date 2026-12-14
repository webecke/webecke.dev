/**
 * A stand-in for `cloudflare:workers`, which only exists in workerd, so tests running in
 * Node can import the Worker (and through it, Tack's Durable Object class). Tests never
 * start the Durable Object itself: they drive its logic through RoomHost
 * (worker/tack/host.ts) instead. vitest.config.ts points the import here.
 */
export class DurableObject<Env = unknown> {
  constructor(
    readonly ctx: unknown,
    readonly env: Env,
  ) {}
}
