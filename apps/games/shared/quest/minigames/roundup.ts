import { liveGame } from '../kits/live';

export const roundup = liveGame<{ out: string[] }>({
  id: 'roundup',
  name: 'Round-Up',
  how: 'To write.',
  controls: 'Stick',
  tips: ['One.', 'Two.'],
  sides: { shape: 'few', a: { one: 'Dog', many: 'Dogs', how: 'To write.' }, b: { one: 'Goat', many: 'Goats', how: 'To write.' } },
  min: 3,
  runMs: 60_000,
  onTime: 'b',
  hud: () => ({ out: [] }),
  parseHud: () => null,
});
