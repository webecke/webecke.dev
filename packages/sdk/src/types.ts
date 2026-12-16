/** The signed-in person, as an app sees them. */
export interface WebeckeUser {
  /** Stable account id. Key per-user data by this, not by email. */
  id: string;
  email: string;
  name: string;
  picture: string | null;
  /** Groups the person belongs to, e.g. ["family"]. */
  groups: string[];
  /** Their role in *this* app. */
  role: Role;
}

export type Role = 'member' | 'admin';

/** Who may open an app: a list of groups, or anyone. */
export type AppAccess = 'public' | string[];

/** An app's entry in `apps/<slug>/app.json`. */
export interface AppConfig {
  /** Subdomain and folder name, e.g. "recipes". */
  slug: string;
  name?: string;
  /** Defaults to ["family"]. */
  access?: AppAccess;
  /** Paths anyone can see on a group-only app, e.g. ["/about"]. */
  publicPaths?: string[];
  /**
   * Paths where the gate asks visitors to prove they're a person (Cloudflare
   * Turnstile) before a write reaches the app, e.g. ["/api/invite"]. Signed-in people
   * in a group, and the app's admins, skip it; everyone else (anonymous, or signed in
   * with no group) needs it. See `useHumanCheck()` in @webecke/sdk/react.
   */
  humanCheck?: string[];
  /**
   * Builders (build.webecke.dev) may ask the bot to change this app. Only the platform
   * reads it: CI's build guard (scripts/build-guard.ts) lets a bot's pull request
   * change an existing app only when its app.json on `main` says true.
   */
  builders?: boolean;
}

/** Header the gate uses to hand the app a signed user token. */
export const USER_HEADER = 'x-webecke-user';

/** Paths the gate (or, locally, the SDK) handles on every app host. */
export const RESERVED_PATH_PREFIX = '/_webecke/';

/** Header carrying the Turnstile answer to the gate. The gate removes it before the app. */
export const HUMAN_HEADER = 'x-webecke-human';

/** What the gate (and, locally, the SDK) says when the human check fails: status 403. */
export const HUMAN_CHECK_FAILED = 'human_check_failed';

export const DEFAULT_ACCESS: readonly string[] = ['family'];

/**
 * Someone an app can show or share with: what people search and lookups return.
 * Never their email. `name` is the name they chose on their webecke.dev profile.
 */
export interface WebeckePerson {
  id: string;
  name: string;
  picture: string | null;
}

/** The gate's people search and lookup (and, locally, the SDK's stand-in). */
export const PEOPLE_PATH = '/_webecke/people';
/** A name search needs at least this many characters (an exact email needs none). */
export const PEOPLE_MIN_QUERY = 2;
export const PEOPLE_MAX_QUERY = 100;
/** A search returns at most this many people. */
export const PEOPLE_MAX_RESULTS = 20;
/** A lookup takes at most this many ids at once (the SDK splits bigger ones). */
export const PEOPLE_MAX_IDS = 50;
