import { liveGame } from '../kits/live';

export const giant = liveGame<{ out: string[] }>({
  id: 'giant',
  name: 'Sleeping Giant',
  how: 'To write.',
  controls: 'Stick',
  tips: ['One.', 'Two.'],
  sides: { shape: 'few', a: { one: 'Giant', many: 'Giants', how: 'To write.' }, b: { one: 'Goat', many: 'Goats', how: 'To write.' } },
  min: 3,
  runMs: 60_000,
  onTime: 'b',
  hud: () => ({ out: [] }),
  parseHud: () => null,
});
