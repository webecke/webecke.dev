/**
 * Where a path on chess.webecke.dev lives now. A game's link (/g/<id>, shared to invite
 * someone) goes to the same game id in Games; anything else goes to the lobby.
 */
export function newHome(url: URL): string {
  const game = url.pathname.match(/^\/g\/([0-9a-f-]{36})\/?$/);
  return game ? `https://games.webecke.dev/chess/g/${game[1]}` : 'https://games.webecke.dev/chess';
}
