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
   * Paths where the gate asks anonymous visitors to prove they're a person
   * (Cloudflare Turnstile) before a write reaches the app, e.g. ["/api/invite"].
   * Signed-in people skip it. See `useHumanCheck()` in @webecke/sdk/react.
   */
  humanCheck?: string[];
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
