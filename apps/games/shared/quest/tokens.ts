/**
 * Webecke Quest's pieces and colors, as the rules know them: ids only. Each team picks one
 * of each at the start, and no two teams share either. The pages draw them
 * (src/games/quest/tokens.tsx, and the colors in src/games/quest/props.ts). No React.
 */

/** The pieces, in the order the phone's picker shows them. */
export const TOKEN_IDS = ['box', 'potato', 'surfboat', 'cheese', 'duck', 'marble', 'bell', 'truck', 'rocket', 'teapot', 'sushi', 'mushroom', 'pinecone', 'cactus'] as const;
export type TokenId = (typeof TOKEN_IDS)[number];

/** The team colors, in the order the phone's picker shows them. */
export const COLOR_IDS = ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'sky', 'blue', 'purple', 'pink', 'brown', 'snow'] as const;
export type ColorId = (typeof COLOR_IDS)[number];

export const isToken = (x: unknown): x is TokenId => TOKEN_IDS.includes(x as TokenId);
export const isColor = (x: unknown): x is ColorId => COLOR_IDS.includes(x as ColorId);
