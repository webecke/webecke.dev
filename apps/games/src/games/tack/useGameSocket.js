import { useLiveSocket } from '../../useLiveSocket';
/** `signedInAs`: who's signed in ('' for nobody), or undefined while that's still loading. */
export const useGameSocket = (id, signedInAs) => useLiveSocket(`/api/tack/games/${id}/socket`, signedInAs);
