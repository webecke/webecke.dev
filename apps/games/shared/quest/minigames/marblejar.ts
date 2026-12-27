import { liveGame } from '../kits/live';

export const marblejar = liveGame<{ out: string[] }>({
  id: 'marblejar',
  name: 'Marble Jar',
  how: 'To write.',
  controls: 'Stick',
  tips: ['One.', 'Two.'],
  sides: { shape: 'few', a: { one: 'Counter', many: 'Counters', how: 'To write.' }, b: { one: 'Goat', many: 'Goats', how: 'To write.' } },
  min: 3,
  runMs: 60_000,
  onTime: 'b',
  hud: () => ({ out: [] }),
  parseHud: () => null,
});
