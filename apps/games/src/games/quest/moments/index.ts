/**
 * Webecke Quest's big TV moments: full-screen cards shown between the board's turns. They
 * only draw what they're given (no data, no rules); the TV page picks one and how long it
 * stays. Each fills its positioned parent (`absolute inset-0`), 16:9, sized in rem.
 */
export { RoundCard, Ribbon } from './RoundCard';
export { TurnBanner } from './TurnBanner';
export { MinigameIntro, type IntroSide, type ReadyPlayer } from './MinigameIntro';
export { Payout, type PayoutRow } from './Payout';
export { payoutPlan, payoutTotals, standingsOf, SLIDE_MS, type PayoutPlan } from './payoutPlan';
export { BoxBought } from './BoxBought';
export { DuelCard } from './DuelCard';
export { ShieldCard } from './ShieldCard';
export { TakingSides } from './TakingSides';
export { SIDE_LOOK, SideMark, sideWins } from './sideLook';
export { SIDES_SHOWN_MS } from './sidesLayout';
export { FinalStandings, finalStandingsMs, type BonusAward, type StandingRow } from './FinalStandings';
export { PlaceholderBox, PlaceholderMarble, Portrait, type Who } from './parts';
export { MomentScene } from './scene';
export { Picking, type PickTeam } from './Picking';
export { Wheel, type WheelSpin } from './Wheel';
