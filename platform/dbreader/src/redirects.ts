/**
 * Where the reader will send a connection's tokens: Claude, and nothing else.
 *
 * - Claude's apps (claude.ai, Desktop, mobile) finish sign-in at one address.
 * - Claude Code finishes it on the person's own computer (http on localhost). Any program
 *   there could listen on that port, so the consent page warns about it, and the person
 *   still has to sign in as a developer.
 *
 * The OAuth library already refuses unsafe addresses; this narrows it to these.
 */
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function isAllowedRedirect(uri: unknown): boolean {
  if (typeof uri !== 'string' || uri.length > 2000) return false;
  if (uri === CLAUDE_CALLBACK) return true;
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  return (
    url.protocol === 'http:' &&
    LOOPBACK_HOSTS.has(url.hostname) &&
    url.username === '' &&
    url.password === '' &&
    url.hash === '' &&
    !uri.includes('#')
  );
}
