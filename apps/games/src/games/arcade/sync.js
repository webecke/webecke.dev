import { api, sendWaiting } from '../../api';
import { markRunSent, unsentRuns } from './storage';
/** Sends every run of `game` waiting on this phone (see sendWaiting). Returns how many went. */
export function sendRuns(game) {
    return sendWaiting(unsentRuns(game), (report) => api(`/api/${game}/scores`, { method: 'POST', body: JSON.stringify(report) }), markRunSent);
}
