/**
 * Tack's pages, loaded only when someone opens Tack:
 *
 *   /tack                              the front page: New game, Continue, Join, Watch, records
 *   /tack/new(/<board>(/computer|/online))   starting a game, step by step (NewGame.tsx)
 *   /tack/play/<board>/<who>           a game on this phone: <board> classic or ultimate, <who> friend, easy, medium or hard
 *   /tack/g/<id>                       an online game
 *   /tack/records                      your records
 */
export { TackHome } from './Home';
export { LocalPlay } from './LocalPlay';
export { NewGame } from './NewGame';
export { OnlinePlay } from './OnlinePlay';
export { TackRecords } from './Records';
