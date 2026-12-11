/**
 * Makes a new Ed25519 signing key for the account service.
 *
 *   npm run -s keygen | npx wrangler secret put SIGNING_KEY
 *
 * (-s matters: without it npm prints its own header into the pipe.)
 *
 * Prints the private JWK (keep it secret). When rotating, keep publishing the
 * old public key via OLD_PUBLIC_KEYS for at least an hour, and publish the new
 * key well before signing with it (see docs/platform-spec.md, "Account").
 */
import { generateSigningKey } from '@webecke/sdk/token';

const kid = `k-${new Date().toISOString().slice(0, 10)}-${crypto.randomUUID().slice(0, 8)}`;
const { privateJwk, publicJwk } = await generateSigningKey(kid);
process.stdout.write(JSON.stringify(privateJwk));
process.stderr.write(`\nkid: ${kid}\npublic key: ${JSON.stringify(publicJwk)}\n`);
