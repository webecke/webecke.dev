/**
 * Gambit Grove's coach and puzzle-theme ids, with nothing else, so the app's router can
 * check an address without loading the engine. No React.
 */
export const BOT_IDS = ['pip', 'clover', 'hazel', 'juno', 'bruno', 'wren'] as const;
export type BotId = (typeof BOT_IDS)[number];
export const isBotId = (v: string): v is BotId => (BOT_IDS as readonly string[]).includes(v);

export const THEME_IDS = ['mate1', 'mate2', 'mate3', 'backrank', 'fork', 'pin', 'skewer', 'discovered', 'hanging', 'promotion', 'sacrifice', 'endgame', 'advantage'] as const;
export type Theme = (typeof THEME_IDS)[number];
export const isTheme = (v: string): v is Theme => (THEME_IDS as readonly string[]).includes(v);
