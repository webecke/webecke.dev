/** The live connection to one online Tack game (see src/useLiveSocket.ts). */
import type { ClientMessage, GameView } from '../../../shared/tack/online';
import { useLiveSocket, type LiveSocket } from '../../useLiveSocket';

export type GameSocket = LiveSocket<GameView, ClientMessage>;

/** `signedInAs`: who's signed in ('' for nobody), or undefined while that's still loading. `onOther` hears emotes. */
export const useGameSocket = (id: string, signedInAs: string | undefined, onOther: (message: unknown) => void): GameSocket => useLiveSocket(`/api/tack/games/${id}/socket`, signedInAs, onOther, { closeWhenHidden: true });
