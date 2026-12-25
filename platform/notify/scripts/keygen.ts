/**
 * Makes the push key: the key every app's notifications are signed with (VAPID).
 *
 *   npm run -s keygen | npx wrangler secret put PUSH_PRIVATE_KEY
 *
 * (-s matters: without it npm prints its own header into the pipe.)
 *
 * Prints the private JWK (keep it secret) and, on stderr, the public key: put that in
 * PUSH_PUBLIC_KEY in platform/gate/wrangler.base.jsonc. Changing the key later ends
 * every subscription, so everyone turns notifications on again.
 */
import { importVapidKey } from '../src/webpush';

const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
const privateJwk = { kty: jwk.kty, crv: jwk.crv, d: jwk.d, x: jwk.x, y: jwk.y };
const text = JSON.stringify(privateJwk);
const { publicKey } = await importVapidKey(text);
process.stdout.write(text);
process.stderr.write(`\nPUSH_PUBLIC_KEY: ${publicKey}\n`);
