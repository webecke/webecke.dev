/**
 * Wakes the bot when a request needs it: the Grok Bot routine's webhook. It carries only
 * the request's id and what happened; the bot reads the rest through /mcp, so what
 * builders write never travels in the webhook. If the webhook isn't set up, or fails,
 * nothing is lost: the request stays on list_pending until the bot answers.
 */
import type { Env } from './env';

export type BotEvent = 'created' | 'message' | 'ship' | 'cancel';

export async function notifyBot(env: Env, event: BotEvent, requestId: string, origin: string): Promise<boolean> {
  const target = env.BOT_WEBHOOK_URL;
  if (!target) return false;
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    console.error('BOT_WEBHOOK_URL is not a URL');
    return false;
  }
  if (url.protocol !== 'https:') {
    console.error('BOT_WEBHOOK_URL must be https');
    return false;
  }
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (env.BOT_WEBHOOK_TOKEN) headers.authorization = `Bearer ${env.BOT_WEBHOOK_TOKEN}`;
  const body = {
    event,
    request_id: requestId,
    url: `${origin}/r/${requestId}`,
    text: `Build request ${requestId} needs you (${event}). Read docs/builders.md in webecke/webecke.dev, then call get_request with this id on the webecke build MCP server.`,
  };
  try {
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
    if (!res.ok) console.error(`bot webhook answered ${res.status}`);
    return res.ok;
  } catch (err) {
    console.error(`bot webhook failed: ${(err as Error).message}`);
    return false;
  }
}
