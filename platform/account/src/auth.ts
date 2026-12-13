/** Better Auth: Google sign-in, users and sessions, stored in D1. */
import { betterAuth } from 'better-auth';
import { randomAvatar } from './avatars';
import { applyPendingMemberships, onUserCreated } from './data';
import { adminEmails, type Env } from './env';

export const SESSION_DAYS = 30;

/**
 * The only Better Auth routes reachable over HTTP. Everything else (update-user,
 * link-social, password routes, …) is 404: this site signs people in with Google
 * and nothing more. Server-side calls (auth.api.*) don't go through this list.
 */
export const PUBLIC_AUTH_PATHS = new Set(['/api/auth/callback/google', '/api/auth/error']);

export function createAuth(env: Env, ctx?: Pick<ExecutionContext, 'waitUntil'>) {
  const admins = adminEmails(env);
  const secure = env.ACCOUNT_ORIGIN.startsWith('https://');
  return betterAuth({
    appName: 'webecke.dev',
    baseURL: env.ACCOUNT_ORIGIN,
    basePath: '/api/auth',
    secret: env.BETTER_AUTH_SECRET,
    database: env.DB,
    trustedOrigins: [env.ACCOUNT_ORIGIN],
    account: {
      // Google is the only way in, so never attach a new Google identity to an existing
      // user just because the email matches (recycled or re-registered addresses).
      accountLinking: { enabled: false },
    },
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        prompt: 'select_account',
      },
    },
    user: {
      additionalFields: {
        isAdmin: { type: 'boolean', required: false, defaultValue: false, input: false },
        // Their goat (src/avatars.ts). Set at sign-up and on /picture, never from Better Auth input.
        avatar: { type: 'string', required: false, input: false },
      },
    },
    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
    },
    advanced: {
      // Host-only cookies on account.webecke.dev, never shared with app subdomains.
      // Over https they're __Host- cookies, so a sibling *.webecke.dev site can't plant
      // a session or OAuth state cookie here (cookie tossing / login CSRF).
      crossSubDomainCookies: { enabled: false },
      ...(secure
        ? { useSecureCookies: false, cookiePrefix: '__Host-account', defaultCookieAttributes: { secure: true, path: '/' } }
        : {}),
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
      ...(ctx ? { backgroundTasks: { handler: (p: Promise<unknown>) => ctx.waitUntil(p) } } : {}),
    },
    databaseHooks: {
      user: {
        create: {
          // Anyone with a verified Google email can sign up; ADMIN_EMAILS become admins.
          // Everyone starts with a random goat.
          before: async (user) => {
            if (!user.emailVerified) return false;
            const email = user.email.toLowerCase();
            return { data: { ...user, email, isAdmin: admins.has(email), avatar: randomAvatar() } };
          },
          after: async (user) => {
            await onUserCreated(env.DB, user, admins.has(user.email.toLowerCase()));
          },
        },
      },
      session: {
        // Retry pending memberships on every sign-in, in case applying them at sign-up failed.
        create: {
          after: async (session) => {
            const user = await env.DB.prepare('select "email" from "user" where "id" = ?').bind(session.userId).first<{ email: string }>();
            if (user) await applyPendingMemberships(env.DB, session.userId, user.email);
          },
        },
      },
      account: {
        // We only need Google to tell us who someone is: don't keep their Google tokens.
        create: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null } }) },
        update: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null } }) },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
