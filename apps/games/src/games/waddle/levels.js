/** Which board each level and day gets. A level's board comes from its name, so it's the same for everyone. */
import { today } from '../../../shared/boards';
import { makePuzzle, seedFrom } from '../../../shared/waddle';
/** Levels get bigger as you go: 5×5 to start, 9×9 from level 66 on. */
export function sizeForLevel(level) {
    if (level <= 5)
        return 5;
    if (level <= 15)
        return 6;
    if (level <= 35)
        return 7;
    if (level <= 65)
        return 8;
    return 9;
}
export const DAILY_SIZE = 8;
export function levelRound(level) {
    return { key: `level:${level}`, title: `Level ${level}`, size: sizeForLevel(level), level };
}
export function dailyRound(day = today()) {
    return { key: `daily:${day}`, title: 'Today’s puzzle', size: DAILY_SIZE };
}
export function puzzleFor(round) {
    return makePuzzle(round.size, seedFrom(round.key));
}
