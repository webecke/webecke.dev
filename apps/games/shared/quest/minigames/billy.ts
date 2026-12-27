import { liveGame } from '../kits/live';

export const billy = liveGame<{ out: string[] }>({
  id: 'billy',
  name: 'Big Billy',
  how: 'To write.',
  controls: 'Stick',
  tips: ['One.', 'Two.'],
  sides: { shape: 'few', a: { one: 'Billy', many: 'Billies', how: 'To write.' }, b: { one: 'Goat', many: 'Goats', how: 'To write.' } },
  min: 3,
  runMs: 60_000,
  onTime: 'b',
  hud: () => ({ out: [] }),
  parseHud: () => null,
});
