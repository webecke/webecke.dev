/**
 * db.webecke.dev: the database reader. A Claude connector (remote MCP server) that lets
 * developers read the databases of the apps they can open. See README.md and
 * docs/platform-spec.md ("Database reader").
 *
 * - /mcp: the MCP endpoint (src/mcp.ts), only with a token from this reader's OAuth.
 * - /authorize, /_webecke/callback: connecting Claude (src/authorize.ts).
 * - /oauth/token, /oauth/register, /.well-known/…: the OAuth library's own endpoints.
 */
import { OAuthError, OAuthProvider, insufficientScope } from '@cloudflare/workers-oauth-provider';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { currentAccess } from './access';
import { handlePages } from './authorize';
import { D1Reader } from './d1';
import { MCP_RESOURCE, READER_ORIGIN, SCOPE, isProps, type Env } from './env';
import { buildServer } from './mcp';
import { isAllowedRedirect } from './redirects';

const DAY = 24 * 60 * 60;

/** Answers that make Claude connect again (and so sign in again). */
function reconnect(description: string): Response {
  return new Response(JSON.stringify({ error: 'invalid_token', error_description: description }), {
    status: 401,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      'www-authenticate': `Bearer error="invalid_token", error_description="${description}", resource_metadata="${READER_ORIGIN}/.well-known/oauth-protected-resource/mcp", scope="${SCOPE}"`,
    },
  });
}

export const mcpApi = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { props, auth } = ctx as ExecutionContext & { props?: unknown; auth?: { scope?: string[] } & Parameters<typeof insufficientScope>[0] };
    if (!isProps(props)) return reconnect('Connect again.');
    if (auth && !auth.scope?.includes(SCOPE)) return insufficientScope(auth, [SCOPE]);
    let access;
    try {
      access = await currentAccess(env, props);
    } catch {
      return new Response('webecke.dev accounts didn’t answer. Try again in a minute.', { status: 503, headers: { 'retry-after': '30' } });
    }
    if (!access) return reconnect('Your webecke.dev sign-in ended, or you are no longer a developer. Connect again.');
    const d1 = env.D1_READ_TOKEN && env.CLOUDFLARE_ACCOUNT_ID ? new D1Reader(env.CLOUDFLARE_ACCOUNT_ID, env.D1_READ_TOKEN) : null;
    const handler = createMcpHandler(() => buildServer(access, { env, d1 }), { responseMode: 'json' });
    return handler.fetch(request);
  },
};

export const provider = new OAuthProvider<Env>({
  apiRoute: '/mcp',
  // The library checks the token, then passes its props (and auth) in ctx.
  apiHandler: mcpApi as unknown as ExportedHandler<Env> & Pick<Required<ExportedHandler<Env>>, 'fetch'>,
  defaultHandler: { fetch: (request, env) => handlePages(request, env as Env) },
  authorizeEndpoint: '/authorize',
  tokenEndpoint: '/oauth/token',
  // Claude registers itself by one of these: a metadata document (CIMD) or registration (DCR).
  clientRegistrationEndpoint: '/oauth/register',
  clientIdMetadataDocumentEnabled: true,
  scopesSupported: [SCOPE],
  requiredScopes: [SCOPE],
  resourceMetadata: { resource: MCP_RESOURCE, resource_name: 'webecke.dev database reader' },
  refreshTokenTTL: 30 * DAY,
  // Registration is open to anyone, but only clients that can come back to Claude get in.
  // /authorize checks the exact address each time as well (src/redirects.ts).
  clientRegistrationCallback: ({ clientMetadata }) => {
    const uris = (clientMetadata as { redirect_uris?: unknown }).redirect_uris;
    if (!Array.isArray(uris) || !uris.some(isAllowedRedirect)) {
      return { code: 'invalid_redirect_uri', description: 'Only Claude can connect to the database reader.', status: 400 };
    }
  },
  // Each refresh asks Account again, so a connection dies with the Account sign-in behind it.
  tokenExchangeCallback: async ({ grantType, props, env }) => {
    if (grantType !== 'refresh_token') return;
    if (!isProps(props)) throw new OAuthError('invalid_grant', { description: 'Connect again.' });
    let ok: boolean;
    try {
      ok = !!(await currentAccess(env as Env, props));
    } catch {
      throw new OAuthError('temporarily_unavailable', { description: 'webecke.dev accounts didn’t answer.', statusCode: 503 });
    }
    // invalid_grant revokes this grant, so Claude has to connect (and sign in) again.
    if (!ok) throw new OAuthError('invalid_grant', { description: 'Your webecke.dev sign-in ended, or you are no longer a developer.' });
  },
  onError: ({ code, internal }) => {
    console.warn(JSON.stringify({ event: 'dbreader.oauth_error', code, category: internal?.category, reason: internal?.reason }));
  },
});

export default provider;
