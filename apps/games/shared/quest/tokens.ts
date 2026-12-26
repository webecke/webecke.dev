/**
 * Webecke Quest's pieces and colors, as the rules know them: ids only. Each team picks one
 * of each at the start, and no two teams share either. The pages draw them
 * (src/games/quest/tokens.tsx, and the colors in src/games/quest/props.ts). No React.
 */

/** The pieces, in the order the phone's picker shows them. */
export const TOKEN_IDS = ['lantern', 'potato', 'surfboat', 'cheese', 'duck', 'marble', 'bell', 'truck', 'rocket', 'teapot', 'sushi', 'mushroom', 'pinecone', 'cactus'] as const;
export type TokenId = (typeof TOKEN_IDS)[number];

/** The team colors, in the order the phone's picker shows them. */
export const COLOR_IDS = ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'sky', 'blue', 'purple', 'pink', 'brown', 'snow'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

export const isToken = (x: unknown): x is TokenId => TOKEN_IDS.includes(x as TokenId);

/**
 * Pieces that were taken out, and the piece each became. A Quest saved before then (a game
 * still going in its room) reads with the new one (`upgrade` in rules.ts). The Box was a
 * piece until it only meant the prize.
 */
export const OLD_TOKENS: Readonly<Record<string, TokenId>> = { box: 'lantern' };

/** A saved piece's token as it is now: an old one's replacement, or itself. */
export const tokenNow = (x: TokenId | string | null): TokenId | null => (x === null ? null : isToken(x) ? x : (OLD_TOKENS[x] ?? null));
export const isColor = (x: unknown): x is ColorId => COLOR_IDS.includes(x as ColorId);
