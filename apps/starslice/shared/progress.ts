/** What the page and the Worker share about saved progress. Ids only, never names. */

export interface Progress {
  levelsDone: number;
}

export interface Leader {
  userId: string;
  levelsDone: number;
}

export interface Leaderboard {
  leaders: Leader[];
}
