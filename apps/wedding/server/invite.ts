import { validateInvite } from '../shared/validate';
import { insertInvite } from './db';
import { json, type Env } from './env';

const MAX_BODY_BYTES = 8 * 1024;

export interface InviteDeps {
  now?: () => Date;
  id?: () => string;
}

/**
 * POST /api/invite: validate and save one row. The gate has already checked that an
 * anonymous sender is a person (app.json: humanCheck), so spam never gets this far.
 */
export async function handleInvite(request: Request, env: Env, deps: InviteDeps = {}): Promise<Response> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return json({ error: 'That submission is too large.' }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'Something went wrong sending the form. Please try again.' }, 400);
  }

  // Hidden field real people never see; bots fill it. Pretend it worked.
  if (typeof body.website === 'string' && body.website.trim() !== '') return json({ ok: true }, 201);

  const result = validateInvite(body);
  if (!result.ok) return json({ error: 'Please fix the highlighted fields.', fields: result.errors }, 400);

  const now = (deps.now ?? (() => new Date()))();
  const id = (deps.id ?? (() => crypto.randomUUID()))();
  await insertInvite(env.DB, result.value, result.warnings.postalCode ?? null, id, now.toISOString());
  return json({ ok: true }, 201);
}
